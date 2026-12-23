import assert from 'node:assert/strict'
import test from 'node:test'
import { GOVERNOR, TIERS, canShadowCascade, applyLearnedCeiling, classifyGpu, courtBuffer, createGovernor, readLearnedCeiling, startPlan, stepGovernor } from '../engine/quality-core.js'

test('park matches honor the active pixel budget in either orientation', () => {
  const low = { maxPixels: 524288, pixelRatio: 1, shadowSize: 0 }
  for (const [w, h, dpr] of [[1220, 690, 1], [390, 844, 3], [844, 390, 2], [2048, 1536, 2]]) {
    const buffer = courtBuffer(w, h, dpr, low)
    assert.ok(buffer.width * buffer.height <= low.maxPixels)
    assert.ok(buffer.width <= w && buffer.height <= h)
    assert.ok(Math.abs(buffer.width * h - buffer.height * w) < Math.max(w, h))
    assert.equal(buffer.shadows, false)
  }
  assert.deepEqual(courtBuffer(1, 1, 1, { ...low, scale: .7 }), { width: 1, height: 1, shadows: false })
})

test('park matches follow Auto scale and preserve the high quality density cap', () => {
  const high = { pixelRatio: 2, maxPixels: 2073600, shadowSize: 2048 }
  assert.deepEqual(courtBuffer(400, 600, 3, high), { width: 600, height: 900, shadows: true })
  assert.deepEqual(courtBuffer(400, 600, 1, { ...high, scale: .8 }), { width: 320, height: 480, shadows: true })
})

