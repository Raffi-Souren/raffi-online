#!/usr/bin/env node

/** Browser smoke: boot + every authored mission kind via the debug API. */

import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import { chromium } from 'playwright'
import { frameProbe } from './frame-probe.mjs'
import { playDig } from './play-dig.mjs'
import { playRelay } from './play-relay.mjs'
import { playNeighbors } from './play-neighbors.mjs'
import { brakeToStop } from './touch-journey.mjs'

const BASE = process.env.RAFFI_WORLD_URL || 'http://127.0.0.1:3000/world/index.html'
const OUT = process.env.RAFFI_SMOKE_OUT || '/tmp/raffi-mission-campaign'
const MOBILE = process.env.RAFFI_CAMPAIGN_MOBILE === '1'
const missions = JSON.parse(await fs.readFile(new URL('../data/missions.json', import.meta.url), 'utf8'))
const { render: { budget } } = JSON.parse(await fs.readFile(new URL('../data/world.json', import.meta.url), 'utf8'))
await fs.mkdir(OUT, { recursive: true })

const executableCandidates = [
  process.env.RAFFI_AUDIT_CHROME,
  chromium.executablePath(),
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean)
let executablePath
for (const candidate of executableCandidates) {
  try { await fs.access(candidate); executablePath = candidate; break } catch {}
}

const browser = await chromium.launch({
  headless: true,
  ...(executablePath ? { executablePath } : {}),
  args: ['--no-sandbox', '--disable-dev-shm-usage', ...(process.env.RAFFI_GPU === 'metal' ? ['--use-angle=metal'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])],
})
const errors = []
const report = { platform: MOBILE ? 'phone' : 'desktop', missions: [], checks: [], errors }
let page

async function readyPage(mobile = MOBILE, storageState, hour) {
  const page = await (await browser.newContext(mobile
    ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, storageState }
    : { viewport: { width: 1280, height: 720 } })).newPage()
  page.on('pageerror', (error) => errors.push('page: ' + error.message))
  page.on('console', (message) => { if (message.type() === 'error') errors.push('console: ' + message.text()) })
  const url = new URL(BASE)
  url.searchParams.set('debug', '1')
  url.searchParams.set('auto', '1')
  url.searchParams.set('seed', 'FIXED')
  if (hour != null) url.searchParams.set('hour', String(hour))
  await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 120_000 })
  await page.waitForFunction(() => window.RAFFI_WORLD?.ready && window.RAFFI_WORLD.stats().drawCalls > 0, null, { timeout: 120_000 })
  await page.evaluate(async () => {
    window.RAFFI_WORLD.dismissDialogue()
    window.__CAMPAIGN_STATE__ = (await import('/world/engine/state.js')).state
    window.__CAMPAIGN_DIALOGUE__ = await import('/world/game/dialogue.js')
  })
  return page
}

async function frames(page, count = 2) {
  const target = await page.evaluate((n) => window.__CAMPAIGN_STATE__.frame + n, count)
  await page.waitForFunction((n) => window.__CAMPAIGN_STATE__.frame >= n, target, { timeout: 15_000 })
}

async function pressKey(page, key) {
  if (MOBILE && key === 'e') {
    const mounted = await page.evaluate(() => Boolean(window.RAFFI_WORLD.getState().player.vehicle))
    if (mounted) await brakeToStop(page)
    await page.locator(mounted ? '#btn-exit' : '#btn-action').tap()
  } else await page.keyboard.press(key)
  await frames(page)
}

async function finishDialogue(page) {
  await page.evaluate(async () => {
    const { advanceDialogue, isDialogueActive } = await import('/world/game/dialogue.js')
    for (let i = 0; i < 8 && isDialogueActive(); i++) {
      advanceDialogue()
      advanceDialogue()
    }
  })
  await frames(page)
}

/** The mission-passed call is a real player interaction, never a debug dismiss. */
async function finishRewardDialogue(page, touch = MOBILE) {
  for (let i = 0; i < 180; i++) {
    const current = await page.evaluate(() => ({
      active: window.__CAMPAIGN_DIALOGUE__.isDialogueActive(),
      blocking: window.__CAMPAIGN_DIALOGUE__.isDialogueBlocking(),
      time: window.__CAMPAIGN_STATE__.time,
    }))
    if (!current.active) return
    if (current.blocking) {
      if (touch) await page.locator('#btn-action').tap()
      else await page.keyboard.press('e')
      await frames(page)
    } else {
      await page.waitForFunction((time) => window.__CAMPAIGN_STATE__.time >= time, current.time + 0.3, { timeout: 15_000 })
    }
  }
  assert.fail('The mission-complete dialogue never released control through normal E/touch input')
}

// Closing the decks and reaching the exit both resolve on a simulation tick.
// Require the on-foot reward to appear before sending the player's NEXT input.
async function readMissionReward(page, id, touch = MOBILE) {
  await page.waitForFunction(
    (missionId) => window.RAFFI_WORLD.missionSnapshot().completed.includes(missionId)
      && window.__CAMPAIGN_DIALOGUE__.isDialogueBlocking(),
    id,
    { timeout: 15_000 },
  )
  await finishRewardDialogue(page, touch)
}

/** On a computer a briefing is the full box low on the screen, its Continue button under the words. */
async function checkBriefingBox(page) {
  await page.locator('#subtitle-next.ready:not([hidden])').waitFor()
  const box = await page.evaluate(() => {
    const rect = id => document.getElementById(id).getBoundingClientRect()
    const card = rect('subtitle'), words = rect('subtitle-text'), next = rect('subtitle-next')
    return { middle: (card.top + card.bottom) / 2 / innerHeight, gap: next.top - words.bottom,
      height: next.height, ink: getComputedStyle(document.getElementById('subtitle-next')).color }
  })
  assert.ok(box.middle > 0.6, 'the briefing sits at ' + box.middle.toFixed(2) + ' of the screen height')
  assert.ok(box.gap >= 0 && box.height >= 40, 'Continue covers the briefing: ' + JSON.stringify(box))
  assert.notEqual(box.ink, 'rgba(0, 0, 0, 0)', 'Continue has no visible label')
}

