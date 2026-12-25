#!/usr/bin/env node

// GitHub CI. A single touch session rotates the same game in every pose.
// Measure CSS pixels on the World surface, independent of the host's chrome and DPR.
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import { chromium } from 'playwright'
import { checkDriveAudio } from './drive-audio-render.mjs'
import { neighborVoice } from '../game/neighbor-voices.js'
import { brakeToStop, wakeTools } from './touch-journey.mjs'
import { checkVinylTouch } from './vinyl-touch.mjs'
import { checkStreetMeetTouch } from './street-meet-touch.mjs'

const out = process.env.RAFFI_SMOKE_OUT || '/tmp/raffi-phone-layout'
const url = new URL(process.env.RAFFI_WORLD_URL || 'http://127.0.0.1:3000/world/index.html')
url.search = new URLSearchParams({ debug: '1', seed: 'FIXED', tier: process.env.RAFFI_FUNCTIONAL_TIER || 'low', hour: '14' })
const sizes = [[302, 405], [357, 390], [357, 466], [422, 600], [566, 258], [665, 313], [748, 278], [375, 507]]
const limits = {
  street: [16, 3], job: [18, 4], car: [18, 6], race: [20, 6], board: [20, 8], call: [28, 2],
  garage: [16, 4], result: [30, 8], chase: [32, 8],
}
const report = []
const failures = []
await fs.mkdir(out, { recursive: true })
const browser = await chromium.launch({
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
})
const page = await browser.newPage({ hasTouch: true, isMobile: true, deviceScaleFactor: 1, viewport: { width: 302, height: 405 } })
page.on('pageerror', error => failures.push(error.message))
page.setDefaultTimeout(90_000)

// Exact union area. A child control sitting inside its parent's card should
// cost no extra screen space. Invisible gesture zones have no painted box.
function covered(boxes) {
  const xs = [...new Set(boxes.flatMap(b => [b.left, b.right]))].sort((a, b) => a - b)
  let area = 0
  for (let i = 1; i < xs.length; i++) {
    const strip = boxes.filter(b => b.left < xs[i] && b.right > xs[i - 1]).sort((a, b) => a.top - b.top)
    let bottom = 0
    for (const b of strip) {
      area += (xs[i] - xs[i - 1]) * Math.max(0, b.bottom - Math.max(bottom, b.top))
      bottom = Math.max(bottom, b.bottom)
    }
  }
  return area
}

