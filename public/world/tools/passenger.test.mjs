import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import * as THREE from 'three'

globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1 }
globalThis.screen = { width: 390, height: 844 }
const { makePed } = await import('../gen/peds.js')
const { makeVehicle } = await import('../gen/vehicles.js')
const { updatePassenger, clearPassenger } = await import('../game/passenger.js')
const vehicles = JSON.parse(fs.readFileSync(new URL('../data/vehicles.json', import.meta.url)))
const npcs = JSON.parse(fs.readFileSync(new URL('../data/npcs.json', import.meta.url)))
const { data } = await import('../engine/state.js')
data.npcs = npcs
const atlas = { uv: () => ({ u0: 0, v0: 0, u1: 1, v1: 1 }), uvAt: (_, u, v) => [u, v] }
const material = new THREE.MeshStandardMaterial({ vertexColors: true })

function pickup(id) {
  const scene = new THREE.Scene()
  const person = makePed(npcs, 'suit', 'escort-passenger', material, atlas, {})
  const mesh = makeVehicle(vehicles, id, 'escort', material, atlas, {})
  const ride = { mesh }
  const deps = { scene, vehicles: [ride] }
  scene.add(mesh, person)
  const run = { escortBoarded: true, escort: { from: { x: 540, z: 20 } }, escortCar: { id: mesh.id } }
  updatePassenger(person, run, ride, deps)
  return { person, mesh, run, ride, deps, rider: mesh.getObjectByName('escort-passenger') }
}

test('The seated suit stays on the passenger side and inside every car, even during a turn on a slope', () => {
  for (const [id, model] of Object.entries(vehicles.archetypes)) {
    if ((model.kind || 'car') !== 'car') continue
    const { person, mesh, ride, run, deps, rider } = pickup(id)
    assert.equal(person.parent, null, 'no standing actor left in the street')
    const { bodyMatrix, driverSeat: seat, width } = mesh.userData
    rider.updateMatrix()
    const box = rider.geometry.boundingBox.clone().applyMatrix4(rider.matrix)
    assert.ok(box.max.y < seat.roof - .05 && box.min.y > .20, id + ' clears roof and road')
    assert.ok(box.min.z > seat.cabRear && box.max.z < seat.cabFront, id + ' fits cabin length')
    assert.ok(box.max.x < 0 && box.min.x > -.465 * width, id + ' fits between door and console')
    mesh.position.set(137, .4, -83)
    mesh.rotation.set(.12, 1.56, -.023)
    bodyMatrix.makeRotationFromEuler(new THREE.Euler(-.035, 0, .09)).setPosition(0, .028, 0)
    updatePassenger(person, run, ride, deps)
    const target = new THREE.Vector3(-seat.x, seat.y, seat.z).applyMatrix4(bodyMatrix)
    assert.ok(rider.getWorldPosition(new THREE.Vector3()).distanceTo(mesh.localToWorld(target)) < 1e-6, id)
    assert.ok(rider.quaternion.angleTo(new THREE.Quaternion().setFromRotationMatrix(bodyMatrix)) < 1e-6)
    clearPassenger(person)
    assert.equal(rider.parent, null)
  }
})

test('Parking and changing cars leaves one passenger in the original ride until the valet removes it', () => {
  const { person, mesh, run, deps, rider } = pickup('compact')
  let disposed = 0
  rider.geometry.addEventListener('dispose', () => disposed++)
  run.escortWaiting = true
  updatePassenger(person, run, null, deps)
  updatePassenger(person, run, { mesh: new THREE.Group() }, deps)
  assert.equal(rider.parent, mesh)
  assert.equal(person.parent, null)
  run.escortBoarded = false
  run.escortCar = null
  deps.vehicles.length = 0
  updatePassenger(person, run, null, deps)
  assert.equal(rider.parent, null)
  assert.equal(disposed, 1)
  assert.equal(person.parent, deps.scene)
  assert.deepEqual(person.position.toArray(), [540, 0, 20])
  clearPassenger(person)
  assert.equal(disposed, 1)
})

