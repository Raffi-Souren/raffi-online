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
