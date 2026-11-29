import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
globalThis.location = { search: '' }; globalThis.matchMedia = () => ({ matches: false }); globalThis.window = { devicePixelRatio: 1 }; globalThis.screen = { width: 1280, height: 720 }
const read = (id) => JSON.parse(fs.readFileSync(new URL(`../data/${id}.json`, import.meta.url), 'utf8'))
const { buildRoadGraph, isOnRoad } = await import('../gen/roads.js')
const { placeStreetFurniture } = await import('../gen/props.js')
const { makeBuilderSet } = await import('../gen/builder.js')

test('no street light stands in a roadway, junctions included', () => {
  const world = read('world'), blocks = read('blocks'), props = read('props')
  const graph = buildRoadGraph(world)
  const atlas = { uv: () => [0, 0, 1, 1], uvAt: (_rect, u, v) => [u, v], foliageSources: [] }
  let lights = 0
  for (const district of world.districts) {
    const set = makeBuilderSet(blocks.vertexLighting, atlas)
    for (const collider of placeStreetFurniture(set, atlas, props, district, graph, blocks, world)) {
      if (!String(collider.tag).startsWith('streetlight')) continue
      lights++
      // Lights used to be spaced right up to each segment's end, which put the
      // post in the middle of the crossing road at every junction.
      assert.equal(isOnRoad(graph, collider.x, collider.z, -0.2), false, `${collider.tag} on the road at ${collider.x.toFixed(1)}, ${collider.z.toFixed(1)} (${district.id})`)
    }
  }
  assert.ok(lights > 100, `only ${lights} street lights placed`)
})
