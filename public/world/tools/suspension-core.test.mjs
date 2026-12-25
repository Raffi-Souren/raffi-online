import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import * as THREE from 'three'
import { createSuspension, stepSuspension } from '../engine/suspension-core.js'
import { applyVehicleContact, updateDriverLight } from '../engine/vehicle-contact.js'

globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1 }
globalThis.screen = { width: 1280, height: 720 }
const { makeVehicle, animateVehicle } = await import('../gen/vehicles.js')
const { prepareHeroVehicle } = await import('../engine/hero-vehicle.js')
const { createActorBatcher } = await import('../engine/actor-batching.js')
const data = JSON.parse(readFileSync(new URL('../data/vehicles.json', import.meta.url)))
const atlas = { uv: () => ({ u0: 0, v0: 0, u1: 1, v1: 1 }), uvAt: (_, u, v) => [u, v] }
const material = new THREE.MeshStandardMaterial({ transparent: true, vertexColors: true })
const car = (id, tiles = atlas) => makeVehicle(data, id, 17, material, tiles, {})
const create = id => createSuspension(id, data.archetypes[id].silhouette)
const near = (a, b, epsilon = 1e-6) => assert.ok(Math.abs(a - b) < epsilon, a + ' vs ' + b)

test('an upshift nudges the nose down then releases it without lifting the hubs', () => {
  const s = create('coupe-sport')
  for (let i = 0; i < 5; i++) stepSuspension(s, 1 / 60, 15, 0, { shiftTimer: .09 - i / 60 })
  assert.ok(s.pitch > .001 && s.pitch < .01)
  assert.equal(s.heave, 0)
  assert.deepEqual(s.travel, [0, 0, 0, 0])
  for (let i = 0; i < 60; i++) stepSuspension(s, 1 / 60, 15, 0, { shiftTimer: 0 })
  near(s.pitch, 0)
})

test('fleet braking dips the nose, left turns lift the left sill, and each car has its own response', () => {
  const poses = new Map()
  for (const [id, arch] of Object.entries(data.archetypes)) {
    if (arch.riderVisible) continue
    const s = create(id)
    for (let i = 0; i < 30; i++) {
      stepSuspension(s, 1 / 60, 12, 0, { longitudinalAccel: -8, lateralAccel: 7 })
      assert.ok(s.pitch > 0 && s.roll > 0)
      assert.ok(s.halfBase * s.pitch + s.halfTrack * s.roll - s.heave <= .060001, id + ' bump stop')
    }
    poses.set(id, s.roll)
    for (let i = 0; i < 60; i++) stepSuspension(s, 1 / 60, 14, 0, { longitudinalAccel: 5, lateralAccel: -7 })
    assert.ok(s.pitch < 0 && s.roll < 0)
    for (let i = 0; i < 180; i++) stepSuspension(s, 1 / 60, 14, 0)
    near(s.pitch, 0); near(s.roll, 0); near(s.heave, 0)
  }
  assert.equal(new Set(poses.values()).size, poses.size)
  assert.ok(poses.get('track-coupe') < poses.get('grand-tourer'))
  assert.ok(poses.get('grand-tourer') < poses.get('rideshare-suv'))
})

test('a fixed acceleration gives the same transfer at 24, 30, 60 and 120 Hz', () => {
  const poses = [24, 30, 60, 120].map(hz => {
    const s = create('wagon')
    for (let i = 0; i < hz / 6; i++) stepSuspension(s, 1 / hz, 12, 0, { longitudinalAccel: -5, lateralAccel: 4 })
    return s
  })
  for (const s of poses) for (const key of ['pitch', 'roll', 'pitchRate', 'rollRate']) near(s[key], poses[0][key], 1e-10)
})

test('inner wheel steers tighter, both point to one turn centre, retry clears loads', () => {
  const s = create('pickup')
  for (const rack of [-.44, .44]) {
    stepSuspension(s, 1 / 60, 8, -1, { steeringAngle: rack, longitudinalAccel: 4, lateralAccel: 6 })
    const left = s.steer + s.split, right = s.steer - s.split
    assert.equal(Math.abs(left) > Math.abs(right), rack > 0)
    const wheelbase = 2 * s.halfBase, radius = wheelbase / Math.tan(rack)
    near(wheelbase / Math.tan(left) + s.halfTrack, radius)
    near(wheelbase / Math.tan(right) - s.halfTrack, radius)
  }
  stepSuspension(s, 0, 0, 0)
  for (const key of ['pitch', 'roll', 'heave', 'pitchRate', 'rollRate', 'heaveRate', 'steer', 'split']) assert.equal(s[key], 0)
})

