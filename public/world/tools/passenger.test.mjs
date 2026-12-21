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
