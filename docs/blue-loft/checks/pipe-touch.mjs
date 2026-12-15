#!/usr/bin/env node

/** Additional touch check for the scaffold, dusk secrets and rooftop save. */
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import { chromium } from 'playwright'
import { LOFT } from '../game/loft-layout-core.js'
import { KNOCK_MS } from '../game/loft-keeper-core.js'

const mobile = process.env.RAFFI_LOFT_MOBILE === '1'
const device = mobile ? 'phone' : 'desktop'
const route = 'pipe'
assert.ok(mobile)
const out = process.env.RAFFI_SMOKE_OUT || '/tmp/raffi-blue-loft'
const take = device + '-' + route
await fs.mkdir(out, { recursive: true })
const url = new URL(process.env.RAFFI_WORLD_URL || 'http://127.0.0.1:3000/world/index.html')
url.search = new URLSearchParams({ tier: 'performance', hour: '18' })
const viewport = mobile ? { width: 390, height: 844 } : { width: 1280, height: 800 }
const browser = await chromium.launch({
  executablePath: process.env.RAFFI_AUDIT_CHROME || undefined,
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', ...(process.env.RAFFI_GPU === 'metal'
    ? ['--use-angle=metal'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])],
})
const context = await browser.newContext({
  viewport, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile,
  recordVideo: { dir: out, size: viewport },
})
const page = await context.newPage()
page.setDefaultTimeout(120_000)
const touch = mobile && await context.newCDPSession(page)
const report = {
  route, viewport, browser: browser.version(), input: mobile ? 'Chromium touch emulation' : 'keyboard and mouse',
  rendering: process.env.RAFFI_GPU === 'metal' ? 'Metal' : 'SwiftShader software WebGL',
  hour: 18, camera: 'Chase', video: take + '.webm', checkpoints: [], errors: [],
}
page.on('pageerror', error => report.errors.push(error.message))
const start = Date.now()

async function select(selector) {
  if (mobile) await page.locator(selector).tap()
  else await page.locator(selector).click()
}

async function startAt(button) {
  await select(button)
  await page.evaluate(async () => {
    const { state } = await import('/world/engine/state.js')
    const { cam, movementBasis } = await import('/world/engine/camera.js')
    const { loftSnapshot } = await import('/world/game/loft-keeper.js')
    if (window.RAFFI_WORLD || state.debug.on) throw new Error('Debug controls must be off')
    const history = []
    function sample() {
      const { x, y, z, traversal } = state.player
      const { phase, surface } = traversal || {}
      const last = history.at(-1)
      if (phase && (phase !== last?.phase || surface !== last?.surface)) {
        history.push({ frame: state.frame, time: state.time, x, y, z, phase, surface })
      }
      requestAnimationFrame(sample)
    }
    sample()
    window.__loftTour = { state, cam, movementBasis, loftSnapshot, history }
  })
  await page.waitForFunction(() => window.__loftTour.state.player.traversal?.grounded)
}

function observe() {
  return page.evaluate(() => {
    const { state, cam, movementBasis, loftSnapshot } = window.__loftTour
    const { x, y, z, speed, traversal: { phase, surface, route } } = state.player
    return {
      frame: state.frame, frameMs: state.stats.frameMs, seconds: state.time, tier: state.stats.quality,
      visible: !document.hidden,
      x, y, z, speed, phase, surface, route, keeper: loftSnapshot(),
      yaw: cam.desiredYaw, pitch: cam.desiredPitch, basis: movementBasis(),
    }
  })
}

async function mark(label) {
  const s = await observe()
  const elapsed = (Date.now() - start) / 1000
  report.checkpoints.push({ label, elapsed, ...s })
  process.stdout.write(`${take} ${elapsed}s · ${label} · ${s.x.toFixed(2)}, ${s.y.toFixed(2)}, ${s.z.toFixed(2)} · ${s.surface || s.phase}\n`)
  assert.ok(s.visible, 'World was in a hidden document')
  return s
}

// Native touch contacts, including the simultaneous stick and jump gesture.
function fingers(type, ...points) {
  return touch.send('Input.dispatchTouchEvent', {
    type, touchPoints: points.map(({ x, y }, index) => ({ x, y, id: index + 1, radiusX: 4, radiusY: 4, force: 1 })),
  })
}

