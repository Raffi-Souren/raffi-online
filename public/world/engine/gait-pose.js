/** Layer a planted stance and arm swing on the skinned locomotion clips. */
import * as THREE from 'three'
import { createLimbSolver } from './knockdown-pose.js'

const unit = x => Math.min(1, Math.max(0, x))

// Idle clips scarcely move above the belt. Let the shoulders settle over
// one foot for a few breaths. Counter-rotate the neck to keep the eyes level.
export function settleShoulders(chest, neck, time, phase, weight) {
  if (!chest || !neck || !weight) return
  const breath = weight * .016 * Math.sin(1.74 * time + phase)
  const shift = weight * .032 * Math.tanh(1.35 * Math.sin(.91 * time + phase))
  chest.rotation.x -= breath
  chest.rotation.z += shift
  neck.rotation.x += .68 * breath
  neck.rotation.z -= .76 * shift
}

export function createGaitPose(model) {
  const inverseRoot = model.getWorldQuaternion(new THREE.Quaternion()).invert()
  const solve = createLimbSolver()
  const legs = ['l', 'r'].map(side => {
    const a = model.getObjectByName('thigh_' + side), b = model.getObjectByName('calf_' + side), c = model.getObjectByName('foot_' + side)
    if (!a || !b || !c) return null
    return { a, b, c, thigh: new THREE.Quaternion(), knee: new THREE.Quaternion(), foot: new THREE.Quaternion(),
      flat: c.getWorldQuaternion(new THREE.Quaternion()).premultiply(inverseRoot) }
  })
  const goal = new THREE.Vector3(), pole = new THREE.Vector3(), clip = new THREE.Vector3()
  const heading = new THREE.Quaternion(), ankle = new THREE.Quaternion(), parent = new THREE.Quaternion()
  let planted = null
  const joints = []
  // The two arms have different local axes. Cache each parent frame at bind
  // time so the same pitch moves both sleeves in the direction of travel.
  function joint(name) {
    const bone = model.getObjectByName(name)
    if (!bone?.parent) return null
    const basis = bone.parent.getWorldQuaternion(new THREE.Quaternion()).premultiply(inverseRoot)
    const slot = { bone, basis, inverse: basis.clone().invert(), clip: new THREE.Quaternion() }
    joints.push(slot)
    return slot
  }
  const chest = joint('spine_01'), neck = joint('neck_01')
  const arms = ['l', 'r'].map(side => ({
    shoulder: joint('upperarm_' + side), elbow: joint('lowerarm_' + side), wrist: joint('hand_' + side),
  }))
  const angles = new THREE.Euler(0, 0, 0, 'YXZ')
  const delta = new THREE.Quaternion()
  function turn(slot, pitch, twist, roll) {
    if (!slot) return
    slot.clip.copy(slot.bone.quaternion)
    delta.setFromEuler(angles.set(pitch, twist, roll)).premultiply(slot.inverse).multiply(slot.basis)
    slot.bone.quaternion.premultiply(delta)
  }
  let applied = false
  return {
    restore() {
      if (planted) {
        planted.a.quaternion.copy(planted.thigh)
        planted.b.quaternion.copy(planted.knee)
        planted.c.quaternion.copy(planted.foot)
        planted = null
      }
      if (!applied) return
      for (let i = 0; i < joints.length; i++) {
        const slot = joints[i]
        slot.bone.quaternion.copy(slot.clip)
      }
      applied = false
    },
    // The two running clips pass over the support shoe at .11 and .61.
    // Match its backward travel to the ground during contact, then ease
    // back into the authored toe-off and leave the swing leg entirely free.
    plant(phase, distance, weight, floor) {
      const t = (phase + .14) % .5 - .25
      const fade = unit((Math.abs(t) - .065) / .11)
      const plant = weight * (1 - fade * fade * (3 - 2 * fade))
      const left = phase < .36 || phase > .86
      const leg = legs[left ? 0 : 1]
      if (!leg || !(plant > 0)) return
      planted = leg
      leg.thigh.copy(leg.a.quaternion)
      leg.knee.copy(leg.b.quaternion)
      leg.foot.copy(leg.c.quaternion)
      model.getWorldQuaternion(heading)
      angles.setFromQuaternion(heading, 'YXZ')
      heading.setFromEuler(angles.set(0, angles.y, 0))
      pole.set(0, 0, 1).applyQuaternion(heading)
      model.getWorldPosition(goal)
      goal.x += (left ? .1 : -.1) * pole.z
      goal.z -= (left ? .1 : -.1) * pole.x
      goal.y = floor + .104
      goal.addScaledVector(pole, -.025 - t * distance)
      leg.c.getWorldPosition(clip)
      goal.lerpVectors(clip, goal, plant)
      leg.c.getWorldQuaternion(ankle).slerp(heading.multiply(leg.flat), plant)
      solve(leg, goal, pole)
      leg.c.quaternion.copy(leg.b.getWorldQuaternion(parent).invert().multiply(ankle))
    },
    update(phase, speed, stride, weight, idleTime) {
      const amount = unit((speed - .15) / 1.2) * weight
      const rest = idleTime == null ? 0 : unit(1 - speed / 1.2) * weight
      if (!(amount > 0 || rest > 0)) return
      applied = true
      const t = phase * Math.PI * 2
      // Left heel forward at phase zero. Transfer weight over the supporting
      // side a quarter cycle later. Let the gaze stay on the street ahead.
      const walk = unit(3.8 - speed), run = 1 - walk
      const heel = Math.cos(t - .15)
      const transfer = Math.sin(t - .08)
      const twist = amount * (.018 + .069 * walk) * heel
      const roll = -amount * (.014 + .029 * walk) * transfer
      const dip = amount * .014 * Math.cos(2 * t)
      turn(chest, dip, twist, roll)
      turn(neck, -dip * .6, -twist * .84, -roll * .74)
      if (rest) settleShoulders(chest?.bone, neck?.bone, idleTime, 0, rest)

      // The run and sprint already drive the arms hard. At a walk add a
      // pendulum opposite the leading leg. Elbows trail, then flex on the
      // forward pass. Small variations follow distance even when time pauses.
      const swing = Math.cos(t - .29), lag = Math.cos(t - .59)
      const variation = Math.sin(stride * 1.37)
      for (let i = 0; i < arms.length; i++) {
        const arm = arms[i], side = i ? -1 : 1
        const arc = amount * side * (1 + side * (.04 + .085 * variation))
        turn(arm.shoulder, arc * (.335 * walk * swing + run * (.074 * transfer + .135 * heel)), 0, -side * amount * (.046 + .32 * run))
        turn(arm.elbow, arc * (.078 * lag * walk - .12 * run * transfer) - amount * (.054 + .095 * run), -side * amount * .25 * run, 0)
        turn(arm.wrist, -arc * .085 * transfer, arc * .052 * lag, 0)
      }
    },
  }
}
