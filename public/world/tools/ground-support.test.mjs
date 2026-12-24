import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import * as THREE from 'three'
import { cameraBoomFraction } from '../engine/camera-obstruction.js'
import { activateMissionRun, createMissionRun, nextMissionPoint, stepMissionRun } from '../game/mission-core.js'

globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1 }
globalThis.screen = { width: 1280, height: 720 }

const { buildDistrict } = await import('../gen/world.js')
const { makeBuilderSet } = await import('../gen/builder.js')
const { buildDistrictBuildings } = await import('../gen/buildings.js')
const { buildBrownstoneRow } = await import('../gen/brooklyn.js')
const { buildRoadGraph, buildRoadGeometry } = await import('../gen/roads.js')
const { makeVehicle } = await import('../gen/vehicles.js')
const { CollisionWorld, resolveCircle, moveCircle, stepVehicle, slideStats } = await import('../engine/physics.js')
const { surfaceHeight, settleChassis, stairFace } = await import('../engine/ground-support.js')
const { state, data: runtime } = await import('../engine/state.js')
const { cam, initCamera, setCameraMode, updateCamera } = await import('../engine/camera.js')
const { player, updatePlayer, settlePlayerContacts, teleportPlayer, enterVehicle, exitVehicle } = await import('../game/player.js')
const read = name => JSON.parse(fs.readFileSync(new URL(`../data/${name}.json`, import.meta.url)))
const data = { world: read('world'), blocks: read('blocks'), props: read('props') }
const atlas = { uv: () => [0, 0, 1, 1], uvAt: (_, u, v) => [u, v], shopCount: 8 }
const material = new THREE.MeshBasicMaterial()
const graph = buildRoadGraph(data.world)
const vehicles = read('vehicles')
const gt = makeVehicle(vehicles, 'grand-tourer', 17, material, atlas, {})
const heights = data.world.districts.find(d => d.id === 'heights')
const { group, colliders } = buildDistrict(heights, { data, atlas, graph, materials: new Proxy({}, { get: () => material }) })
group.updateMatrixWorld(true)
const streets = new CollisionWorld()
streets.addAll(colliders)
const stairsAt = (x, z) => streets.query(x, z, .1).find(c => c.tag === 'stoop' && Math.hypot(c.x - x, c.z - z) < .01)
const henry = stairsAt(-387.55, -165.679)
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-5, `${actual} ≠ ${expected}`)
const handling = vehicles.archetypes['grand-tourer'].handling
const gas = { throttle: 1, brake: 0, steer: 0, handbrake: false }
const reverse = { ...gas, throttle: 0, brake: 1 }
const car = () => ({ mesh: gt, kind: 'car', x: 0, z: -9, yaw: 0, y: 0, speed: 0, lateral: 0, angularVel: 0 })

function checkSteps(scene, c, expected) {
  assert.equal(c.type, 'ramp')
  assert.equal(c.steps, expected.length)
  const ray = new THREE.Raycaster()
  const down = new THREE.Vector3(0, -1, 0)
  for (let i = 0; i < expected.length; i++) {
    // Cast at the exposed front of each tread, clear of the raised door sill.
    const along = c.d * (.5 - (i + .08) / c.steps)
    const x = c.x - along * Math.sin(c.ry)
    const z = c.z + along * Math.cos(c.ry)
    ray.set(new THREE.Vector3(x, 1.3, z), down)
    close(ray.intersectObject(scene, true)[0]?.point.y, expected[i])
    close(surfaceHeight(c, x, z), expected[i])
  }
  const offset = c.w / 2 + .01
  assert.equal(surfaceHeight(c, c.x + offset * Math.cos(c.ry), c.z + offset * Math.sin(c.ry)), 0)
}

test('the actual Henry Street flight rises to its facade and the apartment stairs are open between rails', () => {
  const world = streets
  checkSteps(group, henry, [.22, .44, .66, .88, 1.1])
  const climb = moveCircle(world, -389.2, henry.z, 2.42, 0, .4)
  assert.equal(climb.hit, false)
  close(climb.y, .88)
  assert.equal(moveCircle(world, climb.x, climb.z, 1, 0, .4).hit, true)
  const home = stairsAt(-454.828, -155.8)
  checkSteps(group, home, [.38, .54, .70, .86, 1.02, 1.18])
  const walk = moveCircle(world, home.x, -154, 0, -2.5, .42)
  assert.equal(walk.hit, false)
  close(walk.y, 1.02)
  assert.equal(moveCircle(world, home.x, -154, 0, -2.5, 1.1).hit, true)
  assert.equal(resolveCircle(world, home.x, -152.8, .42).hit, false)
  close(resolveCircle(world, home.x, -152.8, .42).y, .221)
})

