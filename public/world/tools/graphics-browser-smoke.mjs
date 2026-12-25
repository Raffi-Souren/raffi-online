#!/usr/bin/env node

/**
 * Graphics smoke: every tier renders with no WebGL or three.js complaint,
 * with the passes it promises (FXAA where there is no MSAA, wide bloom, AO
 * on High and Ultra, soft cascaded shadows), and a picture that is not
 * blank, switching between them live as the pause menu does. One broken
 * pixel never spreads through the glow. Auto mode
 * recognises a software GPU and stays light, and its
 * governor lowers the render resolution under slow frames (with sharpening
 * to match) and restores it when frames recover. Each World runs in its own
 * context, closed before the next one starts.
 */
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import { chromium } from 'playwright'
import { frameProbe } from './frame-probe.mjs'

const base = process.env.RAFFI_WORLD_URL || 'http://127.0.0.1:3000/world/index.html'
const out = process.env.RAFFI_SMOKE_OUT || '/tmp/raffi-world-graphics'
await fs.mkdir(out, { recursive: true })

const browser = await chromium.launch({
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
})
const report = { tiers: {}, auto: null, pacing: {} }
const problems = []

async function open(params) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 })
  const page = await context.newPage()
  const complaints = []
  page.on('pageerror', (error) => complaints.push('page: ' + error.message))
  page.on('console', (message) => {
    const text = message.text()
    // Shader compile errors, GL errors and three.js deprecations all surface here.
    if (message.type() === 'error' || /THREE\.|WebGL|GL_INVALID|shader/i.test(text)) complaints.push(message.type() + ': ' + text.slice(0, 300))
  })
  const url = new URL(base)
  for (const [key, value] of Object.entries({ debug: '1', auto: '1', seed: 'FIXED', hour: '22', ...params })) url.searchParams.set(key, value)
  await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 180_000 })
  await page.waitForFunction(() => window.RAFFI_WORLD?.ready && window.RAFFI_WORLD.stats().drawCalls > 0, null, { timeout: 180_000 })
  await page.evaluate(async () => {
    const { state } = await import('/world/engine/state.js')
    const { gfx } = await import('/world/engine/render.js')
    window.__GFX__ = { state, gfx }
    window.RAFFI_WORLD.dismissDialogue()
  })
  if (params.tier === 'low') report.launchToReadyMs = await page.evaluate(() => performance.now())
  const settled = await frameProbe(page)
  // Let shadows, cascades and the first bloom chain settle in simulation time.
  const until = await page.evaluate(() => window.__GFX__.state.time + 1.5)
  await page.waitForFunction((until) => window.__GFX__.state.time >= until, until, { timeout: 180_000 })
  report.pacing[params.tier || 'auto'] = await settled()
  return { context, page, complaints }
}

const snapshot = (page) => page.evaluate(() => {
  const q = window.RAFFI_WORLD.getQuality()
  const s = window.RAFFI_WORLD.stats()
  return {
    preset: q.preset, tier: q.tier, gpu: q.gpu, ceiling: q.ceiling, scale: q.scale, samples: q.samples, antialias: q.antialias,
    bloom: q.bloom, bloomLevels: q.bloomLevels, ao: q.ao, shadows: q.activeShadowMaps, shadowRadius: q.shadowRadius, drawDistance: q.drawDistance,
    // The live render target, not last frame's readout: a paused World draws no frames.
    render: [window.__GFX__.gfx.internal.w, window.__GFX__.gfx.internal.h], drawCalls: s.drawCalls, postDrawCalls: s.postDrawCalls, visibleTriangles: s.visibleTriangles,
  }
})

