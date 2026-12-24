#!/usr/bin/env node

// The far side of Bedford in the real game: photographed at noon and at
// night on Performance, before and after Crate Dig, with the draw and
// triangle budget read off every picture. In between it checks the promises
// a unit test can't: nothing changes while you are watching, Odette's words
// and her hum follow the save, and a reload keeps the wall painted.
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import { chromium } from 'playwright'

const base = process.env.RAFFI_WORLD_URL || 'http://127.0.0.1:3000/world/index.html'
const out = process.env.RAFFI_SMOKE_OUT || '/tmp/raffi-bedford-block'
const BUDGET = { calls: 250, triangles: 150_000 }
const VIEWS = {
  // Read the new edges at eye level and on a grazing angle down the curb.
  stoops: { eye: [-455, 1.82, -148.05], look: [-443, 2.65, -156], fov: 65 },
  raf: { eye: [-448.75, 1.51, -148.35], look: [-450, 1.29, -151], fov: 40 },
  willow: { eye: [-454.5, 1.7, -148.3], look: [-444, 3.75, -138.5], fov: 64 },
  coupe: { eye: [-455.15, 1.03, -143.3], look: [-460, .82, -146.4], fov: 39 },
  hardware: { eye: [-77.5, 1.9, 107.65], look: [-83.3, 3.72, 118], fov: 61 },
  records: { eye: [-66.7, 1.8, 105.6], look: [-60, 2.45, 116], fov: 57 },
  across: { eye: [-68, 1.7, 107.4], look: [-60, 2.7, 88], fov: 66 },
  high: { eye: [-46, 6.5, 116], look: [-62, 3, 86], fov: 62 },
  yard: { eye: [-44, 2.2, 98.5], look: [-49, 1.9, 82], fov: 62 },
  works: { eye: [-33, 3, 104], look: [-38, 4.4, 80], fov: 62 },
  shops: { eye: [-79, 2, 102], look: [-79, 2.6, 88], fov: 74 },
  window: { eye: [-55.2, 1.8, 96.6], look: [-58, 2, 88], fov: 60 },
  counter: { eye: [-56.4, 1.75, 93.4], look: [-57.4, 1.45, 89], fov: 55 },
  crossword: { eye: [-51.6, 1.9, 94.6], look: [-50.1, 0.9, 91.4], fov: 48 },
}
await fs.mkdir(out, { recursive: true })
const report = { pictures: {}, checks: [], heard: {} }, errors = []
const browser = await chromium.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const context = await browser.newContext({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: 1 })
const page = await context.newPage()
page.setDefaultTimeout(180_000)
page.on('pageerror', error => errors.push(error.message))
page.on('console', message => { if (/GL_INVALID|shader error/i.test(message.text())) errors.push(message.text().slice(0, 300)) })
const pass = text => { report.checks.push(text); console.info('PASS ' + text) }