test('pooled traffic starts without a phantom launch, then reacts to speed, steering and a rising road', () => {
  const s = create('yellow-cab')
  stepSuspension(s, 1 / 60, 10, 0)
  assert.equal(s.pitch, 0)
  stepSuspension(s, 1 / 60, 9.9, .3, { y: .04 })
  assert.ok(s.pitch > 0 && s.roll > 0 && s.heave < 0)
  stepSuspension(s, 1 / 60, 9.8, 0, { tireSupport: [1, -1, 1, -1] })
  assert.deepEqual(s.travel, [.14, -.17, .14, -.17])
})

test('all four tire bottoms and shader contacts meet independent supports on a banked grade', () => {
  const mesh = car('sedan')
  const ride = { y: .22, groundPitch: -.08, groundRoll: .04, tireSupport: [.06, .32, .18, .34] }
  mesh.rotation.set(ride.groundPitch, 1.92, ride.groundRoll, 'YXZ')
  mesh.position.y = ride.y
  animateVehicle(mesh, 1 / 60, 0, 0, false, ride)
  const shader = { uniforms: {}, fragmentShader: THREE.ShaderLib.standard.fragmentShader }
  applyVehicleContact(shader)
  const silhouette = data.archetypes.sedan.silhouette
  updateDriverLight(new THREE.SpotLight(), ride, silhouette, mesh, new THREE.Vector3(), false)
  const { uRideContacts, uRideCentre, uRideSlope, uRideBody } = shader.uniforms
  const b = uRideBody.value, slope = uRideSlope.value
  for (const [i, wheel] of mesh.userData.wheels.entries()) {
    const hub = new THREE.Vector3().copy(wheel.pivot)
    hub.y += mesh.userData.suspension.travel[i]
    const point = mesh.localToWorld(hub)
    point.y -= wheel.pivot.y
    near(point.y, ride.tireSupport[i])
    point.sub(uRideCentre.value)
    const x = point.x * b.x - point.z * b.y, z = point.x * slope.x + point.z * slope.y
    near(point.y - x * slope.z - z * slope.w, uRideContacts.value.getComponent(i))
    const p = mesh.geometry.attributes.position
    near(p.getY(wheel.start), mesh.userData.basePositions[wheel.start * 3 + 1] + mesh.userData.suspension.travel[i])
  }
  mesh.geometry.dispose()
})

test('near and far batches share suspension data, sorted glass stays physical-only, steering and lamps remain independent', () => {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, .1, 180)
  const batcher = createActorBatcher(scene), a = car('yellow-cab'), b = car('yellow-cab')
  scene.add(a, b)
  const offset = [.01, .04, .025, .02]
  for (const low of [false, true]) {
    if (low) a.material = b.material = new THREE.MeshBasicMaterial({ transparent: true, vertexColors: true })
    for (const lod of [0, 1]) {
      a.position.z = b.position.z = lod ? -50 : -15
      batcher.update(camera)
      const version = a.geometry.attributes.position.version
      animateVehicle(a, .1, 11, .3, true, { tireSupport: offset, longitudinalAccel: -7, lateralAccel: 5 })
      animateVehicle(b, .1, 11, 0, false)
      const stats = batcher.update(camera), variant = a.userData.vehicleLods[lod]
      assert.equal(stats.batches, 1)
      assert.equal(stats.triangles, 2 * variant.geometry.index.count / 3)
      assert.equal(a.geometry.attributes.position.version, version)
      const batch = scene.children.find(m => m.isInstancedMesh && m.visible)
      const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader }
      batch.material.onBeforeCompile(shader, {})
      const values = shader.uniforms.actorData.value.image.data
      offset.forEach((v, i) => near(values[20 + i], v))
      assert.ok(values[28] > 0 && values[29] > 0 && values[31] > 0)
      assert.ok(values[8] > values[40])
      for (const i of [20, 21, 22, 23, 25, 28, 29, 30, 31]) near(values[32 + i], 0)
      const { actorRig, color } = batch.geometry.attributes
      assert.equal(actorRig.getW(0), 12)
      assert.equal(actorRig.getW(variant.wheels[0].start), 10)
      assert.equal(color.itemSize, !low && !lod ? 4 : 3)
      if (!low && !lod) {
        const indices = batch.geometry.index.array
        for (const i of indices.slice(-6 * variant.panes.length)) assert.ok(color.getW(i) > 0 && color.getW(i) < 1)
      }
    }
  }
  batcher.dispose()
  a.geometry.dispose(); b.geometry.dispose()
})

