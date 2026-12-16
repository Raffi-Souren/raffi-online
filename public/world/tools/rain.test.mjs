import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import * as THREE from 'three'
import { MAX_DROPS, MAX_QUADS, rainLevel, tirePlume, wetCars, wiperAngle } from '../engine/rain-core.js'

globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1 }
globalThis.screen = { width: 1280, height: 720 }
const { createRain } = await import('../engine/rain.js')
const { makeVehicle } = await import('../gen/vehicles.js')
const data = JSON.parse(fs.readFileSync(new URL('../data/vehicles.json', import.meta.url)))
const atlas = { uv: () => ({ u0: 0, v0: 0, u1: 1, v1: 1 }), uvAt: (_, u, v) => [u, v] }
const street = { tier: 'balanced', time: 10, rain: 1 }
const camera = new THREE.PerspectiveCamera()
const optionsOff = [{ tier: 'performance' }, { tier: 'auto' }, { tier: 'toString' }, { interior: true }, { reducedMotion: true }, { rain: 0 }]

test('rain obeys the live tier and interruption settings, with no effects allocated on Performance', () => {
  const scene = new THREE.Scene()
  const effect = createRain(scene)
  for (const change of optionsOff) {
    const options = { ...street, ...change }
    assert.equal(rainLevel(options), null)
    effect.update(camera, options)
  }
  assert.equal(scene.children.length, 0)
  let drops = 0
  for (const tier of ['balanced', 'high', 'ultra']) {
    const options = { ...street, tier }
    const level = rainLevel(options)
    assert.ok(level.drops > drops && level.drops <= MAX_DROPS)
    drops = level.drops
    effect.update(camera, options)
    const lines = scene.getObjectByName('weather:rain')
    assert.equal(lines.geometry.drawRange.count, drops * 2)
    assert.ok(lines.visible && lines.material.depthTest && !lines.material.depthWrite && !lines.castShadow)
    assert.equal(scene.getObjectByName('weather:road').visible, false)
    for (const change of optionsOff) {
      effect.update(camera, { ...options, ...change })
      assert.ok(scene.children.every(object => !object.visible))
    }
  }
  assert.equal(scene.children.length, 2, 'changing tiers reuses both batches')
})

test('street and overhead cameras wrap the same seeded field around the viewer', () => {
  const scene = new THREE.Scene()
  const effect = createRain(scene)
  const eye = new THREE.PerspectiveCamera()
  eye.position.set(21, 13, -32)
  effect.update(eye, street)
  const rain = scene.getObjectByName('weather:rain')
  const { uCentre, uTime } = rain.material.uniforms
  assert.deepEqual(uCentre.value.toArray(), [21, 16, -32])
  const { position, gust } = rain.geometry.attributes
  assert.notDeepEqual(position.array, gust.array)
  for (let i = 0; i < position.count; i += 2) {
    assert.equal(position.getY(i), position.getY(i + 1))
    assert.equal(gust.getY(i), gust.getY(i + 1))
  }
  const overhead = new THREE.OrthographicCamera()
  overhead.position.set(50, 100, 50)
  effect.update(overhead, street)
  assert.deepEqual(uCentre.value.toArray(), [0, 3, 0])
  assert.equal(uTime.value, street.time)
  assert.equal(rain.geometry.attributes.position, position)
})

test('the nearest active cars get wipers with priority for the driven car, never parked or hidden rides', () => {
  const scene = new THREE.Scene()
  const ride = x => {
    const mesh = new THREE.Object3D()
    mesh.position.x = x
    scene.add(mesh)
    return { kind: 'car', traffic: true, mesh }
  }
  const far = ride(31), parked = { ...ride(0), traffic: false }
  const hidden = ride(0), removed = ride(1), bike = { ...ride(0), kind: 'scooter' }
  hidden.mesh.visible = false
  scene.remove(removed.mesh)
  const mine = { ...ride(20), occupied: true, traffic: false }
  const first = ride(2), second = ride(7)
  const fleet = [far, parked, hidden, removed, bike, second, first, mine]
  const selected = limit => wetCars(fleet, camera.position, limit).map(item => item.ride)
  assert.deepEqual(selected(2), [mine, first])
  assert.deepEqual(selected(6), [mine, first, second])
})

test('wipers return to rest and repeat the same arc at 30, 60 and 120 Hz', () => {
  for (const rate of [30, 60, 120]) {
    let t = 0
    for (let i = 0; i < rate * 1.4; i++) {
      const angle = wiperAngle(t, 0)
      assert.ok(angle >= .08 && angle <= 1.48)
      if (i === rate * .7) assert.equal(angle, 1.48)
      t += 1 / rate
    }
    assert.ok(Math.abs(wiperAngle(t, 0) - wiperAngle(0, 0)) < 1e-8)
  }
})

