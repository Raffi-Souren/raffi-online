import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import * as THREE from 'three'
import { createRenderPoses } from '../engine/render-poses.js'
import { settleChassis } from '../engine/ground-support.js'
import { applyVehicleContact, shadowDue, updateDriverLight } from '../engine/vehicle-contact.js'

globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1 }
globalThis.screen = { width: 1280, height: 720 }
const { gfx, initMaterials } = await import('../engine/render.js')
const { CollisionWorld } = await import('../engine/physics.js')
const { data } = await import('../engine/state.js')
const { makeVehicle } = await import('../gen/vehicles.js')
const vehicles = JSON.parse(fs.readFileSync(new URL('../data/vehicles.json', import.meta.url)))
const atlas = { uv: () => ({ u0: 0, v0: 0, u1: 1, v1: 1 }), uvAt: (_, u, v) => [u, v] }
const sun = new THREE.Vector3(.4, .8, -.4).normalize()

test('the fixed 60 Hz game clock refreshes on every scheduled frame, including after a rewind', () => {
  for (const hz of [20, 30]) {
    let t = 0, last = -Infinity
    for (let frame = 0; frame < 60 * 60; frame++) {
      t += 1 / 60
      const due = shadowDue(t, last, hz)
      assert.equal(due, frame % (60 / hz) === 0, JSON.stringify({ frame, hz }))
      if (due) last = t
      assert.equal(shadowDue(t, last, hz), false, 'rendering a second time cannot resubmit the same map')
    }
    assert.ok(shadowDue(1, last, hz))
  }
})

test('beam, tire contact and shade follow the visible mesh through a fast turn past 90 degrees', () => {
  const road = { ...THREE.ShaderLib.standard, uniforms: {} }
  applyVehicleContact(road)
  const { uRideBody, uRideCentre, uRideAxles, uRideCast } = road.uniforms
  const lamp = new THREE.SpotLight()
  const scene = new THREE.Scene()
  const poses = createRenderPoses()
  const car = makeVehicle(vehicles, 'sedan', 3, new THREE.MeshStandardMaterial(), atlas, {})
  const silhouette = vehicles.archetypes.sedan.silhouette
  scene.add(car)
  car.rotation.set(0, 1.5, 0, 'YXZ')
  car.position.set(17, .08, 3)
  poses.capture(scene)
  const player = { x: 17.5, y: .1, z: 3, yaw: 1.7 }
  car.rotation.y = player.yaw
  car.position.set(player.x, player.y, player.z)
  for (const alpha of [0, .25, .5, .75, 1]) {
    poses.apply(alpha)
    updateDriverLight(lamp, player, silhouette, car, sun, false)
    const expected = new THREE.Vector3(0, .85, car.userData.length * .5 + .14).applyQuaternion(car.quaternion).add(car.position)
    assert.ok(expected.distanceTo(lamp.position) < 1e-8)
    assert.deepEqual(uRideCentre.value.toArray(), [...car.position.toArray(), 1])
    const { x: c, y: s, z: w, w: d } = uRideBody.value
    assert.equal(w * 2, car.userData.width)
    assert.equal(d * 2, car.userData.length)
    for (const { pivot } of car.userData.wheels) {
      const contact = new THREE.Vector3(pivot.x, 0, pivot.z).applyQuaternion(car.quaternion)
      assert.ok(Math.abs(Math.abs(contact.x * c - contact.z * s) - uRideAxles.value.x) < 1e-8)
      assert.ok(Math.abs(Math.abs(contact.x * s + contact.z * c) - uRideAxles.value.y) < 1e-8)
    }
    assert.equal(uRideCast.value.length(), 0, 'physical tiers keep their own sun shadows')
    assert.ok(car.castShadow && car.receiveShadow)
    poses.restore()
  }
  updateDriverLight(lamp, player, silhouette, car, sun, true)
  assert.ok(uRideCast.value.dot(new THREE.Vector2(sun.x, sun.z)) < 0)
  updateDriverLight(lamp, player, null)
  assert.equal(uRideCentre.value.w, 0, 'exit and interiors clear the footprint')
})

test('a wall dims the beam smoothly, including when the GT bumper pokes through it', () => {
  const light = new THREE.SpotLight()
  const world = new CollisionWorld()
  const gt = vehicles.archetypes['grand-tourer'].silhouette
  const nose = gt.length * .5 + .14
  const player = { x: 0, y: 0, z: 0, yaw: 0 }
  world.add({ type: 'box', x: 0, z: 12.05, hx: 9, hz: .05 })
  let previous = 0
  for (let i = -8; i <= 80; i++) {
    const gap = i / 10
    player.z = 12 - nose - gap
    const gain = updateDriverLight(light, player, gt, null, sun, false, world)
    assert.ok(gain >= previous && gain - previous < .04, `gap ${gap}, gain ${gain}`)
    if (gap <= .2) assert.equal(gain, 0)
    if (gap >= 7.3) assert.equal(gain, 1)
    // Bound the light arriving at the wall for the full 210 intensity.
    assert.ok(210 * gain / Math.max(.01, gap * gap) < 5.5)
    previous = gain
  }
})

