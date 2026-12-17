import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import * as THREE from 'three'
import { predictTouchdown, traversalFrame, traversalPose } from '../engine/loft-poses-core.js'
import { createLoftPose } from '../game/loft-poses.js'
import { LOFT, loftColliders } from '../game/loft-layout-core.js'
import { footStairs, traversalFloor } from '../game/traversal-core.js'
import { JUMP } from '../game/locomotion-core.js'
import { windowArrival } from '../game/loft-controls-core.js'

globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1 }
const { data, state } = await import('../engine/state.js')
const { CollisionWorld } = await import('../engine/physics.js')
const { cam, initCamera, setCameraMode, updateCamera, orbitView, setReducedMotion } = await import('../engine/camera.js')
data.world = JSON.parse(fs.readFileSync(new URL('../data/world.json', import.meta.url), 'utf8'))

const garden = LOFT.surfaces.find(s => s.id === 'garden')
const awning = LOFT.surfaces.find(s => s.id === 'awning')
const takeoff = { x: garden.x, y: garden.y, z: garden.z - garden.hz + 0.3 }
const flight = JUMP.speed * 2 / JUMP.gravity
const speed = 6
const air = { phase: 'air', vy: JUMP.speed, airTime: 0 }

test('touchdown follows the jump arc to the opposite roof, awning or street', () => {
  const p = { ...takeoff, traversal: air }
  assert.deepEqual(predictTouchdown(p, 0, -speed), { ...takeoff, z: takeoff.z - speed * flight })
  const drop = { ...awning, y: garden.y, traversal: { ...air, vy: -1 } }
  assert.equal(predictTouchdown(drop, 0, 0).y, awning.y)
  const drift = { ...drop, x: 0, traversal: { phase: 'drift', vy: -JUMP.driftSpeed } }
  const landing = predictTouchdown(drift, 2, 0)
  assert.equal(landing.y, 0)
  assert.equal(landing.x, drift.y * 2 / JUMP.driftSpeed)
  const bridge = { x: 0, y: 12, z: 0, traversal: { ...air, groundY: 12 } }
  assert.deepEqual(predictTouchdown(bridge, 0, -speed), { x: 0, y: 12, z: -speed * flight })
  const v = { x: 0, z: -speed }
  assert.equal(traversalFrame({ ...p, traversal: { phase: 'ground' } }, v, 0, 1), null)
  assert.ok(traversalFrame({ ...p, traversal: { phase: 'climb' } }, v, 0, 1).lift > 0)
})

const world = new CollisionWorld()
for (const collider of loftColliders()) world.add(collider)
const velocity = { x: 0, z: -speed }

test('the chase lens clears the stairs on descent and keeps the roof in view uphill', () => {
  const flight = LOFT.surfaces.find(s => s.id === 'stairs')
  const p = state.player
  for (const aspect of [390 / 844, 1.6]) for (const reduced of [false, true]) for (const dir of [1, -1]) {
    Object.assign(p, { x: flight.x, z: flight.z + dir * flight.hz, y: dir > 0 ? 0 : flight.y,
      yaw: dir > 0 ? Math.PI : 0, speed: 4, traversal: { phase: 'ground', grounded: true, surface: 'stairs' } })
    initCamera(aspect)
    setCameraMode('chase')
    setReducedMotion(reduced)
    const yaw = cam.currentYaw
    for (let i = -45; i < 240; i++) {
      p.z = flight.z + dir * (flight.hz - Math.max(i, 0) * p.speed / 60)
      p.y = traversalFloor(LOFT, p.x, p.z, flight.y)
      p.stride = i * p.speed / 90
      footStairs(p.traversal, p, world, LOFT)
      updateCamera(1 / 60, p, { x: 0, z: -dir * p.speed }, aspect, world)
      if (i < 0) continue
      assert.equal(cam.currentYaw, yaw)
      assert.equal(cam.bob, 0)
      const lens = cam.camera.position
      const tread = Math.floor((flight.z + flight.hz - lens.z) * flight.steps / (2 * flight.hz)) + 1
      if (tread > 0 && tread <= flight.steps) assert.ok(lens.y > tread * flight.y / flight.steps + .2)
      cam.camera.updateMatrixWorld(true)
      const foot = new THREE.Vector3(p.x, p.traversal.stair.height, p.z)
      const points = [foot, foot.clone().setY(foot.y + 1.9)]
      if (dir > 0) points.push(new THREE.Vector3(p.x, flight.y, flight.z - flight.hz))
      for (const point of points) {
        point.project(cam.camera)
        assert.ok(Math.abs(point.x) < .95 && Math.abs(point.y) < .95 && Math.abs(point.z) < 1)
      }
    }
  }
})