test('a drive-through keeps the engineer in the original ride until a safe stop, then leaves one walker', async () => {
  const { beginDropOff } = await import('../game/passenger.js')
  const { CollisionWorld } = await import('../engine/physics.js')
  const { person, mesh, ride, rider, deps } = pickup('compact')
  const world = deps.collision = new CollisionWorld()
  ride.speed = 18
  mesh.position.set(-450, .22, -190)
  world.add({ type: 'ramp', x: -450, z: -190, w: 12, h: 0, d: 12, baseHeight: .22 })
  const exit = beginDropOff(person, ride, deps)
  const step = n => { for (let i = 0; i < n; i++) assert.ok(exit.update(1 / 60)) }
  step(60)
  assert.equal(rider.parent, mesh)
  assert.equal(mesh.userData.passengerDoor.angle, 0)
  ride.speed = 0
  const parked = new THREE.Object3D()
  parked.position.set(-452, .22, -190)
  parked.userData = { width: 1.8, length: 4.4 }
  deps.scene.add(parked)
  step(60)
  assert.equal(rider.parent, mesh, 'a car beside the door blocks the exit')
  parked.removeFromParent()
  step(23)
  assert.ok(mesh.userData.passengerDoor.angle > 1.2)
  step(60)
  assert.equal(rider.parent, null)
  assert.equal(mesh.userData.passengerDoor.angle, 0)
  const walker = deps.scene.getObjectByName('leaving-engineer')
  assert.ok(walker.position.x < mesh.position.x - mesh.userData.width / 2)
  assert.ok(Math.abs(walker.position.y - .22) < .01, 'standing on the raised paving')
  const landed = walker.position.clone()
  step(90)
  assert.ok(walker.position.distanceTo(landed) > 1.6, 'walks away from the door')
  let done = false
  for (let i = 0; i < 180 && !done; i++) done = !exit.update(1 / 60)
  assert.ok(done, 'the presentation finishes without another job')
  exit.dispose()
  assert.deepEqual(deps.scene.children, [mesh])
})

test('a reset can release either a passing or departing engineer without leaving an open door', async () => {
  const { beginDropOff } = await import('../game/passenger.js')
  const { CollisionWorld } = await import('../engine/physics.js')
  for (const speed of [0, 13]) {
    const { person, mesh, ride, deps } = pickup('compact')
    ride.speed = speed
    deps.collision = new CollisionWorld()
    let disposed = 0
    person.geometry.addEventListener('dispose', () => disposed++)
    const exit = beginDropOff(person, ride, deps)
    for (let i = 0; i < 25; i++) exit.update(1 / 60)
    exit.dispose()
    assert.equal(disposed, 1)
    assert.equal(mesh.userData.passengerDoor.angle, 0)
    assert.equal(mesh.getObjectByName('escort-passenger'), undefined)
    assert.deepEqual(deps.scene.children, [mesh])
  }
})

test('no stop never strands a passenger in the car after the presentation window', async () => {
  const { beginDropOff } = await import('../game/passenger.js')
  const { CollisionWorld } = await import('../engine/physics.js')
  const { person, mesh, ride, deps } = pickup('compact')
  ride.speed = -8
  deps.collision = new CollisionWorld()
  const exit = beginDropOff(person, ride, deps)
  assert.equal(exit.update(0), true)
  for (let i = 0; i < 11 * 60; i++) assert.ok(exit.update(1 / 60))
  for (let i = 0; i < 60; i++) exit.update(1 / 60)
  assert.equal(exit.update(1 / 60), false)
  exit.dispose()
  assert.equal(mesh.userData.passengerDoor.angle, 0)
  assert.equal(mesh.getObjectByName('escort-passenger'), undefined)
  assert.equal(deps.scene.getObjectByName('leaving-engineer'), undefined)
})
