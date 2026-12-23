#!/usr/bin/env node

/**
 * City life smoke: a tape found by walking up to it (once, however often you
 * stand on it, and still found after a reload), a found tape on the radio, the flip
 * phone on keyboard and on touch, a Lab storefront, a right-click map pin
 * that survives an interior round trip, and the tape deck's standalone fallback.
 * Waits are in simulation time, so a CPU-only CI renderer measures the same
 * thing as a laptop GPU. Each World runs in its own context, closed before
 * the next one starts.
 */
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import { chromium } from 'playwright'

const base = process.env.RAFFI_WORLD_URL || 'http://127.0.0.1:3000/world/index.html'
const out = process.env.RAFFI_SMOKE_OUT || '/tmp/raffi-world-city-life'
await fs.mkdir(out, { recursive: true })
const url = new URL(base)
url.searchParams.set('debug', '1')
url.searchParams.set('auto', '1')
url.searchParams.set('seed', 'FIXED')
if (process.env.RAFFI_FUNCTIONAL_TIER) url.searchParams.set('tier', process.env.RAFFI_FUNCTIONAL_TIER)

const browser = await chromium.launch({
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
})
const errors = []
const report = {}
let page

async function boot(context) {
  page = await context.newPage()
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 120_000 })
  await page.bringToFront()
  await page.waitForFunction(() => window.RAFFI_WORLD?.ready && window.RAFFI_WORLD.stats().drawCalls > 0, null, { timeout: 120_000 })
  await page.evaluate(async () => {
    const { state, data } = await import('/world/engine/state.js')
    window.__CITY__ = {
      state,
      data,
      camera: await import('/world/engine/camera.js'),
      playerModule: await import('/world/game/player.js'),
      messages: [],
    }
    // At top level the World is its own parent, so anything it would ask a desktop for lands here.
    window.addEventListener('message', (event) => { if (event.data?.type?.startsWith('raffi-world:radio')) window.__CITY__.messages.push(event.data) })
    window.RAFFI_WORLD.dismissDialogue()
  })
}

async function simWait(seconds) {
  const until = await page.evaluate((seconds) => window.__CITY__.state.time + seconds, seconds)
  await page.waitForFunction((until) => window.__CITY__.state.time >= until, until, { timeout: 120_000 })
}

/** Teleports and aligns the chase camera behind the pose, so W walks along `yaw`. */
async function place(pose) {
  await page.evaluate(({ x, z, yaw }) => {
    const { teleportPlayer, player, exitVehicle } = window.__CITY__.playerModule
    window.RAFFI_WORLD.dismissDialogue()
    if (player.vehicle) exitVehicle()
    teleportPlayer(x, z, yaw)
    window.RAFFI_WORLD.setCameraMode('chase')
    window.__CITY__.camera.updateCamera(0, { x, y: 0, z }, { x: 0, z: 0 }, innerWidth / innerHeight)
  }, pose)
  await page.waitForFunction(({ x, z }) => {
    const p = window.__CITY__.state.player
    return Math.hypot(p.x - x, p.z - z) < 0.3
  }, pose, { timeout: 60_000 })
}

/** Holds keys until `seconds` of simulation time pass or `done` is true. */
async function holdUntil(keys, seconds, done) {
  const until = await page.evaluate((seconds) => window.__CITY__.state.time + seconds, seconds)
  for (const key of keys) await page.keyboard.down(key)
  try {
    await page.waitForFunction(({ until, done }) => window.__CITY__.state.time >= until || new Function(`return (${done})()`)(), { until, done: String(done) }, { timeout: 120_000 })
  } finally {
    for (const key of [...keys].reverse()) await page.keyboard.up(key)
  }
}

async function capture(name) {
  const setActive = (active) => page.evaluate((active) => window.postMessage({ type: 'raffi-world:activity', active }, location.origin), active)
  await setActive(false)
  try { await page.screenshot({ path: `${out}/${name}.png`, timeout: 120_000 }) } finally { await setActive(true) }
}

