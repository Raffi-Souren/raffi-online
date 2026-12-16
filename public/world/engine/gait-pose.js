/** Add just the upper body's response to the stride. The skinned clips retain
 * the pelvis, both feet, contact times and the entire ground trajectory. */
import * as THREE from 'three'

const unit = x => Math.min(1, Math.max(0, x))

export function createGaitPose(model) {
  const inverseRoot = model.getWorldQuaternion(new THREE.Quaternion()).invert()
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
      if (!applied) return
      for (let i = 0; i < joints.length; i++) {
        const slot = joints[i]
        slot.bone.quaternion.copy(slot.clip)
      }
      applied = false
    },
    update(phase, speed, stride, weight) {
      const amount = unit((speed - .15) / 1.2) * weight
      if (!(amount > 0)) return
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

      // The run and sprint already drive the arms hard. At a walk add a
      // pendulum opposite the leading leg. Elbows trail, then flex on the
      // forward pass. Small variations follow distance even when time pauses.
      const swing = Math.cos(t - .29), lag = Math.cos(t - .59)
      const variation = Math.sin(stride * 1.37)
      for (let i = 0; i < arms.length; i++) {
        const arm = arms[i], side = i ? -1 : 1
        const arc = amount * side * (1 + side * (.04 + .085 * variation))
        turn(arm.shoulder, arc * (.335 * walk * swing + .074 * run * transfer), 0, -side * amount * (.046 + .07 * run))
        turn(arm.elbow, arc * (.078 * lag * walk - .12 * run * transfer) - amount * (.054 + .095 * run), 0, 0)
        turn(arm.wrist, -arc * .085 * transfer, arc * .052 * lag, 0)
      }
    },
  }
}