async function open(params) {
  const url = new URL(base)
  for (const [key, value] of Object.entries({ debug: '1', auto: '1', ...params })) url.searchParams.set(key, value)
  await page.goto(url.href, { waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => window.RAFFI_WORLD?.ready && window.RAFFI_WORLD.stats().drawCalls > 0)
  await page.evaluate(async () => {
    const three = await import('three')
    const { state, bus, query, data, gradeForHour, currentHour } = await import('/world/engine/state.js')
    const { gfx } = await import('/world/engine/render.js')
    const { teleportPlayer } = await import('/world/game/player.js')
    window.__BEDFORD__ = { three, state, query, data, gfx, teleportPlayer, hums: 0, settled: () => state.grade.target === gradeForHour(currentHour()) && state.grade.blend >= 1 }
    bus.on('street-sfx', ({ id }) => { if (id === 'hum') window.__BEDFORD__.hums++ })
    window.RAFFI_WORLD.dismissDialogue()
  })
}
/** The light follows the clock and takes a few seconds to change. Wait until it has. */
async function daylight() {
  await wait(1)
  await page.waitForFunction(() => window.__BEDFORD__.settled())
}
/** Wait in the World's own time: on a CPU renderer it runs slower than the clock on the wall. */
async function wait(seconds) {
  const until = await page.evaluate(seconds => window.__BEDFORD__.state.time + seconds, seconds)
  await page.waitForFunction(until => window.__BEDFORD__.state.time >= until, until)
}
const stand = (x, z, yaw = Math.PI) => page.evaluate(([x, z, yaw]) => window.__BEDFORD__.teleportPlayer(x, z, yaw), [x, z, yaw])
const block = () => page.evaluate(() => window.RAFFI_WORLD.odettesSnapshot())
const regular = id => page.evaluate(id => window.RAFFI_WORLD.regulars().find(person => person.id === id), id)

async function shoot(name, view = VIEWS[name.split('-')[0]], budget = true) {
  const shot = await page.evaluate(({ eye, look, fov }) => {
    const { three, gfx } = window.__BEDFORD__, canvas = gfx.renderer.domElement
    const camera = new three.PerspectiveCamera(fov, canvas.width / canvas.height, 0.1, 500)
    camera.position.set(...eye)
    camera.lookAt(...look)
    camera.updateMatrixWorld(true)
    const { visibleDrawCalls: calls, visibleTriangles: triangles } = window.RAFFI_WORLD.renderAuditView(camera)
    return { image: canvas.toDataURL('image/png').split(',')[1], calls, triangles, tier: window.RAFFI_WORLD.getQuality().tier, size: [canvas.width, canvas.height] }
  }, view)
  const { image, ...numbers } = shot
  await fs.writeFile(`${out}/${name}.png`, Buffer.from(image, 'base64'))
  report.pictures[name] = numbers
  console.info(name, JSON.stringify(numbers))
  if (budget) assert.ok(numbers.calls < BUDGET.calls && numbers.triangles < BUDGET.triangles, `${name} is over budget: ${JSON.stringify(numbers)}`)
}

/** Press E, read what she says, and let her finish. */
async function talk() {
  await page.keyboard.down('e')
  await page.waitForTimeout(150)
  await page.keyboard.up('e')
  await page.locator('#subtitle.show #subtitle-text').waitFor()
  assert.equal(await page.locator('#subtitle-speaker').textContent(), 'ODETTE')
  const { heard } = await regular('odette')
  await page.evaluate(() => window.RAFFI_WORLD.dismissDialogue())
  return heard
}

try {
  await open({ tier: 'low', hour: '12' })
  await stand(-450, -151, 0)
  await daylight()
  for (const name of ['willow', 'stoops', 'raf', 'coupe']) await shoot(name + '-noon')
  pass('Willow Place, the apartment steps, Raf and the parked coupe fit the street budget')
  await stand(-57.0, 92.2)
  await wait(4)
  assert.deepEqual(await block(), { when: 'day', repainted: false, truck: true, meshes: ['bedford-paint', 'bedford-day'] })
  for (const id of ['odette', 'pearl', 'dez']) assert.ok((await regular(id)).shown, id + ' is out')
  report.heard.before = await talk()
  assert.ok(report.heard.before.includes('hello') && !report.heard.before.includes('after-dig'))
  await stand(-62, 100)
  await daylight()
  for (const name of ['across', 'high', 'yard', 'works', 'shops', 'window', 'counter', 'crossword', 'hardware', 'records']) await shoot(`${name}-noon`)
  pass('noon: open for the day, inside the Performance budget from ten places')

  await stand(-49, 95.4)
  await page.waitForFunction(() => {
    const { gfx, state } = window.__BEDFORD__
    const dusty = gfx.scene.children.find(({ userData }) => userData.activityId === 'yard-shift')
    return dusty?.visible && dusty.userData.carriedItem === 'crate' && dusty.position.x < -39 && dusty.position.x > -50 && !state.paused
  })
  const dusty = await page.evaluate(() => { const { position: p, rotation: r } = window.__BEDFORD__.gfx.scene.children.find(({ userData }) => userData.activityId === 'yard-shift'); return { x: p.x, z: p.z, yaw: r.y } })
  const side = dusty.yaw + 0.9
  await shoot('crate-noon', { eye: [dusty.x + Math.sin(side) * 3.4, 1.8, dusty.z + Math.cos(side) * 3.4], look: [dusty.x, 1.05, dusty.z], fov: 48 })
  pass('Dusty carries a crate across the yard')

  // The save decides, not this visit: finish Crate Dig in a slot and load it.
  const loaded = await page.evaluate(() => {
    window.RAFFI_WORLD.saveGame('slot-3')
    const key = 'raffi-world:save:v1:slot-3', save = JSON.parse(localStorage.getItem(key))
    save.completed = ['deal-clock', 'crate-dig']
    localStorage.setItem(key, JSON.stringify(save))
    return window.RAFFI_WORLD.loadGame('slot-3')
  })
  assert.ok(loaded.ok, JSON.stringify(loaded))
  await stand(-57.0, 92.2)
  await page.waitForFunction(() => window.RAFFI_WORLD.odettesSnapshot().repainted)
  await wait(3)
  await page.evaluate(() => { window.RAFFI_WORLD.dismissDialogue(); window.__BEDFORD__.hums = 0 })
  report.heard.after = await talk()
  assert.ok(report.heard.after.includes('after-dig'))
  await page.waitForFunction(() => window.__BEDFORD__.hums >= 8)
  await stand(-62, 100)
  await wait(1)
  for (const name of ['yard', 'window', 'high']) await shoot(`${name}-repainted`)
  pass('after Crate Dig the wall is repainted, she says so, and she hums all eight notes')

  await page.evaluate(() => { window.__BEDFORD__.query.hour = 22 })
  await wait(3)
  assert.equal((await block()).when, 'day', 'the block changed in front of somebody')
  await stand(60, 96.3)
  await page.waitForFunction(() => window.RAFFI_WORLD.odettesSnapshot().when === 'night')
  await stand(-62, 100)
  await daylight()
  await wait(1)
  assert.deepEqual(await block(), { when: 'night', repainted: true, truck: false, meshes: ['bedford-paint', 'bedford-night'] })
  assert.ok((await regular('odette')).shown && !(await regular('pearl')).shown && !(await regular('dez')).shown)
  for (const name of ['across', 'high', 'yard', 'works', 'shops', 'window', 'counter', 'hardware', 'records']) await shoot(`${name}-night`)
  pass('night: gates down while nobody was looking, her window lit, same budget')

  // A new visit, one quality step up, from the autosave alone.
  await page.evaluate(() => window.RAFFI_WORLD.saveGame('auto'))
  await open({ tier: 'medium', hour: '12' })
  const again = await page.evaluate(() => window.RAFFI_WORLD.loadGame('auto'))
  assert.ok(again.ok, JSON.stringify(again))
  await stand(-62, 100)
  await daylight()
  assert.deepEqual(await block(), { when: 'day', repainted: true, truck: true, meshes: ['bedford-paint', 'bedford-day'] })
  for (const name of ['across', 'yard', 'window']) await shoot(`${name}-balanced`, undefined, false)
  pass('a reload keeps the paint fresh')
  assert.deepEqual(errors, [], 'page errors')
  report.ok = true
} catch (error) {
  report.failure = error.stack
  await page.screenshot({ path: `${out}/failure.png`, timeout: 60_000 }).catch(() => {})
  throw error
} finally {
  await fs.writeFile(`${out}/report.json`, JSON.stringify({ ...report, errors }, null, 2))
  await browser.close()
}
