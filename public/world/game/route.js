/**
 * RAFFI WORLD — the way to a waypoint, as the minimap draws it.
 *
 * Streets first, the way a sat-nav reads a city: from wherever the player is
 * to the nearest stretch of street they can actually reach, along the street
 * network, and off again at the street nearest the goal. The way on and the
 * way off are points on a street, not the nearest junction, which can sit
 * behind the player or on the far side of a building. A goal close by, or
 * along the street the player is already on, is a straight line.
 * No DOM and no rendering.
 */

import { cameraBoomFraction } from '../engine/camera-obstruction.js'

/** Driving across open ground (a plaza, a lot) counts for this much more than street. */
const OFF_STREET = 1.4

/**
 * True when nothing big (a building, a wall, a tower base) stands between a
 * and b. Benches, bins and poles are driven round, not routed round.
 */
export function openGround(world, a, b, halfWidth = 1.5) {
  if (!world) return true
  const length = Math.hypot(b.x - a.x, b.z - a.z)
  const big = world.query((a.x + b.x) / 2, (a.z + b.z) / 2, length / 2 + 2, [])
    .filter((c) => (c.type === 'box' ? Math.max(c.hx, c.hz) >= 3 : c.type === 'circle' && c.r >= 3))
  return cameraBoomFraction({ x: a.x, y: 1, z: a.z }, { x: b.x, y: 1, z: b.z }, big, halfWidth) >= 1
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
export function planRoute(graph, from, to, { clear = () => true, near = 45 } = {}) {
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
