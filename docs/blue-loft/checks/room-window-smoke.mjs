#!/usr/bin/env node
/**
 * UI acceptance check for the room window → promenade. Use the local Next
 * production server. No debug controls, auto-start, seeded saves or teleport.
 * Browser imports only observe the live game. WEBGL_lose_context is the one
 * injected fault, applied to the running city after the first playable jump.
 */
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { chromium } from 'playwright'
const mobile = process.env.RAFFI_LOFT_MOBILE === '1'
const normal = !mobile && process.env.NORMAL_DESKTOP === '1'
const device = mobile ? 'phone' : normal ? 'desktop-normal' : 'desktop'
const viewport = mobile ? { width: 390, height: 844 } : { width: 1280, height: 800 }
const base = new URL(process.env.RAFFI_APP_URL || 'http://127.0.0.1:3132')
assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname), 'Use the local app only')
const url = new URL('/?tier=performance&hour=14', base)
const out = path.join(process.env.RAFFI_SMOKE_OUT || fileURLToPath(new URL('./room-window/', import.meta.url)), device)
await fs.mkdir(out, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.RAFFI_AUDIT_CHROME || undefined,
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
})
const context = await browser.newContext({ viewport, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile, reducedMotion: (mobile || normal) ? 'no-preference' : 'reduce' })
const page = await context.newPage()
page.setDefaultTimeout(120_000)
const report = { reducedMotion: !mobile && !normal, url: url.href, device, viewport, browser: browser.version(), graphics: 'SwiftShader', checks: [], errors: [] }
const capture = (name) => page.screenshot({ path: path.join(out, name + '.png'), timeout: 30_000 })
const button = (scope, name) => scope.getByRole('button', { name, exact: true })
const select = (locator) => mobile ? locator.tap() : locator.click()
const passed = name => { report.checks.push(name); console.log('PASS', device, name) }
const frameSelector = '[data-window-id="world"][aria-modal="true"] iframe[title="RAFFI WORLD"]'
let world
page.on('pageerror', e => report.errors.push(e.message))
page.on('console', message => {
  if (message.type() === 'error' && message.location().url.includes('/world/')) report.errors.push(message.text())
})
page.on('response', response => {
  const u = new URL(response.url())
  if (u.origin === url.origin && u.pathname.startsWith('/world/') && response.status() >= 400) {
    report.errors.push(response.status() + ' ' + u.pathname)
  }
})

async function visitWindow() {
  await page.goto(url.href, { waitUntil: 'domcontentloaded' })
  await page.bringToFront()
  await page.locator('[data-desktop-welcome]').waitFor({ state: 'attached' })
  assert.equal(await page.locator('iframe[title="RAFFI WORLD"]').count(), 0, 'World pre-launched before entering the room')
  await select(button(page, 'Zoom Out'))
  const room = page.getByRole('dialog', { name: 'Raffi’s room' })
  // Observe the actual 3D room transition before entering the tour.
  if (normal) {
    await room.locator('canvas').waitFor()
    await page.waitForFunction(() => document.querySelector('canvas[aria-label*="Brooklyn Heights apartment"]')?.width >= innerWidth)
    await button(room, 'Explore').waitFor({ state: 'visible' })
    assert.equal(await button(room, 'Explore').isEnabled(), true)
    // Check that the renderer finished a real overview frame. Explore can
    // become visible while the software GPU still has pending commands.
    await room.locator('canvas[aria-label*="Brooklyn Heights apartment"]').evaluate(canvas => {
      const gl = canvas.getContext('webgl2')
      if (!gl || gl.isContextLost() || !gl.drawingBufferWidth) throw new Error('No live room WebGL context')
      window.__readyFence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
      gl.flush()
    })
    await page.waitForFunction(() => {
      const gl = document.querySelector('canvas[aria-label*="Brooklyn Heights apartment"]').getContext('webgl2')
      const status = gl.clientWaitSync(window.__readyFence, 0, 0)
      if (status === gl.WAIT_FAILED || gl.isContextLost()) throw new Error('Lost room GPU during reveal')
      if (status === gl.TIMEOUT_EXPIRED) return false
      gl.deleteSync(window.__readyFence)
      delete window.__readyFence
      return true
    })
    passed('The normal motion room overview is interactive with a completed GPU frame')
    await capture('zoom-out')
  }
  await select(button(room, 'Explore'))
  const menu = page.getByRole('dialog', { name: 'Explore', exact: true })
  await select(button(menu, 'Next option'))
  await menu.locator('[role="option"][aria-selected="true"]').filter({ hasText: 'Brooklyn Heights' }).waitFor()
  await select(button(menu, 'Visit'))
  const headOut = button(room, 'Head out to Raffi World')
  await headOut.waitFor()
  report.roomMode = await button(room, 'Retry 3D').isVisible() ? 'still view' : '3D'
  await select(headOut)
  await select(button(room, 'Enter Raffi World'))
  await room.waitFor({ state: 'detached' })
  const iframe = page.locator(frameSelector)
  await iframe.waitFor()
  world = await (await iframe.elementHandle()).contentFrame()
  assert.ok(world, 'The active World window has no frame')
  await world.waitForURL(/\/world\/index\.html\?/, { waitUntil: 'domcontentloaded' })
  assert.equal(new URL(world.url()).searchParams.get('entry'), 'window')
  passed('Zoom Out → Explore → Brooklyn Heights → Front door → active World frame with entry=window')
}