function runningStart(aspect, dt, yaw) {
  const p = state.player
  Object.assign(p, takeoff, { yaw, speed, traversal: { phase: 'ground', surface: 'garden' } })
  initCamera(aspect)
  setCameraMode('chase')
  for (let t = -1; t < 0; t += dt) {
    p.z = takeoff.z - speed * t
    updateCamera(dt, p, velocity, aspect, world)
  }
  return p
}

for (const [name, aspect] of [['phone', 390 / 844], ['desktop', 1280 / 800]]) {
  test(name + ' frames Raf and the landing before the apex at 30, 60 and 120 Hz', () => {
    const landing = new THREE.Vector3(takeoff.x, takeoff.y, takeoff.z - speed * flight)
    for (const hz of [30, 60, 120]) for (const yaw of [Math.PI, Math.PI / 2, -Math.PI / 2]) {
      const dt = 1 / hz
      const p = runningStart(aspect, dt, yaw)
      const heading = cam.currentYaw
      for (let t = dt; t < flight; t += dt) {
        p.z = takeoff.z - speed * t
        p.y = takeoff.y + JUMP.speed * t - 0.5 * JUMP.gravity * t * t
        p.traversal = { ...air, vy: JUMP.speed - JUMP.gravity * t, airTime: t }
        updateCamera(dt, p, velocity, aspect, world)
        cam.camera.updateMatrixWorld(true)
        assert.equal(cam.currentYaw, heading)
        for (const point of [new THREE.Vector3(p.x, p.y, p.z), new THREE.Vector3(p.x, p.y + 1.85, p.z), landing]) {
          if (point === landing && t < flight * 0.35) continue
          const { x, y, z } = point.clone().project(cam.camera)
          assert.ok(Math.abs(x) < 0.95 && Math.abs(y) < 0.85 && Math.abs(z) < 1, JSON.stringify({ t, yaw, hz, x, y, z }))
        }
      }
    }
  })
}

test('the first window view frames both arches and yields to the player exactly once', () => {
  const arrival = windowArrival(data.world, { fromWindow: true }, [])
  const bridge = data.world.landmarks.find(p => p.id === 'bridge')
  const { minZ, maxZ } = bridge.keepout
  for (const aspect of [374 / 682, 1280 / 800]) {
    for (const motion of ['walk', 'look', 'reduced']) {
      const p = Object.assign(state.player, arrival, { y: 0, speed: 0, traversal: { phase: 'ground' } })
      initCamera(aspect)
      setCameraMode('chase')
      cam.aimY = null
      cam.bridgeView = 1
      const still = { x: 0, z: 0 }
      const tick = (velocity = still) => updateCamera(1 / 60, p, velocity, aspect, world)
      tick()
      cam.camera.updateMatrixWorld(true)
      const pier = maxZ + (minZ - maxZ) / 4
      for (const dx of [-11, 0, 11]) {
        const cap = new THREE.Vector3(bridge.at.x + dx, bridge.deckY + 45, pier).project(cam.camera)
        assert.ok(Math.abs(cap.x) < 1 && cap.y > 0 && cap.y < 1, JSON.stringify({ aspect, cap }))
      }
      assert.ok(new THREE.Vector3(p.x, 0, p.z).project(cam.camera).y > -1)
      if (motion === 'look') orbitView(12, 8)
      if (motion === 'reduced') setReducedMotion(true)
      tick(motion === 'look' ? still : { x: 1, z: 0 })
      if (motion === 'reduced') assert.equal(cam.bridgeView, 0)
      for (let i = 0; i < 45; i++) tick()
      assert.equal(cam.bridgeView, 0)
    }
  }
})

test('phone keeps both cuffs visible when drifting sideways and reveals the approaching street', () => {
  const aspect = 390 / 844
  const dt = 1 / 60
  for (const vx of [-speed, speed]) {
    const p = state.player
    Object.assign(p, { x: 0, y: garden.y, z: 0, yaw: Math.PI, speed,
      traversal: { phase: 'ground', surface: 'garden' } })
    initCamera(aspect)
    setCameraMode('chase')
    for (let i = 0; i < 60; i++) updateCamera(dt, p, { x: 0, z: 0 }, aspect, world)
    p.traversal = { phase: 'drift', vy: -JUMP.driftSpeed, groundY: 0 }
    const landing = new THREE.Vector3(vx * garden.y / JUMP.driftSpeed, 0, 0)
    for (let t = dt; t < garden.y / JUMP.driftSpeed; t += dt) {
      p.x = vx * t
      p.y = garden.y - JUMP.driftSpeed * t
      updateCamera(dt, p, { x: vx, z: 0 }, aspect, world)
      cam.camera.updateMatrixWorld(true)
      for (const cuff of [-0.68, 0.68]) {
        const hand = new THREE.Vector3(p.x + cuff, p.y + 1.58, p.z).project(cam.camera)
        assert.ok(Math.abs(hand.x) < 1 && Math.abs(hand.y) < 1)
      }
      if (p.y <= 1.8) {
        const street = landing.clone().project(cam.camera)
        assert.ok(Math.abs(street.x) < 1 && Math.abs(street.y) < 1)
      }
    }
  }
})

