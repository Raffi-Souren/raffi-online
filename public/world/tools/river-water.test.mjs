import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { cinematicQuality, TIERS } from '../engine/quality-core.js'
import { makeBanks } from '../game/river-banks.js'
import { makeRiverWater, riverHeight } from '../game/river-water.js'

function setup(tier = 'high') {
  const scene = new T.Scene()
  const water = makeRiverWater(T, scene, cinematicQuality(tier))
  const object = name => scene.getObjectByName('east-river:' + name)
  const defaults = {
    x: 0, z: 0, time: 0, dt: 1 / 60, speed: 0, yaw: 0, night: 0,
    sun: new T.Vector3(0, 1, 0), sky: new T.Color(0xaedced),
  }
  const update = change => water.update({ ...defaults, ...change })
  return { scene, water, update, object }
}

function centres(wake) {
  const { drawRange, attributes, parameters } = wake.geometry
  const n = parameters.widthSegments
  const result = []
  for (let row = 0; row <= drawRange.count / (6 * n); row++) {
    const i = row * (n + 1) + n / 2
    result.push({
      x: attributes.position.getX(i), z: attributes.position.getZ(i),
      distance: attributes.aWake.getX(i), age: attributes.aWake.getY(i),
    })
  }
  return result
}

test('the launch and the water use a repeatable, bounded swell', () => {
  assert.equal(riverHeight(0, 0, 0), 0)
  let low = 0, high = 0
  for (let i = 0; i < 1200; i++) {
    const sample = riverHeight(22, 320, i / 60)
    assert.equal(sample, riverHeight(22, 320, i / 60))
    assert.ok(Math.abs(sample) < .11)
    low = Math.min(low, sample)
    high = Math.max(high, sample)
  }
  assert.ok(low < -.07 && high > .07)
  const { water, update } = setup()
  update({ time: 3 })
  assert.equal(water.height(-42, -316, 3), riverHeight(-42, -316, 3))
  water.dispose()
})

test('the foam meets all four bridge footings at the waterline, including the ends facing the current', () => {
  const { water, object, scene } = setup()
  makeBanks(T, scene, { sun: new T.Vector3(0, 1, 0), night: 0, quality: cinematicQuality('high') })
  const { uBridgeZ, uPier } = object('water').material.uniforms
  const [x, halfWidth, halfLength] = uPier.value.toArray()
  for (const [i, name] of ['arches', 'truss'].entries()) {
    const bridge = scene.getObjectByName('river:' + name)
    for (const side of [-1, 1]) {
      const center = new T.Vector3(side * x, 0, uBridgeZ.value.getComponent(i))
      for (const axis of ['x', 'z']) for (const sign of [-1, 1]) {
        const direction = new T.Vector3()
        direction[axis] = sign
        const ray = new T.Raycaster(center, direction)
        const [hit] = ray.intersectObject(bridge)
        assert.ok(hit)
        assert.ok(Math.abs(hit.distance - (axis === 'x' ? halfWidth : halfLength)) < .001)
      }
    }
  }
  water.dispose()
  scene.traverse(o => {
    o.geometry?.dispose()
    o.material?.map?.dispose()
    o.material?.dispose()
  })
})

