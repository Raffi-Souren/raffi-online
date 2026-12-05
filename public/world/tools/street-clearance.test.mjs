import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'

// roads.js shares the deterministic RNG with the browser state module, which reads these on import.
globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1 }
globalThis.screen = { width: 1280, height: 720 }

const { buildRoadGraph } = await import('../gen/roads.js')
const world = JSON.parse(fs.readFileSync(new URL('../data/world.json', import.meta.url), 'utf8'))
const graph = buildRoadGraph(world)

/** How far a point sits across a street from its centre line, or null when it is past the street's ends. */
function across(segment, x, z) {
  const [along, side, centre] = segment.horizontal ? [x, z, segment.az] : [z, x, segment.ax]
  const lo = segment.horizontal ? Math.min(segment.ax, segment.bx) : Math.min(segment.az, segment.bz)
  const hi = segment.horizontal ? Math.max(segment.ax, segment.bx) : Math.max(segment.az, segment.bz)
  return along >= lo && along <= hi ? Math.abs(side - centre) : null
}

/** The street whose asphalt (or sidewalk, with `walk`) covers the point, if any. */
function streetAt(x, z, walk) {
  return graph.segments.find((segment) => {
    const d = across(segment, x, z)
    const edge = segment.halfWidth + (walk ? segment.sidewalkWidth ?? world.roadGraph.sidewalkWidth : 0)
    return d !== null && d < edge - 0.05
  })
}

test('no shopfront stands on a street or its sidewalk', () => {
  for (const front of world.storefronts) {
    // Sample the facade across its width: the face, and both ends of the sign.
    const ry = front.ry || 0
    for (const t of [-3.2, 0, 3.2]) {
      const x = front.x + Math.cos(ry) * t
      const z = front.z - Math.sin(ry) * t
      const street = streetAt(x, z, true)
      assert.ok(!street, `${front.id} at (${x.toFixed(1)}, ${z.toFixed(1)}) is on ${street?.name}`)
    }
  }
})

test('no landmark building runs into a street or its sidewalk', () => {
  for (const landmark of world.landmarks) {
    for (const row of landmark.frontage?.rows || []) {
      const yaw = row.yaw || 0, c = Math.cos(yaw), s = Math.sin(yaw)
      const width = (row.bayWidth || 6.8) * (row.count || 4)
      const depth = row.depth || 18
      // Every metre of the row's footprint, the same frame brooklyn.js builds it in.
      for (let u = -width / 2; u <= width / 2 + 1e-6; u += Math.min(1, width / 2)) {
        for (let v = -depth / 2; v <= depth / 2 + 1e-6; v += Math.min(1, depth / 2)) {
          const x = row.x + u * c - v * s
          const z = row.z + u * s + v * c
          const street = streetAt(x, z, true)
          assert.ok(!street, `${landmark.id} row at (${row.x}, ${row.z}) covers (${x.toFixed(1)}, ${z.toFixed(1)}) on ${street?.name}`)
        }
      }
    }
  }
})

test('every street door lets you out on the pavement, not into traffic', () => {
  for (const room of world.interiors) {
    if (!room.exit || room.train) continue
    const street = streetAt(room.exit.x, room.exit.z, false)
    assert.ok(!street, `${room.id} lets out at (${room.exit.x}, ${room.exit.z}) on the asphalt of ${street?.name}`)
  }
})
