import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import * as THREE from 'three'
import { riverArrival, riverLanding } from '../game/landing-core.js'
import { HICKS_TAPE, readHicksTape, tapePose } from '../game/hicks-tape-core.js'
import { partitionOpaqueGeometry } from '../gen/chunk-opaque.js'
import { GROUND } from '../engine/city-visibility-core.js'

globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1 }
globalThis.screen = { width: 390, height: 844 }
const { data, state } = await import('../engine/state.js')
const { CollisionWorld, moveCircle, resolveCircle } = await import('../engine/physics.js')
const { cam, initCamera, setCameraMode, updateCamera } = await import('../engine/camera.js')
const { makeBuilderSet } = await import('../gen/builder.js')
const { buildWorld, buildLandmarks, landBasePatches } = await import('../gen/world.js')
const { buildWaterfront, harborTug, hicksTurnaround } = await import('../gen/shoreline.js')
for (const name of ['world', 'props', 'blocks']) {
  data[name] = JSON.parse(fs.readFileSync(new URL('../data/' + name + '.json', import.meta.url)))
}
const { world } = data
const promenade = world.landmarks.find(l => l.id === 'promenade')
const { minX, maxX, minZ: edge } = promenade.keepout
const stop = riverLanding(world)
const atlas = { uv: () => [0, 0, 1, 1], uvAt: (_rect, u, v) => [u, v], shopCount: 8 }
const scene = new THREE.Scene()
const city = buildWorld({ data, atlas, scene, materials: {}, grade: 'dusk' })
scene.updateMatrixWorld(true)
const collision = new CollisionWorld()
collision.addAll(city.collision)

test('nothing outdoors lies below the ground where a shadow is taken to end', () => {
  scene.traverse(object => {
    if (!object.isMesh || !object.geometry.attributes.position) return
    object.geometry.computeBoundingBox()
    const { y } = object.geometry.boundingBox.clone().applyMatrix4(object.matrixWorld).min
    assert.ok(y >= GROUND, `${object.name} goes down to ${y}`)
  })
})

test('only the strip behind the rail becomes water, including under the bridge approach', () => {
  const base = landBasePatches(world)
  const area = patches => patches.reduce((a, p) => a + (p.maxX - p.minX) * (p.maxZ - p.minZ), 0)
  const before = landBasePatches({ ...world, landmarks: [] })
  assert.equal(area(before) - area(base), (maxX - minX) * (edge - world.bounds.minZ))
  const down = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0))
  const surface = (x, z) => {
    down.ray.origin.set(x, 1, z)
    return down.intersectObject(scene)[0]?.object.name
  }
  for (const x of [minX + 1, -420, stop.x + 2, maxX - 1]) {
    assert.equal(surface(x, edge - 1), 'water')
    assert.notEqual(surface(x, edge + 2), 'water')
  }
  for (const [x, district] of [[minX - 2, 'heights'], [maxX + 2, 'downtown']]) {
    assert.ok(surface(x, edge - 5).startsWith('district:' + district + ':opaque'))
    assert.ok(down.intersectObject(scene).some(hit => hit.object.name.includes('land-base')))
  }
})

test('both flanks keep walkers and vehicles on land and an old save can resolve to dry ground', () => {
  const z = edge - 8
  for (const radius of [.45, 1.7]) {
    const west = moveCircle(collision, minX - 4, z, 12, 0, radius)
    const east = moveCircle(collision, maxX + 4, z, -12, 0, radius)
    assert.ok(west.hit && west.x <= minX - radius)
    assert.ok(east.hit && east.x >= maxX + radius)
    for (const oldZ of [z, world.bounds.minZ]) {
      const old = resolveCircle(collision, stop.x, oldZ, radius)
      assert.ok(old.hit && old.z >= edge + radius)
    }
  }
  const start = riverArrival(world, { fromRiver: true }, [])
  assert.equal(resolveCircle(collision, start.x, start.z, .55).hit, false)
})

