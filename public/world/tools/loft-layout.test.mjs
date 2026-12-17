import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import test from 'node:test'
import * as THREE from 'three'
import { LOFT, LOFT_SPOTS, loftColliders } from '../game/loft-layout-core.js'

globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1 }
globalThis.screen = { width: 1280, height: 720 }
const { layoutLots, lotClearsRoads, lotHalfExtents } = await import('../gen/blocks.js')
const { buildRoadGraph } = await import('../gen/roads.js')
const { CollisionWorld } = await import('../engine/physics.js')
const { MeshBuilder } = await import('../gen/builder.js')
const { buildPromenadeBridge } = await import('../gen/promenade-bridge.js')
const { buildBlueLoft, buildFlock } = await import('../gen/blue-loft.js')
const json = name => JSON.parse(fs.readFileSync(new URL('../data/' + name + '.json', import.meta.url)))
const world = json('world')
test('the Blue Loft art manifest matches the procedural sources', () => {
  const manifest = JSON.parse(fs.readFileSync(new URL('../assets/manifests/blue-loft.json', import.meta.url)))
  assert.equal(manifest.license, 'CC0-1.0')
  assert.deepEqual(manifest.sources.map(s => s.path).sort(), [
    'game/loft-keeper.js', 'game/loft-layout-core.js', 'game/loft-poses.js', 'gen/blue-loft.js', 'gen/loft-mural.js',
    'gen/promenade-bridge.js',
  ])
  for (const source of manifest.sources) {
    const contents = fs.readFileSync(new URL('../' + source.path, import.meta.url))
    assert.equal(source.bytes, contents.length, source.path)
    assert.equal(createHash('sha256').update(contents).digest('hex'), source.sha256, source.path)
  }
})
const touches = (a, b, pad) => Math.abs(a.x - b.x) < a.hx + b.hx + pad && Math.abs(a.z - b.z) < a.hz + b.hz + pad
const inside = (s, p) => Math.abs(s.x - p.x) <= s.hx && Math.abs(s.z - p.z) <= s.hz

test('the Willow Place courtyard clears streets, generated lots, brownstones and the passenger drop', () => {
  const graph = buildRoadGraph(world)
  const lots = layoutLots(world.districts.find(d => d.id === 'heights'), json('blocks'), graph, world)
  const buildings = lots.map(l => ({ ...l, ...lotHalfExtents(l) }))
  const block = world.landmarks.find(l => l.id === 'brooklyn-opening-block')
  const apartment = world.landmarks.find(l => l.id === 'apartment')
  for (const row of [...block.rows, apartment.row]) {
    buildings.push({ x: row.x, z: row.z, hx: row.bayWidth * row.count / 2, hz: row.depth / 2 })
  }
  const escort = json('missions').missions.find(m => m.id === 'escort').objectives[0]
  for (const s of LOFT.surfaces) {
    assert.ok(lotClearsRoads({ ...s, w: 2 * s.hx, d: 2 * s.hz }, graph, world.roadGraph.sidewalkWidth), s.id)
    for (const b of buildings) assert.ok(!touches(s, b, 1.1), s.id + ' needs a clear alley')
    assert.ok(!touches(s, { ...escort.to, hx: 0, hz: 0 }, escort.radius))
    assert.ok(!inside(s, world.spawn))
  }
  const garage = world.landmarks.find(l => l.id === 'crib-garage')
  for (const p of [world.spawn, ...garage.rides.map(r => r.at), garage.transit.at, ...Object.values(LOFT.starts)]) {
    assert.ok(!loftColliders().some(c => inside(c, p)))
  }
})

test('ground collision matches both rooftops and leaves clear landings and reachable discoveries', () => {
  const roofs = LOFT.surfaces.filter(s => s.kind === 'roof')
  assert.equal(loftColliders().length, roofs.length)
  for (const roof of roofs) {
    const { x, z, hx, hz, y, id } = roof
    assert.deepEqual(loftColliders().find(c => c.loftId === id),
      { type: 'box', tag: 'loft', loftId: id, x, z, hx, hz, height: y })
  }
  for (const c of LOFT.climbs) {
    const end = { x: c.toX, z: c.toZ }
    assert.ok(LOFT.surfaces.some(s => s.y === c.top && inside(s, end)), c.id)
  }
  for (const p of Object.values(LOFT_SPOTS)) {
    assert.ok(roofs.some(s => s.y === p.y && inside(s, p)))
    assert.ok(!LOFT.obstacles.some(o => touches(o, { ...p, hx: 0, hz: 0 }, .6)))
  }
  for (let z = -175; z <= -172.3; z += .1) {
    assert.ok(inside(LOFT.surfaces.find(s => s.kind === 'awning'), { x: LOFT.starts.pipe.x, z }))
  }
})

