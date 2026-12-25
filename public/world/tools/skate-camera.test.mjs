import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import * as THREE from 'three'
import { interpolatePlayer } from '../engine/fixed-step.js'

globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1 }
const { state, data } = await import('../engine/state.js')
const { cam, initCamera, updateCamera, orbitView, setCameraMode, setReducedMotion } = await import('../engine/camera.js')
data.world = JSON.parse(readFileSync(new URL('../data/world.json', import.meta.url)))

const shortArc = a => Math.atan2(Math.sin(a), Math.cos(a))
function mount(p, aspect) {
  Object.assign(state.player, p, { vehicle: 'skateboard' })
  state.mode = 'vehicle'
  initCamera(aspect)
  setCameraMode('chase')
}

// Two sustained mirrored arcs with a change of edge, followed by a straight
// rollout. Cross ±π on both edges. The board simulates at 60 Hz regardless
// of how many interpolated camera frames we sample between physics ticks.
function route(speed, rate, edge) {
  const path = [{ x: 0, y: 0, z: 0, yaw: edge * (Math.PI - .2), speed }]
  for (let i = 0; i < 300; i++) {
    const p = path[i]
    const turn = i < 60 || i >= 240 ? 0 : i < 150 ? rate : -rate
    const yaw = shortArc(p.yaw + edge * turn / 60)
    const vx = speed * Math.sin(yaw), vz = speed * Math.cos(yaw)
    path.push({ x: p.x + vx / 60, z: p.z + vz / 60, y: 0, yaw, speed, vx, vz })
  }
  return path
}

test('board chase keeps a half second of both carves visible and settles on rollout', () => {
  for (const [speed, rate] of [[8, 2.3], [11.5, 1.85]]) for (const edge of [-1, 1]) {
    const path = route(speed, rate, edge)
    for (const aspect of [390 / 844, 375 / 507, 1280 / 720]) for (const hz of [30, 60, 120]) {
      mount(path[0], aspect)
      const at = t => interpolatePlayer(path[Math.floor(t)], path[Math.floor(t) + 1], t % 1)
      let lag = 0, outside = 0, endLag = 0
      for (let i = 0; i < hz * 4.5; i++) {
        const t = i * 60 / hz
        const p = Object.assign(state.player, path[Math.floor(t) + 1])
        const focus = at(t), next = at(t + 30)
        updateCamera(1 / hz, focus, { x: p.vx, z: p.vz }, aspect)
        cam.camera.updateMatrixWorld(true)
        endLag = Math.abs(shortArc(focus.yaw + Math.PI - cam.currentYaw))
        lag = Math.max(lag, endLag)
        const point = new THREE.Vector3(next.x, 0, next.z).project(cam.camera)
        outside = Math.max(outside, Math.abs(point.x))
        assert.ok(Math.abs(point.y) < 1 && Math.abs(point.z) < 1)
      }
      const context = JSON.stringify({ speed, edge, hz, aspect, outside, lag, endLag })
      assert.ok(outside < .95, context)
      assert.ok(lag < .33 && endLag < .01, context)
      assert.equal(cam.drive, null)
      assert.equal(cam.driveFov, 0)
    }
  }
})

test('the board follows its displayed heading, leaves orbit alone and eases back from a turnaround', () => {
  const aspect = 375 / 507, dt = 1 / 60
  for (const reduced of [false, true]) {
    const start = { x: 0, z: 0, y: 0, yaw: 0, speed: 9 }
    mount(start, aspect)
    setReducedMotion(reduced)
    const tick = focus => updateCamera(dt, focus, { x: 0, z: 9 }, aspect)
    state.player.yaw = .04
    tick(start)
    assert.equal(cam.currentYaw, Math.PI)
    orbitView(60, -24)
    const orbit = [cam.desiredYaw, cam.desiredPitch]
    state.player.yaw = Math.PI
    const turned = { ...start, yaw: Math.PI }
    for (let i = 0; i < 175; i++) tick(turned)
    assert.deepEqual([cam.desiredYaw, cam.desiredPitch], orbit)
    for (let i = 0; i < 150; i++) {
      const previous = cam.currentYaw
      tick(turned)
      assert.ok(Math.abs(cam.currentYaw - previous) <= dt * 3.5)
    }
    assert.ok(Math.abs(shortArc(cam.currentYaw)) < .01)
  }
})

test('reduced motion stays behind the board even during a continuous tight turn', () => {
  const aspect = 375 / 507, dt = 1 / 60
  const p = state.player
  mount({ x: 0, z: 0, y: 0, yaw: 0, speed: 3 }, aspect)
  setReducedMotion(true)
  for (let i = 0; i < 240; i++) {
    p.yaw += 2.8 * dt
    const x = p.speed * Math.sin(p.yaw), z = p.speed * Math.cos(p.yaw)
    p.x += x * dt
    p.z += z * dt
    updateCamera(dt, p, { x, z }, aspect)
    assert.ok(Math.abs(shortArc(p.yaw + Math.PI - cam.currentYaw)) < .45)
  }
})

test('a push through a tight bend keeps the next half second in view on a tall phone', async () => {
  const { stepVehicle, CollisionWorld } = await import('../engine/physics.js')
  const h = JSON.parse(readFileSync(new URL('../data/vehicles.json', import.meta.url))).archetypes.skateboard.handling
  const world = new CollisionWorld(), aspect = 390 / 844
  for (const edge of [-1, 1]) {
    const deck = { kind: 'skateboard', x: 0, y: 0, z: 0, yaw: 0, angularVel: 0, speed: 3, lateral: 0 }
    const path = [{ ...deck }]
    for (let i = 0; i < 240; i++) {
      const steer = i < 30 ? 0 : i < 115 ? edge : -edge
      stepVehicle(deck, h, { steer, throttle: 1, brake: 0 }, 1 / 60, world)
      path.push({ ...deck })
    }
    const at = t => interpolatePlayer(path[Math.floor(t)], path[Math.floor(t) + 1], t % 1)
    for (const reduced of [false, true]) for (const hz of [30, 60, 120]) {
      mount(path[0], aspect)
      setReducedMotion(reduced)
      for (let i = 0; i < hz * 3.4; i++) {
        const t = i * 60 / hz, p = Object.assign(state.player, path[Math.floor(t) + 1])
        updateCamera(1 / hz, at(t), { x: p.speed * Math.sin(p.yaw), z: p.speed * Math.cos(p.yaw) }, aspect)
        cam.camera.updateMatrixWorld(true)
        const next = at(t + 30)
        const point = new THREE.Vector3(next.x, 0, next.z).project(cam.camera)
        assert.ok(Math.abs(point.x) < 1, JSON.stringify({ x: point.x, i, hz, reduced, edge }))
      }
    }
  }
})