// Runs in Chromium. Rounded corners are not touch targets. Sample inside
// each corner's actual radius, including targets partly behind another box.
function inspect(moment) {
  const issues = []
  const visible = el => !!(el?.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) && el.offsetWidth && el.offsetHeight)
  const get = id => document.getElementById(id)
  const rect = el => {
    const { left, right, top, bottom } = el.getBoundingClientRect()
    const id = el.id || el.className || el.textContent.trim()
    if (left < -.5 || top < -.5 || right > innerWidth + .5 || bottom > innerHeight + .5) issues.push(id + ' outside viewport')
    painted.push({ el, id, left, top, right, bottom })
    return { id, left: Math.max(0, left), top: Math.max(0, top), right: Math.min(innerWidth, right), bottom: Math.min(innerHeight, bottom) }
  }
  // A word that breaks across two lines has a box on each.
  const broken = el => {
    const words = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), out = []
    while (words.nextNode()) for (const { 0: word, index } of words.currentNode.data.matchAll(/\S+/g)) {
      const range = document.createRange()
      range.setStart(words.currentNode, index)
      range.setEnd(words.currentNode, index + word.length)
      if (new Set([...range.getClientRects()].map(r => Math.round(r.top))).size > 1) out.push(word)
    }
    return out
  }
  const painted = []
  const buttons = []
  const boxes = []
  const controls = moment === 'boot' ? '#boot button'
    : moment === 'vinyl' ? '.panel.dig button'
    : moment === 'chat' ? '#neighbor-replies button, #btn-action' : '#hud button, #side-activities button'
  for (const el of document.querySelectorAll(controls)) {
    if (!visible(el)) continue
    const { left, top, width, height } = el.getBoundingClientRect()
    const css = getComputedStyle(el)
    for (const word of broken(el)) issues.push(word + ' breaks across two lines')
    if ((moment === 'chat' || moment === 'vinyl') && (height < 44 || width < 44)) issues.push('small ' + moment + ' target ' + el.textContent.trim())
    if (el.id === 'btn-slide' && moment === 'board') {
      const text = document.createRange()
      text.selectNodeContents(el)
      const label = text.getBoundingClientRect()
      if (label.width > width || label.height > parseFloat(css.lineHeight) + 1) issues.push('Manual label does not fit')
    }
    let hits = 0, samples = 0
    for (let i = 0; i < 10; i++) for (let j = 0; j < 10; j++) {
      const x = (i + .5) * width / 10, y = (j + .5) * height / 10
      const radius = css['border' + (j < 5 ? 'Top' : 'Bottom') + (i < 5 ? 'Left' : 'Right') + 'Radius']
      const r = Math.min(width / 2, height / 2, parseFloat(radius) * (radius.endsWith('%') ? Math.min(width, height) / 100 : 1))
      if (Math.hypot(Math.max(0, r - Math.min(x, width - x)), Math.max(0, r - Math.min(y, height - y))) > r) continue
      samples++
      if (el.contains(document.elementFromPoint(left + x, top + y))) hits++
    }
    const box = rect(el)
    if (!samples || hits < .9 * samples) issues.push(box.id + ' tappable ' + hits + '/' + samples)
    buttons.push({ id: box.id, hits, samples })
    boxes.push(box)
  }

  if (moment === 'chat' || moment === 'vinyl') return { issues, buttons, boxes }

  if (moment === 'boot') {
    if (!visible(get('boot-start')) || get('boot-start').offsetHeight < 44) issues.push('Step outside missing or too small')
    if (visible(get('hud'))) issues.push('game controls behind title')
    if (get('boot').scrollTop || window.scrollY) issues.push('title scrolled')
    for (const el of document.querySelectorAll('#boot-inner > :not(button)')) if (visible(el)) boxes.push(rect(el))
    return { issues, buttons, boxes }
  }

  for (const el of document.querySelectorAll([
    '.hud-top-left', '.hud-top-right', '#minimap', '#speedo', '#radio', '#stamina', '#interaction-prompt',
    '#stick-base', '#subtitle', '#toast', '#job-slip', '#hicks', '#ride-cue', '#skate-line', '#loft-grip', '#courier', '.police-callout',
  ].join(','))) {
    if (visible(el)) boxes.push(rect(el))
  }
  // Two things side by side keep to their own ground. A button on its own card does not count.
  painted.forEach((a, i) => {
    for (const b of painted.slice(i + 1)) {
      if (a.el.contains(b.el) || b.el.contains(a.el)) continue
      if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) issues.push(a.id + ' and ' + b.id + ' overlap')
    }
  })
  const map = get('minimap')
  const goal = get('objective')
  const overlaps = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
  if (moment === 'goal') {
    if (!visible(goal) || !goal.textContent.trim()) issues.push('goal missing')
    if (goal.offsetHeight > parseFloat(getComputedStyle(goal).lineHeight) * 2 + 1) issues.push('goal over two lines')
    if (overlaps(goal.parentElement.getBoundingClientRect(), map.getBoundingClientRect())) issues.push('goal overlaps map')
    return { issues, buttons, boxes, goal: goal.textContent }
  }

  const wanted = moment === 'result' || moment === 'chase'
  if (visible(get('game-question'))) issues.push('help visible')
  if (visible(get('compliance')) !== wanted) issues.push(wanted ? 'Heat missing' : 'zero Heat visible')
  if (moment !== 'chase' && ['btn-radio', 'btn-cam', 'clock', 'wallet'].some(id => visible(get(id)))) issues.push('wake-only controls showing')
  const required = ['pause']
  if (moment !== 'call') required.push('phone')
  if (['board', 'car', 'race', 'result', 'chase'].includes(moment)) required.push('second')
  else if (visible(get('btn-second'))) issues.push('Run visible in Simple')
  if (moment !== 'street') required.push('action')
  if (['car', 'race', 'result', 'chase'].includes(moment)) required.push('exit', 'handbrake')
  if (moment === 'board') required.push('exit', 'slide', 'punch')
  if (['street', 'job', 'board', 'garage'].includes(moment)) required.push('jump')
  for (const id of required) if (!visible(get('btn-' + id))) issues.push(id + ' missing')
  // The result card has the map's corner until you retry or drive off.
  if (moment !== 'call' && visible(map) !== (moment !== 'result')) issues.push('map ' + (moment === 'result' ? 'behind the result' : 'missing'))
  if (wanted && ![...document.querySelectorAll('#toast, #subtitle.caption, .police-callout')].some(visible)) issues.push('message missing')
  if (moment === 'garage') {
    // The longest word the street puts on this button.
    const button = get('btn-action'), label = button.textContent
    button.textContent = 'SUBWAY'
    if (broken(button).length) issues.push('SUBWAY breaks across two lines')
    button.textContent = label
  }
  if (moment === 'race') {
    const line = document.querySelector('#hicks .race-line')
    if (!visible(line) || !line.textContent.trim() || line.scrollWidth > line.clientWidth + 1 || line.offsetHeight > parseFloat(getComputedStyle(line).lineHeight) + 1) issues.push('race summary does not fit one line')
    if (visible(goal)) issues.push('race and objective both showing')
  }
  if (moment === 'call' && !visible(get('subtitle'))) issues.push('call missing')

  // Project the actual chase view. The actor is usually below centre and
  // the board and car sit at different heights on the screen.
  const { cam, player } = window.layout
  const vehicle = player.vehicle
  const points = vehicle?.kind === 'car' ? [.45, 1.15] : [.12, .95, 1.6]
  const actor = points.map(y => {
    const p = (vehicle?.mesh || player.group).position.clone()
    p.y += y
    p.project(cam.camera)
    const x = (p.x + 1) * innerWidth / 2, top = (1 - p.y) * innerHeight / 2
    if (!(p.z >= -1 && p.z <= 1 && x >= 0 && x < innerWidth && top >= 0 && top < innerHeight)) issues.push('actor off screen')
    for (const b of boxes) {
      if (x > b.left && x < b.right && top > b.top && top < b.bottom) issues.push(b.id + ' covers actor')
    }
    return [Math.round(x), Math.round(top)]
  })
  return { issues: [...new Set(issues)], buttons, boxes, actor }
}