test('GPUs are recognised from what WebGL reports', () => {
  const cases = [
    ['ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)', 'software'],
    ['llvmpipe (LLVM 15.0.7, 256 bits)', 'software'],
    ['ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'discrete'],
    ['ANGLE (AMD, AMD Radeon RX 6800 XT Direct3D11 vs_5_0 ps_5_0, D3D11)', 'discrete'],
    ['ANGLE (Apple, ANGLE Metal Renderer: Apple M2 Max, Unspecified Version)', 'discrete'],
    ['ANGLE (Apple, ANGLE Metal Renderer: Apple M1, Unspecified Version)', 'apple'],
    ['Apple GPU', 'apple'],
    ['ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'integrated'],
    ['ANGLE (AMD, AMD Radeon(TM) Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)', 'integrated'],
    ['', 'unknown'],
  ]
  for (const [name, expected] of cases) assert.equal(classifyGpu(name), expected, name)
  assert.equal(classifyGpu('Apple GPU', { mobile: true }), 'mobile-high')
  assert.equal(classifyGpu('Adreno (TM) 740', { mobile: true }), 'mobile-high')
  assert.equal(classifyGpu('Mali-G57 MC2', { mobile: true }), 'mobile')
  assert.equal(classifyGpu('SwiftShader', { mobile: true }), 'software')
})

test('auto starts high on strong desktops and light on phones and software', () => {
  assert.deepEqual(startPlan('discrete'), { tier: 'high', ceiling: 'ultra' })
  assert.deepEqual(startPlan('software'), { tier: 'performance', ceiling: 'performance' })
  assert.deepEqual(startPlan('mobile'), { tier: 'performance', ceiling: 'balanced' })
  assert.equal(TIERS.indexOf(startPlan('mobile-high').ceiling) < TIERS.indexOf('ultra'), true, 'phones never try Ultra')
  for (const kind of ['software', 'mobile', 'mobile-high', 'discrete', 'apple', 'integrated', 'unknown']) {
    const plan = startPlan(kind)
    assert.ok(TIERS.indexOf(plan.tier) <= TIERS.indexOf(plan.ceiling), kind + ' starts above its ceiling')
  }
})

test('a ceiling learned on an earlier visit holds, and nonsense is ignored', () => {
  assert.deepEqual(applyLearnedCeiling({ tier: 'high', ceiling: 'ultra' }, 'balanced'), { tier: 'balanced', ceiling: 'balanced' })
  assert.deepEqual(applyLearnedCeiling({ tier: 'high', ceiling: 'ultra' }, 'high'), { tier: 'high', ceiling: 'high' })
  // Never raises a plan above what the GPU class allows.
  assert.deepEqual(applyLearnedCeiling({ tier: 'performance', ceiling: 'balanced' }, 'ultra'), { tier: 'performance', ceiling: 'balanced' })
  assert.deepEqual(applyLearnedCeiling({ tier: 'high', ceiling: 'ultra' }, 'cinematic'), { tier: 'high', ceiling: 'ultra' })
  assert.deepEqual(applyLearnedCeiling({ tier: 'high', ceiling: 'ultra' }, null), { tier: 'high', ceiling: 'ultra' })
})

/** Runs the governor at a steady frame time until a change matches `stop` (or 120 s). */
function until(governor, frameMs, clock, stop) {
  const changes = []
  for (let t = 0; t < 120; t += frameMs / 1000) {
    clock.now += frameMs / 1000
    const change = stepGovernor(governor, frameMs, clock.now)
    if (!change) continue
    changes.push({ ...change, at: Math.round(clock.now * 10) / 10 })
    if (stop(change)) break
  }
  return changes
}

/** Runs the governor for `seconds` at a steady frame time; returns every change it asked for. */
function run(governor, frameMs, seconds, clock) {
  const changes = []
  const frames = Math.round((seconds * 1000) / frameMs)
  for (let i = 0; i < frames; i++) {
    clock.now += frameMs / 1000
    const change = stepGovernor(governor, frameMs, clock.now)
    if (change) changes.push({ ...change, at: Math.round(clock.now * 10) / 10 })
  }
  return changes
}

test('stable frame pacing restores full resolution and leaves the next visit alone', () => {
  for (const gpu of ['apple', 'integrated', 'mobile', 'software']) {
    const clock = { now: 0 }, plan = startPlan(gpu), governor = createGovernor(plan)
    const changes = run(governor, 1000 / 30, 60, clock)
    assert.deepEqual(changes.map(c => c.scale), [0.9, 0.8, 1])
    assert.equal(governor.tier, plan.tier)
    assert.equal(governor.ceiling, plan.ceiling)
    assert.equal(governor.learned, null)
    assert.deepEqual(applyLearnedCeiling(plan, governor.learned), plan)
    stepGovernor(governor, 200, clock.now += .2)
    assert.deepEqual(run(governor, 1000 / 30, 8, clock), [], 'a single hitch must not restart the probe')
    // A real slowdown after detecting a cap still gets a response.
    assert.equal(run(governor, 46, 6, clock)[0]?.scale, 0.9)
  }
})

test('a 30 Hz cap survives frame jitter, alternating intervals and occasional hitches', () => {
  for (const pattern of ['jitter', 'alternating', 'hitch']) {
    const governor = createGovernor(startPlan('mobile-high'))
    const clock = { now: 0 }
    const scales = []
    let seed = 17
    for (let i = 0; i < 1800; i++) {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
      let frameMs = 1000 / 30 + 6 * (seed / 2 ** 32 - 0.5)
      if (pattern === 'alternating') frameMs = i % 2 ? 31 : 35.7
      if (pattern === 'hitch') frameMs = i % 120 === 119 ? 60 : 1000 / 30
      clock.now += frameMs / 1000
      const change = stepGovernor(governor, frameMs, clock.now)
      if (change) scales.push(change.scale)
    }
    assert.deepEqual(scales, [0.9, 0.8, 1], pattern)
    assert.equal(governor.tier, 'balanced', pattern)
    assert.equal(governor.learned, null, pattern)
    assert.equal(run(governor, 16.6, 15, clock).at(-1)?.tier, 'high', 'detect when the cap lifts')
  }
})

test('a 30 fps average with frequent dropped frames is not steady pacing', () => {
  const governor = createGovernor(startPlan('mobile-high'))
  let now = 0
  for (let i = 0; i < 1200; i++) {
    const frameMs = i % 2 ? 16.7 : 50
    stepGovernor(governor, frameMs, now += frameMs / 1000)
  }
  assert.equal(governor.tier, 'performance')
  assert.equal(governor.learned, null)
})

test('only a measurable response to resolution can lower the next visit’s ceiling', () => {
  const clock = { now: 0 }, governor = createGovernor(startPlan('discrete'))
  // Fill cost rises with the number of pixels. Even 70% remains over budget.
  while (clock.now < 60 && governor.tier === 'high') {
    const frameMs = 12 + 27 * governor.scale ** 2
    clock.now += frameMs / 1000
    stepGovernor(governor, frameMs, clock.now)
  }
  assert.equal(governor.learned, 'balanced')
  const saved = { renderer: 'GPU', ceiling: governor.learned, at: 1000 }
  assert.equal(readLearnedCeiling(saved, 'GPU', 1001), 'balanced')
  assert.equal(readLearnedCeiling(saved, 'other GPU', 1001), null)
  assert.equal(readLearnedCeiling(saved, 'GPU', 1000 + 7 * 86400000), null)
  assert.equal(readLearnedCeiling({ ...saved, at: undefined }, 'GPU', 1001), null)
})

test('severe slowdowns lower resolution then tier but avoid persisting an unresponsive result', () => {
  const clock = { now: 0 }
  const governor = createGovernor({ tier: 'high', ceiling: 'ultra' })
  const changes = until(governor, 40, clock, (change) => change.tier)
  assert.deepEqual(changes.slice(0, 3).map((c) => c.scale), [0.9, 0.8, 0.7], 'resolution steps down before anything else')
  assert.ok(changes.slice(0, 3).every((c) => !c.tier))
  assert.deepEqual(changes[3] && { tier: changes[3].tier, scale: changes[3].scale }, { tier: 'balanced', scale: 1 })
  assert.equal(governor.ceiling, 'balanced', 'a tier it fell out of is not tried again')
  // It keeps going down if the device is truly struggling, but never below Performance.
  changes.push(...run(governor, 40, 80, clock))
  assert.equal(governor.tier, 'performance')
  assert.equal(governor.ceiling, 'performance')
  assert.equal(governor.learned, null)
  assert.ok(changes.every((c, i) => i === 0 || c.at - changes[i - 1].at >= GOVERNOR.cooldown - 1e-6), 'changes respect the cooldown')
})

test('steady fast frames raise the resolution, then try one tier up', () => {
  const clock = { now: 0 }
  const governor = createGovernor({ tier: 'balanced', ceiling: 'ultra', scale: 0.8 })
  const changes = run(governor, 16.6, 40, clock)
  assert.deepEqual(changes.map((c) => c.tier || c.scale), [0.9, 1, 'high', 'ultra'])
  assert.equal(governor.tier, 'ultra')
  // At the ceiling it holds.
  assert.deepEqual(run(governor, 16.6, 30, clock), [])
})

test('a tier tried that cannot hold goes back at once and is never tried again', () => {
  const clock = { now: 0 }
  const governor = createGovernor({ tier: 'high', ceiling: 'ultra' })
  const up = run(governor, 16.6, 12, clock)
  assert.deepEqual(up.map((c) => c.tier), ['ultra'])
  // Ultra turns out to be too much: frames double, and it goes straight back.
  const back = until(governor, 34, clock, () => true)
  assert.deepEqual(back[0] && { tier: back[0].tier, scale: back[0].scale }, { tier: 'high', scale: 1 })
  assert.ok(back[0].at - up[0].at <= GOVERNOR.probeWindow, 'the probe was undone inside its window')
  assert.equal(governor.ceiling, 'high')
  // Fast again at High: no more probing, no flip-flop.
  assert.deepEqual(run(governor, 16.6, 60, clock), [])
  assert.equal(governor.tier, 'high')
})

test('120 Hz displays count as fast; one long frame does not trigger a change', () => {
  const clock = { now: 0 }
  const governor = createGovernor({ tier: 'balanced', ceiling: 'high' })
  assert.deepEqual(run(governor, 8.3, 12, clock).map((c) => c.tier), ['high'])
  const steady = createGovernor({ tier: 'high', ceiling: 'high' })
  const steadyClock = { now: 0 }
  run(steady, 16.6, 5, steadyClock)
  // A single hitch (a shader compile, a tab switch) is not a trend.
  assert.equal(stepGovernor(steady, 400, steadyClock.now + 0.4), null)
  assert.deepEqual(run(steady, 16.6, 10, steadyClock), [])
  // Nonsense frame times are ignored outright.
  for (const bad of [0, -5, NaN, 5000]) assert.equal(stepGovernor(steady, bad, 100), null)
})

test('a single near-second pause cannot count as a sustained slowdown', () => {
  for (const hitch of [970, 990, 1000, 1001]) {
    const governor = createGovernor({ tier: 'high', ceiling: 'high' })
    const clock = { now: 0 }
    run(governor, 16.7, 4, clock)
    clock.now += hitch / 1000
    assert.equal(stepGovernor(governor, hitch, clock.now), null)
    assert.deepEqual(run(governor, 16.7, 2, clock), [])
    assert.equal(governor.scale, 1)
  }
})

test('cascade culling preserves off-screen casters that can shadow the slice', () => {
  const included = (depth, direction, radius = 1) => canShadowCascade(depth, radius, direction, 200, 0.25, 0.5)
  assert.equal(included(10, -1), false)
  assert.equal(included(10, 1), true)
  assert.equal(included(160, 1), false)
  assert.equal(included(160, -1), true)
  assert.equal(included(160, 0), false)
  assert.equal(included(75, 0), true)
  assert.equal(included(160, 1, 55), true, 'a large building spans the boundary')
  assert.equal(included(44, -1), true, 'near fade and filter padding')
  assert.equal(included(111, 1), true, 'far fade and filter padding')
})
