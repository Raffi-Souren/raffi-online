import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
globalThis.location = { search: '' }; globalThis.matchMedia = () => ({ matches: false }); globalThis.window = { devicePixelRatio: 1 }; globalThis.screen = { width: 1280, height: 720 }
globalThis.document ||= { getElementById: () => null, querySelector: () => null, addEventListener() {} }
const { state, bus } = await import('../engine/state.js')
const { CollisionWorld } = await import('../engine/physics.js')
const { player } = await import('../game/player.js')
const { initCrashes, updateCrashes, crash, touchPoint, roomFor, beatenCars, corneringLoad, repairBody, soon, crashSnapshot } = await import('../game/crashes.js')
const { isBent, lampsLeft } = await import('../game/crumple-core.js')

const STEP = 1 / 60
let heard = []
for (const name of ['crash', 'wreck-part', 'street-sfx']) bus.on(name, (event) => heard.push([name, event]))
const sounds = (name) => heard.filter(([kind]) => kind === name).map(([, event]) => event)

function street(cars, walls = []) {
  const scene = new THREE.Scene(), vehicles = []
  state.time = 100
  heard = []
  player.vehicle = null
  for (const spec of cars) {
    const mesh = new THREE.Group()
    mesh.name = 'vehicle:' + spec.id
    mesh.position.set(spec.x, 0, spec.z)
    mesh.rotation.y = spec.yaw || 0
    mesh.userData = { width: 1.82, length: 4.5, handling: { mass: spec.mass || 1400 }, gives: true, vx: 0, vz: 0 }
    scene.add(mesh)
    vehicles.push({ id: spec.id, kind: 'car', mesh, x: spec.x, y: 0, z: spec.z, yaw: spec.yaw || 0, speed: 0, lateral: 0, angularVel: 0, damage: 0 })
  }
  const collision = new CollisionWorld()
  for (const wall of walls) collision.add(wall)
  initCrashes({ scene, collision, vehicles })
  return vehicles
}
const run = (seconds) => { for (let t = 0; t < seconds; t += STEP) { state.time += STEP; updateCrashes(STEP) } }
const ram = (hitter, struck, closing, by = 'player') => crash(hitter, struck.mesh, { point: { x: struck.x, z: struck.z - 2.25 }, normal: { x: 0, z: -1 }, closing, by })

test('a hit is found where the two cars touch', () => {
  const car = { x: 0, z: 0, yaw: 0 }, size = { width: 1.82, length: 4.5 }
  const nose = touchPoint(car, { type: 'box', x: 0, z: 3.2, hx: 3, hz: 1, ry: 0 }, size)
  assert.ok(Math.abs(nose.x) < 1e-6 && Math.abs(nose.z - 2.25) < 1e-6, 'flat on the nose')
  const corner = touchPoint(car, { type: 'circle', x: 1.4, z: 2.6, r: .3 }, size)
  assert.ok(corner.x > .8 && corner.z > 2.2, 'a post takes one corner')
  const door = touchPoint(car, { type: 'box', x: 2, z: 0, hx: 1, hz: 4, ry: 0 }, size)
  assert.ok(Math.abs(door.x - .91) < 1e-6 && Math.abs(door.z) < 1e-6)
})

test('both cars wear the crash, the parked one moves, settles and never passes through a wall', () => {
  const [mine, parked] = street([{ id: 'mine', x: 0, z: -4.6 }, { id: 'parked', x: 0, z: 0 }], [{ type: 'box', x: 0, z: 9, hx: 6, hz: 1, ry: 0 }])
  assert.ok(ram(mine, parked, 16))
  assert.ok(isBent(parked.mesh.userData.crumple) && lampsLeft(parked.mesh.userData.crumple, 'rear') < 2)
  assert.ok(parked.damage > .15 && parked.damage < 1)
  assert.equal(sounds('crash')[0].yours, true)
  mine.z = -40; mine.mesh.position.z = -40
  run(4)
  assert.ok(parked.z > 1, 'it was shoved along the street')
  assert.ok(parked.z + 2.25 < 8.05, 'but not into the building')
  assert.deepEqual([parked.mesh.position.x, parked.mesh.position.z, parked.mesh.rotation.y], [parked.x, parked.z, parked.yaw])
  assert.equal(crashSnapshot().sliding, 0)
  assert.deepEqual([parked.mesh.userData.vx, parked.mesh.userData.vz], [0, 0])
})

test('one car shoved into the next passes the blow on', () => {
  const [mine, first, second] = street([{ id: 'mine', x: 0, z: -4.6 }, { id: 'first', x: 0, z: 0 }, { id: 'second', x: 0, z: 5.2 }])
  ram(mine, first, 20)
  run(3)
  const shunt = sounds('crash').find((event) => event.by === 'shunt')
  assert.ok(shunt && shunt.mesh === second.mesh)
  assert.ok(second.z > 5.3 && isBent(second.mesh.userData.crumple))
  assert.ok(second.damage > 0 && second.damage < first.damage)
})

