import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { createFixedClock } from '../engine/fixed-step.js'

globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1 }
const { CollisionWorld, stepVehicle } = await import('../engine/physics.js')
const h = JSON.parse(readFileSync(new URL('../data/vehicles.json', import.meta.url))).archetypes.skateboard.handling
const world = new CollisionWorld()
const board = (speed = 8) => ({ kind: 'skateboard', x: 0, z: 0, yaw: 0, speed, lateral: 0, angularVel: 0, lean: 0 })
const degrees = angle => angle * 180 / Math.PI
function ride(v, steer, ticks, handbrake = false) {
  const input = { throttle: 0, brake: 0, steer, handbrake }
  for (let i = 0; i < ticks; i++) stepVehicle(v, h, input, 1 / 60, world)
}

test('a tenth-second correction builds lean and changes the line by about ten degrees', () => {
  const v = board()
  ride(v, 1, 1)
  assert.ok(v.lean < 0 && v.lean > -.04, 'full lean on the first step')
  ride(v, 1, 5)
  assert.ok(v.lean < -.07 && v.lean > -.24)
  ride(v, 0, 30)
  assert.ok(degrees(v.yaw) > 7 && degrees(v.yaw) < 13)
  assert.ok(Math.abs(v.lean) < .003)
})

test('cruising turns track the trucks, open up at speed and settle on release', () => {
  let last = Infinity
  for (const speed of [4, 8, 11.5, 14.5]) {
    const v = board(speed)
    ride(v, 1, 60)
    const turn = degrees(v.yaw)
    assert.ok(turn < last && turn > 80 && turn < 165, String(turn))
    last = turn
    assert.ok(Math.abs(v.lateral) < .05 * v.speed && v.speed < speed)
    assert.ok(v.lean > -.32 && v.lean < -.12)
    ride(v, 0, 30)
    assert.ok(degrees(v.yaw) - turn < 8, 'kept turning on release')
  }
})

test('both edges change direction promptly and trace mirrored S turns at every display rate', () => {
  function line(edge, hz) {
    const clock = createFixedClock(), v = board()
    let tick = 0
    for (let frame = 0; frame < 2 * hz; frame++) clock.advance(1 / hz, () => {
      ride(v, tick < 36 ? edge : tick < 72 ? -edge : 0, 1)
      if (++tick === 40) assert.ok(v.angularVel * edge < 0)
    })
    assert.equal(tick, 120)
    return [edge * v.x, v.z, edge * v.yaw, v.speed]
  }
  const baseline = line(1, 60)
  assert.ok(baseline[0] > 4)
  for (const hz of [30, 60, 120]) for (const edge of [1, -1]) assert.deepEqual(line(edge, hz), baseline)
})

test('steering needs rolling wheels, reverses with travel and leaves the tail slide to a powerslide', () => {
  const parked = board(0), back = board(-2), slide = board(), carve = board()
  for (const v of [parked, back, slide, carve]) ride(v, 1, 12, v === slide)
  assert.equal(parked.yaw, 0)
  assert.ok(back.yaw < 0 && back.lean < 0)
  assert.ok(slide.powerslide && slide.speed < carve.speed && Math.abs(slide.lateral) > 1)
  assert.ok(!carve.powerslide && Math.abs(carve.lateral) < .4)
})

test('leaving a turn for air carries the line but does not restart the turn on landing', () => {
  const v = board()
  ride(v, 1, 30)
  const heading = v.yaw
  for (let i = 0; i < 25; i++) stepVehicle(v, h, { throttle: 0, brake: 0, steer: -1, boardAirborne: true }, 1 / 60, world)
  assert.equal(v.yaw, heading)
  ride(v, 0, 10)
  assert.equal(v.yaw, heading)
  assert.equal(v.lean, 0)
})
