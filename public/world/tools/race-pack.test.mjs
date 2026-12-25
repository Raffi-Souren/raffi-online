import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import * as THREE from 'three'
import { integrateCar } from '../engine/handling-core.js'
import { createFixedClock } from '../engine/fixed-step.js'
import { actorCollisionBodies } from '../engine/actor-collisions.js'
import { trafficBodiesOverlap } from '../game/traffic-core.js'
import { streetEvent, streetGrid, streetPose, startStreet, stepStreet, settleStreet } from '../game/street-race-core.js'

globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1, addEventListener() {} }
const { data } = await import('../engine/state.js')
const { CollisionWorld } = await import('../engine/physics.js')
const { createActorBatcher } = await import('../engine/actor-batching.js')
const { buildWorld } = await import('../gen/world.js')
const { initStreetRaces } = await import('../game/street-race.js')
const { spawnVehicle, player } = await import('../game/player.js')
const { setWaypoint, getWaypoint } = await import('../game/hud.js')
const { walletCash } = await import('../game/life.js')
for (const name of ['world', 'props', 'blocks', 'traffic', 'vehicles', 'life', 'npcs', 'radio', 'tapes', 'missions']) {
  data[name] = JSON.parse(fs.readFileSync(new URL('../data/' + name + '.json', import.meta.url)))
}
const atlas = { uv: () => [0, 0, 1, 1], uvAt: (_rect, u, v) => [u, v], shopCount: 8 }
const city = buildWorld({ data, atlas, scene: new THREE.Scene(), materials: {}, grade: 'dusk' })
const collision = new CollisionWorld()
collision.addAll(city.collision)
const courses = data.world.sideActivities.streetRaces.map(spec => streetEvent(city.graph, data.traffic, spec))
const dt = 1 / 60

test('the grid fills clear spaces around traffic or declines before starting', () => {
  assert.deepEqual(courses.map(c => [c.cars, c.laps]), [[3, 1], [5, 2], [5, 1]])
  for (const c of courses) {
    const blocked = streetPose(c, c.grid + 8, 0)
    const grid = streetGrid(c, pose => !trafficBodiesOverlap(pose, blocked))
    assert.equal(grid.rivals.length + 1, c.cars)
    const placed = [grid.player, ...grid.rivals]
    for (let i = 0; i < placed.length; i++) {
      for (const other of [...placed.slice(i + 1), blocked]) assert.ok(!trafficBodiesOverlap(placed[i], other))
    }
    assert.equal(streetGrid(c, (_pose, opponent) => !opponent), null)
  }
})

test('the stock starter can leave every grid at full throttle without an immediate cut-off', () => {
  for (const c of courses) {
    const grid = streetGrid(c, () => true)
    const run = startStreet(c, grid)
    const car = { ...grid.player, speed: 0, angularVel: 0, lateral: 0 }
    for (let tick = 0; tick < 120; tick++) {
      Object.assign(car, integrateCar(car, data.vehicles.archetypes['grand-tourer'].handling,
        { throttle: 1, brake: 0, steer: 0 }, dt))
      car.x += car.dx
      car.z += car.dz
      stepStreet(run, car, dt, pose => trafficBodiesOverlap(pose, car, .1))
      for (const rival of run.rivals) assert.ok(!trafficBodiesOverlap(car, rival, .1), c.id)
    }
    assert.equal(run.place, 1)
  }
})

test('Waterfront returns to the exact same line, keeping a live lap and another set of gold gates', () => {
  const c = courses[1]
  assert.equal(c.gates.length, 18)
  assert.equal(c.goldTotal, 6)
  const half = c.gates[8]
  assert.equal(half.turn, 'straight')
  assert.equal(c.gates.at(-1).turn, 'finish')
  assert.equal(half.x, c.gates.at(-1).x)
  assert.equal(half.z, c.gates.at(-1).z)
  for (let d = c.grid; d < half.distance; d += 7) {
    const a = streetPose(c, d), b = streetPose(c, d + c.length / 2)
    assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < .001)
  }
})

// Isolate race order from the player's steering. Feed positions through the same
// timing beams and make each opponent negotiate the other cars on the road.
function drive(c, speed, hz) {
  const grid = streetGrid(c, () => true)
  const run = startStreet(c, grid), clock = createFixedClock()
  let at = c.grid
  for (let frame = 0; frame < c.limit * hz && run.stage !== 'finish'; frame++) {
    clock.advance(1 / hz, step => {
      at += speed * step
      stepStreet(run, { ...streetPose(c, at, 3.6), speed }, step)
      for (let i = 0; i < run.rivals.length; i++) {
        const rival = run.rivals[i]
        for (let j = 0; j < i; j++) {
          assert.ok(!trafficBodiesOverlap(rival, run.rivals[j], 0), 'rivals overlapped in ' + c.id)
        }
      }
      if (run.stage !== 'finish') assert.equal(settleStreet(run, null), null)
      return run.stage !== 'finish'
    })
  }
  assert.equal(run.stage, 'finish', c.id)
  return run
}