test('leaning on a car is one crash, and a gentle nudge is none', () => {
  const [mine, parked] = street([{ id: 'mine', x: 0, z: -4.6 }, { id: 'parked', x: 0, z: 0 }])
  assert.equal(ram(mine, parked, 1), null)
  assert.ok(ram(mine, parked, 6))
  state.time += .1
  assert.equal(ram(mine, parked, 6), null, 'still the same crash')
  state.time += .5
  assert.ok(ram(mine, parked, 6))
})

test('your own car is pushed and loses its grip for a moment, then the tyres bite', () => {
  const [cop, mine] = street([{ id: 'cop', x: 0, z: -4.6, mass: 1800 }, { id: 'mine', x: 0, z: 0 }])
  player.vehicle = mine
  mine.speed = 14
  mine.handling = mine.mesh.userData.handling
  crash(cop, mine.mesh, { point: { x: .8, z: -2.1 }, normal: { x: .8, z: -.6 }, closing: 9, by: 'police' })
  assert.ok(Math.abs(mine.lateral) > .5 && Math.abs(mine.angularVel) > .1)
  assert.ok(mine.loose > 0 && mine.loose <= 1.1)
  assert.equal(crashSnapshot().sliding, 0, 'you drive your own car: it never slides like an empty one')
  player.vehicle = null
})

test('a shunted parked car sounds its alarm, then gives up', () => {
  const [mine, parked] = street([{ id: 'mine', x: 0, z: -4.6 }, { id: 'parked', x: 0, z: 0 }])
  ram(mine, parked, 12)
  run(3)
  const early = sounds('street-sfx').filter((event) => event.id === 'car-alarm').length
  assert.ok(early >= 4)
  run(6)
  const total = sounds('street-sfx').filter((event) => event.id === 'car-alarm').length
  run(4)
  assert.equal(sounds('street-sfx').filter((event) => event.id === 'car-alarm').length, total)
  assert.equal(crashSnapshot().alarms, 0)
})

test('a sound put off plays once on the game clock', () => {
  street([])
  soon(.5, { id: 'horn', x: 0, z: 0 })
  run(.4)
  assert.equal(sounds('street-sfx').length, 0)
  run(1)
  assert.equal(sounds('street-sfx').length, 1)
})

test('hard cornering throws one cap at a time, and a repair puts everything back', () => {
  const [car] = street([{ id: 'car', x: 0, z: 0 }])
  Object.assign(car, { speed: 18, slip: .8, lateral: 3 })
  for (let t = 0; t < .45; t += STEP) corneringLoad(car, STEP)
  assert.equal(sounds('wreck-part').length, 0, 'a flick is not enough')
  for (let t = 0; t < 1; t += STEP) corneringLoad(car, STEP)
  assert.equal(sounds('wreck-part').length, 1)
  assert.equal(sounds('wreck-part')[0].rolling, true)
  for (let t = 0; t < 40; t += STEP) corneringLoad(car, STEP)
  assert.ok(sounds('wreck-part').length <= 4, 'a car only has four')
  assert.equal(beatenCars().length, 1)
  repairBody(car.mesh)
  assert.equal(beatenCars().length, 0)
})

test('there is no room inside a wall or another car', () => {
  const [a, b] = street([{ id: 'a', x: 0, z: 0 }, { id: 'b', x: 0, z: 12 }], [{ type: 'box', x: 20, z: 0, hx: 1, hz: 6, ry: 0 }])
  const size = { width: 1.82, length: 4.5 }
  assert.equal(roomFor({ x: 0, z: 6, yaw: 0 }, size, [a.mesh]), null)
  assert.equal(roomFor({ x: 0, z: 10, yaw: 0 }, size, [a.mesh]).mesh, b.mesh)
  assert.equal(roomFor({ x: 18.6, z: 0, yaw: 0 }, size, []).wall, true)
})

test('a thrown cap and broken lamp start on the damaged corner even on a rotated car', async () => {
  const { initWreckBits, updateWreckBits } = await import('../engine/wreck-bits.js')
  const { crumple, freshBody, carFrame } = await import('../game/crumple-core.js')
  const scene = new THREE.Scene()
  const car = new THREE.Group()
  car.userData = { width: 2, length: 4 }
  car.position.set(state.player.x, 0, state.player.z)
  initWreckBits(scene)
  const matrix = new THREE.Matrix4()
  let first = 0
  for (const [x, z] of [[1, 2], [-1, -2], [1, -2], [-1, 2]]) {
    car.rotation.y += 1.1
    const pose = { x: car.position.x, z: car.position.z, yaw: car.rotation.y }
    for (const piece of crumple(freshBody(), { x, z }, 16, car.userData)) {
      if (piece.part !== 'bumper') bus.emit('wreck-part', { mesh: car, ...piece, rolling: true, speed: 16 })
    }
    updateWreckBits(0)
    const mesh = scene.getObjectByName('wreck-bits')
    assert.equal(mesh.count - first, 5, 'one cap and four glass fragments')
    for (; first < mesh.count; first++) {
      mesh.getMatrixAt(first, matrix)
      const local = carFrame(pose, matrix.elements[12], matrix.elements[14])
      assert.ok(local.x * x > 0 && local.z * z > 0, 'wrong corner at ' + x + ', ' + z)
    }
  }
})