async function startOfferedAndAccept(page, id, approach = null) {
  const spec = missions.missions.find((mission) => mission.id === id)
  if (await page.evaluate(() => Boolean(window.RAFFI_WORLD.getState().player.vehicle))) await pressKey(page, 'e')
  const before = await page.evaluate(() => window.RAFFI_WORLD.missionSnapshot())
  assert.equal(before.offered, id, 'normal campaign offered ' + before.offered + ' instead of ' + id)
  assert.ok(before.available.includes(id), id + ' was offered but unavailable: ' + JSON.stringify(before))

  await page.evaluate(({ x, z }) => window.RAFFI_WORLD.teleport(x, z), approach || spec.marker)
  await frames(page)
  await pressKey(page, 'e')
  await page.waitForFunction(
    (missionId) => {
      const snap = window.RAFFI_WORLD.missionSnapshot()
      return snap.active === missionId && snap.status === 'briefing'
    },
    id,
    { timeout: 5_000 },
  )
  // Environmental captions can already be active when the briefing is queued.
  // Drain the queue through the real dialogue callbacks so mission activation
  // remains deterministic while still starting via the visible marker action.
  if (id === 'deal-clock' && !MOBILE) await checkBriefingBox(page)
  if (id === 'shootout') await page.screenshot({ path: `${OUT}/shootout-briefing.png`, style: '#debug { display: none !important }' })
  await finishDialogue(page)
  await page.waitForFunction(
    (missionId) => {
      const snap = window.RAFFI_WORLD.missionSnapshot()
      return snap.active === missionId && snap.status === 'active'
    },
    id,
    { timeout: 5_000 },
  )
  const snap = await page.evaluate(() => window.RAFFI_WORLD.missionSnapshot())
  assert.equal(snap.status, 'active', id + ' stayed in briefing: ' + JSON.stringify(snap))
  // Every driving mission must offer and mount its real generated loaner. The
  // route checks below move that vehicle; they never fabricate a physics stub.
  if (spec.startVehicle) {
    await page.evaluate(({ x, z }) => window.RAFFI_WORLD.teleport(x - 2.2, z), spec.startVehicle.at)
    await frames(page)
    await pressKey(page, 'e')
    assert.equal((await page.evaluate(() => window.RAFFI_WORLD.getState())).player.vehicle, spec.startVehicle.archetype, id + ' loaner could not be mounted')
  }
  report.missions.push({ id, ...snap, stats: await page.evaluate(() => window.RAFFI_WORLD.stats()) })
  await page.screenshot({ path: `${OUT}/${id}-active.png` })
  return snap
}

/** Arrives at a stop and returns the Heat that arrival drew. */
async function driveTo(page, point, approachSpeed = 6) {
  return page.evaluate(async ({ x, z, speed }) => {
    const { state } = await import('/world/engine/state.js')
    const { player } = await import('/world/game/player.js')
    const { updateMissions } = await import('/world/game/missions.js')
    state.paused = false
    state.mode = 'vehicle'
    state.player.x = x
    state.player.z = z
    if (!player.vehicle?.archetypeId) throw new Error('A generated loaner must be mounted before a route check')
    player.vehicle.x = x
    player.vehicle.z = z
    player.vehicle.speed = speed
    player.vehicle.mesh.position.set(x, 0, z)
    const heat = state.compliance.tier
    updateMissions(0.2)
    return state.compliance.tier - heat
  }, { ...point, speed: approachSpeed })
}

async function playRequest(page, touch) {
  // Let the passenger settle in with the loaner parked. Use the actual
  // station control and the same one-second confirmation as a player.
  const request = await page.evaluate(async () => {
    const { player } = await import('/world/game/player.js')
    const { data, state } = await import('/world/engine/state.js')
    const { updateMissions } = await import('/world/game/missions.js')
    // Parked means no cornering left over either, or the passenger keeps
    // saying "Ease turn" over the request.
    Object.assign(player.vehicle, { speed: 0, lateralAccel: 0, longitudinalAccel: 0 })
    const cue = () => document.querySelector('#courier[data-request] span')?.textContent
    for (let i = 0; i < 9 * 60 && !cue(); i++) updateMissions(1 / 60)
    const wanted = cue()?.match(/^Play (\w+) · \d+s$/)?.[1]
    const stations = data.radio.stations.filter(s => s.unlocked)
    const target = stations.find(s => s.id === wanted)
    if (!target || target.talkStation) throw new Error('Invalid engineer request: ' + cue())
    const current = stations.indexOf(data.radio.stations[state.radio.stationIndex])
    const taps = (stations.indexOf(target) - current + stations.length) % stations.length || stations.length
    return { wanted, taps }
  })
  if (touch) {
    // Reproduce the quiet HUD after several seconds of driving, even on
    // runners too slow to steer through the neighbourhood in real time.
    const usable = await page.evaluate(() => {
      const hud = document.getElementById('hud')
      const prior = hud.dataset.quiet
      hud.dataset.quiet = 'secondary objective'
      const button = document.getElementById('btn-radio')
      const radio = getComputedStyle(button).pointerEvents
      const { x, y, width, height } = button.getBoundingClientRect()
      const hit = button.contains(document.elementFromPoint(x + width / 2, y + height / 2))
      const cue = document.getElementById('courier')
      const fits = cue.scrollWidth <= cue.clientWidth + 1
      if (prior == null) delete hud.dataset.quiet
      else hud.dataset.quiet = prior
      return radio !== 'none' && hit && fits
    })
    assert.ok(usable, 'Slow Jam needs a tappable radio and a readable request while moving')
  }
  await page.screenshot({ path: OUT + (touch ? '/slow-jam-touch.png' : '/slow-jam-request.png') })
  for (let i = 0; i < request.taps; i++) {
    if (touch) {
      await page.locator('#btn-radio').tap()
      await frames(page)
    } else await pressKey(page, 'r')
  }
  await page.waitForFunction(() => document.querySelector('#courier span')?.textContent === 'Request played',
    null, { timeout: 15_000 })
  report.checks.push('Slow Jam tuned ' + request.wanted + ' using ' + (touch ? 'RADIO' : 'R'))
}

// Traverse with the same movement, collision and objective calls as the
// game. Step synchronously so the CI GPU speed cannot alter steering timing.
async function walkVault(page, points) {
  return page.evaluate(async points => {
    const { updatePlayer } = await import('/world/game/player.js')
    const { movementBasis } = await import('/world/engine/camera.js')
    const { activeInterior } = await import('/world/game/interiors.js')
    const { updateMissions, stationOpen } = await import('/world/game/missions.js')
    const { player, radio } = window.__CAMPAIGN_STATE__
    const collision = activeInterior().collision
    for (const [x, z] of points) {
      for (let tick = 0; tick <= 900; tick++) {
        if (stationOpen()) return true
        const dx = x - player.x, dz = z - player.z
        const d = Math.hypot(dx, dz)
        if (d < .35) break
        if (tick === 900) throw new Error('Blocked on tape floor ' + JSON.stringify([player.x, player.z, x, z]))
        const { fx, fz, rx, rz } = movementBasis()
        const move = { x: (dx * rx + dz * rz) / d, y: (dx * fx + dz * fz) / d }
        updatePlayer(1 / 60, { move }, collision, radio.beatPhase)
        updateMissions(1 / 60)
      }
    }
    return stationOpen()
  }, points)
}

async function patchTape(page, touch = false) {
  const tap = selector => page.locator(selector)[touch ? 'tap' : 'click']()
  await page.waitForSelector('#relay[open]')
  assert.ok(await page.locator('#relay-send').isDisabled())
  for (let i = 0; i < 27 && await page.locator('#relay-send').isDisabled(); i++) {
    await tap('#relay-hint')
    await tap('#patch-board .hinted')
  }
  assert.ok(await page.locator('#relay-send').isEnabled())
  await tap('#relay-send')
  await page.waitForSelector('#relay', { state: 'detached' })
}

async function loadCases(page) {
  await page.waitForSelector('#yard-load')
  const result = await page.evaluate(async () => {
    const { yardLoadSnapshot } = await import('/world/game/yard-load.js')
    let last
    for (let i = 0; i < 3600; i++) {
      const snap = yardLoadSnapshot()
      if (!snap) return last
      last = snap
      const button = document.querySelector('#yard-drop[data-ready="yes"]')
      if (button) button.click()
      await new Promise(requestAnimationFrame)
    }
    throw new Error('Hoist stuck ' + JSON.stringify(last))
  })
  assert.equal(result.mistakes, 0)
  assert.ok((await page.evaluate(() => window.RAFFI_WORLD.missionSnapshot())).loaded > .5)
}