test('rotated stair faces block only below the lip and let a save settle on a tread', () => {
  const apartment = stairsAt(-454.828, -155.8)
  for (const flight of [henry, apartment, { ...apartment, ry: 2.7 }]) {
    const dx = Math.cos(flight.ry), dz = Math.sin(flight.ry)
    const p = { x: flight.x + dx * (flight.w / 2 + .4), z: flight.z + dz * (flight.w / 2 + .4) }
    const world = new CollisionWorld()
    world.add(stairFace(flight, p, .32, .45))
    const end = moveCircle(world, p.x, p.z, -dx, -dz, .45)
    assert.equal(end.hit, true)
    close(Math.hypot(end.x - flight.x, end.z - flight.z), flight.w / 2 + .05)
    assert.equal(stairFace(flight, p, flight.baseHeight + flight.h, .45), null)
    assert.equal(stairFace(flight, { x: flight.x, z: flight.z }, .32, .45), null)
  }
})

function initPlayer() {
  Object.assign(runtime, { world: data.world, vehicles, movement: read('movement'), npcs: read('npcs') })
  player.group = new THREE.Group()
  player.ped = new THREE.Group()
  cam.camera = new THREE.PerspectiveCamera()
  state.mode = 'foot'
}

test('Crate Dig has a continuous walk from the street through the lobby to the plaza and back', () => {
  initPlayer()
  const downtown = data.world.districts.find(d => d.id === 'downtown')
  const { group, colliders } = buildDistrict(downtown, { data, atlas, graph, materials: new Proxy({}, { get: () => material }) })
  group.updateMatrixWorld(true)
  const campus = new CollisionWorld()
  campus.addAll(colliders)
  const mission = structuredClone(read('missions').missions.find(m => m.id === 'crate-dig'))
  // Nobody waits on the plaza any more, so the walk through the lobby has a record of its own to fetch.
  mission.objectives.find(o => o.kind === 'collect').points[4] = { x: 64, z: -246 }
  const records = mission.objectives.find(o => o.kind === 'collect').points
  const index = records.findIndex(p => p.z === -246)
  const record = records[index]

  // Start on Atlantic Ave. The gap between the buildings is west of the
  // record. Turn toward it once clear, then retrace the route without a reset.
  for (const hz of [24, 30, 60, 120]) {
    const dt = 1 / hz, p = state.player
    const run = activateMissionRun(createMissionRun(mission))
    const pickups = []
    function walkTo(x, z) {
      for (let i = 0; i < 30 * hz; i++) {
        const dx = x - p.x, dz = z - p.z, distance = Math.hypot(dx, dz)
        if (distance < 1) return
        state.time += dt
        updatePlayer(dt, { move: { x: dx / distance, y: -dz / distance }, jump: false, run: false }, campus, 0)
        settlePlayerContacts(campus)
        assert.equal(player.wallContact, false)
        const events = stepMissionRun(run, { mode: state.mode, x: p.x, z: p.z }, dt)
        for (const event of events) if (event.type === 'collect') pickups.push(event.index)
      }
      assert.fail(`blocked at (${p.x}, ${p.z}) approaching (${x}, ${z}) at ${hz} Hz`)
    }
    teleportPlayer(48, -120, Math.PI)
    assert.equal(nextMissionPoint(run, p).index, index)
    walkTo(48, -180)
    walkTo(record.x, record.z)
    assert.deepEqual(run.collectedIndexes, [index])
    assert.notEqual(nextMissionPoint(run, p).index, index)
    walkTo(record.x, -251)
    walkTo(48, -180)
    walkTo(48, -120)
    assert.deepEqual(pickups, [index])
    assert.equal(run.status, 'active')
  }

  // The full width of the openings works in either direction.
  for (const x of [record.x, 60, 48, 72]) {
    for (const direction of [-1, 1]) {
      teleportPlayer(x, direction < 0 ? -193 : -251, direction < 0 ? Math.PI : 0)
      const move = { x: 0, y: -direction }
      for (let i = 0; i < 60 * 30; i++) {
        updatePlayer(1 / 60, { move, jump: false, run: false }, campus, 0)
        settlePlayerContacts(campus)
        if (direction < 0 ? state.player.z <= record.z : state.player.z >= -193) break
      }
      assert.ok(direction < 0 ? state.player.z <= record.z : state.player.z >= -193, 'blocked at ' + state.player.z)
      close(state.player.x, x)
    }
  }
  // A wall seen from inside should stop both the walker and a tilted camera.
  for (const x of [36, 84]) for (const side of [-1, 1]) {
    const contact = moveCircle(campus, x, -220, 0, side * 26, .45)
    assert.ok(contact.hit)
    const ray = new THREE.Raycaster(new THREE.Vector3(x, 1.5, -220), new THREE.Vector3(0, 0, side), 0, 26)
    close(Math.abs(contact.z - ray.intersectObject(group, true)[0]?.point.z), .45)
    const eye = { x, y: 1.5, z: -220 + side * 18 }
    const lens = { x, y: 6, z: -220 + side * 22.25 }
    assert.ok(cameraBoomFraction(eye, lens, colliders) < 1, 'lens clips lobby wall')
  }
  const through = new THREE.Raycaster(new THREE.Vector3(record.x, 1.5, -193), new THREE.Vector3(0, 0, -1), 0, -193 - record.z)
  assert.equal(through.intersectObject(group, true).length, 0, 'record visible through both doors')
  const { pitchDeg, birdsPitchDeg, yawDeg } = data.world.camera
  for (const pitch of [pitchDeg, birdsPitchDeg]) {
    const dir = new THREE.Vector3().setFromSphericalCoords(1, (90 - pitch) * Math.PI / 180, yawDeg * Math.PI / 180)
    const origin = new THREE.Vector3(record.x, 1.5, -220).addScaledVector(dir, 30)
    const above = new THREE.Raycaster(origin, dir.negate(), 0, 30)
    assert.equal(above.intersectObject(group, true).length, 0, 'overhead view of the route stays clear')
  }
  assert.ok(moveCircle(campus, record.x, -250, 0, -35, .45).hit, 'tower remains solid')
})

