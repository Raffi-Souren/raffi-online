#!/usr/bin/env node
/** Real controls from Jules's first point to a saved, playable second opponent.
 * The park position and dismissal of the opening dialogue are the only fixtures.
 */
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'

const out = process.env.RAFFI_SMOKE_OUT || '/tmp/raffi-tennis-ladder'
const url = new URL(process.env.RAFFI_WORLD_URL || 'http://127.0.0.1:3081/world/index.html')
for (const [key, value] of Object.entries({ debug: '1', seed: 'FIXED', tier: 'low', hour: '14' })) {
  url.searchParams.set(key, value)
}
url.searchParams.delete('auto')
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ headless: true, args: [
  '--no-sandbox', ...(process.env.RAFFI_GPU === 'metal'
    ? ['--use-angle=metal'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']),
] })
const context = await browser.newContext({
  viewport: { width: 1280, height: 900 }, hasTouch: true,
  recordVideo: { dir: out + '/video', size: { width: 1280, height: 900 } },
})
const page = await context.newPage()
const report = { checks: [], errors: [], swings: 0 }
page.on('pageerror', e => report.errors.push(e.stack || e.message))
page.on('console', message => { if (message.type() === 'error') report.errors.push(message.text()) })
page.on('response', response => { if (response.status() >= 400) report.errors.push(response.status() + ' ' + response.url()) })
const court = page.locator('#park-sports')
const button = name => court.getByRole('button', { name, exact: true })
const choice = rung => court.locator('.sports-tennis-pick [data-tennis-rung="' + rung + '"]')
const snap = () => page.evaluate(() => RAFFI_WORLD.sportsSnapshot())
const shot = name => page.screenshot({ path: out + '/' + name + '.png' })

async function openPark(bootAction) {
  await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 120000 })
  await page.locator('#boot-' + bootAction).click({ timeout: 120000 })
  await page.waitForFunction(() => window.RAFFI_WORLD?.ready)
  const frame = await page.evaluate(async () => {
    RAFFI_WORLD.dismissDialogue()
    RAFFI_WORLD.teleport(-310, -406)
    const { state } = await import('/world/engine/state.js')
    return state.frame
  })
  await page.waitForFunction(async previous => {
    const { state } = await import('/world/engine/state.js')
    return state.frame >= previous + 3
  }, frame)
  await page.keyboard.press('e')
  await court.waitFor({ state: 'visible' })
  await button('Tennis').click()
  await choice(0).waitFor({ state: 'visible' })
}

async function checkPicker(open) {
  const names = ['Jules', 'Nico', 'Imani', 'Mateo', 'Rosa']
  assert.equal(await court.locator('[data-tennis-rung]').count(), names.length)
  for (const [i, name] of names.entries()) {
    assert.match(await choice(i).textContent(), new RegExp(name, 'i'))
    assert.equal(await choice(i).isEnabled(), i <= open, name + ' availability')
  }
  const fits = await court.locator('.sports-card').evaluate(card =>
    card.scrollWidth <= card.clientWidth + 1 && card.getBoundingClientRect().right <= innerWidth + 1)
  assert.ok(fits, 'Partner picker should fit without horizontal scrolling')
}

async function waitForCourt(mode, rung) {
  await page.waitForFunction(() => !!RAFFI_WORLD.sportsSnapshot().game ||
    document.querySelector('.sports-brief')?.textContent.includes('could not open'), null, { timeout: 120000 })
  const current = await snap()
  assert.equal(current.mode, mode)
  assert.equal(current.game?.rung, rung, 'The court must load with the selected partner')
  assert.deepEqual(current.game.score, { player: 0, opponent: 0 })
  const opponent = await court.locator('.sports-side.right .sports-name').textContent()
  assert.equal(opponent, rung === 0 ? 'JULES' : 'NICO')
}

const held = new Set()
async function keys(wanted) {
  for (const key of held) if (!wanted.includes(key)) {
    await page.keyboard.up(key)
    held.delete(key)
  }
  for (const key of wanted) if (!held.has(key)) {
    await page.keyboard.down(key)
    held.add(key)
  }
}

// Cover the baseline, plant with SET and aim away from Jules. Buffer a swing
// just before the bounce. Re-aim every stroke because each placement is spent.
function playShot(s) {
  const { ball, player, opponent } = s
  const incoming = ball?.lastHit === 'opponent'
  const serving = s.phase === 'serve' && s.server === 'player'
  const x = incoming ? Math.max(-3.8, Math.min(3.8, ball.x + ball.vx * Math.max(0, (player.z - ball.z) / ball.vz))) : 0
  const dx = x - player.x
  const close = incoming && ball.z >= player.z - 2.1 && ball.z < player.z && Math.abs(ball.x - player.x) < 1.05
  const swing = !s.pending && s.cooldown <= 0 && (serving || s.inReach || close)
  const set = serving || swing || (incoming && ball.z >= 4.4 && Math.abs(dx) < .55)
  const wanted = set ? ['e', opponent.x > 0 ? 'a' : 'd'] : Math.abs(dx) > .22 ? [dx > 0 ? 'd' : 'a'] : []
  return { wanted, swing }
}

