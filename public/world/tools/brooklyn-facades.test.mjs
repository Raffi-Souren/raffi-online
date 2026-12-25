import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as THREE from 'three'
import { cameraBoomFraction } from '../engine/camera-obstruction.js'

globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1 }
globalThis.screen = { width: 375, height: 507 }
const { makeBuilderSet } = await import('../gen/builder.js')
const { buildBuilding, lotPoint } = await import('../gen/buildings.js')
const { buildBrownstoneRow } = await import('../gen/brooklyn.js')
const { brownstoneLayout } = await import('../gen/apartment.js')
const { uvAt } = await import('../gen/atlas.js')
const data = name => JSON.parse(fs.readFileSync(new URL('../data/' + name + '.json', import.meta.url)))
const atlas = { uvAt, uv: name => ({ name, u0: 0, v0: 0, u1: 1, v1: 1 }) }
const material = new THREE.MeshBasicMaterial()
const lot = { id: 'frontage', seed: 4, district: 'heights', x: 4, z: 18, w: 20, d: 16 }

test('rotated storefronts expose deep window bays and their signs sit clear of the wall', () => {
  const blocks = data('blocks')
  for (const archetype of ['rowhouse-corner', 'lowrise-retail', 'neon-lowrise']) {
    const arch = blocks.archetypes[archetype]
    arch.ground.signChance = 1
    for (const ry of [0, -Math.PI / 2, Math.PI]) {
      const site = { ...lot, archetype, ry }
      const set = makeBuilderSet({}, atlas)
      buildBuilding(set, atlas, site, blocks)
      const opaque = new THREE.Mesh(set.opaque.build(), material)
      const signs = new THREE.Mesh(set.emissive.build(), material)
      const face = lot.d / 2 + arch.massing.baseOutset
      function look(x, y, object = opaque) {
        const eye = lotPoint(site, x, face + 3)
        const ray = new THREE.Raycaster(new THREE.Vector3(eye.x, y, eye.z),
          new THREE.Vector3(Math.sin(ry), 0, -Math.cos(ry)), 0, 5)
        return ray.intersectObject(object)[0]?.distance
      }
      const board = arch.floorHeight * arch.massing.baseHeightScale * .87
      assert.ok(look(-1.6, board, signs) < look(-1.6, board), archetype + ' hidden sign')
      for (const x of [-8.4, 8.4]) {
        assert.ok(look(x, 1.67) > 3.55, 'room behind ' + archetype + ' glass')
        assert.ok(look(x, .45) <= 3.01, 'solid stone sill')
      }
      for (let x = -9.94; x <= 10; x += .31) {
        for (const y of [.08, .68, 1.54, 2.62, board]) {
          assert.ok(look(x, y) < 5, 'open wall in ' + archetype + ' at ' + [x, y])
        }
      }
    }
  }
})

test('the apartment has iron newels on both sides of a clear stone stair', () => {
  const row = { x: 0, z: 0, count: 1, bayWidth: 6.8, depth: 22 }
  const set = makeBuilderSet({}, atlas)
  const colliders = buildBrownstoneRow(set, atlas, row)
  const stair = colliders.find(c => c.tag === 'stoop')
  const frontage = new THREE.Group()
  for (const part of [set.opaque, set.detail]) frontage.add(new THREE.Mesh(part.build(), material))
  const down = new THREE.Vector3(0, -1, 0)
  const height = dx => new THREE.Raycaster(
    new THREE.Vector3(stair.x + dx, 2, stair.z + stair.d / 2 - .08), down,
  ).intersectObject(frontage)[0]?.point.y
  assert.ok(Math.abs(height(0) - .38) < .001)
  for (const side of [-1, 1]) assert.ok(height(side * .82) > 1.23)
})

test('Willow Place and Bedford maintenance decks are wall braced above the awnings and block only the high camera', () => {
  const landmarks = data('world').landmarks
  const willow = landmarks.find(l => l.type === 'brooklyn-block').rows.find(r => r.retail)
  const bedford = landmarks.find(l => l.id === 'record-store').frontage.rows.find(r => r.shops?.includes('hardware'))
  for (const [row, tag] of [[willow, 'brooklyn-row'], [bedford, 'storefront']]) {
    const set = makeBuilderSet({}, atlas)
    const walls = buildBrownstoneRow(set, atlas, row, tag)
    const decks = walls.flatMap(wall => wall.overhangs.filter(o => o.tag === 'scaffold'))
    assert.equal(walls.length, row.count, 'no extra sidewalk posts')
    assert.equal(decks.length, 1)
    const deck = decks[0]
    const { bay, depth } = brownstoneLayout(row)
    const { point } = bay(walls.findIndex(wall => wall.overhangs.includes(deck)))
    const from = point(0, 1.65, depth / 2 + 2.5)
    const at = y => point(0, y, depth / 2 + .85)
    assert.equal(cameraBoomFraction(from, at(1.65), walls, .1), 1)
    assert.ok(cameraBoomFraction(at(3.5), at(6), [deck], .1) < 1)
    const ray = new THREE.Raycaster(new THREE.Vector3().copy(at(3.5)), new THREE.Vector3(0, 1, 0), 0, 2)
    const [hit] = ray.intersectObject(new THREE.Mesh(set.opaque.build(), material))
    assert.ok(hit && hit.point.y >= deck.y && hit.point.y <= deck.y + deck.height)
  }
})

test('the walking camera stays under every strip light hung below a shop awning', () => {
  const rows = data('world').landmarks.flatMap(l => l.frontage?.rows || l.rows || [])
  let strips = 0
  for (const row of rows) {
    const set = makeBuilderSet({}, atlas), lit = [], box = set.emissive.box
    set.emissive.box = function (o) { lit.push(o); return box.call(this, o) }
    const walls = buildBrownstoneRow(set, atlas, row)
    for (const o of lit) {
      if (o.w < 2 || o.y < 2.3 || o.y > 2.8) continue
      strips++
      // Backed against a shop, the lens climbs from the walker's shoulder.
      const at = y => ({ x: o.x, y, z: o.z })
      const stop = 1.7 + 1.5 * cameraBoomFraction(at(1.7), at(3.2), walls, .2)
      assert.ok(stop < o.y - .15, (row.shops || row.identity) + ': the lens climbs to ' + stop.toFixed(2) + ' through a light at ' + o.y)
    }
  }
  assert.ok(strips >= 3, 'records, club and deli')
})
