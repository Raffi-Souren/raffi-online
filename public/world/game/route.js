/**
 * RAFFI WORLD — the way to a waypoint, as the minimap draws it.
 *
 * Streets first, the way a sat-nav reads a city: from wherever the player is
 * to the nearest stretch of street they can actually reach, along the street
 * network, and off again at the street nearest the goal. The way on and the
 * way off are points on a street, not the nearest junction, which can sit
 * behind the player or on the far side of a building. Check the resulting
 * line against street furniture and fenced entrances on the way.
 * No DOM and no rendering.
 */

import { cameraBoomFraction } from '../engine/camera-obstruction.js'
import { PARK_ENTRANCES, PARK_FENCES } from './park-core.js'

/** Driving across open ground (a plaza, a lot) counts for this much more than street. */
const OFF_STREET = 1.4
const parkX = PARK_FENCES.flatMap(f => [f.x1, f.x2])
const parkZ = PARK_FENCES.flatMap(f => [f.z1, f.z2])
const west = Math.min(...parkX), east = Math.max(...parkX)
const north = Math.min(...parkZ), south = Math.max(...parkZ)
const inPark = p => p.x > west && p.x < east && p.z < south && p.z > north

/** A bench or a pole is driven round. More of them than this is a place with people in it. */
const LOOSE = 2
/**
 * True when nothing big (a building, a wall, a tower base) stands between a
 * and b, and the ground is not laid out with small things: an outdoor cinema
 * or a market is somewhere to go round, however short the way through.
 */
export function openGround(world, a, b, halfWidth = 1.5) {
  if (!world) return true
  const length = Math.hypot(b.x - a.x, b.z - a.z)
  const big = [], small = []
  for (const c of world.query((a.x + b.x) / 2, (a.z + b.z) / 2, length / 2 + 2, [])) {
    if (c.type === 'box' ? Math.max(c.hx, c.hz) >= 3 : c.type === 'circle' && c.r >= 3) big.push(c)
    else if (c.type === 'box' || c.type === 'circle') small.push(c)
  }
  const free = (list, y) => cameraBoomFraction({ x: a.x, y, z: a.z }, { x: b.x, y, z: b.z }, list, halfWidth) >= 1
  if (!free(big, 1)) return false
  let met = 0
  return small.every(c => free([c], 0.4) || ++met <= LOOSE)
}

/** Where p meets street s: the nearest point on it, and how far away that is. */
function meet(s, p) {
  const vx = s.bx - s.ax, vz = s.bz - s.az, length = vx * vx + vz * vz
  const t = length ? Math.max(0, Math.min(1, ((p.x - s.ax) * vx + (p.z - s.az) * vz) / length)) : 0
  const x = s.ax + vx * t, z = s.az + vz * t
  return { s, x, z, d: Math.hypot(p.x - x, p.z - z) }
}

/**
 * The ways from p onto the streets, nearest first: the closest point of each
 * nearby street, kept when p is already on that street or can reach it in a
 * straight line. With none reachable, the nearest street all the same.
 */
export function waysOn(segments, p, clear = () => true, count = 4) {
  const near = segments.map((s) => meet(s, p)).sort((a, b) => a.d - b.d).slice(0, 12)
  const ways = []
  for (const way of near) {
    way.on = way.d <= way.s.halfWidth + 4
    if (way.on || clear(p, way)) ways.push(way)
    if (ways.length >= count) break
  }
  if (!ways.length && near.length) ways.push(near[0])
  return ways
}

/**
 * The route from `from` to `to` over a road graph ({ nodes, segments }), as
 * points to draw: [from, way on?, junctions…, way off?, to]. `clear(a, b)`
 * says whether open ground between two points can be crossed.
 */
export function planRoute(graph, from, to, { keep = [], ...how } = {}) {
  return stayOn(keep, plan(graph, from, to, how), from, how.clear, how.collision)
}
function plan(graph, from, to, { clear = () => true, near = 45, collision } = {}) {
  // Stay on the approach once the walker reaches the park. A turn beside
  // the fence can otherwise send them back to the nearest arterial.
  const atPark = collision && (inPark(from) || inPark(to))
  const route = streetRoute(graph, from, to, clear, atPark ? Math.max(near, east - west) : near)
  if (!collision) return route
  const points = [route[0]]
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1], b = route[i]
    points.push(...walkAround(collision, a, b), b)
  }
  return tidy(points)
}