async function audit(moment) {
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    // Refresh the six-second goal timer through the game's normal setter.
    // Slow software rendering can outlast a single announcement on rotation.
    if (moment === 'goal') {
      await page.evaluate(() => {
        const goal = document.getElementById('objective').textContent
        window.layout.setObjective(goal.startsWith('TAKE THE ENGINEER')
          ? 'CROSS THE WATERFRONT AND DELIVER THE CRATES TO THE LAST LOADING BAY'
          : 'TAKE THE ENGINEER HOME TO THE HEIGHTS AND PLAY THEIR REQUESTS')
      })
      await page.locator('#objective').waitFor()
    }
    if (moment === 'result') await wreck()
    if (moment === 'chase') await wakeTools(page)
    if (moment === 'result' || moment === 'chase') await page.evaluate(() => window.layout.toast('ENGINE’S DONE · GET OUT AND FIND ANOTHER RIDE', 5))
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
    // Police talk goes first and a notice waits its turn, so there can be a beat with neither.
    let row = await page.evaluate(inspect, moment)
    for (let tries = 0; row.issues.includes('message missing') && tries < 40; tries++) {
      await page.waitForTimeout(100)
      row = await page.evaluate(inspect, moment)
    }
    // The transparent tap-to-continue layer gets tested too. It draws no
    // additional button over the text of the call.
    const count = row.buttons.filter(b => b.id !== 'subtitle-next').length
    const pct = covered(row.boxes) * 100 / (width * height)
    const name = moment + '-' + width + 'x' + height
    if (moment === 'job') {
      const jump = b => b.id === 'btn-jump'
      const street = report.find(r => r.name === 'street-' + width + 'x' + height)
      assert.deepEqual(row.boxes.find(jump), street.boxes.find(jump), name + ' offer moved Jump')
    }
    if (width === 375 && limits[moment]) {
      const [maxArea, maxCount] = limits[moment]
      if (pct > maxArea) row.issues.push(pct.toFixed(2) + '% over ' + maxArea + '%')
      if (count > maxCount) row.issues.push(count + ' buttons over ' + maxCount)
    }
    report.push({ name, count, pct, ...row })
    for (const issue of row.issues) failures.push(name + ' ' + issue)
    if (width === 375 || width === 302 || width === 566 || row.issues.length) {
      await page.screenshot({ path: out + '/' + name + '.png' })
    }
    console.info(name, count + ' buttons', pct.toFixed(2) + '%', ...row.issues)
    if (moment === 'result') await retry(name)
  }
}