async function picture(page, name) {
  await page.evaluate(() => window.postMessage({ type: 'raffi-world:activity', active: false }, location.origin))
  try {
    // On the CPU renderer one High or Ultra frame can take tens of seconds.
    // Wait until the World has really stopped drawing (its frame count holds
    // still) and the compositor has caught up, so the screenshot isn't queued
    // behind frames still in flight; then allow one more try if it times out.
    await page.waitForFunction(async () => {
      const before = window.__GFX__.state.frame
      await new Promise((resolve) => setTimeout(resolve, 400))
      return window.__GFX__.state.frame === before
    }, null, { timeout: 120_000, polling: 100 })
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    try {
      await page.screenshot({ path: `${out}/${name}.png`, timeout: 120_000 })
    } catch (error) {
      if (error?.name !== 'TimeoutError') throw error
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
      await page.screenshot({ path: `${out}/${name}.png`, timeout: 120_000 })
    }
  } finally {
    await page.evaluate(() => window.postMessage({ type: 'raffi-world:activity', active: true }, location.origin))
  }
  return (await fs.stat(`${out}/${name}.png`)).size
}

// What each forced tier must deliver. Post passes at 1280×720 and DPR 1:
// bloom is 2n−1 passes for n levels, plus the output pass, plus FXAA where
// there is no MSAA, plus AO on High and Ultra.
const expectations = {
  low: { tier: 'performance', antialias: true, bloom: false, ao: false, shadows: [], post: 2 },
  medium: { tier: 'balanced', antialias: true, bloom: true, ao: false, shadows: [2048], post: 2 * 4 - 1 + 2 },
  high: { tier: 'high', antialias: false, bloom: true, ao: true, shadows: [1024, 1024, 1024], post: 1 + (2 * 5 - 1) + 1 },
  ultra: { tier: 'ultra', antialias: false, bloom: true, ao: true, shadows: [2048, 2048, 2048], post: 1 + (2 * 5 - 1) + 1 },
}

