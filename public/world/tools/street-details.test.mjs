import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import * as THREE from 'three'
import { selectStreetDetails, MAX_STREET_INDICES } from '../gen/street-details-core.js'

const eye = { x: 0, y: 0, z: 0 }
const ranges = [
  { first: 0, base: 3, count: 6, x: 0, y: 30, z: 0 },
  { first: 6, base: 3, count: 6, x: 60, y: 0, z: 0 },
  { first: 12, base: 3, count: 6, x: 0, y: 0, z: 4 },
]
const source = Uint16Array.from({ length: 18 }, (_, i) => i)

test('street displays sort nearest first and step from full detail to silhouette to hidden', () => {
  const sample = (level, size = 18) => {
    const output = new Uint16Array(size)
    const used = selectStreetDetails(ranges, eye, level, source, output)
    return Array.from(output.subarray(0, used))
  }
  assert.deepEqual(sample(0), [])
  assert.deepEqual(sample(1), [12, 13, 14, 15, 16, 17, 0, 1, 2])
  assert.deepEqual(sample(2), [12, 13, 14, 15, 16, 17, 0, 1, 2, 3, 4, 5, 6, 7, 8])
  assert.deepEqual(sample(3, 5), [12, 13, 14])
  assert.deepEqual(sample(3, 2), [])
  assert.deepEqual(ranges.map(r => r.first), [0, 6, 12])
})

test('dense streets respect each tier budget even with excess buffer capacity', () => {
  const output = new Uint16Array(MAX_STREET_INDICES * 2)
  const dense = Array(3000).fill(ranges[2])
  for (const [level, triangles] of [0, 1680, 2400, 3200].entries()) {
    assert.equal(selectStreetDetails(dense, eye, level, source, output), triangles * 3)
  }
})

globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1 }
globalThis.screen = { width: 1280, height: 720 }
const { createStreetDetails } = await import('../gen/street-details.js')
const { data } = await import('../engine/state.js')
for (const name of ['world', 'blocks', 'props']) {
  data[name] = JSON.parse(readFileSync(new URL('../data/' + name + '.json', import.meta.url)))
}

test('Performance and interiors require neither district generation nor a canvas', () => {
  const scene = new THREE.Scene()
  const batch = createStreetDetails(null, scene)
  batch.update(null, { details: 0 })
  batch.update(null, { details: 3, interior: true })
  assert.equal(scene.children.length, 0)
})

test('one shadowless batch reuses its geometry across tier changes, interiors and teleports', t => {
  // Exercise real Three.js geometry. Only the paint operations are inert.
  globalThis.document = { createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => {} }) }) }
  t.after(() => { delete globalThis.document })
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera()
  const district = {
    colliders: [{ tag: 'street-tree', x: -441, z: -149.5 },
      ...Array.from({ length: 8 }, (_, i) => ({ tag: 'streetlight-heritage', x: -445 + i, z: -150 }))],
    lots: [{ id: 'lot', x: 200, z: 220, ry: Math.PI / 2, w: 44, d: 34, archetype: 'parking-structure' }],
  }
  const unchanged = structuredClone(district)
  const batch = createStreetDetails({ districts: new Map([['test', district]]) }, scene)
  camera.position.set(-449, 2, -151)
  batch.update(camera, { details: 1 })
  const [mesh] = scene.children
  const { geometry } = mesh
  const count = geometry.drawRange.count
  assert.ok(mesh.visible && !mesh.castShadow && geometry.groups.length === 0)
  assert.ok(count > 0 && count <= 1680 * 3)
  assert.ok(geometry.attributes.position.array.every(Number.isFinite))
  assert.ok(geometry.attributes.uv.array.every(n => n > 0 && n < 1))
  const version = geometry.index.version
  camera.position.x += 0.2
  batch.update(camera, { details: 1 })
  assert.equal(geometry.index.version, version)
  batch.update(camera, { details: 3 })
  assert.ok(geometry.drawRange.count > count)
  for (const opts of [{ details: 0 }, { details: 1, interior: true }]) {
    batch.update(camera, opts)
    assert.equal(mesh.visible, false)
    batch.update(camera, { details: 1 })
    assert.equal(mesh.visible, true)
  }
  camera.position.set(2000, 3, 2000)
  batch.update(camera, { details: 2 })
  assert.equal(mesh.visible, false)
  camera.position.set(220, 2, 220)
  batch.update(camera, { details: 1 })
  assert.equal(mesh.visible, true)
  // Car impressions sit on the two garage deck bands, never in a travel lane.
  for (const index of geometry.index.array.subarray(0, geometry.drawRange.count)) {
    assert.ok(Math.abs(Math.abs(geometry.attributes.position.getX(index) - 200) - 17.115) < 0.001)
  }
  assert.deepEqual(district, unchanged)
  assert.equal(scene.children.length, 1)
  assert.equal(scene.children[0].geometry, geometry)
})

test('the real lot layout contributes details in every district without moving any lots', async t => {
  const { buildRoadGraph } = await import('../gen/roads.js')
  const { layoutLots } = await import('../gen/blocks.js')
  const graph = buildRoadGraph(data.world)
  const districts = new Map(data.world.districts.map(d => [d.id, {
    lots: layoutLots(d, data.blocks, graph, data.world), colliders: [],
  }]))
  const original = structuredClone(districts)
  globalThis.document = { createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => {} }) }) }
  t.after(() => { delete globalThis.document })
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera()
  const batch = createStreetDetails({ districts }, scene)
  for (const [id, district] of districts) {
    let visible = 0
    for (const lot of district.lots) {
      camera.position.set(lot.x, 2, lot.z)
      batch.update(camera, { details: 1 })
      const mesh = scene.children[0]
      const count = mesh.geometry.drawRange.count
      assert.ok(count <= 1680 * 3 && count % 3 === 0)
      if (mesh.visible) visible++
    }
    assert.ok(visible > 0, id)
  }
  assert.deepEqual(districts, original)
})
