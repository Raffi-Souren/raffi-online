import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import * as THREE from 'three'
import { driveFrame } from '../engine/drive-camera-core.js'

globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1 }
const { data, state } = await import('../engine/state.js')
const { cam, initCamera, setCameraMode, updateCamera, orbitView, setDrivingView, setReducedMotion } = await import('../engine/camera.js')
const { gfx, initMaterials, streetFogNear } = await import('../engine/render.js')
const { CollisionWorld } = await import('../engine/physics.js')
const { makeBuilderSet } = await import('../gen/builder.js')
const { buildRoadGraph, emitLaneDash, ROAD_Y } = await import('../gen/roads.js')
const { buildWaterfront, hicksTurnaround } = await import('../gen/shoreline.js')
data.world = JSON.parse(fs.readFileSync(new URL('../data/world.json', import.meta.url)))
const { world } = data
const stop = hicksTurnaround(world)
const phone = 390 / 844
const desktop = 1280 / 800

test('straight speed lowers the lens, braking opens the view and a reset forgets the old corner', () => {
  const pose = { vehicle: 'grand-tourer', x: 0, z: 0, speed: 36, yaw: Math.PI - .01 }
  const step = (last, change = {}, dt = 1 / 60) => driveFrame(last, { ...pose, ...change }, dt, desktop, 1)
  const fast = step(null)
  const slow = step(null, { speed: 8 })
  assert.ok(fast.pitch < slow.pitch && fast.distance > slow.distance)
  const braking = step(fast, { speed: 34 })
  assert.ok(braking.pitch > fast.pitch && braking.pace > 34 && braking.pace < 36)
  const wrap = step(fast, { yaw: -Math.PI + .01 })
  assert.ok(wrap.turn > 0 && wrap.yawLead > 0 && wrap.offsetX < 0)
  assert.deepEqual(step(wrap, {}, 0), fast)
  for (const change of [{ x: 100 }, { vehicle: 'taxi' }]) assert.deepEqual(step(wrap, change), step(null, change))
})

test('manual orbit, reduced motion, zero feel, hood, other camera modes and smaller rides retain control', () => {
  const p = Object.assign(state.player, { vehicle: 'sedan', x: 0, z: 0, y: 0, yaw: 0, speed: 14 })
  state.mode = 'vehicle'
  const tick = () => updateCamera(1 / 60, p, { x: 0, z: p.speed }, phone)
  initCamera(phone)
  setCameraMode('chase')
  tick()
  assert.ok(cam.drive)
  orbitView(60, -24)
  const requested = [cam.desiredYaw, cam.desiredPitch]
  tick()
  assert.equal(cam.drive, null)
  assert.deepEqual([cam.desiredYaw, cam.desiredPitch], requested)
  for (let i = 0; i < 181; i++) tick()
  assert.ok(cam.drive)
  setReducedMotion(true)
  tick()
  assert.equal(cam.drive, null)
  assert.equal(cam.desiredPitch, .38)
  setReducedMotion(false)
  cam.feelIntensity = 0
  tick()
  assert.equal(cam.drive, null)
  cam.feelIntensity = 1
  setDrivingView('hood')
  tick()
  assert.equal(cam.drive, null)
  assert.equal(cam.camera.position.y, 1.32)
  setDrivingView('chase')
  for (const mode of ['classic', 'birds', 'free']) {
    setCameraMode(mode)
    tick()
    assert.equal(cam.drive, null)
  }
  setCameraMode('chase')
  for (const vehicle of ['skateboard', 'scooter', null]) {
    state.mode = vehicle ? 'vehicle' : 'foot'
    p.vehicle = vehicle
    tick()
    assert.equal(cam.drive, null)
  }
})

// Drive from the lane into a 9 m radius semicircle at 10 m/s, then return in
// the opposite lane. Smooth the lateral move across the mouth in both directions.
function pose(t, direction) {
  const speed = 10, radius = 9, duration = Math.PI * radius / speed
  const angle = Math.max(0, Math.min(Math.PI, t * speed / radius))
  const out = t > duration
  const d = Math.max(-t, 0, t - duration) * speed
  const u = Math.min(1, d / 18)
  const delta = radius - world.roadGraph.laneWidth / 2
  const offset = radius - delta * u * u * (3 - 2 * u)
  const steer = Math.atan(delta * 6 * u * (1 - u) / 18)
  return {
    x: stop.x - direction * Math.cos(angle) * offset, y: 0, z: stop.z + Math.sin(angle) * radius - d,
    yaw: direction * (angle + (out ? steer : -steer)), speed, vehicle: 'grand-tourer',
  }
}