// Exercise the actual movement, jump and post-NPC contact passes, with
// pavement present, on the same flight checked against the mesh above.
function walkHenry(hz, run, x, offset, yaw = Math.PI / 2) {
  const dt = 1 / hz, p = state.player
  const stuck = slideStats.stuckEvents
  teleportPlayer(x, henry.z + offset, yaw)
  player.wallContact = false
  const tick = (dx, dz, jump = false) => {
    state.time += dt
    updatePlayer(dt, { move: { x: dx, y: -dz }, jump, run }, streets, 0)
    settlePlayerContacts(streets)
    const floor = surfaceHeight(henry, p.x, p.z)
    assert.ok(p.y + 1e-6 >= floor, `feet at ${p.y} inside ${floor} m tread at ${hz} Hz`)
    assert.equal(slideStats.stuckEvents, stuck)
  }
  tick(0, 0)
  return tick
}

test('Henry Street on foot', async t => {
  initPlayer()
  const p = state.player
  const rates = [24, 30, 60, 120]

  await t.test('walk and sprint up all five treads and back down without taking flight', () => {
    for (const hz of rates) for (const run of [true, false]) for (const offset of [-1.55, 0, 1.55]) {
      const tick = walkHenry(hz, run, -389.5, offset)
      const steps = [0]
      for (const direction of [1, -1]) {
        for (let i = 0; i < 2 * hz; i++) {
          tick(direction, 0)
          assert.equal(player.traversal.grounded, true)
          const cm = Math.round(p.y * 100)
          if (cm !== steps.at(-1)) steps.push(cm)
          if (direction === 1 ? cm === 110 : cm === 0) break
        }
      }
      assert.deepEqual(steps, [0, 22, 44, 66, 88, 110, 88, 66, 44, 22, 0])
    }
  })

  await t.test('both exposed sides admit a single step, never a full-flight snap or a short hop through a riser', () => {
    for (const hz of rates) for (const side of [-1, 1]) for (const x of [-388.57, -387.97, -387.55, -386.98, -386.74]) {
      for (const hop of [false, true]) {
        const tick = walkHenry(hz, true, x, side * 2.85, side > 0 ? Math.PI : 0)
        let apex = 0
        for (let i = 0; i < .86 * hz; i++) {
          tick(0, -side, hop && i === Math.round(.33 * hz))
          if (!player.traversal.grounded) apex = Math.max(apex, p.y)
        }
        assert.equal(player.traversal.grounded, true)
        if (x === -388.57) close(p.y, .22)
        else if (x === -387.97 && apex >= .44) close(p.y, .44)
        else {
          close(p.y, 0)
          assert.ok(Math.abs(p.z - henry.z) >= henry.w / 2)
        }
      }
    }
  })

  await t.test('held jumps clear the high side and running off the opposite edge lands back on the street', () => {
    for (const hz of rates) for (const side of [-1, 1]) for (const fromRest of [true, false]) {
      const tick = walkHenry(hz, true, -386.74, side * 2.85, side > 0 ? Math.PI : 0)
      if (fromRest) {
        for (let i = 0; i < hz; i++) tick(0, -side)
        close(p.vz, 0)
      }
      for (let i = 0; i < .75 * hz; i++) tick(0, -side, fromRest || i >= Math.round(.08 * hz))
      assert.equal(player.traversal.grounded, true)
      close(p.y, 1.1)
      for (let i = 0; i < .65 * hz; i++) tick(0, -side)
      assert.equal(player.traversal.grounded, true)
      assert.ok((p.z - henry.z) * side < -henry.w / 2)
      close(p.y, 0)
    }
  })

  await t.test('a jump on the first riser launches from the tread and retains forward momentum', () => {
    for (const hz of rates) {
      const tick = walkHenry(hz, true, henry.x - henry.d / 2 - .0001, 0)
      tick(1, 0, true)
      assert.ok(p.y > .22)
      close(player.traversal.takeoffY, .22)
      for (let i = 0; i < hz; i++) tick(1, 0, true)
      close(p.y, 1.1)
      assert.equal(player.traversal.grounded, true)
    }
  })

  await t.test('diagonal movement slides past the high side to the first step', () => {
    for (const hz of rates) for (const side of [-1, 1]) {
      const tick = walkHenry(hz, true, -386.74, side * 2.4, Math.atan2(-.65, -.76 * side))
      let reached = false
      for (let i = 0; i < hz; i++) {
        tick(-.65, -.76 * side)
        assert.ok(p.y <= .221)
        reached ||= surfaceHeight(henry, p.x, p.z) > 0
      }
      assert.ok(reached)
      assert.ok(p.x < henry.x - henry.d / 2)
    }
  })
})