test('posts and treads leave the beam alone, a rotated wall dims it and recovery is frame-rate independent', () => {
  const gt = vehicles.archetypes['grand-tourer'].silhouette
  const yaw = 1.9, x = Math.sin(yaw) * 3, z = Math.cos(yaw) * 3
  for (const hz of [30, 60, 120]) {
    const light = new THREE.SpotLight(), world = new CollisionWorld()
    const player = { x: 0, y: 0, z: 0, yaw }
    const sample = t => updateDriverLight(light, player, gt, null, sun, false, world, t)
    world.addAll([
      { type: 'circle', x, z, r: .35, tag: 'streetlight-small' },
      { type: 'box', x, z, hx: .12, hz: .1 },
      { type: 'ramp', x, z, w: 5, d: 1, steps: 4, h: 1, ry: -yaw },
      { type: 'box', x, z, hx: 5, hz: .5, y: 3, height: 2, ry: -yaw },
    ])
    assert.equal(sample(0), 1)
    world.add({ type: 'box', x, z, hx: 6, hz: .4, ry: -yaw })
    assert.equal(sample(1), 0)
    world.clear()
    assert.equal(sample(1), 0)
    for (let i = 1; i <= hz / 10; i++) sample(1 + i / hz)
    assert.ok(Math.abs(sample(1.1) - (1 - Math.exp(-1.4))) < 1e-8)
    assert.equal(sample(.4), 1, 'a rewind cannot retain stale dimming')
  }
})

test('the shadow plane meets all four wheels with raised front tires and a rolled chassis', () => {
  const car = makeVehicle(vehicles, 'grand-tourer', 5, new THREE.MeshStandardMaterial(), atlas, {})
  const world = new CollisionWorld(), lamp = new THREE.SpotLight(), road = { ...THREE.ShaderLib.standard, uniforms: {} }
  const gt = vehicles.archetypes['grand-tourer'].silhouette
  const vehicle = { mesh: car, x: 0, z: 0, yaw: 0 }
  world.add({ type: 'ramp', x: 0, z: 1.6, w: 6, d: 1, steps: 1, h: .96, ry: 0 })
  settleChassis(vehicle, world, 1 / 60)
  assert.ok(vehicle.groundPitch < -.3)
  car.position.y = vehicle.y
  applyVehicleContact(road)
  const { uRideBody, uRideSlope, uRideAxles, uRideCentre } = road.uniforms
  for (const [yaw, roll] of [[0, 0], [1.9, .18], [-2.3, -.14]]) {
    car.rotation.set(vehicle.groundPitch, yaw, roll, 'YXZ')
    updateDriverLight(lamp, vehicle, gt, car, sun, false)
    const expected = new THREE.Vector3(0, .85, car.userData.length * .5 + .14).applyQuaternion(car.quaternion).add(car.position)
    assert.ok(expected.distanceTo(lamp.position) < 1e-8)
    const b = uRideBody.value, s = uRideSlope.value
    for (const { pivot } of car.userData.wheels) {
      const p = new THREE.Vector3().copy(pivot).applyQuaternion(car.quaternion).add(car.position)
      p.y -= pivot.y
      if (!roll) assert.ok(Math.abs(p.y - (pivot.z > 0 ? .96 : 0)) < 1e-8)
      p.sub(uRideCentre.value)
      const x = p.x * b.x - p.z * b.y, z = p.x * s.x + p.z * s.y
      if (!roll) assert.ok(Math.abs(p.y) > .42, 'outside the old flat shadow band')
      assert.ok(Math.abs(Math.abs(x) - uRideAxles.value.x) < 1e-8)
      assert.ok(Math.abs(Math.abs(z) - uRideAxles.value.y) < 1e-8)
      assert.ok(Math.abs(p.y - (x * s.z + z * s.w)) < 1e-8)
    }
  }
})

test('both city materials apply the same contact to lit ground before fog without adding it to actors', () => {
  // Canvas stub for initMaterials' unrelated procedural foliage atlas.
  const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {} }) })
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) }
  data.npcs = { replay: { ghostOpacity: .5 } }
  gfx.renderer = { capabilities: { getMaxAnisotropy: () => 1 } }
  gfx.scene = new THREE.Scene()
  gfx.quality = { tier: 'balanced' }
  initMaterials(new THREE.Texture(), { urbanSurfaces: {} })
  for (const [tier, lib] of [['physical', 'standard'], ['low', 'basic']]) {
    const set = gfx.materialSets[tier]
    const ground = { ...THREE.ShaderLib[lib], uniforms: {} }
    set.opaque.onBeforeCompile(ground)
    assert.ok(ground.uniforms.uRideCentre && ground.uniforms.uSurfaceAlbedo)
    assert.match(ground.vertexShader, /vSurfaceUp = /)
    assert.match(ground.fragmentShader, /vSurfaceUp > 0\.75/)
    assert.match(ground.fragmentShader, /delta\.y - dot\(local, uRideSlope\.zw\)/)
    assert.match(ground.fragmentShader, /outgoingLight \*= 1\.0 - rideShade/)
    assert.ok(ground.fragmentShader.indexOf('rideShade(delta)') < ground.fragmentShader.indexOf('#include <fog_fragment>'))
    const actor = { ...THREE.ShaderLib[lib], uniforms: {} }
    set.actor.onBeforeCompile(actor)
    assert.equal(actor.uniforms.uRideCentre, undefined)
  }
})