/** How far off its own line the route still expects you back, and how much longer a new one must be to look like a change of mind. */
const ASTRAY = 45, LONGER = 25
const lengthOf = (points) => points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - points[i].x, p.z - points[i].z), 0)
/**
 * Redone every few metres, a route across a plaza can go from "straight over"
 * to "round the block" because of one wide turn. While the old line is still
 * in reach, and the new one is far longer, keep the old one from here.
 */
export function stayOn(old, next, at, clear = () => true, collision) {
  if (old.length < 2 || Math.hypot(old.at(-1).x - next.at(-1).x, old.at(-1).z - next.at(-1).z) > 0.5) return next
  let best = null
  for (let i = 1; i < old.length; i++) {
    const a = old[i - 1], b = old[i], { x, z, d } = meet({ ax: a.x, az: a.z, bx: b.x, bz: b.z }, at)
    if (!best || d < best.d) best = { x, z, d, i }
  }
  if (best.d > ASTRAY) return next
  const join = { x: best.x, z: best.z }, kept = tidy([{ x: at.x, z: at.z }, join, ...old.slice(best.i)])
  if (lengthOf(next) <= lengthOf(kept) + LONGER || !clear(at, join)) return next
  // The broad street search tolerates small props. Check the new leg at
  // walking width, using the actual first bend if tidy dropped the join.
  if (collision) {
    const b = kept[1], span = Math.hypot(b.x - at.x, b.z - at.z)
    const near = collision.query((at.x + b.x) / 2, (at.z + b.z) / 2, span / 2 + 1)
    if (!walkable(at, b, near)) return next
  }
  return kept
}

const walkable = (p, q, near) => cameraBoomFraction({ ...p, y: .6 }, { ...q, y: .6 }, near, .56) >= 1

/** The street search intentionally ignores small objects. Check the actual
 * route at walking width when the map recalculates, including short trips. */
function walkAround(world, a, b) {
  const dx = b.x - a.x, dz = b.z - a.z, span = Math.hypot(dx, dz)
  if (span < .5) return []
  const centerX = (a.x + b.x) / 2, centerZ = (a.z + b.z) / 2
  const near = world.query(centerX, centerZ, span / 2 + 1)
  const free = (p, q) => walkable(p, q, near)
  if (free(a, b)) return []

  // Go through an actual gate, then use the broad aisle between the
  // benches and the flatbar. The nearest gate can be on the tennis side
  // of a second fence. Test each leg in both directions of travel.
  if (inPark(a) || inPark(b)) {
    const [inside, outside] = inPark(a) ? [a, b] : [b, a]
    // Bound all tested bends, including trips from the far side of the
    // tennis court around the outside of the fence to the next gate.
    world.query(centerX, centerZ, span / 2 + 45, near)
    const aisle = { x: inside.x, z: south - 5 }
    if (inPark(outside)) {
      const turn = { x: outside.x, z: aisle.z }
      if (free(a, aisle) && free(aisle, turn) && free(turn, b)) return [aisle, turn]
    } else {
      for (const { x, z } of PARK_ENTRANCES) {
        if (Math.abs(inside.x - x) > 40) continue
        const entry = { x, z: z + 6 }, exit = { x, z: aisle.z }
        if (!free(inside, aisle) || !free(aisle, exit) || !free(exit, entry)) continue
        const path = [aisle, exit]
        if (outside.z > entry.z || !free(exit, outside)) {
          path.push(entry)
          if (!free(entry, outside)) {
            const turn = { x: outside.x, z: entry.z }
            if (!free(entry, turn) || !free(turn, outside)) continue
            path.push(turn)
          }
        }
        return a === inside ? path : path.reverse()
      }
    }
  }

  // Try a bounded sidestep around the obstruction before falling back
  // to the street line. Common cases are trees, a mural or a door behind
  // a building corner. Avoid a second path search through the city.
  world.query(centerX, centerZ, span / 2 + 13, near)
  for (const offset of [1.5, -1.5, 3, -3, 6, -6, 9, -9, 12, -12]) {
    const x = offset * dz / span, z = -offset * dx / span
    const p = { x: a.x + x, z: a.z + z }, q = { x: b.x + x, z: b.z + z }
    const first = free(a, p), last = free(q, b)
    if (first && free(p, b)) return [p]
    if (last && free(a, q)) return [q]
    if (first && last && free(p, q)) return [p, q]
  }
  return []
}