async function play(label) {
  await world.locator('#boot-start:visible, #graphics-error:visible').first().waitFor()
  assert.equal(await world.locator('#graphics-error').isVisible(), false, await world.locator('#graphics-error-message').textContent())
  assert.equal(await world.locator('#boot-continue').isVisible(), false, 'Fresh profile unexpectedly has a saved game')
  await select(button(world, 'Step outside'))
  await world.locator('#hud[aria-hidden="false"]').waitFor()
  await world.waitForFunction(async () => {
    const { state } = await import('/world/engine/state.js')
    return state.ready && state.frame >= 2 && state.stats.drawCalls > 0 && state.player.traversal?.grounded
  })
  assert.equal(await page.locator(frameSelector).evaluate(el => document.activeElement === el), true, 'Desktop focus left the World frame')
  const snap = await world.evaluate(async () => {
    const { state, data } = await import('/world/engine/state.js')
    const { LOFT } = await import('/world/game/loft-layout-core.js')
    const { x, y, z, yaw } = state.player
    const promenade = data.world.landmarks.find(landmark => landmark.id === 'promenade').keepout
    const bridge = data.world.landmarks.find(landmark => landmark.id === 'bridge').at
    const canvas = document.querySelector('#view')
    const gl = canvas.getContext('webgl2')
    return {
      url: location.href, frame: state.frame, draws: state.stats.drawCalls, tier: state.stats.quality,
      live: !!gl && !gl.isContextLost() && gl.drawingBufferWidth > 0 && gl.drawingBufferHeight > 0,
      focused: document.hasFocus() && document.activeElement === canvas && !canvas.inert,
      debug: !!window.RAFFI_WORLD || state.debug.on, paused: state.paused,
      x, y, z, district: state.district, camera: state.camera.mode,
      inPromenade: x >= promenade.minX && x <= promenade.maxX && z >= promenade.minZ && z <= promenade.maxZ,
      facingBridge: Math.cos(yaw - Math.atan2(bridge.x - x, bridge.z - z)),
      waypoint: state.navigation.waypoint, stairs: LOFT.starts.stairs,
      pin: document.querySelector('#minimap-label').textContent,
      objective: document.querySelector('#objective').textContent,
    }
  })
  report[label] = snap
  assert.equal(new URL(snap.url).searchParams.get('entry'), 'window')
  assert.ok(!snap.debug && !snap.paused && snap.live && snap.focused, JSON.stringify(snap))
  assert.ok(snap.inPromenade && snap.district === 'heights' && snap.facingBridge > 0.98 && snap.camera === 'chase', JSON.stringify(snap))
  assert.deepEqual(snap.waypoint, { x: snap.stairs.x, z: snap.stairs.z, label: 'Blue Loft', source: 'map' })
  assert.equal(snap.pin, 'Blue Loft')
  assert.match(snap.objective, /BLUE LOFT.*CRIB GARAGE/)
  await world.locator('#subtitle-text').filter({ hasText: /Hagop/ }).waitFor()
  await capture(label + '-promenade')
  if (label === 'first') {
    await world.waitForFunction(() => !document.querySelector('#subtitle').classList.contains('show') && !document.querySelector('#toast').classList.contains('show'))
    await capture('promenade-after-intro')
  }
  passed(label + ' · live 3D promenade facing the bridge, Blue Loft stairs pin, Hagop intro and canvas focus')

  // Observe from before the input so a brief touch is visible even at high frame rates.
  await world.evaluate(async () => {
    const { state } = await import('/world/engine/state.js')
    const height = state.player.y
    const until = state.time + 8
    const sample = () => {
      if (state.player.y > height + 0.1 && !state.player.traversal.grounded) window.__jumpObserved = true
      else if (state.ready && state.time < until) requestAnimationFrame(sample)
    }
    requestAnimationFrame(sample)
  })
  if (mobile) await world.locator('#btn-jump').tap()
  else await page.keyboard.press('KeyK')
  await world.waitForFunction(() => window.__jumpObserved === true, null, { timeout: 30_000 })
  await world.waitForFunction(async () => (await import('/world/engine/state.js')).state.player.traversal.grounded)
  passed(label + ' · ' + (mobile ? 'touch JUMP' : 'keyboard K without refocusing') + ' leaves ground and lands')
}

async function loseAndRetry() {
  const supported = await world.evaluate(() => {
    const gl = document.querySelector('#view').getContext('webgl2')
    const ext = gl.getExtension('WEBGL_lose_context')
    if (!ext) return false
    ext.loseContext()
    return true
  })
  if (!supported) {
    report.recovery = 'Unverified — WEBGL_lose_context unavailable'
    console.warn(report.recovery)
    return
  }
  await world.locator('#graphics-error[role="alertdialog"]').waitFor()
  const retry = button(world, 'Reload the game')
  assert.equal(await retry.evaluate(el => el === document.activeElement), true)
  assert.equal(await world.locator('#view').evaluate(el => el.inert && el.getContext('webgl2').isContextLost()), true)
  assert.equal(await button(world, 'Try performance mode').isVisible(), true)
  await capture('context-lost')
  passed('Real WebGL context loss blocks gameplay and focuses Reload the game')
  await Promise.all([page.waitForEvent('framenavigated', frame => frame === world), select(retry)])
  await play('retry')
  report.recovery = 'Recovered through Reload the game and Step outside'
}

try {
  await visitWindow()
  await play('first')
  await loseAndRetry()
  assert.deepEqual(report.errors, [])
  report.ok = true
} catch (error) {
  report.ok = false
  report.failure = error.stack
  report.frame = world?.url()
  report.focus = await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 230)).catch(() => null)
  report.worldText = await world?.locator('body').innerText({ timeout: 3000 }).catch(() => null)
  await capture('failure').catch(() => {})
  throw error
} finally {
  await fs.writeFile(path.join(out, 'report.json'), JSON.stringify(report, null, 2))
  console.log('Evidence:', out)
  await browser.close()
}
