import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import * as THREE from 'three'

globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1 }

const { buildRoadGeometry, buildRoadGraph } = await import('../gen/roads.js')
const { makeBuilderSet } = await import('../gen/builder.js')
const world = JSON.parse(readFileSync(new URL('../data/world.json', import.meta.url)))

test('a single painted quad spans each crossing between the curbs, including narrow side streets and three-lane junctions', () => {
  const graph = buildRoadGraph(world)
  const atlas = { uv: name => name, uvAt: (_, u, v, su) => [u * su, v] }
  const set = makeBuilderSet({}, atlas)
  const corners = [], dashes = []
  const b = set.opaque
  const emit = b.quad.bind(b)
  b.quad = (...args) => {
    emit(...args)
    if (args[1] === '#d8d2be') dashes.push(b.pos.slice(-12))
    if (args[2] === 'crosswalk') corners.push({ xyz: b.pos.slice(-12), uv: b.uvs.slice(-8) })
  }
  buildRoadGeometry(set, atlas, graph, world)
  const width = e => e.width ?? graph.halfWidthAt(e.lanes) * 2
  let i = 0
  for (const node of graph.nodes.values()) {
    if (node.edges.length < 3) continue
    const radius = Math.max(...node.edges.map(width)) / 2 + .2 + 2.4 + 1.6
    for (const dash of dashes) {
      for (let k = 0; k < 12; k += 3) {
        assert.ok(Math.max(Math.abs(dash[k] - node.x), Math.abs(dash[k + 2] - node.z)) >= radius,
          'center dashes stop outside each crossing')
      }
    }
    for (const edge of node.edges) {
      const { xyz, uv } = corners[i++]
      const delta = axis => Math.abs(xyz[3 + axis] - xyz[axis])
      const along = edge.horizontal ? 0 : 2
      const across = 2 - along
      assert.ok(Math.abs(delta(across) - (width(edge) - .6)) < 1e-6, edge.name)
      assert.ok(delta(along) < 1e-6)
      assert.ok(Math.abs(Math.abs(xyz[6 + along] - xyz[along]) - 3.2) < 1e-6)
      const stripes = (uv[2] - uv[0]) * 12
      assert.ok(Number.isInteger(stripes) && stripes <= 12)
      assert.ok(delta(across) / stripes >= 1.05 && delta(across) / stripes <= 1.35)
    }
  }
  assert.equal(corners.length, i)
  assert.ok(i > 50)
})

test('a missed paint download still uses the same atlas cell and asphalt layer with all twelve stripes', async t => {
  const { data } = await import('../engine/state.js')
  const { prepareUrbanSurfaces } = await import('../engine/urban-assets.js')
  data.blocks = { facades: {} }
  const white = {}, crossing = { px: 0, py: 0 }
  t.mock.method(globalThis, 'fetch', async () => ({
    ok: true, json: async () => ({ materials: Array(4).fill({ metersPerRepeat: 2 }) }),
  }))
  t.mock.method(THREE.TextureLoader.prototype, 'loadAsync', async url => {
    if (url.endsWith('crosswalk.webp')) throw new Error('offline')
    return new THREE.Texture({ width: 4 })
  })
  const fills = []
  const ctx = {
    save() {}, restore() {}, drawImage() {}, fillRect(...args) { fills.push(args) },
    getImageData: () => ({ data: new Uint8Array(16) }),
  }
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) }
  const atlas = {
    canvas: { width: 256, getContext: () => ctx }, texture: {},
    uv: name => name === 'crosswalk' ? crossing : white,
  }
  const palette = await prepareUrbanSurfaces(atlas, 'performance')
  assert.deepEqual([...palette.mask.image.data.slice(0, 4)], [128, 255, 255, 0])
  assert.deepEqual(fills[0], [0, 0, 256, 256])
  assert.equal(fills.length - 1, 12)
})

test('the CC0 crossing bake matches its manifest and weighs under 12 KiB', () => {
  const load = name => readFileSync(new URL('../' + name, import.meta.url))
  const { crosswalk } = JSON.parse(load('assets/manifests/hicks-hook.json'))
  const bytes = load(crosswalk.path)
  assert.equal(crosswalk.license, 'CC0-1.0')
  assert.ok(load(crosswalk.source).length)
  assert.equal(bytes.length, crosswalk.bytes)
  assert.ok(bytes.length < 12 * 1024)
  assert.equal(createHash('sha256').update(bytes).digest('hex'), crosswalk.sha256)
})