// Only the two in-world signs need canvas. Exercise the production Three meshes
// with inert paint operations. Typography and tones are checked in the renders.
function fixture() {
  const canvas = { getContext: () => new Proxy({}, { get: () => () => {} }) }
  globalThis.document = { createElement: () => canvas }
  globalThis.Path2D = class {}
  const atlas = { uv: name => name, uvAt: (_, u, v) => [u, v] }
  const materials = { opaque: new THREE.MeshBasicMaterial() }
  const city = new THREE.Group()
  const hash = new CollisionWorld()
  const loft = buildBlueLoft(city, hash, atlas, materials)
  const root = city.getObjectByName('willow-landing')
  const birds = root.getObjectByName('willow-landing:flock').geometry.getAttribute('position')
  return { root, hash, loft, birds, atlas, materials }
}

test('the centre of each Blue Loft tread stays clear from its leading to its trailing edge', () => {
  const { root } = fixture()
  root.updateMatrixWorld(true)
  const { x, y, z, hz, steps } = LOFT.surfaces.find(s => s.id === 'stairs')
  const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0)
  for (let i = 0; i < steps; i++) for (const part of [.06, .5, .94]) {
    ray.set(new THREE.Vector3(x, y + 1, z + hz - (i + part) * 2 * hz / steps), down)
    const top = ray.intersectObject(root, true)[0]?.point.y
    assert.ok(Math.abs(top - (i + 1) * y / steps) < .0001, 'obstructed tread ' + (i + 1))
  }
})

test('both bridge towers reach the water and share the district mesh within 1,200 triangles', () => {
  const { atlas } = fixture()
  const b = new MeshBuilder({}, atlas)
  const bridge = world.landmarks.find(l => l.id === 'bridge')
  buildPromenadeBridge(b, atlas, bridge)
  assert.ok(b.idx.length / 3 <= 1200)
  assert.ok([...b.pos, ...b.uvs, ...b.normals].every(Number.isFinite))
  const { maxZ, minZ } = bridge.keepout
  const footings = b.pos.filter((_, i) => i % 3 === 2 && b.pos[i - 1] < 0)
  assert.ok(Math.min(...footings) < minZ + 1)
  assert.ok(Math.max(...footings) > maxZ - 14)
  assert.ok(Math.max(...footings) < world.landmarks.find(l => l.id === 'promenade').keepout.minZ)
  for (const fraction of [0.25, 0.7]) {
    const z = maxZ + (minZ - maxZ) * fraction
    const column = b.pos.filter((_, i) => i % 3 === 1 && Math.abs(b.pos[i + 1] - z) < 6)
    assert.ok(Math.min(...column) < 0 && Math.max(...column) > bridge.deckY + 40)
  }
})

test('the block stays local and shares one physical mesh across all the buildings and stairs', () => {
  const { root, hash, loft } = fixture()
  assert.deepEqual(hash.all, loftColliders())
  loft.update({ ...world.spawn, time: 0, tier: 'performance' })
  assert.equal(root.visible, true)
  assert.ok(root.children.length <= 4)
  let triangles = 0
  for (const { geometry } of root.children) {
    triangles += geometry.index.count / 3
    for (const attr of Object.values(geometry.attributes)) assert.ok(attr.array.every(Number.isFinite))
  }
  assert.ok(triangles > 0 && triangles <= 2800, String(triangles))
  loft.update({ ...world.spawn, time: 1, tier: 'high', hidden: true })
  assert.equal(root.visible, false)
  loft.update({ x: -400, z: -410, time: 2, tier: 'high' })
  assert.equal(root.visible, false)
})

test('calling the pigeons leads to the garden, with static cues for Performance and reduced motion', () => {
  const { loft, birds, atlas, materials } = fixture()
  const frame = (time, extra) => {
    loft.update({ ...LOFT.center, time, tier: 'balanced', ...extra })
    return birds.array.slice()
  }
  const rest = frame(0, { tier: 'performance' })
  assert.deepEqual(frame(1, { tier: 'performance' }), rest)
  assert.deepEqual(frame(2, { reducedMotion: true }), rest)
  frame(3, { called: true })
  const air = frame(5, { called: true })
  const end = frame(9, { called: true })
  assert.ok(air[1] > rest[1] + 3 && air[1] > end[1] + 3)
  assert.ok(inside(LOFT.surfaces.find(s => s.id === 'garden'), { x: end[0], z: end[2] }))
  assert.deepEqual(frame(11, { tier: 'performance' }), rest)
  assert.deepEqual(frame(12, { tier: 'performance', called: true }), frame(13, { reducedMotion: true, called: true }))
  const approach = buildFlock(atlas, materials.opaque)
  const position = approach.mesh.geometry.getAttribute('position')
  const pose = position.array.slice()
  approach.animate(.12)
  assert.notDeepEqual(position.array, pose)
  assert.ok(position.array.every(Number.isFinite))
})
