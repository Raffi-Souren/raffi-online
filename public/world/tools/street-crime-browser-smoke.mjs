#!/usr/bin/env node
/**
 * Live: a car through a street pedestrian (they go down, the car keeps going,
 * Heat), the police coming for it (a white patrol car with a red-and-blue bar),
 * an arrest once you stop (a fine, out of the car, the job called off), and a
 * car beaten to a wreck (smoke, the bar under the speed, the engine quits).
 */
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import { chromium } from 'playwright'

const url = new URL(process.env.RAFFI_WORLD_URL || 'http://127.0.0.1:3000/world/index.html')
url.searchParams.set('debug', '1'); url.searchParams.set('tier', 'low'); url.searchParams.set('seed', 'FIXED'); url.searchParams.delete('auto')
const OUT = process.env.RAFFI_SMOKE_OUT || '/tmp/raffi-street-crime'
await fs.mkdir(OUT, { recursive: true })
const executablePath = process.env.RAFFI_AUDIT_CHROME || undefined
const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const report = { checks: [], errors: [] }
let page

async function hold(key, seconds) {
  const target = await page.evaluate((s) => window.__CRIME__.state.time + s, seconds)
  await page.keyboard.down(key)
  try { await page.waitForFunction((time) => window.__CRIME__.state.time >= time, target, { timeout: 30000 }) } finally { await page.keyboard.up(key) }
}
async function wait(seconds) {
  const target = await page.evaluate((s) => window.__CRIME__.state.time + s, seconds)
  await page.waitForFunction((time) => window.__CRIME__.state.time >= time, target, { timeout: 30000 })
}

/** A fresh car on the long straight at z = -377, facing +x, with the player in it. */
async function freshCar(label) {
  await page.evaluate((label) => {
    const { gfx, atlas, playerModule, state } = window.__CRIME__
    if (playerModule.player.vehicle) playerModule.exitVehicle()
    window.RAFFI_WORLD.teleport(0, -377.2)
    const car = playerModule.spawnVehicle(gfx.scene, gfx.materials, atlas, 'grand-tourer', 0, -377.2, Math.PI / 2, label)
    playerModule.enterVehicle(car)
    state.player.yaw = car.yaw
    window.__CRIME__.car = car
  }, label)
  await wait(0.1)
}