test('every rival can finish a pack race and placement follows all drivers at 30, 60 and 120 Hz', () => {
  for (const c of courses) {
    const lose = drive(c, 10, 60)
    assert.equal(lose.place, c.cars)
    for (const r of lose.rivals) assert.equal(r.splits.length, c.gates.length)
    assert.ok(settleStreet(lose, null).cash < c.prize)
    const win = drive(c, 35, 60)
    assert.equal(win.place, 1)
    assert.equal(settleStreet(win, null).cash, c.prize)
    assert.equal(settleStreet(win, null), null)
    for (const hz of [30, 120]) {
      const other = drive(c, 35, hz)
      assert.deepEqual(other.splits, win.splits)
      assert.deepEqual(other.rivals, win.rivals)
    }
  }
})

function live(t) {
  const scene = new THREE.Scene(), hud = { dataset: {}, setAttribute() {}, toggleAttribute() {} }
  const materials = { actor: new THREE.MeshStandardMaterial() }
  const car = spawnVehicle(scene, materials, atlas, 'grand-tourer', 0, 0, 0, 'crib')
  car.id = 'crib-car'
  const old = player.vehicle
  const stores = new Map()
  const saved = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: k => stores.get(k), setItem: (k, v) => stores.set(k, v) } })
  globalThis.document = { getElementById: () => null }
  let race
  const init = () => initStreetRaces({
    scene, graph: city.graph, vehicles: [car], materials, atlas, collision,
    available: () => true, reset: () => race.clear(),
    mount(v, pose) { player.vehicle = v; Object.assign(v, pose, { speed: 0, pedal: 0 }); car.mesh.position.set(v.x, 0, v.z) },
    title: {}, hint: {}, clock: {}, split: {}, hud,
  })
  race = init()
  t.after(() => {
    race.clear()
    player.vehicle = old
    delete globalThis.document
    if (saved) Object.defineProperty(globalThis, 'localStorage', saved)
    else delete globalThis.localStorage
  })
  return { scene, hud, car, stores, race, init }
}

test('the live pack stages solid cars, restores navigation and keeps distinct records through a retry and reload', t => {
  const { scene, hud, car, stores, race, init } = live(t)
  const batcher = createActorBatcher(scene)
  t.after(() => batcher.dispose())
  const baseline = { ...batcher.update() }
  const events = race.events()
  for (const [i, c] of courses.entries()) {
    const event = events[i]
    const pin = i === 0 ? event.at : { x: 9, z: 550 }
    setWaypoint(pin, event.name, 'map')
    const before = walletCash()
    assert.equal(event.start(), true)
    assert.equal(race.rivalCars().length, c.cars - 1)
    const drawn = batcher.update()
    assert.equal(drawn.nearVehicles, baseline.nearVehicles + c.cars - 1)
    assert.equal(drawn.batches, baseline.batches + 1)
    assert.ok(drawn.triangles - baseline.triangles < 17000)
    assert.equal(actorCollisionBodies(scene.children, car.x, car.z, car.mesh, 100).length, c.cars - 1)
    assert.equal(new Set(race.rivalCars().map(v => v.mesh.userData.paint[0])).size, c.cars - 1)
    race.rivalCars().at(-1).mesh.userData.struck({ push: { x: 4, z: 4 }, spin: 1 }, car, 'player')
    assert.ok(race.snapshot().rivals.at(-1).twist > 0)
    assert.equal(race.snapshot().rival.twist, 0)
    race.retry()
    assert.equal(race.snapshot().rivals.at(-1).twist, 0)
    assert.equal(race.snapshot().cars, c.cars)
    for (let d = c.grid; d <= c.finish + .7; d += .6) {
      Object.assign(car, streetPose(c, d, 3.6), { speed: 36 })
      car.mesh.position.set(car.x, 0, car.z)
      car.mesh.rotation.y = car.yaw
      race.update(dt)
      if (c.laps > 1 && Math.abs(d - c.gates[8].distance - 1) < .4) {
        assert.equal(hud.dataset.lap, '2')
        assert.equal(hud.dataset.stage, 'racing')
        assert.equal(walletCash(), before)
      }
    }
    assert.equal(hud.dataset.stage, 'finish')
    assert.equal(hud.dataset.place, '1')
    assert.equal(race.rivalCars().length, 0)
    assert.equal(batcher.update().visible, baseline.visible)
    assert.equal(actorCollisionBodies(scene.children, car.x, car.z, car.mesh, 5000).length, 0)
    assert.equal(getWaypoint()?.x, i ? pin.x : undefined)
    race.update(dt)
    assert.equal(walletCash(), before + event.prize + 3 * Math.min(3, race.snapshot().rubs))
    race.clear()
    assert.equal(hud.dataset.cars, undefined)
  }
  assert.equal([...stores.keys()].filter(key => key.startsWith('raffi-world:street-race:v1:pack:')).length, 3)
  const again = init()
  assert.ok(again.unlocked())
  assert.ok(again.events().every(event => event.best && event.won))
  assert.ok(again.list().every(duel => !duel.best && duel.won))
})
