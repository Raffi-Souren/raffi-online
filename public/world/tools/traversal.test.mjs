import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { readFileSync } from 'node:fs'
import { LOFT, loftColliders } from '../game/loft-layout-core.js'
import { createFootJump, JUMP, stepFootJump } from '../game/locomotion-core.js'
import { nearLoft, standingSurface, traversalFloor } from '../game/traversal-core.js'
globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1 }
globalThis.screen = { width: 1280, height: 720 }
const { state, data } = await import('../engine/state.js')
const { CollisionWorld, resolveCircle, slideStats } = await import('../engine/physics.js')
const { player, teleportPlayer, updatePlayer, settlePlayerContacts, restoreLoftSurface, enterVehicle, exitVehicle } = await import('../game/player.js')
const { cam } = await import('../engine/camera.js')
for (const name of ['npcs', 'world', 'movement', 'vehicles']) {
  data[name] = JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8'))
}
const p = state.player
const world = new CollisionWorld()
world.addAll(loftColliders())
player.group = new THREE.Group()
player.ped = new THREE.Group()
cam.camera = new THREE.PerspectiveCamera()
state.mode = 'foot'

const rates = [30, 60, 120]

test('tap, held jump, readable landing, and no automatic repeat', () => {
  for (const hz of rates) for (const held of [false, true]) {
    const s = createFootJump()
    let y = 0, top = 0, landing = 0, launches = 0
    for (let i = 0; i < hz * 2; i++) {
      const before = s.grounded
      y = stepFootJump(s, y, { jump: held, jumpPressed: i === 0, floor: 0 }, 1 / hz)
      if (before && !s.grounded) launches++
      if (!before && s.grounded) landing = s.squash
      assert.notEqual(s.phase, 'drift')
      top = Math.max(y, top)
    }
    assert.ok(held ? top > 1.15 && top < 1.18 : top > 0.30 && top < 0.32)
    assert.equal(launches, 1)
    assert.ok(landing > 0.4)
    assert.equal(s.squash, 0)
    assert.equal(y, 0)
  }
})

test('an edge press still works at 100 ms, expires the next tick and never double-jumps', () => {
  for (const hz of rates) for (const late of [0, 1]) {
    const s = createFootJump()
    let y = 5
    for (let i = 0; i < hz / 10 + late; i++) y = stepFootJump(s, y, { floor: 0 }, 1 / hz)
    y = stepFootJump(s, y, { jump: true, floor: 0 }, 1 / hz)
    assert.equal(s.vy > 0, !late)
    const speed = s.vy
    stepFootJump(s, y, { jump: true, jumpPressed: true, floor: 0 }, 1 / hz)
    assert.ok(s.vy < speed)
  }
})

test('a tap just before landing launches on the landing tick, up to 120 ms early', () => {
  for (const hz of rates) for (const early of [0, 1]) {
    const s = createFootJump()
    const ticks = Math.floor(hz * 0.12) + early
    let y = JUMP.gravity * ((ticks + 1) / hz) ** 2 / 2 - 1e-6
    s.grounded = false
    for (let i = 0; i <= ticks; i++) y = stepFootJump(s, y, { jumpPressed: i === 0, floor: 0 }, 1 / hz)
    assert.equal(s.grounded, !!early)
    assert.equal(y, 0)
    assert.equal(s.vy, early ? 0 : JUMP.speed)
  }
})

test('the jacket slows a long drop and folds when the button is released', () => {
  for (const hz of rates) {
    const s = createFootJump()
    let y = 8.25
    for (let i = 0; i < hz; i++) y = stepFootJump(s, y, { jump: i > hz / 5, floor: 0 }, 1 / hz)
    assert.equal(s.phase, 'drift')
    assert.equal(s.vy, -JUMP.driftSpeed)
    assert.ok(y > 4.6 && y < 5.3)
    y = stepFootJump(s, y, { floor: 0 }, 1 / hz)
    assert.equal(s.phase, 'air')
    assert.ok(s.vy < -JUMP.driftSpeed)
    for (let i = 0; i < hz; i++) y = stepFootJump(s, y, { floor: 0 }, 1 / hz)
    assert.equal(y, 0)
    assert.ok(s.grounded)
  }
})

// Only the rig and camera are stand-ins. Use the actual walking controller,
// circle sweep and second contact pass at the coordinates used by the mesh.
function tick(hz, { forward = 1, side = 0, run = false, jump = false, slide = false } = {}) {
  const dt = 1 / hz
  const { x, y, z } = p
  state.time += dt
  updatePlayer(dt, { move: { x: side, y: forward }, run, jump, slide }, world, 0)
  settlePlayerContacts(world)
  assert.ok(Math.hypot(x - p.x, y - p.y, z - p.z) * hz < 21, 'one tick jumped through geometry')
  return player.traversal.phase
}

function start(route) {
  const { x, z, yaw } = LOFT.starts[route]
  teleportPlayer(x, z, yaw)
  assert.equal(p.traversal, player.traversal)
}