/** Mid-race, out of nowhere: the car is done and there are police about. */
async function wreck() {
  await page.evaluate(() => {
    window.layout.player.vehicle.damage = 1
    window.RAFFI_WORLD.setComplianceTier(2)
  })
  await page.locator('#hicks[data-stage=miss]').waitFor()
  await page.locator('#compliance').waitFor()
}

/** The green button has to give you the race back: on the line, sound car, nobody after you. */
async function retry(name) {
  await page.locator('#hicks button', { hasText: 'Retry' }).tap()
  const ready = await page.locator('#hicks[data-stage=ready]').waitFor({ timeout: 10_000 }).then(() => true, () => false)
  const left = await page.evaluate(() => ({ damage: window.layout.player.vehicle.damage, heat: window.layout.state.compliance.tier }))
  assert.deepEqual({ ready, ...left }, { ready: true, damage: 0, heat: 0 }, name + ' Retry')
}

async function buyNightTransfer() {
  const { before, back } = await page.evaluate(async () => {
    const { teleportPlayer } = await import('/world/game/player.js')
    const { earn, walletCash } = await import('/world/game/life.js')
    const room = window.layout.state.interior
    const rack = room.spots.find(s => s.kind === 'thrift')
    const back = { x: window.layout.state.player.x, z: window.layout.state.player.z }
    earn(24, { quiet: true })
    teleportPlayer(rack.x, rack.z)
    return { before: walletCash(), back }
  })
  await page.locator('#btn-action', { hasText: /^BROWSE$/ }).tap()
  const jacket = page.locator('#shop-items button', { hasText: 'Night Transfer jacket' })
  await jacket.waitFor()
  assert.match(await jacket.innerText(), /\$24/)
  assert.doesNotMatch(await page.locator('#shop-menu').innerText(), /First Fitting|Fire Escape jacket|Petal Press jacket/i)
  assert.ok((await jacket.boundingBox()).height >= 44)
  await jacket.tap()
  await page.locator('#shop-items button[aria-pressed=true]', { hasText: 'Night Transfer' }).waitFor()
  await jacket.tap()
  const paid = await page.evaluate(() => ({
    cash: window.RAFFI_WORLD.life().cash,
    wardrobe: JSON.parse(localStorage.getItem('raffi-world:wardrobe:v1')),
  }))
  assert.equal(paid.cash, before - 24, 'tapping a worn jacket charged twice')
  assert.equal(paid.wardrobe.look.top, 'transfer-blue')
  assert.ok(paid.wardrobe.owned.includes('top:transfer-blue'))
  await page.screenshot({ path: out + '/night-transfer.png' })
  await page.locator('#shop-close').tap()
  await page.waitForFunction(() => !window.layout.state.paused)
  await page.evaluate(async () => {
    const { teleportPlayer } = await import('/world/game/player.js')
    const mirror = window.layout.state.interior.spots.find(s => s.kind === 'mirror')
    teleportPlayer(mirror.x, mirror.z)
  })
  await page.locator('#btn-action', { hasText: /^MIRROR$/ }).tap()
  for (const piece of ['Bedford houndstooth blazer', 'Pewter trousers', 'Bone court sneakers', 'Round black frames']) {
    const choice = page.locator('#shop-items button', { hasText: piece })
    await choice.tap()
    assert.equal(await choice.getAttribute('aria-pressed'), 'true')
  }
  await page.locator('#shop-close').tap()
  await page.waitForFunction(() => !window.layout.state.paused)
  const kit = await page.evaluate(async ({ x, z }) => {
    const { teleportPlayer } = await import('/world/game/player.js')
    const { gfx } = await import('/world/engine/render.js')
    teleportPlayer(x, z)
    const parts = []
    gfx.scene.traverse(o => {
      if (/^player-(portrait|glasses:)/.test(o.name)) parts.push(o.name)
    })
    return { parts: parts.sort(), cash: window.RAFFI_WORLD.life().cash, wardrobe: window.RAFFI_WORLD.wardrobe() }
  }, back)
  assert.equal(kit.cash, paid.cash)
  assert.deepEqual(kit.parts, ['player-glasses:round-ink', 'player-portrait'])
  assert.equal(kit.wardrobe.look.top, 'bedford-check')
  assert.ok(kit.wardrobe.owned.includes('top:transfer-blue'))
  await settleCamera()
  await page.screenshot({ path: out + '/bedford-check.png' })
}

async function settleCamera() {
  const until = await page.evaluate(() => window.layout.state.time + 1)
  await page.waitForFunction(t => window.layout.state.time >= t, until)
}