test('the jetty is visible beside the sign from the actual phone and desktop arrival cameras', () => {
  for (const aspect of [320 / 568, 390 / 844, 1280 / 800]) {
    const p = Object.assign(state.player, riverArrival(world, { fromRiver: true }, []), { y: 0, speed: 0, traversal: { phase: 'ground' } })
    initCamera(aspect)
    setCameraMode('chase')
    cam.aimY = null
    cam.target.set(p.x, 1.45, p.z)
    updateCamera(1 / 60, p, { x: 0, z: 0 }, aspect, collision)
    cam.camera.updateMatrixWorld(true)
    const ray = new THREE.Raycaster()
    for (const target of [
      new THREE.Vector3(stop.x - 3.3, .3, edge - 7),
      new THREE.Vector3(stop.x, 2.26, edge + .67),
    ]) {
      const screen = target.clone().project(cam.camera)
      assert.ok(Math.abs(screen.x) < 1 && Math.abs(screen.y) < 1 && Math.abs(screen.z) < 1)
      ray.setFromCamera(screen, cam.camera)
      const hit = ray.intersectObject(scene)[0]
      assert.ok(hit?.point.distanceTo(target) < .01, JSON.stringify({ aspect, target, hit: hit?.point }))
    }
  }
})

test('the shoreline fits the old triangle count and stays in the seven existing opaque cells', () => {
  const set = makeBuilderSet({}, atlas)
  buildLandmarks(set, atlas, data.props, { ...world, landmarks: [promenade] }, 'heights')
  const b = set.opaque
  assert.ok([b.pos, b.normals, b.uvs, b.col].every(values => values.every(Number.isFinite)))
  assert.ok(set.triangleCount + 2 * landBasePatches(world).length <= 1166 + 8)
  assert.equal(partitionOpaqueGeometry(b.pos, b.uvs, b.col, b.idx).chunks.length, 7)
})

test('the only single-ended arterial leads to a paved, unobstructed turning circle', () => {
  const { x, z, startZ, radius } = hicksTurnaround(world)
  const ends = [...city.graph.nodes.values()].filter(n => n.edges.length === 1 && !n.edges[0].local)
  assert.deepEqual(ends.map(n => [n.x, n.z]), [[x, startZ]])
  const down = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0))
  const paved = (px, pz) => {
    down.ray.origin.set(px, .5, pz)
    const y = down.intersectObject(scene)[0]?.point.y
    assert.ok(y >= .019 && y < .031, JSON.stringify({ px, pz, y }))
  }
  for (let pz = startZ; pz < z; pz += 1.7) paved(x - 2, pz)
  assert.equal(moveCircle(collision, x, startZ - 12, 0, z - startZ + 12, 1.7).hit, false)
  for (let i = 0; i < 36; i++) {
    const angle = i / 36 * Math.PI * 2
    const px = x + (radius - 2) * Math.sin(angle), pz = z + (radius - 2) * Math.cos(angle)
    paved(px, pz)
    assert.equal(resolveCircle(collision, px, pz, 1.7).hit, false)
  }
  for (const side of [-1, 1]) {
    const walk = resolveCircle(collision, x + side * 7, startZ + 35, .45)
    assert.equal(walk.hit, false)
    assert.equal(walk.y, .22)
  }
  // Keep the west shoulder clear for the mural.
  assert.equal(resolveCircle(collision, x - 19.6, z - 6, .55).hit, false)
})

test('the end boards face the approach and leave open water visible between them', () => {
  const { x, z, startZ, radius } = hicksTurnaround(world)
  const prior = state.mode
  state.mode = 'vehicle'
  try {
    for (const aspect of [390 / 844, 1280 / 800]) {
      for (const distance of [startZ, z]) {
        const p = Object.assign(state.player, { x, z: distance, y: 0, yaw: 0, speed: 0 })
        initCamera(aspect)
        setCameraMode('chase')
        updateCamera(1 / 60, p, { x: 0, z: 0 }, aspect, collision)
        cam.camera.updateMatrixWorld(true)
        const ray = new THREE.Raycaster()
        const visible = target => {
          const screen = target.clone().project(cam.camera)
          assert.ok(Math.abs(screen.x) < 1 && Math.abs(screen.y) < 1 && Math.abs(screen.z) < 1)
          ray.setFromCamera(screen, cam.camera)
          return ray.intersectObject(scene)[0]
        }
        for (const side of [-1, 1]) {
          const stripe = new THREE.Vector3(x + 5 * side, 1.55, z + radius + 1.185)
          const hit = visible(stripe)
          assert.ok(hit.point.distanceTo(stripe) < .002)
          assert.ok(hit.face.normal.z < -.999)
        }
        if (distance === z) {
          assert.equal(visible(new THREE.Vector3(x, world.seaLevel, world.bounds.maxZ + 27)).object.name, 'water')
        }
      }
    }
  } finally {
    state.mode = prior
  }
})