try {
  page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage()
  page.on('pageerror', (e) => report.errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') report.errors.push(m.text()) })
  await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 120000 })
  await page.locator('#boot-start').waitFor({ state: 'visible', timeout: 120000 })
  await page.locator('#boot-start').click()
  await page.evaluate(async () => {
    const { state, data } = await import('/world/engine/state.js')
    const { gfx } = await import('/world/engine/render.js')
    const playerModule = await import('/world/game/player.js')
    const atlas = await import('/world/gen/atlas.js')
    window.RAFFI_WORLD.dismissDialogue()
    window.__CRIME__ = { state, data, gfx, atlas, playerModule }
  })

  // 1. A car through someone on the street: they go down and get thrown, the car keeps going, Heat.
  await freshCar('crime-run-over')
  await page.evaluate(async () => {
    const { data, gfx, atlas, state } = window.__CRIME__
    const { makePed } = await import('/world/gen/peds.js')
    const ped = makePed(data.npcs, 'commuter', 'crime-pedestrian', gfx.materials.actor, atlas, data.blocks.vertexLighting)
    ped.name = 'ped:crime-fixture'
    ped.userData.npcId = 'npc-crime-fixture'
    ped.position.set(16, 0, -377.2)
    gfx.scene.add(ped)
    window.__CRIME__.ped = ped
    state.compliance.tier = 0
    state.compliance.heat = 0
  })
  await hold('w', 3.2)
  const hit = await page.evaluate(() => {
    const { ped, car, state } = window.__CRIME__
    return { knockdown: !!ped.userData.knockdown, thrown: ped.userData.bump?.name || null, carX: car.x, speed: car.speed, hits: window.RAFFI_WORLD.carHits(), tier: state.compliance.tier, heat: state.compliance.heat }
  })
  report.runOver = hit
  assert.equal(hit.knockdown, true, 'the pedestrian did not go down: ' + JSON.stringify(hit))
  assert.equal(hit.thrown, 'car')
  assert.ok(hit.carX > 18, 'the car stopped dead on them: ' + JSON.stringify(hit))
  assert.ok(hit.hits >= 1)
  assert.ok(hit.tier >= 1 && hit.heat > 0, 'no Heat for running someone over')
  await page.screenshot({ path: OUT + '/01-run-over.png' })
  report.checks.push('A car at speed goes through a street pedestrian: they are thrown and fall, and it costs Heat')

  // 2. The police: a patrol car comes, lights going; stopping beside it is an arrest.
  await page.keyboard.down('s'); await wait(1.5); await page.keyboard.up('s')
  await page.evaluate(() => {
    window.RAFFI_WORLD.startMissionById('crate-dig')
    window.RAFFI_WORLD.confirmMissionBriefing()
    window.RAFFI_WORLD.dismissDialogue()
    window.RAFFI_WORLD.setComplianceTier(3, 30)
  })
  await page.waitForFunction(() => window.RAFFI_WORLD.pursuitSnapshot().active.some((actor) => actor.kind === 'vehicle'), null, { timeout: 15000 })
  const cash = await page.evaluate(() => window.RAFFI_WORLD.life().cash)
  const patrol = await page.evaluate(() => {
    const { gfx } = window.__CRIME__
    const mesh = gfx.scene.children.find((child) => child.name === 'vehicle:compliance-sedan' && child.visible)
    return { label: window.__CRIME__.data.vehicles.archetypes['compliance-sedan'].label, paint: mesh?.userData.paint, bar: mesh?.userData.strobeColors }
  })
  report.patrol = patrol
  assert.equal(patrol.label, 'Patrol car')
  assert.deepEqual(patrol.bar, ['#FF2B3A', '#2E6BFF'], 'a red-and-blue light bar')
  await page.evaluate(() => {
    const { car } = window.__CRIME__
    car.speed = 0
    window.RAFFI_WORLD.debugPullPursuersToPlayer()
  })
  await wait(0.4)
  await page.screenshot({ path: OUT + '/02-patrol.png' })
  // Hold still while they close in: the cuffs go on and the screen says so.
  const arrestedLabel = await page.waitForFunction(() => {
    window.RAFFI_WORLD.debugPullPursuersToPlayer()
    const el = document.getElementById('catch-label')
    return el && !document.getElementById('catch-fade').classList.contains('hidden') ? el.textContent : null
  }, null, { timeout: 15000, polling: 100 })
  assert.equal(await arrestedLabel.jsonValue(), 'ARRESTED')
  await page.waitForFunction(() => window.RAFFI_WORLD.pursuitSnapshot().phase === 'idle', null, { timeout: 15000 })
  const after = await page.evaluate(() => ({
    mode: window.__CRIME__.state.mode,
    tier: window.__CRIME__.state.compliance.tier,
    heat: window.__CRIME__.state.compliance.heat,
    mission: window.RAFFI_WORLD.missionSnapshot().active,
    cash: window.RAFFI_WORLD.life().cash,
    toast: document.getElementById('toast')?.textContent || '',
  }))
  report.arrest = { ...after, cashBefore: cash }
  assert.equal(after.mode, 'foot', 'still in the car after an arrest')
  assert.equal(after.tier, 0)
  assert.equal(after.heat, 0)
  assert.equal(after.mission, null, 'the job was not called off')
  assert.ok(after.cash <= cash)
  assert.match(after.toast, /RELEASED/)
  report.checks.push('Stopped beside a patrol: arrested, out of the car, the job is off, Heat gone, a fine if you had cash')

  // The failed job leaves Nico's call on screen. World time continues
  // during a blocking call, but the player cannot move or press the gas.
  const next = page.locator('#subtitle-next.ready:not([hidden])')
  await next.click({ timeout: 15000 })
  await page.waitForFunction(async () => {
    const { isDialogueBlocking } = await import('/world/game/dialogue.js')
    return !isDialogueBlocking()
  }, null, { timeout: 15000 })

  // 3. A car beaten to a wreck: smoke, the bar under the speed, then the engine quits.
  await freshCar('crime-damage')
  const stages = await page.evaluate(() => [1, 2, 3, 4, 5].map(() => window.RAFFI_WORLD.crashCar(16).stage))
  report.damageStages = stages
  assert.equal(stages.at(-1), 'wrecked', JSON.stringify(stages))
  await wait(1)
  const smoke = await page.evaluate(() => ({ ...window.RAFFI_WORLD.carDamage(), bar: !document.getElementById('car-health').hidden, stage: document.getElementById('car-health').dataset.stage }))
  report.smoke = smoke
  assert.ok(smoke.smoking > 0, 'no smoke from a wreck')
  assert.equal(smoke.bar, true)
  assert.equal(smoke.stage, 'wrecked')
  await page.screenshot({ path: OUT + '/03-wrecked.png' })
  const startX = await page.evaluate(() => window.__CRIME__.car.x)
  await page.keyboard.down('w')
  try {
    await wait(1.5)
    report.wreckPedal = await page.evaluate(() => window.__CRIME__.car.pedal)
    assert.ok(report.wreckPedal > .9, 'the gas pedal never reached the wreck')
  } finally {
    await page.keyboard.up('w')
  }
  const moved = await page.evaluate((x) => Math.abs(window.__CRIME__.car.x - x), startX)
  assert.ok(moved < 1.2, `a wrecked car drove ${moved} m`)
  report.checks.push('Four big crashes wreck a car: it smokes, shows the damage, and goes nowhere')

  // 4. The real pursuit pool has its own movement controller. Intercept a
  // foot unit on the straight, then let that same officer get up and catch up.
  await page.evaluate(async () => {
    const { gfx, atlas, playerModule, state } = window.__CRIME__
    playerModule.exitVehicle()
    playerModule.teleportPlayer(46, -377.2, 0)
    window.RAFFI_WORLD.setComplianceTier(2, 0)
    await window.RAFFI_WORLD.debugPullPursuersToPlayer()
    const officer = gfx.scene.children.find((child) => child.visible && child.userData.patrolOfficer)
    if (!officer?.isSkinnedMesh) throw new Error('missing articulated patrol')
    const { x, z } = officer.position
    const car = playerModule.spawnVehicle(gfx.scene, gfx.materials, atlas, 'grand-tourer', x - 3.6, z, Math.PI / 2, 'patrol-pass')
    playerModule.enterVehicle(car)
    car.speed = 11
    state.player.yaw = car.yaw
    Object.assign(window.__CRIME__, { officer, car, x, z, before: window.RAFFI_WORLD.carHits() })
  })
  await hold('w', .85)
  report.officer = await page.evaluate(() => {
    const { officer, car, x, z, before, state } = window.__CRIME__
    const hit = officer.userData.knockdown
    return {
      hits: window.RAFFI_WORLD.carHits() - before, heat: state.compliance.heat,
      passed: car.x > x + 2, down: !!hit, contact: window.RAFFI_WORLD.pursuitSnapshot().contact.inContact,
      thrown: Math.hypot(officer.position.x - x, officer.position.z - z),
      triangles: officer.geometry.index.count / 3,
    }
  })
  assert.equal(report.officer.hits, 1, JSON.stringify(report.officer))
  assert.ok(report.officer.passed && report.officer.down && report.officer.thrown > 1)
  assert.ok(!report.officer.contact && report.officer.heat > 0)
  await page.waitForFunction(() => !window.__CRIME__.officer.userData.knockdown, null, { timeout: 30000 })
  await page.evaluate(async () => {
    const { playerModule } = window.__CRIME__
    playerModule.exitVehicle()
    playerModule.teleportPlayer(46, -377.2, 0)
    await window.RAFFI_WORLD.debugPullPursuersToPlayer()
  })
  await page.waitForFunction(() => window.RAFFI_WORLD.pursuitSnapshot().phase === 'catching', null, { timeout: 30000 })
  // Pause the scene on the arrest so both aspect ratios see the same pose.
  await page.evaluate(() => {
    window.dispatchEvent(new MessageEvent('message', {
      source: window.parent, origin: location.origin, data: { type: 'raffi-world:activity', active: false },
    }))
  })
  assert.equal(await page.evaluate(() => window.__CRIME__.officer.visible), true)
  await page.screenshot({ path: OUT + '/04-arrest.png' })
  for (const [width, height] of [[1280, 800], [390, 844]]) {
    await page.setViewportSize({ width, height })
    const { png, ...view } = await page.evaluate(async () => {
      const { officer, state, gfx } = window.__CRIME__
      const { cam } = await import('/world/engine/camera.js')
      const { resize } = await import('/world/engine/render.js')
      // The paused scene has no next frame to repaint it after a resize.
      // Size the backing buffer now and read it within the same browser task.
      resize()
      const camera = cam.persp.clone()
      const x = (officer.position.x + state.player.x) / 2, z = (officer.position.z + state.player.z) / 2
      const yaw = officer.rotation.y + 1.13
      camera.aspect = innerWidth / innerHeight
      camera.fov = 45
      const d = Math.max(3.2, 2.6 / camera.aspect)
      camera.position.set(x + Math.sin(yaw) * d, 1.42, z + Math.cos(yaw) * d)
      camera.lookAt(x, 1, z)
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld(true)
      const stats = window.RAFFI_WORLD.renderAuditView(camera)
      const image = document.createElement('canvas')
      image.width = innerWidth
      image.height = innerHeight
      const context = image.getContext('2d')
      context.drawImage(gfx.canvas, 0, 0, image.width, image.height)
      const pixels = context.getImageData(0, 0, image.width, image.height).data
      const colors = new Set()
      for (let i = 0; i < pixels.length; i += 4 * 97) colors.add((pixels[i] << 16) | (pixels[i + 1] << 8) | pixels[i + 2])
      return {
        calls: stats.visibleDrawCalls, triangles: stats.visibleTriangles, quality: stats.quality,
        width: image.width, height: image.height, colors: colors.size, png: image.toDataURL().split(',')[1],
      }
    })
    report['view' + width] = view
    assert.deepEqual([view.width, view.height], [width, height])
    assert.ok(view.colors > 32, 'empty arrest capture at ' + width + 'px')
    await fs.writeFile(OUT + '/05-officer-' + width + '.png', Buffer.from(png, 'base64'))
  }
  report.checks.push('One hit clears a foot officer, who falls, recovers and can make an arrest again')

  assert.deepEqual(report.errors, [])
  console.log('Street crime browser passed: ' + report.checks.length + ' checks')
} catch (error) {
  report.failure = error.stack || String(error)
  try { await page.screenshot({ path: OUT + '/failure.png' }) } catch {}
  console.error(report.failure)
  process.exitCode = 1
} finally {
  await fs.writeFile(OUT + '/report.json', JSON.stringify(report, null, 2))
  await browser.close()
}