async function sidewalkChat() {
  // Vic stops beside Ren on Bedford. Both stay at their respective spots
  // while talking. Approach from the street, beyond Ren and Lorna’s reach.
  const vic = neighborVoice('record-friends-b')
  const talk = page.locator('#btn-action', { hasText: /^TALK$/ })
  const chat = page.locator('#subtitle.show.chatting')
  const replies = page.locator('#neighbor-replies button')
  const approach = async () => {
    await page.evaluate(async () => {
      const { teleportPlayer } = await import('/world/game/player.js')
      teleportPlayer(-77, 109.12, -.33)
      window.RAFFI_WORLD.setCameraMode('chase')
    })
    await settleCamera()
    await talk.tap()
    await chat.waitFor()
    assert.equal(await chat.locator('#subtitle-speaker').textContent(), vic.name)
  }
  const finish = async text => {
    await chat.locator('#subtitle-next.ready:not([hidden])').waitFor({ state: 'attached' })
    assert.equal(await chat.locator('#subtitle-text').textContent(), text)
    assert.equal(await replies.first().isVisible(), false)
    await page.locator('#btn-action', { hasText: /^NEXT$/ }).tap()
    await chat.waitFor({ state: 'hidden' })
  }

  await approach()
  await page.locator('#btn-action', { hasText: /^LATER$/ }).waitFor()
  assert.equal(await chat.locator('#subtitle-text').textContent(), vic.day)
  assert.deepEqual(await replies.locator('span').allTextContents(), vic.choices.map(c => c.label))
  const row = await page.evaluate(inspect, 'chat')
  assert.equal(row.buttons.length, 3, 'two answers and Later')
  assert.deepEqual(row.issues, [])
  await page.screenshot({ path: out + '/sidewalk-chat.png' })
  await replies.nth(1).tap()
  await finish(vic.choices[1].reply)

  // Break contact before returning. Only placement is a fixture. The
  // reply and what Vic remembers must come from the real touch buttons.
  await page.evaluate(() => window.RAFFI_WORLD.teleport(-74.4, 109.12))
  await settleCamera()
  await talk.waitFor({ state: 'hidden' })
  await approach()
  await finish(vic.choices[1].again)
}

async function place(pose) {
  await page.evaluate(({ x, z }) => {
    window.RAFFI_WORLD.dismissDialogue()
    window.RAFFI_WORLD.teleport(x, z)
  }, pose)
  await settle()
}

async function settle() {
  // Wait in simulation time for entry animation, street signs and temporary
  // hints to end. No assumptions about the frame rate of the CI renderer.
  const until = await page.evaluate(() => window.layout.state.time + 4.5)
  await page.waitForFunction(t => window.layout.state.time >= t && !document.querySelector('#toast.show, #job-slip.show'), until)
  await page.evaluate(() => window.RAFFI_WORLD.dismissDialogue())
}

async function ride(ride, moment) {
  await place(ride.at)
  await page.locator('#btn-action').tap()
  await page.waitForFunction(id => window.layout.state.player.vehicle === id, ride.archetype)
  await settle()
  await audit(moment)
  await page.locator('#btn-exit').tap()
  await page.waitForFunction(() => !window.layout.player.vehicle)
}