test('all southbound avenues meeting Prospect have a supported, signed opposite curb', () => {
  const { x: hicks, startZ } = hicksTurnaround(world)
  const turns = world.roadGraph.arterials.xs.filter(x => x !== hicks && city.graph.nodes.has(x + '|' + startZ))
  assert.equal(turns.length, 6)
  for (const x of turns) {
    const walk = resolveCircle(collision, x + 2, startZ + 7, .45)
    assert.equal(walk.hit, false)
    assert.equal(walk.y, .22)
    assert.ok(city.collision.some(c => c.tag === 'chevron' && c.x === x && c.z > startZ && c.z < startZ + 9))
    assert.equal(moveCircle(collision, x, startZ - 9, 0, 9, 1.7).hit, false)
  }
})

test('the harbor light survey points intersect both lit panes in the model', () => {
  assert.equal(harborTug({}), null)
  const tug = harborTug(world)
  for (const [x, height] of [[tug.windowX, tug.windowHeight], [tug.mastX, tug.mastHeight]]) {
    const point = new THREE.Vector3(x, world.seaLevel + height, tug.z)
    const ray = new THREE.Raycaster(point.clone().add(new THREE.Vector3(0, 0, -3)), new THREE.Vector3(0, 0, 1))
    const hits = ray.intersectObject(scene)
    assert.ok(hits.some(h => h.object.name === 'district:bowl:alpha' && h.point.distanceTo(point) < .002))
  }
})

test('the Hicks approach frames the tug and both signal flags in the existing park decal batch', () => {
  const { x, startZ } = hicksTurnaround(world)
  const marks = city.collision.filter(post => post.tag === 'bollard' && Math.abs(post.x - x) === 13.5 && post.z > startZ)
  assert.equal(marks.length, 2)
  const targets = [
    new THREE.Vector3(x + 30.1, world.seaLevel + 7, world.bounds.maxZ + 40), // wheelhouse
    ...marks.map(mark => new THREE.Vector3(mark.x - .3, 3.3, mark.z + .5)),
  ]
  const prior = state.mode
  state.mode = 'vehicle'
  try {
    for (const aspect of [390 / 844, 1280 / 800]) {
      const p = { ...state.player, x: x + 2.6, y: 0, z: startZ + 55, speed: 14, yaw: 0, vehicle: 'grand-tourer' }
      initCamera(aspect)
      setCameraMode('chase')
      for (let frame = 0; frame < 20; frame++) updateCamera(1 / 60, p, { x: 0, z: p.speed }, aspect, collision)
      cam.camera.updateMatrixWorld(true)
      const ray = new THREE.Raycaster()
      for (const target of targets) {
        const screen = target.clone().project(cam.camera)
        assert.ok(Math.abs(screen.x) < 1 && Math.abs(screen.y) < 1 && Math.abs(screen.z) < 1)
        ray.setFromCamera(screen, cam.camera)
        const hit = ray.intersectObject(scene)[0]
        assert.equal(hit?.object.name, 'district:bowl:alpha')
        assert.ok(hit.point.distanceTo(target) < .04)
      }
    }
  } finally {
    state.mode = prior
  }
})

test('a visible wall stops every shoreline approach, including the two harbor cuts', () => {
  const down = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0))
  for (const [x, z, dx, dz] of [
    [-560, 413.52, 0, 1], [-633.52, 8, -1, 0], [673.52, 113, 1, 0], [42, -453.52, 0, -1],
    [-633.52, -449, -1, 0], [339.52, -210, 1, 0], [490, -109.52, 0, -1],
    [-599.52, -130, -1, 0], [-626, -300.48, 0, 1], [-626, -59.52, 0, -1],
  ]) {
    for (const r of [.45, 1.7]) {
      const stop = moveCircle(collision, x - dx * 6, z - dz * 6, dx * 18, dz * 18, r)
      assert.ok(stop.hit && Math.abs(Math.hypot(stop.x - x, stop.z - z) - r) < .001, JSON.stringify({ x, z, r, stop }))
    }
    down.ray.origin.set(x + dx * .2, 1, z + dz * .2)
    assert.ok(down.intersectObject(scene)[0].point.y > .5)
    down.ray.origin.set(x + dx * 8, 1, z + dz * 8)
    assert.equal(down.intersectObject(scene)[0].object.name, 'water')
  }
})

