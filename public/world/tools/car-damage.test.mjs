import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { addImpactDamage, DAMAGE } from '../game/car-damage-core.js'
import { actorCollisionBodies } from '../engine/actor-collisions.js'

globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1 }
globalThis.screen = { width: 1280, height: 720 }
globalThis.document = { getElementById: () => null }
const { CollisionWorld, stepVehicle } = await import('../engine/physics.js')
const { bus, state } = await import('../engine/state.js')
const { player } = await import('../game/player.js')
const { initCarDamage, carDamageSnapshot, repairCar, updateCarDamage, debugCrashCar } = await import('../game/car-damage.js')
const { feelCarImpact } = await import('../game/feel.js')
const { archetypes } = JSON.parse(readFileSync(new URL('../data/vehicles.json', import.meta.url)))
const coast = { throttle: 0, brake: 0, steer: 0, handbrake: false }
initCarDamage()

function drive(id, speed, yaw = 0) {
  const { handling, silhouette } = archetypes[id]
  state.mode = 'vehicle'
  state.time += 1
  player.vehicle = {
    x: 0, z: 0, yaw, speed, lateral: 0, angularVel: 0, handling, damage: 0,
    mesh: { userData: { ...silhouette, handling } },
  }
  return player.vehicle
}

test('speed, mass, footprint and the exposed face vary the cost of a crash', () => {
  const loss = (id, speed) => addImpactDamage(0, speed, archetypes[id]).added
  const hits = ['compact', 'sedan', 'pickup', 'box-truck', 'bus'].map(id => Math.ceil(1 / loss(id, 16)))
  assert.ok(hits.every((count, i) => !i || count > hits[i - 1]), hits.join(', '))
  const sedan = archetypes.sedan
  const front = loss('sedan', 16)
  assert.ok(addImpactDamage(0, 16, { ...sedan, handling: archetypes.van.handling }).added < front)
  assert.ok(addImpactDamage(0, 16, { ...sedan, silhouette: archetypes.van.silhouette }).added < front)
  assert.ok(addImpactDamage(0, 16, sedan, 0).added > front)
  assert.ok(addImpactDamage(0, 16, sedan, -1).added < front)
  assert.equal(loss('compact', 5), 0)
  assert.ok(loss('compact', 8) < .03)
  assert.ok(loss('sedan', 19) < loss('sedan', 25) && loss('sedan', 25) < loss('sedan', 31))
  assert.ok(loss('track-coupe', 43) <= DAMAGE.maxPerHit && DAMAGE.maxPerHit < 1)
})

test('at road speed glancing contact keeps momentum and a square hit damages the car', () => {
  const world = new CollisionWorld()
  world.add({ type: 'box', x: 0, z: 2.71, hx: 50, hz: 1 })
  for (const hz of [30, 60, 120]) {
    const glance = drive('sedan', 24, 1.44)
    stepVehicle(glance, glance.handling, coast, 1 / hz, world)
    feelCarImpact(glance.lastImpact)
    assert.ok(glance.lastImpact > 2 && glance.lastImpact < 5 && glance.speed > 22)
    assert.equal(glance.damage, 0)
    const headOn = drive('sedan', 24)
    stepVehicle(headOn, headOn.handling, coast, 1 / hz, world)
    feelCarImpact(headOn.lastImpact)
    assert.ok(headOn.damage > .48 && headOn.damage < .51)
    assert.equal(headOn.speed, 0)
    assert.equal(carDamageSnapshot().lastImpact.face, 1)
  }
})

test('hitting a compact is easier on the nose than a truck or a wall, including front probe contacts', () => {
  const loss = id => {
    const v = drive('sedan', 16)
    const { silhouette, handling } = archetypes[id]
    const other = {
      visible: true, userData: { ...silhouette, handling },
      position: { x: 0, y: 0, z: (v.mesh.userData.length + silhouette.length) / 2 + .02 },
    }
    const bodies = actorCollisionBodies([other], 0, 0)
    stepVehicle(v, v.handling, coast, 1 / 60, new CollisionWorld(), bodies)
    feelCarImpact(v.lastImpact)
    assert.equal(carDamageSnapshot().lastImpact.struckMass, handling.mass)
    assert.ok(v.lastImpact > 15 && v.stuckFrames === 1)
    return v.damage
  }
  const compact = loss('compact'), truck = loss('box-truck')
  assert.ok(compact > 0 && compact < truck && truck < addImpactDamage(0, 16).added)
})

test('sustained contact costs once, separating permits a second hit and a repaint resets the latch', () => {
  const v = drive('sedan', 0)
  const collide = frames => {
    state.time += .5
    v.stuckFrames = frames
    bus.emit('impact', { kind: 'car', speed: 16 })
    updateCarDamage(1 / 60)
  }
  collide(1)
  const first = v.damage
  assert.ok(first > 0)
  collide(31)
  collide(61)
  assert.equal(v.damage, first)
  v.stuckFrames = 0
  updateCarDamage(1 / 60)
  collide(1)
  assert.equal(v.damage, 2 * first)
  assert.ok(repairCar())
  assert.equal(carDamageSnapshot().lastImpact, null)
  assert.equal(v.damage, 0)
  collide(1)
  assert.equal(v.damage, first)
})

test('the tourer still smokes and eventually coasts to a stop, boards and scooters take no damage', () => {
  drive('grand-tourer', 0)
  const stages = Array.from({ length: 5 }, () => debugCrashCar(16).stage)
  assert.ok(stages.includes('smoking') && stages.includes('burning'))
  assert.equal(stages.at(-1), 'wrecked')
  for (const kind of ['skateboard', 'scooter']) {
    const v = drive(kind, 0)
    v.kind = kind
    assert.equal(debugCrashCar(30).damage, 0)
  }
})