test('turns bend the wake round the actual stern path at 30, 60 and 120 Hz', () => {
  const tracks = [30, 60, 120].map(hz => {
    const { update, object, water } = setup()
    const radius = 20
    for (let i = 0; i <= 2 * hz; i++) {
      const time = i / hz, yaw = Math.PI * time / 4
      update({ time, yaw, x: radius * (Math.cos(yaw) - 1), z: -radius * Math.sin(yaw),
        speed: radius * Math.PI / 4, dt: 1 / hz })
    }
    const rows = centres(object('wake'))
    const stern = rows.filter(p => p.age === 0).at(-1)
    const points = rows.filter(p => p.age > 0)
    assert.ok(points.length > 45)
    assert.ok(Math.abs(stern.x + radius - 2.6) < .001, 'after the left turn the stern lies east')
    assert.ok(Math.abs(points.at(-1).z - 2.6) < .01, 'old foam still marks the starting stern')
    for (const p of points) {
      const yaw = Math.PI * (2 - p.age) / 4
      assert.ok(Math.abs(p.x - (radius * (Math.cos(yaw) - 1) + 2.6 * Math.sin(yaw))) < .015)
      assert.ok(Math.abs(p.z - (-radius * Math.sin(yaw) + 2.6 * Math.cos(yaw))) < .015)
    }
    water.dispose()
    return points
  })
  for (const other of tracks.slice(1)) {
    assert.equal(other.length, tracks[0].length)
    assert.ok(other.every((p, i) => Math.abs(p.distance - tracks[0][i].distance) < .01))
  }
})

test('the trail lingers after stopping, expires at anchor and resets on a jump or restart', () => {
  const { update, object, water } = setup()
  const wake = object('wake')
  const cruise = () => {
    for (let i = 0; i <= 60; i++) update({ time: i / 60, speed: 12, z: 12 - i / 5 })
    assert.ok(wake.visible && centres(wake).length > 20)
  }
  cruise()
  update({ time: 1.5, speed: 0 })
  assert.ok(wake.visible && !object('spray').visible)
  update({ time: 5.1 })
  assert.ok(!wake.visible)
  cruise()
  update({ time: 1.01, speed: 14, z: 320 })
  assert.ok(centres(wake).every(p => Math.abs(p.z - 320) < 3))
  update({ time: 0, z: 320 })
  assert.ok(!wake.visible)
  water.dispose()
})

test('spray grows with speed, while reduced motion steadies the surface and suppresses the splash', () => {
  const { water, update, object } = setup()
  const spray = object('spray')
  const uniforms = object('water').material.uniforms
  const ripple = { x: 2, z: 8, age: .35 }
  update({ speed: 2, ripple })
  assert.ok(!spray.visible)
  assert.deepEqual(uniforms.uRipple.value.toArray(), [2, 8, .35])
  update({ speed: 9 })
  assert.ok(spray.visible)
  const cruise = uniforms.uPower.value
  update({ speed: 22 })
  assert.ok(uniforms.uPower.value > cruise && uniforms.uPower.value <= 1)
  update({ reduced: true, time: 5, speed: 22, ripple })
  assert.ok(!spray.visible)
  assert.ok(uniforms.uRipple.value.z >= 3)
  assert.equal(uniforms.uTime.value, 0)
  assert.equal(water.height(3, 16, 5), water.height(3, 16, 11))
  water.dispose()
})

test('all tiers stay under budget with full wakes and release every mesh and texture', () => {
  for (const tier of TIERS) {
    const { water, update, object, scene } = setup(tier)
    for (let i = 0; i < 180; i++) update({ time: i / 30, dt: 1 / 30, speed: 22, z: -22 * i / 30 })
    const { uTile, uBanks } = object('water').material.uniforms
    assert.equal(!!uBanks.value, tier === 'high' || tier === 'ultra')
    assert.equal(!!object('spray'), tier !== 'performance')
    const resources = new Set([uTile.value])
    if (uBanks.value) resources.add(uBanks.value)
    let triangles = 0
    for (const { geometry, material } of scene.children) {
      triangles += (geometry.index.count / 3) * (geometry.instanceCount ?? 1)
      resources.add(geometry)
      resources.add(material)
      if (material.transparent) assert.ok(material.forceSinglePass && !material.depthWrite)
    }
    assert.ok(triangles < (tier === 'performance' ? 7000 : 40000), tier + ' triangles ' + triangles)
    assert.ok(scene.children.length <= 3)
    for (const r of resources) r.addEventListener('dispose', () => resources.delete(r))
    water.dispose()
    assert.equal(resources.size, 0)
    assert.equal(scene.children.length, 0)
  }
})