test('round tires meet the next riser early and clear the diagonal outside its corner', () => {
  const stair = { x: 0, z: 0, w: 2, d: 2, h: .8, steps: 4, baseHeight: .1, ry: 0 }
  const radius = .35
  close(surfaceHeight(stair, 0, .65), .3)
  close(surfaceHeight(stair, 0, .65, radius), .5 - radius + Math.sqrt(radius ** 2 - .15 ** 2))
  close(surfaceHeight(stair, 1.2, 1.2, radius), .3 - radius + Math.sqrt(radius ** 2 - 2 * .2 ** 2))
  close(surfaceHeight(stair, 1.3, 1.3, radius), 0)
  close(surfaceHeight(stair, 0, -1), .9)
  // Smooth skate ramps retain their continuous slope.
  const ramp = { ...stair, steps: undefined }
  close(surfaceHeight(ramp, 0, .75), .2)
  close(surfaceHeight(ramp, 0, .25, radius), .4)
  close(surfaceHeight(ramp, 1.1, .25, radius), 0)
})

test('the GT climbs Henry Street steps, stops, reverses and settles back onto the road across frame rates', () => {
  for (const hz of [24, 30, 60, 120]) {
    const v = { ...car(), x: -395.55, z: henry.z, yaw: Math.PI / 2 }
    for (let i = 0; i < 2 * hz; i++) stepVehicle(v, handling, gas, 1 / hz, streets)
    close(v.speed, 0)
    close(v.x + gt.userData.length / 2, henry.x + henry.d / 2)
    assert.ok(v.y > .32 && v.y < .7)
    assert.ok(v.groundPitch < -.14 && v.groundPitch > -.5)
    close(v.groundRoll, 0)
    for (const index of [0, 2]) {
      close(v.tireSupport[index], 0)
      close(v.bumperSupport[index], .22)
    }
    const rotation = new THREE.Euler(v.groundPitch, v.yaw, v.groundRoll, 'YXZ')
    for (const { pivot } of gt.userData.wheels) {
      const tire = new THREE.Vector3().copy(pivot).applyEuler(rotation).add(v)
      const ground = surfaceHeight(henry, tire.x, tire.z, pivot.y)
      assert.ok(Math.abs(tire.y - pivot.y - ground) < .02, 'settled tire follows the step within 2 cm')
    }
    for (let i = 0; i < 2.5 * hz; i++) stepVehicle(v, handling, reverse, 1 / hz, streets)
    assert.ok(v.x < -397 && v.speed < 0)
    close(v.y, 0)
    assert.deepEqual(v.bumperSupport, [0, 0, 0, 0])
    close(v.groundPitch, 0)
    close(v.groundRoll, 0)
  }
})

test('bumper sweeps catch a thin rail in either gear and let the driver steer away', () => {
  const fence = new CollisionWorld()
  fence.add({ type: 'box', tag: 'stoop-rail', x: 0, z: .0325, hx: .0325, hz: 1.085, ry: Math.PI / 2 })
  for (const direction of [1, -1]) {
    const v = { ...car(), yaw: direction > 0 ? 0 : Math.PI, speed: direction > 0 ? 44 : -7 }
    const input = direction > 0 ? gas : reverse
    for (let i = 0; i < 40; i++) stepVehicle(v, handling, input, 1 / 20, fence)
    close(v.z + gt.userData.length / 2, 0)
    close(v.speed, 0)
    close(v.impactFace, direction)
    const out = { ...(direction > 0 ? reverse : gas), steer: 1 }
    for (let i = 0; i < 30; i++) stepVehicle(v, handling, out, 1 / 20, fence)
    assert.ok(v.z < -5 && Math.abs(v.x) > .2)
    assert.equal(v.stuckFrames, 0)
  }
})

