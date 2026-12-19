import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import * as THREE from 'three'
import { createFixedClock } from '../engine/fixed-step.js'
import { trafficBodiesOverlap } from '../game/traffic-core.js'
import {
  readStreetRecord, settleStreet, startStreet, stepStreet, streetCourse,
  streetCue, streetGrid, streetPose,
} from '../game/street-race-core.js'

globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1, addEventListener() {} }
globalThis.screen = { width: 390, height: 844 }
const { data } = await import('../engine/state.js')
const { CollisionWorld, resolveCircle, stepVehicle } = await import('../engine/physics.js')
const { buildWorld } = await import('../gen/world.js')
const { makeVehicle } = await import('../gen/vehicles.js')
const { streetBeacon } = await import('../game/street-race.js')
for (const name of ['world', 'props', 'blocks', 'traffic', 'vehicles', 'life', 'npcs', 'radio', 'tapes', 'missions']) {
  data[name] = JSON.parse(fs.readFileSync(new URL('../data/' + name + '.json', import.meta.url)))
}
const atlas = { uv: () => [0, 0, 1, 1], uvAt: (_rect, u, v) => [u, v], shopCount: 8 }
const city = buildWorld({ data, atlas, scene: new THREE.Scene(), materials: {}, grade: 'dusk' })
const collision = new CollisionWorld()
collision.addAll(city.collision)
const courses = data.world.sideActivities.streetRaces.map(spec => streetCourse(city.graph, data.traffic, spec))
const [sprint] = courses
const grid = streetGrid(sprint, () => true)
const dt = 1 / 60

test('three connected street races have clear lanes, real turns and a single unlit gate batch', () => {
  assert.deepEqual(courses.map(c => c.id), ['heights', 'waterfront', 'expressway'])
  assert.equal(streetCourse(city.graph, data.traffic, { nodes: [] }), null)
  assert.equal(streetCourse(city.graph, data.traffic, { nodes: ['-560|-250', '0|0'] }), null)
  for (const course of courses) {
    assert.ok(course.length > 400)
    assert.ok(course.gates.some(gate => ['left', 'right'].includes(gate.turn)))
    assert.equal(course.gates.at(-1).turn, 'finish')
    if (course.loop) assert.deepEqual(streetPose(course, course.finish), streetPose(course, course.grid))
    for (const offset of [0, 3.6]) {
      for (let d = course.grid - 21; d < course.finish + 22; d++) {
        const p = streetPose(course, d, offset)
        assert.equal(resolveCircle(collision, p.x, p.z, 1.7).hit, false, course.id + ' at ' + d)
      }
    }
    for (const gate of course.gates) {
      const mesh = streetBeacon(gate)
      assert.ok(mesh.isMesh && mesh.material.isMeshBasicMaterial && mesh.material.forceSinglePass)
      assert.ok(mesh.geometry.attributes.position.count <= 150)
      assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite))
      assert.ok(mesh.geometry.attributes.color.array.every(Number.isFinite))
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
  }
})

test('a blocked grid swaps lanes or staggers the rival without displacing traffic', () => {
  const free = p => !trafficBodiesOverlap(p, grid.rival)
  assert.deepEqual(streetGrid(sprint, free).player, grid.player)
  assert.equal(streetGrid(sprint, free).rival.distance, sprint.grid - 7)
  const swap = streetGrid(sprint, (p, rival) => rival || !trafficBodiesOverlap(p, grid.player))
  assert.equal(swap.rival.offset, 3.6)
  assert.equal(streetGrid(sprint, () => false), null)
})

test('idle, reverse, off-road and invalidated runs cannot award a gate or prize', () => {
  const idle = startStreet(sprint, grid)
  stepStreet(idle, grid.player, dt)
  assert.equal(idle.stage, 'ready')
  assert.equal(idle.elapsed, 0)
  const first = sprint.gates[0]
  for (const [speed, offset] of [[-2, 0], [2, first.halfWidth + 1], [2, 0]]) {
    const run = startStreet(sprint, grid)
    const car = { speed, x: first.x + .2, z: first.z + offset }
    run.x = first.x - .2
    run.z = car.z
    stepStreet(run, car, dt)
    if (speed > 0 && !offset) assert.ok(Math.abs(run.splits[0] - dt / 2) < 1e-8)
    else {
      assert.equal(run.splits.length, 0)
      assert.equal(streetCue(run, car).turn, 'missed')
    }
  }
  for (const car of [null, { damage: 1 }, first, { x: NaN, z: 0 }, { ...grid.player, pedal: 1 }]) {
    const run = startStreet(sprint, grid)
    if (car?.pedal) run.elapsed = sprint.limit
    stepStreet(run, car, dt)
    assert.equal(run.stage, 'miss')
    assert.equal(settleStreet(run, null), null)
  }
})