test('quays and signs stay in local opaque cells, with no geometry in the global spill', () => {
  let triangles = 0
  for (const district of world.districts) {
    const b = makeBuilderSet({}, atlas).opaque
    buildWaterfront(b, atlas, world, district, city.graph)
    assert.ok([b.pos, b.normals, b.uvs, b.col].every(values => values.every(Number.isFinite)))
    const { chunks, spill } = partitionOpaqueGeometry(b.pos, b.uvs, b.col, b.idx)
    assert.equal(spill, null)
    for (const cell of chunks) {
      assert.ok(cell.cz < 6, 'no offshore draw at z=420')
      assert.ok(cell.indices.length / 3 <= 150)
    }
    triangles += b.triangleCount
  }
  assert.ok(triangles > 0 && triangles <= 1600, String(triangles))
})

const { stepVehicle } = await import('../engine/physics.js')
const { makeVehicle } = await import('../gen/vehicles.js')
const { hicksCourse, startHook, stepHook, brakeForHook, hookClearance, hookParking } = await import('../game/hicks-core.js')
const { createFixedClock } = await import('../engine/fixed-step.js')
const vehicles = JSON.parse(fs.readFileSync(new URL('../data/vehicles.json', import.meta.url)))
const course = hicksCourse(hicksTurnaround(world), world.roadGraph.laneWidth)
const limit = n => Math.max(-1, Math.min(n, 1))

// A driver following waypoints, never warping the car or changing the grip.
function drive(id, side, hz, pace = 8) {
  const h = vehicles.archetypes[id].handling
  const mesh = makeVehicle(vehicles, id, 'hicks', new THREE.MeshStandardMaterial(), atlas, {})
  const car = { kind: 'car', mesh, handling: h, yaw: 0, x: course.x, z: course.grid, speed: 0, angularVel: 0, lateral: 0 }
  const radius = 10, path = []
  const leg = [[0, -81], [1, -51], [2, -31], [3.4, -17], [radius - 1, -8]]
  path.push(...leg)
  for (let i = 0; i <= 16; i++) path.push([radius * Math.cos(Math.PI * i / 16), radius * Math.sin(Math.PI * i / 16)])
  path.push(...leg.slice().reverse().map(([x, z]) => [-x, z]), [0, -96])
  const run = startHook(course), clock = createFixedClock()
  let next = 0, frames = 0, brakeAt
  function tick(dt) {
    const x = car.x - course.x, z = car.z - course.z
    const ahead = () => Math.hypot(path[next][0] * side - x, path[next][1] - z)
    while (next + 1 < path.length && ahead() < 5) next++
    const bearing = Math.atan2(path[next][0] * side - x, path[next][1] - z)
    const spin = Math.sin(bearing - car.yaw)
    const steer = limit(spin * 3.1 - car.angularVel * .16)
    if (next < 5 && !brakeAt && brakeForHook(course, car)) brakeAt = z
    const goal = next < 5 && !brakeAt ? 22 : (next >= 24 ? 26 : pace)
    const throttle = Math.max(0, limit((goal - car.speed) * 1.3))
    const brake = Math.max(0, limit((car.speed - goal) * .95))
    stepVehicle(car, h, { throttle, brake, steer, serviceBrake: true }, dt, collision)
    stepHook(run, car, dt)
    if (run.stage === 'finish' || run.stage === 'miss') return false
  }
  while (frames++ < 36 * hz && run.stage !== 'finish' && run.stage !== 'miss') clock.advance(1 / hz, tick)
  return run
}

test('every car can drive Hicks both ways through the real city with no strikes or cut corners', () => {
  for (const [id, spec] of Object.entries(vehicles.archetypes)) {
    if (spec.kind && spec.kind !== 'car') continue
    for (const side of [-1, 1]) {
      const run = drive(id, side, 60)
      assert.equal(run.stage, 'finish', id + ': ' + run.reason)
      assert.equal(run.side, side)
      assert.ok(run.split < run.elapsed && run.personalBest)
      const raw = JSON.stringify({ car: id, label: spec.label, time: run.elapsed, split: run.split, frames: run.frames })
      const tape = readHicksTape(raw)
      assert.ok(tape && raw.length < 8192)
      assert.ok(tape.frames.some(frame => frame[4]))
      assert.equal(tapePose(tape, tape.time).z, 0)
      assert.ok(Math.abs(tapePose(tape, run.split).z - (course.exit - course.grid)) < .1)
    }
  }
})