test('wheel mist reverses with travel, spreads out and fades before recycling', () => {
  const at = (speed, age) => tirePlume(speed, age, .75, {})
  const spray = at(15, .5)
  assert.equal(at(0, .5).alpha, 0)
  assert.equal(at(1.5, .5).alpha, 0)
  assert.ok(at(4, .5).alpha < spray.alpha && spray.alpha > 0)
  assert.ok(spray.trail < 0)
  assert.equal(at(-15, .5).trail, -spray.trail)
  assert.ok(at(15, 0).side < spray.side && at(15, 1).size > spray.size)
  assert.equal(at(15, 1).alpha, 0)
})

test('mist stays low and neighbouring streaks overlap even with the fewest drops', () => {
  const count = rainLevel(street).mist
  for (const speed of [-16, 5, 11, 16, 30]) {
    for (let i = 0; i < count; i++) {
      const head = tirePlume(speed, i / count, 1, {})
      const tail = tirePlume(speed, (i + 1) / count, 1, {})
      assert.ok(head.up > 0 && head.up < .17)
      assert.ok(head.streak + tail.streak > Math.abs(tail.trail - head.trail))
      assert.ok(head.alpha < .14)
    }
  }
})

test('nearby wipers and spray fit the draw budget and freeze with the simulation clock', () => {
  const scene = new THREE.Scene()
  const vehicles = Object.entries(data.archetypes).filter(([, a]) => !a.kind || a.kind === 'car').map(([id]) => {
    const mesh = makeVehicle(data, id, 3, new THREE.MeshBasicMaterial(), atlas, {})
    scene.add(mesh)
    return { kind: 'car', mesh, traffic: true, speed: 15 }
  })
  const effect = createRain(scene)
  effect.update(camera, { ...street, vehicles })
  const road = scene.getObjectByName('weather:road')
  const pos = road.geometry.attributes.position
  const snapshot = pos.array.slice()
  assert.ok(road.material.forceSinglePass && !road.castShadow)
  assert.equal(road.geometry.drawRange.count / 3, 240)
  effect.update(camera, { ...street, vehicles })
  assert.deepEqual(pos.array, snapshot)
  effect.update(camera, { ...street, vehicles, time: 10.1 })
  assert.notDeepEqual(pos.array, snapshot)
  effect.update(camera, { ...street, vehicles, tier: 'ultra' })
  assert.equal(road.geometry.drawRange.count, MAX_QUADS * 6)
  assert.ok(pos.array.every(Number.isFinite))
  for (const ride of vehicles) {
    ride.speed = 0
    effect.update(camera, { ...street, vehicles: [ride] })
    assert.equal(road.geometry.drawRange.count, 24, 'stopped at a light, only blades and arms remain')
    const [, base, top] = ride.mesh.userData.windshield
    for (let i = 0; i < 16; i++) {
      assert.ok(Math.abs(pos.getX(i)) < base.x)
      assert.ok(pos.getY(i) > base.y && pos.getY(i) < top.y)
      assert.ok(pos.getZ(i) > top.z && pos.getZ(i) < base.z + .04)
    }
  }
  effect.update(camera, { ...street, vehicles, tier: 'performance' })
  assert.equal(road.visible, false)
})

test('tourer blades follow the authored body under braking, steering and roll', () => {
  const scene = new THREE.Scene()
  const mesh = makeVehicle(data, 'grand-tourer', 3, new THREE.MeshBasicMaterial(), atlas, {})
  const body = new THREE.Object3D()
  mesh.userData.heroVehicle = { bodies: [body] }
  scene.add(mesh)
  const effect = createRain(scene)
  const options = { ...street, vehicles: [{ kind: 'car', mesh, occupied: true, speed: 0 }] }
  effect.update(camera, options)
  const road = scene.getObjectByName('weather:road')
  const pos = road.geometry.attributes.position
  const initial = Array.from({ length: 16 }, (_, i) => new THREE.Vector3().fromBufferAttribute(pos, i))
  mesh.position.set(6, 0, -5)
  mesh.rotation.y = .8
  body.rotation.set(.016, 0, -.02)
  effect.update(camera, options)
  assert.equal(road.geometry.drawRange.count, 24)
  for (const [i, point] of initial.entries()) {
    assert.ok(point.y > .89 && point.y < 1.39)
    point.applyQuaternion(body.quaternion).applyQuaternion(mesh.quaternion).add(mesh.position)
    assert.ok(point.distanceTo(new THREE.Vector3().fromBufferAttribute(pos, i)) < 1e-5)
  }
})
