import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import * as THREE from 'three'
import { cameraBoomFraction } from '../engine/camera-obstruction.js'
import { FLYER_BOARD, TAG_SPOT, TESS_SPOT } from '../game/last-record-core.js'
import { LOFT, loftColliders } from '../game/loft-layout-core.js'
import { mapPlaces } from '../game/minimap-details.js'
import { PARK_ENTRANCES, PARK_LOCALS, parkColliders } from '../game/park-core.js'
import { openGround, planRoute } from '../game/route.js'
import { wallSites } from '../game/school-core.js'

globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1 }
const { data, state } = await import('../engine/state.js')
const { CollisionWorld, moveCircle, resolveCircle } = await import('../engine/physics.js')
const { buildWorld } = await import('../gen/world.js')
const { buildSkateRails } = await import('../gen/skate-park.js')
const { hicksTurnaround } = await import('../gen/shoreline.js')
const { waterfrontMap, navigationMap } = await import('../game/waterfront-map.js')
const { initArcade } = await import('../game/arcade.js')
const { initLabFronts } = await import('../game/lab-fronts.js')
const { initNewsstand } = await import('../game/newsstand.js')
const { initStorefronts } = await import('../game/storefronts.js')
const { initNightSchool } = await import('../game/night-school.js')
const { currentRoute, initHud, setWaypoint, updateHud } = await import('../game/hud.js')

for (const name of ['world', 'props', 'blocks', 'npcs']) {
  data[name] = JSON.parse(readFileSync(new URL('../data/' + name + '.json', import.meta.url)))
}
const { world } = data
const atlas = { uv: () => [0, 0, 1, 1], uvAt: (_rect, u, v) => [u, v], shopCount: 8 }
const scene = new THREE.Scene(), collision = new CollisionWorld()
const city = buildWorld({ data, atlas, scene, materials: {}, grade: 'dusk' })
const nav = waterfrontMap(city.graph, world)
const map = navigationMap(city.graph, world)
const sites = wallSites(world)
const at = id => sites.find(s => s.id === id).at
const stop = hicksTurnaround(world)
const route = (from, to) => planRoute(nav, from, to, { clear: (a, b) => openGround(collision, a, b), collision })
const walk = (a, b, radius = .55, solids = collision) =>
  moveCircle(solids, a.x, a.z, b.x - a.x, b.z - a.z, radius)

// Use the actual wall creation, meshes and oriented solids. Only canvas
// painting and dialog controls are stubbed for these Node geometry tests.
const context = new Proxy({}, { get: () => () => ({ width: 0, addColorStop() {} }) })
const element = () => ({ style: {}, getContext: () => context, append() {}, setAttribute() {}, querySelector: element })
globalThis.document = { createElement: element, body: element(), addEventListener() {} }
collision.addAll(city.collision)
collision.addAll(parkColliders())
collision.addAll(loftColliders())
for (const bin of world.heroProps) collision.add({ type: 'circle', x: bin.x, z: bin.z, r: .36 })
collision.add({ ...FLYER_BOARD, type: 'box', z: FLYER_BOARD.z - .03, tag: 'flyer-board' })
collision.add({ type: 'box', x: -333, z: -406, hx: 1.2, hz: .625, tag: 'print-table' })
initArcade({ scene, atlas, materials: {}, collision })
initLabFronts({ scene, collision })
initNewsstand({ scene, collision })
initStorefronts({ scene, collision })
buildSkateRails(scene, {}, atlas, {}, collision, world.skatePark)
const school = initNightSchool(world, scene, collision, {})
scene.updateMatrixWorld(true)
const walls = new CollisionWorld()
walls.addAll(collision.all.filter(c => c.tag === 'mural'))

test('the public drive connects to Hicks for navigation without changing the traffic graph', () => {
  const { x, startZ, z, radius } = stop
  const a = x + '|' + startZ, b = x + '|' + z
  assert.equal(city.graph.nodes.get(a).edges.length, 1)
  assert.equal(city.graph.nodes.has(b), false)
  assert.equal(nav.nodes.size, city.graph.nodes.size + 1)
  assert.equal(nav.segments.length, city.graph.segments.length + 1)
  assert.equal(waterfrontMap(nav, world), nav)
  const spur = nav.segments.find(s => s.b === b)
  assert.equal(spur.bulb, radius)
  assert.equal(spur.name, 'HICKS ST')
  assert.equal(spur.length, z - startZ)
  for (const id of [a, b]) assert.ok(nav.nodes.get(id).edges.includes(spur))
  const pin = at('hicks-wall')
  const path = route({ x, z: startZ - 25 }, pin)
  assert.deepEqual(path.slice(-2), [{ x, z: pin.z }, pin])
  for (let i = 1; i < path.length; i++) assert.equal(walk(path[i - 1], path[i], 1.7).hit, false)
})

