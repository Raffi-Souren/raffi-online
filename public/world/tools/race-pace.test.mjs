import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import { integrateCar } from '../engine/handling-core.js'
import { streetCourse, streetEvent, streetGrid, startStreet, stepStreet } from '../game/street-race-core.js'
import { trafficBodiesOverlap } from '../game/traffic-core.js'

globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1, addEventListener() {} }
const { buildRoadGraph } = await import('../gen/roads.js')
const read = name => JSON.parse(fs.readFileSync(new URL('../data/' + name + '.json', import.meta.url)))
const world = read('world')
const graph = buildRoadGraph(world)
const traffic = read('traffic')
const handling = read('vehicles').archetypes['grand-tourer'].handling

// Four seconds of gas stays on the opening straight on every route.
// Use the actual stock car's acceleration and gear changes, without NOS.
for (const route of world.sideActivities.streetRaces) {
  for (const build of [streetCourse, streetEvent]) {
    const course = build(graph, traffic, route)
    test(course.name + ' keeps the ' + (course.cars || 2) + '-car field in contention at launch', () => {
      const grid = streetGrid(course, () => true)
      const run = startStreet(course, grid)
      const car = { ...grid.player, speed: 0, angularVel: 0, lateral: 0 }
      const dt = 1 / 60
      for (let tick = 0; tick < 4 * 60; tick++) {
        Object.assign(car, integrateCar(car, handling, { throttle: 1, brake: 0, steer: 0 }, dt))
        car.x += car.dx
        car.z += car.dz
        stepStreet(run, car, dt, pose => trafficBodiesOverlap(pose, car, .1) && { racer: true, speed: car.speed })
      }
      const lead = run.distance - run.rival.distance
      assert.ok(lead < 33, 'stock car already leads the named rival by ' + lead.toFixed(1) + ' m')
      for (const rival of run.rivals) {
        const minimum = course.id === 'expressway' ? 32 : 24
        assert.ok(rival.speed >= minimum, 'rival only reached ' + rival.speed.toFixed(1) + ' m/s')
      }
    })
  }
}