try {
  // One World, switched tier to tier the way the pause menu does: it boots
  // once (booting is most of the cost on a CPU renderer) and every switch
  // is exercised live, cascades rebuilt and materials swapped included.
  const tiered = await open({ tier: 'low' })
  for (const [param, expected] of Object.entries(expectations)) {
    const { page } = tiered
    const seen = tiered.complaints.length
    if (param !== 'low') {
      const transition = await frameProbe(page)
      await page.evaluate((preset) => window.RAFFI_WORLD.setQuality(preset), param)
      // Shadows refresh at 30 Hz of game time and bloom is immediate, so a few
      // frames settle a switch; on a CPU renderer each High frame takes seconds.
      const until = await page.evaluate(() => window.__GFX__.state.time + 0.4)
      await page.waitForFunction((until) => window.__GFX__.state.time >= until, until, { timeout: 180_000 })
      report.pacing[param] = await transition()
    }
    const complaints = tiered.complaints.slice(seen)
    const state = await snapshot(page)
    if (param === 'high') state.cityPrograms = await page.evaluate(() => {
      const { gfx } = window.__GFX__
      return [...gfx.renderer.properties.get(gfx.materials.opaque).programs.values()].map(program => program.id)
    })
    state.bytes = await picture(page, `tier-${param}`)
    state.complaints = complaints
    report.tiers[param] = state
    const check = (ok, message) => { if (!ok) problems.push(`${param}: ${message} · ${JSON.stringify(state)}`) }
    check(complaints.length === 0, 'console complaints')
    check(state.tier === expected.tier, 'wrong tier')
    check(state.antialias === expected.antialias, 'anti-aliasing')
    check(expected.antialias ? state.samples === 0 : state.samples >= 2, 'MSAA samples')
    check(state.bloom === expected.bloom, 'bloom')
    check(state.ao === expected.ao, 'ambient occlusion')
    check(JSON.stringify(state.shadows) === JSON.stringify(expected.shadows), 'shadow maps')
    check(state.postDrawCalls === expected.post, `post passes ${state.postDrawCalls} ≠ ${expected.post}`)
    check(state.shadows.length === 0 || state.shadowRadius >= 2, 'shadows have no penumbra')
    // A blank or black frame compresses to almost nothing.
    check(state.bytes > 60_000, 'picture looks blank')
    if (param === 'medium') check(state.drawCalls < 250, 'Medium over its 250 draw-call budget')
    if (param === 'ultra') check(state.drawDistance > report.tiers.high.drawDistance, 'Ultra sees no further than High')
  }
  // Down to Balanced (cascades torn down) and back to High (rebuilt). three
  // reuses a cached shader program for a known key, so a rebuild with the
  // old key drew without its cascade boundaries, or crashed on Ultra.
  {
    const { page } = tiered
    const seen = tiered.complaints.length
    const depth = {}
    for (const preset of ['balanced', 'high']) {
      const transition = await frameProbe(page)
      await page.evaluate((preset) => window.RAFFI_WORLD.setQuality(preset), preset)
      const until = await page.evaluate(() => window.__GFX__.state.time + 0.3)
      await page.waitForFunction((until) => window.__GFX__.state.time >= until, until, { timeout: 180_000 })
      report.pacing['return-' + preset] = await transition()
      depth[preset] = await page.evaluate(() => {
        const { renderer, rt } = window.__GFX__.gfx
        const previous = renderer.getRenderTarget()
        const gl = renderer.getContext()
        renderer.setRenderTarget(rt)
        try { return gl.getParameter(gl.DEPTH_BITS) }
        finally { renderer.setRenderTarget(previous) }
      })
      if (depth[preset] < 16) problems.push(preset + ' lost its depth buffer after switching MSAA')
    }
    const cascades = await page.evaluate(() => {
      const { gfx } = window.__GFX__
      const props = gfx.renderer.properties.get(gfx.materials.opaque)
      return { cityProgram: props.currentProgram.id, uniforms: !!props.uniforms?.CSM_cascades, maps: window.RAFFI_WORLD.getQuality().activeShadowMaps }
    })
    report.roundTrip = { ...cascades, depth, complaints: tiered.complaints.slice(seen) }
    if (!report.tiers.high.cityPrograms.includes(cascades.cityProgram)) problems.push('Returning to High recompiled the city shader')
    if (!cascades.uniforms || cascades.maps.length !== 3 || report.roundTrip.complaints.length) problems.push('High → Balanced → High lost its cascades · ' + JSON.stringify(report.roundTrip))
  }
  // Use the actual camera and shutter so the lens and its depth input must
  // work on a freshly rebuilt High target. Keep the scene and look fixed.
  {
    const { page } = tiered
    const seen = tiered.complaints.length
    await page.evaluate(() => window.RAFFI_WORLD.openPhotoMode())
    const lens = page.locator('#photo-lens')
    assert.ok(await lens.isVisible(), 'High camera should offer lenses')
    const sizes = []
    for (const expected of ['Sharp', 'Portrait', 'Pan']) {
      if (sizes.length) await lens.click({ timeout: 90_000 })
      assert.equal(await page.evaluate(() => window.RAFFI_WORLD.photo().lens), expected)
      const shot = await page.evaluate(() => window.RAFFI_WORLD.snapPhoto({ download: false }))
      assert.ok(shot?.bytes > 20_000, expected + ' photo looks blank')
      sizes.push(shot.bytes)
    }
    report.lenses = { sizes, complaints: tiered.complaints.slice(seen) }
    if (new Set(sizes).size !== 3 || report.lenses.complaints.length) problems.push('photo lens render · ' + JSON.stringify(report.lenses))
  }
  // Changing station moves the city to that station's light. Hold one street
  // still at High and take the real fade a step at a time: no single step may
  // carry much more than its share, least of all the last one.
  {
    const { page } = tiered
    const seen = tiered.complaints.length
    const fades = await page.evaluate(async () => {
      const { PerspectiveCamera } = await import('three')
      const { data, state } = await import('/world/engine/state.js')
      const { applyGrade, renderFrame, gfx } = await import('/world/engine/render.js')
      const canvas = gfx.renderer.domElement
      const small = Object.assign(document.createElement('canvas'), { width: 64, height: 36 })
      const paper = small.getContext('2d', { willReadFrequently: true })
      const view = new PerspectiveCamera(58, canvas.width / canvas.height, .1, 500)
      const { x, z } = data.world.spawn
      view.position.set(x, 3.2, z)
      view.lookAt(x + 30, 2, z)
      const look = () => {
        renderFrame(view)
        paper.drawImage(canvas, 0, 0, 64, 36)
        return paper.getImageData(0, 0, 64, 36).data.filter((_, i) => i % 4 < 3)
      }
      const apart = (a, b) => a.reduce((sum, value, i) => sum + Math.abs(value - b[i]), 0) / a.length
      const texture = gfx.scene.environment
      const results = []
      for (const [from, to] of [['haze', 'night'], ['night', 'dusk'], ['dusk', 'haze']]) {
        applyGrade(from, 1)
        const start = look()
        let last = start
        const steps = []
        for (const t of [.02, .2, .4, .6, .8, .98, 1]) {
          applyGrade(to, t, from)
          const now = look()
          steps.push(+apart(now, last).toFixed(2))
          last = now
        }
        results.push({ from, to, total: +apart(last, start).toFixed(2), steps })
      }
      applyGrade(state.grade.target, 1)
      return { results, sameTexture: gfx.scene.environment === texture }
    })
    report.fades = fades
    for (const { from, to, total, steps } of fades.results) {
      const [first, last] = [steps[0], steps.at(-1)]
      if (!(total > 4)) problems.push(`${from} → ${to} made no visible change · ` + JSON.stringify(steps))
      if (Math.max(first, last) > total * .15) problems.push(`${from} → ${to} jumps at one end · ` + JSON.stringify({ total, steps }))
    }
    if (!fades.sameTexture) problems.push('a light change swapped the reflection texture on every material')
    problems.push(...tiered.complaints.slice(seen))
  }
  // Hold simulation, lens, lighting and waves on one frame for each pair.
  // Render through the production graph, including fog, bloom and tone mapping.
  for (const [width, height] of [[1280, 720], [390, 844]]) {
    const { page } = tiered
    const seen = tiered.complaints.length
    await page.setViewportSize({ width, height })
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))))
    const shots = await page.evaluate(async () => {
      const { PerspectiveCamera } = await import('three')
      const { data, state } = await import('/world/engine/state.js')
      const { gfx, renderFrame } = await import('/world/engine/render.js')
      const { harborTug } = await import('/world/gen/shoreline.js')
      const { streetCourse } = await import('/world/game/street-race-core.js')
      const { streetBeacon } = await import('/world/game/street-race.js')
      const canvas = gfx.renderer.domElement
      const view = new PerspectiveCamera(48, canvas.width / canvas.height, .1, 500)
      const frames = {}
      function capture(name) {
        renderFrame(view)
        frames[name] = {
          image: canvas.toDataURL('image/png').split(',')[1],
          calls: state.stats.visibleDrawCalls, triangles: state.stats.visibleTriangles,
          size: [canvas.width, canvas.height],
        }
      }
      const tug = harborTug(data.world)
      view.position.set(tug.x - 27, 4.2, tug.z - 51)
      view.lookAt(tug.x, .5, tug.z)
      capture('harbor-lit')
      const uniforms = gfx.renderer.properties.get(gfx.materials.water).uniforms
      if (!uniforms?.uHarborReflection?.value) throw Error('High must reflect the tug')
      const lamps = uniforms.uHarborLamps.value
      const height = lamps.y
      lamps.y = 0
      try { capture('harbor-unlit') } finally { lamps.y = height }

      const route = data.world.sideActivities.streetRaces.find(row => row.id === 'waterfront')
      const gate = streetCourse(gfx.city.graph, data.traffic, route).gates[0]
      view.position.set(gate.x - 30 * gate.fx, 2.9, gate.z - 30 * gate.fz)
      view.lookAt(gate.x, 1, gate.z)
      for (const gold of [null, gate.gold]) {
        const mesh = streetBeacon({ ...gate, gold })
        gfx.scene.add(mesh)
        capture(gold ? 'gate-gold' : 'gate-plain')
        mesh.removeFromParent()
        mesh.geometry.dispose()
        mesh.material.dispose()
      }
      return frames
    })
    for (const [name, { image }] of Object.entries(shots)) {
      await fs.writeFile(`${out}/${name}-${width}.png`, Buffer.from(image, 'base64'))
    }
    for (const [after, before] of [['harbor-lit', 'harbor-unlit'], ['gate-gold', 'gate-plain']]) {
      assert.ok(shots[after].image !== shots[before].image, after + ' made no visible change')
      assert.equal(shots[after].calls, shots[before].calls, after + ' added a draw')
    }
    report['waterfront' + width] = Object.fromEntries(Object.entries(shots).map(([key, frame]) =>
      [key, { size: frame.size, calls: frame.calls, triangles: frame.triangles }]))
    problems.push(...tiered.complaints.slice(seen))
  }
  // The sky follows the clock wherever you walk. A room keeps its own lamps,
  // and the station you pick in there lights the street you step out to.
  {
    const { page } = tiered
    const seen = tiered.complaints.length
    await page.evaluate(() => window.RAFFI_WORLD.setQuality('low'))
    // Put the camera away, or the game stays held.
    await page.locator('#photo-done').click()
    const light = async (act) => {
      await page.evaluate(act)
      const until = await page.evaluate(() => window.__GFX__.state.time + 0.3)
      await page.waitForFunction((until) => window.__GFX__.state.time >= until, until, { timeout: 60_000 })
      return page.evaluate(() => {
        const { grade, interior, district } = window.__GFX__.state
        return `${interior?.id || district} ${grade.target}`
      })
    }
    const walk = [
      await light(() => window.RAFFI_WORLD.teleport(-405, 170)),
      await light(() => window.RAFFI_WORLD.enterInterior('barber')),
    ]
    await page.keyboard.down('r')
    await page.waitForFunction(() => window.__GFX__.state.radio.on, null, { timeout: 60_000 })
    await page.keyboard.up('r')
    walk.push(await light(() => {}), await light(() => window.RAFFI_WORLD.exitInterior()))
    report.walk = walk
    const station = await page.evaluate(async () => {
      const { data } = await import('/world/engine/state.js')
      return data.radio.stations[window.__GFX__.state.radio.stationIndex].grade
    })
    if (['night', 'dusk'].includes(station)) problems.push('the first station no longer brings a light of its own: ' + station)
    const expected = ['bowl night', 'barber dusk', 'barber dusk', 'bowl ' + station]
    if (String(walk) !== String(expected)) problems.push('the light on a walk was ' + JSON.stringify({ walk, expected }))
    problems.push(...tiered.complaints.slice(seen))
  }
  // A pixel that shaded to NaN or infinity must stay one pixel. The glow used
  // to carry it down its levels and back up as a black octagon in the street.
  {
    report.broken = await tiered.page.evaluate(async () => {
      const [THREE, { createPostPass }] = await Promise.all([import('three'), import('/world/engine/post.js')])
      const { renderer } = window.__GFX__.gfx, gl = renderer.getContext()
      const w = 320, h = 180, { drawingBufferWidth: W, drawingBufferHeight: H } = gl
      const post = createPostPass({ hdr: true, bloom: true }), changed = {}
      let whole = null
      post.setInternalSize(w, h)
      // Half floats: a grey field, with one pixel of it swapped in the middle.
      for (const [name, bits] of [['none', 0x3800], ['nan', 0x7e00], ['infinity', 0x7c00]]) {
        const pixels = new Uint16Array(w * h * 4).fill(0x3800), middle = (h / 2 * w + w / 2) * 4
        pixels.fill(bits, middle, middle + 3)
        const texture = new THREE.DataTexture(pixels, w, h, THREE.RGBAFormat, THREE.HalfFloatType)
        texture.minFilter = texture.magFilter = THREE.LinearFilter
        texture.needsUpdate = true
        post.render(renderer, { texture, width: w, height: h })
        renderer.setRenderTarget(null)
        const seen = new Uint8Array(W * H * 4)
        gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, seen)
        whole ||= seen
        let n = 0
        for (let i = 0; i < seen.length; i += 4) if (Math.abs(seen[i] + seen[i + 1] + seen[i + 2] - whole[i] - whole[i + 1] - whole[i + 2]) > 36) n++
        changed[name] = n / (W * H)
        texture.dispose()
      }
      post.dispose()
      return { ...changed, grey: whole.slice((H / 2 * W + W / 4 | 0) * 4, (H / 2 * W + W / 4 | 0) * 4 + 3).join() }
    })
    const { nan, infinity, grey } = report.broken
    if (nan > 0.002 || infinity > 0.002 || !(parseInt(grey) > 40)) problems.push('a broken pixel spread through the glow · ' + JSON.stringify(report.broken))
  }
  await tiered.context.close()

  // ---- auto on a software GPU: light tier, then the governor at work.
  {
    const { context, page, complaints } = await open({})
    const start = await snapshot(page)
    // The pause menu says what Auto picked.
    await page.evaluate(() => window.postMessage({ type: 'raffi-world:activity', active: false }, location.origin))
    const label = await page.evaluate(() => {
      document.getElementById('desktop-pause')?.click()
      return document.querySelector('[data-pause="quality"]')?.textContent
    })
    const slow = await page.evaluate(() => window.RAFFI_WORLD.feedQualityGovernor(40, 1200))
    const lowered = await snapshot(page)
    const fast = await page.evaluate(() => window.RAFFI_WORLD.feedQualityGovernor(16, 3000))
    const restored = await snapshot(page)
    report.auto = { start, label, slow, lowered, fast, restored, complaints }
    const check = (ok, message) => { if (!ok) problems.push(`auto: ${message} · ${JSON.stringify(report.auto)}`) }
    check(start.preset === 'auto' && start.gpu === 'software' && start.tier === 'performance' && start.ceiling === 'performance', 'a software GPU should start and stay on Performance')
    check(label === 'Graphics: Auto (Performance)', `pause label "${label}"`)
    check(JSON.stringify(slow.map((change) => change.scale)) === JSON.stringify([0.9, 0.8, 0.7]), 'slow frames should step the resolution down to 70%')
    check(slow.every((change) => !change.tier), 'Performance has no lower tier to drop to')
    check(lowered.scale === 0.7 && lowered.render[0] <= Math.round(start.render[0] * 0.71), 'the render target did not shrink')
    check(lowered.postDrawCalls === start.postDrawCalls, 'the present pass should stay on while sharpening')
    check(restored.scale === 1 && restored.render[0] === start.render[0], 'fast frames should restore full resolution')
    check(complaints.length === 0, 'console complaints')
    await context.close()
  }
} finally {
  await fs.writeFile(`${out}/report.json`, JSON.stringify({ ...report, problems }, null, 2))
  await browser.close()
}
assert.deepEqual(problems, [], 'graphics smoke')
console.log(JSON.stringify({ tiers: Object.fromEntries(Object.entries(report.tiers).map(([key, value]) => [key, { post: value.postDrawCalls, draws: value.drawCalls, render: value.render, bytes: value.bytes }])), auto: { label: report.auto.label, lowered: report.auto.lowered.render, restored: report.auto.restored.render } }, null, 2))