test('Hicks keeps the next second of road and all four corners of the car on screen both ways', () => {
  const atlas = { uv: () => [0, 0, 1, 1], uvAt: (_, u, v) => [u, v] }
  const collision = new CollisionWorld()
  const bowl = world.districts.find(d => d.id === 'bowl')
  collision.addAll(buildWaterfront(makeBuilderSet({}, atlas).opaque, atlas, world, bowl, buildRoadGraph(world)))
  state.mode = 'vehicle'
  for (const aspect of [phone, desktop]) for (const hz of [30, 60, 120]) for (const direction of [-1, 1]) {
    const p = Object.assign(state.player, pose(-3, direction))
    initCamera(aspect)
    setCameraMode('chase')
    for (let frame = -3 * hz; frame <= 5 * hz; frame++) {
      const t = frame / hz
      Object.assign(p, pose(t, direction))
      const s = Math.sin(p.yaw), c = Math.cos(p.yaw)
      updateCamera(1 / hz, p, { x: s * p.speed, z: c * p.speed }, aspect, collision)
      cam.camera.updateMatrixWorld(true)
      const project = (x, z) => new THREE.Vector3(x, 0, z).project(cam.camera)
      const next = pose(t + 1, direction)
      const ahead = project(next.x, next.z)
      assert.ok(Math.abs(ahead.x) < (aspect === phone ? .82 : .34) && Math.abs(ahead.y) < 1 && Math.abs(ahead.z) < 1)
      for (const dx of [-1.1, 1.1]) for (const dz of [-2.65, 2.65]) {
        const corner = project(p.x + dx * c + dz * s, p.z - dx * s + dz * c)
        assert.ok(Math.abs(corner.x) < .65 && Math.abs(corner.y) < .65 && Math.abs(corner.z) < 1)
      }
      const lag = p.yaw + Math.PI - cam.currentYaw
      assert.ok(Math.abs(Math.atan2(Math.sin(lag), Math.cos(lag))) < .11)
    }
  }
})

test('aerial perspective follows the outdoor grade without changing Performance fog or exceeding the short draw range', () => {
  for (const grade of ['haze', 'dusk', 'night']) {
    const { fogNear } = world.grades[grade]
    assert.equal(streetFogNear(fogNear, 180, 'performance'), 90)
    assert.equal(streetFogNear(fogNear, 500, null), fogNear)
    for (const [tier, far] of [['balanced', 260], ['high', 500], ['ultra', 620]]) {
      const near = streetFogNear(fogNear, far, tier)
      assert.ok(near > 40 && near < 100 && near < far / 2)
    }
  }
})

test('paint runs along either road axis without a second rectangle of asphalt', () => {
  const atlas = { uv: name => name }
  for (const horizontal of [true, false]) {
    const marks = []
    emitLaneDash({ plane: mark => marks.push(mark) }, atlas, stop.x, stop.startZ, horizontal)
    assert.equal(marks.length, 1)
    const [mark] = marks
    assert.equal(mark.rect, 'white')
    assert.equal(mark.y, ROAD_Y + .01)
    assert.equal(horizontal ? mark.w : mark.d, 3)
    assert.equal(horizontal ? mark.d : mark.w, .14)
  }
})

test('Hicks wheel paths use the authored circle, only on physical asphalt, before the rain film', () => {
  const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {} }) })
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) }
  data.npcs = { replay: { ghostOpacity: .5 } }
  gfx.renderer = { capabilities: { getMaxAnisotropy: () => 1 } }
  gfx.scene = new THREE.Scene()
  gfx.quality = { tier: 'balanced' }
  for (const channels of [{ urbanSurfaces: {} }, {}]) {
    initMaterials(new THREE.Texture(), channels)
    for (const [set, lib] of [['physical', 'standard'], ['low', 'basic']]) {
      const shader = { ...THREE.ShaderLib[lib], uniforms: {} }
      gfx.materialSets[set].opaque.onBeforeCompile(shader)
      const glsl = shader.fragmentShader
      if (channels.urbanSurfaces && set === 'physical') {
        assert.deepEqual(shader.uniforms.uHicks.value.toArray(), [stop.x, stop.z, stop.radius, world.roadGraph.laneWidth / 2])
        for (const source of [shader.vertexShader, glsl]) assert.match(source, /centroid varying vec2 vMapUv;/)
        assert.match(glsl, /urbanSlot == 1\.0 && vSurfaceUp > 0\.9/)
        assert.ok(glsl.indexOf('float wear') < glsl.indexOf('float surfaceWet'))
      } else {
        assert.doesNotMatch(glsl, /uHicks/)
      }
    }
  }
})
