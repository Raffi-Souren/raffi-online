import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import * as THREE from 'three'
import { createFixedClock } from '../engine/fixed-step.js'
import { trafficBodiesOverlap } from '../game/traffic-core.js'
import {
  readStreetRecord, settleStreet, shoveRival, startStreet, stepStreet, streetCourse,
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

// Hold station beside the rival at `side` metres from their lane and see what they do.
function alongside(course, side, seconds = 4) {
  const line = streetGrid(course, () => true)
  const run = startStreet(course, line)
  const car = { ...line.player, ...streetPose(course, run.rival.distance, side), pedal: 1, speed: 20, damage: 0 }
  Object.assign(run, { x: car.x, z: car.z })
  let touches = 0, widest = 0, last = false
  for (let i = 0; i < seconds / dt; i++) {
    const beside = streetPose(course, run.rival.distance, side)
    Object.assign(car, beside, { speed: run.rival.speed })
    stepStreet(run, car, dt, p => trafficBodiesOverlap(p, { ...car, width: 1.9, length: 4.6 }, .1) ? { racer: true, speed: car.speed } : false)
    if (run.hit?.racer && !last) touches++
    last = !!run.hit?.racer
    widest = Math.max(widest, Math.abs(run.rival.offset - 1.8))
    if (!run.splits.length && course.gates[0].distance - run.rival.distance < 30) break
  }
  return { run, touches, widest }
}

test('only the rough one leans on you, on either side and right up to the kerb', () => {
  const [sol, mina, gus] = courses
  assert.deepEqual([sol.temper, mina.temper, gus.temper], ['clean', 'cover', 'rough'])
  for (const side of [2.8, -2.6]) {
    assert.equal(alongside(sol, side).touches, 0, 'a clean driver leaves you room')
    assert.equal(alongside(mina, side).touches, 0)
    const { run, touches, widest } = alongside(gus, side)
    assert.equal(run.stage, 'racing')
    assert.ok(touches > 0, 'comes over at ' + side)
    assert.ok(touches < 12, 'and lets go between tries')
    assert.ok(run.rival.speed > 10, 'without stopping the race')
    assert.ok(widest + .95 <= gus.gates[0].halfWidth, 'never over the kerb')
  }
})

test('a rear hit pushes forward, never sideways, and opening a gap causes no blow', () => {
  for (const speed of [6, 30]) {
    const run = startStreet(sprint, grid)
    const car = { ...streetPose(sprint, run.rival.distance + 4.5), speed, pedal: 1 }
    Object.assign(run, { x: car.x, z: car.z })
    run.rival.speed = 20
    stepStreet(run, car, dt, () => ({ racer: true, speed }))
    const { normal, closing } = run.hit
    const sin = Math.sin(car.yaw), cos = Math.cos(car.yaw)
    assert.ok(normal && Math.abs(normal.x + sin) < 1e-6 && Math.abs(normal.z + cos) < 1e-6)
    if (speed < 20) assert.ok(closing > 13 && closing < 15)
    else assert.equal(closing, 0)
  }
})

test('a rival stops for walkers without sending them through the car damage system', () => {
  const run = startStreet(sprint, grid)
  run.rival.speed = 15
  stepStreet(run, { ...grid.player, speed: 20, pedal: 1 }, dt, () => ({ body: { tag: 'pedestrian' } }))
  assert.equal(run.rival.speed, 0)
  assert.equal(run.hit, null)
})

/** A live race on the real streets, with nobody else about unless a test parks them there. */
async function liveRace(t) {
  const { initStreetRaces } = await import('../game/street-race.js')
  const { spawnVehicle, player } = await import('../game/player.js')
  const { initCrashes } = await import('../game/crashes.js')
  const scene = new THREE.Scene()
  const materials = { actor: new THREE.MeshStandardMaterial() }
  const car = spawnVehicle(scene, materials, atlas, 'grand-tourer', 0, 0, 0, 'crib')
  const previous = player.vehicle
  const doc = globalThis.document
  globalThis.document = { getElementById: () => null }
  initCrashes({ scene, vehicles: [car] })
  const race = initStreetRaces({
    scene, graph: city.graph, vehicles: [car], materials, atlas, collision,
    available: () => true, reset() {}, mount(v, pose) { player.vehicle = v; Object.assign(v, pose) },
    title: {}, hint: {}, clock: {}, split: {},
    hud: { dataset: {}, setAttribute() {}, toggleAttribute() {} },
  })
  t.after(() => {
    race.clear()
    player.vehicle = previous
    initCrashes(null)
    if (doc) globalThis.document = doc
    else delete globalThis.document
  })
  return { race, car, park: (type, pose) => spawnVehicle(scene, materials, atlas, type, pose.x, pose.z, pose.yaw, 'parked') }
}

test('Gus leaning on the player earns the same rub once even when both report it', async t => {
  const { race, car } = await liveRace(t)
  race.list()[2].start(false, car)
  const course = courses[2]
  for (let i = 0; i < 240 && !race.snapshot().rubs; i++) {
    const r = race.snapshot().rival
    Object.assign(car, streetPose(course, r.distance, 3.1), { speed: r.speed, pedal: 1 })
    car.mesh.position.set(car.x, 0, car.z)
    car.mesh.rotation.y = car.yaw
    race.update(dt)
  }
  assert.ok(car.lateral > 0, 'Gus should push outwards')
  assert.equal(race.snapshot().rubs, 1)
  const bump = () => race.rivalCar().mesh.userData.struck({ push: { x: 0, z: 0 }, spin: 0 }, car, 'player')
  bump()
  assert.equal(race.snapshot().rubs, 1)
  for (let i = 0; i < 24; i++) race.update(dt)
  bump()
  assert.equal(race.snapshot().rubs, 2, 'a later contact still counts')
})

test('a rival who ploughs into a parked truck wears it, but never knocks himself out', async t => {
  const { race, car, park } = await liveRace(t)
  const { state } = await import('../engine/state.js')
  race.list()[2].start(false, car)
  car.pedal = 1
  // Puts a truck across his bows at speed and runs until he has hit it.
  const plough = () => {
    let truck = null
    for (let i = 0; i < 600 && !truck?.mesh.userData.crumple; i++) {
      const { rival } = race.snapshot()
      truck?.mesh.removeFromParent()
      if (rival.speed > 16) truck = park('pickup', streetPose(courses[2], rival.distance + 4.9, rival.offset))
      state.time += dt
      race.update(dt)
    }
    assert.ok(truck.mesh.userData.crumple, 'the truck was hit')
    truck.mesh.removeFromParent()
    return race.snapshot()
  }
  const first = plough()
  const { zones } = race.rivalCar().mesh.userData.crumple
  assert.ok(zones[0] + zones[1] > 0, 'his nose took it')
  assert.equal(zones[2] + zones[3], 0)
  assert.ok(first.rivalDamage > .05 && first.rivalDamage < .3, 'one crash: ' + first.rivalDamage)
  assert.ok(first.rival.pace < 1, 'and he is slower for it')
  race.rivalCar().damage = .84
  assert.equal(plough().rivalDamage, .85)
  race.rivalCar().damage = .95
  assert.equal(plough().rivalDamage, .95, 'what you did to him stays done')
  assert.equal(race.snapshot().rubs, 0, 'none of that was you')
})

test('a shoved rival loses the line, gathers it up and goes back to a lane', () => {
  const [course] = courses
  const line = streetGrid(course, () => true)
  const run = startStreet(course, line)
  const car = { ...line.player, pedal: 1, damage: 0 }
  for (let i = 0; i < 60; i++) stepStreet(run, car, dt)
  const { yaw, speed } = run.rival
  shoveRival(run, { x: Math.cos(yaw) * 5, z: -Math.sin(yaw) * 5 }, 1.4)
  assert.ok(run.rival.slide > 4.9 && run.rival.twist > .3)
  stepStreet(run, car, dt)
  let out = 0
  for (let i = 0; i < 180; i++) { stepStreet(run, car, dt); out = Math.max(out, run.rival.offset) }
  assert.ok(out > 1, 'thrown across the road')
  assert.ok(Math.min(Math.abs(run.rival.offset), Math.abs(run.rival.offset - 3.6)) < .05, 'back in a lane')
  assert.ok(Math.abs(run.rival.twist) < .01 && run.rival.speed > speed)
  shoveRival(run, { x: 1e6, z: 1e6 }, 1e6)
  for (let i = 0; i < 30; i++) stepStreet(run, car, dt)
  assert.ok(Number.isFinite(run.rival.x) && Math.abs(run.rival.offset - 1.8) + .95 <= course.gates[0].halfWidth)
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
    for (const hz of [30, 120]) assert.deepEqual(drive(course, hz, 42).splits, fast.splits)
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

/** Both trials with their real controller, your own car and nobody else about. The HUD and storage are stand-ins. */
async function trials(t, available = () => true) {
  const { initHicks } = await import('../game/hicks.js')
  const { spawnVehicle, player } = await import('../game/player.js')
  const { initCamera } = await import('../engine/camera.js')
  class Element extends EventTarget {
    dataset = {}
    setAttribute() {}
    toggleAttribute() {}
    append(node) {
      if (node.id === 'hicks') this.hud = node
      if (node.className === 'race-line') this.line = node
    }
    controls = new Map()
    querySelector(selector) {
      if (!selector.startsWith('#')) return {}
      if (!this.innerHTML?.includes('id="' + selector.slice(1) + '"')) return null
      if (!this.controls.has(selector)) this.controls.set(selector, new Element())
      return this.controls.get(selector)
    }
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
  globalThis.ResizeObserver = class { observe() {} }
  const previous = player.vehicle
  let hicks
  t.after(() => {
    hicks?.clear()
    player.vehicle = previous
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else delete globalThis.localStorage
    delete globalThis.document
    delete globalThis.ResizeObserver
  })
  initCamera(1)
  player.group = new THREE.Group()
  const scene = new THREE.Scene()
  const materials = { actor: new THREE.MeshStandardMaterial() }
  const car = spawnVehicle(scene, materials, atlas, 'grand-tourer', -460, -146.4, 1.57, 'crib')
  car.id = 'crib-car'
  const panel = new Element()
  const args = { scene, graph: city.graph, vehicles: [car], materials, atlas, panel, available, resetClock() {}, collision }
  hicks = initHicks(args)
  return { hicks, initHicks, args, car, panel, player, records, key, before }
}

test('East River keeps the engine pulling after repeated hard hits, then returns the car to street rules', async t => {
  const { hicks, car, args } = await trials(t)
  const { state } = await import('../engine/state.js')
  const { debugCrashCar } = await import('../game/car-damage.js')
  const { damagePerformance } = await import('../game/car-damage-core.js')
  const { initCrashes, crash } = await import('../game/crashes.js')
  initCrashes(args)
  const time = state.time
  t.after(() => { state.time = time })
  for (const entry of [hicks.streets.list()[2], hicks.streets.events()[0]]) {
    car.damage = .85
    assert.ok(entry.start())
    car.pedal = 1
    hicks.update(dt)
    const rival = hicks.streets.rivalCar()
    for (let i = 0; i < 6; i++) {
      state.time += 1
      debugCrashCar(40)
      hicks.update(dt)
    }
    assert.equal(hicks.streets.snapshot().stage, 'racing', 'the engine survives six head-on impacts')
    assert.ok(car.damage > 0 && car.damage <= .45)
    assert.ok(damagePerformance(car.damage).topSpeed > .9)
    assert.ok(damagePerformance(car.damage).accel > .9)
    const blow = crash(rival, car.mesh, { point: { x: car.x, z: car.z }, normal: { x: 0, z: 1 }, closing: 42, by: 'rival' })
    assert.ok(blow && car.loose > 0, 'a rival can still shove you')
    assert.ok(car.damage <= .45, 'the shunt cannot strand you either')
    hicks.clear()
    state.time += 1
    debugCrashCar(40)
    assert.equal(car.damage, 1, 'normal crash damage once you leave')
  }
})

test('result buttons retry the wreck and leave the race independently of the garage shortcut', async t => {
  const { hicks, car, panel } = await trials(t)
  hicks.streets.list()[2].start()
  car.pedal = 1
  hicks.update(dt)
  car.damage = 1
  hicks.update(dt)
  assert.equal(panel.hud.dataset.stage, 'miss')
  panel.hud.querySelector('#race-retry').onclick()
  assert.equal(panel.hud.dataset.stage, 'ready')
  assert.equal(car.damage, 0)
  panel.hud.querySelector('#race-free').onclick()
  assert.equal(hicks.streets.active(), false)
})

test('Retry puts you back on the line after a wreck or a bump that brought Heat, but not out of an arrest', async t => {
  const { state } = await import('../engine/state.js')
  const { setComplianceTier } = await import('../game/compliance.js')
  let arrested = false
  const { hicks, car, panel } = await trials(t, racing => !arrested && (racing || !state.compliance.tier))
  t.after(() => setComplianceTier(0, 0))
  const stage = () => panel.hud.dataset.stage
  const crash = () => {
    car.damage = 1
    car.mesh.userData.crumple = { zones: [1, 1, 0, 0] }
  }
  const fresh = message => {
    assert.equal(stage(), 'ready', message)
    assert.equal(car.damage, 0, message)
    assert.equal(car.mesh.userData.crumple, null, message)
    assert.equal(state.compliance.tier, 0, message)
    assert.equal(state.compliance.heat, 0, message)
  }
  hicks.streets.list()[2].start()
  car.pedal = 1
  hicks.update(dt)
  assert.equal(stage(), 'racing')
  setComplianceTier(1, 6)
  hicks.update(dt)
  assert.equal(stage(), 'racing', 'Heat never ends a street race')
  hicks.retry()
  fresh('one bump in traffic')
  crash()
  setComplianceTier(2, 30)
  hicks.update(dt)
  assert.equal(stage(), 'miss')
  arrested = true
  hicks.retry()
  assert.equal(stage(), 'miss', 'an arrest still sticks')
  assert.deepEqual([car.damage, state.compliance.tier], [1, 2])
  arrested = false
  hicks.retry()
  fresh('a wreck')
  hicks.clear()
  hicks.start(car)
  crash()
  setComplianceTier(1, 6)
  hicks.update(dt)
  assert.ok(hicks.active(), 'Heat does not end a run on the Hook either')
  hicks.retry()
  fresh('a wreck on the Hook')
  hicks.clear()
})

test('the live race controller restores navigation, pays once, and unlocks one reusable Nightline without touching Hicks', async t => {
  const { device } = await import('../engine/state.js')
  const touch = device.touch
  device.touch = true
  t.after(() => { device.touch = touch })
  const { walletCash } = await import('../game/life.js')
  const { getWaypoint, setWaypoint } = await import('../game/hud.js')
  const { actorCollisionBodies } = await import('../engine/actor-collisions.js')
  const { createActorBatcher } = await import('../engine/actor-batching.js')
  const { hicks, initHicks, args, car, panel, player, records, key, before } = await trials(t)
  const { scene } = args
  const batcher = createActorBatcher(scene)
  t.after(() => batcher.dispose())
  setWaypoint({ x: 40, z: 30 }, 'Collect a tape', 'map')
  const pin = getWaypoint()
  let expected = walletCash()
  for (const [i, course] of courses.entries()) {
    assert.equal(hicks.streets.unlocked(), false)
    hicks.streets.list()[i].start()
    batcher.update()
    assert.ok(player.vehicle === car, 'raced in your own car')
    assert.equal(panel.hud.dataset.stage, 'ready')
    assert.equal(panel.hud.line.textContent, 'vs ' + course.rival + ' · ' +
      (course.goldTotal ? 'Gas to go · Gold = NOS' : 'Gas starts the race'), 'refresh the phone line before the first tick')
    assert.equal(getWaypoint().source, 'race')
    assert.equal(actorCollisionBodies(scene.children, car.x, car.z, car.mesh).length, 1)
    if (course.goldTotal) car.nitro = .6
    // Feed poses directly to exercise the controller in isolation. The
    // separate drive tests above check that the chassis can make the turns.
    for (let d = course.grid; d < course.finish + 1; d += .5) {
      Object.assign(car, streetPose(course, d, 3.6), { speed: 30 })
      car.mesh.position.set(car.x, 0, car.z)
      hicks.update(dt)
      if (course.goldTotal && Math.abs(d - course.gates[0].distance - 1) < .26) {
        assert.ok(Math.abs(car.nitro - .9) < 1e-6)
      }
    }
    if (course.goldTotal) assert.equal(car.nitro, 1)
    assert.equal(panel.hud.dataset.stage, 'finish')
    assert.equal(actorCollisionBodies(scene.children, car.x, car.z, car.mesh, 5000).length, 0)
    assert.deepEqual(getWaypoint(), pin)
    expected += course.prize
    hicks.update(dt)
    assert.equal(walletCash(), expected)
    assert.ok(hicks.streets.list()[i].won)
  }
  hicks.clear()
  device.touch = touch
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

function goldApproach(hz, variation) {
  const course = courses[1], g = course.gates[0]
  const run = startStreet(course, streetGrid(course, () => true))
  const pose = (d, s) => ({ x: g.x - d * g.fx + s * g.fz, z: g.z - d * g.fz - s * g.fx })
  const clock = createFixedClock()
  const speed = variation === 'slow' ? 10 : 37
  let d = 23.1, paused = false
  Object.assign(run, pose(d, variation === 'middle' ? 0 : g.gold.center))
  for (let i = 0; i < hz * 3; i++) {
    clock.advance(1 / hz, () => {
      const mid = d < 14 && d > 13 && !paused
      d -= (mid && variation === 'stop' ? 0 : mid && variation === 'reverse' ? -speed : speed) * dt
      if (mid) paused = true
      const side = variation === 'middle' ? 0
        : variation === 'excursion' ? g.gold.center - Math.max(0, 1.5 - Math.abs(d - 11) * .4)
        : g.gold.center
      const car = { ...pose(d, side), speed, lastImpact: mid && variation === 'clip' ? 1 : 0 }
      stepStreet(run, car, dt, undefined, mid && variation === 'person')
    })
  }
  return run
}

test('waterfront lane clips partial ticks and pays once at any display rate', () => {
  assert.deepEqual(courses.map(c => c.goldTotal), [0, 3, 0])
  for (const hz of [30, 60, 120]) {
    const run = goldApproach(hz)
    assert.equal(run.gold, 1)
    assert.equal(run.refillAt, run.splits[0])
    const retry = startStreet(run.course, streetGrid(run.course, () => true))
    assert.equal(retry.gold, 0)
    assert.equal(retry.lane, null)
  }
})

test('other lines, crawling, stopping and contact still clear the gate but earn no boost', () => {
  for (const variation of ['middle', 'excursion', 'slow', 'stop', 'reverse', 'clip', 'person']) {
    const run = goldApproach(60, variation)
    assert.equal(run.gold, 0, variation)
    assert.equal(run.splits.length, 1, variation)
  }
})

test('Crib delivery has room for a whole collection, checks walkers and returns the same tuned car', async t => {
  const { callCar, fitGarageParts, repairPrice } = await import('../game/garage-delivery.js')
  const { garageId } = await import('../game/garage-core.js')
  const { player } = await import('../game/player.js')
  const { args, car, panel, hicks } = await trials(t)
  const profile = { garage: { compact: ['intake'], pickup: [], 'coupe-sport': ['gearing'] } }
  const options = { ...args, profile }
  assert.equal(callCar(options, 'track-coupe'), null)
  const before = car.handling.accel
  const { state } = await import('../engine/state.js')
  const { x, z } = state.player
  Object.assign(state.player, { x: -468, z: -153.9 })
  t.after(() => Object.assign(state.player, { x, z }))
  const first = callCar(options, 'compact')
  assert.ok(first)
  assert.ok(Math.hypot(first.x - state.player.x, first.z - state.player.z) > 2)
  assert.equal(garageId(first), 'compact')
  assert.equal(first.handling.accel, data.vehicles.archetypes.compact.handling.accel * 1.1)
  fitGarageParts(first, profile)
  assert.equal(first.handling.accel, data.vehicles.archetypes.compact.handling.accel * 1.1)
  const walker = new THREE.Group()
  walker.userData.rig = 'biped'
  walker.position.copy(first.mesh.position)
  args.scene.add(walker)
  const again = callCar(options, 'compact')
  assert.equal(again, first)
  assert.ok(Math.hypot(again.x - walker.position.x, again.z - walker.position.z) > 2)
  for (const id of ['pickup', 'coupe-sport']) assert.ok(callCar(options, id), id)
  assert.equal(args.vehicles.length, 4)
  assert.equal(car.handling.accel, before)
  assert.equal(repairPrice(0), 0)
  assert.equal(repairPrice(1), 20)
  for (const ride of args.vehicles) {
    assert.ok(args.vehicles.every(other => other === ride || !trafficBodiesOverlap(ride, other)))
    assert.equal(resolveCircle(collision, ride.x, ride.z, 1.7).hit, false)
  }
  const prior = args.vehicles.length
  assert.equal(callCar({ ...options, collision: { query: (x,z) => [{ x, z, w: 8, d: 8 }] } }, 'pickup'), null)
  assert.equal(args.vehicles.length, prior)
  assert.ok(!player.vehicle && panel.hud.hidden && !hicks.active())
})

test('a new ride leaves the GT slot free on reload and the garage confirms repairs, cars and parts before charging', async t => {
  const { initGarageShop } = await import('../game/garage.js')
  const { initLife, earn, walletCash, lifeProfile } = await import('../game/life.js')
  const { args, car } = await trials(t)
  const nodes = new Map()
  class Control extends EventTarget {
    style = {}
    querySelector(id) {
      if (!nodes.has(id)) nodes.set(id, new Control())
      return nodes.get(id)
    }
    append(n) { nodes.set('#' + n.id, n) }
  }
  const dialog = new Control()
  const control = id => dialog.querySelector('#garage-' + id)
  const click = id => {
    const button = control(id)
    assert.ok(!button.disabled && !button.hidden, id)
    button.dispatchEvent(new Event('click'))
  }
  document.createElement = () => new Control()
  document.querySelector = () => null
  initLife()
  earn(75, { quiet: true })
  let drove
  const shop = initGarageShop(dialog, args, ride => { drove = ride })
  car.damage = .5
  shop.open(car)
  click('repair')
  assert.equal(car.damage, .5)
  click('repair')
  assert.equal(car.damage, 0)
  assert.equal(walletCash(), 65)
  click('next')
  click('buy')
  assert.equal(walletCash(), 65)
  click('prev')
  click('next')
  click('buy')
  assert.equal(walletCash(), 65)
  click('buy')
  assert.equal(walletCash(), 20)
  click('part-brakes')
  assert.equal(walletCash(), 20)
  click('part-brakes')
  assert.equal(walletCash(), 0)
  assert.equal(control('part-intake').disabled, true)
  assert.equal(control('part-brakes').disabled, true)
  const original = { x: car.x, z: car.z, yaw:car.yaw, mesh:car.mesh }
  car.x = car.mesh.position.x = 12
  click('drive')
  assert.equal(drove.id, 'garage-compact')
  assert.ok(!trafficBodiesOverlap(drove, original))
  assert.equal(drove.handling.brake, data.vehicles.archetypes.compact.handling.brake * 1.12)
  initLife()
  assert.deepEqual(lifeProfile().garage.compact, ['brakes'])
})
