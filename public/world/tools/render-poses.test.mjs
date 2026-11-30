import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
const { createRenderPoses } = await import('../engine/render-poses.js')

/** Which way the object's nose points, as a heading (0 = +z, π/2 = +x). */
const heading = (object) => {
  const nose = new THREE.Vector3(0, 0, 1).applyQuaternion(object.quaternion)
  return Math.atan2(nose.x, nose.z)
}
const turn = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))

test('a car heading past 90° keeps its heading through render interpolation', () => {
  // Traffic, walkers and pursuit cars set only rotation.y each step. Restoring a
  // pose from its quaternion rewrote the Euler as (π, π − yaw, π), so the next
  // rotation.y write produced the mirrored heading π − yaw: a car driving at
  // 2.5 rad faced 0.64 rad every other step and the render blended between.
  const scene = new THREE.Scene()
  const car = new THREE.Group()
  car.userData.archetype = 'yellow-cab'
  scene.add(car)
  const poses = createRenderPoses()
  let yaw = 2.5
  car.rotation.y = yaw
  for (let step = 0; step < 6; step++) {
    poses.capture(scene)
    yaw += 0.02
    car.rotation.y = yaw // the simulation's write, y only
    assert.ok(turn(heading(car), yaw) < 1e-6, `step ${step}: simulated heading ${heading(car).toFixed(3)}, expected ${yaw.toFixed(3)}`)
    poses.apply(0.5)
    const shown = heading(car)
    assert.ok(turn(shown, yaw - 0.01) < 1e-3, `step ${step}: rendered heading ${shown.toFixed(3)}, expected about ${(yaw - 0.01).toFixed(3)}`)
    poses.restore()
    assert.ok(turn(heading(car), yaw) < 1e-6, `step ${step}: restored heading ${heading(car).toFixed(3)}, expected ${yaw.toFixed(3)}`)
  }
})

test('restoring a pose keeps position and a full 3D rotation', () => {
  const scene = new THREE.Scene()
  const car = new THREE.Group()
  car.userData.archetype = 'sedan'
  scene.add(car)
  const poses = createRenderPoses()
  car.position.set(1, 0, 2)
  car.rotation.set(0.05, -2.8, -0.03)
  poses.capture(scene)
  car.position.set(1.5, 0, 2.5)
  car.rotation.set(0.04, -2.9, -0.02)
  const expected = car.quaternion.clone()
  poses.apply(0.25)
  poses.restore()
  assert.deepEqual(car.position.toArray(), [1.5, 0, 2.5])
  assert.ok(Math.abs(car.quaternion.dot(expected)) > 1 - 1e-12)
  assert.deepEqual(car.rotation.toArray().slice(0, 3).map((v) => +v.toFixed(6)), [0.04, -2.9, -0.02])
})