test('a clear gate preserves the same line and speed as an empty road', () => {
  const gate = new CollisionWorld(), open = new CollisionWorld()
  for (const side of [-1, 1]) gate.add({ type: 'box', tag: 'railing', x: side * 2, z: 0, hx: .12, hz: 2 })
  const pass = { ...car(), yaw: .01, speed: 14 }, baseline = { ...pass }
  for (let i = 0; i < 60; i++) {
    stepVehicle(pass, handling, gas, 1 / 60, gate)
    stepVehicle(baseline, handling, gas, 1 / 60, open)
  }
  assert.ok(pass.z > 7)
  for (const key of ['x', 'z', 'speed', 'yaw', 'stuckFrames']) close(pass[key], baseline[key])
})

test('the last solid correction clears stale tread height regardless of insertion order', () => {
  const world = new CollisionWorld()
  world.add({ type: 'ramp', tag: 'stoop', x: 0, z: 0, w: 2, d: 2, h: 1, steps: 5 })
  world.add({ type: 'box', x: 0, z: 0, hx: 1, hz: 1 })
  const p = resolveCircle(world, .9, 0, .4, 1)
  close(p.x, 1.4)
  close(p.y, 0)
})

test('one-sided approaches mirror body roll, and a rear-first approach reverses pitch', () => {
  const sample = (offset, yaw) => {
    const v = { mesh: gt, x: -389.5, z: henry.z + offset, yaw }
    settleChassis(v, streets, 1 / 60)
    return v
  }
  const left = sample(1.4, Math.PI / 2), right = sample(-1.4, Math.PI / 2)
  assert.ok(left.groundRoll > .1 && left.groundPitch < 0)
  close(left.groundRoll, -right.groundRoll)
  close(left.y, right.y)
  close(left.groundPitch, right.groundPitch)
  const backwards = sample(1.4, -Math.PI / 2)
  close(backwards.groundPitch, -left.groundPitch)
  close(backwards.groundRoll, -left.groundRoll)
  close(backwards.y, left.y)
})

test('suspension contacts follow each pivot on a diagonal approach, independent of bumper lift', () => {
  const flight = new CollisionWorld()
  flight.add(henry)
  const v = { ...car(), x: -389.5, z: henry.z + 1.4 }
  for (const yaw of [1.4, -1.75]) {
    v.yaw = yaw
    settleChassis(v, flight, 1 / 60)
    const heights = gt.userData.wheels.map(({ pivot }) => {
      const x = v.x + Math.cos(yaw) * pivot.x + Math.sin(yaw) * pivot.z
      const z = v.z - Math.sin(yaw) * pivot.x + Math.cos(yaw) * pivot.z
      return surfaceHeight(henry, x, z, pivot.y)
    })
    assert.equal(heights.filter(h => h > 0).length, 1)
    assert.deepEqual(v.tireSupport, heights)
  }
  const contacts = v.tireSupport
  const ledge = new CollisionWorld()
  ledge.add({ type: 'ramp', x: 0, z: gt.userData.length / 2, w: 4, d: .4, steps: 1, h: .35 })
  Object.assign(v, { x: 0, z: 0, yaw: 0, y: 0 })
  settleChassis(v, ledge, 1 / 60)
  assert.ok(v.y > 0, 'bumper is over the ledge')
  assert.equal(v.tireSupport, contacts)
  assert.deepEqual(contacts, [0, 0, 0, 0])
  assert.deepEqual(v.bumperSupport, [0, .35, 0, .35])
})

test('every generated four-wheel chassis settles level on paving, including at the end of a long span', () => {
  const flat = new CollisionWorld()
  flat.add({ type: 'ramp', tag: 'pavement', x: 0, z: 0, w: 270, d: 14, baseHeight: .22, h: 0, ry: 0 })
  for (const [id, arch] of Object.entries(vehicles.archetypes)) {
    if (arch.riderVisible) continue
    const mesh = makeVehicle(vehicles, id, 17, material, atlas, {})
    const v = { mesh, x: 127, z: 0, y: 0, yaw: 1.23 }
    settleChassis(v, flat, 1 / 60)
    assert.ok(v.y > 0 && v.y < .22, id)
    for (let i = 0; i < 30; i++) settleChassis(v, flat, 1 / 60)
    close(v.y, .22)
    close(v.groundPitch, 0)
    close(v.groundRoll, 0)
    const climb = { ...car(), mesh, x: -395.55, z: henry.z, yaw: Math.PI / 2, speed: 12 }
    for (let i = 0; i < 90; i++) stepVehicle(climb, arch.handling, gas, 1 / 60, streets)
    close(climb.x + mesh.userData.length / 2, henry.x + henry.d / 2)
    assert.ok(climb.y > 0 && climb.groundPitch < 0, id)
  }
})