try {
  await page.goto(url.href, { waitUntil: 'domcontentloaded' })
  await page.locator('#boot-start').waitFor()
  await page.addStyleTag({ content: '#debug { display:none !important }' })
  await audit('boot')

  url.searchParams.set('auto', '1')
  await page.goto(url.href, { waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => window.RAFFI_WORLD?.ready && window.RAFFI_WORLD.stats().drawCalls > 0)
  await page.addStyleTag({ content: '#debug { display:none !important }' })
  const { spawn, rides, job } = await page.evaluate(async () => {
    const { state, data, bus } = await import('/world/engine/state.js')
    const { cam } = await import('/world/engine/camera.js')
    const { player } = await import('/world/game/player.js')
    const { setObjective, toast } = await import('/world/game/hud.js')
    window.layout = { state, data, bus, cam, player, setObjective, toast }
    window.RAFFI_WORLD.dismissDialogue()
    return {
      spawn: data.world.spawn,
      rides: data.world.landmarks.find(l => l.type === 'mobility-hub').rides,
      job: data.missions.missions.find(m => m.id === 'deal-clock').marker,
    }
  })

  // Willow Place pavement across from the coffee shop, clear of the
  // garage, the shop doorway and the opening taxi's interaction radius.
  await place({ x: -433, z: -150.9 })
  const objective = await page.locator('#objective').textContent()
  await audit('goal')
  await page.evaluate(text => window.layout.setObjective(text), objective)
  await page.locator('#btn-action').waitFor({ state: 'hidden' })
  await audit('street')
  await place(job)
  await page.waitForFunction(() => document.getElementById('btn-action').textContent === 'START')
  await audit('job')

  await page.evaluate(() => window.layout.bus.emit('dialogue', { id: 'm-deal-clock-start', blocking: true }))
  await page.locator('#subtitle.call.show #subtitle-next.ready').waitFor({ state: 'attached' })
  await audit('call')
  await page.locator('#btn-action').tap()
  await page.locator('#subtitle.call.show:not(.caption)').waitFor({ state: 'hidden' })

  await ride(rides.find(r => r.archetype === 'skateboard'), 'board')
  await ride(rides.find(r => r.archetype === 'grand-tourer'), 'car')
  await place(spawn)
  await page.waitForFunction(() => /garage/i.test(document.getElementById('btn-action').textContent))
  await audit('garage')
  await page.locator('#btn-action').tap()
  await page.locator('#garage-hook').tap()
  await page.locator('#hicks[data-stage=ready]').waitFor()
  await settle()
  await audit('race')

  // A held thumb on the gas should leave no accidental dismount target.
  const gas = await page.locator('#btn-action').boundingBox()
  const cdp = await page.context().newCDPSession(page)
  try {
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart', touchPoints: [{ x: gas.x + gas.width / 2, y: gas.y + gas.height / 2, id: 1 }],
    })
    await page.waitForFunction(() => window.layout.player.vehicle.speed > 7)
    assert.equal(await page.locator('#btn-exit').isVisible(), false, 'Exit over moving pedals')
  } finally {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await cdp.detach()
  }
  await page.locator('#btn-pause').tap()
  await page.locator('[data-pause=race-free]').tap()
  await page.locator('#hicks').waitFor({ state: 'hidden' })

  await brakeToStop(page)
  await page.locator('#btn-phone').tap()
  await page.locator('#phone-river').tap()
  await page.locator('#phone-races').tap()
  await page.locator('[data-street-race=expressway]').tap()
  await page.locator('#hicks[data-stage=ready]').waitFor()
  await audit('result')
  await page.locator('#btn-pause').tap()
  const signs = await page.evaluate(() => ['btn-zoom-out', 'btn-zoom-in'].map(id => {
    const button = document.getElementById(id), text = document.createRange()
    text.selectNodeContents(button)
    const sign = text.getBoundingClientRect(), box = button.getBoundingClientRect()
    return Math.abs(sign.left + sign.right - box.left - box.right) / 2
  }))
  for (const off of signs) if (off > 1.5) failures.push('zoom sign ' + off.toFixed(1) + ' px off centre')
  await page.screenshot({ path: out + '/pause.png' })
  await page.locator('[data-pause=race-free]').tap()
  await page.locator('#hicks').waitFor({ state: 'hidden' })
  await wakeTools(page)
  for (const id of ['btn-radio', 'clock', 'wallet']) assert.ok(await page.locator('#' + id).isVisible(), 'tap did not wake ' + id)
  assert.equal(await page.locator('#compliance').isVisible(), false, 'zero Heat on wake')
  await page.evaluate(() => window.RAFFI_WORLD.setComplianceTier(2))
  await page.locator('#compliance').waitFor()
  assert.match(await page.locator('#objective').innerText(), /repaint/i)
  await audit('chase')

  await page.evaluate(() => window.RAFFI_WORLD.setComplianceTier(0, 0))
  await brakeToStop(page)
  await page.locator('#btn-exit').tap()
  await page.waitForFunction(() => window.layout.state.mode === 'foot')
  const shops = []
  for (const id of ['thrift', 'barber', 'b-side', 'venue']) {
    // Approach the real storefront. Only the street position is a fixture.
    // The gold button must put Raf and the chase lens in the aisle on entry.
    const door = await page.evaluate(async id => {
      const { data } = await import('/world/engine/state.js')
      return data.world.interiors.find(room => room.id === id).exit
    }, id)
    await place(door)
    await page.locator('#btn-action', { hasText: /^ENTER$/ }).tap()
    await page.waitForFunction(id => window.RAFFI_WORLD.interiorSnapshot().active === id, id)
    const exit = page.locator('#btn-action', { hasText: /^EXIT$/ })
    await exit.waitFor()
    const framing = await page.evaluate(() => {
      const { cam, player, state, data } = window.layout
      const at = height => {
        const p = player.group.position.clone()
        p.y += height
        return p
      }
      return {
        id: state.interior.id, mode: cam.modeId,
        distance: cam.camera.position.distanceTo(at(1.45)),
        // 4 m back in most rooms. B-Side keeps its camera closer, and in proportion.
        least: 4 * (state.interior.footDistance ?? data.world.camera.footDistance) / data.world.camera.footDistance,
        head: at(1.75).project(cam.camera).toArray(),
        feet: at(0).project(cam.camera).toArray(),
      }
    })
    await page.screenshot({ path: out + '/' + id + '-entry.png' })
    shops.push(framing)
    if (framing.id !== id || framing.mode !== 'chase' || !(framing.distance > framing.least)) failures.push(id + ' camera at the door: ' + JSON.stringify(framing))
    if (![...framing.head, ...framing.feet].every(n => Math.abs(n) < 1) || framing.head[1] <= framing.feet[1]) failures.push(id + ' player outside frame')
    if (id === 'thrift') await buyNightTransfer()
    // Leave the way people do, facing the door.
    await page.evaluate(async () => {
      const { teleportPlayer } = await import('/world/game/player.js')
      const { alignShopView } = await import('/world/engine/camera.js')
      const { x, z } = window.layout.state.player
      teleportPlayer(x, z, 0)
      alignShopView()
    })
    await exit.tap()
    await page.waitForFunction(() => window.RAFFI_WORLD.interiorSnapshot().active === null)
    // Out on the pavement the camera is already behind you, not swinging round to find you.
    const behind = await page.evaluate(() => {
      const { cam, state } = window.layout
      const x = state.player.x - cam.camera.position.x, z = state.player.z - cam.camera.position.z
      return (x * Math.sin(state.player.yaw) + z * Math.cos(state.player.yaw)) / Math.hypot(x, z)
    })
    if (!(behind > .7)) failures.push(id + ' camera on the way out: ' + behind.toFixed(2))
  }
  await fs.writeFile(out + '/phone-shops.json', JSON.stringify(shops, null, 2))
  await sidewalkChat()

  // One thumb walks at ordinary travel, pushes through to sprint and
  // lifts. Check the input and the visible cue agree on each change.
  await place({ x: -433, z: -150.9 })
  await page.evaluate(async () => { window.layout.input = (await import('/world/engine/input.js')).input })
  const stick = await page.locator('#stick-zone').boundingBox()
  const thumb = await page.context().newCDPSession(page)
  const drag = (type, dy) => thumb.send('Input.dispatchTouchEvent', {
    type, touchPoints: [{ x: stick.x + stick.width / 2, y: stick.y + stick.height / 2 - dy, id: 1 }],
  })
  try {
    await drag('touchStart', 0)
    await drag('touchMove', 54)
    await page.waitForFunction(() => window.layout.input.moveAmount > .9)
    assert.equal(await page.evaluate(() => window.layout.input.run), false)
    assert.equal(await page.locator('#stick-base.sprint').count(), 0)
    await drag('touchMove', 80)
    await page.waitForFunction(() => window.layout.input.run)
    await page.locator('#stick-base.on.sprint').waitFor()
    await page.screenshot({ path: out + '/stick-sprint.png' })
  } finally {
    await thumb.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await thumb.detach()
  }
  await page.waitForFunction(() => !window.layout.input.run && !window.layout.input.moveAmount)
  assert.equal(await page.locator('#stick-base.sprint').count(), 0)

  assert.equal(report.length, sizes.length * (2 + Object.keys(limits).length))
  await checkVinylTouch(page, out, inspect)
  await checkStreetMeetTouch(browser, url.href, out)
  assert.deepEqual(failures, [])
  await checkKeyboard(rides.find(r => r.archetype === 'grand-tourer').at)
} catch (error) {
  await page.screenshot({ path: out + '/failure.png' }).catch(() => {})
  throw error
} finally {
  await fs.writeFile(out + '/phone-layout.json', JSON.stringify({ report, failures }, null, 2))
  await browser.close()
}