test('each Night School pin reaches a visible, solid mural from its painted side', () => {
  assert.equal(sites.length, 3)
  assert.equal(walls.all.length, sites.length)
  state.mode = 'foot'
  for (const site of sites) {
    const board = scene.getObjectByName(site.id)
    Object.assign(state.player, site.at)
    assert.equal(school.context()?.target, site)
    assert.equal(resolveCircle(collision, site.at.x, site.at.z, .55).hit, false)
    const eye = new THREE.Vector3(site.at.x, site.base + 1.6, site.at.z)
    for (const u of [-2.8, -1.4, 0, 1.4, 2.8]) {
      const point = board.localToWorld(new THREE.Vector3(u, 0, .09))
      const ray = new THREE.Raycaster(eye, point.clone().sub(eye).normalize())
      const hit = ray.intersectObject(scene)[0]
      assert.equal(hit.object.name, site.id)
      assert.ok(hit.point.distanceTo(point) < .001)
    }
    const stop = walk(site.at, board.position)
    assert.ok(stop.hit && Math.abs(Math.hypot(stop.x - board.position.x, stop.z - board.position.z) - .64) < .001)
  }
})

test('walls leave the three Loft approaches, Crib rides, skaters and local pedestrian paths clear', () => {
  for (const target of Object.values(LOFT.starts)) {
    assert.equal(walk({ x: target.x, z: -145 }, target).hit, false)
  }
  for (const ride of world.landmarks.find(l => l.type === 'mobility-hub').rides) {
    assert.equal(resolveCircle(collision, ride.at.x, ride.at.z, 1.7).hit, false, ride.id)
  }
  for (const p of [TESS_SPOT, TAG_SPOT, world.skatePark.board]) {
    assert.equal(resolveCircle(collision, p.x, p.z, .55).hit, false)
  }
  for (const rail of world.skatePark.rails) {
    assert.equal(walk({ x: rail.x1, z: rail.z1 }, { x: rail.x2, z: rail.z2 }, 1.4, walls).hit, false)
  }
  for (const { from, to } of PARK_LOCALS) assert.equal(walk(from, to, .55, walls).hit, false)
  for (const { id, points } of data.npcs.neighborhoodActivities) {
    for (let i = 0; i < points.length; i++) {
      assert.equal(walk(points[i], points[(i + 1) % points.length], .55, walls).hit, false, id)
    }
  }
})

test('walking routes between all named map stops clear the generated city and street activities', () => {
  const places = [...mapPlaces(world), { ...LOFT.starts.stairs, label: 'Blue Loft' }]
  assert.equal(places.filter(p => p.kind === 'mural').length, 3)
  for (const roads of [nav, map]) for (const from of places) for (const to of places) {
    if (from === to) continue
    const points = planRoute(roads, from, to, { clear: (a, b) => openGround(collision, a, b), collision })
    assert.deepEqual(points[0], { x: from.x, z: from.z })
    assert.deepEqual(points.at(-1), { x: to.x, z: to.z })
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i]
      const radius = Math.hypot(b.x - a.x, b.z - a.z) / 2 + 1
      const nearby = collision.query((a.x + b.x) / 2, (a.z + b.z) / 2, radius)
      assert.equal(cameraBoomFraction({ ...a, y: .6 }, { ...b, y: .6 }, nearby, .55), 1,
        from.label + ' to ' + to.label + ' blocked at ' + JSON.stringify([a, b]))
    }
  }
})

test('the HUD leads through the sports gate and retires a short turn as the walker arrives', () => {
  const pin = at('rail-wall'), gate = PARK_ENTRANCES[1]
  Object.assign(state.player, { x: pin.x, z: gate.z + 8 })
  initHud({ minimapCanvas: { width: 200, height: 200, getContext: () => context } }, nav, collision)
  setWaypoint(pin, 'Skate Park', 'map')
  const path = currentRoute()
  assert.ok(path.some(p => p.x === gate.x && p.z > gate.z))
  assert.ok(path.some(p => p.x === gate.x && p.z < gate.z))
  for (let i = 1; i < path.length; i++) assert.equal(walk(path[i - 1], path[i]).hit, false)
  state.frame = 3
  Object.assign(state.player, path[1])
  updateHud(1 / 60)
  const next = currentRoute()[1]
  assert.ok(Math.hypot(next.x - state.player.x, next.z - state.player.z) < 18)
  Object.assign(state.player, next)
  updateHud(1 / 60)
  assert.notDeepEqual(currentRoute()[1], next)
  assert.deepEqual(currentRoute().at(-1), pin)
  for (const dz of [17, 5, 1, 0]) {
    const [here, ahead] = route({ x: gate.x, z: gate.z + dz }, pin)
    assert.ok(ahead.z < here.z, 'a recalculation at the gate should keep going into the park')
  }
})

