import { hicksTurnaround } from '../gen/shoreline.js'

/** Keep traffic, mission spawns and seeded lots on their established graph.
 * The navigator also knows about the new public drive to the pier. */
export function waterfrontMap(graph, world) {
  const stop = hicksTurnaround(world)
  if (!stop) return graph
  const { x, z, startZ, radius } = stop
  const a = x + '|' + startZ, b = x + '|' + z
  const last = graph.nodes.get(a)
  if (last?.edges.length !== 1 || last.edges[0].horizontal || graph.nodes.has(b)) return graph
  const { lanes, name } = last.edges[0]
  const spur = { a, b, lanes, name, ax: x, az: startZ, bx: x, bz: z,
    halfWidth: graph.halfWidthAt(lanes), horizontal: false, length: z - startZ, bulb: radius }
  const nodes = new Map(graph.nodes)
  nodes.set(a, { ...last, edges: [...last.edges, spur] })
  nodes.set(b, { id: b, x, z, edges: [spur] })
  return { ...graph, nodes, edges: [...graph.edges, spur], segments: [...graph.segments, spur] }
}

/** Map and HUD only. Follow the cobbles between the two towers off Court
 * and stop at the open plaza. This is no through road for traffic. */
export function navigationMap(graph, world) {
  const map = waterfrontMap(graph, world)
  const path = world.landmarks?.find(l => l.fulton)?.fulton.approach
  if (!path?.length) return map
  const [start, ...rest] = path.map(([x, z]) => ({ id: x + '|' + z, x, z, edges: [] }))
  const court = map.nodes.get(start.id)
  if (!court || rest.some(p => map.nodes.has(p.id))) return map
  const nodes = new Map(map.nodes)
  let from = { ...court, edges: [...court.edges] }
  nodes.set(from.id, from)
  const additions = []
  for (const to of rest) {
    const dx = to.x - from.x, dz = to.z - from.z
    const edge = { a: from.id, b: to.id, ax: from.x, az: from.z, bx: to.x, bz: to.z,
      name: 'FULTON ST', lanes: 1, halfWidth: 2.8, horizontal: Math.abs(dx) > Math.abs(dz), length: Math.hypot(dx, dz) }
    from.edges.push(edge)
    to.edges.push(edge)
    nodes.set(to.id, to)
    additions.push(edge)
    from = to
  }
  return { ...map, nodes, edges: [...map.edges, ...additions], segments: [...map.segments, ...additions] }
}