// Replay the same street and car with a mouse and keyboard. Touch functions
// belong in the bottom tools on desktop, never on top of the view.
async function checkKeyboard(car) {
  const pc = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  pc.setDefaultTimeout(90_000)
  const errors = []
  pc.on('pageerror', error => errors.push(error.message))
  try {
    await pc.goto(url.href, { waitUntil: 'domcontentloaded' })
    await pc.waitForFunction(() => window.RAFFI_WORLD?.ready && window.RAFFI_WORLD.stats().drawCalls > 0)
    await pc.addStyleTag({ content: '#debug { display:none !important }' })
    await pc.evaluate(async () => {
      window.city = (await import('/world/engine/state.js')).state
      window.RAFFI_WORLD.dismissDialogue()
      window.RAFFI_WORLD.teleport(-433, -150.9)
    })
    await pc.waitForFunction(() => window.city.player.traversal?.grounded)
    assert.equal(await pc.locator('#touch').isVisible(), false)
    assert.equal(await pc.locator('#compliance').isVisible(), false)
    for (const width of [768, 1101, 1280]) {
      await pc.setViewportSize({ width, height: 800 })
      const targets = await pc.locator('#play-tools button').evaluateAll(items => items.map(button => {
        const b = button.getBoundingClientRect()
        const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)
        return b.top > innerHeight - 72 && b.bottom <= innerHeight && b.right <= innerWidth
          && (innerWidth <= 1100 || b.left >= innerWidth - 330) && button.contains(hit)
      }))
      assert.deepEqual(targets, [true, true, true, true], 'desktop controls at ' + width)
    }
    await pc.screenshot({ path: out + '/desktop-street.png' })
    await pc.locator('#game-question').click()
    await pc.locator('#cheat-close').click()
    await pc.keyboard.press('p')
    await pc.locator('#phone-close').waitFor()
    await pc.keyboard.press('Escape')
    await pc.locator('#phone').waitFor({ state: 'hidden' })
    assert.doesNotMatch(await pc.locator('#toast').textContent(), /run captured|not enough replay data/i)
    await pc.keyboard.down('Shift')
    await pc.keyboard.down('w')
    await pc.waitForFunction(() => window.city.player.speed > 3)
    await pc.keyboard.up('w')
    await pc.keyboard.up('Shift')
    await pc.keyboard.down('k')
    await pc.waitForFunction(() => window.city.player.traversal.phase === 'air')
    await pc.keyboard.up('k')
    await pc.waitForFunction(() => window.city.player.traversal.grounded)
    await pc.keyboard.press('z')
    await pc.waitForFunction(() => window.city.player.traversal.phase === 'slide')
    await pc.waitForFunction(() => window.city.player.traversal.phase === 'ground')
    await pc.evaluate(({ x, z }) => window.RAFFI_WORLD.teleport(x, z), car)
    await pc.locator('#interaction-prompt.show', { hasText: /GRAND TOURER/ }).waitFor()
    await pc.keyboard.press('e')
    await pc.waitForFunction(() => window.city.player.vehicle === 'grand-tourer')
    await pc.keyboard.down('w')
    await pc.waitForFunction(() => window.city.player.speed > 5)
    await pc.keyboard.up('w')
    // Taking the first ride advances the street goal from the garage to Deal Clock.
    const goal = await pc.locator('#objective').textContent()
    assert.ok(goal)
    await pc.evaluate(() => window.RAFFI_WORLD.setComplianceTier(2))
    await pc.locator('#compliance').waitFor()
    assert.match(await pc.locator('#objective').innerText(), /repaint/i)
    await pc.screenshot({ path: out + '/desktop-drive.png' })
    await pc.evaluate(() => window.RAFFI_WORLD.setComplianceTier(0, 0))
    await pc.locator('#compliance').waitFor({ state: 'hidden' })
    assert.equal(await pc.locator('#objective').textContent(), goal)
    const view = await pc.evaluate(() => window.city.camera.mode)
    await pc.keyboard.press('c')
    await pc.waitForFunction(mode => window.city.camera.mode !== mode, view)
    await pc.locator('#desktop-pause').click()
    await pc.locator('[data-pause="resume"]').click()
    await pc.waitForFunction(() => !window.city.paused)
    await checkDriveAudio(pc, out)
    assert.deepEqual(errors, [])
  } catch (error) {
    await pc.screenshot({ path: out + '/desktop-failure.png' }).catch(() => {})
    throw error
  } finally {
    await pc.close()
  }
}