// Exercise the game's actual caption queue, including phones that hold a
// notification until the speaker finishes. Check the whole line, not its centre.
async function checkHookMessages() {
  const { width, height } = page.viewportSize()
  const line = 'Stay wide past the amber marks, then straighten up for the ride home.'
  const outgoingOpacity = await page.evaluate(async text => {
    const dialogue = await import('/world/game/dialogue.js')
    const hud = await import('/world/game/hud.js')
    dialogue.dismissDialogue()
    hud.toast('RUN CAPTURED · REWIND AVAILABLE', 30)
    const notice = document.getElementById('toast')
    await Promise.all(notice.getAnimations().map(animation => animation.finished))
    if (getComputedStyle(notice).opacity !== '1') throw new Error('expected a fully visible notice before dialogue')
    dialogue.queueDialogue([{ label: 'Jules', text }], { duration: 30 })
    dialogue.advanceDialogue()
    // Check on the handoff frame. Removing .show can leave a fade in progress.
    return getComputedStyle(notice).opacity
  }, line)
  const caption = page.locator('#subtitle.caption.show')
  const toast = page.locator('#toast.show')
  const card = page.locator('#hicks')
  async function separate(first, second) {
    const [a, b] = await Promise.all([first.boundingBox(), second.boundingBox()])
    assert.ok(a && b && b.width > 0 && b.height > 0 && b.x >= 0 && b.y >= 0 &&
      b.x + b.width <= width && b.y + b.height <= height &&
      (a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y),
      'Hicks message clipped or covered: ' + JSON.stringify({ width, height, a, b }))
  }
  await caption.waitFor()
  assert.equal(await caption.locator('#subtitle-text').textContent(), line)
  await separate(card, caption)
  assert.equal(await toast.count(), 0, 'the notice must wait its turn in either orientation')
  assert.equal(outgoingOpacity, '0', 'the previous notice is still painted behind the caption')
  await caption.evaluate(node => Promise.all(node.getAnimations().map(animation => animation.finished)))
  await capture('phone-hicks-dialogue-' + width)
  const captionOpacity = await page.evaluate(() => {
    window.RAFFI_WORLD.dismissDialogue()
    return getComputedStyle(document.getElementById('subtitle')).opacity
  })
  assert.equal(captionOpacity, '0', 'the caption is still painted over the returning notice')
  await toast.waitFor()
  assert.equal(await caption.count(), 0, 'caption must yield before the notice returns')
  await toast.evaluate(node => Promise.all(node.getAnimations().map(animation => animation.finished)))
  assert.equal(await toast.textContent(), 'RUN CAPTURED · REWIND AVAILABLE')
  await separate(card, toast)
  await capture('phone-hicks-notice-' + width)
}

async function checkRaceLine() {
  const card = page.locator('#hicks')
  const line = card.locator('.race-line')
  await page.locator('#touch.mounted #btn-handbrake').waitFor()
  await page.locator('#btn-phone').waitFor()
  await page.locator('#btn-exit').waitFor()
  await line.waitFor()
  assert.ok((await line.innerText()).trim().length, 'empty race cue')
  assert.ok(await line.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight),
    'race cue was clipped at ' + JSON.stringify(page.viewportSize()))
  const rect = await card.boundingBox()
  assert.ok(rect && rect.y < 32 && rect.height <= 32 && rect.x >= 0 && rect.x + rect.width <= page.viewportSize().width,
    'expected one top line, got ' + JSON.stringify(rect))
  assert.equal(await page.locator('.hud-top-left').isVisible(), false, 'empty goal box during a race')
  assert.equal(await card.locator('button:visible').count(), 0, 'race actions belong in Pause until the finish')
  for (const id of ['btn-phone', 'btn-pause', 'btn-action', 'btn-second', 'btn-handbrake', 'btn-exit']) {
    const box = await page.locator('#' + id).boundingBox()
    assert.ok(box && (rect.y + rect.height <= box.y || rect.x + rect.width <= box.x ||
      box.x + box.width <= rect.x || box.y + box.height <= rect.y), id + ' overlaps the race')
  }
}

async function raceAction(action) {
  await page.locator('#btn-pause').tap()
  const retry = page.locator('[data-pause=race-retry]')
  const free = page.locator('[data-pause=race-free]')
  await retry.waitFor()
  assert.ok(await free.isVisible() && await paused())
  await (action === 'retry' ? retry : free).tap()
  await page.waitForFunction(() => !window.__CITY__.state.paused)
}

const phoneOpen = () => page.evaluate(() => window.RAFFI_WORLD.phone().open && !document.getElementById('phone').classList.contains('hidden'))
const paused = () => page.evaluate(() => window.__CITY__.state.paused)
const badco = () => page.evaluate(() => {
  const { data, state } = window.__CITY__
  const index = data.radio.stations.findIndex((station) => station.hostMixes)
  return { index, unlocked: data.radio.stations[index].unlocked, tuned: state.radio.on && state.radio.stationIndex === index }
})

