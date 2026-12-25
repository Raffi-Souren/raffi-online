import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { readFileSync } from 'node:fs'
import { createStreetLight, applyStreetLight } from '../engine/street-light.js'
const day = JSON.parse(readFileSync(new URL('../data/world.json', import.meta.url))).grades.haze.keyDir
const wall = { x: 0, z: 0, hx: 3, hz: 5, type: 'box', height: 14, tag: 'building' }
const post = { x: -9, z: -8, type: 'circle', r: .22, tag: 'hydrant' }
const lights = [{ x: -15, z: 4, distance: 20, color: '#ffd188', power: 130 }, { x: 9, z: -3, distance: 9, color: '#808dea', power: 45 }]
function read(map, x, z) {
  const { data, width } = map.uBlockLight.value.image
  const { x: left, y: back, z: scale } = map.uBlockUV.value
  const start = 4 * (Math.floor((x - left) * scale * width) + width * Math.floor((z - back) * scale * width))
  return [...data.slice(start, start + 4)]
}
test('phone light projects a roof away from the daylight key, anchors the base and keeps distinct lamp pools', () => {
  const field = createStreetLight()
  const world = { all: [wall, post, { type: 'ramp', x: -20, z: -20, w: 8, d: 5, h: 3 }] }
  field.update(world, lights, day, { x: 0, y: .22, z: 0 }, true, true, .8, .2)
  const u = field.uniforms
  assert.ok(read(u, -6, 7)[0] >= 220)
  assert.equal(read(u, 6, -7)[0], 0)
  assert.equal(read(u, -6, -7)[0], 0, 'no shadow across a sunlit corner')
  assert.ok(read(u, -3.15, 0)[1] > read(u, -4, 0)[1])
  assert.ok(read(u, -9, -8)[1] > 100)
  assert.ok(read(u, -15, 4)[2] > read(u, -12, 4)[2])
  assert.ok(read(u, 9, -3)[3] > read(u, 9, -3)[2])
  assert.deepEqual(read(u, -20, -20), [0,0,0,0])
  assert.ok(u.uBlockLight.value.image.data.length <= 600000)
})
test('lighting cache scrolls in whole texels and stays off in rooms and on physical tiers', () => {
  const field = createStreetLight(), u = field.uniforms
  const world = { all: [wall, post] }
  const set = (x, outside = true, low = true, foot = true) => field.update(world, lights, day, { x, y: .22, z: 0 }, outside, low, 1, 0, foot)
  set(0)
  const version = u.uBlockLight.value.version
  const sample = read(u, -3.2, 3)
  set(3)
  assert.equal(u.uBlockLight.value.version, version)
  set(21)
  assert.ok(u.uBlockLight.value.version > version)
  assert.deepEqual(read(u, -3.2, 3), sample)
  set(21, false)
  assert.equal(u.uBlockUV.value.w, 0)
  assert.equal(u.uFootContact.value.w, 0)
  set(21, true, false)
  assert.equal(u.uBlockUV.value.w, 0)
  assert.equal(u.uFootContact.value.w, 1)
  set(21, true, true, false)
  assert.equal(u.uFootContact.value.w, 0)
  assert.equal(u.uBlockUV.value.w, 1)
})
test('foot shadow shares the city pass without another sampler on physical tiers', () => {
  const field = createStreetLight()
  for (const low of [true, false]) {
    const shader = { ...THREE.ShaderLib[low ? 'basic' : 'standard'], uniforms: {} }
    applyStreetLight(shader, field, low)
    assert.equal(shader.uniforms.uFootContact, field.uniforms.uFootContact)
    assert.equal(shader.fragmentShader.includes('uniform sampler2D uBlockLight'), low)
    assert.equal(Boolean(shader.uniforms.uBlockLight), low)
    assert.equal(shader.fragmentShader.split('#include <opaque_fragment>').length, 2)
  }
})

test('the crown shadows the sidewalk away from its tree without putting shade on a driveway', () => {
  const field = createStreetLight()
  const tree = { type: 'circle', x: 1, z: 0, r: .3, tag: 'street-tree' }
  field.update({ all: [tree] }, [], day, tree, true, true, 1, 0, false)
  const shade = read(field.uniforms, -.5, 1.5)[0]
  assert.ok(shade > 50 && shade < 255)
  assert.equal(read(field.uniforms, 3, -2)[0], 0)
})

test('parked and traffic tire shadows follow the drawn wheels, never double the driver or linger in rooms', () => {
  const field = createStreetLight()
  const vehicle = (x, z) => {
    const mesh = new THREE.Object3D()
    mesh.position.set(x, .22, z)
    mesh.rotation.set(.12, Math.PI / 2, 0, 'YXZ')
    mesh.userData = { width: 1.9, length: 4.5, wheels: [{ pivot: { x: -.8, z: -1.3 } }] }
    return { mesh, x: 120, z: 20, kind: 'car', occupied: false }
  }
  const coupe = vehicle(2, 4), cab = vehicle(-5, 2), driver = vehicle(0, 2), hidden = vehicle(0, 1)
  driver.occupied = true
  hidden.mesh.visible = false
  const rides = [driver, hidden, { ...vehicle(1, 1), kind: 'skateboard' }, vehicle(50, 50), cab, coupe]
  const step = (outside = true, low = true) =>
    field.update(null, [], day, { x: 0, y: .22, z: 0 }, outside, low, 1, 0, true, rides)
  for (const low of [true, false]) {
    const shader = { ...THREE.ShaderLib[low ? 'basic' : 'standard'], uniforms: {} }
    applyStreetLight(shader, field, low)
    step(true, low)
    const { uCarCount, uCarPosition, uCarShape, uCarAxle } = shader.uniforms
    assert.equal(uCarCount.value, 2)
    assert.deepEqual(uCarPosition.value[0].toArray().slice(0, 3), [2, .22, 4])
    assert.ok(uCarPosition.value[0].w > 0)
    assert.ok(Math.abs(uCarShape.value[0].x) < .001 && uCarShape.value[0].y > .99)
    assert.deepEqual(uCarShape.value[0].toArray().slice(2), [.95, 2.25])
    assert.deepEqual(uCarAxle.value[0].toArray().slice(0, 2), [.8, 1.3])
    assert.ok(uCarAxle.value[0].w < -.11, 'follows pitch up a curb')
    assert.match(shader.fragmentShader, /uCarPosition\[i\]/)
    cab.mesh.position.x = -1
    step(true, low)
    assert.equal(uCarPosition.value[0].x, -1)
    cab.mesh.position.x = -5
    step(false, low)
    assert.equal(uCarCount.value, 0)
  }
  rides.push(...[15, 11, 6, 8].map(x => vehicle(x, 0)))
  step()
  assert.equal(field.uniforms.uCarCount.value, 4)
  assert.deepEqual(field.uniforms.uCarPosition.value.map(v => v.x), [2, -5, 6, 8])
})
