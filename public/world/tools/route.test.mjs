import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
globalThis.location = { search: '' }; globalThis.matchMedia = () => ({ matches: false }); globalThis.window = { devicePixelRatio: 1 }; globalThis.screen = { width: 1280, height: 720 }
const { buildRoadGraph } = await import('../gen/roads.js')
const { CollisionWorld } = await import('../engine/physics.js')
const { planRoute, openGround, stayOn } = await import('../game/route.js')
const { createPursuitNav, stepPursuitCar } = await import('../game/pursuit-drive.js')
const read = (id) => JSON.parse(fs.readFileSync(new URL(`../data/${id}.json`, import.meta.url), 'utf8'))
const graph = buildRoadGraph(read('world'))
const missions = read('missions')

/** A small road graph from node positions and the pairs joined by streets. */
function grid(points, pairs, halfWidth = 5) {
  const nodes = new Map(Object.entries(points).map(([id, [x, z]]) => [id, { id, x, z, edges: [] }]))
  const segments = pairs.map(([a, b]) => {
    const na = nodes.get(a), nb = nodes.get(b)
    const s = { a, b, ax: na.x, az: na.z, bx: nb.x, bz: nb.z, length: Math.hypot(nb.x - na.x, nb.z - na.z), halfWidth }
    na.edges.push(s); nb.edges.push(s)
    return s
  })
  return { nodes, segments }
}
const near = (p, x, z, within = 2) => Math.hypot(p.x - x, p.z - z) < within

test('on a street, the route runs on to the junction ahead, never back to the nearest one behind', () => {
  const g = grid({ A: [0, 0], B: [200, 0], C: [400, 0], N: [0, -200] }, [['A', 'B'], ['B', 'C'], ['A', 'N']])
  // Nearest junction: A, 60 m back. The goal is the far end of the street.
  const route = planRoute(g, { x: 60, z: 1 }, { x: 400, z: 0 })
  assert.ok(!route.some((p) => near(p, 0, 0)), 'went back to the junction behind: ' + JSON.stringify(route))
  assert.ok(near(route.at(-1), 400, 0))
  // A goal along the same street is one straight line.
  assert.equal(planRoute(g, { x: 20, z: 1 }, { x: 180, z: -1 }).length, 2)
})

test('from a plaza, the route joins the street it can reach, not the nearest junction across a building', () => {
  // A block with a T-junction on its south side, and a lobby between the
  // start and that junction; a tower blocks the straight line to the goal.
  const g = grid(
    { NW: [0, 0], NE: [300, 0], SE: [300, 260], T: [150, 260], SW: [0, 260], S: [150, 400] },
    [['NW', 'NE'], ['NE', 'SE'], ['SE', 'T'], ['T', 'SW'], ['SW', 'NW'], ['T', 'S']],
  )
  const world = new CollisionWorld()
  world.add({ type: 'box', x: 150, z: 165, hx: 40, hz: 25, ry: 0 }) // lobby
  world.add({ type: 'box', x: 230, z: 85, hx: 30, hz: 25, ry: 0 }) // tower
  const start = { x: 160, z: 120 }, goal = { x: 300, z: 60 }
  const clear = (a, b) => openGround(world, a, b)
  assert.equal(clear(start, goal), false, 'the test needs the straight line blocked')
  const route = planRoute(g, start, goal, { clear })
  assert.ok(near(route[1], 300, 120), 'did not head out to the east street: ' + JSON.stringify(route))
  assert.ok(near(route.at(-1), 300, 60))
  for (let i = 1; i < route.length; i++) assert.ok(clear(route[i - 1], route[i]), `leg ${i} runs through a building`)
  // Off-street at both ends, with the way clear, it is just a line across.
  assert.equal(planRoute(g, { x: 40, z: 60 }, { x: 120, z: 120 }, { clear }).length, 2)
})

test('a wide turn across a plaza does not send the driver round the block', () => {
  // The way across is open from where they set out and shut from ten metres north of it.
  const goal = { x: 120, z: -120 }, across = [{ x: 48, z: -214 }, goal], round = [{ x: 58, z: -244 }, { x: 220, z: -250 }, { x: 220, z: -120 }, goal]
  const at = { x: 58, z: -244 }, open = () => true, shut = () => false
  assert.deepEqual(stayOn(across, round, at, open), [at, { x: 48, z: -214 }, goal])
  // Partway along a leg, the line is picked up beside the driver, not back at its start.
  const [, join, ...rest] = stayOn([{ x: 0, z: 0 }, { x: 100, z: 0 }, { x: 100, z: 80 }], [{ x: 40, z: 6 }, { x: 40, z: -300 }, { x: 100, z: 80 }], { x: 40, z: 6 }, open)
  assert.deepEqual([join, rest], [{ x: 40, z: 0 }, [{ x: 100, z: 0 }, { x: 100, z: 80 }]])
  // It gives way to anything better, to a wall in between, to somebody who has really left, and to a new pin.
  const shorter = [at, goal]
  assert.equal(stayOn(across, shorter, at, open), shorter)
  assert.equal(stayOn(across, round, at, shut), round)
  assert.equal(stayOn(across, round, { x: -60, z: -250 }, open), round)
  const elsewhere = [at, { x: 220, z: -250 }, { x: 400, z: 20 }]
  assert.equal(stayOn(across, elsewhere, at, open), elsewhere)
  assert.equal(stayOn([], round, at, open), round)
  // The map hands the planner the line it is showing.
  const fresh = planRoute(graph, at, goal, { clear: shut }), kept = planRoute(graph, at, goal, { clear: (a, b) => a === at && b.x === 48, keep: across })
  assert.ok(fresh.length > 3)
  assert.deepEqual(kept, [at, { x: 48, z: -214 }, goal])
})