test('the cue advises braking on approach, holds the turn into the junction, then advances', () => {
  const run = startStreet(sprint, grid)
  run.splits.push(6)
  const gate = sprint.gates[1]
  const car = { x: gate.x - 20, z: gate.z, speed: 25 }
  assert.equal(streetCue(run, car).brake, true)
  assert.equal(streetCue(run, { ...car, speed: 7 }).brake, false)
  run.splits.push(12)
  assert.deepEqual(streetCue(run, gate), { turn: 'left', distance: 0 })
  assert.equal(streetCue(run, streetPose(sprint, gate.distance + 35)).turn, 'right')
})

test('the rival passes an obstruction, waits for a blocked lane, and leaves the line clear after finishing', () => {
  const car = { ...grid.player, pedal: 1 }
  const run = startStreet(sprint, grid)
  const stopped = streetPose(sprint, sprint.grid + 24)
  const blocked = p => trafficBodiesOverlap(p, stopped, .1)
  for (let i = 0; i < 60; i++) stepStreet(run, car, dt, () => true)
  assert.equal(run.rival.distance, sprint.grid)
  for (let i = 0; i < 60 * 45; i++) {
    stepStreet(run, car, dt, blocked)
    assert.equal(blocked(run.rival), false)
  }
  assert.equal(run.rival.splits.length, sprint.gates.length)
  assert.ok(run.rival.distance > sprint.finish + 20)
  assert.equal(run.place, 2)
  assert.equal(run.rival.speed, 0)
  assert.deepEqual(startStreet(sprint, grid).rival.splits, [])
})

const clamp = (value, min = -1) => Math.min(1, Math.max(min, value))
// Drive the real chassis with steering, gas and brake only. Slow for upcoming
// junctions, look farther ahead at speed, and treat the other car as solid.
function drive(course, hz, pace) {
  const line = streetGrid(course, () => true)
  const run = startStreet(course, line)
  const handling = data.vehicles.archetypes['grand-tourer'].handling
  const mesh = makeVehicle(data.vehicles, 'grand-tourer', 'rally', new THREE.MeshStandardMaterial(), atlas, {})
  const v = { ...line.player, kind: 'car', mesh, handling, speed: 0, angularVel: 0, lateral: 0 }
  const fixed = createFixedClock()
  const path = d => streetPose(course, d, 2.5)
  const gap = p => Math.hypot(p.x - v.x, p.z - v.z)
  let d = course.grid
  function tick(step) {
    while (d < course.finish + 10 && gap(path(d + 1)) < gap(path(d))) d++
    const target = path(d + Math.max(5, Math.abs(v.speed) * .35))
    const bearing = Math.atan2(target.x - v.x, target.z - v.z)
    const steer = clamp(Math.sin(bearing - v.yaw) * 3.6 - v.angularVel * .17)
    const turn = course.legs.find(l => ['left', 'right'].includes(l.path.turn) && l.end + 6 > d)
    const speed = turn ? Math.min(pace, Math.sqrt(64 + Math.max(0, turn.start + turn.path.entry - d - 4) * 16)) : pace
    const throttle = clamp((speed - v.speed) * 1.5, 0), brake = clamp((v.speed - speed) * .95, 0)
    const r = run.rival
    const rival = { x: r.x, z: r.z, type: 'box', hx: 1, hz: 2.2, ry: -r.yaw, tag: 'vehicle' }
    stepVehicle(v, handling, { throttle, brake, steer, serviceBrake: true }, step, collision, [rival])
    stepStreet(run, v, step, p => trafficBodiesOverlap(p, v, .18))
    return run.stage === 'racing'
  }
  for (let frame = 0; frame < hz * course.limit; frame++) {
    fixed.advance(1 / hz, tick)
    if (run.stage === 'miss' || run.stage === 'finish') break
  }
  assert.equal(run.stage, 'finish', course.id)
  return run
}

test('a clean drive can win every route, with identical splits at 30, 60 and 120 Hz', () => {
  for (const course of courses) {
    const fast = drive(course, 60, 42)
    assert.equal(fast.place, 1, course.id)
    assert.equal(fast.splits.length, course.gates.length)
    if (course === sprint) {
      for (const hz of [30, 120]) assert.deepEqual(drive(course, hz, 42).splits, fast.splits)
    }
  }
})

