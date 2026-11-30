#!/usr/bin/env node

/** Generated actors + live keyboard collisions, in a temporary testing browser only. */
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import { chromium } from 'playwright'

const base = process.env.RAFFI_WORLD_URL || 'http://127.0.0.1:3000/world/index.html'
const out = process.env.RAFFI_SMOKE_OUT || '/tmp'
const world = JSON.parse(await fs.readFile(new URL('../data/world.json', import.meta.url), 'utf8'))
const url = new URL(base)
url.searchParams.set('debug', '1')
url.searchParams.set('auto', '1')
url.searchParams.set('seed', 'FIXED')
if (process.env.RAFFI_FUNCTIONAL_TIER) url.searchParams.set('tier', process.env.RAFFI_FUNCTIONAL_TIER)

// No system-browser fallback and no persistent profile: this is the bundled
// Playwright binary with a fresh context, unrelated to anyone's open tabs.
const browser = await chromium.launch({
  executablePath: chromium.executablePath(),
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
})
const errors = []
const report = {}

async function holdForward(page, milliseconds = 1600, inspect = null) {
  // Hold for game time, not wall time: on a slow runner the World draws a
  // couple of frames a second, so 1.6 s of wall clock could be well under
  // half a second of walking and leave the player short of what it tests.
  const until = await page.evaluate(async (seconds) => {
    const { state } = await import('/world/engine/state.js')
    window.__COLLISION_SIM__ = state
    return state.time + seconds
  }, milliseconds / 1000)
  await page.keyboard.down('Shift')
  await page.keyboard.down('w')
  try {
    // An inspection waits on what it is looking for while the keys stay down.
    if (inspect) return await inspect()
    await page.waitForFunction((until) => window.__COLLISION_SIM__.time >= until, until, { timeout: 180_000, polling: 50 })
  } finally {
    await page.keyboard.up('w')
    await page.keyboard.up('Shift')
  }
}

async function positionPlayer(page, pose) {
  await page.evaluate(async ({ x, z, yaw }) => {
    const { teleportPlayer } = await import('/world/game/player.js')
    const { updateCamera, cam, movementBasis } = await import('/world/engine/camera.js')
    window.__COLLISION_CAMERA__ = { cam, movementBasis }
    window.RAFFI_WORLD.dismissDialogue()
    teleportPlayer(x, z, yaw)
    window.RAFFI_WORLD.setCameraMode('chase')
    // Foot controls follow the screen axes; align the test camera with the
    // approach pose before sending real held-key input.
    updateCamera(0, { x, y: 0, z }, { x: 0, z: 0 }, innerWidth / innerHeight)
  }, pose)
  // A checkpoint can be hundreds of meters from the prior camera target. Let
  // the real follow rig settle before applying screen-relative forward input;
  // otherwise the first movement veers off the intended contact trajectory.
  await page.waitForFunction(({ x, z, yaw }) => {
    const { cam, movementBasis } = window.__COLLISION_CAMERA__
    const basis = movementBasis()
    return Math.hypot(cam.target.x - x, cam.target.z - z) < 0.05 &&
      basis.fx * Math.sin(yaw) + basis.fz * Math.cos(yaw) > 0.9995
  }, pose, { timeout: 30_000 })
}

