#!/usr/bin/env node

/** Browser smoke for the crib → mobility/subway → DEAL CLOCK vertical slice. */

import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import process from 'node:process'
import { chromium } from 'playwright'
import { brakeToStop, wakeTools } from './touch-journey.mjs'

const BASE = process.env.RAFFI_WORLD_URL || 'http://127.0.0.1:3000/world/index.html'
const OUT = process.env.RAFFI_SMOKE_OUT || '/tmp'
const CPU_RATE = Number(process.env.RAFFI_SMOKE_CPU_RATE || 1)
const STEP_TIMEOUT = 15_000
// Functional playback can use Low on CPU-only CI; the separate camera-budget
// gate always measures Medium with its original draw/triangle limits.
const FUNCTIONAL_TIER = process.env.RAFFI_FUNCTIONAL_TIER || 'medium'
assert.ok(['low', 'medium', 'high'].includes(FUNCTIONAL_TIER), 'invalid functional graphics tier')
const playbackEvidence = []
await fs.mkdir(OUT, { recursive: true })

const world = JSON.parse(await fs.readFile(new URL('../data/world.json', import.meta.url), 'utf8'))
const missions = JSON.parse(await fs.readFile(new URL('../data/missions.json', import.meta.url), 'utf8'))
const dialogue = JSON.parse(await fs.readFile(new URL('../data/dialogue.json', import.meta.url), 'utf8'))
const hub = world.landmarks.find((landmark) => landmark.type === 'mobility-hub')
const dealClock = missions.missions.find((mission) => mission.id === 'deal-clock')
const repaintTuning = world.repaint || {}
const repaintShops = world.repaintShops || []
const nearestShopToSpawn = [...repaintShops].sort((a, b) =>
  Math.hypot(a.at.x - world.spawn.x, a.at.z - world.spawn.z) -
  Math.hypot(b.at.x - world.spawn.x, b.at.z - world.spawn.z)
)[0]

const executableCandidates = [
  process.env.RAFFI_AUDIT_CHROME,
  chromium.executablePath(),
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
].filter(Boolean)
let executablePath
for (const candidate of executableCandidates) {
  try {
    await fs.access(candidate)
    executablePath = candidate
    break
  } catch {}
}

const browser = await chromium.launch({
  headless: true,
  ...(executablePath ? { executablePath } : {}),
  args: ['--no-sandbox', '--disable-dev-shm-usage', ...(process.env.RAFFI_GPU === 'metal' ? ['--use-angle=metal'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])],
})

const errors = []

async function readyPage(context) {
  const page = await context.newPage()
  page.on('pageerror', (error) => errors.push('page: ' + error.message))
  page.on('console', (message) => { if (message.type() === 'error') errors.push('console: ' + message.text()) })
  page.on('requestfailed', (request) => errors.push('request: ' + request.url()))
  await page.goto(BASE + '?debug=1&auto=1&seed=FIXED&tier=' + FUNCTIONAL_TIER, { waitUntil: 'domcontentloaded', timeout: 120_000 })
  await page.waitForFunction(() => window.RAFFI_WORLD?.ready && window.RAFFI_WORLD.stats().drawCalls > 0, null, { timeout: 120_000 })
  await page.evaluate(async () => {
    window.RAFFI_WORLD.dismissDialogue()
    // Cache only a reference for synchronous polling; never mutate engine state.
    window.__ONBOARDING_STATE__ = (await import('/world/engine/state.js')).state
  })
  playbackEvidence.push(await page.evaluate((requestedTier) => {
    const canvas = document.querySelector('#view')
    const gl = canvas.getContext('webgl2')
    const info = gl?.getExtension('WEBGL_debug_renderer_info')
    return {
      requestedTier, actualQuality: window.RAFFI_WORLD.stats().quality,
      renderer: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl?.getParameter(gl.RENDERER),
      viewport: { width: innerWidth, height: innerHeight },
      url: location.href,
    }
  }, FUNCTIONAL_TIER))
  assert.equal(playbackEvidence.at(-1).actualQuality, { low: 'performance', medium: 'balanced', high: 'high' }[FUNCTIONAL_TIER], 'requested functional graphics tier was not applied')
  if (CPU_RATE > 1) {
    const session = await context.newCDPSession(page)
    await session.send('Emulation.setCPUThrottlingRate', { rate: CPU_RATE })
  }
  return page
}

// The engine buffers key edges until the next game frame. GPU-bound CI can take
// longer than 70–180ms to render one frame, so wall-clock sleeps race live state.
// Two completed frames also let prompts reflect a mount/exit handled in frame one.
async function waitGameFrames(page, count = 2) {
  const target = await page.evaluate((frames) => window.__ONBOARDING_STATE__.frame + frames, count)
  await page.waitForFunction((frame) => window.__ONBOARDING_STATE__.frame >= frame, target, { timeout: STEP_TIMEOUT })
}

async function waitGameTime(page, seconds) {
  const target = await page.evaluate((duration) => window.__ONBOARDING_STATE__.time + duration, seconds)
  // Physics accepts at most eight 60Hz ticks per rendered frame. A CPU renderer
  // can take seconds per frame, so wall time alone is not a simulation deadline.
  // Keep a hard bound: a paused/stuck game must still fail, never be advanced here.
  const frameMs = await page.evaluate(() => window.__ONBOARDING_STATE__.stats.frameMs || 0)
  const timeout = Math.min(120_000, Math.max(STEP_TIMEOUT, Math.ceil(seconds * 60 / 8) * frameMs * 3))
  const started = Date.now()
  await page.waitForFunction((time) => window.__ONBOARDING_STATE__.time >= time, target, { timeout })
  playbackEvidence.push({ simulationSeconds: seconds, wallMs: Date.now() - started, timeoutMs: timeout, observedFrameMs: frameMs })
}

async function pressKey(page, key) {
  await page.keyboard.press(key)
  await waitGameFrames(page)
}

async function waitPaused(page, expected) {
  await page.waitForFunction((paused) =>
    window.RAFFI_WORLD.getState().paused === paused &&
    document.querySelector('#pause').classList.contains('hidden') !== paused,
    expected, { timeout: STEP_TIMEOUT })
}