test('the rising floor can catch a short hop before its apex without a negative landing bend', () => {
  const s = createFootJump()
  Object.assign(s, { grounded: false, phase: 'air', vy: .8 })
  assert.equal(stepFootJump(s, 1.01, { floor: 1.03 }, 1 / 120), 1.03)
  assert.equal(s.grounded, true)
  assert.equal(s.squash, 0)
})

test('stair runs limit tread cadence on diagonals while a sideways stride keeps its full speed', () => {
  for (const hz of [24, ...rates]) for (const side of [0, .6, 1]) for (const dir of [1, -1]) {
    const forward = dir * Math.sqrt(1 - side * side)
    assert.ok(restoreLoftSurface('stairs', -479, -167, Math.atan2(side, -forward)))
    for (let i = 0; i < hz / 2; i++) tick(hz, { forward, side, run: true })
    const { run } = p.traversal.stair
    if (side === 1) assert.ok(Math.abs(p.speed - data.movement.runSpeed) < .001)
    else {
      const cadence = Math.abs(p.vz) / run
      assert.ok(cadence > 6 && cadence <= 7.51)
    }
  }
})

test('short and held uphill hops catch the Blue Loft flight all the way through the horizontal sweep', () => {
  for (const hz of [24, ...rates]) for (const run of [false, true]) {
    for (let hold = 1; hold <= hz / 2; hold++) {
      assert.ok(restoreLoftSurface('stairs', -478, -162, Math.PI))
      for (let i = 0; i < hz / 2; i++) tick(hz, { run })
      for (let i = 0; i < hz; i++) {
        tick(hz, { run, jump: i < hold })
        const floor = traversalFloor(LOFT, p.x, p.z, 9)
        assert.ok(p.y >= floor - 1e-6, `${hz} Hz, ${hold} ticks held, shoes at ${p.y} below ${floor}`)
        assert.ok(p.traversal.squash >= 0 && p.traversal.squash <= 1)
        if (i === 0) assert.equal(p.traversal.phase, 'air')
        if (!p.traversal.grounded) assert.equal(p.traversal.stair, null)
      }
      assert.equal(p.traversal.surface, 'stairs')
      assert.ok(p.traversal.stair)
    }
  }
})

for (const route of ['stairs', 'escape', 'pipe']) {
  test('the ' + route + ' route reaches the roof at walking and running speed at all three rates', () => {
    const stuck = slideStats.stuckEvents
    for (const hz of rates) for (const run of [false, true]) {
      start(route)
      const phases = new Set()
      for (let i = 0; i < hz * 12 && p.z > -177; i++) {
        const input = { run }
        if (route === 'escape') input.jump = (p.z < -162 && p.z > -170) || p.z < -174
        if (route === 'pipe') {
          input.jump = (p.z < -158 && p.z > -160.6) || (p.z < -162.8 && p.z > -169) || p.z < -171.95
          input.slide = p.z < -161 && p.z > -162.8
        }
        phases.add(tick(hz, input))
      }
      assert.equal(p.traversal.surface, 'loft')
      assert.equal(p.traversal.route, route)
      assert.equal(p.y, 8.25)
      if (run && route === 'pipe') assert.equal(phases.has('drift'), false, 'the jacket opened on a level roof jump')
      if (route === 'stairs') {
        assert.deepEqual([...phases], ['ground'])
        for (let i = 0; i < hz * 9 && p.z < -158; i++) tick(hz, { forward: -1, run })
        assert.equal(p.y, 0)
        assert.equal(p.traversal.route, null)
      } else {
        for (const phase of ['climb', 'grab', 'pull', 'air', route === 'pipe' ? 'slide' : 'vault']) {
          assert.ok(phases.has(phase), route + ' missed ' + phase)
        }
      }
    }
    assert.equal(slideStats.stuckEvents, stuck)
  })
}

test('a missed crossing catches the awning, then a fresh jump and pull recover the roof', () => {
  for (const hz of rates) {
    assert.ok(restoreLoftSurface('loft', -469, -176, 0, 'escape'))
    for (let i = 0; i < hz; i++) {
      const z = p.z
      tick(hz, { forward: p.z < -174.2 ? -1 : 0 })
      assert.ok(Math.abs(z - p.z) * hz < 4.5, 'walking off a roof ejected the player')
    }
    assert.equal(p.traversal.surface, 'awning')
    assert.equal(p.y, 6.25)
    for (let i = 0; i < hz * 1.75; i++) tick(hz, { jump: true })
    assert.equal(p.traversal.surface, 'loft')
    assert.equal(p.traversal.route, 'escape')
  }
})

test('letting go or running out of grip drops the climber, and a landing restores grip', () => {
  for (const hold of [true, false]) {
    start('escape')
    for (let i = 0; i < 300 && p.y < 3; i++) tick(60, { jump: p.z < -163 })
    assert.equal(p.traversal.phase, 'climb')
    tick(60, { forward: 0, jump: hold })
    assert.equal(p.traversal.phase, hold ? 'climb' : 'air')
    if (hold) {
      for (let i = 0; i < 300 && p.traversal.phase === 'climb'; i++) tick(60, { forward: 0, jump: true })
      assert.equal(p.traversal.grip, 0)
    }
    for (let i = 0; i < 190; i++) tick(60, { forward: 0 })
    assert.equal(p.traversal.grip, 1)
    assert.equal(p.y, 0)
  }
})