try {
  // ---------------------------------------------------- desktop, keyboard
  let context = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  await boot(context)

  const fresh = await page.evaluate(() => ({ tapes: window.RAFFI_WORLD.tapes(), stored: localStorage.getItem('raffi:tapes-found') }))
  // One tape per mix in the library, however many that is today.
  const tapeTotal = await page.evaluate(() => window.__CITY__.data.tapes.tapes.length)
  assert.ok(tapeTotal >= 14, 'tapes went missing: ' + tapeTotal)
  assert.equal(fresh.tapes.total, tapeTotal)
  assert.deepEqual(fresh.tapes.found, [])
  assert.equal(fresh.tapes.markers, 0, 'tape markers show before the first find')
  assert.equal(fresh.stored, null)
  assert.equal((await badco()).unlocked, false, 'the tape deck is open on a fresh save')

  // ---- walk up to a tape.
  const tape = await page.evaluate(() => window.__CITY__.data.tapes.tapes[0])
  await place({ x: tape.at.x, z: tape.at.z + 2.6, yaw: Math.PI })
  const found = await page.evaluate(() => window.RAFFI_WORLD.tapes().found.length)
  assert.equal(found, 0, 'picked up before walking to it')
  await holdUntil(['w'], 2.5, () => window.RAFFI_WORLD.tapes().found.length > 0)
  const afterPickup = await page.evaluate(() => ({
    tapes: window.RAFFI_WORLD.tapes(),
    stored: JSON.parse(localStorage.getItem('raffi:tapes-found')),
    toast: document.getElementById('toast')?.textContent || '',
  }))
  report.pickup = afterPickup
  assert.deepEqual(afterPickup.tapes.found, [tape.id])
  assert.deepEqual(afterPickup.stored, [tape.id])
  assert.equal(afterPickup.tapes.markers, tapeTotal - 1, 'remaining tapes are not on the map after the first find')
  assert.match(afterPickup.toast, /TAPE FOUND/)
  assert.equal((await badco()).unlocked, true, 'the first tape did not open the tape deck')

  // ---- standing on it again changes nothing.
  await place({ x: tape.at.x, z: tape.at.z, yaw: 0 })
  await simWait(0.6)
  const again = await page.evaluate(() => ({ tapes: window.RAFFI_WORLD.tapes(), stored: localStorage.getItem('raffi:tapes-found') }))
  assert.deepEqual(again.tapes.found, [tape.id], 'a tape counted twice')
  assert.equal(again.stored, JSON.stringify([tape.id]))

  // ---- the phone on keyboard: P opens and pauses, Escape closes and resumes.
  await page.keyboard.press('p')
  await page.waitForFunction(() => window.RAFFI_WORLD.phone().open, null, { timeout: 30_000 })
  assert.equal(await paused(), true, 'the phone did not pause the street')
  const radioApp = await page.locator('#phone-panel').innerText()
  // Stations and tapes are two different things, and the tape just found is there by name.
  assert.match(radioApp, /Stations[\s\S]*GROUND FLOOR[\s\S]*Your tapes/)
  assert.match(radioApp, /Your tapes · BADCO FM/)
  assert.ok(radioApp.indexOf(tape.title) > radioApp.indexOf('Your tapes'), 'the found tape is not under Your tapes')
  assert.equal(await page.locator('#phone-panel button', { hasText: tape.title }).isDisabled(), false, 'the found tape is locked on the phone')
  await page.locator('#phone-tabs button', { hasText: 'Tapes' }).click()
  assert.ok((await page.locator('#phone-panel').innerText()).includes(`1/${tapeTotal} found`), 'the Tapes app has the wrong count')
  await capture('phone-tapes')
  await page.locator('#phone-tabs button', { hasText: 'Radio' }).click()
  await page.locator('#phone-panel button', { hasText: tape.title }).click()
  assert.equal((await badco()).tuned, true, 'the phone did not put the tape on')
  assert.equal(await page.locator('#phone-panel button[aria-pressed="true"]').innerText().then((text) => text.includes(tape.title)), true, 'the playing tape is not marked')
  await capture('phone-radio-tapes')
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => !window.RAFFI_WORLD.phone().open, null, { timeout: 30_000 })
  assert.equal(await paused(), false, 'closing the phone left the street paused')
  // On its own page there is no desktop player: the tape deck falls back to its synth and asks nobody.
  await simWait(0.5)
  report.radioMessages = await page.evaluate(() => window.__CITY__.messages)
  assert.deepEqual(report.radioMessages, [], 'a standalone World asked for the desktop player')

  // ---- a second tape joins the first, and R goes round the stations and both of them.
  const second = await page.evaluate(() => window.__CITY__.data.tapes.tapes[1])
  await place({ x: second.at.x, z: second.at.z, yaw: 0 })
  await page.waitForFunction(() => window.RAFFI_WORLD.tapes().found.length === 2, null, { timeout: 30_000 })
  report.dial = []
  const openStations = await page.evaluate(() => window.__CITY__.data.radio.stations.filter((station) => station.unlocked && !station.hostMixes).length)
  for (let i = 0; i < openStations + 2; i++) {
    const before = await page.locator('#radio-name').innerText()
    await page.keyboard.press('r')
    await page.waitForFunction((name) => document.getElementById('radio-name').textContent !== name, before, { timeout: 30_000 })
    report.dial.push(await page.evaluate(() => document.getElementById('radio-id').textContent + ' ' + document.getElementById('radio-name').textContent))
  }
  assert.equal(new Set(report.dial).size, openStations + 2, 'R skipped or repeated something: ' + report.dial)
  for (const { title } of [tape, second]) assert.ok(report.dial.includes('TAPE ' + title), 'R never reached ' + title)
  assert.equal(await page.locator('#radio-bpm').isVisible(), !(await page.locator('#radio-id').innerText()).startsWith('TAPE'), 'a tape claims one tempo')

  // ---- a Lab storefront opens its room.
  await page.evaluate(() => { window.__CITY__.opened = []; window.open = (href) => { window.__CITY__.opened.push(String(href)); return null } })
  const front = await page.evaluate(() => window.__CITY__.data.world.labFronts[0])
  const nx = Math.sin(front.ry || 0), nz = Math.cos(front.ry || 0)
  await place({ x: front.x + nx * 1.6, z: front.z + nz * 1.6, yaw: Math.atan2(-nx, -nz) })
  await page.waitForFunction(() => /OPEN IN LAB/.test(document.getElementById('interaction-prompt')?.textContent || ''), null, { timeout: 30_000 })
  await page.keyboard.press('e')
  await page.waitForFunction(() => window.__CITY__.opened.length > 0, null, { timeout: 30_000 })
  report.labFront = await page.evaluate(() => window.__CITY__.opened)
  assert.deepEqual(report.labFront, ['/lab/' + front.slug])
  await simWait(0.6)
  await capture('lab-front')

  // ---- a right-click pin, kept through an interior round trip.
  await page.keyboard.press('m')
  await page.waitForSelector('#world-map:not(.hidden)', { timeout: 30_000 })
  const canvas = await page.locator('#world-map-canvas').boundingBox()
  await page.mouse.click(canvas.x + canvas.width * 0.62, canvas.y + canvas.height * 0.4, { button: 'right' })
  const pin = await page.evaluate(() => window.RAFFI_WORLD.getWaypoint())
  assert.equal(pin?.label, 'YOUR MAP PIN', 'right-click dropped no pin')
  await page.locator('#world-map-back').click()
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => !window.__CITY__.state.paused, null, { timeout: 30_000 })
  await page.evaluate(() => window.RAFFI_WORLD.enterInterior('mainframe'))
  await simWait(0.3)
  assert.equal(await page.evaluate(() => window.RAFFI_WORLD.interiorSnapshot().active), 'mainframe')
  await page.evaluate(() => window.RAFFI_WORLD.exitInterior())
  await simWait(0.3)
  const kept = await page.evaluate(() => window.RAFFI_WORLD.getWaypoint())
  assert.deepEqual({ x: kept?.x, z: kept?.z, label: kept?.label }, { x: pin.x, z: pin.z, label: pin.label }, 'the interior lost the map pin')
  report.pin = kept

  // ---- reload: the tapes stay found, the deck stays open, the count does not move.
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 120_000 })
  await page.waitForFunction(() => window.RAFFI_WORLD?.ready, null, { timeout: 120_000 })
  const reloaded = await page.evaluate(async () => {
    const { data } = await import('/world/engine/state.js')
    return { tapes: window.RAFFI_WORLD.tapes(), badco: data.radio.stations.find((station) => station.hostMixes).unlocked }
  })
  assert.deepEqual(reloaded.tapes.found, [tape.id, second.id])
  assert.equal(reloaded.tapes.markers, tapeTotal - 2)
  assert.equal(reloaded.badco, true)
  await context.close()

  // ---------------------------------------------------- phone, touch
  context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })
  await boot(context)
  await page.waitForSelector('#btn-phone', { state: 'visible', timeout: 30_000 })
  // At spawn the garage and phone are both live. A centre tap alone
  // misses partial overlaps at the edge of a 44px touch target.
  const garageAction = page.locator('#btn-action.primary', { hasText: /^GARAGE$/i })
  await garageAction.waitFor()
  assert.equal(await page.locator('#garage-open').isVisible(), false, 'duplicate Crib Garage shortcut on touch')
  const phoneRect = await page.locator('#btn-phone').boundingBox()
  const garageRect = await garageAction.boundingBox()
  assert.ok(garageRect && phoneRect && garageRect.height >= 44 && garageRect.width >= 44 && garageRect.y >= phoneRect.y + phoneRect.height,
    'garage overlaps the phone row: ' + JSON.stringify({ phoneRect, garageRect }))
  await page.locator('#btn-phone').tap()
  await page.waitForFunction(() => window.RAFFI_WORLD.phone().open, null, { timeout: 30_000 })
  assert.equal(await paused(), true)
  const tabs = await page.locator('#phone-tabs button').evaluateAll((buttons) => buttons.map((button) => button.getBoundingClientRect().height))
  assert.ok(tabs.every((height) => height >= 44), 'phone tabs under 44px: ' + tabs.join(','))
  const lead = page.locator('#phone-panel .phone-badco')
  await lead.waitFor()
  assert.match(await lead.innerText(), /BADCO FM.*first tape/i)
  await lead.tap()
  const firstRoute = await page.evaluate(() => window.RAFFI_WORLD.getWaypoint())
  assert.equal(firstRoute?.label, 'BADCO FM')
  assert.equal(firstRoute.source, 'map', 'a car must keep the chosen tape route')
  // Follow the lead from an empty wallet. Only travel is staged. The
  // pickup, unlock, touch controls and ride's remembered dial are live.
  const home = await page.evaluate(() => window.__CITY__.data.world.spawn)
  const picked = await page.evaluate(({ x, z }) => window.__CITY__.data.tapes.tapes
    .find(t => t.at.x === x && t.at.z === z), firstRoute)
  assert.ok(picked, 'the suggested tape does not exist')
  await page.setViewportSize({ width: 375, height: 507 })
  await place({ ...picked.at, yaw: 0 })
  await page.waitForFunction(id => window.RAFFI_WORLD.tapes().found.includes(id), picked.id)
  assert.equal(await page.evaluate(() => window.RAFFI_WORLD.life().cash), 0)
  assert.equal((await badco()).unlocked, true)
  assert.equal((await badco()).tuned, false, 'pickup changed the station without a tap')
  await page.locator('#btn-phone').tap()
  const firstMix = page.locator('#phone-panel [data-tape="' + picked.id + '"]')
  await firstMix.waitFor()
  assert.ok(await firstMix.evaluate(el => {
    const area = el.parentElement.getBoundingClientRect(), b = el.getBoundingClientRect()
    return b.top >= area.top && b.bottom <= area.bottom && b.height >= 44
  }), 'first mix is below the fold')
  await capture('badco-first-mix')
  await firstMix.tap()
  assert.equal((await badco()).tuned, true)
  assert.equal(await firstMix.getAttribute('aria-pressed'), 'true')
  await page.locator('#phone-close').tap()
  await page.setViewportSize({ width: 390, height: 844 })
  await place(home)
  await page.locator('#btn-phone').tap()
  await page.locator('#phone-tabs button', { hasText: 'Missions' }).tap()
  assert.equal(await page.locator('#phone-panel button', { hasText: 'First Fitting' }).count(), 0)
  assert.equal(await paused(), true)
  const contacts = page.locator('#phone-panel button.phone-row:not(:disabled)')
  report.contacts = await contacts.count()
  assert.ok(report.contacts > 0, 'no missions on a fresh save')
  const contact = (await contacts.first().locator('strong').innerText()).trim()
  await capture('phone-touch-contacts')
  await contacts.first().tap()
  await page.waitForFunction(() => !window.RAFFI_WORLD.phone().open, null, { timeout: 30_000 })
  assert.equal(await paused(), false, 'picking a contact left the street paused')
  const route = await page.evaluate(() => window.RAFFI_WORLD.getWaypoint())
  assert.equal(route?.label, contact, 'the contact set no route')
  // And the close button, by touch.
  await page.locator('#btn-phone').tap()
  await page.waitForFunction(() => window.RAFFI_WORLD.phone().open, null, { timeout: 30_000 })
  await page.locator('#phone-close').tap()
  await page.waitForFunction(() => !window.RAFFI_WORLD.phone().open, null, { timeout: 30_000 })
  assert.equal(await phoneOpen(), false)
  assert.equal(await paused(), false)
  await garageAction.tap()
  await page.locator('#crib-garage[open]').waitFor()
  await page.locator('#garage-hook').tap()
  await page.waitForSelector('#hicks[data-stage="ready"]')
  await checkRaceLine()
  assert.equal((await badco()).tuned, true, 'entering a car lost the chosen mix')
  assert.equal(await page.evaluate(() => window.__CITY__.state.radio.tape), picked.id)
  await capture('phone-hicks-ready')
  await checkHookMessages()
  await raceAction('retry')

  // Choose real parked cars by touch. The old car must vacate the lane
  // before the next physics step, even after rotating the phone.
  const grid = await page.evaluate(() => {
    const v = window.__CITY__.playerModule.player.vehicle
    return { id: v.archetypeId, x: v.x, z: v.z }
  })
  const pedals = await context.newCDPSession(page)
  for (const [width, height] of [[320, 568], [844, 390]]) {
    await page.setViewportSize({ width, height })
    await page.locator('#btn-phone').tap()
    await page.waitForSelector('#phone:not(.hidden)')
    assert.equal(await page.locator('#hicks').isVisible(), false, 'race card covers the phone')
    await page.locator('#phone-river').tap()
    await page.locator('#phone-cars').tap()
    await page.locator('[data-hicks-car]').first().waitFor()
    const choices = await page.locator('[data-hicks-car]').evaluateAll(rows => rows.map(el => {
      const { left, right, height } = el.getBoundingClientRect()
      return { id: el.dataset.hicksCar, left, right, height }
    }))
    assert.ok(choices.length >= 2 && choices.every(c => c.left >= 0 && c.right <= width && c.height >= 44))
    assert.equal(new Set(choices.map(c => c.id)).size, choices.length)
    await capture('phone-hicks-cars-' + width)
    const next = width === 320 ? choices.find(c => c.id !== grid.id).id : grid.id
    await page.locator('[data-hicks-car="' + next + '"]').tap()
    await page.waitForSelector('#hicks[data-stage="ready"]')
    assert.equal(await phoneOpen(), false)
    await simWait(.2)
    const after = await page.evaluate(() => {
      const v = window.__CITY__.playerModule.player.vehicle
      return { id: v.archetypeId, x: v.x, z: v.z, speed: v.speed, occupied: v.occupied }
    })
    assert.deepEqual(after, { ...grid, id: next, speed: 0, occupied: true })
    await checkRaceLine()
    await capture('phone-hicks-swap-' + width)
    await checkHookMessages()
    // A visible Gas button can still be under Free drive. Check the full
    // pedal rectangles, then launch the selected car with a held touch.
    const card = await page.locator('#hicks').boundingBox()
    for (const id of ['btn-action', 'btn-second', 'btn-handbrake']) {
      const pedal = await page.locator('#' + id).boundingBox()
      assert.ok(card && pedal && (card.y + card.height <= pedal.y || card.x + card.width <= pedal.x ||
        pedal.x + pedal.width <= card.x || pedal.y + pedal.height <= card.y), id + ' obscured at ' + width)
    }
    const gas = await page.locator('#btn-action').boundingBox()
    await pedals.send('Input.dispatchTouchEvent', {
      type: 'touchStart', touchPoints: [{ x: gas.x + gas.width / 2, y: gas.y + gas.height / 2, id: 1 }],
    })
    try {
      await page.waitForFunction(z => {
        const v = window.__CITY__.playerModule.player.vehicle
        return v?.speed > 0 && v.z > z + .25 && document.querySelector('#hicks')?.dataset.stage === 'approach'
      }, grid.z, { timeout: 30_000 })
      // A held pedal remains ordinary gas until the same thumb slides up.
      assert.equal(await page.evaluate(() => window.__CITY__.playerModule.player.vehicle.nitro), 1)
      await pedals.send('Input.dispatchTouchEvent', {
        type: 'touchMove', touchPoints: [{ x: gas.x + gas.width / 2, y: gas.y + gas.height / 2 - 42, id: 1 }],
      })
      await page.waitForFunction(() => {
        const v = window.__CITY__.playerModule.player.vehicle
        return v.boosting && v.nitro < .98 && document.querySelector('#nitro')?.dataset.state === 'boost'
      }, null, { timeout: 30_000 })
      assert.ok(await page.locator('#gear').isVisible())
      assert.ok(await page.locator('#nitro').isVisible())
    } finally {
      await pedals.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    }
    const speedClear = await page.locator('#speedo').evaluate(el => {
      const speed = el.getBoundingClientRect()
      if (speed.top < 0 || speed.bottom > innerHeight || speed.left < 0 || speed.right > innerWidth) return false
      return ['.hud-top-left', '#game-question', '#btn-zoom-in', '#minimap-canvas', '#minimap-label', '#hicks'].every(selector => {
        const box = document.querySelector(selector).getBoundingClientRect()
        return box.right <= speed.left || box.left >= speed.right || box.bottom <= speed.top || box.top >= speed.bottom
      })
    })
    assert.ok(speedClear, 'the speed and boost badge needs a clear spot at ' + width)
    await capture('phone-hicks-moving-' + width)
    await raceAction('retry')
    await page.waitForSelector('#hicks[data-stage="ready"]')
  }
  await pedals.detach()
  await raceAction('free')
  await page.waitForSelector('#hicks', { state: 'hidden' })
  assert.equal(await page.evaluate(() => window.__CITY__.state.mode), 'vehicle')

  // Live street races share the Hicks controls but own their route pin.
  await page.setViewportSize({ width: 390, height: 844 })
  const priorPin = await page.evaluate(() => window.RAFFI_WORLD.getWaypoint())
  await page.locator('#btn-phone').tap()
  await page.locator('#phone-river').tap()
  await page.locator('#phone-races').tap()
  const races = await page.locator('[data-street-race]').evaluateAll(rows => rows.map(el => {
    const { left, right, height } = el.getBoundingClientRect()
    return { id: el.dataset.streetRace, left, right, height }
  }))
  assert.deepEqual(races.map(row => row.id), ['heights', 'waterfront', 'expressway'])
  assert.ok(races.every(c => c.left >= 0 && c.right <= 390 && c.height >= 44))
  await capture('phone-street-races')
  await page.locator('[data-street-race=heights]').tap()
  const ready = '#hicks[data-street=heights][data-stage=ready]'
  await page.waitForSelector(ready)
  assert.equal(await phoneOpen(), false)
  assert.equal(await page.evaluate(() => window.RAFFI_WORLD.getWaypoint()?.source), 'race')
  await checkRaceLine()
  const gasPedal = await page.locator('#btn-action').boundingBox()
  const driver = await context.newCDPSession(page)
  await driver.send('Input.dispatchTouchEvent', {
    type: 'touchStart', touchPoints: [{ x: gasPedal.x + gasPedal.width / 2, y: gasPedal.y + gasPedal.height / 2, id: 1 }],
  })
  try {
    await page.waitForFunction(() => window.__CITY__.playerModule.player.vehicle?.speed > 1 &&
      document.querySelector('#hicks')?.dataset.stage === 'racing', null, { timeout: 30_000 })
    await page.locator('#btn-exit').waitFor({ state: 'hidden' })
  } finally {
    await driver.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await driver.detach()
  }
  assert.match(await page.locator('#hicks .race-line').innerText(), /^(1st|2nd) · \d+\/\d+ · \d+:\d\d · /)
  await capture('phone-heights-sprint')
  await raceAction('retry')
  await page.waitForSelector(ready)
  await raceAction('free')
  await page.waitForSelector('#hicks', { state: 'hidden' })
  assert.deepEqual(await page.evaluate(() => window.RAFFI_WORLD.getWaypoint()), priorPin)
  await page.locator('#btn-phone').tap()
  await page.locator('#phone-river').tap()
  await page.locator('#phone-races').tap()
  await page.locator('[data-street-race=waterfront]').tap()
  await page.waitForSelector('#hicks[data-street=waterfront][data-stage=ready]')
  assert.match(await page.locator('#hicks [role=status]').textContent(), /Gold/)
  await checkRaceLine()
  assert.match(await page.locator('#hicks .race-line').innerText(), /Gold/)
  await capture('phone-waterfront-grid')
  await raceAction('free')
  await page.waitForSelector('#hicks', { state: 'hidden' })
  assert.deepEqual(await page.evaluate(() => window.RAFFI_WORLD.getWaypoint()), priorPin)
  await context.close()

  // ---- real desktop host: phone tuning while paused, mute/volume, Lab bridge.
  // Stub only SoundCloud's public widget boundary; the actual React audio
  // context and World iframe still handle every message and control change.
  const appBase = process.env.RAFFI_APP_URL || new URL(base).origin
  const appOrigin = new URL(appBase).origin
  context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  await context.addInitScript(() => {
    localStorage.setItem('raffi:tapes-found', '["bc-1","bc-3"]')
    localStorage.setItem('raffi:welcome-dismissed', '1')
  })
  await context.route('**/*', async (route) => {
    const requestUrl = new URL(route.request().url())
    if (requestUrl.hostname === 'w.soundcloud.com' && requestUrl.pathname === '/player/api.js') {
      return route.fulfill({ contentType: 'application/javascript', body: `(() => {
        const events = { READY: 'READY', PLAY: 'PLAY', PLAY_PROGRESS: 'PLAY_PROGRESS', FINISH: 'FINISH', ERROR: 'ERROR' };
        const evidence = window.__cityAudio = { volume: null, playing: false, loaded: [] };
        function Widget() {
          const listeners = new Map();
          const emit = (event) => setTimeout(() => listeners.get(event)?.({}), 0);
          return {
            bind(event, listener) { listeners.set(event, listener); if (event === events.READY) emit(event); },
            unbind(event) { listeners.delete(event); },
            play() { evidence.playing = true; emit(events.PLAY); },
            pause() { evidence.playing = false; },
            setVolume(value) { evidence.volume = value; },
            getDuration(callback) { callback(180000); },
            seekTo() {},
            load(url, options) { evidence.loaded.push(url); setTimeout(options.callback, 0); }
          };
        }
        Widget.Events = events; window.SC = { Widget };
      })();` })
    }
    if (requestUrl.hostname === 'w.soundcloud.com') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Silent audio fixture</title>' })
    if (requestUrl.origin !== appOrigin || requestUrl.pathname.startsWith('/api/')) return route.abort()
    return route.continue()
  })
  page = await context.newPage()
  page.on('pageerror', (error) => errors.push(error.message))
  const hostUrl = new URL(appBase)
  hostUrl.searchParams.set('app', 'world')
  // The readiness/audit API is intentionally exposed only in debug mode.
  hostUrl.searchParams.set('debug', '1')
  hostUrl.searchParams.set('auto', '1')
  hostUrl.searchParams.set('seed', 'FIXED')
  if (process.env.RAFFI_FUNCTIONAL_TIER) hostUrl.searchParams.set('tier', process.env.RAFFI_FUNCTIONAL_TIER)
  await page.goto(hostUrl.href, { waitUntil: 'domcontentloaded', timeout: 120_000 })
  await page.bringToFront()
  const worldFrame = await (await page.waitForSelector('iframe[title="RAFFI WORLD"]')).contentFrame()
  await worldFrame.waitForFunction(() => window.RAFFI_WORLD?.ready && window.RAFFI_WORLD.stats().drawCalls > 0, null, { timeout: 120_000 })
  await worldFrame.evaluate(() => window.RAFFI_WORLD.dismissDialogue())
  await worldFrame.locator('#desktop-phone').click()
  // The desktop plays the tape you picked, not whichever mix is next.
  const library = await fs.readFile(new URL('../../../data/audio-library.ts', import.meta.url), 'utf8')
  for (const id of ['bc-1', 'bc-3']) {
    const [, title, stream] = library.match(new RegExp(`id: "${id}",\\s*title: "([^"]+)",[^}]*?url: "([^"]+)"`))
    await worldFrame.locator('#phone-panel button', { hasText: title }).click()
    await page.waitForFunction((want) => window.__cityAudio?.playing && (window.__cityAudio.loaded.at(-1)
      ?? new URL(document.querySelector('iframe[title="Audio stream"]').src).searchParams.get('url')) === want, stream, { timeout: 30_000 })
    await worldFrame.waitForFunction((name) => document.getElementById('radio-name').textContent === name, title)
  }
  await page.waitForFunction(() => window.__cityAudio?.playing && window.__cityAudio.volume === 80)
  assert.equal(await worldFrame.locator('#phone').isVisible(), true, 'tuning should play while the phone remains open')
  await worldFrame.locator('#phone-close').click()
  await worldFrame.locator('#desktop-pause').click()
  await worldFrame.getByRole('button', { name: 'Sound: On', exact: true }).click()
  await page.waitForFunction(() => window.__cityAudio.volume === 0, null, { timeout: 10_000 })
  await worldFrame.getByRole('button', { name: 'Sound: Off', exact: true }).click()
  await page.waitForFunction(() => window.__cityAudio.volume === 80)
  await worldFrame.locator('#sound-volume').evaluate((input) => { input.value = '25'; input.dispatchEvent(new Event('input', { bubbles: true })) })
  await page.waitForFunction(() => window.__cityAudio.volume === 20)
  await worldFrame.getByRole('button', { name: 'Back to the block', exact: true }).click()
  // Something learned in the city earns its study card on the desktop, the
  // note in the phone opens that card, and the card points back at the job.
  await worldFrame.evaluate(async () => {
    const [{ bus }, missions] = await Promise.all([import('/world/engine/state.js'), import('/world/game/missions.js')])
    missions.restoreMissionProgress({ completed: ['deal-clock'], unlocked: ['deal-clock', 'crate-dig'] })
    bus.emit('field-note', 'break')
  })
  await page.getByText('Study card collected').waitFor({ timeout: 10_000 })
  await worldFrame.locator('#desktop-phone').click()
  assert.equal(await worldFrame.locator('#phone-tabs [data-phone-app="notes"]').getAttribute('aria-label'), 'Notes (1 new)')
  await worldFrame.locator('#phone-tabs [data-phone-app="notes"]').click()
  await worldFrame.locator('[data-note="break"]').click()
  assert.equal(await worldFrame.locator('#phone-tabs [data-phone-app="notes"]').getAttribute('data-unread'), null)
  await worldFrame.locator('#phone-panel button', { hasText: 'Open the study card' }).click()
  await page.getByRole('region', { name: 'Night School study cards' }).getByRole('button', { name: 'Back to Crate Dig' }).click()
  await worldFrame.waitForFunction(() => document.getElementById('objective')?.textContent === 'GO TO · CRATE DIG', null, { timeout: 20_000 })
  await worldFrame.locator('#desktop-phone').click()
  await worldFrame.locator('#phone-tabs button', { hasText: 'Lab' }).click()
  await worldFrame.locator('#phone-panel button', { hasText: 'Research papers' }).click()
  await page.locator('[data-lab-post="research"]').waitFor({ timeout: 30_000 })
  await page.waitForFunction(() => !window.__cityAudio.playing && window.__cityAudio.volume === 80, null, { timeout: 10_000 })
  await page.screenshot({ path: `${out}/host-phone-to-lab.png` })
  report.hosted = { playsThePickedTape: true, phonePlaysWhilePaused: true, mute: true, volume: true, restoredDesktopVolume: true, phoneOpensLab: true, noteEarnsStudyCard: true, audio: 'Silent SoundCloud API fixture; no external stream.' }
  await context.close()

  assert.deepEqual(errors, [], 'page errors')
  report.ok = true
} finally {
  await fs.writeFile(`${out}/report.json`, JSON.stringify({ ...report, errors }, null, 2))
  await browser.close()
}
console.log(JSON.stringify(report, null, 2))