test('rooftop solids stop the chase lens without changing its bearing', () => {
  for (const obstacle of LOFT.obstacles.filter(o => o.kind === 'solid')) {
    const edge = obstacle.z + obstacle.hz
    const p = state.player
    Object.assign(p, { x: obstacle.x, y: obstacle.y, z: edge + 2.2, yaw: 0, speed: 0,
      traversal: { phase: 'ground', surface: 'loft' } })
    initCamera(1.6)
    setCameraMode('chase')
    for (let i = 0; i < 30; i++) updateCamera(1 / 60, p, { x: 0, z: 0 }, 1.6, world)
    assert.ok(cam.camera.position.z > edge && cam.camera.position.z < p.z, obstacle.id)
    const heading = cam.camera.getWorldDirection(new THREE.Vector3())
    assert.ok(heading.z > 0 && Math.abs(heading.x) < 1e-6)
  }
})

test('manual orbit and reduced motion suppress automatic jump framing', () => {
  for (const manual of [true, false]) {
    const p = runningStart(1, 1 / 60, Math.PI)
    if (manual) orbitView(18, 25)
    else setReducedMotion(true)
    const requestedPitch = manual ? cam.desiredPitch : data.world.camera.footPitch
    p.traversal = air
    for (let i = 0; i < 90; i++) updateCamera(1 / 60, p, velocity, 1, world)
    assert.equal(cam.desiredPitch, requestedPitch)
    assert.ok(Math.abs(cam.chaseDistance - data.world.camera.footDistance) < 0.005)
    assert.equal(cam.bob, 0)
  }
})

// Use the shipped skeletons and joint orientations without loading textures.
function playerRig(lod) {
  const file = fs.readFileSync(new URL('../assets/population/player-' + lod + '.glb', import.meta.url))
  const { nodes } = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString())
  const joints = nodes.map(node => {
    const bone = new THREE.Bone()
    bone.name = node.name
    if (node.translation) bone.position.fromArray(node.translation)
    if (node.rotation) bone.quaternion.fromArray(node.rotation)
    if (node.scale) bone.scale.fromArray(node.scale)
    return bone
  })
  nodes.forEach((node, i) => node.children?.forEach(child => joints[i].add(joints[child])))
  return new THREE.Group().add(...joints.filter(bone => !bone.parent))
}

test('both skeletons plant hands and shoes, stay clear of the slide bar and restore the original clip', () => {
  for (const lod of ['near', 'far']) {
    const model = playerRig(lod)
    const layer = createLoftPose(model)
    const joint = name => model.getObjectByName(name).getWorldPosition(new THREE.Vector3())
    const rest = joint('pelvis')
    const apply = (phase, fields, y = 0) => {
      layer.restore()
      layer.update(traversalPose({ phase, ...fields }, y), phase === 'drift')
    }
    assert.equal(traversalPose({ phase: 'ground', squash: 0 }, 0), null)
    for (let i = 0; i < 40; i++) apply('ground', { squash: 1 })
    assert.ok(Math.abs(rest.y - joint('pelvis').y - 0.24) < 1e-5)
    assert.ok(Math.abs(joint('foot_r').y - 0.06) < 1e-5)
    apply('air', { vy: 2, airTime: 0.2 })
    assert.ok(joint('foot_l').y > joint('foot_r').y)
    apply('climb', {}, 0.28)
    assert.ok(joint('hand_l').y > joint('hand_r').y && joint('foot_l').y < joint('foot_r').y)
    apply('grab', { move: { top: 3.55 } }, 2)
    assert.ok(Math.abs(joint('hand_l').y - 1.55) < 0.01)
    apply('pull', { progress: 0.4 })
    assert.ok(joint('foot_l').y > joint('foot_r').y)
    apply('slide', { progress: 1, nearBarrier: 'slide' })
    assert.ok(joint('head').y + 0.22 < LOFT.obstacles.find(o => o.kind === 'slide').height)
    apply('vault', { progress: 0.5, move: { top: 1 } }, 1.28)
    assert.ok(joint('hand_l').y < 0 && joint('foot_l').z > 0.45)
    apply('drift', {})
    const jacket = model.getObjectByName('Blue Loft · windbreaker')
    assert.ok(jacket?.visible && jacket.geometry.attributes.position.count / 3 < 250)
    assert.ok(joint('hand_l').x - joint('hand_r').x > 1.25)
    layer.restore()
    assert.equal(jacket.visible, false)
    assert.ok(joint('pelvis').distanceTo(rest) < 1e-6)
    layer.dispose()
    assert.equal(jacket.parent, null)
  }
})