test('the concrete park matches the wheel supports from the kickers through the quarterpipe lip', () => {
  const mesh = scene.getObjectByName('waterfront-skate-rails')
  const ray = new THREE.Raycaster()
  const bank = collision.all.filter(c => c.type === 'ramp' && c.tag?.startsWith('skate-') && c.tag !== 'skate-plaza-floor')
  assert.equal(bank.filter(c => c.tag.startsWith('skate-kicker')).length, 2)
  assert.equal(bank.find(c => c.tag === 'skate-stairs-five').steps, 5)
  const quarter = bank.filter(c => c.tag.startsWith('skate-quarter'))
  assert.equal(quarter.length, 8)
  assert.ok(Math.abs(quarter.at(-1).baseHeight + quarter.at(-1).h - world.skatePark.ground.height - 2.2) < 1e-6)
  for (const c of bank) {
    const x = c.x + .56
    for (let i = 0; i < 5; i++) {
      const z = c.z + c.d * ((i + .5) / 5 - .5)
      ray.set(new THREE.Vector3(x, 5, z), new THREE.Vector3(0, -1, 0))
      const hit = ray.intersectObject(mesh)[0]
      const floor = resolveCircle(collision, x, z, .1)
      assert.equal(floor.hit, false, c.tag)
      assert.ok(hit && Math.abs(hit.point.y - floor.y) < .001, c.tag + ' at ' + z)
    }
  }
  assert.ok(mesh.geometry.index.count / 3 < 1000)
})

test('street grind targets follow cut pavement and rotated benches without duplicating district seams', () => {
  const rails = collision.skateRails
  assert.equal(new Set(rails.map(r => r.id)).size, rails.length)
  assert.ok(rails.filter(r => r.id.startsWith('curb:')).length > 100)
  const benches = collision.all.filter(c => c.tag === 'bench' || c.tag === 'park-bench')
  assert.ok(benches.length > 2)
  for (const c of benches) {
    const r = rails.find(rail => rail.id === c.skateRailId)
    assert.ok(Math.abs(Math.hypot(r.x2 - r.x1, r.z2 - r.z1) - 2 * c.hx) < .001)
  }
  for (const c of collision.all.filter(c => c.curb)) {
    const r = c.curb
    assert.equal(r.height, world.roadGraph.curbHeight)
    assert.ok(Math.abs(Math.hypot(r.x2 - r.x1, r.z2 - r.z1) - Math.max(c.w, c.d)) < .001)
  }
})

test('the navigator uses the paved passage off Court in both directions without rerouting traffic', () => {
  const job = JSON.parse(readFileSync(new URL('../data/missions.json', import.meta.url))).missions.find(m => m.id === 'deal-clock')
  const fromCourt = { x: -100, z: -250 }
  const stops = job.objectives.find(o => o.kind === 'goto-vehicle').points
  const directions = (a, b) => planRoute(map, a, b, { clear: (x, z) => openGround(collision, x, z), collision })
  const trips = [[fromCourt, job.marker], [job.marker, fromCourt], [job.startVehicle.at, stops[0]]]
  for (const [a, b] of trips) {
    const path = directions(a, b)
    let metres = 0
    for (let i = 1; i < path.length; i++) {
      metres += Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z)
      assert.equal(walk(path[i - 1], path[i], 1.6).hit, false)
    }
    assert.ok(metres < 170, 'took a ' + Math.round(metres) + 'm detour')
  }
  for (const [i, stop] of stops.entries()) {
    const from = i ? stops[i - 1] : job.startVehicle.at
    assert.deepEqual(directions(from, stop), route(from, stop), 'the new turn changed delivery ' + (i + 1))
  }
  for (const x of [-100, -87, -72, -48, -36, -22, 0, 20]) {
    const [here, turn] = directions({ x, z: x >= -87 && x <= -36 ? -254 : -250 }, job.marker)
    assert.ok(turn.x > here.x, 'directions turned around at ' + x)
  }
  assert.equal(navigationMap(map, world), map)
  assert.equal(city.graph.nodes.get('-100|-250').edges.length, 3)
  assert.equal(city.graph.nodes.has('-87|-254'), false)
  assert.equal(city.graph.segments.some(s => s.b === '-87|-254'), false)
  assert.ok(map.nodes.has('-87|-254'))
})