test('second place pays less, duplicate finishes pay nothing and the fastest time and win survive a slower run', () => {
  const fast = drive(sprint, 60, 42)
  const win = settleStreet(fast, null)
  assert.equal(win.cash, sprint.prize)
  assert.equal(settleStreet(fast, null), null)
  const slow = drive(sprint, 60, 15)
  assert.equal(slow.place, 2)
  const loss = settleStreet(slow, win.record)
  assert.ok(loss.cash > 0 && loss.cash < win.cash)
  assert.equal(loss.best, false)
  assert.deepEqual(readStreetRecord(JSON.stringify(loss.record), sprint), win.record)
  for (const raw of ['null', 'not JSON', '{"splits":[1,2,2,3]}', '{"splits":[1,2]}', '{"splits":[1,2,3,99999]}']) {
    assert.equal(readStreetRecord(raw, sprint), null)
  }
})

test('the live race controller restores navigation, pays once, and unlocks one reusable Nightline without touching Hicks', async t => {
  const { initHicks } = await import('../game/hicks.js')
  const { spawnVehicle, player } = await import('../game/player.js')
  const { walletCash } = await import('../game/life.js')
  const { initCamera } = await import('../engine/camera.js')
  const { getWaypoint, setWaypoint } = await import('../game/hud.js')
  const { actorCollisionBodies } = await import('../engine/actor-collisions.js')
  const { createActorBatcher } = await import('../engine/actor-batching.js')
  class Element extends EventTarget {
    dataset = {}
    setAttribute() {}
    toggleAttribute() {}
    append(node) { if (node.id === 'hicks') this.hud = node }
    querySelector() { return {} }
    querySelectorAll() { return [new Element(), new Element()] }
  }
  const key = 'raffi-world:hicks:v1:grand-tourer'
  const before = JSON.stringify({ time: 18, split: 10 })
  const records = new Map([[key, before]])
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true, value: { getItem: k => records.get(k), setItem: (k, value) => records.set(k, value) },
  })
  globalThis.document = { createElement: () => new Element(), getElementById: () => null }
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else delete globalThis.localStorage
    delete globalThis.document
  })
  initCamera(1)
  player.group = new THREE.Group()
  const scene = new THREE.Scene()
  const materials = { actor: new THREE.MeshStandardMaterial() }
  const car = spawnVehicle(scene, materials, atlas, 'grand-tourer', -460, -146.4, 1.57, 'crib')
  car.id = 'crib-car'
  const panel = new Element()
  const args = { scene, graph: city.graph, vehicles: [car], materials, atlas, panel, available: () => true, resetClock() {}, collision }
  const hicks = initHicks(args)
  const batcher = createActorBatcher(scene)
  t.after(() => batcher.dispose())
  setWaypoint({ x: 40, z: 30 }, 'Collect a tape', 'map')
  const pin = getWaypoint()
  let expected = walletCash()
  for (const [i, course] of courses.entries()) {
    assert.equal(hicks.streets.unlocked(), false)
    hicks.streets.list()[i].start()
    batcher.update()
    assert.equal(player.vehicle, car)
    assert.equal(panel.hud.dataset.stage, 'ready')
    assert.equal(getWaypoint().source, 'race')
    assert.equal(actorCollisionBodies(scene.children, car.x, car.z, car.mesh).length, 1)
    // Feed poses directly to exercise the controller in isolation. The
    // separate drive tests above check that the chassis can make the turns.
    for (let d = course.grid; d < course.finish + 1; d += .5) {
      Object.assign(car, streetPose(course, d, 3.6), { speed: 30 })
      car.mesh.position.set(car.x, 0, car.z)
      hicks.update(dt)
    }
    assert.equal(panel.hud.dataset.stage, 'finish')
    assert.equal(actorCollisionBodies(scene.children, car.x, car.z, car.mesh, 5000).length, 0)
    assert.deepEqual(getWaypoint(), pin)
    expected += course.prize
    hicks.update(dt)
    assert.equal(walletCash(), expected)
    assert.ok(hicks.streets.list()[i].won)
  }
  hicks.clear()
  const again = initHicks(args)
  assert.ok(again.streets.unlocked())
  again.streets.list()[0].start(true)
  assert.equal(player.vehicle.label, 'Nightline coupe')
  again.streets.retry()
  assert.equal(args.vehicles.length, 2)
  assert.equal(player.vehicle.id, 'nightline-coupe')
  again.clear()
  assert.equal(walletCash(), expected)
  assert.deepEqual(getWaypoint(), pin)
  assert.equal(records.get(key), before)
  assert.ok(panel.hud.hidden)
})