try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const page = await context.newPage()
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 120_000 })
  await page.waitForFunction(
    () => window.RAFFI_WORLD?.ready && window.RAFFI_WORLD.stats().drawCalls > 0,
    null,
    { timeout: 120_000 },
  )
  await page.evaluate(() => window.RAFFI_WORLD.dismissDialogue())

  // Use a naturally moving, generated pedestrian. Sample every rendered frame
  // while both the player and NPC simulation are running normally.
  const pedestrianStart = await page.evaluate(async () => {
    const { gfx } = await import('/world/engine/render.js')
    const { state } = await import('/world/engine/state.js')
    window.__COLLISION_STATE__ = state
    const peds = gfx.scene.children.filter((object) => object.visible && object.userData?.rig === 'biped')
    return { time: state.time, poses: peds.map((ped) => ({ uuid: ped.uuid, x: ped.position.x, z: ped.position.z })) }
  })
  // First-use shader/skin uploads can occupy more than 700ms wall time. Observe
  // real simulation progress before selecting a moving person; do not tick it.
  await page.waitForFunction((target) => window.__COLLISION_STATE__.time >= target,
    pedestrianStart.time + 0.7, { timeout: 60_000 })
  const pedestrian = await page.evaluate(async (poses) => {
    const { gfx } = await import('/world/engine/render.js')
    const before = new Map(poses.map((pose) => [pose.uuid, pose]))
    const peds = gfx.scene.children.filter((object) => object.visible && before.has(object.uuid))
    const candidates = peds
      .map((ped) => {
        const old = before.get(ped.uuid)
        const dx = ped.position.x - old.x,
          dz = ped.position.z - old.z
        return { ped, dx, dz, movement: Math.hypot(dx, dz) }
      })
      .filter(
        ({ ped, movement }) =>
          movement > 0.05 &&
          peds.every((other) => other === ped || other.position.distanceTo(ped.position) > 2.5),
      )
    candidates.sort((a, b) => b.movement - a.movement)
    const chosen = candidates[0]
    if (!chosen) throw new Error('No moving pedestrian found for collision smoke')
    const { ped, dx, dz, movement } = chosen
    return {
      uuid: ped.uuid,
      x: ped.position.x + dx / movement,
      z: ped.position.z + dz / movement,
      yaw: Math.atan2(-dx, -dz),
      movement,
    }
  }, pedestrianStart.poses)
  await positionPlayer(page, pedestrian)
  await page.keyboard.down('Shift')
  await page.keyboard.down('w')
  try {
    report.pedestrian = await page.evaluate(async (uuid) => {
      const { gfx } = await import('/world/engine/render.js')
      const { state } = await import('/world/engine/state.js')
      const ped = gfx.scene.children.find((object) => object.uuid === uuid)
      let minimum = Infinity
      const start = ped.position.clone()
      for (let frame = 0; frame < 70; frame++) {
        await new Promise(requestAnimationFrame)
        minimum = Math.min(
          minimum,
          Math.hypot(state.player.x - ped.position.x, state.player.z - ped.position.z),
        )
      }
      return { minimum, npcMovement: ped.position.distanceTo(start), frames: 70 }
    }, pedestrian.uuid)
  } finally {
    await page.keyboard.up('w')
    await page.keyboard.up('Shift')
  }
  assert.ok(
    report.pedestrian.minimum >= 0.84,
    'moving pedestrian overlap: ' + JSON.stringify(report.pedestrian),
  )
  assert.ok(report.pedestrian.minimum < 1, 'the player never reached pedestrian contact')
  // A moving NPC may correctly come to rest against the player's solid body.
  // Its measured movement before contact establishes the live simulation case.
  report.pedestrian.movementBeforeContact = pedestrian.movement
  await page.screenshot({ path: out + '/raffi-world-pedestrian-collision.png' })

  const car = await page.evaluate(async () => {
    const { gfx } = await import('/world/engine/render.js')
    const actors = gfx.scene.children.filter((object) => object.visible && object.userData?.rig)
    const mesh = gfx.scene.children.find(
      (object) =>
        object.visible &&
        object.userData?.width > 1.2 &&
        object.userData?.length > 2 &&
        actors.every((ped) => ped.position.distanceTo(object.position) > 7),
    )
    if (!mesh) throw new Error('No isolated parked car found')
    const rx = Math.cos(mesh.rotation.y),
      rz = -Math.sin(mesh.rotation.y)
    const hx = mesh.userData.width / 2
    return {
      x: mesh.position.x - rx * (hx + 2),
      z: mesh.position.z - rz * (hx + 2),
      yaw: Math.atan2(rx, rz),
      centerX: mesh.position.x,
      centerZ: mesh.position.z,
      rx,
      rz,
      hx,
      name: mesh.name,
    }
  })
  await positionPlayer(page, car)
  await holdForward(page)
  const afterCar = await page.evaluate(() => window.RAFFI_WORLD.getState().player)
  report.car = {
    name: car.name,
    side: (afterCar.x - car.centerX) * car.rx + (afterCar.z - car.centerZ) * car.rz,
    halfWidth: car.hx,
  }
  assert.ok(
    report.car.side <= -car.hx - 0.43,
    'player walked inside a parked car: ' + JSON.stringify(report.car),
  )
  assert.ok(report.car.side > -car.hx - 0.8, 'player never reached the parked car')
  await page.screenshot({ path: out + '/raffi-world-car-collision.png' })

  const stadium = world.landmarks.find((landmark) => landmark.type === 'stadium')
  const angle = 0.4
  const pole = {
    x: stadium.at.x + Math.cos(angle) * (stadium.radius + 8),
    z: stadium.at.z + Math.sin(angle) * (stadium.radius + 8),
  }
  await positionPlayer(page, {
    x: pole.x + Math.cos(angle) * 3.5,
    z: pole.z + Math.sin(angle) * 3.5,
    yaw: Math.atan2(-Math.cos(angle), -Math.sin(angle)),
  })
  await page.evaluate(async (pole) => {
    const { state } = await import('/world/engine/state.js')
    const trace = { active: true, minimum: Infinity, frames: 0 }
    window.__COLLISION_POLE_TRACE__ = trace
    const sample = () => {
      if (!trace.active) return
      trace.minimum = Math.min(trace.minimum, Math.hypot(state.player.x - pole.x, state.player.z - pole.z))
      trace.frames++
      requestAnimationFrame(sample)
    }
    sample()
  }, pole)
  const blockedHint = await holdForward(page, 1600, async () => {
    const visibleHint = await page.waitForFunction(
      () => {
        const prompt = document.querySelector('#interaction-prompt')
        if (!prompt?.classList.contains('show') || !prompt.textContent.includes('PATH BLOCKED')) return false
        return { visible: true, text: prompt.textContent, frame: window.__COLLISION_STATE__.frame }
      },
      null,
      { timeout: 10_000 },
    )
    // Capture the transient hint in the same browser evaluation that sees it.
    // Screenshot encoding can take seconds on CI while the held movement
    // continues and correctly lets the player slide free of the obstacle.
    const observation = await visibleHint.jsonValue()
    await visibleHint.dispose()
    await page.screenshot({ path: out + '/raffi-world-prop-collision.png' })
    return observation
  })
  const afterPole = await page.evaluate(() => window.RAFFI_WORLD.getState().player)
  const poleTrace = await page.evaluate(() => { window.__COLLISION_POLE_TRACE__.active = false; return window.__COLLISION_POLE_TRACE__ })
  // A round solid can correctly slide the player around it. Assert closest
  // actual contact, not that the final position must remain stuck to the pole.
  report.pole = { clearance: poleTrace.minimum, finalClearance: Math.hypot(afterPole.x - pole.x, afterPole.z - pole.z), frames: poleTrace.frames, blockedHint }
  assert.ok(
    report.pole.clearance >= 1.44 && report.pole.clearance < 1.65,
    'floodlight solid missing: ' + JSON.stringify(report.pole),
  )
  assert.equal(blockedHint.visible, true)
  assert.match(blockedHint.text, /WASD.*PATH BLOCKED/s)
  await page.waitForFunction(() => !document.querySelector('#interaction-prompt').classList.contains('show'))

  report.interiors = []
  for (const spec of world.interiors) {
    if (spec.train) {
      // No street door: the train from the station goes there, and back.
      const station = world.storefronts.find((front) => front.action === 'train')
      await page.evaluate(async () => (await import('/world/game/life.js')).earn(20, { quiet: true }))
      await positionPlayer(page, { x: station.x + Math.sin(station.ry || 0) * 1.6, z: station.z + Math.cos(station.ry || 0) * 1.6, yaw: (station.ry || 0) + Math.PI })
      await page.waitForFunction(() => document.querySelector('#interaction-prompt')?.textContent.includes('TRAIN UPSTATE'))
      await page.keyboard.press('e')
      await page.waitForFunction((id) => window.RAFFI_WORLD.interiorSnapshot().active === id && !window.RAFFI_WORLD.upstate().riding, spec.id, { timeout: 60000 })
      const back = await page.evaluate(async () => (await import('/world/game/interiors.js')).interiorDoorContext())
      await positionPlayer(page, { x: back.x, z: back.z, yaw: 0 })
      await page.waitForFunction(() => document.querySelector('#interaction-prompt')?.textContent.includes('TRAIN BACK'))
      await page.keyboard.press('e')
      await page.waitForFunction(() => window.RAFFI_WORLD.interiorSnapshot().active === null && !window.RAFFI_WORLD.upstate().riding, null, { timeout: 60000 })
      report.interiors.push(spec.id)
      continue
    }
    // Walk up facing the door (shopfronts set back from the street face the street).
    await positionPlayer(page, { ...spec.exit, yaw: spec.exit.yaw ?? 0 })
    await page.waitForFunction(() => {
      const prompt = document.querySelector('#interaction-prompt')
      return prompt?.classList.contains('show') && prompt.textContent.includes('ENTER')
    })
    assert.match(
      await page.locator('#interaction-prompt').textContent(),
      /ENTER/,
      `${spec.id} entrance inaccessible`,
    )
    await page.keyboard.press('e')
    await page.waitForFunction((id) => window.RAFFI_WORLD.interiorSnapshot().active === id, spec.id)
    if (spec.id === 'club-floor') {
      await positionPlayer(page, { x: 0, z: -18, yaw: Math.PI })
      await holdForward(page)
      const position = await page.evaluate(() => window.RAFFI_WORLD.getState().player)
      assert.ok(position.z >= -20.36 && position.z < -20, 'DJ booth must be solid')
    }
    const exit = await page.evaluate(async () =>
      (await import('/world/game/interiors.js')).interiorDoorContext(),
    )
    await positionPlayer(page, { x: exit.x, z: exit.z, yaw: 0 })
    await page.waitForFunction(() => {
      const prompt = document.querySelector('#interaction-prompt')
      return prompt?.classList.contains('show') && prompt.textContent.includes('EXIT')
    })
    assert.match(await page.locator('#interaction-prompt').textContent(), /EXIT/)
    await page.keyboard.press('e')
    await page.waitForFunction(() => window.RAFFI_WORLD.interiorSnapshot().active === null)
    report.interiors.push(spec.id)
  }

  assert.deepEqual(errors, [], 'browser runtime errors')
  await fs.writeFile(out + '/raffi-world-collision-smoke.json', JSON.stringify(report, null, 2))
  process.stdout.write(JSON.stringify({ passed: true, ...report }, null, 2) + '\n')
  await context.close()
} finally {
  await browser.close()
}
