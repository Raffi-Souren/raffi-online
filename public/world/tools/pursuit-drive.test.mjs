import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
globalThis.location = { search: '' }; globalThis.matchMedia = () => ({ matches: false }); globalThis.window = { devicePixelRatio: 1 }; globalThis.screen = { width: 1280, height: 720 }
const { buildRoadGraph, isOnRoad } = await import('../gen/roads.js')
const { CollisionWorld } = await import('../engine/physics.js')
const { createPursuitNav, pursuitRoute, stepPursuitCar } = await import('../game/pursuit-drive.js')
const read = (id) => JSON.parse(fs.readFileSync(new URL(`../data/${id}.json`, import.meta.url), 'utf8'))
const graph = buildRoadGraph(read('world'))
const handling = read('vehicles').archetypes['compliance-sedan'].handling
// The game drives pursuit cars on the traffic lane curves.
const nav = createPursuitNav(graph, read('traffic'))
const dt = 1 / 60
const car = (x, z, yaw) => ({ x, z, yaw, speed: 0, lateral: 0, angularVel: 0, wheel: 0, slip: 0, kind: 'vehicle' })

/** Street node pairs the given distance apart, joined by multi-block routes. */
function routes(min, max, count) {
  const found = []
  for (const a of nav.nodes) for (const b of nav.nodes) {
    if (found.length >= count || found.some((pair) => pair.a === a)) continue
    const d = Math.hypot(a.x - b.x, a.z - b.z)
    if (d < min || d > max || a.edges.length < 2 || b.edges.length < 2) continue
    if (pursuitRoute(nav, a, b).length >= 4) found.push({ a, b })
  }
  assert.equal(found.length, count, 'not enough routes')
  return found
}

test('a pursuit car follows the streets to a target several blocks away', () => {
  for (const { a, b } of routes(180, 320, 4)) {
    // Start on the street out of the first node, facing along the route, as a spawn does.
    const second = pursuitRoute(nav, a, b)[1]
    const cop = car(a.x, a.z, Math.atan2(second.x - a.x, second.z - a.z))
    const world = new CollisionWorld()
    let onRoad = 0, samples = 0, reached = null
    for (let i = 0; i < 60 * 60 && reached === null; i++) {
      stepPursuitCar(cop, { x: b.x, z: b.z, speed: 0 }, nav, handling, 18, dt, world)
      if (i % 15 === 0) { samples++; if (isOnRoad(graph, cop.x, cop.z, 2.5)) onRoad++ }
      if (Math.hypot(cop.x - b.x, cop.z - b.z) < 8) reached = i * dt
    }
    const where = `${a.id} to ${b.id}`
    assert.ok(reached !== null, `${where}: never reached the target (ended ${Math.hypot(cop.x - b.x, cop.z - b.z).toFixed(0)} m away)`)
    // Cutting a corner across a block is how a pursuit car ends up in a building.
    assert.ok(onRoad / samples > 0.92, `${where}: left the streets, ${onRoad}/${samples} samples on a road`)
  }
})

test('a pursuit car facing away from its target turns round and gets there', () => {
  const node = nav.nodes.find((n) => n.edges.length >= 2)
  const edge = node.edges[0], other = nav.network.nodes.get(edge.a === node.id ? edge.b : edge.a)
  // Target 30 m down one street; the car starts pointing the opposite way.
  const dx = (other.x - node.x) / edge.length, dz = (other.z - node.z) / edge.length
  const target = { x: node.x + dx * 30, z: node.z + dz * 30, speed: 0 }
  const cop = car(node.x, node.z, Math.atan2(-dx, -dz))
  let reached = false
  for (let i = 0; i < 60 * 25 && !reached; i++) {
    stepPursuitCar(cop, target, nav, handling, 18, dt, new CollisionWorld())
    reached = Math.hypot(cop.x - target.x, cop.z - target.z) < 6
  }
  assert.ok(reached, 'never came about')
})

test('a pursuit car pinned against a wall backs out instead of grinding into it', () => {
  const world = new CollisionWorld()
  world.add({ type: 'box', x: 0, z: 3.4, hx: 4, hz: 0.5 })
  const cop = car(0, 0, 0)
  const empty = createPursuitNav(null)
  let backedOff = false
  for (let i = 0; i < 60 * 6 && !backedOff; i++) {
    stepPursuitCar(cop, { x: 0, z: 30, speed: 0 }, empty, handling, 18, dt, world)
    backedOff = cop.z < -1.5 && cop.speed < 0
  }
  assert.ok(backedOff, `stayed pinned at z ${cop.z.toFixed(2)}`)
})

// Seen at Heat 4 outside Downtown Dig: three patrol cars met at a corner, each
// took the other two for a finished surround, and none moved again.
test('patrol cars that meet at a corner a block short of you sort themselves out', () => {
  const cops = [[214.7, -269.59, 3.083], [217.77, -267.36, 2.49], [218.33, -271.67, 4.619]].map(([x, z, yaw]) => car(x, z, yaw))
  const spots = [[220, -189], [223.9, -205.5], [216.1, -205.5]].map(([x, z]) => ({ x, z, speed: 0 }))
  const body = (cop) => ({ type: 'box', tag: 'vehicle', x: cop.x, z: cop.z, hx: 1, hz: 2.35, ry: -cop.yaw })
  const world = new CollisionWorld()
  for (let i = 0; i < 60 * 30; i++) {
    cops.forEach((cop, k) => stepPursuitCar(cop, spots[k], nav, handling, 20, dt, world, cops.filter((other) => other !== cop).map(body)))
  }
  const short = cops.map((cop, k) => Math.round(Math.hypot(cop.x - spots[k].x, cop.z - spots[k].z)))
  assert.ok(short.every((gap) => gap < 16), `still ${short.join(', ')} m short`)
})