test('Hicks rewards carrying speed, punishes overdriving, and times on simulation ticks', () => {
  const times = [24, 30, 60, 120].map(hz => drive('grand-tourer', 1, hz, 11))
  for (const t of times) {
    assert.equal(t.stage, 'finish')
    assert.equal(t.elapsed, times[0].elapsed)
    assert.equal(t.split, times[0].split)
    assert.deepEqual(t.frames, times[0].frames)
  }
  assert.ok(drive('grand-tourer', 1, 60, 8).elapsed > times[0].elapsed + 1)
  const late = drive('box-truck', 1, 60, 14)
  assert.equal(late.stage, 'miss')
  assert.equal(late.personalBest, false)
})

test('swap every chassis twice on the real Hicks grid, holding still with the lane clear', () => {
  const fleet = Object.entries(vehicles.archetypes).filter(([, spec]) => !spec.kind || spec.kind === 'car')
    .map(([id, spec], i) => ({
      mesh: makeVehicle(vehicles, id, 'hicks', new THREE.MeshStandardMaterial(), atlas, {}),
      x: i * 10, z: 40, yaw: 0, kind: 'car', speed: 0, lateral: 0, angularVel: 0, handling: spec.handling,
    }))
  const clear = pose => hookClearance(pose, collision.query(pose.x, pose.z, 8))
  let current
  for (const car of [...fleet, ...fleet]) {
    const plan = hookParking(course, car, current, fleet, clear)
    assert.ok(plan)
    assert.equal(plan.length, current ? 1 : 0)
    for (const { vehicle, x, z, yaw } of plan) Object.assign(vehicle, { x, z, yaw, occupied: false })
    Object.assign(car, { x: course.x, z: course.grid, yaw: 0, driven: true, occupied: true })
    const run = startHook(course)
    for (let i = 0; i < 60; i++) {
      stepVehicle(car, car.handling, { throttle: 0, brake: 0, steer: 0, serviceBrake: true }, 1/60, collision)
      stepHook(run, car, 1/60)
    }
    assert.deepEqual([run.stage, car.x, car.z, car.speed], ['ready', course.x, course.grid, 0])
    current = car
  }
})

test('only a new best reaches the Room TV, and the same chassis races a non-solid ghost on reload', async t => {
  const { initHicks } = await import('../game/hicks.js')
  const { spawnVehicle, player } = await import('../game/player.js')
  const { actorCollisionBodies } = await import('../engine/actor-collisions.js')
  // Stand in for the HUD and storage. Feed the recorded city drives above
  // through the actual time trial, including its start and teardown paths.
  class Element extends EventTarget {
    dataset = {}
    setAttribute() {}
    toggleAttribute() {}
    append() {}
    querySelector() { return {} }
    querySelectorAll() { return [new Element(), new Element()] }
  }
  window.addEventListener = () => {}
  globalThis.document = { createElement: () => new Element(), getElementById: () => null }
  const records = new Map()
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true, value: { getItem: key => records.get(key), setItem: (key, value) => records.set(key, value) },
  })
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else delete globalThis.localStorage
    delete globalThis.document
    delete window.addEventListener
  })
  data.vehicles = vehicles
  initCamera(1)
  player.group = new THREE.Group()
  const view = new THREE.Scene()
  const ride = spawnVehicle(view, { actor: new THREE.MeshStandardMaterial() }, atlas, 'grand-tourer', 0, 0, 0, 'hicks')
  const args = { scene: view, graph: city.graph, vehicles: [ride], panel: new Element(), available: () => true, resetClock() {}, collision }
  function playback(hicks, run) {
    hicks.start(ride)
    assert.ok(hicks.active())
    let elapsed = 0
    for (const [ms, x, z, yaw, brake] of run.frames.slice(1)) {
      Object.assign(ride, { x: course.x + x / 100, z: course.grid + z / 100, yaw: yaw / 1000, brakePressure: brake, speed: 10 })
      hicks.update((ms - elapsed) / 1000)
      elapsed = ms
    }
  }
  const trial = initHicks(args)
  playback(trial, drive('grand-tourer', 1, 60, 11))
  trial.clear()
  const first = records.get(HICKS_TAPE)
  assert.equal(readHicksTape(first)?.car, 'grand-tourer')
  const chase = initHicks(args)
  chase.start(ride)
  const markings = () => view.children.find(object => object.visible && object.userData.startCount)
  const hint = markings()
  assert.ok(hint && hint.userData.missing === chase.progress().missing && hint.userData.missing)
  assert.equal(hint.geometry.drawRange.count, hint.userData.startCount)
  assert.equal(hint.userData.startCount - hint.userData.returnCount, 48 * 3)
  const ghost = view.children.find(object => object.userData.replayGhost)
  assert.ok(ghost && !ghost.visible)
  Object.assign(ride, { speed: .1, z: course.grid + .001 })
  for (let i = 0; i < 90; i++) chase.update(1 / 60)
  assert.ok(ghost.visible && ghost.position.z > ride.z + 10)
  assert.equal(ghost.geometry.attributes.position.count, 36)
  assert.ok(ghost.material.forceSinglePass && !ghost.castShadow)
  assert.deepEqual(actorCollisionBodies([ghost], ghost.position.x, ghost.position.z), [])
  chase.clear()
  assert.equal(ghost.visible, false)
  playback(chase, drive('grand-tourer', -1, 60, 8))
  assert.equal(hint.geometry.drawRange.count, hint.userData.returnCount, 'directional hint clears on the way back')
  assert.equal(records.get(HICKS_TAPE), first)
  assert.equal(records.get('raffi-world:hicks:vinyl:v1'), 'both')
  chase.clear()
  chase.start(ride)
  assert.equal(hint.parent, null, 'the second side retires the old lane hint')
  assert.equal(markings().userData.missing, '')
  assert.equal(markings().geometry.drawRange.count, Infinity, 'retry reveals the gold record')
  chase.clear()
  const fresh = new THREE.Scene()
  const oldBest = JSON.stringify({ time: 10, split: 8 })
  records.set('raffi-world:hicks:v1:grand-tourer', oldBest)
  const legacy = initHicks({ ...args, scene: fresh })
  playback(legacy, drive('grand-tourer', 1, 60, 11))
  assert.equal(fresh.children.some(object => object.userData.replayGhost), false, 'a stale ghost cannot claim a faster legacy time')
  assert.equal(records.get('raffi-world:hicks:v1:grand-tourer'), oldBest)
  assert.equal(records.get(HICKS_TAPE), first)
})

