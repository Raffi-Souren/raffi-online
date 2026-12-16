import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { cinematicQuality } from '../engine/quality-core.js'
import { makeBanks, skylineBoxes } from '../game/river-banks.js'

function waterfront(tier, night) {
  const scene = new T.Scene()
  const sun = new T.Vector3(-.2, .45, -1).normalize()
  const { update } = makeBanks(T, scene, { sun, night, quality: cinematicQuality(tier) })
  return { root: scene.getObjectByName('east-river:banks'), update }
}

test('reflections and facades get the same skyline, free of buildings in the water or bridge approaches', () => {
  const blocks = skylineBoxes()
  assert.deepEqual(blocks, skylineBoxes())
  for (const sign of [-1, 1]) {
    const bank = blocks.filter(b => b.x * sign > 0)
    assert.ok(bank.some(b => b.h > 80))
    assert.ok(bank.some(b => b.h < 40))
  }
  for (const { x, z, w, h, d } of blocks) {
    assert.ok(Math.abs(x) - w / 2 > 140 && w > 0 && h > 0 && d > 0)
    if (Math.abs(x) - w / 2 < 232) {
      for (const crossing of [100, -390]) assert.ok(Math.abs(z - crossing) - d / 2 > 17)
    }
  }
})

// A twilight frame includes both the day flocks and the night lamps.
const dusk = waterfront('balanced', .55)
const base = waterfront('performance', .55)

test('both spans cross the route with no low beams, piers or shoreline solids in navigable water', () => {
  const fairway = new T.Box3(new T.Vector3(-120, -2, -556), new T.Vector3(120, 8, 556))
  const bounds = new T.Box3()
  const p = new T.Vector3()
  dusk.root.updateMatrixWorld(true)
  for (const mesh of dusk.root.children) {
    if (!mesh.isMesh) continue
    const { index, attributes } = mesh.geometry
    for (let i = 0; i < index.count; i += 3) {
      bounds.makeEmpty()
      for (let j = i; j < i + 3; j++) {
        p.fromBufferAttribute(attributes.position, index.getX(j)).applyMatrix4(mesh.matrixWorld)
        bounds.expandByPoint(p)
      }
      assert.ok(!fairway.intersectsBox(bounds), mesh.name + ' intrudes on the launch')
    }
  }
  for (const [name, z] of [['arches', 100], ['truss', -390]]) {
    const bridge = new T.Box3().setFromObject(dusk.root.getObjectByName('river:' + name))
    assert.ok(bridge.min.x < -140 && bridge.max.x > 140)
    assert.ok(bridge.min.z < z && bridge.max.z > z && bridge.max.y >= 70)
  }
})

test('the entire waterfront fits the batch budget with finite attributes on both paths', () => {
  for (const { root } of [base, dusk]) {
    let triangles = 0
    assert.ok(root.children.length > 0 && root.children.length <= 30)
    for (const child of root.children) {
      assert.ok(child.isMesh || child.isPoints)
      const { geometry, material } = child
      assert.ok(!Array.isArray(material))
      for (const attr of Object.values(geometry.attributes)) {
        assert.ok(attr.array.every(Number.isFinite))
        assert.equal(attr.count, geometry.attributes.position.count)
      }
      if (!child.isMesh) continue
      assert.ok(geometry.index.array.every(i => i < geometry.attributes.position.count))
      triangles += geometry.index.count / 3
    }
    assert.ok(triangles > 0 && triangles <= 50000, triangles + ' triangles')
  }
})

test('only atmospheric tiers have halo sprites and time-based gull movement', () => {
  assert.equal(base.root.getObjectByName('river:glow'), undefined)
  assert.equal(base.root.getObjectByName('river:gulls-0'), undefined)
  assert.ok(dusk.root.getObjectByName('river:glow').isPoints)
  const flock = dusk.root.getObjectByName('river:gulls-0')
  const start = flock.position.clone()
  dusk.update(5)
  assert.ok(start.distanceTo(flock.position) > 1)
  dusk.update(0)
  assert.deepEqual(start, flock.position)
})
