import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { makeLaunch } from '../game/river-launch.js'

const launch = makeLaunch(THREE)

test('the launch rotates at the waterline with a tapered bow facing negative Z', () => {
  const { min, max } = new THREE.Box3().setFromObject(launch)
  assert.ok(min.y < -.25 && min.y > -.52 && max.y > 2.2 && max.y < 2.45)
  assert.ok(Math.abs(min.x + 1.225) < .025 && Math.abs(max.x - 1.225) < .025)
  assert.ok(Math.abs(min.z + 3) < .05 && Math.abs(max.z - 3) < .05)
  const v = launch.getObjectByName('hull').geometry.attributes.position
  let bow = 0, stern = 0
  for (let i = 0; i < v.count; i++) {
    if (v.getZ(i) < -2.8) bow = Math.max(bow, Math.abs(v.getX(i)))
    if (v.getZ(i) > 2.8) stern = Math.max(stern, Math.abs(v.getX(i)))
  }
  assert.ok(bow > 0 && bow < .5 && stern > 1)
})

test('the fully detailed boat fits its budget in standalone, finite, indexed batches', () => {
  let draws = 0, triangles = 0
  launch.traverse(object => {
    assert.ok(!object.isLight, 'lamps add no dynamic lights')
    if (!object.isMesh) return
    const { material, geometry } = object
    assert.equal(material.map, null)
    assert.ok(material.vertexColors)
    assert.ok(!Array.isArray(material))
    assert.ok(geometry.boundingSphere.radius > 0 && Number.isFinite(geometry.boundingSphere.radius))
    const count = geometry.attributes.position.count
    for (const key of ['position', 'normal', 'color']) {
      const attribute = geometry.getAttribute(key)
      assert.equal(attribute.count, count)
      assert.ok(attribute.array.every(Number.isFinite))
    }
    assert.ok(geometry.index.array.every(i => i < count))
    assert.equal(geometry.index.count % 3, 0)
    triangles += geometry.index.count / 3
    draws += material.transparent && material.side === THREE.DoubleSide && !material.forceSinglePass ? 2 : 1
  })
  assert.ok(triangles > 0 && triangles <= 20000, triangles + ' triangles')
  assert.ok(draws > 0 && draws <= 30, draws + ' draws')
})

test('the night markers are red on port, green on starboard and the glass leaves the cabin visible', () => {
  const { material, geometry } = launch.getObjectByName('navigation-lights')
  const { position, color } = geometry.attributes
  assert.ok(material.isMeshBasicMaterial)
  const seen = new Set()
  for (let i = 0; i < position.count; i++) {
    if (position.getY(i) < 2.2 || Math.abs(position.getX(i)) < .8) continue
    const port = position.getX(i) < 0
    assert.equal(color.getX(i) > color.getY(i), port)
    seen.add(port)
  }
  assert.equal(seen.size, 2)
  const glass = launch.getObjectByName('windscreen').material
  assert.ok(glass.transparent && !glass.depthWrite && glass.opacity > 0 && glass.opacity < 1)
})