test('both generated stair profiles follow the mesh rotation and omitted stairs leave no support', () => {
  const blocks = structuredClone(data.blocks)
  const lot = { id: 'test', district: 'heights', archetype: 'brownstone', x: 0, z: 0, w: 12, d: 16, seed: 7 }
  blocks.archetypes.brownstone.stoop.chance = 1
  for (const ry of [0, Math.PI / 2, Math.PI, -Math.PI / 2, .47]) {
    const set = makeBuilderSet({}, atlas)
    const { colliders } = buildDistrictBuildings(set, atlas, [{ ...lot, ry }], blocks, {})
    const row = buildBrownstoneRow(set, atlas, { count: 1, x: 30, z: 0, yaw: ry })
    const mesh = new THREE.Mesh(set.opaque.build(), material)
    checkSteps(mesh, colliders.find(c => c.tag === 'stoop'), [.22, .44, .66, .88, 1.1])
    checkSteps(mesh, row.find(c => c.tag === 'stoop'), [.38, .54, .70, .86, 1.02, 1.18])
  }
  blocks.archetypes.brownstone.stoop.chance = 0
  const absent = buildDistrictBuildings(makeBuilderSet({}, atlas), atlas, [{ ...lot, ry: 0 }], blocks, {})
  assert.deepEqual(absent.colliders.map(c => c.tag), ['building'])
})

test('rolling sound counts only tires on the actual sidewalk, including at the garage cut', () => {
  const world = new CollisionWorld()
  world.addAll(buildRoadGeometry(makeBuilderSet({}, atlas), atlas, graph, data.world))
  const v = { ...car(), yaw: Math.PI / 2 }
  const underTires = (x, z) => {
    Object.assign(v, { x, z })
    settleChassis(v, world, 1 / 60)
    return v.pavement
  }
  assert.equal(underTires(-460, -145), 0)
  assert.equal(underTires(-460, -148.5), .5)
  assert.equal(underTires(-460, -150), 1)
  assert.equal(underTires(-472, -150), 0)
  assert.equal(underTires(-400, -145), 0)
  world.add({ type: 'ramp', tag: 'stoop', x: -400, z: -145, w: 8, d: 8, baseHeight: .22, h: 0 })
  assert.equal(underTires(-400, -145), 0)
})

test('curb lips support both sides of each road without filling garage cuts, junctions or travel lanes', () => {
  const world = new CollisionWorld()
  world.addAll(buildRoadGeometry(makeBuilderSet({}, atlas), atlas, graph, data.world))
  const height = (x, z) => resolveCircle(world, x, z, .35).y
  close(height(-472, -150), 0)
  close(height(-460, -150), .22)
  close(height(-460, -148.50), .22)
  close(height(-460, -148.45), 0)
  close(height(-460, -141.5), .22)
  close(height(-400, -145), 0)
  const henry = graph.segments.find(s => !s.horizontal && s.ax === -400 && Math.min(s.az,s.bz) < -165 && Math.max(s.az,s.bz) > -165)
  for (const side of [-1, 1]) {
    close(height(-400 + side * (henry.halfWidth - .1), -165), .22)
    close(height(-400 + side * (henry.halfWidth - .15), -165), 0)
  }
})

test('one fresh reverse press backs off a stoop or wall after holding gas at a slight angle', () => {
  initPlayer()
  const wall = new CollisionWorld()
  wall.add({ type: 'box', x: 0, z: 0, hx: 100, hz: 1 })
  for (const world of [streets, wall]) for (const hz of [60, 30, 120]) for (const side of [-1, 1]) {
    const pos = world === streets ? { x: -395.55, z: henry.z, yaw: Math.PI / 2 } : { x: 0, z: -9, yaw: 0 }
    const v = { ...car(), ...pos, handling, archetypeId: 'grand-tourer', yaw: pos.yaw + side * .1 }
    assert.ok(enterVehicle(v))
    const drive = (pedal, frames) => {
      const input = { ...pedal, move: { x: 0, y: 0 } }
      for (let i = 0; i < frames; i++) updatePlayer(1 / hz, input, world, 0)
    }
    drive(gas, 2 * hz)
    assert.ok(v.stuckFrames > 0 && v.impactFace > .95)
    assert.ok(v.speed > 0 && v.speed < .1, 'the blocked car still has a little forward roll')
    const atWall = world === streets ? v.x : v.z
    drive(reverse, hz)
    assert.ok(v.speed < -1 && !v.brakeHold, 'reverse must not latch a stop at the wall')
    assert.ok((world === streets ? v.x : v.z) < atWall - 1)
    assert.equal(v.stuckFrames, 0)
    assert.ok(exitVehicle(world))
  }
})

