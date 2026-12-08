#!/usr/bin/env node
/** Live keyboard contact against an actual ambient car and a production pedestrian fixture. */
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import { chromium } from 'playwright'
const url = new URL(process.env.RAFFI_WORLD_URL || 'http://127.0.0.1:3000/world/index.html')
url.searchParams.set('debug', '1'); url.searchParams.set('tier', 'low'); url.searchParams.set('seed', 'FIXED'); url.searchParams.delete('auto')
const OUT = process.env.RAFFI_SMOKE_OUT || '/tmp/raffi-driving-contact'; await fs.mkdir(OUT, { recursive: true })
const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const report = { checks: [], errors: [], fixturePositions: true, realKeyboardDriving: true }; let page
/** Holds a key for game seconds; `sample` is read in the page while the key is still down. */
async function hold(key, seconds, sample) {
  const target = await page.evaluate((seconds) => window.__CONTACT__.state.time + seconds, seconds)
  await page.keyboard.down(key)
  try {
    await page.waitForFunction((time) => window.__CONTACT__.state.time >= time, target, { timeout: 25000 })
    return sample ? await page.evaluate(sample) : undefined
  } finally { await page.keyboard.up(key) }
}
async function frame() { const n = await page.evaluate(() => window.__CONTACT__.state.frame + 3); await page.waitForFunction((n) => window.__CONTACT__.state.frame >= n, n) }
try {
  page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage()
  page.on('pageerror', (e) => report.errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') report.errors.push(m.text()) })
  await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 120000 }); await page.locator('#boot-start').waitFor({ state: 'visible', timeout: 120000 }); await page.locator('#boot-start').click()
  // A moving ambient car is not a wall: driven into from a run-up, a traffic
  // car is shunted (traffic.js shuntFromImpact, any impact over 1.2 m/s), and
  // one still driving simply pulls away. So the car is held the way traffic
  // holds itself: a production pedestrian stands in its lane, and the sim's
  // own driver stops for them (it never passes a person). The probe then sits
  // 3 cm off its tail, so sustained W presses on the car instead of ramming it.
  const setup = await page.evaluate(async () => {
    const { state, data } = await import('/world/engine/state.js'); const { gfx } = await import('/world/engine/render.js'); const playerModule = await import('/world/game/player.js'); const traffic = await import('/world/game/traffic.js')
    window.RAFFI_WORLD.dismissDialogue()
    const atlas = await import('/world/gen/atlas.js'); const { makePed } = await import('/world/gen/peds.js')
    const fleet = traffic.trafficSnapshot().cars
    const along = (car, d) => ({ x: car.x + Math.sin(car.yaw) * d, z: car.z + Math.cos(car.yaw) * d })
    const clear = (car, point, radius) => fleet.every((other) => other.id === car.id || Math.hypot(other.x - point.x, other.z - point.z) > radius)
    // Flowing on a long straight, not shunted or waiting, with no other car near where it will stop or behind it.
    const target = fleet.find((car) => car.active && !car.claimed && !car.local && !car.shunted && !car.abandoned && car.speed > 0.5 && car.junctionEntry - car.progress > 45 && clear(car, along(car, 18), 12) && clear(car, along(car, -6), 10))
    if (!target) throw new Error('No flowing straight ambient-car fixture')
    const spot = along(target, 18)
    const holder = makePed(data.npcs, 'commuter', 'contact-holder', gfx.materials.actor, atlas, data.blocks.vertexLighting)
    holder.name = 'ped:contact-holder'; holder.position.set(spot.x, 0, spot.z); holder.rotation.y = target.yaw + Math.PI / 2; gfx.scene.add(holder)
    window.__CONTACT__ = { state, data, gfx, atlas, playerModule, traffic, target, holder }
    return { target, holder: spot }
  })
  report.setup = setup
  await page.waitForFunction(() => {
    const { traffic, target } = window.__CONTACT__, car = traffic.trafficSnapshot().cars.find((item) => item.id === target.id)
    return car && car.active && !car.shunted && car.speed === 0 && car.reason === 'pedestrian' && car.waiting > 0.5
  }, null, { timeout: 30000 })
  const held = await page.evaluate(() => {
    const C = window.__CONTACT__, lead = C.traffic.trafficSnapshot().cars.find((car) => car.id === C.target.id)
    const fx = Math.sin(lead.yaw), fz = Math.cos(lead.yaw)
    window.RAFFI_WORLD.teleport(lead.x - fx * 8, lead.z - fz * 8)
    const probe = C.playerModule.spawnVehicle(C.gfx.scene, C.gfx.materials, C.atlas, 'grand-tourer', lead.x - fx * 8, lead.z - fz * 8, lead.yaw, 'contact-regression')
    const back = lead.length / 2 + probe.mesh.userData.length / 2 + 0.03
    const x = lead.x - fx * back, z = lead.z - fz * back
    Object.assign(probe, { x, z }); probe.mesh.position.set(x, probe.mesh.position.y, z)
    const crowded = C.traffic.trafficSnapshot().cars.find((car) => car.id !== lead.id && Math.hypot(car.x - x, car.z - z) < 6)
    if (crowded) throw new Error('Another car is at the probe spot: ' + crowded.id)
    C.playerModule.enterVehicle(probe)
    Object.assign(C, { probe, lead })
    return { lead, probe: { x, z, yaw: lead.yaw } }
  })
  report.held = held
  // Read while W is still down, so the last physics step was a push.
  const carContact = await hold('w', 3, () => {
    const { probe, traffic, target, lead: before } = window.__CONTACT__, lead = traffic.trafficSnapshot().cars.find((car) => car.id === target.id)
    const ahead = (lead.x - probe.x) * Math.sin(probe.yaw) + (lead.z - probe.z) * Math.cos(probe.yaw)
    return { gap: ahead - lead.length / 2 - probe.mesh.userData.length / 2, impact: probe.lastImpact, speed: probe.speed, x: probe.x, z: probe.z, moved: Math.hypot(lead.x - before.x, lead.z - before.z), lead }
  })
  report.carContact = carContact
  // The visible nose meets the visible body: not sunk into it, and not held off it by an oversized collider.
  assert.ok(carContact.gap >= -0.12 && carContact.gap < 0.25, JSON.stringify(carContact))
  // Pinned against the body and pushing into it, never a ram: the car is neither shunted nor moved.
  assert.ok(carContact.impact > 0 && carContact.impact <= 1.2 && Math.abs(carContact.speed) < 0.5, 'Probe is not pressing on the car: ' + JSON.stringify(carContact))
  assert.ok(carContact.lead.active && !carContact.lead.shunted && carContact.moved < 0.01, 'Sustained W moved the ambient car: ' + JSON.stringify(carContact))
  await page.screenshot({ path: OUT + '/01-ambient-car-contact.png' })
  await hold('s', 1)
  const backed = await page.evaluate(() => ({ x: window.__CONTACT__.probe.x, z: window.__CONTACT__.probe.z }))
  const retreat = (backed.x - carContact.x) * Math.sin(held.probe.yaw) + (backed.z - carContact.z) * Math.cos(held.probe.yaw)
  report.carRetreat = retreat
  assert.ok(retreat < -0.3, 'Reverse did not free the car after contact: ' + retreat)
  await page.evaluate(() => window.__CONTACT__.holder.removeFromParent())
  report.checks.push('Actual ambient car blocks player-car nose under sustained W; S backs out safely')
  await page.evaluate(async () => {
    const { state, data, gfx, atlas, playerModule, probe } = window.__CONTACT__
    window.RAFFI_WORLD.teleport(0, -377.2)
    Object.assign(probe, { x: 0, z: -377.2, y: 0, yaw: Math.PI / 2, speed: 0, lateral: 0, angularVel: 0 }); probe.mesh.position.set(probe.x, 0, probe.z); probe.mesh.rotation.y = probe.yaw
    const { makePed } = await import('/world/gen/peds.js')
    const pedestrian = makePed(data.npcs, 'commuter', 'contact-pedestrian', gfx.materials.actor, atlas, data.blocks.vertexLighting)
    pedestrian.name = 'ped:contact-fixture'; pedestrian.position.set(14, 0, -377.2); gfx.scene.add(pedestrian)
    window.__CONTACT__.pedestrian = pedestrian
    playerModule.enterVehicle(probe)
    state.player.yaw = probe.yaw
  })
  await frame(); await hold('w', 3)
  const pedestrianContact = await page.evaluate(() => { const { probe, pedestrian } = window.__CONTACT__; return { gap: pedestrian.position.x - (probe.x + probe.mesh.userData.length / 2), x: probe.x, speed: probe.speed } })
  report.pedestrianContact = pedestrianContact
  assert.ok(pedestrianContact.gap >= 0.38 && pedestrianContact.gap < 1, JSON.stringify(pedestrianContact)); assert.ok(pedestrianContact.speed < 0.1)
  await page.screenshot({ path: OUT + '/02-pedestrian-contact.png' })
  await hold('s', 0.8); assert.ok(await page.evaluate((x) => window.__CONTACT__.probe.x < x - 0.7, pedestrianContact.x))
  report.checks.push('Production pedestrian body stops the visible car nose, and reverse remains controllable')
  assert.deepEqual(report.errors, []); console.log('Driving contact browser passed: ' + report.checks.length + ' checks')
} catch (error) { report.failure = error.stack || String(error); try { await page.screenshot({ path: OUT + '/failure.png' }) } catch {}; console.error(report.failure); process.exitCode = 1 }
finally { await fs.writeFile(OUT + '/report.json', JSON.stringify(report, null, 2)); await browser.close() }