test('the authored car clears the Henry rear curb on both LODs without lifting a tire', async t => {
  t.mock.method(globalThis, 'fetch', async request => {
    const bytes = readFileSync(new URL(request.url ?? request))
    return { status: 200, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) }
  })
  const tiles = { ...atlas }
  await prepareHeroVehicle(tiles)
  const mesh = car('grand-tourer', tiles)
  const { bodies, wheels } = mesh.userData.heroVehicle
  // Facing the steps on Henry, parked against the top landing.
  const ride = { y: .4574777863294288, groundPitch: -.3173571073142373, groundRoll: 0,
    tireSupport: [0, .88, 0, .88], bumperSupport: [.22, 1.1, .22, 1.1] }
  mesh.position.y = ride.y
  mesh.rotation.x = ride.groundPitch
  for (const hz of [24, 30, 60, 120]) {
    animateVehicle(mesh, 0, 0, 0, false, ride)
    for (let i = 0; i < hz; i++) animateVehicle(mesh, 1 / hz, 0, 0, false, ride)
    mesh.updateMatrixWorld(true)
    for (const wheel of wheels) {
      const hub = wheel.getWorldPosition(new THREE.Vector3())
      near(hub.y - .35, wheel.position.z > 0 ? .88 : 0)
    }
    for (const body of bodies) {
      let lowest = Infinity
      const point = new THREE.Vector3()
      body.traverse(part => {
        if (!part.isMesh) return
        const attr = part.geometry.attributes.position
        for (let i = 0; i < attr.count; i++) {
          point.fromBufferAttribute(attr, i).applyMatrix4(part.matrixWorld)
          if (point.z < -1.95) lowest = Math.min(lowest, point.y)
        }
      })
      assert.ok(lowest >= .22 && lowest < .27, 'bumper height ' + lowest + ' at ' + hz)
    }
  }
  mesh.geometry.dispose()
})

test('an old cab heaves over and rocks back once, a track car stays flat', () => {
  const corner = (id) => {
    const s = create(id)
    for (let i = 0; i < 90; i++) stepSuspension(s, 1 / 60, 15, 0, { lateralAccel: 8 })
    const lean = s.roll * 180 / Math.PI
    let back = 0, wobble = 0
    for (let i = 0; i < 120; i++) { stepSuspension(s, 1 / 60, 15, 0); back = Math.min(back, s.roll); if (i > 90) wobble = Math.max(wobble, Math.abs(s.roll)) }
    return { lean, back: -back * 180 / Math.PI, wobble: wobble * 180 / Math.PI }
  }
  const cab = corner('yellow-cab'), track = corner('track-coupe')
  assert.ok(cab.lean > 3.5 && cab.lean < 6, 'visible, not a boat: ' + cab.lean)
  assert.ok(track.lean < cab.lean / 2)
  assert.ok(cab.back > .5 && track.back < .1, 'only one of them rocks')
  assert.ok(cab.wobble < .25, 'and it is over in a second and a half')
})

test('a changing road angle loads the suspension before the roof catches up, but never moves the hubs', () => {
  for (const [id, arch] of Object.entries(data.archetypes)) {
    if (arch.riderVisible) continue
    const s = create(id)
    stepSuspension(s, 0, 9, 0, { groundPitch: 0, groundRoll: 0 })
    const slope = { groundPitch: -.04, groundRoll: .04 }
    stepSuspension(s, 1 / 60, 9, 0, slope)
    assert.ok(s.pitch > .005 && s.pitch < .04, id + ' nose should follow a rising road with some lag')
    assert.ok(s.roll < -.005 && s.roll > -.04, id + ' weight lags the rising sill')
    assert.deepEqual(s.travel, [0, 0, 0, 0])
    for (let i = 0; i < 180; i++) stepSuspension(s, 1 / 60, 9, 0, slope)
    near(s.pitch, 0); near(s.roll, 0)
    stepSuspension(s, 0, 9, 0, { groundPitch: .07, groundRoll: -.08 })
    stepSuspension(s, 1 / 60, 9, 0, { groundPitch: .07, groundRoll: -.08 })
    near(s.pitch, 0); near(s.roll, 0)
  }
})

test('climbing a sharp step over several ticks cannot keep winding up the springs', () => {
  const s = create('wagon')
  for (let i = 0; i < 36; i++) {
    const grade = 1 - Math.exp(-32 * i / 60)
    stepSuspension(s, 1 / 60, 8, 0, { groundPitch: -.4 * grade, groundRoll: .3 * grade })
    assert.ok(Math.abs(s.pitch) * s.halfBase <= .05001)
    assert.ok(Math.abs(s.roll) * s.halfTrack <= .05001)
  }
})
