import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as THREE from 'three'
import { ARCADE, ARCADE_DOOR, arcadeContext, arcadeStop } from '../game/arcade-core.js'

const walking = player => ({ player, mode: 'foot', mission: { active: false } })

test('Spin Cycle opens the arcade room while the street cabinets still play individual games', () => {
  const walker = walking(ARCADE_DOOR)
  const entry = arcadeContext(walker, true)
  assert.equal(entry.target, 'menu')
  assert.equal(entry.kind, 'arcade')
  assert.equal(entry.key, 'E')
  assert.equal(entry.label, 'ENTER')
  assert.equal(arcadeStop(entry.target), undefined)
  assert.equal(arcadeContext(walker, false), null)
  assert.equal(arcadeContext({ ...walker, interior: 'club-floor' }, true), null)
  assert.equal(arcadeContext({ ...walker, mode: 'vehicle' }, true), null)
  assert.equal(arcadeContext({ ...walker, mission: { active: true } }, true), null)
  assert.equal(arcadeContext(walking({ x: entry.x, z: entry.z - entry.radius - .01 }), true), null)
  for (const stop of ARCADE) {
    assert.equal(arcadeContext(walking(stop), true).target, stop.id)
    assert.ok(Math.hypot(entry.x - stop.x, entry.z - stop.z) > entry.radius + arcadeContext(walking(stop), true).radius)
  }
})

test('the door matches the laundry bay and has a clear walk from spawn inside the original graphics budget', async () => {
  globalThis.location = { search: '' }
  globalThis.matchMedia = () => ({ matches: false })
  globalThis.window = { devicePixelRatio: 1 }
  globalThis.screen = { width: 390, height: 844 }
  const { CollisionWorld, moveCircle } = await import('../engine/physics.js')
  const { buildBrooklynBlock } = await import('../gen/brooklyn.js')
  const { MeshBuilder } = await import('../gen/builder.js')
  const { initArcade } = await import('../game/arcade.js')
  const read = name => JSON.parse(fs.readFileSync(new URL('../data/' + name + '.json', import.meta.url), 'utf8'))
  const world = read('world')
  const block = world.landmarks.find(l => l.type === 'brooklyn-block')
  const shop = block.rows.find(row => row.retail)
  const laundry = shop.x - shop.bayWidth
  assert.ok(Math.abs(ARCADE_DOOR.x - (laundry - .29 * shop.bayWidth)) < .01)
  assert.ok(ARCADE_DOOR.z < shop.z - shop.depth / 2 - .45)

  const atlas = { uv: () => [0, 0, 1, 1], uvAt: (_r, u, v) => [u, v] }
  const batch = new MeshBuilder({}, atlas)
  const set = { opaque: batch, emissive: batch, alpha: batch }
  const collision = new CollisionWorld()
  collision.addAll(buildBrooklynBlock(set, atlas, read('props'), block))
  const scene = new THREE.Scene()
  const context = new Proxy({}, { get: () => () => {} })
  globalThis.document = { createElement: () => ({ getContext: () => context }) }
  try {
    initArcade({ scene, atlas, materials: { opaque: new THREE.MeshBasicMaterial() }, collision })
  } finally {
    delete globalThis.document
  }
  const { x, z } = world.spawn
  const arrival = moveCircle(collision, x, z, ARCADE_DOOR.x - x, ARCADE_DOOR.z - z, .45)
  assert.equal(arrival.hit, false)
  assert.equal(arcadeContext(walking(arrival), true)?.target, 'menu')
  assert.equal(scene.children.length, 2)
  assert.ok(scene.children.reduce((sum, child) => sum + child.geometry.index.count / 3, 0) <= 1920)
  const { width, height } = scene.getObjectByName('arcade-displays').material.map.image
  assert.deepEqual([width, height], [960, 512])
})