// Two stadium turns, with just the wall that forces a detour and the small
// obstacle between the walker and the old line.
for (const { tag, at, keep, wall, obstacle } of [
  { tag: 'planter-bed', at: { x: -390, z: 86.3 }, keep: [{ x: -390, z: 68 }, { x: -260, z: 160 }, { x: -260, z: 268 }],
    wall: { x: -340, z: 153 }, obstacle: { x: -384, z: 80, hx: 1.5, hz: 1.5, height: .46 } },
  { tag: 'tailgate', at: { x: -234.56, z: 39.06 }, keep: [{ x: -247.5, z: 52 }, { x: -60, z: 112 }],
    wall: { x: -141, z: 80 }, obstacle: { x: -236.8, z: 47, hx: 1.55, hz: 1.55, height: 2.3 } },
]) {
  test('the gold line rejoins the old route only if it clears the ' + tag, () => {
    const collision = new CollisionWorld()
    collision.add({ type: 'box', ...wall, hx: 3, hz: 3 })
    const clear = (a, b) => openGround(collision, a, b)
    const route = (previous) => planRoute(graph, at, keep.at(-1), { keep: previous, collision, clear })
    const rejoined = route(keep)
    assert.notDeepEqual(rejoined, route(), 'a clear shortcut should still prevent flipping')
    collision.add({ type: 'box', tag, ...obstacle })
    assert.ok(clear(at, rejoined[1]), 'the broad street search allows this small prop')
    assert.deepEqual(route(keep), route(), 'take the walkable detour instead of crossing the prop')
  })
}

test('DEAL CLOCK: the loaner points down a clear way out to the street of its first stop', () => {
  const mission = missions.missions.find((item) => item.id === 'deal-clock')
  const loaner = mission.startVehicle
  const first = mission.objectives.find((item) => item.kind === 'goto-vehicle').points[0]
  // The car faces its first stop, give or take a quarter turn.
  const bearing = Math.atan2(first.x - loaner.at.x, first.z - loaner.at.z)
  assert.ok(Math.abs(Math.atan2(Math.sin(bearing - loaner.yaw), Math.cos(bearing - loaner.yaw))) < Math.PI / 4,
    'the loaner is parked facing away from the first stop')
  // Stand-ins for the plaza's lobby and tower base: the route goes round them.
  const world = new CollisionWorld()
  world.add({ type: 'box', x: 60, z: -220, hx: 38, hz: 22, ry: 0 })
  world.add({ type: 'box', x: 60, z: -300, hx: 21, hz: 21, ry: 0 })
  const clear = (a, b) => openGround(world, a, b)
  const route = planRoute(graph, loaner.at, first, { clear })
  for (let i = 1; i < route.length; i++) assert.ok(clear(route[i - 1], route[i]), `leg ${i} runs through the lobby or the tower`)
  let length = 0
  for (let i = 1; i < route.length; i++) length += Math.hypot(route[i].x - route[i - 1].x, route[i].z - route[i - 1].z)
  assert.ok(length < Math.hypot(first.x - loaner.at.x, first.z - loaner.at.z) * 1.5, `a ${length.toFixed(0)} m detour`)
})

test('a pursuit car in a plaza drives out to the street it can reach instead of at the nearest junction', () => {
  const nav = createPursuitNav(graph, read('traffic'))
  const handling = read('vehicles').archetypes['compliance-sedan'].handling
  const world = new CollisionWorld()
  world.add({ type: 'box', x: 60, z: -220, hx: 38, hz: 22, ry: 0, tag: 'building' })
  world.add({ type: 'box', x: 60, z: -300, hx: 21, hz: 21, ry: 0, tag: 'building' })
  // Parked in the DEAL CLOCK plaza; the nearest junction is behind the tower.
  const cop = { x: 72, z: -258, yaw: Math.PI / 2, speed: 0, lateral: 0, angularVel: 0, wheel: 0, slip: 0, kind: 'vehicle' }
  const target = { x: 220, z: -310, speed: 0 }
  let reached = null, hits = 0
  for (let i = 0; i < 60 * 40 && reached === null; i++) {
    stepPursuitCar(cop, target, nav, handling, 17, 1 / 60, world)
    if ((cop.stuckFrames || 0) === 1) hits++
    if (Math.hypot(cop.x - target.x, cop.z - target.z) < 8) reached = i / 60
  }
  assert.ok(reached !== null, `never got out of the plaza (ended at ${cop.x.toFixed(0)}, ${cop.z.toFixed(0)})`)
  assert.equal(hits, 0, 'drove into the tower or the lobby')
})