try {
  page = await readyPage()
  const boot = await page.evaluate(() => ({
    interiors: window.RAFFI_WORLD.interiorSnapshot(),
    mission: window.RAFFI_WORLD.missionSnapshot(),
  }))
  // Every room a mission sends you into is built (shops and the barn are rooms too).
  const missionRooms = [...new Set(missions.missions.map((item) => item.interior).filter(Boolean))].sort()
  for (const room of missionRooms) assert.ok(boot.interiors.rooms.includes(room), room + ' is not built: ' + boot.interiors.rooms)
  assert.equal(boot.mission.offered, 'deal-clock')
  assert.deepEqual(boot.mission.available, ['deal-clock'])

  // DEAL CLOCK — enter through the normal marker/action/briefing path.
  await startOfferedAndAccept(page, 'deal-clock')
  const dealClock = missions.missions.find((item) => item.id === 'deal-clock')
  // Rush the first lobby at 27 mph: it draws Heat and the manager says so.
  // The rest are reached at 13 mph, and a smooth handoff draws none.
  const lobbies = dealClock.objectives.find((item) => item.kind === 'goto-vehicle').points
  const lobbyHeat = []
  for (const [index, point] of lobbies.entries()) {
    if (index === 0) await page.evaluate(async () => (await import('/world/game/dialogue.js')).dismissDialogue())
    lobbyHeat.push(await driveTo(page, point, index === 0 ? 12 : 6))
    if (index === 0) {
      await page.waitForFunction(() => /Too hot/.test(document.getElementById('subtitle-text')?.textContent || ''),
        null, { timeout: 10_000 })
    }
  }
  assert.deepEqual(lobbyHeat, [1, 0, 0, 0], 'DEAL CLOCK Heat should follow the handoff speed')
  await page.screenshot({ path: `${OUT}/deal-clock-complete-call.png` })
  await finishRewardDialogue(page)
  let snap = await page.evaluate(() => window.RAFFI_WORLD.missionSnapshot())
  assert.ok(snap.completed.includes('deal-clock'), 'deal-clock: ' + JSON.stringify(snap))
  assert.equal(snap.offered, 'crate-dig', 'deal-clock did not advance the normal campaign')
  const beforeResumeDrive = await page.evaluate(() => ({ ...window.__CAMPAIGN_STATE__.player, time: window.__CAMPAIGN_STATE__.time }))
  await page.keyboard.down('w')
  try {
    await page.waitForFunction((time) => window.__CAMPAIGN_STATE__.time >= time, beforeResumeDrive.time + 0.5, { timeout: 15_000 })
  } finally { await page.keyboard.up('w') }
  const afterResumeDrive = await page.evaluate(() => window.__CAMPAIGN_STATE__.player)
  assert.ok(Math.hypot(afterResumeDrive.x - beforeResumeDrive.x, afterResumeDrive.z - beforeResumeDrive.z) > 0.1, 'DEAL CLOCK complete left driving frozen after the reward call')
  report.checks.push('DEAL CLOCK rushed lobby draws Heat and a reaction, smooth ones none; fourth stop completes; reward call accepts normal E/touch; CRATE DIG unlocks and the mounted car drives again')

  // CRATE DIG: six people, each with their own way of handing over a part, then the mix.
  await startOfferedAndAccept(page, 'crate-dig')
  const crate = missions.missions.find((item) => item.id === 'crate-dig')
  const records = crate.objectives.find((item) => item.kind === 'collect').points
  const store = crate.objectives.find((item) => item.kind === 'goto').points[0]
  await finishDialogue(page)
  // Riding past somebody hands over nothing: parts are earned on foot.
  await driveTo(page, records[1], 9)
  await frames(page)
  assert.equal(await page.evaluate(() => window.RAFFI_WORLD.getState().player.vehicle), 'scooter')
  assert.deepEqual(await page.evaluate(() => window.RAFFI_WORLD.missionSnapshot().collected), [], 'a part came along for the ride')
  await pressKey(page, 'e')
  assert.equal(await page.evaluate(() => window.__CAMPAIGN_STATE__.mode), 'foot')
  /** Goes to a stop, asks with the action control and plays it. Shop work goes in by the front door. */
  async function dig(point, key, done) {
    const room = await page.evaluate(() => window.__CAMPAIGN_STATE__.interior?.id || null)
    if (point.room && !room) {
      await page.evaluate(({ x, z }) => window.RAFFI_WORLD.teleport(x, z), point)
      await frames(page)
      await pressKey(page, 'e')
      assert.equal(await page.evaluate(() => window.__CAMPAIGN_STATE__.interior?.id), point.room.id, 'the shop door did not open')
      await page.waitForFunction(async () => (await import('/world/game/interiors.js')).interiorById('b-side').shop.painted, null, { timeout: 30_000 })
    } else if (!point.room && room) await page.evaluate(() => window.RAFFI_WORLD.exitInterior())
    const at = point.room || point
    await page.evaluate(({ x, z }) => window.RAFFI_WORLD.teleport(x, z), at)
    await frames(page)
    await pressKey(page, 'e')
    if (point.station === 'tuner') {
      const greeting = page.locator('#dig-tuner .panel-say')
      await greeting.waitFor()
      assert.match(await greeting.textContent(), /Otis/, 'Winston remembers the earlier drum pickup')
    }
    const { said, take } = await playDig(page, point.station, { touch: MOBILE })
    await page.screenshot({ path: `${OUT}/crate-dig-${point.station}.png` })
    if (point.station === 'mix') {
      const press = selector => page.locator(selector)[MOBILE ? 'tap' : 'click']()
      assert.equal(await page.evaluate(() => document.activeElement?.id), 'dig-take', 'Enter should finish the mix, not step away')
      await press('#cut-open')
      await press('#cut-bass-1')
      await press('#cut-step-4')
      await page.screenshot({ path: `${OUT}/crate-dig-cut.png` })
      await press('#cut-back')
      assert.equal((await page.textContent('#dig-mix .panel-say')).trim(), said)
    }
    await take()
    await page.waitForFunction(done, key, { timeout: 15_000 })
    await finishDialogue(page)
    return said
  }
  report.dig = {}
  for (const [i, point] of records.entries()) {
    report.dig[point.station] = await dig(point, i, (index) => window.RAFFI_WORLD.missionSnapshot().collected.includes(index))
    const after = await page.evaluate(() => window.RAFFI_WORLD.missionSnapshot())
    assert.equal(after.collected.length, i + 1, `crate-dig ${point.station}: ` + JSON.stringify(after))
    assert.equal(after.active, 'crate-dig')
  }
  await dig(store, null, () => window.RAFFI_WORLD.missionSnapshot().completed.includes('crate-dig'))
  snap = await page.evaluate(() => window.RAFFI_WORLD.missionSnapshot())
  assert.equal(snap.offered, 'set-time', 'crate-dig did not advance the normal campaign')
  const kept = await page.evaluate(async () => {
    const { digSnapshot } = await import('/world/game/dig.js')
    return { ...digSnapshot(), saved: JSON.parse(localStorage.getItem('raffi-world:crate:v1')) }
  })
  assert.ok(kept.sides.includes(0) && kept.sides.includes(1), 'clean finds earned no B-sides: ' + JSON.stringify(kept))
  assert.deepEqual(kept.flips, kept.sides, 'a new B-side should be the one that plays')
  assert.ok(kept.answer?.length >= 3, 'the horn line was not kept')
  assert.deepEqual(kept.saved.sides, kept.sides)
  // The job leaves you in the shop. Go out the front and on with the night.
  await page.evaluate(() => { document.querySelector('#job-slip')?.click(); window.RAFFI_WORLD.exitInterior() })
  await frames(page)
  report.checks.push('CRATE DIG: riding past gives nothing; six stops and the mix are asked for and played by hand; clean finds earn B-sides that are saved and switched on')

  // SET TIME: the decks take the screen. Play the set through its own pads.
  await startOfferedAndAccept(page, 'set-time')
  snap = await page.evaluate(() => window.RAFFI_WORLD.missionSnapshot())
  assert.equal(snap.interior, 'club-floor')
  assert.equal(snap.setOpen, true, 'the decks did not come up: ' + JSON.stringify(snap))
  await page.waitForSelector('#set-time:not(.hidden) #st-start', { state: 'visible' })
  const played = await page.evaluate(() => window.RAFFI_WORLD.playSetTime('clean'))
  assert.equal(played.status, 'cleared', 'set-time: ' + JSON.stringify(played))
  await page.click('#st-continue')
  await page.waitForFunction(() => !window.RAFFI_WORLD.missionSnapshot().setOpen)
  await readMissionReward(page, 'set-time')
  snap = await page.evaluate(() => window.RAFFI_WORLD.missionSnapshot())
  assert.ok(snap.completed.includes('set-time'), 'set-time: ' + JSON.stringify(snap))
  assert.equal(snap.interior, null)
  assert.equal(snap.offered, 'cold-boot', 'set-time did not advance the normal campaign')

  // Return as a player who already cleared the DJ mission. Save inside,
  // load at the exterior door, book another set and continue the campaign.
  const clubShot = (name) => page.screenshot({
    path: OUT + '/club-' + name + '.png', style: '#debug { display: none !important }',
  })
  const viewport = page.viewportSize()
  const previousCamera = await page.evaluate(async () => {
    const { setCameraMode, cam } = await import('/world/engine/camera.js')
    const previous = cam.modeId
    setCameraMode('chase')
    return previous
  })
  report.clubVisits = []
  async function visitClub() {
    const entry = await frameProbe(page)
    await page.evaluate(() => window.RAFFI_WORLD.teleport(140, 167.4))
    await frames(page)
    await pressKey(page, 'e')
    await page.waitForFunction(() => window.RAFFI_WORLD.interiorSnapshot().active === 'club-floor')
    await frames(page, 6)
    assert.equal(await page.evaluate(() => window.RAFFI_WORLD.setTime().open), false)
    assert.equal(await page.evaluate(async () => {
      const { activeInterior } = await import('/world/game/interiors.js')
      return activeInterior().club.guests.filter(g => g.mesh.visible && g.mesh.userData.actorBatched).length
    }), 32)
    report.clubVisits.push(await entry())
  }
  await visitClub()
  await page.waitForFunction(() => window.RAFFI_WORLD.nearCharacterStats().active >= 12)
  await clubShot('door')
  await page.evaluate(() => window.RAFFI_WORLD.teleport(0, 4))
  await frames(page)
  await pressKey(page, 'e')
  assert.equal(await page.evaluate(async () => (await import('/world/game/club.js')).danceBeat() !== null), true)
  await clubShot('floor')
  assert.equal(await page.evaluate(() => window.RAFFI_WORLD.saveGame('slot-3').ok), true)
  const clubSave = await page.context().storageState()
  assert.equal(await page.evaluate(() => window.RAFFI_WORLD.loadGame('slot-3').ok), true)
  assert.equal(await page.evaluate(() => window.RAFFI_WORLD.interiorSnapshot().active), null)
  await page.setViewportSize({ width: 390, height: 844 })
  await visitClub()
  await clubShot('return-390')
  await page.evaluate(() => window.RAFFI_WORLD.teleport(0, -19.5))
  await frames(page, 6)
  await clubShot('booth-390')
  const cash = () => page.evaluate(async () => (await import('/world/game/life.js')).walletCash())
  const initial = await cash()
  for (const [id, how] of [['dawn', 'miss'], ['lorimer', 'clean']]) {
    await pressKey(page, 'e')
    await page.waitForSelector('#st-booking', { state: 'visible', timeout: 15000 })
    assert.equal(await page.locator('#st-booking option').count(), 4)
    await page.selectOption('#st-booking', id)
    assert.equal(await page.evaluate(() => window.RAFFI_WORLD.setTime().song), id)
    if (how === 'clean') await clubShot('bill-390')
    const result = await page.evaluate(style => window.RAFFI_WORLD.playSetTime(style), how)
    assert.equal(result.status, how === 'clean' ? 'cleared' : 'emptied')
    await page.click('#st-continue')
    await frames(page)
    assert.equal(await cash(), initial + (how === 'clean' ? 10 : 0))
  }
  await page.evaluate(() => window.RAFFI_WORLD.teleport(0, 35))
  await frames(page)
  await pressKey(page, 'e')
  await page.waitForFunction(() => !window.RAFFI_WORLD.interiorSnapshot().active)
  await page.setViewportSize(viewport)
  await page.evaluate(async id => (await import('/world/engine/camera.js')).setCameraMode(id), previousCamera)
  assert.equal(await page.evaluate(() => window.RAFFI_WORLD.missionSnapshot().offered), 'cold-boot')
  report.checks.push('Club re-entry, dance, saved campaign, two sets, pay and exit')

  // COLD BOOT
  await page.evaluate(async () => {
    const { cam, setCameraMode } = await import('/world/engine/camera.js')
    setCameraMode('chase')
    cam.manualFootLook = true
    cam.desiredYaw = cam.currentYaw = Math.PI
  })
  const terminal = await frameProbe(page)
  await startOfferedAndAccept(page, 'cold-boot', { x: 60, z: -201 })
  snap = await page.evaluate(() => window.RAFFI_WORLD.missionSnapshot())
  assert.equal(snap.interior, 'mainframe')
  await frames(page, 6)
  report.terminal = await terminal()
  await clubShot('vault')
  assert.equal(await walkVault(page, [[0, 32], [0,28]]), false)
  await frames(page, 5)
  await clubShot('tiles')
  assert.ok(await walkVault(page, [[-4,28], [-4,20], [4,20], [4,8], [0,8], [0,-3]]))
  assert.equal((await page.evaluate(() => window.RAFFI_WORLD.missionSnapshot())).station, 'patch')
  await clubShot('patch')
  await patchTape(page)
  report.checks.push('South lift, manual street orbit, 60 Hz vault walk, signal trace and send')
  await readMissionReward(page, 'cold-boot')
  snap = await page.evaluate(() => window.RAFFI_WORLD.missionSnapshot())
  assert.ok(snap.completed.includes('cold-boot'), 'cold-boot: ' + JSON.stringify(snap))

  // The nearest normal branch is YARD RUN. Its unlock token must not bypass
  // ESCORT's authored SHOOTOUT prerequisite.
  assert.equal(snap.offered, 'yard-run', 'COLD BOOT did not choose the nearest open branch')
  assert.deepEqual(snap.available.sort(), ['shootout', 'yard-run'])
  await startOfferedAndAccept(page, 'yard-run')
  const yard = missions.missions.find((item) => item.id === 'yard-run')
  for (const point of yard.objectives.find((item) => item.kind === 'goto-vehicle').points) {
    await driveTo(page, point)
    if (point === yard.objectives.find(item => item.kind === 'goto-vehicle').points[0]) {
      await clubShot('yard')
      await loadCases(page)
      // Let the chase rig settle after the assisted drive from the loaner.
      await frames(page, 18)
      await clubShot('cargo')
      assert.equal((await page.evaluate(() => window.RAFFI_WORLD.missionSnapshot())).completedPoints.length, 1)
    }
  }
  await finishDialogue(page)
  snap = await page.evaluate(() => window.RAFFI_WORLD.missionSnapshot())
  assert.ok(snap.completed.includes('yard-run'), 'yard-run: ' + JSON.stringify(snap))
  assert.ok(snap.unlocked.includes('escort'), 'yard-run should still issue its authored unlock token')
  assert.deepEqual(snap.available, ['shootout'], 'yard-run bypassed the SHOOTOUT prerequisite')
  assert.equal(snap.offered, 'shootout')

  // SHOOTOUT
  await startOfferedAndAccept(page, 'shootout')
  snap = await page.evaluate(() => window.RAFFI_WORLD.missionSnapshot())
  assert.equal(snap.interior, 'pitch')
  await page.waitForSelector('#shootout-view[data-phase="aim"]')
  await clubShot('pitch')
  await page.locator('#shot-' + (snap.shootout.dive < 0 ? 'right' : 'left')).click()
  await page.waitForFunction(() => {
    const shot = window.RAFFI_WORLD.missionSnapshot().shootout
    return shot?.scored === 1 && shot.phase === 'aim'
  })
  await page.evaluate(async () => {
    const { state } = await import('/world/engine/state.js')
    const missions = await import('/world/game/missions.js')
    state.paused = true
    missions.updateMissions(0.02)
    for (let i = 0; i < 8; i++) {
      const live = missions.missionSnapshot()
      if (live.completed.includes('shootout') || live.active !== 'shootout') break
      const dive = live.shootout?.dive || 1
      window.RAFFI_WORLD.noteAimLane(-dive)
      window.RAFFI_WORLD.noteMissionKick()
      missions.updateMissions(0.05)
      missions.updateMissions(0.85)
    }
    state.paused = false
  })
  await finishDialogue(page)
  snap = await page.evaluate(() => window.RAFFI_WORLD.missionSnapshot())
  assert.ok(snap.completed.includes('shootout'), 'shootout: ' + JSON.stringify(snap))
  assert.deepEqual(snap.available, ['escort'])
  assert.equal(snap.offered, 'escort')

  // Walk back in with the job done. The way out is offered on arrival, the lit
  // spot takes penalties, and a drag shoots them as at the bedroom hoop.
  const prompted = text => page.waitForFunction(text => {
    const prompt = document.querySelector('#interaction-prompt')
    return prompt.classList.contains('show') && prompt.textContent.includes(text)
  }, text)
  const inRoom = id => page.waitForFunction(id => window.RAFFI_WORLD.interiorSnapshot().active === id, id)
  await page.evaluate(() => window.RAFFI_WORLD.teleport(-420, 120))
  await prompted('ENTER THE BOWL')
  await pressKey(page, 'e')
  await inRoom('pitch')
  await prompted('EXIT')
  await page.waitForFunction(() => document.querySelector('#minimap-label').textContent === 'EXIT')
  assert.equal(await page.locator('#objective').isHidden(), true, 'a street errand is not this room’s business')
  await clubShot('pitch-exit')
  // Supplying an altitude here would leave the free camera enabled for the rest of the campaign.
  await page.evaluate(() => window.RAFFI_WORLD.teleport(0, 18))
  await prompted('TAKE PENALTIES')
  await pressKey(page, 'e')
  await page.waitForSelector('#shootout-view[data-phase="aim"]')
  for (let goals = 1; goals <= 3; goals++) {
    const { width, height } = page.viewportSize()
    const { dive } = (await page.evaluate(() => window.RAFFI_WORLD.missionSnapshot())).shootout
    await page.mouse.move(width / 2, height * .8)
    await page.mouse.down()
    await page.mouse.move(width / 2 - dive * width * .28, height * .6, { steps: 4 })
    await page.waitForFunction(side => document.querySelector('#shot-hint small').textContent === 'Let go to shoot ' + side, dive < 0 ? 'right' : 'left')
    await page.mouse.up()
    if (goals < 3) await page.waitForFunction(goals => {
      const shot = window.RAFFI_WORLD.missionSnapshot().shootout
      return shot?.scored === goals && shot.phase === 'aim'
    }, goals)
  }
  await page.waitForSelector('#shootout-view', { state: 'detached' })
  snap = await page.evaluate(() => window.RAFFI_WORLD.missionSnapshot())
  assert.equal(snap.interior, 'pitch', 'penalties end where you took them')
  assert.equal(snap.active, null)
  assert.equal(snap.offered, 'escort')
  await prompted('TAKE PENALTIES')
  await page.evaluate(() => window.RAFFI_WORLD.teleport(0, 31))
  await prompted('EXIT')
  await pressKey(page, 'e')
  await inRoom(null)
  assert.equal(await page.evaluate(async () => (await import('/world/engine/debug.js')).debugState.fly),
    false, 'leaving the pitch must return to the player camera')

  // ESCORT
  await startOfferedAndAccept(page, 'escort')
  const escort = missions.missions.find((item) => item.id === 'escort').objectives[0]
  await driveTo(page, escort.from)
  snap = await page.evaluate(() => window.RAFFI_WORLD.missionSnapshot())
  assert.equal(snap.escortBoarded, true, 'escort did not board: ' + JSON.stringify(snap))
  await playRequest(page, MOBILE)
  await driveTo(page, escort.to)
  await finishDialogue(page)
  snap = await page.evaluate(() => window.RAFFI_WORLD.missionSnapshot())
  assert.ok(snap.completed.includes('escort'), 'escort: ' + JSON.stringify(snap))
  assert.deepEqual(snap.available, ['blackout'], 'finale unlocked before every pre-finale mission')
  assert.equal(snap.offered, 'blackout')

  // BLACKOUT starts dark, at zero prior Heat. A stale pre-escalation
  // snapshot must not clear the escape objective on the activation tick.
  await page.evaluate(() => window.RAFFI_WORLD.setComplianceTier(0))
  await startOfferedAndAccept(page, 'blackout')
  const finale = missions.missions.find(item => item.id === 'blackout')
  const route = finale.objectives.find(item => item.kind === 'goto').points
  const booth = route.find(p => p.last)
  const relays = route.filter(p => p.relay)
  const press = selector => page.locator(selector)[MOBILE ? 'tap' : 'click']()
  const nightState = () => page.evaluate(async points => {
    const { powerSnapshot, powerAt } = await import('/world/engine/city-power.js')
    return {
      ...window.RAFFI_WORLD.missionSnapshot(),
      heat: window.RAFFI_WORLD.getState().compliance.tier,
      markers: window.__CAMPAIGN_STATE__.relayMarkers.length,
      fed: powerSnapshot()?.fed,
      light: points.map(({ x, z }) => powerAt(x, z)),
    }
  }, relays)
  let live = await nightState()
  assert.equal(live.heat, 1, 'BLACKOUT did not apply its authored escalation')
  assert.equal(live.completedKinds.includes('evade'), false)
  assert.equal(live.night.people.length, 5)
  assert.equal(live.markers, 5)
  assert.ok(live.darkWindows > 0)
  assert.deepEqual(live.light, [0, 0, 0, 0, 0])
  assert.deepEqual(live.night.song, [])

  // Work out of order. The first set of breakers is stationary. Later
  // panels must reflect the number already lit, including on a retry.
  const lit = []
  for (const [level, station] of ['relay-kick', 'relay-lift', 'relay-sync', 'relay-mast', 'relay-patch'].entries()) {
    const point = relays.find(p => p.station === station)
    await driveTo(page, point, 1)
    await page.waitForSelector('#' + station + ' .panel-stage > svg')
    live = await nightState()
    assert.equal(live.station, station)
    assert.deepEqual(live.night.lit, lit)
    assert.equal(live.party.held, false)
    // The first paint of the panel is transparent on a slow compositor.
    await page.locator('#' + station).evaluate(root =>
      Promise.all(root.getAnimations().map(animation => animation.finished)))
    await clubShot(station)
    await playRelay(page, station, level, MOBILE)
    lit.push(point.relay)
    assert.match(await page.locator('#blackout-wave .panel-place').innerText(), new RegExp(lit.length + ' of 5', 'i'))
    if (level === 0) {
      await page.locator('#blackout-wave').evaluate(root =>
        Promise.all(root.getAnimations().map(animation => animation.finished)))
      await clubShot('light-wave')
    }
    if (level === 1) await press('#blackout-wave-exit')
    await page.waitForSelector('#blackout-wave', { state: 'detached' })
    await page.waitForFunction(n => window.RAFFI_WORLD.missionSnapshot().night?.song.length === n, lit.length, { timeout: 15_000 })
    live = await nightState()
    assert.equal(live.active, 'blackout', 'BLACKOUT completed before the set')
    assert.deepEqual(live.night.lit, lit)
    assert.deepEqual(live.night.quiet, lit)
    assert.deepEqual(live.night.song, ['drums', 'bass', 'keys', 'organ', 'horns'].slice(0, lit.length))
    assert.deepEqual(live.fed.sort(), [...lit].sort())
    assert.deepEqual(live.light, relays.map(p => Number(lit.includes(p.relay))))
    assert.equal(live.markers, 5 - lit.length)
    if (level === 0) {
      // Exercise the real mission failure and briefing callbacks, without
      // waiting for a patrol or inventing a save in the middle of a chase.
      assert.ok(await page.evaluate(async () => (await import('/world/game/missions.js')).failMissionForArrest()))
      live = await nightState()
      assert.equal(live.night, null)
      assert.equal(live.darkWindows, 0)
      assert.equal(live.markers, 0)
      await finishDialogue(page)
      await driveTo(page, finale.marker, 1)
      assert.ok(await page.evaluate(() => window.RAFFI_WORLD.startMissionById('blackout')))
      await finishDialogue(page)
      live = await nightState()
      assert.equal(live.night.tries, 2)
      assert.ok(live.night.kept)
      assert.deepEqual(live.night.lit, lit)
      assert.deepEqual(live.completedPoints, [route.indexOf(point)])
      assert.deepEqual(live.fed, lit)
    }
  }
  assert.equal(live.party.held, true)
  assert.equal(live.party.friends, 5)
  assert.equal(live.party.regulars, 5)
  assert.equal(live.party.dancers, 14)
  assert.equal(live.party.rides, 2)
  assert.ok(live.night.people.every(p => Math.hypot(p.x - booth.x, p.z - booth.z) < 16))
  report.checks.push('BLACKOUT five clean panels out of order, retry after arrest, five light waves including Skip, five song parts')

  await driveTo(page, { x: booth.x, z: booth.z - 2 }, 1)
  assert.equal((await nightState()).station, null, 'a car started the block party')
  // Park off the dance floor so the car door cannot take the PLAY action.
  await driveTo(page, { x: booth.x, z: booth.z - 12 }, 1)
  await pressKey(page, 'e')
  assert.equal(await page.evaluate(() => window.__CAMPAIGN_STATE__.mode), 'foot')
  await page.evaluate(({ x, z }) => window.RAFFI_WORLD.teleport(x, z - 1), booth)
  await finishDialogue(page)
  const onStreet = await page.evaluate(() => window.RAFFI_WORLD.getState().player.z)
  assert.ok(onStreet < booth.z - 1.6 && onStreet > booth.z - 3, 'an arrival inside the decks must resolve to the PLAY side')
  report.bedford = {}
  const partyShot = async name => {
    await frames(page, 5)
    const stats = await page.evaluate(() => window.RAFFI_WORLD.stats())
    const { drawCalls, triangles } = stats
    assert.ok(drawCalls > 0 && triangles > 0)
    report.bedford[name] = { viewport: page.viewportSize(), ...stats, inBudget: drawCalls <= budget.drawCalls && triangles <= budget.triangles }
    await clubShot(name)
  }
  await partyShot('bedford')
  await pressKey(page, 'e')
  await page.waitForSelector('#set-time:not(.hidden) #st-start')
  live = await nightState()
  assert.equal(live.station, 'block-party')
  assert.ok(live.setOpen && live.party.open)
  await partyShot('bedford-set')
  if (!MOBILE) {
    const wide = page.viewportSize()
    await page.setViewportSize({ width: 390, height: 844 })
    await partyShot('bedford-set-390')
    await page.setViewportSize(wide)
  }
  await press('#st-start')
  await page.waitForFunction(() => window.RAFFI_WORLD.setTime().phase === 'playing')
  await clubShot('bedford-count-in')
  const partySet = await page.evaluate(() => window.RAFFI_WORLD.playSetTime('clean'))
  assert.equal(partySet.length, 64)
  assert.equal(partySet.status, 'cleared')
  await press('#st-continue')
  await page.waitForFunction(() => window.RAFFI_WORLD.missionSnapshot().completed.includes('blackout') &&
    document.getElementById('end-card')?.classList.contains('show'), null, { timeout: 15_000 })
  live = await nightState()
  assert.equal(live.heat, 0)
  assert.equal(live.night, null)
  assert.equal(live.party.held, false)
  assert.equal(live.party.recurring, true)
  assert.equal(live.darkWindows, 0)
  assert.deepEqual(live.light, [1, 1, 1, 1, 1])
  assert.match(await page.locator('.end-note').textContent(), /5\/5 quiet arrivals/)
  await page.waitForFunction(() => getComputedStyle(document.getElementById('end-card')).opacity === '1')
  await page.screenshot({ path: OUT + '/campaign-complete.png' })
  await press('#end-card')
  await page.waitForSelector('#end-card', { state: 'hidden' })
  await finishDialogue(page)
  snap = await page.evaluate(() => window.RAFFI_WORLD.missionSnapshot())
  assert.ok(snap.completed.includes('blackout'), 'blackout: ' + JSON.stringify(snap))
  assert.equal(snap.offered, null)
  assert.deepEqual(snap.available, [])
  report.completed = snap.completed
  const notes = await page.evaluate(() => window.RAFFI_WORLD.fieldNotes())
  assert.ok(['sync', 'carrier', 'black-start'].every(id => notes.notes.includes(id)))
  assert.ok(notes.jobs.blackout.got.includes('clean'))
  await page.waitForSelector('#job-slip.show')
  await clubShot('bedford-stickers')
  await page.evaluate(() => document.querySelector('#job-slip').click())

  // Revisit the street after the credits. Sprint from the aisle into the
  // centre of the visible mixer using the same fixed steps as the vault walk.
  const beforeEncore = await page.evaluate(({ x, z }) => {
    const world = window.RAFFI_WORLD
    const prior = world.getState()
    world.setGrade('night')
    world.teleport(x, z - 3)
    return { grade: prior.grade, forced: prior.gradeForced }
  }, booth)
  await page.waitForFunction(() => window.RAFFI_WORLD.missionSnapshot().party.dancers === 6)
  const atDecks = await page.evaluate(async () => {
    const { cam, setCameraMode, movementBasis } = await import('/world/engine/camera.js')
    const { updatePlayer } = await import('/world/game/player.js')
    const { partyContext } = await import('/world/game/block-party.js')
    const { rz, fz } = movementBasis()
    const world = window.RAFFI_WORLD
    for (let i = 0; i < 60; i++) updatePlayer(1 / 60, { move: { x: rz, y: fz }, run: true }, world.collision())
    const { x, z } = world.getState().player
    const mode = cam.modeId
    setCameraMode('free')
    cam.target.set(x, 1.35, z)
    cam.desiredYaw = cam.currentYaw = -1.88
    cam.desiredPitch = cam.pitch = .38
    return { z, mode, action: partyContext()?.label }
  })
  assert.ok(Math.abs(atDecks.z - 111.51) < .04, 'ran through the mixer or got blocked before the decks: ' + atDecks.z)
  assert.equal(atDecks.action, 'DJ')
  await partyShot('bedford-encore')
  await page.evaluate(({ mode, grade, forced }) => {
    window.RAFFI_WORLD.setCameraMode(mode)
    window.RAFFI_WORLD.setGrade(grade)
    window.__CAMPAIGN_STATE__.grade.forced = forced
  }, { ...beforeEncore, mode: atDecks.mode })
  report.checks.push('The finale arrival resolves outside the mixer and the nighttime encore stops a sprint within reach of DJ')
  await press(MOBILE ? '#btn-phone' : '#desktop-phone')
  await press('#phone-tabs [data-phone-app=contacts]')
  await press('#phone-panel [aria-label^="Run BLACKOUT back"]')
  assert.equal((await nightState()).offered, 'blackout')
  await page.evaluate(({ x, z }) => window.RAFFI_WORLD.teleport(x, z), finale.marker)
  await frames(page)
  await pressKey(page, 'e')
  await finishDialogue(page)
  live = await nightState()
  assert.equal(live.active, 'blackout')
  assert.deepEqual(live.night.lit, [])
  assert.equal(live.night.kept, false)
  assert.deepEqual(live.completed, report.completed)
  report.checks.push('Bedford block party, 16 bars, Heat cleared, notes, clean sticker and fresh replay from Contacts')

  // Repeat from the same save in a fresh touch context. Viewport width
  // alone doesn't enable the on-screen action button or mobile pad labels.
  await page.context().close()
  page = await readyPage(true, clubSave)
  assert.equal(await page.evaluate(() => window.RAFFI_WORLD.loadGame('slot-3').ok), true)
  await page.evaluate(() => {
    window.RAFFI_WORLD.setCameraMode('chase')
    window.RAFFI_WORLD.teleport(140, 167.4)
  })
  await frames(page, 4)
  const button = page.locator('#btn-action')
  const phoneClub = await frameProbe(page)
  await button.tap()
  await page.waitForFunction(() => window.RAFFI_WORLD.interiorSnapshot().active === 'club-floor')
  await frames(page, 6)
  await page.waitForFunction(() => window.RAFFI_WORLD.nearCharacterStats().active >= 8)
  report.clubVisits.push(await phoneClub())
  await clubShot('touch-door')
  for (const [z, label] of [[4, 'DANCE'], [-19.5, 'SPIN']]) {
    await page.evaluate(z => window.RAFFI_WORLD.teleport(0, z), z)
    await frames(page, 4)
    assert.equal(await button.innerText(), label)
    await button.tap()
    await frames(page)
    if (label === 'DANCE') {
      assert.ok(await page.evaluate(async () => (await import('/world/game/club.js')).danceBeat() !== null))
      await clubShot('touch-dance')
    }
  }
  await page.waitForSelector('#st-booking', { state: 'visible' })
  await page.selectOption('#st-booking', 'dawn')
  await clubShot('touch-sets')
  await page.locator('#st-cypher').tap()
  for (const [row, step] of [[0, 5], [2, 3], [2, 7]]) {
    const pad = page.locator('#cy-grid button[data-row="' + row + '"][data-step="' + step + '"]')
    await pad.tap()
    assert.equal(await pad.getAttribute('aria-pressed'), 'true')
  }
  await clubShot('make')
  await page.locator('#cy-drop').tap()
  await page.waitForSelector('#cypher[data-mode="reply"]')
  await frames(page, 5)
  assert.match(await page.locator('#cypher .cy-line b').innerText(), /round won/i)
  await clubShot('reply')
  await page.locator('#cy-drop').tap()
  assert.match(await page.locator('#cypher strong').innerText(), /102 BPM/)
  await page.locator('#cy-exit').tap()
  await page.locator('#st-back').tap()
  await page.waitForFunction(() => !window.RAFFI_WORLD.setTime().open)
  assert.equal(await page.evaluate(() => window.RAFFI_WORLD.interiorSnapshot().active), 'club-floor')
  await frames(page, 3)
  await button.tap()
  await page.locator('#st-start').tap()
  await page.waitForFunction(() => window.RAFFI_WORLD.setTime().phase === 'playing' && window.RAFFI_WORLD.setTime().beat > -.5)
  await page.locator('#st-pads [data-lane="0"]').tap()
  await clubShot('stage')
  const stage = await page.evaluate(async () => {
    const { state } = await import('/world/engine/state.js')
    const people = window.RAFFI_WORLD.nearCharacterStats()
    return { people: people.active, draws: state.stats.visibleDrawCalls, triangles: state.stats.visibleTriangles }
  })
  console.info('booth view', JSON.stringify(stage))
  assert.ok(stage.people >= 6 && stage.draws <= 250 && stage.triangles <= 150000)
  await page.locator('#st-pause').tap()
  await page.locator('#st-leave').tap()
  await page.locator('#st-continue').tap()
  await page.waitForFunction(() => !window.RAFFI_WORLD.setTime().open)
  report.checks.push('Club phone beat battle, crowd camera and set walk-off')
  report.checks.push('Club phone save, entry, Dance, Spin, set selector and Back to the floor')

  await page.evaluate(() => window.RAFFI_WORLD.teleport(0, 35))
  await frames(page)
  await button.tap()
  await page.waitForFunction(() => !window.RAFFI_WORLD.interiorSnapshot().active)
  const phoneTerminal = await frameProbe(page)
  await page.evaluate(() => window.RAFFI_WORLD.teleport(60, -206))
  await frames(page, 3)
  await button.tap()
  await page.waitForFunction(() => window.RAFFI_WORLD.missionSnapshot().active === 'cold-boot')
  await finishDialogue(page)
  await frames(page, 5)
  report.phoneTerminal = await phoneTerminal()
  await clubShot('vault-touch')
  assert.ok(await walkVault(page, [[0,28], [-4,28], [-4,20], [4,20], [4,8], [0,8], [0,-3]]))
  await clubShot('patch-touch')
  await patchTape(page, true)
  await readMissionReward(page, 'cold-boot', true)
  assert.ok((await page.evaluate(() => window.RAFFI_WORLD.missionSnapshot())).completed.includes('cold-boot'))
  report.checks.push('Touch lift, walk across vault and tap cable switches on a restored save')
  await page.evaluate(() => window.RAFFI_WORLD.teleport(-340.5, -427))
  await frames(page, 3)
  await button.tap()
  await page.locator('#night-school[data-phase="class"] .ns-primary').tap()
  const canvas = page.locator('#night-school canvas')
  await canvas.scrollIntoViewIfNeeded()
  const box = await canvas.boundingBox()
  for (const [x, y] of [[115,290],[246,175],[464,175],[682,175],[835,282]]) {
    if (x === 835) await page.locator('#ns-inks button').nth(1).tap()
    await canvas.tap({ position: { x: x * box.width / 960, y: y * box.height / 480 } })
  }
  await clubShot('paint-touch')
  await page.locator('#ns-sign').tap()
  await page.waitForSelector('#ns-task a[href$="card=rail-wall"]')
  await clubShot('study-touch')
  report.checks.push('Touch Night School, five marks, two inks and the specific Notes card')

  await page.locator('#night-school [data-act=exit]').tap()
  const beforePractice = await page.evaluate(() => window.RAFFI_WORLD.missionSnapshot())
  const drill = async id => {
    // Jules' first street line is still up when a quick player opens Contacts.
    await page.evaluate(async () => (await import('/world/game/dialogue.js')).queueDialogue('garage-choice', { duration: 5.5 }))
    await page.locator('#btn-phone').tap()
    await page.locator('#phone-tabs [data-phone-app=contacts]').tap()
    await page.locator('#practice-' + id).tap()
    await frames(page, 3)
    const caption = await page.locator('#subtitle-text').innerText()
    assert.doesNotMatch(caption, /blue arrows/, id + ' practice kept the street line on screen')
  }
  await drill('yard-run')
  await clubShot('yard-touch')
  await page.locator('#yard-slow').tap()
  await page.locator('#yard-exit').tap()
  await drill('cold-boot')
  const receipt = await page.evaluate(async () => (await import('/world/game/saves.js')).captureSave())
  assert.ok(receipt.ok)
  assert.equal(receipt.save.activeMission, null)
  assert.ok(Math.abs(receipt.save.player.x + 340.5) < 4)
  await page.evaluate(() => window.RAFFI_WORLD.teleport(0, 51))
  await frames(page, 3)
  assert.equal(await button.innerText(), 'EXIT')
  await button.tap()
  await frames(page, 3)
  assert.equal(await page.evaluate(() => window.RAFFI_WORLD.interiorSnapshot().active), null)
  await drill('shootout')
  await clubShot('pitch-touch')
  for (let i = 0; i < 3; i++) {
    await page.waitForSelector('#shootout-view[data-phase="aim"]')
    const shot = await page.evaluate(() => window.RAFFI_WORLD.missionSnapshot().shootout)
    await page.locator('#shot-' + (shot.dive < 0 ? 'right' : 'left')).tap()
    await page.waitForFunction(i => {
      const snap = window.RAFFI_WORLD.missionSnapshot()
      return i === 2 ? !snap.active : snap.shootout?.scored === i + 1 && snap.shootout.phase === 'aim'
    }, i)
  }
  const afterPractice = await page.evaluate(() => window.RAFFI_WORLD.missionSnapshot())
  assert.deepEqual(afterPractice.completed, beforePractice.completed)
  assert.equal(afterPractice.offered, beforePractice.offered)
  assert.equal(afterPractice.interior, null)
  report.checks.push('Touch practice clears street lines, save during a drill, leave vault, cancel crane, shoot three penalties without earning campaign credit')

  // Reuse the phone session after verifying the drills left progress alone.
  assert.ok(await page.evaluate(() => window.RAFFI_WORLD.startMissionById('escort')))
  await finishDialogue(page)
  const loaner = missions.missions.find(m => m.id === 'escort').startVehicle.at
  await page.evaluate(async ({ x, z }) => {
    const { cam, setCameraMode } = await import('/world/engine/camera.js')
    window.RAFFI_WORLD.teleport(x - 2.2, z)
    setCameraMode('free')
    cam.desiredYaw = cam.currentYaw = -Math.PI / 2
  }, loaner)
  await frames(page)
  const photo = name => page.screenshot({ path: `${OUT}/phone-slow-jam-${name}.png`, style: '#debug { display: none !important }' })
  await photo('parked')
  await button.tap()
  await frames(page)
  await driveTo(page, escort.from)
  await playRequest(page, true)

  // Stop this time. The full run above still crosses the finish at speed.
  await driveTo(page, escort.to, 0)
  assert.doesNotMatch(await page.locator('#subtitle-text').textContent(), /Put on |One more\. Find /, 'station request followed the passenger out')
  await page.evaluate(async () => {
    const { cam, setCameraMode } = await import('/world/engine/camera.js')
    const { player } = await import('/world/game/player.js')
    const ride = player.vehicle
    setCameraMode('free')
    cam.target.set(ride.x, 1, ride.z)
    cam.desiredYaw = cam.currentYaw = ride.yaw - Math.PI / 2
  })
  await page.waitForFunction(async () => {
    const { player } = await import('/world/game/player.js')
    return player.group.parent.getObjectByName('leaving-engineer')?.visible
      && !player.vehicle.mesh.getObjectByName('escort-passenger')
  })
  await photo('drop')
  await page.waitForFunction(async () => {
    const { player } = await import('/world/game/player.js')
    const walker = player.group.parent.getObjectByName('leaving-engineer')
    return player.vehicle.mesh.userData.passengerDoor.angle === 0
      && walker?.position.distanceTo(player.vehicle.mesh.position) > 2.5
  })
  await frames(page, 3)
  await photo('walking')
  report.checks.push('Slow Jam engineer leaves the passenger seat at the Heights drop')

  await page.context().close()
  page = await readyPage(true, undefined, 17)
  report.bedfordNeighbors = await playNeighbors(page, OUT)
  report.checks.push('Touch visits to Otis, Lorna and Amina in free roam')

  const realErrors = errors.filter((item) => !item.includes('favicon'))
  assert.equal(realErrors.length, 0, 'browser errors: ' + realErrors.join(' | '))
  console.info('mission campaign smoke passed')
} catch (error) {
  report.failure = error.stack || error.message
  report.lastMission = await page?.evaluate(() => window.RAFFI_WORLD?.missionSnapshot()).catch(() => null)
  await page?.screenshot({ path: `${OUT}/failure.png`, timeout: 5_000 }).catch(() => {})
  throw error
} finally {
  await fs.writeFile(`${OUT}/campaign-report.json`, JSON.stringify(report, null, 2))
  await browser.close()
}