async function center(selector) {
  const box = await page.locator(selector).boundingBox()
  assert.ok(box, 'Missing touch target ' + selector)
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

// Looking around with a drag also keeps the chase camera facing down the lane
// when the player pauses to read. Split longer pans into thumb-sized swipes.
async function look(yaw, pitch = 0.34) {
  const { yaw: fromYaw, pitch: fromPitch } = await observe()
  const delta = yaw - fromYaw
  let dx = Math.round(-Math.atan2(Math.sin(delta), Math.cos(delta)) / 0.005)
  const dy = Math.round((pitch - fromPitch) / 0.0035)
  const n = Math.max(1, Math.ceil(Math.abs(dx) / (mobile ? 145 : 550)))
  for (let i = 0; i < n; i++) {
    const step = Math.round(dx / (n - i))
    const x = mobile ? (step > 0 ? 201 : 352) : 640 - step / 2
    const y = 330
    if (mobile) {
      await fingers('touchStart', { x, y })
      await fingers('touchMove', { x: x + step, y: y + dy / n })
      await fingers('touchEnd')
    } else {
      await page.mouse.move(x, y)
      await page.mouse.down()
      await page.mouse.move(x + step, y + dy / n, { steps: 6 })
      await page.mouse.up()
    }
    dx -= step
  }
  await page.waitForFunction(yaw => Math.cos(window.__loftTour.cam.currentYaw - yaw) > 0.99994, yaw)
}

async function move(key, jump, until) {
  if (mobile) {
    const stick = await center('#stick-zone')
    const [dx, dy] = { w: [0, -54], s: [0, 54], d: [54, 0], a: [-54, 0] }[key]
    const button = jump && await center('#btn-jump')
    const held = { x: stick.x + dx, y: stick.y + dy }
    await fingers('touchStart', stick)
    await fingers('touchMove', held)
    // Move first, then jump with the other thumb so the takeoff carries
    // forward even if a long frame falls between the two contacts.
    if (button) await fingers('touchStart', held, button)
  } else {
    await page.keyboard.down(key)
    if (jump) await page.keyboard.down('Space')
  }
  try {
    await until()
  } finally {
    if (mobile) await fingers('touchEnd')
    else {
      if (jump) await page.keyboard.up('Space')
      await page.keyboard.up(key)
    }
  }
}

// Watch position in simulation metres. Begin braking just short of the target
// to allow for momentum and the last frame of travel on a slow machine.
async function walk(axis, target, jump = false) {
  const s = await observe()
  const sign = Math.sign(target - s[axis])
  if (Math.abs(target - s[axis]) < 0.52) return
  const f = s.basis['f' + axis] * sign
  const r = s.basis['r' + axis] * sign
  const key = Math.abs(f) > Math.abs(r) ? (f > 0 ? 'w' : 's') : (r > 0 ? 'd' : 'a')
  assert.ok(Math.max(Math.abs(f), Math.abs(r)) > 0.997, 'Street camera lost its bearing')
  const deadline = s.seconds + Math.abs(target - s[axis]) / 2 + 6
  await move(key, jump, () => page.waitForFunction(({ axis, target, sign, deadline }) => {
    const { state } = window.__loftTour
    const brake = state.stats.frameMs > 100 ? 1.12 : 0.54
    return (target - state.player[axis]) * sign < brake || state.time > deadline
  }, { axis, target, sign, deadline }))
  await page.waitForFunction(() => {
    const { player } = window.__loftTour.state
    return player.speed < 0.1 && player.traversal.grounded
  })
  const end = await observe()
  assert.ok(Math.abs(end[axis] - target) < 0.95, `Blocked on ${axis} toward ${target} at ${JSON.stringify(end)}`)
}

async function interact(stage) {
  if (mobile) await select('#btn-action')
  else await page.keyboard.press('e')
  await page.locator(`#loft-keeper[data-stage="${stage}"]`).waitFor()
}

async function callBirds() {
  await interact('greet')
  assert.equal((await mark('conversation')).keeper.route, route)
  await page.waitForTimeout(1500)
  for (let attempt = 0; attempt < 3; attempt++) {
    await select('#loft-primary')
    await page.locator('#loft-keeper[data-stage="echo"]').waitFor()
    const pad = await center('#loft-primary')
    const tap = () => mobile ? page.touchscreen.tap(pad.x, pad.y) : page.keyboard.press('e')
    // Space the starts of the taps, independent of how long Chromium takes
    // to acknowledge the first tap while rendering the keeper's animation.
    await Promise.all([tap(), page.waitForTimeout(KNOCK_MS).then(tap)])
    await page.locator('#loft-keeper:is([data-stage="won"],[data-stage="retry"])').waitFor()
    if ((await mark('pigeon call')).keeper.called) break
  }
  assert.equal((await observe()).keeper.called, true, 'Two taps did not bring the flock down')
  await page.waitForTimeout(1500)
  await select('#loft-close')
}

async function saveAndContinue() {
  const at = await mark('saved on the roof')
  if (mobile) await select('#btn-pause')
  else await page.keyboard.press('Escape')
  await select('[data-pause="saves"]')
  await select('[data-save-slot="slot-1"][data-save-action="save"]')
  assert.match(await page.locator('#save-notice').innerText(), /Saved/)
  report.motion = await page.evaluate(() => window.__loftTour.history)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await startAt('#boot-continue')
  const loaded = await mark('continued after reload')
  assert.ok(Math.hypot(at.x - loaded.x, at.z - loaded.z) < 0.75)
  assert.deepEqual(loaded.keeper.found, at.keeper.found)
  assert.equal(loaded.keeper.called, true)
}

try {
  await page.goto(url.href, { waitUntil: 'domcontentloaded' })
  await startAt('#boot-start')
  const spawn = await mark('Willow Place')
  assert.equal(spawn.tier, 'performance')
  assert.equal(spawn.y, 0)
  await look(Math.PI / 2)
  await walk('x', LOFT.starts[route].x)
  await look(0)
  // Walk up to the beam and hold against it until the slide starts.
  await walk('z', -158.3)
  await move('w', true, () => page.waitForFunction(() => {
    const p = window.__loftTour.state.player
    return p.traversal.surface === 'scaffold' && p.z < -161 && p.speed < 0.1
  }))
  assert.equal((await mark('at the beam')).surface, 'scaffold')
  const stick = await center('#stick-zone')
  const forward = { x: stick.x, y: stick.y - 54 }
  const slide = await center('#btn-slide')
  const jump = await center('#btn-jump')
  await fingers('touchStart', stick)
  await fingers('touchMove', forward)
  await fingers('touchStart', forward, slide)
  await page.waitForFunction(() => {
    const p = window.__loftTour.state.player
    return p.z < -163.3 && p.traversal.phase === 'ground' && p.speed < 0.1
  })
  await fingers('touchEnd')
  await mark('under the beam and at the pipe')
  await walk('z', -168, true)
  assert.equal((await mark('pipe landing')).surface, 'garden')
  await walk('x', -464.5)
  await interact('read')
  assert.deepEqual((await mark('tomatoes at dusk')).keeper.found, ['garden'])
  await page.waitForTimeout(2000)
  await select('#loft-close')
  await walk('x', -469)
  await fingers('touchStart', stick)
  await fingers('touchMove', forward)
  await page.waitForFunction(() => window.__loftTour.state.player.z <= -171.18)
  await fingers('touchStart', forward, jump)
  await page.waitForFunction(() => window.__loftTour.state.player.z <= -176.75)
  await fingers('touchEnd')
  await page.waitForFunction(() => window.__loftTour.state.player.speed < 0.1)
  const roof = await mark('crossed the gap')
  assert.equal(roof.surface, 'loft')
  assert.equal(roof.route, route)
  await walk('z', -185)
  await walk('x', -466)
  await interact('read')
  assert.deepEqual((await mark('painted feather')).keeper.found, ['garden','feather'])
  await page.waitForTimeout(2000)
  await select('#loft-close')
  await walk('x', -471)
  await walk('z', -178.5)
  await walk('x', -477)
  await callBirds()
  await walk('x', -480)
  await walk('z', -176.5)
  await interact('read')
  assert.deepEqual((await mark('all three finds')).keeper.found, ['garden','feather','note'])
  await page.waitForTimeout(1500)
  await select('#loft-close')
  await saveAndContinue()
  assert.equal((await observe()).surface, 'loft')
  for (const phase of ['climb','slide','grab','pull','air']) {
    assert.ok(report.motion.some(s => s.phase === phase), 'Missing traversal phase ' + phase)
  }
  assert.equal(report.motion.filter(s => s.phase === 'climb').length, 2)
  await page.waitForTimeout(3000)
  assert.deepEqual(report.errors, [])
  report.passed = true
} catch (error) {
  report.failure = error.message
  report.last = await observe().catch(() => null)
  report.motion ??= await page.evaluate(() => window.__loftTour?.history).catch(() => [])
  await page.screenshot({ path: out + '/' + take + '-failure.png', timeout: 10_000 }).catch(() => {})
  throw error
} finally {
  const video = page.video()
  await context.close()
  await browser.close()
  report.elapsedSeconds = (Date.now() - start) / 1000
  await fs.writeFile(out + '/' + take + '.json', JSON.stringify(report, null, 2))
  await fs.rename(await video.path(), out + '/' + report.video)
}
