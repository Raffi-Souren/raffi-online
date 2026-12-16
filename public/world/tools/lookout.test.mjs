import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import * as THREE from 'three'

globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1 }
globalThis.screen = { width: 1280, height: 720 }

const { CollisionWorld, moveCircle, resolveCircle } = await import('../engine/physics.js')
const { buildLookout } = await import('../gen/lookout.js')
const { buildRoadGraph } = await import('../gen/roads.js')
const { makeBuilderSet } = await import('../gen/builder.js')
const { hicksTurnaround } = await import('../gen/shoreline.js')
const { buildDistrict } = await import('../gen/world.js')
const read = name => JSON.parse(fs.readFileSync(new URL(`../data/${name}.json`, import.meta.url)))
const world = read('world'), blocks = read('blocks'), props = read('props')
const graph = buildRoadGraph(world), bowl = world.districts.find(d => d.id === 'bowl')
const stop = hicksTurnaround(world)
const wall = world.activityPlaces.find(p => p.id === 'hicks-wall')
const tiles = () => ({ uv: () => [0, 0, 1, 1], uvAt: (_, u, v) => [u, v], shopCount: 8, foliageSources: [], lightSources: [] })

test('the park stays off the road, sidewalks and turning circle and uses bounded local geometry', () => {
  const atlas = tiles(), set = makeBuilderSet(blocks.vertexLighting, atlas)
  const pieces = buildLookout(set, atlas, world, bowl, graph)
  const edge = graph.halfWidthAt(graph.nodes.get(stop.x + '|' + stop.startZ).edges[0].lanes) + graph.sidewalkWidth
  for (const stream of [set.opaque, set.alpha, set.emissive, set.detail]) {
    for (let i = 0; i < stream.pos.length; i += 3) {
      const dx = Math.abs(stream.pos[i] - stop.x), dz = stream.pos[i + 2] - stop.z
      assert.ok(dx >= edge - 1e-6)
      assert.ok(Math.hypot(dx, dz) > stop.radius + .48)
    }
    assert.ok(stream.normals.every(Number.isFinite))
  }
  const count = tag => pieces.filter(p => p.tag === tag).length
  assert.equal(count('street-tree'), 16)
  assert.equal(count('bench'), 6)
  assert.equal(count('planter'), 6)
  assert.equal(count('streetlight-lookout'), atlas.lightSources.length)
  assert.equal(atlas.lightSources.length, 6)
  assert.ok(atlas.foliageSources.length > 0)
  assert.ok(set.triangleCount + atlas.foliageSources.length * 4 <= 5500)
  const other = makeBuilderSet({}, atlas)
  assert.deepEqual(buildLookout(other, atlas, world, { id: 'strip' }, graph), [])
  assert.equal(other.triangleCount, 0)
})

for (const seed of [world.seed, 'FIXED']) {
  test(seed + ' has clear routes to paint and view the water, with solid trees, lamps and seating', () => {
    const atlas = tiles(), material = new THREE.MeshBasicMaterial()
    const { group, colliders } = buildDistrict(bowl, {
      data: { world: { ...world, seed }, blocks, props }, atlas, graph,
      materials: new Proxy({}, { get: () => material }),
    })
    const collision = new CollisionWorld()
    collision.addAll(colliders)
    const muralX = wall.at.x - 2.2
    collision.add({ x: muralX, z: wall.at.z, hx: .09, hz: 2.9, type: 'box', tag: 'mural' })
    const walk = (x, z, dx, dz) => assert.equal(moveCircle(collision, x, z, dx, dz, .55).hit, false, [x, z, dx, dz].join(','))
    walk(stop.x, wall.at.z, wall.at.x - stop.x, 0)
    for (const side of [-1, 1]) {
      walk(stop.x + side * 19.8, 312, 0, 97)
      walk(stop.x + side * 7.2, 310, 0, 65)
      walk(stop.x, 353, side * 42, 0)
      walk(stop.x + side * 19.8, 407, side * 22, 0)
    }
    const furniture = colliders.filter(c => c.z > 310 && c.x < -510 &&
      ['street-tree', 'bench', 'planter', 'streetlight-lookout'].includes(c.tag))
    assert.equal(furniture.length, 34)
    for (const c of furniture) {
      assert.ok(resolveCircle(collision, c.x, c.z, .25).hit, c.tag)
      const remainder = new CollisionWorld()
      remainder.addAll(colliders.filter(other => other !== c && other.type !== 'ramp'))
      assert.equal(resolveCircle(remainder, c.x, c.z, c.r || Math.max(c.hx, c.hz)).hit, false, c.tag + ' overlaps another solid')
    }
    group.updateMatrixWorld(true)
    const center = new THREE.Vector3(stop.x, 1.55, stop.z)
    const visible = (eye, target) => {
      const ray = new THREE.Raycaster(eye, target.clone().sub(eye).normalize(), 0, eye.distanceTo(target))
      assert.equal(ray.intersectObject(group, true).length, 0, 'the outlook and the painted wall stay visible')
    }
    visible(center, new THREE.Vector3(muralX, 1.45, wall.at.z))
    // The low seawall obscures the first stretch of water from street level.
    visible(center, new THREE.Vector3(stop.x, world.seaLevel, world.bounds.maxZ + 60))
    const seats = furniture.filter(c => c.tag === 'bench' && c.ry === 0)
    assert.equal(seats.length, 2)
    for (const { x, z } of seats) {
      visible(new THREE.Vector3(x, 1.35, z), new THREE.Vector3(x, world.seaLevel, world.bounds.maxZ + 28))
    }
  })
}