function streetRoute(graph, from, to, clear, near) {
  const start = { x: from.x, z: from.z }, end = { x: to.x, z: to.z }
  const straight = [start, end]
  const segments = graph?.segments || []
  const span = Math.hypot(end.x - start.x, end.z - start.z)
  if (!segments.length || !graph.nodes?.size || span < near) return straight
  const cost = (way) => (way.on ? way.d : way.d * OFF_STREET)
  const ons = waysOn(segments, start, clear)
  const offs = waysOn(segments, end, (a, b) => clear(b, a))

  // Straight across open ground, or along the one street both ends are on.
  let best = { cost: clear(start, end) ? span * OFF_STREET : Infinity, points: straight }
  for (const on of ons) {
    for (const off of offs) {
      if (on.s !== off.s) continue
      const total = cost(on) + Math.hypot(off.x - on.x, off.z - on.z) + cost(off)
      if (total < best.cost) best = { cost: total, points: [start, on, off, end] }
    }
  }

  // Otherwise through the network: shortest path from either end of each way
  // on to either end of each way off (Dijkstra with many starts and goals).
  const reach = new Map(), via = new Map(), entry = new Map()
  for (const on of ons) {
    for (const id of [on.s.a, on.s.b]) {
      const node = graph.nodes.get(id)
      if (!node) continue
      const total = cost(on) + Math.hypot(node.x - on.x, node.z - on.z)
      if (total < (reach.get(id) ?? Infinity)) { reach.set(id, total); entry.set(id, on) }
    }
  }
  const exit = new Map()
  for (const off of offs) {
    for (const id of [off.s.a, off.s.b]) {
      const node = graph.nodes.get(id)
      if (!node) continue
      const total = Math.hypot(node.x - off.x, node.z - off.z) + cost(off)
      if (total < (exit.get(id)?.cost ?? Infinity)) exit.set(id, { cost: total, way: off })
    }
  }
  const done = new Set()
  for (;;) {
    let id = null, d = Infinity
    for (const [key, value] of reach) if (!done.has(key) && value < d) { d = value; id = key }
    if (id === null || d >= best.cost) break
    done.add(id)
    const out = exit.get(id)
    if (out && d + out.cost < best.cost) {
      const ids = [id]
      while (via.has(ids[0])) ids.unshift(via.get(ids[0]))
      const nodes = ids.map((key) => graph.nodes.get(key))
      best = { cost: d + out.cost, points: [start, entry.get(ids[0]), ...nodes, out.way, end] }
    }
    for (const edge of graph.nodes.get(id).edges) {
      const next = edge.a === id ? edge.b : edge.a
      if (done.has(next)) continue
      const total = d + edge.length
      if (total < (reach.get(next) ?? Infinity)) { reach.set(next, total); via.set(next, id) }
    }
  }
  return tidy(best.points)
}

/**
 * Plain points, with the on-street ways dropped (the player or goal is already
 * on that street, so the line runs straight to the next junction) and repeats
 * removed.
 */
function tidy(points) {
  const out = []
  for (let i = 0; i < points.length; i++) {
    const p = points[i]
    if (p.s && p.on) continue
    const last = out.at(-1)
    if (last && Math.hypot(p.x - last.x, p.z - last.z) < 0.5) continue
    out.push({ x: p.x, z: p.z })
  }
  const end = points.at(-1)
  if (out.length < 2 || Math.hypot(out.at(-1).x - end.x, out.at(-1).z - end.z) > 0.5) out.push({ x: end.x, z: end.z })
  return out
}