test('all 16 extended desktop walks clear the generated sidewalks, including the Hicks waterfront', () => {
  const { streetWalks } = JSON.parse(fs.readFileSync(new URL('../data/npcs.json', import.meta.url)))
  assert.equal(streetWalks.length, 16)
  for (const { id, points: [from, to] } of streetWalks) {
    const count = Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / .2)
    for (let i = 0; i <= count; i++) {
      const x = from.x + (to.x - from.x) * i / count
      const z = from.z + (to.z - from.z) * i / count
      assert.ok(!resolveCircle(collision, x, z, .4, 4).hit, id + ' crosses a solid at ' + x + ', ' + z)
    }
  }
})

test('a walk with more than two stops is clear all the way round, wherever in the city it is', () => {
  const { streetWalks } = JSON.parse(fs.readFileSync(new URL('../data/npcs.json', import.meta.url)))
  const rounds = streetWalks.filter(({ points }) => points.length > 2)
  assert.ok(rounds.length >= 2)
  for (const { id, points } of rounds) points.forEach((from, i) => {
    const to = points[(i + 1) % points.length]
    assert.equal(moveCircle(collision, from.x, from.z, to.x - from.x, to.z - from.z, .4).hit, false, `${id}: ${from.x},${from.z} to ${to.x},${to.z}`)
  })
})

test('nothing stands on the people or the cabinets of the five relays, or hides them from the stop', () => {
  const { missions } = JSON.parse(fs.readFileSync(new URL('../data/missions.json', import.meta.url)))
  const stops = missions.find(({ id }) => id === 'blackout').objectives.find(({ kind }) => kind === 'goto').points.filter(({ relay }) => relay)
  assert.equal(stops.length, 5)
  const sight = new THREE.Raycaster()
  for (const { x, z, relay, who, cabinet } of stops) {
    assert.equal(resolveCircle(collision, who.x, who.z, .4).hit, false, who.name + ' stands inside something')
    assert.equal(resolveCircle(collision, cabinet.x, cabinet.z, .4).hit, false, relay + "'s cabinet stands inside something")
    for (const [name, spot, height] of [[who.name, who, 1.3], [relay + "'s cabinet", cabinet, 1.1]]) {
      const from = new THREE.Vector3(x, 1.6, z), to = new THREE.Vector3(spot.x, height, spot.z).sub(from)
      sight.set(from, to.clone().normalize()); sight.far = to.length()
      const [hit] = sight.intersectObject(scene, true)
      assert.equal(hit?.point.toArray().map(v => +v.toFixed(1)).join(), undefined, 'something stands in front of ' + name)
    }
  }
})