test('a beam blocks upright movement and a slide stays low until clear', () => {
  assert.ok(restoreLoftSurface('scaffold', -466.5, -160.45, Math.PI))
  for (let i = 0; i < 40; i++) tick(60)
  assert.ok(p.z > -161.3)
  for (let i = 0; i < 13; i++) tick(60, { slide: true })
  for (let i = 0; i < 40; i++) tick(60, { forward: 0 })
  assert.equal(p.traversal.phase, 'slide')
  for (let i = 0; i < 20; i++) tick(60)
  assert.ok(p.z < -162.3)
  assert.equal(p.traversal.phase, 'ground')
})

test('sliding on the street below the scaffold does not hold the player in a crouch', () => {
  const bar = LOFT.obstacles.find(o => o.kind === 'slide')
  teleportPlayer(bar.x, bar.z, 0)
  tick(60, { forward: 0 })
  assert.equal(tick(60, { forward: 0, slide: true }), 'slide')
  for (let i = 0; i < 35; i++) tick(60, { forward: 0 })
  assert.equal(p.y, 0)
  assert.equal(p.traversal.phase, 'ground')
  assert.equal(tick(60, { forward: 0, jump: true }), 'air')
})

test('the hero stops beside Hagop, within conversation range, without passing through him', () => {
  const { x, z } = LOFT.keeper
  for (const hz of rates) {
    assert.ok(restoreLoftSurface('loft', x, z + 2.5, Math.PI))
    for (let i = 0; i < hz; i++) tick(hz, { run: true })
    assert.ok(p.z - z > 0.7 && p.z - z < 1, 'hero should stop just short of the keeper')
    assert.equal(p.traversal.surface, 'loft')
  }
})

test('only authored, reachable surfaces restore height and the tank stays solid', () => {
  assert.ok(nearLoft(LOFT, LOFT.keeper))
  assert.equal(nearLoft(LOFT, { x: 0, z: 0 }), false)
  assert.equal(standingSurface(LOFT, 'loft', -466, -181), null)
  assert.equal(standingSurface(LOFT, 'loft', -478, NaN), null)
  assert.equal(traversalFloor(LOFT, -478, -167, 9), 4.125)
  assert.equal(traversalFloor(LOFT, -478, -167, 2, 0.25), 0.25)
  assert.ok(restoreLoftSurface('loft', -466, -177, Math.PI, 'stairs'))
  assert.equal(restoreLoftSurface('loft', 100, 100, 0), false)
  assert.equal(p.z, -177)
  for (let i = 0; i < 60; i++) tick(60, { run: true })
  assert.ok(p.z > -179.2)
  assert.equal(p.y, 8.25)
  assert.equal(resolveCircle(world, p.x, p.z, 0.45).hit, true, 'roof stopped blocking traffic')
  assert.ok(restoreLoftSurface('stairs', -478, -167, 0))
  assert.equal(p.y, 4.125)
})

test('teleportation, interior visits and mounting clear transient input and air state', () => {
  start('stairs')
  tick(60)
  tick(60, { jump: true })
  assert.equal(p.traversal.phase, 'air')
  teleportPlayer(0, 0)
  tick(60, { jump: true })
  assert.ok(p.traversal.grounded)
  state.interior = { id: 'pitch' }
  tick(60)
  tick(60, { jump: true })
  assert.equal(p.y, 0)
  state.interior = null
  tick(60)
  tick(60, { jump: true })
  assert.ok(p.y > 0)
  enterVehicle({ x: 0, z: 0, y: 0, yaw: 0, archetypeId: 'compact', kind: 'car', mesh: new THREE.Group() })
  assert.equal(p.traversal.phase, 'ground')
  assert.ok(exitVehicle(world))
  tick(60, { jump: true })
  assert.equal(p.y, 0)
  tick(60)
  tick(60, { jump: true })
  assert.ok(p.y > 0)
})

test('a restored save starts on the correct floor even at the same X/Z as the previous view', async () => {
  const { initCamera, setCameraMode } = await import('../engine/camera.js')
  const { restoreSavedView } = await import('../game/saves.js')
  const aspect = 390 / 844
  initCamera(aspect)
  for (const mode of ['chase', 'birds']) {
    const { kind } = setCameraMode(mode)
    teleportPlayer(-473, -170, Math.PI)
    restoreSavedView(aspect, world)
    const lift = kind === 'persp' ? data.world.camera.footFocusHeight : 0
    assert.equal(cam.target.y, lift)
    assert.ok(restoreLoftSurface('escape', p.x, p.z, p.yaw))
    restoreSavedView(aspect, world)
    assert.equal(cam.target.y, p.y + lift)
    assert.ok(cam.camera.position.y > p.y)
    teleportPlayer(p.x, p.z, p.yaw)
    restoreSavedView(aspect, world)
    assert.equal(cam.target.y, lift)
  }
})
