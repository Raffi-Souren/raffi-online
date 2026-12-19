import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import { normalizeVolume, skateContactSound, smoothClock, stepFootsteps, stepVariation, tireSqueal, vehicleMotorSignature } from '../engine/audio-core.js'
const radio = JSON.parse(fs.readFileSync(new URL('../data/radio.json', import.meta.url), 'utf8'))
const cfg = radio.footsteps

test('wheel roll gives way to a scrape or a ringing rail, and stops between pop and landing', () => {
  const contact = patch => skateContactSound(radio.sfx, { speed: 8, ...patch })
  const wheel = contact({}), faster = contact({ speed: 14 })
  assert.equal(wheel.hz, 380)
  assert.ok(faster.gain > wheel.gain && wheel.gain > 0)
  assert.deepEqual(contact({ speed: -8 }), wheel)
  assert.equal(contact({ speed: 0 }).gain, 0)
  const slide = contact({ powerslide: true }), rail = contact({ grinding: true })
  assert.ok(slide.hz > wheel.hz && rail.hz > slide.hz && rail.q > slide.q)
  assert.ok(contact({ grinding: true, speed: 12 }).hz > rail.hz)
  assert.equal(contact({ boardAirborne: true, powerslide: true }).gain, 0)
  assert.ok(radio.sfx['skate-pop'].layers[0].bpf > radio.sfx['skate-land'].layers[0].bpf)
  assert.ok(radio.sfx['skate-land'].layers.some(part => part.delay > .02))
})

test('revs drive the engine note, upshifts unload it and a wreck leaves the sputter alone', () => {
  const vehicle = { rpm: .9, handling: { topSpeed: 40 } }
  const high = vehicleMotorSignature({}, 20, 1, vehicle)
  const low = vehicleMotorSignature({}, 20, 1, { ...vehicle, rpm: .6 })
  assert.ok(high.hz > low.hz)
  const cut = vehicleMotorSignature({}, 20, 1, { ...vehicle, shiftTimer: .09 })
  assert.ok(cut.hz < high.hz && cut.cutoff < high.cutoff && cut.gain < high.gain)
  assert.equal(vehicleMotorSignature({}, 20, 1, { ...vehicle, damage: 1 }).gain, 0)
})

test('tire squeal rises from the configured slip threshold and stays bounded on a slide', () => {
  for (const slip of [0, -.3, .42, NaN]) assert.equal(tireSqueal({}, slip).gain, 0)
  assert.equal(tireSqueal({ slipThreshold: .75 }, .7).gain, 0)
  const slide = tireSqueal({}, .7)
  assert.ok(slide.gain > 0 && slide.gain < .18)
  assert.equal(slide.hz, 1650 + .7 * 450)
  const full = tireSqueal({}, 1)
  assert.ok(Math.abs(full.gain - .18) < 1e-12 && full.hz > slide.hz)
  assert.deepEqual(tireSqueal({}, 3), full)
})