test('the player can hold a stop on Henry in either direction, then deliberately back out', () => {
  initPlayer()
  const hold = { ...reverse, move: { x: 0, y: 0 } }
  const release = { ...hold, brake: 0 }
  for (const hz of [24, 30, 60, 120]) for (const sign of [1, -1]) for (const offset of [0, 1.5]) {
    const v = {
      ...car(), handling, archetypeId: 'grand-tourer', speed: 3, yaw: sign * Math.PI / 2,
      x: sign > 0 ? -389.55 : -389, z: henry.z + offset,
    }
    assert.ok(enterVehicle(v))
    const drive = (input, seconds) => {
      for (let i = 0; i < seconds * hz; i++) updatePlayer(1 / hz, input, streets, 0)
    }
    drive(hold, 1)
    assert.ok(v.brakeHold && v.y > .25 && sign * v.groundPitch < 0)
    if (offset) assert.ok(Math.abs(v.groundRoll) > .1)
    const parked = v.x
    drive(hold, 2)
    close(v.x, parked)
    close(v.speed, 0)
    drive(release, 1)
    close(v.x, parked)
    drive(hold, .5)
    assert.ok(v.speed < -1 && (v.x - parked) * sign < -.25)
    assert.ok(exitVehicle(streets))
    assert.equal(v.brakeHold, false)
    assert.equal(v.longitudinalAccel, 0)
  }
})

test('the Willow Place canopy leaves the sidewalk open and the chase camera on the street side of the actual mesh', () => {
  runtime.world = data.world
  const ray = new THREE.Raycaster()
  for (const aspect of [390 / 844, 1280 / 800]) {
    // Look along the fabric, back into a shop at arm's length, then reverse
    // a car up to the awning. Test both the first render and the settled lens.
    for (const [gap, yaw, vehicle] of [[.9, Math.PI / 2, null], [.44, Math.PI, null], [3, Math.PI, 'sedan']]) {
      const p = Object.assign(state.player, { x: -434, z: -138.5 - gap, y: .221, yaw, speed: 0, vehicle, traversal: null })
      state.mode = vehicle ? 'vehicle' : 'foot'
      assert.ok(!resolveCircle(streets, p.x, p.z, vehicle ? 1.2 : .42).hit)
      const eye = new THREE.Vector3(p.x, p.y + (vehicle ? 1.7 : 1.5), p.z)
      initCamera(aspect)
      setCameraMode('chase')
      for (let frame = 0; frame <= 60; frame++) {
        updateCamera(1 / 60, p, { x: 0, z: 0 }, aspect, streets)
        cam.camera.updateMatrixWorld(true)
        const lens = cam.camera.position
        const point = eye.clone().project(cam.camera)
        assert.ok(Math.abs(point.x) < .9 && Math.abs(point.y) < .9 && Math.abs(point.z) < 1, 'subject outside view')
        if (!vehicle) {
          // The rendered character disappears if the chase lens enters its
          // head capsule. Clear even the wider release threshold after a jump.
          const head = p.y + .041 + 1.75 // peak blended gait sole offset and head capsule
          const clearance = Math.hypot(lens.x - p.x, lens.z - p.z, Math.max(0, lens.y - head))
          assert.ok(clearance >= .62, 'the canopy forced the camera into the player')
        }
        if (frame === 0 || frame === 60) {
          ray.set(eye, lens.clone().sub(eye).normalize())
          ray.far = eye.distanceTo(lens) + .05
          assert.equal(ray.intersectObject(group, true).length, 0, 'wall or awning intersects the camera boom')
        }
      }
      if (!vehicle) {
        p.y += 1.12
        updateCamera(1 / 60, p, { x: 0, z: 0 }, aspect, streets)
        assert.ok(cam.camera.position.y < 2.61, 'jump lifted the lens into the canopy')
      }
    }
  }
})

