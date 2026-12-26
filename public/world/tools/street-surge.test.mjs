import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import { integrateCar } from '../engine/handling-core.js'
import { streetCourse, streetEvent, streetGrid, streetPose, startStreet, stepStreet } from '../game/street-race-core.js'
import { trafficBodiesOverlap } from '../game/traffic-core.js'

globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1, addEventListener() {} }
const { buildRoadGraph } = await import('../gen/roads.js')
const read = name => JSON.parse(fs.readFileSync(new URL('../data/' + name + '.json', import.meta.url)))
const world = read('world')
const graph = buildRoadGraph(world)
const traffic = read('traffic')
const gt = Object.freeze(read('vehicles').archetypes['grand-tourer'].handling)
const dt = 1 / 60
const gas = { throttle: 1, brake: 0, steer: 0 }

function accelerate(raceProtection, boosting = false) {
  const v = { yaw: 0, angularVel: 0, speed: 0, lateral: 0, raceProtection, boosting }
  for (let i = 0; i < 7 * 60; i++) Object.assign(v, integrateCar(v, gt, gas, dt))
  return v
}

test('the race tune pulls through fifth and keeps steering authority at speed', () => {
  const stock = accelerate(false), race = accelerate(true)
  assert.ok(stock.speed > 43 && stock.speed < 44)
  assert.ok(race.speed > 50 && race.speed < 53)
  assert.ok(accelerate(true, true).speed > 61)
  const input = { ...gas, throttle: 0, steer: .7 }
  const coast = raceProtection => integrateCar({ ...stock, raceProtection }, gt, input, dt)
  assert.ok(coast(true).angularVel > coast(false).angularVel * 1.2)
  const brake = raceProtection => integrateCar({ ...stock, raceProtection, brakePressure: 1 }, gt,
    { ...gas, throttle: 0, brake: 1 }, dt)
  assert.ok(brake(true).speed < brake(false).speed)
})

for (const route of world.sideActivities.streetRaces) {
  for (const build of [streetCourse, streetEvent]) {
    const c = build(graph, traffic, route)
    test(c.id + ' ' + (c.cars || 2) + ' cars — stay on a racing GT through the first shifts', () => {
      const grid = streetGrid(c, () => true)
      const run = startStreet(c, grid)
      const car = { ...grid.player, speed: 0, angularVel: 0, lateral: 0, raceProtection: true }
      for (let i = 0; i < 240; i++) {
        Object.assign(car, integrateCar(car, gt, gas, dt))
        car.x += car.dx
        car.z += car.dz
        stepStreet(run, car, dt, p => trafficBodiesOverlap(p, car, .1) && { racer: true, speed: car.speed })
      }
      assert.ok(run.rival.speed > 39, 'leader ' + run.rival.speed)
      assert.ok(run.distance - run.rival.distance < 25, 'gap ' + (run.distance - run.rival.distance))
      for (const r of run.rivals) assert.ok(r.speed > 34, 'field ' + r.speed)
    })
  }
}

test('a fast rival sees a parked car soon enough to pass without stopping', () => {
  const c = streetCourse(graph, traffic, world.sideActivities.streetRaces[0])
  const grid = streetGrid(c, () => true)
  const run = startStreet(c, grid)
  const r = run.rival
  r.speed = 42
  const parked = streetPose(c, r.distance + 39, r.offset)
  for (let i = 1; i <= 85; i++) {
    const car = { ...streetPose(c, c.grid + i * dt * 48, 3.6), speed: 48 }
    stepStreet(run, car, dt, p => trafficBodiesOverlap(p, parked, .1) && { speed: 0 })
    assert.ok(r.speed > 25, 'stalled into traffic')
    assert.ok(!trafficBodiesOverlap(r, parked))
  }
  assert.ok(r.distance > c.grid + 44)
})

test('bumper contact from behind lets the lead car pull clear without crossing a solid', () => {
  const c = streetCourse(graph, traffic, world.sideActivities.streetRaces[0])
  const run = startStreet(c, streetGrid(c, () => true))
  const car = { ...streetPose(c, c.grid - 4.51), speed: 0, pedal: 1 }
  Object.assign(run, { x: car.x, z: car.z })
  const r = run.rival
  for (let i = 0; i < 60; i++) {
    stepStreet(run, car, dt, (p, index, clearance = .1) => trafficBodiesOverlap(p, car, clearance) && { racer: true, speed: 0 })
    assert.ok(!trafficBodiesOverlap(r, car, 0))
  }
  assert.ok(r.distance > c.grid + 4, 'both cars stuck nose to tail')
})