test('volume retains silence, clamps valid numeric changes and ignores missing/corrupt storage', () => {
  assert.equal(normalizeVolume('0'), 0); assert.equal(normalizeVolume(0.37), 0.37)
  assert.equal(normalizeVolume(-4), 0); assert.equal(normalizeVolume(50), 1)
  for (const invalid of [null, undefined, '', ' ', NaN, Infinity, 'oops', false, {}, []]) assert.equal(normalizeVolume(invalid, 0.6), 0.6)
})
test('footsteps follow distance at any render rate, with faster cadence while running', () => {
  const walk = (fps, speed) => {
    let state = null
    for (let i = 0; i <= 8 * fps; i++) state = stepFootsteps(state, { x: i * speed / fps, z: 0, speed }, true, cfg).state
    return state.total
  }
  assert.equal(walk(30, 3.4), walk(60, 3.4)); assert.equal(walk(60, 3.4), walk(144, 3.4))
  assert.ok(walk(60, 6.2) > walk(60, 3.4))
})
test('pause, vehicle travel, standing still and teleporting never synthesize walking steps', () => {
  let result = stepFootsteps(null, { x: 0, z: 0 }, true, cfg)
  result = stepFootsteps(result.state, { x: 200, z: 120 }, true, cfg); assert.equal(result.count, 0)
  result = stepFootsteps(result.state, { x: 202, z: 120 }, false, cfg); assert.equal(result.count, 0)
  result = stepFootsteps(result.state, { x: 202, z: 120 }, true, cfg); assert.equal(result.count, 0)
  result = stepFootsteps(result.state, { x: 203.2, z: 120 }, true, cfg); assert.equal(result.count, 1)
})
test('every authored footstep surface resolves to an original playable instrument', () => {
  for (const surface of [cfg.defaultSurface, ...Object.values(cfg.surfaces)]) {
    const sound = radio.sfx['footstep-' + surface]; assert.ok(sound)
    // A step is short and layered: a heel and its sole, each a brief synthesized hit.
    for (const part of sound.layers || [sound]) { assert.ok(part.decay > 0 && part.decay < 0.2); assert.ok(part.gain > 0); assert.ok(!(part.delay > 0.08)) }
  }
})
test('no two footsteps sound alike, running lands harder, and feet alternate sides', () => {
  const walk = Array.from({ length: 40 }, (_, i) => stepVariation(i, { speed: 1.8, runSpeed: 4.2 }))
  const run = Array.from({ length: 40 }, (_, i) => stepVariation(i, { speed: 5.5, runSpeed: 4.2 }))
  // Bounded: a step varies, it never jumps out of the mix.
  for (const v of [...walk, ...run]) { assert.ok(v.gain > 0.7 && v.gain < 1.7); assert.ok(v.rate > 0.85 && v.rate < 1.1); assert.ok(v.bright > 0.8 && v.bright < 1.5) }
  assert.ok(new Set(walk.map((v) => v.gain.toFixed(3))).size > 30, 'the level changes step to step')
  assert.ok(new Set(walk.map((v) => v.rate.toFixed(3))).size > 30, 'the pitch changes step to step')
  const mean = (list, key) => list.reduce((sum, v) => sum + v[key], 0) / list.length
  assert.ok(mean(run, 'gain') > mean(walk, 'gain') * 1.3, 'running is heavier')
  assert.ok(mean(run, 'bright') > mean(walk, 'bright'), 'running is brighter')
  assert.equal(walk[0].run, 0); assert.equal(run[0].run, 1)
  assert.ok(stepVariation(3, { foot: 'l' }).pan < 0 && stepVariation(3, { foot: 'r' }).pan > 0, 'each foot sits to its own side')
  assert.ok(walk[0].pan * walk[1].pan < 0, 'with no foot named, steps alternate')
  assert.deepEqual(stepVariation(7, { speed: 2 }), stepVariation(7, { speed: 2 }), 'the same step sounds the same on a replay')
})
test('car impacts are layered and the big one is heavier than a knock', () => {
  const knock = radio.sfx['car-hit'].layers, crash = radio.sfx.crash.layers
  assert.ok(knock.length >= 2 && crash.length > knock.length)
  const low = (layers) => Math.min(...layers.filter((l) => l.hz).map((l) => l.hz))
  assert.ok(low(crash) < low(knock), 'a crash thumps lower')
  assert.ok(Math.max(...crash.map((l) => l.decay)) > Math.max(...knock.map((l) => l.decay)), 'and rings longer')
  assert.ok(radio.sfx.glass.layers.every((l) => l.hpf || l.hz > 2000), 'glass is all top end')
})

test('the listening clock runs smooth between the audio clock\'s blocks, and follows a real jump', () => {
  // The browser moves the audio clock in 20 ms blocks; frames come every 1/60 s.
  let clock = null
  let last = -Infinity
  let worst = 0
  for (let frame = 0; frame < 240; frame++) {
    const now = frame / 60
    const reported = Math.floor(now / 0.02) * 0.02 + 5
    clock = smoothClock(clock?.anchor, reported, now)
    assert.ok(clock.time >= last, 'never steps back for jitter')
    if (frame > 30) worst = Math.max(worst, Math.abs(clock.time - (now + 5)))
    last = clock.time
  }
  assert.ok(worst < 0.025, `within a block of the true time (${(worst * 1000).toFixed(1)} ms)`)
  // Steady frames: each step is one frame's worth, not a stutter of 0 then 20 ms.
  const a = smoothClock(clock.anchor, Math.floor(4 / 0.02) * 0.02 + 5, 4)
  const b = smoothClock(a.anchor, Math.floor((4 + 1 / 60) / 0.02) * 0.02 + 5, 4 + 1 / 60)
  assert.ok(Math.abs(b.time - a.time - 1 / 60) < 0.004)
  // A resume after a stall: it follows the clock at once.
  const jumped = smoothClock(b.anchor, 12, 4.1)
  assert.equal(jumped.time, 12)
  assert.equal(smoothClock(null, 3, 0).time, 3)
})