test('Slow Jam and Blackout loaners sit on the actual curb before entry, on the first tick and after exit', async t => {
  initPlayer()
  t.after(() => { delete globalThis.document })
  globalThis.document = { getElementById: () => null }
  const { initMissions, startMissionById, restoreMissionProgress } = await import('../game/missions.js')
  const { spawnVehicle } = await import('../game/player.js')
  Object.assign(runtime, data)
  for (const name of ['missions', 'dialogue', 'radio', 'field-notes']) runtime[name] = read(name)
  const yards = data.world.districts.find(d => d.id === 'yards')
  const yard = buildDistrict(yards, { data, atlas, graph, materials: new Proxy({}, { get: () => material }) })
  yard.group.updateMatrixWorld(true)
  const collision = new CollisionWorld()
  collision.addAll([...colliders, ...yard.colliders])
  const rides = []
  initMissions({ scene: new THREE.Scene(), vehicles: rides, collision, spawnVehicle, atlas, materials: { alpha: material, actor: material } })

  for (const [id, street] of [['escort', yard.group], ['blackout', group]]) {
    assert.ok(startMissionById(id))
    const [ride] = rides
    const { mesh } = ride
    const checkTires = () => {
      mesh.updateMatrixWorld()
      for (const { wheels, geometry } of mesh.userData.vehicleLods) for (const { pivot, start, end } of wheels) {
        const point = new THREE.Vector3().copy(pivot).applyMatrix4(mesh.matrixWorld)
        const ray = new THREE.Raycaster(point, new THREE.Vector3(0, -1, 0))
        const ground = ray.intersectObject(street, true)[0].point.y
        let bottom = Infinity
        for (let i = start; i < end; i++) {
          point.fromBufferAttribute(geometry.attributes.position, i).applyMatrix4(mesh.matrixWorld)
          bottom = Math.min(bottom, point.y)
        }
        assert.ok(Math.abs(bottom - ground) < .01, id + ' tire at ' + bottom + ' m over a surface at ' + ground + ' m')
      }
    }
    checkTires()
    const { y, groundPitch, groundRoll } = ride
    assert.ok(enterVehicle(ride))
    updatePlayer(1 / 60, { ...gas, throttle: 0, move: { x: 0, y: 0 } }, collision, 0)
    close(ride.y, y)
    close(ride.groundPitch, groundPitch)
    close(ride.groundRoll, groundRoll)
    checkTires()
    assert.ok(exitVehicle(collision))
    checkTires()
    restoreMissionProgress({ completed: [] })
  }
})

test('Slow Jam hands the seated engineer to the sidewalk at the actual Heights drop', async t => {
  initPlayer()
  globalThis.document = { getElementById: () => null }
  t.after(() => { delete globalThis.document })
  const { initMissions, restoreMissionProgress, startMissionById, updateMissions, missionSnapshot } = await import('../game/missions.js')
  const { advanceDialogue, dismissDialogue, queueDialogue } = await import('../game/dialogue.js')
  const { spawnVehicle } = await import('../game/player.js')
  Object.assign(runtime, data)
  for (const name of ['missions', 'dialogue', 'radio', 'field-notes']) runtime[name] = read(name)
  const scene = new THREE.Scene(), rides = []
  initMissions({ scene, vehicles: rides, collision: streets, spawnVehicle, atlas, materials: { alpha: material, actor: material } })
  t.after(dismissDialogue)
  restoreMissionProgress({ completed: ['deal-clock', 'crate-dig', 'set-time', 'cold-boot', 'shootout', 'yard-run'] })
  assert.ok(startMissionById('escort'))
  advanceDialogue()
  advanceDialogue()
  const ride = rides[0], { mesh } = ride
  const [stop] = runtime.missions.missions.find(m => m.id === 'escort').objectives
  assert.ok(enterVehicle(ride))
  function arrive({ x, z }, speed) {
    Object.assign(state.player, { x, z, speed })
    Object.assign(ride, { x, z, speed })
    settleChassis(ride, streets, 0)
    mesh.position.set(x, ride.y, z)
    mesh.rotation.set(ride.groundPitch, ride.yaw, ride.groundRoll, 'YXZ')
    updateMissions(1 / 60)
  }
  arrive(stop.from, 0)
  assert.ok(mesh.getObjectByName('escort-passenger'))
  queueDialogue('m-escort-request', { substitutions: { station: 'FLIP SIDE' } })
  arrive(stop.to, 6)
  assert.ok(missionSnapshot().completed.includes('escort'))
  advanceDialogue()
  advanceDialogue()
  assert.equal(missionSnapshot().offered, 'blackout', 'only the goodbye stands between the drop and the next job')
  assert.ok(mesh.getObjectByName('escort-passenger'), 'stay seated until stationary')
  arrive(stop.to, 0)
  for (let i = 1; i < 36; i++) updateMissions(1 / 60)
  assert.ok(mesh.userData.passengerDoor.angle > 1)
  assert.equal(mesh.getObjectByName('escort-passenger'), undefined)
  const engineer = scene.getObjectByName('leaving-engineer')
  assert.ok(engineer?.visible)
  const landed = engineer.position.clone()
  for (let i = 0; i < 150; i++) updateMissions(1 / 60)
  assert.equal(mesh.userData.passengerDoor.angle, 0)
  assert.ok(engineer.position.distanceTo(landed) > 1, 'an open path away from the door')
  exitVehicle(streets)
})