async function playJules() {
  const began = Date.now()
  let previous = -1
  while (Date.now() - began < 150000) {
    // Observe a fresh court frame, without polling every city actor or sleeping
    // through the contact window on fast machines.
    const handle = await page.waitForFunction(time => {
      const sport = RAFFI_WORLD.sportsSnapshot()
      return sport.ended || sport.game?.time !== time ? sport : null
    }, previous, { timeout: 10000 })
    const sport = await handle.jsonValue()
    await handle.dispose()
    assert.ok(sport.game, 'Match closed early')
    if (sport.ended) {
      await keys([])
      report.matchSeconds = (Date.now() - began) / 1000
      return sport
    }
    previous = sport.game.time
    const { wanted, swing } = playShot(sport.game)
    await keys(wanted)
    if (swing) {
      await page.keyboard.press('Space')
      report.swings++
    }
  }
  throw Error('Jules match exceeded 150s')
}

try {
  await openPark('start')
  await checkPicker(0)
  assert.equal(await choice(0).getAttribute('aria-checked'), 'true')
  assert.equal((await snap()).progress.tennis.played, 0)
  await shot('01-jules')
  await button('Play short match').click()
  await waitForCourt('match', 0)
  await court.locator('#sports-view').focus()
  const win = report.win = await playJules()
  assert.equal(win.result.won, true)
  assert.equal(win.game.score.player, 3)
  assert.ok(win.game.returns > 0, 'Win requires at least one real return')
  assert.deepEqual(win.game.handGrips, [true, true])
  assert.equal(win.progress.tennis.played, 1)
  assert.equal(win.progress.tennis.wins, 1)
  assert.equal(win.progress.tennis.ladder, 1)
  assert.match(await court.locator('.sports-tennis-stats').textContent(), /clean.*late.*\d+ winners?$/)
  if (win.game.score.opponent === 0) assert.deepEqual(win.progress.tennis.sweeps, ['jules'])
  await shot('02-first-win')
  await button('Next: Nico').click()
  await checkPicker(1)
  assert.equal(await choice(1).getAttribute('aria-checked'), 'true')
  await choice(1).press('ArrowRight')
  assert.equal(await choice(0).getAttribute('aria-checked'), 'true', 'Arrow keys must skip locked rivals')
  await choice(0).press('ArrowLeft')
  assert.equal(await choice(1).getAttribute('aria-checked'), 'true')
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('raffi-world:save:v1:auto')))
  assert.deepEqual(saved.sports, win.progress)
  report.checks.push('Jules win and a single checkpoint unlock Nico only')

  await page.setViewportSize({ width: 320, height: 568 })
  await checkPicker(1)
  await page.setViewportSize({ width: 390, height: 844 })
  await openPark('continue')
  assert.deepEqual((await snap()).progress, win.progress)
  await checkPicker(1)
  await choice(0).tap()
  assert.equal(await choice(0).getAttribute('aria-checked'), 'true')
  await choice(1).tap()
  assert.equal(await choice(1).getAttribute('aria-checked'), 'true')
  assert.match(await court.locator('.sports-tennis-ladder .sports-tell').textContent(), /Nico/)
  await shot('03-phone-nico')
  await button('Practice').tap()
  await waitForCourt('practice', 1)
  await court.locator('[data-sport-control=primary]').tap()
  await page.waitForFunction(() => RAFFI_WORLD.sportsSnapshot().game?.ball?.lastHit === 'player')
  await page.waitForFunction(() => RAFFI_WORLD.sportsSnapshot().game?.ball?.lastHit === 'opponent')
  const practice = await snap()
  await shot('04-phone-return')
  assert.equal(practice.game.ball.shot, 'cross')
  assert.deepEqual(practice.progress, win.progress)
  await button('Start a match').tap()
  await waitForCourt('match', 1)
  await button('Back to the park ×').tap()
  await court.waitFor({ state: 'hidden' })
  assert.deepEqual((await snap()).progress, win.progress)
  report.checks.push('Continue restores ladder, phone serve draws a Nico crosscourt return, practice and abandoned match do not score')
  assert.deepEqual(report.errors, [])
  console.log('Tennis ladder smoke passed')
} catch (error) {
  report.failure = error.stack || String(error)
  report.last = await snap().catch(() => null)
  await shot('failure').catch(() => {})
  console.error(report.failure)
  process.exitCode = 1
} finally {
  await keys([]).catch(() => {})
  await context.close()
  report.video = await page.video()?.path()
  await writeFile(out + '/report.json', JSON.stringify(report, null, 2))
  await browser.close()
}
