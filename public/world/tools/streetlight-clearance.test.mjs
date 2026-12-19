import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1 }
const { CollisionWorld, stepVehicle } = await import('../engine/physics.js')
const read = name => JSON.parse(readFileSync(new URL('../data/' + name + '.json', import.meta.url)))
const sedan = read('vehicles').archetypes.sedan
const shop = read('world').landmarks.find(l => l.id === 'record-store')
const tag = shop.frontage.lamps[0].type || 'streetlight-heritage'
const lamp = { ...shop.frontage.lamps[0], tag, ...read('props').props[tag].collide }
const gas = { throttle: 1, brake: 0, serviceBrake: true, steer: 0 }
const car = (x, z, yaw = -Math.PI / 2) => ({
  driven: true, x, z, yaw, speed: 0, lateral: 0, angularVel: 0, mesh: { userData: sedan.silhouette },
})

function drive(v, ctl, hz, seconds, obstacle = lamp) {
  const world = new CollisionWorld()
  world.add(obstacle)
  for (let i = 0; i < hz * seconds; i++) {
    const { x, z, speed, lateral } = v
    stepVehicle(v, sedan.handling, ctl, 1 / hz, world)
    if (obstacle.type === 'circle') {
      assert.ok(Math.hypot(v.x - obstacle.x, v.z - obstacle.z) >= 1.7 + obstacle.r - 1e-6)
    }
    assert.ok(Math.hypot(v.x - x, v.z - z) <= (Math.hypot(speed, lateral) + .5) / hz, 'no sudden hop')
  }
}

test('holding gas west on Bedford slides the sedan past the record shop lamp', () => {
  for (const hz of [30, 60, 120]) {
    for (const offset of [0, .4, -.4]) {
      const v = car(-64, lamp.z + offset)
      drive(v, gas, hz, 4)
      assert.ok(v.x < lamp.x - 3 && v.speed > 2, `${hz} Hz, offset ${offset}`)
      if (offset) assert.equal(Math.sign(v.z - lamp.z), Math.sign(offset))
    }
  }
})

test('steering chooses a side from a dead stop, in forward or reverse', () => {
  for (const reverse of [false, true]) {
    for (const steer of [-1, 1]) {
      const v = car(lamp.x + 2, lamp.z, reverse ? Math.PI / 2 : -Math.PI / 2)
      const pedal = reverse ? { ...gas, throttle: 0, brake: 1 } : gas
      drive(v, { ...pedal, steer }, 60, .5)
      assert.ok((v.z - lamp.z) * steer * (reverse ? -1 : 1) > .2)
      drive(v, pedal, 60, 3)
      assert.ok(v.x < lamp.x - 2)
    }
  }
})

test('resting against the lamp cannot move a coasting or braked car', () => {
  const coast = { ...gas, throttle: 0 }
  for (const ctl of [coast, { ...gas, handbrake: true }, { ...coast, brake: 1 }]) {
    const v = car(lamp.x + 2, lamp.z)
    v.brakeHold = true
    drive(v, ctl, 60, 2)
    assert.ok(Math.hypot(v.x - lamp.x - 2, v.z - lamp.z) < .001)
  }
})

test('bollards stop the car and a slide cannot push through the wall beside the lamp', () => {
  const v = car(lamp.x + 2, lamp.z)
  drive(v, gas, 60, 2, { ...lamp, tag: 'bollard' })
  assert.ok(Math.hypot(v.x - lamp.x - 2, v.z - lamp.z) < .001)

  const world = new CollisionWorld()
  world.add(lamp)
  world.add({ type: 'box', x: lamp.x, z: lamp.z + 2.7, hx: 8, hz: .5 })
  for (let i = 0; i < 180; i++) {
    stepVehicle(v, sedan.handling, gas, 1 / 60, world)
    assert.ok(v.z <= lamp.z + .501 && v.x >= lamp.x + 1.93)
  }
})
