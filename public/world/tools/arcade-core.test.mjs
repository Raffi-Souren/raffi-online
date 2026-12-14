import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as THREE from 'three'
import { ARCADE, arcadeCabinet, arcadeContext, arcadeStop } from '../game/arcade-core.js'

globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1 }
globalThis.screen = { width: 1280, height: 720 }
const { CollisionWorld, resolveCircle, moveCircle } = await import('../engine/physics.js')
const { buildDistrict } = await import('../gen/world.js')
const { buildRoadGraph } = await import('../gen/roads.js')
const { initArcade } = await import('../game/arcade.js')
const { planRoute, openGround } = await import('../game/route.js')
const read = name => JSON.parse(fs.readFileSync(new URL('../data/' + name + '.json', import.meta.url), 'utf8'))
const world = read('world')
const walking = player => ({ player, mode: 'foot', mission: { active: false } })

test('only recognized arcade games can be selected', () => {
  assert.deepEqual(ARCADE.map(s => s.id), ['borough-gp', 'overtime', 'block-party-brawl', 'dockyard', 'signal-lost', 'dead-wax'])
  for (const stop of ARCADE) {
    assert.equal(arcadeStop(stop.id), stop)
    assert.match(stop.color, /^#[0-9a-f]{6}$/i)
    assert.ok(stop.name && stop.street && stop.description)
  }
  for (const invalid of ['__proto__', 'arcade', 'world', null, {}, '']) assert.equal(arcadeStop(invalid), undefined)
})

test('arcade contexts are on-foot, local to their cabinet and never replace active missions', () => {
  for (const stop of ARCADE) {
    const state = walking(stop)
    assert.equal(arcadeContext(state, true).target, stop.id)
    assert.equal(arcadeContext(state, false), null)
    assert.equal(arcadeContext({ ...state, mode: 'vehicle' }, true), null)
    assert.equal(arcadeContext({ ...state, interior: 'apartment' }, true), null)
    assert.equal(arcadeContext({ ...state, mission: { active: true } }, true), null)
  }
  for (const point of [world.spawn, world.greeterSpawn, ...world.landmarks.filter(l => l.marker).map(l => l.marker)]) {
    assert.equal(arcadeContext(walking(point), true), null)
  }
})

test('every arcade route from spawn can be walked through the generated Heights district', () => {
  const graph = buildRoadGraph(world)
  const atlas = { uv: () => [0, 0, 1, 1], uvAt: (_r, u, v) => [u, v], shopCount: 8 }
  const material = new THREE.MeshBasicMaterial()
  const materials = new Proxy({}, { get: () => material })
  const district = buildDistrict(world.districts.find(d => d.id === 'heights'), {
    data: { world, blocks: read('blocks'), props: read('props') }, atlas, materials, graph, grade: 'dusk',
  })
  const collision = new CollisionWorld()
  collision.addAll(district.colliders)
  for (const bin of world.heroProps) collision.add({ type: 'circle', x: bin.x, z: bin.z, r: .36 })
  for (const stop of ARCADE) {
    const { x, z } = arcadeCabinet(stop)
    assert.equal(resolveCircle(collision, x, z, .66).hit, false, stop.id + ' cabinet clearance')
  }

  // Construct the actual two meshes and register their collision bounds.
  const context = new Proxy({}, { get: () => () => {} })
  globalThis.document = { createElement: () => ({ getContext: () => context }) }
  const scene = new THREE.Scene()
  try { initArcade({ scene, atlas, materials, collision }) } finally { delete globalThis.document }
  assert.equal(scene.children.length, 2)
  for (const mesh of scene.children) {
    assert.ok(Number.isFinite(mesh.geometry.boundingSphere.radius))
    assert.ok(mesh.geometry.attributes.uv.array.every(Number.isFinite))
  }
  for (const stop of ARCADE) {
    const cabinet = arcadeCabinet(stop)
    assert.equal(resolveCircle(collision, cabinet.x, cabinet.z, .45).hit, true)
    const route = planRoute(graph, world.spawn, stop, { clear: (a, b) => openGround(collision, a, b) })
    let point = world.spawn
    for (const leg of route.slice(1)) {
      point = moveCircle(collision, point.x, point.z, leg.x - point.x, leg.z - point.z, .45)
      assert.equal(point.hit, false, stop.id + ' walking route')
    }
    assert.ok(Math.hypot(stop.x - point.x, stop.z - point.z) < .05)
    assert.equal(arcadeContext(walking(point), true).target, stop.id)
  }
})