try {
const desktopContext = await browser.newContext({ viewport: { width: 1280, height: 720 } })
const desktop = await readyPage(desktopContext)

const initial = await desktop.evaluate(() => ({
  objective: document.querySelector('#objective')?.textContent,
  label: document.querySelector('#minimap-label')?.textContent,
  radius: getComputedStyle(document.querySelector('#minimap-canvas')).borderRadius,
}))
assert.match(initial.objective, /CHOOSE A RIDE OR TAKE THE SUBWAY/)
assert.match(initial.label, /CRIB GARAGE/)
assert.notEqual(initial.radius, '0px')

// Pause controls must update live state and preserve keyboard navigation.
await pressKey(desktop, 'Tab')
await waitPaused(desktop, true)
assert.equal(await desktop.evaluate(async () => (await import('/world/engine/state.js')).state.paused), true)
assert.equal(await desktop.locator('#pause').isVisible(), true)
await desktop.screenshot({ path: OUT + '/raffi-world-pause-desktop.png' })
await desktop.locator('[data-pause="resume"]').click()
await waitPaused(desktop, false)
assert.equal(
  await desktop.evaluate(async () => (await import('/world/engine/state.js')).state.paused),
  false,
  'pause RESUME button did not unpause the game'
)
assert.equal(await desktop.locator('#pause').isVisible(), false)

await pressKey(desktop, 'Tab')
// CI runners can take longer than one frame to service the key edge. Wait for
// the observable focus contract instead of racing it with a fixed sleep.
await desktop.waitForFunction(
  () => document.activeElement?.getAttribute('data-pause') === 'resume',
  null,
  { timeout: 5_000 },
)
const gradeButton = desktop.locator('[data-pause="grade"]')
assert.equal(
  await desktop.evaluate(() => document.activeElement?.getAttribute('data-pause')),
  'resume',
  'pause did not focus RESUME on open'
)
await desktop.keyboard.press('Tab')
await waitGameFrames(desktop)
// The usable City map is the next pause action; Tab must remain in the modal.
const nextPause = await desktop.evaluate(() => document.activeElement?.getAttribute('data-pause'))
assert.equal(nextPause, 'map', 'Tab did not reach the City map action')
assert.equal(await desktop.evaluate(async () => (await import('/world/engine/state.js')).state.paused), true)
for (const expected of ['DUSK', 'HAZE', 'NIGHT', 'AUTO']) {
  await gradeButton.click()
  await waitGameFrames(desktop)
  assert.match(
    await gradeButton.textContent(),
    new RegExp(expected),
    `pause grade did not show ${expected}`
  )
  const forced = await desktop.evaluate(async () => (await import('/world/engine/state.js')).state.grade.forced)
  assert.equal(
    forced,
    expected === 'AUTO' ? null : expected.toLowerCase(),
    `pause grade state did not become ${expected}`
  )
}
// Map, saves and cheats are now working pause actions; no fake Quit control.
for (const action of ['map', 'saves', 'cheats']) assert.equal(await desktop.locator(`[data-pause="${action}"]`).isEnabled(), true)
assert.equal(await desktop.locator('[data-pause="quit"]').count(), 0)
await desktop.locator('[data-pause="map"]').click()
assert.equal(await desktop.locator('#world-map').isVisible(), true)
await desktop.locator('#world-map-back').click()
assert.equal(await desktop.locator('#pause').isVisible(), true)
const rewindBtn = desktop.locator('[data-pause="rewind"]')
assert.match(await rewindBtn.textContent(), /REWIND/)
await pressKey(desktop, 'Escape')
await desktop.waitForFunction(() => window.RAFFI_WORLD.getState().paused === false, null, { timeout: 5_000 })
assert.equal(await desktop.evaluate(async () => (await import('/world/engine/state.js')).state.paused), false)
assert.equal(await desktop.locator('#pause').isVisible(), false)

const board = hub.rides.find((ride) => ride.archetype === 'skateboard')
await desktop.evaluate(({ x, z }) => window.RAFFI_WORLD.teleport(x, z), board.at)
await waitGameFrames(desktop)
// The prompt names E, the key the opening card teaches. Space rides too.
assert.match(await desktop.locator('#interaction-prompt').textContent(), /^\s*E\s+RIDE SKATEBOARD\s*$/)
await pressKey(desktop, 'Space')
await waitGameFrames(desktop)
assert.equal((await desktop.evaluate(() => window.RAFFI_WORLD.getState())).player.vehicle, 'skateboard')
assert.match(await desktop.locator('#interaction-prompt').textContent(), /E.*EXIT SKATEBOARD/s)

// A visible EXIT affordance must be live immediately, and the same parked
// ride must be available again as soon as the player steps off. This guards
// the complete mount -> exit -> remount state cycle, not merely first mount.
await pressKey(desktop, 'e')
await waitGameFrames(desktop)
assert.equal(
  (await desktop.evaluate(() => window.RAFFI_WORLD.getState())).player.vehicle,
  null,
  'fresh skateboard mount ignored its first exit press'
)
await pressKey(desktop, 'Space')
await waitGameFrames(desktop)
assert.equal(
  (await desktop.evaluate(() => window.RAFFI_WORLD.getState())).player.vehicle,
  'skateboard',
  'same skateboard could not be remounted after exit'
)
// Read the actual 60 Hz charge and flight. A quick Space press to mount
// cannot auto-fire the ollie, even on a slow software renderer.
await desktop.evaluate(async () => { window.__RIDER__ = (await import('/world/game/player.js')).player })
assert.equal(await desktop.evaluate(() => window.__RIDER__.skate.charge), null)
await desktop.keyboard.down('Space')
await waitGameTime(desktop, .4)
assert.equal(await desktop.evaluate(() => window.__RIDER__.skate.charge), .35)
assert.match(await desktop.locator('#skate-line').innerText(), /RELEASE TO POP/)
await desktop.keyboard.up('Space')
await desktop.waitForFunction(() => window.__RIDER__.vehicle?.boardAirborne &&
  window.__RIDER__.skatePose.boardHop > .4, null, { timeout: STEP_TIMEOUT })
assert.equal((await desktop.evaluate(() => window.RAFFI_WORLD.getState())).player.vehicle, 'skateboard')
await desktop.screenshot({ path: OUT + '/board-ollie-desktop.png' })
await waitGameTime(desktop, 1)
assert.equal(await desktop.evaluate(() => window.__RIDER__.vehicle.boardAirborne), false)
const beforeBoard = await desktop.evaluate(() => window.RAFFI_WORLD.getState().player)
await desktop.keyboard.down('w')
await waitGameTime(desktop, 1.8)
await desktop.keyboard.up('w')
const afterBoard = await desktop.evaluate(() => window.RAFFI_WORLD.getState().player)
const boardDistance = Math.hypot(afterBoard.x - beforeBoard.x, afterBoard.z - beforeBoard.z)
assert.ok(boardDistance > 2.5, `skateboard did not move (${boardDistance.toFixed(2)}m)`)
assert.match(await desktop.locator('#objective').textContent(), /DEAL CLOCK/)

await desktop.evaluate(() => window.RAFFI_WORLD.dismissDialogue())
await pressKey(desktop, 'e')
await waitGameFrames(desktop)
const movingBoardExit = await desktop.evaluate(() => window.RAFFI_WORLD.getState().player)
assert.equal(
  movingBoardExit.vehicle,
  null,
  'E did not dismount the skateboard'
)
assert.equal(movingBoardExit.speed, 0, 'skateboard velocity leaked into on-foot movement')
assert.match(await desktop.locator('#interaction-prompt').textContent(), /RIDE SKATEBOARD/)
await pressKey(desktop, 'Space')
await waitGameFrames(desktop)
assert.equal(
  (await desktop.evaluate(() => window.RAFFI_WORLD.getState())).player.vehicle,
  'skateboard',
  'moving skateboard could not be remounted after exit'
)
await pressKey(desktop, 'e')
await waitGameFrames(desktop)
assert.equal((await desktop.evaluate(() => window.RAFFI_WORLD.getState())).player.vehicle, null)

const cribCar = hub.rides.find((ride) => ride.archetype === 'grand-tourer')
await desktop.evaluate(({ x, z }) => window.RAFFI_WORLD.teleport(x, z), cribCar.at)
await waitGameFrames(desktop)
await pressKey(desktop, 'e')
await waitGameFrames(desktop)
assert.equal((await desktop.evaluate(() => window.RAFFI_WORLD.getState())).player.vehicle, 'grand-tourer')
assert.match(await desktop.locator('#interaction-prompt').textContent(), /E.*EXIT GRAND TOURER/s)
await pressKey(desktop, 'e')
await waitGameFrames(desktop)
assert.equal(
  (await desktop.evaluate(() => window.RAFFI_WORLD.getState())).player.vehicle,
  null,
  'fresh travel-vehicle mount ignored its first exit press'
)
await pressKey(desktop, 'e')
await waitGameFrames(desktop)
assert.equal(
  (await desktop.evaluate(() => window.RAFFI_WORLD.getState())).player.vehicle,
  'grand-tourer',
  'same travel vehicle could not be remounted after exit'
)
await desktop.keyboard.down('w')
await waitGameTime(desktop, 0.7)
await desktop.keyboard.up('w')
const movingCar = await desktop.evaluate(async () => {
  window.__CRIB_CAR__ = window.__RIDER__.vehicle
  window.__BASIS__ = (await import('/world/engine/camera.js')).movementBasis
  return window.RAFFI_WORLD.getState().player
})
assert.ok(movingCar.speed > 0.25, `travel vehicle did not move before exit (${movingCar.speed})`)
await pressKey(desktop, 'e')
await waitGameFrames(desktop)
// Let the driver finish the tuck and the empty car brake on the live clock.
// Parking, teleporting or mounting the car here would hide a broken coast.
await desktop.waitForFunction(() => {
  const rider = window.__RIDER__
  return !rider.vehicle && !rider.traversal.roll && !window.__CRIB_CAR__.coastingOut &&
    window.__ONBOARDING_STATE__.player.speed === 0
}, null, { timeout: STEP_TIMEOUT })
await waitGameFrames(desktop)
const movingCarExit = await desktop.evaluate(() => window.RAFFI_WORLD.getState().player)
assert.equal(
  movingCarExit.vehicle,
  null,
  'moving travel vehicle did not exit'
)
assert.equal(movingCarExit.speed, 0, 'travel-vehicle velocity leaked into on-foot movement')
const stopped = await desktop.evaluate(() => {
  const { x, z, speed } = window.__CRIB_CAR__
  return { x, z, speed }
})
assert.equal(stopped.speed, 0)
assert.ok(Math.hypot(stopped.x - movingCar.x, stopped.z - movingCar.z) > .1, 'empty car stopped on exit')
assert.doesNotMatch(await desktop.locator('#interaction-prompt').textContent(), /EXIT GRAND TOURER/)
await desktop.screenshot({ path: OUT + '/grand-tourer-coast.png' })

// At speed the car can roll beyond the 3 m interaction radius. Walk to the
// actual car using the chase camera basis, then verify the prompt and E again.
for (let step = 0; step < 24; step++) {
  const { dx, dz, basis, ready } = await desktop.evaluate(() => {
    const car = window.__CRIB_CAR__, p = window.__ONBOARDING_STATE__.player
    return { dx: car.x - p.x, dz: car.z - p.z, basis: window.__BASIS__(),
      ready: window.__RIDER__.nearbyVehicle === car && !!document.querySelector('#interaction-prompt.show') }
  })
  if (ready) break
  const { rx, rz, fx, fz } = basis
  const right = dx * rx + dz * rz, forward = dx * fx + dz * fz
  const min = Math.hypot(dx, dz) * .36
  const keys = []
  if (Math.abs(right) > min) keys.push(right > 0 ? 'd' : 'a')
  if (Math.abs(forward) > min) keys.push(forward > 0 ? 'w' : 's')
  for (const key of keys) await desktop.keyboard.down(key)
  try { await waitGameTime(desktop, .3) }
  finally { for (const key of keys) await desktop.keyboard.up(key) }
}
await waitGameFrames(desktop)
assert.ok(await desktop.locator('#interaction-prompt.show').isVisible())
assert.match(await desktop.locator('#interaction-prompt').textContent(), /DRIVE GRAND TOURER/)
await pressKey(desktop, 'e')
await waitGameFrames(desktop)
assert.equal(
  (await desktop.evaluate(() => window.RAFFI_WORLD.getState())).player.vehicle,
  'grand-tourer',
  'moving travel vehicle could not be remounted after exit'
)
assert.ok(await desktop.evaluate(() => window.__RIDER__.vehicle === window.__CRIB_CAR__))
const parkedCribCar = await desktop.evaluate(() => {
  const { x, z } = window.RAFFI_WORLD.getState().player
  return { x, z }
})
await pressKey(desktop, 'e')
await waitGameFrames(desktop)
assert.equal((await desktop.evaluate(() => window.RAFFI_WORLD.getState())).player.vehicle, null)

await desktop.evaluate(({ x, z }) => window.RAFFI_WORLD.teleport(x, z), hub.transit.at)
await desktop.evaluate(() => window.RAFFI_WORLD.dismissDialogue())
await pressKey(desktop, 'e')
await desktop.waitForFunction(() => !document.querySelector('#travel').classList.contains('hidden'), null, { timeout: 4_000 })
await desktop.waitForFunction(() => document.querySelector('#travel').classList.contains('hidden'), null, { timeout: 5_000 })
const arrived = await desktop.evaluate(() => window.RAFFI_WORLD.getState().player)
assert.ok(Math.hypot(arrived.x - dealClock.marker.x, arrived.z - dealClock.marker.z) <= 8, 'subway arrived outside mission interaction range')

await desktop.evaluate(() => window.RAFFI_WORLD.dismissDialogue())
await waitGameFrames(desktop)
assert.match(await desktop.locator('#interaction-prompt').textContent(), /START DEAL CLOCK/)
await pressKey(desktop, 'Space')
await waitGameFrames(desktop)
assert.equal((await desktop.evaluate(() => window.RAFFI_WORLD.missionSnapshot())).status, 'briefing')
await pressKey(desktop, 'e')
await waitGameFrames(desktop)
assert.equal((await desktop.evaluate(() => window.RAFFI_WORLD.missionSnapshot())).status, 'briefing')
assert.equal(await desktop.locator('#subtitle-text').textContent(), dialogue.lines[dealClock.startLine].text)
assert.equal(await desktop.locator('#subtitle').evaluate((element) => element.classList.contains('show')), true)
assert.equal(await desktop.locator('#subtitle-kicker').textContent(), 'INCOMING CALL')
assert.equal(await desktop.locator('#subtitle-speaker').textContent(), dialogue.speakers.manager.label)
await pressKey(desktop, 'e')
await waitGameFrames(desktop)
assert.equal((await desktop.evaluate(() => window.RAFFI_WORLD.missionSnapshot())).status, 'active')

// Runtime retry, not merely a fresh pure-core object: fail the live run, close
// the authored failure call, re-enter the marker, and accept a second briefing.
await desktop.evaluate(async () => {
  const { updateMissions } = await import('/world/game/missions.js')
  updateMissions(165)
})
assert.equal((await desktop.evaluate(() => window.RAFFI_WORLD.missionSnapshot())).active, null)
assert.match(await desktop.locator('#objective').textContent(), /TRY AGAIN · DEAL CLOCK/)
await desktop.evaluate(() => window.RAFFI_WORLD.dismissDialogue())
await waitGameFrames(desktop)
assert.match(await desktop.locator('#interaction-prompt').textContent(), /START DEAL CLOCK/)
await pressKey(desktop, 'Space')
await waitGameFrames(desktop)
assert.equal((await desktop.evaluate(() => window.RAFFI_WORLD.missionSnapshot())).status, 'briefing')
await pressKey(desktop, 'e')
await waitGameFrames(desktop)
await pressKey(desktop, 'e')
await waitGameFrames(desktop)
assert.equal((await desktop.evaluate(() => window.RAFFI_WORLD.missionSnapshot())).status, 'active')
const firstStopLabel = await desktop.locator('#minimap-label').textContent()
assert.match(firstStopLabel, /STOP 1/)

await desktop.evaluate(({ x, z }) => window.RAFFI_WORLD.teleport(x, z), dealClock.startVehicle.at)
await pressKey(desktop, 'e')
await waitGameFrames(desktop)
assert.equal((await desktop.evaluate(() => window.RAFFI_WORLD.getState())).player.vehicle, dealClock.startVehicle.archetype)
assert.equal(await desktop.locator('#minimap-label').textContent(), firstStopLabel, 'mounting the loaner reset the active GPS stop')
await pressKey(desktop, 'Space')
await waitGameFrames(desktop)
assert.equal(
  (await desktop.evaluate(() => window.RAFFI_WORLD.getState())).player.vehicle,
  dealClock.startVehicle.archetype,
  'Space handbrake ejected the car driver'
)

let previousStop = null
for (let stopNumber = 1; stopNumber <= 4; stopNumber++) {
  const waypoint = await desktop.evaluate(() => window.RAFFI_WORLD.getWaypoint())
  assert.match(waypoint.label, new RegExp(`STOP ${stopNumber}`))
  if (previousStop) assert.notDeepEqual({ x: waypoint.x, z: waypoint.z }, previousStop)
  previousStop = { x: waypoint.x, z: waypoint.z }
  await desktop.evaluate(async ({ x, z }) => {
    const { player } = await import('/world/game/player.js')
    player.vehicle.x = x
    player.vehicle.z = z
    player.vehicle.speed = 0
    player.vehicle.mesh.position.set(x, 0, z)
  }, waypoint)
  await waitGameFrames(desktop)
  const stopSnapshot = await desktop.evaluate(() => window.RAFFI_WORLD.missionSnapshot())
  if (stopNumber < 4) {
    assert.equal(
      stopSnapshot.completedPoints.length,
      stopNumber,
      `GPS ${waypoint.label} did not advance (${JSON.stringify(stopSnapshot)})`
    )
  } else {
    assert.ok(
      stopSnapshot.completed.includes('deal-clock'),
      `final GPS stop did not complete DEAL CLOCK (${JSON.stringify(stopSnapshot)})`
    )
  }
}

const finished = await desktop.evaluate(() => ({
  mission: window.RAFFI_WORLD.missionSnapshot(),
  state: window.RAFFI_WORLD.getState(),
}))
assert.equal(finished.mission.active, null)
assert.ok(finished.mission.completed.includes('deal-clock'))
// Every lobby was reached at rest: smooth handoffs draw no Heat.
assert.equal(finished.state.compliance.tier, 0, 'smooth DEAL CLOCK handoffs drew Heat')

// --- COMPLIANCE pursuit / calendar catch ------------------------------------
async function advancePursuit(page, seconds, pull = false) {
  const steps = Math.ceil(seconds / 0.05)
  await page.evaluate(async ({ steps: n, pull: doPull }) => {
    const { updatePursuit, debugPullPursuersToPlayer } = await import('/world/game/pursuit.js')
    for (let i = 0; i < n; i++) {
      if (doPull) debugPullPursuersToPlayer()
      updatePursuit(0.05)
    }
  }, { steps, pull })
}

// Tier 1: drone pursues past hold without catching.
await desktop.evaluate(() => window.RAFFI_WORLD.setComplianceTier(1))
await waitGameFrames(desktop)
let pursuit = await desktop.evaluate(() => window.RAFFI_WORLD.pursuitSnapshot())
assert.equal(pursuit.roster.kinds.drone, 1, 'tier 1 must compile one drone')
assert.equal(pursuit.roster.canCatch, 0, 'tier 1 must not be catch-capable')
await advancePursuit(desktop, 3.0, true)
pursuit = await desktop.evaluate(() => window.RAFFI_WORLD.pursuitSnapshot())
assert.notEqual(pursuit.phase, 'catching', 'Tier 1 must never enter catch phase')
assert.equal(pursuit.contact.caught, false, 'Tier 1 contact must never catch')
assert.equal((await desktop.evaluate(() => window.RAFFI_WORLD.getState())).compliance.tier, 1)

// Tier 2: catch only after full hold. The player is still parked in the DEAL
// CLOCK loaner, stopped, so the police can make the arrest (police-core).
const loanerArchetype = await desktop.evaluate(async () => {
  const { player } = await import('/world/game/player.js')
  window.__ONBOARDING_LOANER__ = player.vehicle
  return player.vehicle?.archetypeId
})
assert.equal(loanerArchetype, dealClock.startVehicle.archetype, 'expected to wait out tier 2 in the loaner')
await desktop.evaluate(() => window.RAFFI_WORLD.setComplianceTier(2))
await waitGameFrames(desktop)
pursuit = await desktop.evaluate(() => window.RAFFI_WORLD.pursuitSnapshot())
assert.equal(pursuit.roster.kinds.foot, 1)
const hold = pursuit.tuning.caughtHoldSeconds
await advancePursuit(desktop, Math.max(0.1, hold - 0.3), true)
pursuit = await desktop.evaluate(() => window.RAFFI_WORLD.pursuitSnapshot())
assert.equal(pursuit.contact.caught, false, 'tier 2 must not catch before hold completes')
assert.ok(pursuit.contact.hold > 0, 'tier 2 contact hold must accumulate')
await advancePursuit(desktop, 0.5, true)
// Allow catch sequence to start
await advancePursuit(desktop, 0.2, true)
pursuit = await desktop.evaluate(() => window.RAFFI_WORLD.pursuitSnapshot())
assert.ok(
  pursuit.phase === 'catching' || pursuit.phase === 'fade-out' || pursuit.phase === 'fade-in' || pursuit.phase === 'idle',
  'tier 2 full hold should enter catch sequence'
)
// Drain catch fade to restore control
for (let i = 0; i < 40; i++) {
  await advancePursuit(desktop, 0.1, false)
  pursuit = await desktop.evaluate(() => window.RAFFI_WORLD.pursuitSnapshot())
  if (pursuit.phase === 'idle' && (await desktop.evaluate(() => window.RAFFI_WORLD.getState())).compliance.tier === 0) break
}
assert.equal((await desktop.evaluate(() => window.RAFFI_WORLD.getState())).compliance.tier, 0, 'catch must clear COMPLIANCE')
assert.equal(pursuit.phase, 'idle', 'catch fade must complete and return control')
// An arrest takes you out of the car: you walk away from it.
assert.equal((await desktop.evaluate(() => window.RAFFI_WORLD.getState())).player.vehicle, null, 'an arrest must take the player out of the car')
await desktop.screenshot({ path: OUT + '/raffi-world-pursuit-catch-desktop.png' })

// Tier 3: exactly one sedan.
await desktop.evaluate(() => window.RAFFI_WORLD.setComplianceTier(3))
await waitGameFrames(desktop)
pursuit = await desktop.evaluate(() => window.RAFFI_WORLD.pursuitSnapshot())
assert.equal(pursuit.roster.kinds.vehicle, 1, 'tier 3 must be exactly one sedan')
assert.equal(pursuit.active.filter((a) => a.kind === 'vehicle').length, 1)
assert.ok(
  pursuit.active[0].distance > pursuit.active[0].interceptRadius,
  `sedan must not spawn already inside intercept (${pursuit.active[0].distance} vs ${pursuit.active[0].interceptRadius})`
)

// Tier 4 counts (multi-sedan surround approach — honest multi-unit chase).
await desktop.evaluate(() => window.RAFFI_WORLD.setComplianceTier(4))
await waitGameFrames(desktop)
pursuit = await desktop.evaluate(() => window.RAFFI_WORLD.pursuitSnapshot())
assert.equal(pursuit.roster.kinds.vehicle, 3, 'tier 4 must compile three sedans')
assert.equal(pursuit.active.filter((a) => a.kind === 'vehicle').length, 3)

// A mission flag with no live run has no job to call off, so a catch leaves the
// flag and its waypoint alone. (An arrest during a real run calls the job off:
// street-crime-browser-smoke.mjs.)
await desktop.evaluate(async () => {
  const { state } = await import('/world/engine/state.js')
  state.mission.active = 'deal-clock'
  window.RAFFI_WORLD.setWaypoint({ x: 60, z: -380 }, 'DEAL CLOCK · STOP 2')
  window.RAFFI_WORLD.setComplianceTier(2)
})
await waitGameFrames(desktop)
const missionLabelBefore = await desktop.locator('#minimap-label').textContent()
await advancePursuit(desktop, 3.0, true)
for (let i = 0; i < 40; i++) {
  await advancePursuit(desktop, 0.1, false)
  if ((await desktop.evaluate(() => window.RAFFI_WORLD.pursuitSnapshot())).phase === 'idle') break
}
assert.equal(
  await desktop.evaluate(async () => (await import('/world/engine/state.js')).state.mission.active),
  'deal-clock',
  'catch must preserve active mission id'
)
assert.equal(
  await desktop.locator('#minimap-label').textContent(),
  missionLabelBefore,
  'catch must preserve active mission waypoint'
)
await desktop.evaluate(async () => {
  const { state } = await import('/world/engine/state.js')
  state.mission.active = null
})

// Budgets at max implemented multi-unit tier.
await desktop.evaluate(() => window.RAFFI_WORLD.setComplianceTier(4))
await waitGameFrames(desktop)
const pursuitBudget = await desktop.evaluate(() => window.RAFFI_WORLD.stats())
assert.ok(pursuitBudget.drawCalls < 250, `pursuit draws ${pursuitBudget.drawCalls} >= 250`)
assert.ok(pursuitBudget.visibleTriangles < 150_000, `pursuit tris ${pursuitBudget.visibleTriangles} >= 150000`)
await desktop.evaluate((g) => window.RAFFI_WORLD.setGrade(g), 'dusk')
await desktop.screenshot({ path: OUT + '/raffi-world-pursuit-desktop-dusk.png' })
await desktop.evaluate((g) => window.RAFFI_WORLD.setGrade(g), 'night')
await desktop.screenshot({ path: OUT + '/raffi-world-pursuit-desktop-night.png' })

// --- Reply All Repaint: clear COMPLIANCE after a chase -----------------------
// Free-roam guidance must point at an authored shop without hardcoding coords
// in the engine (data-driven nearest shop).
await desktop.evaluate(() => window.RAFFI_WORLD.dismissDialogue())
await waitGameFrames(desktop)
const repaintGuide = await desktop.evaluate(() => ({
  label: document.querySelector('#minimap-label')?.textContent,
  waypoint: window.RAFFI_WORLD.getWaypoint(),
  compliance: window.RAFFI_WORLD.getState().compliance,
}))
assert.ok(repaintGuide.compliance.tier > 0, 'the chase above should leave nonzero COMPLIANCE for the repaint loop')
assert.match(repaintGuide.label || '', /REPLY ALL REPAINT/i, 'nonzero COMPLIANCE without active mission must route to Reply All Repaint')
assert.ok(repaintGuide.waypoint, 'repaint guidance missing waypoint')
assert.ok(
  repaintShops.some((shop) =>
    Math.hypot(shop.at.x - repaintGuide.waypoint.x, shop.at.z - repaintGuide.waypoint.z) < 0.5
  ),
  'repaint waypoint is not an authored shop from data/world.json'
)

// Back into the mission loaner the arrest left at the kerb (generated mesh
// with paint ranges), with the same live E interaction. Officers pulled onto
// the car by the debug hook shove it along, so walk to where it ended up.
await desktop.evaluate(() => {
  const loaner = window.__ONBOARDING_LOANER__
  window.RAFFI_WORLD.teleport(loaner.x, loaner.z)
})
await waitGameFrames(desktop)
await pressKey(desktop, 'e')
await waitGameFrames(desktop)
assert.equal(
  (await desktop.evaluate(() => window.RAFFI_WORLD.getState())).player.vehicle,
  dealClock.startVehicle.archetype
)

const paintBefore = await desktop.evaluate(async () => {
  const { player } = await import('/world/game/player.js')
  const color = player.vehicle.mesh.geometry.getAttribute('color')
  const range = player.vehicle.mesh.userData.paintRanges.hull
  const sample = []
  for (let i = range.start; i < Math.min(range.start + 6, range.end); i++) {
    sample.push(color.getX(i), color.getY(i), color.getZ(i))
  }
  return {
    sample,
    paint: player.vehicle.mesh.userData.paint ? [...player.vehicle.mesh.userData.paint] : null,
    archetype: player.vehicle.archetypeId,
  }
})

// Active-mission waypoint preservation: raise heat mid-mission is covered above
// via STOP labels; re-check with an explicit active run + shop teleport.
await desktop.evaluate(() => {
  window.RAFFI_WORLD.setComplianceTier(2)
})
await desktop.evaluate(async () => {
  const { startMission, missionSnapshot } = await import('/world/game/missions.js')
  // Mission already completed — use debug compliance only for foot/speed negatives.
})

// On-foot negative: exit, sit in bay, must not clear.
await pressKey(desktop, 'e')
await waitGameFrames(desktop)
assert.equal((await desktop.evaluate(() => window.RAFFI_WORLD.getState())).player.vehicle, null)
await desktop.evaluate((shop) => {
  window.RAFFI_WORLD.setComplianceTier(3)
  window.RAFFI_WORLD.teleport(shop.at.x, shop.at.z)
}, nearestShopToSpawn)
await waitGameTime(desktop, 0.35)
assert.equal(
  (await desktop.evaluate(() => window.RAFFI_WORLD.getState())).compliance.tier,
  3,
  'on-foot Reply All Repaint entry cleared COMPLIANCE'
)

// The earlier drive moved the crib car away from its authored spawn. Return to
// its actual parked position, then use the same live E interaction to remount.
await desktop.evaluate(({ x, z }) => window.RAFFI_WORLD.teleport(x, z), parkedCribCar)
await waitGameFrames(desktop)
await pressKey(desktop, 'e')
await waitGameFrames(desktop)
assert.equal((await desktop.evaluate(() => window.RAFFI_WORLD.getState())).player.vehicle, 'grand-tourer')

// High-speed negative: enter bay too fast — must not clear. Street traffic
// turns through this bay, so the decision is read on the same tick, and the
// car then backs out to where it was parked, stopped, before the live game can
// run it into a passing car and leave it crawling in the bay (which is an
// honest clear, and would use up the one the next check makes).
const highSpeedTier = await desktop.evaluate(async ({ shop, parked }) => {
  const { player } = await import('/world/game/player.js')
  const { updateCompliance } = await import('/world/game/compliance.js')
  const { state } = await import('/world/engine/state.js')
  const place = (x, z, speed) => {
    player.vehicle.x = x
    player.vehicle.z = z
    player.vehicle.speed = speed
    player.vehicle.mesh.position.set(x, 0, z)
    state.player.x = x
    state.player.z = z
    state.player.speed = speed
  }
  place(shop.at.x, shop.at.z, 12)
  updateCompliance(0.016)
  const tier = state.compliance.tier
  place(parked.x, parked.z, 0)
  return tier
}, { shop: nearestShopToSpawn, parked: parkedCribCar })
assert.equal(highSpeedTier, 3, 'high-speed bay drive-through cleared COMPLIANCE')
assert.equal(
  (await desktop.evaluate(() => window.RAFFI_WORLD.getState())).compliance.tier,
  3,
  'backing out of the bay cleared COMPLIANCE'
)

// Honest clear: crawl into bay with heat.
const paintMountedBefore = await desktop.evaluate(async () => {
  const { player } = await import('/world/game/player.js')
  const color = player.vehicle.mesh.geometry.getAttribute('color')
  const range = player.vehicle.mesh.userData.paintRanges.hull
  const sample = []
  for (let i = range.start; i < Math.min(range.start + 8, range.end); i++) {
    sample.push(color.getX(i), color.getY(i), color.getZ(i))
  }
  return { sample, paint: player.vehicle.mesh.userData.paint ? [...player.vehicle.mesh.userData.paint] : null }
})

await desktop.evaluate(async (shop) => {
  const { player } = await import('/world/game/player.js')
  const { updateCompliance } = await import('/world/game/compliance.js')
  player.vehicle.x = shop.at.x
  player.vehicle.z = shop.at.z
  player.vehicle.speed = 0.4
  player.vehicle.mesh.position.set(shop.at.x, 0, shop.at.z)
  const { state } = await import('/world/engine/state.js')
  state.player.x = shop.at.x
  state.player.z = shop.at.z
  state.player.speed = 0.4
  updateCompliance(0.016)
}, nearestShopToSpawn)
await waitGameFrames(desktop)

const cleared = await desktop.evaluate(async () => {
  const { player } = await import('/world/game/player.js')
  const color = player.vehicle.mesh.geometry.getAttribute('color')
  const range = player.vehicle.mesh.userData.paintRanges.hull
  const sample = []
  for (let i = range.start; i < Math.min(range.start + 8, range.end); i++) {
    sample.push(color.getX(i), color.getY(i), color.getZ(i))
  }
  return {
    compliance: window.RAFFI_WORLD.getState().compliance,
    snap: window.RAFFI_WORLD.complianceSnapshot(),
    sample,
    paint: player.vehicle.mesh.userData.paint ? [...player.vehicle.mesh.userData.paint] : null,
    pipsOn: [...document.querySelectorAll('#compliance .cl-pips i.on')].length,
  }
})
assert.equal(cleared.compliance.tier, 0, 'parked repaint did not reset COMPLIANCE tier')
assert.equal(cleared.compliance.heat, 0, 'parked repaint did not reset COMPLIANCE heat')
assert.equal(cleared.pipsOn, 0, 'HUD COMPLIANCE pips did not clear')
assert.ok(cleared.snap.clearCount >= 1, 'compliance clear was not counted')
const paintChanged =
  JSON.stringify(cleared.sample) !== JSON.stringify(paintMountedBefore.sample) ||
  JSON.stringify(cleared.paint) !== JSON.stringify(paintMountedBefore.paint)
assert.ok(
  paintChanged && cleared.paint,
  'vehicle colour buffer / paint metadata did not change after Reply All Repaint: ' +
    JSON.stringify({ before: paintMountedBefore.paint, after: cleared.paint, clears: cleared.snap.clearCount })
)
const afterRepaintPursuit = await desktop.evaluate(() => window.RAFFI_WORLD.pursuitSnapshot())
assert.equal(
  afterRepaintPursuit.active.length,
  0,
  'repaint must cancel pursuit and despawn active pursuers'
)
assert.equal(afterRepaintPursuit.phase, 'idle', 'repaint must leave pursuit idle')

// One-shot latch: remain stopped with re-applied heat — no second clear.
await desktop.evaluate(() => window.RAFFI_WORLD.setComplianceTier(2))
await desktop.evaluate(async () => {
  const { updateCompliance } = await import('/world/game/compliance.js')
  updateCompliance(0.016)
})
assert.equal(
  (await desktop.evaluate(() => window.RAFFI_WORLD.getState())).compliance.tier,
  2,
  'remaining in the bay re-triggered clear while latched'
)

// Leave bay, re-enter with heat — second clear allowed.
await desktop.evaluate(async (shop) => {
  const { player } = await import('/world/game/player.js')
  const { updateCompliance } = await import('/world/game/compliance.js')
  const { state } = await import('/world/engine/state.js')
  const x = shop.at.x + 40
  const z = shop.at.z
  player.vehicle.x = x
  player.vehicle.z = z
  player.vehicle.speed = 0.2
  player.vehicle.mesh.position.set(x, 0, z)
  state.player.x = x
  state.player.z = z
  updateCompliance(0.016)
}, nearestShopToSpawn)
await desktop.evaluate(async (shop) => {
  const { player } = await import('/world/game/player.js')
  const { updateCompliance } = await import('/world/game/compliance.js')
  const { state } = await import('/world/engine/state.js')
  player.vehicle.x = shop.at.x
  player.vehicle.z = shop.at.z
  player.vehicle.speed = 0.2
  player.vehicle.mesh.position.set(shop.at.x, 0, shop.at.z)
  state.player.x = shop.at.x
  state.player.z = shop.at.z
  updateCompliance(0.016)
}, nearestShopToSpawn)
assert.equal(
  (await desktop.evaluate(() => window.RAFFI_WORLD.getState())).compliance.tier,
  0,
  're-entry with COMPLIANCE did not clear after leave'
)

// Active mission waypoint must not be overwritten by repaint guidance.
await desktop.evaluate(() => window.RAFFI_WORLD.setComplianceTier(3))
await desktop.evaluate(async () => {
  // Force an active mission snapshot waypoint via public API if possible.
  const snap = window.RAFFI_WORLD.missionSnapshot()
  if (!snap.completed.includes('deal-clock')) return
})
// Use setWaypoint after marking mission active through state for the guard.
const missionLabel = 'DEAL CLOCK · STOP 1'
await desktop.evaluate(async (label) => {
  const { state } = await import('/world/engine/state.js')
  state.mission.active = 'deal-clock'
  window.RAFFI_WORLD.setWaypoint({ x: 60, z: -380 }, label)
  const { updateCompliance } = await import('/world/game/compliance.js')
  updateCompliance(0.016)
}, missionLabel)
assert.equal(
  await desktop.locator('#minimap-label').textContent(),
  missionLabel,
  'repaint guidance overwrote an active mission waypoint'
)
await desktop.evaluate(async () => {
  const { state } = await import('/world/engine/state.js')
  state.mission.active = null
})

// Visual evidence at a generated shop — dusk + night, desktop.
for (const grade of ['dusk', 'night']) {
  await desktop.evaluate(async (payload) => {
    window.RAFFI_WORLD.setGrade(payload.grade)
    const { player } = await import('/world/game/player.js')
    const { state } = await import('/world/engine/state.js')
    player.vehicle.x = payload.shop.at.x
    player.vehicle.z = payload.shop.at.z
    player.vehicle.speed = 0
    player.vehicle.mesh.position.set(payload.shop.at.x, 0, payload.shop.at.z)
    state.player.x = payload.shop.at.x
    state.player.z = payload.shop.at.z
  }, { grade, shop: nearestShopToSpawn })
  await waitGameFrames(desktop)
  await desktop.screenshot({ path: OUT + `/raffi-world-repaint-desktop-${grade}.png` })
}

const budgets = await desktop.evaluate(() => window.RAFFI_WORLD.stats())
assert.ok(budgets.drawCalls < 250, `draw calls ${budgets.drawCalls} >= 250`)
assert.ok(budgets.visibleTriangles < 150_000, `triangles ${budgets.visibleTriangles} >= 150000`)

await desktop.screenshot({ path: OUT + '/raffi-world-onboarding-desktop.png' })
await desktopContext.close()

const mobileContext = await browser.newContext({
  viewport: { width: 390, height: 844 },
  screen: { width: 390, height: 844 },
  hasTouch: true,
  isMobile: true,
  deviceScaleFactor: 1,
})
const mobile = await readyPage(mobileContext)
await mobile.addStyleTag({ content: '#debug { display: none !important; }' })
const mobileInitial = await mobile.evaluate(() => ({
  objective: document.querySelector('#objective')?.textContent,
  distance: document.querySelector('#minimap-distance')?.textContent,
}))
assert.match(mobileInitial.objective, /CHOOSE A RIDE OR TAKE THE SUBWAY/)
assert.ok(Number.parseInt(mobileInitial.distance, 10) < 100, `opening walk is too far (${mobileInitial.distance})`)
// Jump stays under the same thumb when All restores Run to its left.
async function footButtons(expanded) {
  await mobile.locator('#touch.on-foot').waitFor()
  assert.equal(await mobile.locator('#game-question').isVisible(), false)
  if (expanded) await wakeTools(mobile)
  const buttons = await mobile.locator('#touch button:visible, #game-question:visible').evaluateAll(nodes =>
    Object.fromEntries(nodes.map(el => {
      const { x, y, width, height } = el.getBoundingClientRect()
      const hit = el.contains(document.elementFromPoint(x + width / 2, y + height / 2))
      return [el.id, { text: el.textContent.trim(), x, y, width, height, hit }]
    })))
  const expected = ['btn-jump', 'btn-phone', 'btn-pause']
  if (buttons['btn-action']) {
    assert.ok(buttons['btn-action'].text && buttons['btn-action'].text !== '—', 'empty context button')
    expected.push('btn-action')
  } else if (expanded) expected.push('btn-slide')
  if (expanded) expected.push('btn-radio', 'btn-cam', 'btn-punch', 'btn-second')
  assert.deepEqual(Object.keys(buttons).sort(), expected.sort(), 'unexpected controls on foot')
  for (const [id, box] of Object.entries(buttons)) {
    assert.ok(box.hit && box.width >= 44 && box.height >= 44, `${id} needs a clear 44px target`)
  }
  const jump = buttons['btn-jump']
  if (expanded) {
    const run = buttons['btn-second']
    assert.equal(run.text, 'RUN')
    assert.ok(run.x + run.width < jump.x && run.y === jump.y, 'Run should sit to the left of Jump')
    assert.deepEqual([run.width, run.height], [jump.width, jump.height])
  }
  return jump
}
async function swipeToSlide(selector) {
  const button = mobile.locator(selector)
  await button.evaluate(async el => {
    const { bus } = await import('/world/engine/state.js')
    const presses = []
    const off = bus.on('input', name => {
      if (name === 'jump' || name === 'slide') presses.push(name)
    })
    window.readSwipe = () => { off(); return presses }
    // Supply the drag during the actual touch-down. Waiting a CDP round
    // trip between moves can turn a quick swipe into a hold on software GL.
    el.addEventListener('pointerdown', e => {
      for (const dy of [24, 36]) el.dispatchEvent(new PointerEvent('pointermove', {
        pointerId: e.pointerId, pointerType: 'touch', buttons: 1,
        clientX: e.clientX, clientY: e.clientY + dy, bubbles: true, cancelable: true,
      }))
    }, { once: true })
  })
  await button.tap()
  await mobile.waitForFunction(() => window.__ONBOARDING_STATE__.player.traversal.phase === 'slide')
  await mobile.waitForFunction(() => window.__ONBOARDING_STATE__.player.traversal.phase === 'ground')
  assert.deepEqual(await mobile.evaluate(() => window.readSwipe()), ['slide'], selector + ' swipe')
}
const simpleJump = await footButtons(false)
assert.equal(simpleJump.text, 'JUMP')
assert.equal(await mobile.locator('#zoom-controls').isVisible(), false)
await mobile.screenshot({ path: OUT + '/raffi-world-simple-mobile.png' })
assert.equal(await mobile.locator('#btn-pause').isVisible(), true, 'touch viewport has no way to open pause')
const mobilePauseBox = await mobile.locator('#btn-pause').boundingBox()
assert.ok(
  mobilePauseBox && mobilePauseBox.x >= 0 && mobilePauseBox.y >= 0 &&
    mobilePauseBox.x + mobilePauseBox.width <= 390 && mobilePauseBox.y + mobilePauseBox.height <= 844,
  `touch pause control is out of bounds (${JSON.stringify(mobilePauseBox)})`
)
// A thumb rests on the glass for a tenth of a second, and PAUSE acts on
// touch-down. The browser's click for the tap comes after the lift. It must
// not reach the page, where it would land on the menu that just opened.
await mobile.evaluate(() => {
  window.__strayClicks = []
  document.addEventListener('click', (event) => window.__strayClicks.push(event.target.id || event.target.className || event.target.tagName), true)
})
const thumb = await mobileContext.newCDPSession(mobile)
await thumb.send('Input.dispatchTouchEvent', {
  type: 'touchStart', touchPoints: [{ x: mobilePauseBox.x + mobilePauseBox.width / 2, y: mobilePauseBox.y + mobilePauseBox.height / 2, id: 1 }],
})
await mobile.waitForTimeout(110)
await thumb.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
await thumb.detach()
await waitPaused(mobile, true)
await mobile.waitForTimeout(400)
assert.deepEqual(await mobile.evaluate(() => window.__strayClicks), [], 'the PAUSE tap fell through to what was under the thumb')
assert.equal(
  await mobile.evaluate(async () => (await import('/world/engine/state.js')).state.paused),
  true,
  'touch PAUSE control did not pause the game'
)
assert.equal(await mobile.locator('#pause').isVisible(), true)
await mobile.screenshot({ path: OUT + '/raffi-world-pause-mobile.png' })
assert.ok(await mobile.locator('[data-pause="cheats"]').isVisible())
const extras = mobile.locator('[data-pause="extras"]')
assert.equal(await extras.getAttribute('aria-pressed'), 'false')
const zoom = mobile.locator('#zoom-amount')
const initialZoom = await zoom.textContent()
const cameraDistance = () => mobile.evaluate(async () => (await import('/world/engine/camera.js')).cam.pinch)
const originalDistance = await cameraDistance()
await mobile.locator('#btn-zoom-in').tap()
assert.ok(Number.parseInt(await zoom.textContent(), 10) > Number.parseInt(initialZoom, 10))
assert.ok(await cameraDistance() < originalDistance, 'zoom readout changed without moving the camera')
await mobile.locator('#btn-zoom-out').tap()
assert.equal(await zoom.textContent(), initialZoom)
assert.ok(Math.abs(await cameraDistance() - originalDistance) < 1e-6)
await extras.tap()
assert.equal(await extras.getAttribute('aria-pressed'), 'true')
await mobile.locator('[data-pause="resume"]').tap()
await waitPaused(mobile, false)
await mobile.locator('#btn-punch').waitFor()
assert.deepEqual(await footButtons(true), simpleJump, 'restoring Run moved the jumping thumb')
await swipeToSlide('#btn-second')
await mobile.locator('#btn-pause').tap()
await waitPaused(mobile, true)
await extras.tap()
assert.equal(await extras.getAttribute('aria-pressed'), 'false')
await mobile.locator('[data-pause="resume"]').tap()
await waitPaused(mobile, false)
assert.equal(
  await mobile.evaluate(async () => (await import('/world/engine/state.js')).state.paused),
  false,
  'touch RESUME control did not unpause the game'
)
assert.equal(await mobile.locator('#pause').isVisible(), false)
await mobile.locator('#btn-punch').waitFor({ state: 'hidden' })
assert.deepEqual(await footButtons(false), simpleJump)
await swipeToSlide('#btn-jump[data-swipe]')
await mobile.evaluate(({ x, z }) => window.RAFFI_WORLD.teleport(x, z), board.at)
await waitGameFrames(mobile)
const promptLayout = await mobile.evaluate(() => {
  const box = (selector) => document.querySelector(selector).getBoundingClientRect().toJSON()
  return { prompt: box('#interaction-prompt'), action: box('#btn-action') }
})
const promptActionOverlap =
  Math.min(promptLayout.prompt.right, promptLayout.action.right) >
    Math.max(promptLayout.prompt.left, promptLayout.action.left) &&
  Math.min(promptLayout.prompt.bottom, promptLayout.action.bottom) >
    Math.max(promptLayout.prompt.top, promptLayout.action.top)
assert.equal(
  promptActionOverlap,
  false,
  `mobile ride prompt overlaps its action button (${JSON.stringify(promptLayout)})`
)
await mobile.locator('#btn-action').tap()
await waitGameFrames(mobile)
assert.equal((await mobile.evaluate(() => window.RAFFI_WORLD.getState())).player.vehicle, 'skateboard')

assert.equal(await mobile.locator('#btn-exit').isVisible(), true)
await mobile.locator('#btn-exit').tap()
await waitGameFrames(mobile)
assert.equal(
  (await mobile.evaluate(() => window.RAFFI_WORLD.getState())).player.vehicle,
  null,
  'fresh touch skateboard mount ignored its visible EXIT button'
)
await mobile.locator('#btn-action').tap()
await waitGameFrames(mobile)
assert.equal(
  (await mobile.evaluate(() => window.RAFFI_WORLD.getState())).player.vehicle,
  'skateboard',
  'touch could not remount the same skateboard after exit'
)

// Ride/manager captions are nonblocking: they must not turn GAS into NEXT or
// hide the driving controls while the mission clock continues.
assert.match(await mobile.locator('#btn-action').textContent(), /KICK/)
for (const [id, name] of [['jump', 'OLLIE'], ['punch', 'GRAB'], ['slide', 'MANUAL'], ['second', 'FLIP']]) {
  const button = mobile.locator('#btn-' + id)
  assert.equal(await button.innerText(), name)
  assert.ok(await button.evaluate(el => {
    const r = el.getBoundingClientRect()
    return r.width >= 44 && r.height >= 44 && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === el
  }), 'board control must be tappable: ' + name)
}
// Let the 320 ms step-on clip settle, then check the planted pose.
// Import once. Playwright's polling loop checks the return value for
// truthiness, so an async predicate can finish on a Promise of false.
const boardView = await mobile.evaluateHandle(async () => {
  const { player } = await import('/world/game/player.js')
  const { gfx } = await import('/world/engine/render.js')
  return { player, scene: gfx.scene }
})
await mobile.waitForFunction(({ player, scene }) => {
  const { x, z } = scene.getObjectByName('player-character').position
  // On a quick remount the root can already be close during the exit.
  return player.vehicle?.kind === 'skateboard' && window.RAFFI_WORLD.characterStats().boardMounted &&
    Math.hypot(x - player.vehicle.x, z - player.vehicle.z) < .12
}, boardView, { timeout: STEP_TIMEOUT })
await boardView.dispose()
// Let the last interpolated poses reach the compositor. Test both
// rendered ankles against the actual deck, independent of controller position.
await waitGameFrames(mobile, 3)
await mobile.locator('#speedo').waitFor({ state: 'visible' })
const planted = await mobile.evaluate(async () => {
  const { player } = await import('/world/game/player.js')
  const { gfx } = await import('/world/engine/render.js')
  const rider = gfx.scene.getObjectByName('player-character')
  const deck = player.vehicle.mesh
  if (!window.RAFFI_WORLD.characterStats().boardMounted) throw new Error('Board mounting did not settle')
  return ['foot_l', 'foot_r'].map(name => {
    const foot = rider.getObjectByName(name)
    const point = deck.worldToLocal(foot.getWorldPosition(foot.position.clone()))
    return { x: point.x, z: point.z }
  })
})
assert.ok(planted.every(p => Math.abs(p.x) < .11 && Math.abs(Math.abs(p.z) - .225) < .08)
  && planted[0].z * planted[1].z < 0, 'shoes missed the trucks ' + JSON.stringify(planted))
const boardSpeedClear = await mobile.locator('#speedo').evaluate(el => {
  const s = el.getBoundingClientRect()
  return ['.hud-top-left', '#minimap-canvas', '#game-question', '#btn-zoom-in'].every(selector => {
    const box = document.querySelector(selector).getBoundingClientRect()
    return box.right <= s.left || box.left >= s.right || box.bottom <= s.top || box.top >= s.bottom
  })
})
assert.ok(boardSpeedClear, 'the speed badge covered navigation on a phone')
await mobile.screenshot({ path: OUT + '/board-controls-phone.png' })
assert.equal((await mobile.locator('#touch').getAttribute('class') || '').includes('dialogue'), false)
assert.equal(await mobile.locator('#btn-second').isVisible(), true)
await wakeTools(mobile)
assert.equal(await mobile.locator('#btn-radio').isVisible(), true)
assert.equal(await mobile.locator('#btn-cam').isVisible(), true)
const beforeMobileGas = await mobile.evaluate(() => window.RAFFI_WORLD.getState().player)
// Use a browser touch contact, including hit testing and pointer capture. A DOM
// mousedown is not a touch hold and cannot exercise the mobile ownership path.
const gasBounds = await mobile.locator('#btn-action').boundingBox()
assert.ok(gasBounds, 'mobile throttle has no tappable bounds')
const touchSession = await mobileContext.newCDPSession(mobile)
await touchSession.send('Input.dispatchTouchEvent', {
  type: 'touchStart', touchPoints: [{ x: gasBounds.x + gasBounds.width / 2, y: gasBounds.y + gasBounds.height / 2, id: 1 }],
})
try {
  await waitGameTime(mobile, 1.1)
} finally {
  await touchSession.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await touchSession.detach()
}
await waitGameFrames(mobile)
const afterMobileGas = await mobile.evaluate(() => window.RAFFI_WORLD.getState().player)
assert.equal((await mobile.evaluate(() => window.RAFFI_WORLD.getState())).player.vehicle, 'skateboard', 'touch GAS ejected rider')
assert.ok(
  Math.hypot(afterMobileGas.x - beforeMobileGas.x, afterMobileGas.z - beforeMobileGas.z) > 0.7,
  'nonblocking caption stole mobile throttle'
)
assert.equal(await mobile.locator('#btn-exit').isVisible(), false, 'EXIT covers the view while rolling')
await brakeToStop(mobile)
assert.equal(await mobile.locator('#btn-exit').isVisible(), true)
await mobile.evaluate(() => window.RAFFI_WORLD.dismissDialogue())
await mobile.locator('#btn-exit').tap()
await waitGameFrames(mobile)
assert.equal((await mobile.evaluate(() => window.RAFFI_WORLD.getState())).player.vehicle, null)

await mobile.evaluate(async () => {
  const { bus } = await import('/world/engine/state.js')
  bus.emit('dialogue', { id: 'garage-choice', blocking: true })
})
await waitGameFrames(mobile)
assert.equal(await mobile.locator('#touch').getAttribute('class'), 'dialogue')
assert.equal(await mobile.locator('#btn-second').isVisible(), false)
assert.equal(await mobile.locator('#btn-radio').isVisible(), false)
assert.equal(await mobile.locator('#btn-cam').isVisible(), false)
const mobileLayout = await mobile.evaluate(() => {
  const rect = (selector) => {
    const box = document.querySelector(selector).getBoundingClientRect()
    return { left: box.left, top: box.top, right: box.right, bottom: box.bottom }
  }
  return { map: rect('#minimap'), dialogue: rect('#subtitle'), action: rect('#btn-action') }
})
assert.ok(mobileLayout.map.left >= 0 && mobileLayout.map.right <= 390)
assert.ok(mobileLayout.dialogue.left >= 0 && mobileLayout.dialogue.right <= 390)
assert.ok(
  mobileLayout.dialogue.bottom < mobileLayout.action.top,
  `dialogue overlaps touch action button (${JSON.stringify(mobileLayout)})`
)
await mobile.screenshot({ path: OUT + '/raffi-world-onboarding-mobile.png' })

// Reply All Repaint visual check on 390×844 — car in bay, dusk/night grades.
await mobile.evaluate(() => window.RAFFI_WORLD.dismissDialogue())
const mobileCar = hub.rides.find((ride) => ride.archetype === 'grand-tourer')
await mobile.evaluate(({ x, z }) => window.RAFFI_WORLD.teleport(x, z), mobileCar.at)
await waitGameFrames(mobile)
await mobile.locator('#btn-action').tap()
await waitGameFrames(mobile)
assert.equal((await mobile.evaluate(() => window.RAFFI_WORLD.getState())).player.vehicle, 'grand-tourer')
await mobile.evaluate(() => window.RAFFI_WORLD.setComplianceTier(2))
await mobile.evaluate(async (shop) => {
  const { player } = await import('/world/game/player.js')
  const { updateCompliance } = await import('/world/game/compliance.js')
  const { state } = await import('/world/engine/state.js')
  player.vehicle.x = shop.at.x
  player.vehicle.z = shop.at.z
  player.vehicle.speed = 0.3
  player.vehicle.mesh.position.set(shop.at.x, 0, shop.at.z)
  state.player.x = shop.at.x
  state.player.z = shop.at.z
  updateCompliance(0.016)
}, nearestShopToSpawn)
assert.equal((await mobile.evaluate(() => window.RAFFI_WORLD.getState())).compliance.tier, 0)
for (const grade of ['dusk', 'night']) {
  await mobile.evaluate((g) => window.RAFFI_WORLD.setGrade(g), grade)
  await waitGameFrames(mobile)
  await mobile.screenshot({ path: OUT + `/raffi-world-repaint-mobile-${grade}.png` })
}

// Exercise the real caption queue without waiting for a random street line.
const notices = await mobile.evaluate(async () => {
  const { bus } = await import('/world/engine/state.js')
  window.RAFFI_WORLD.dismissDialogue()
  bus.emit('dialogue', { text: 'Easy on the brakes.' })
  bus.emit('toast', 'First cue')
  bus.emit('toast', 'Last cue')
  const line = document.querySelector('#subtitle.caption.show #subtitle-text')?.textContent
  const overlap = !!document.querySelector('#toast.show')
  window.RAFFI_WORLD.dismissDialogue()
  return { line, overlap, next: document.querySelector('#toast.show')?.textContent }
})
assert.deepEqual(notices, { line: 'Easy on the brakes.', overlap: false, next: 'Last cue' })

await mobileContext.close()

assert.deepEqual(errors, [])
await fs.writeFile(OUT + '/playback-evidence.json', JSON.stringify({ commit: process.env.RAFFI_BUILD_SHA || null, browser: browser.version(), functionalTier: FUNCTIONAL_TIER, measurement: 'Functional software/hardware playback; not an FPS or Medium geometry-budget certification.', playbackEvidence, errors }, null, 2))
console.info('RAFFI WORLD onboarding smoke: pause, rides, subway, DEAL CLOCK, Reply All Repaint, and mobile controls passed')
} catch (error) {
  const pages = browser.contexts().flatMap((context) => context.pages())
  for (const [index, page] of pages.entries()) {
    if (page.isClosed()) continue
    const prefix = `${OUT}/raffi-world-failure-${index}`
    await page.screenshot({ path: prefix + '.png', timeout: 20_000 }).catch(() => {})
    const evidence = await page.evaluate(async () => {
      const { state } = await import('/world/engine/state.js')
      const { input } = await import('/world/engine/input.js')
      return {
        frame: state.frame, time: state.time, paused: state.paused,
        state: window.RAFFI_WORLD?.getState(), mission: window.RAFFI_WORLD?.missionSnapshot(),
        pressed: [...input.pressed], held: [...input.held],
        focus: { tag: document.activeElement?.tagName, id: document.activeElement?.id, pauseAction: document.activeElement?.getAttribute('data-pause') },
        pause: document.querySelector('#pause')?.outerHTML,
        prompt: document.querySelector('#interaction-prompt')?.textContent,
        objective: document.querySelector('#objective')?.textContent,
      }
    }).catch((failure) => ({ captureError: failure.message }))
    await fs.writeFile(prefix + '.json', JSON.stringify({ commit: process.env.RAFFI_BUILD_SHA || null, error: error.stack, errors, cpuRate: CPU_RATE, functionalTier: FUNCTIONAL_TIER, browser: browser.version(), playbackEvidence, ...evidence }, null, 2))
  }
  throw error
} finally {
  await browser.close()
}
