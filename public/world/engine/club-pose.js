import * as THREE from 'three'

// An upper-body layer on both resident LODs. Aim each segment in the
// guest's local frame so a raised hand stays above its own shoulder even
// when the guest turns. Keep clip lengths and foot placement intact.
export function createClubPose(model) {
  const bone = name => model.getObjectByName(name)
  const spine = bone('spine_03'), head = bone('head')
  const arms = ['l', 'r'].map((s, i) => ({
    shoulder: bone('upperarm_' + s), elbow: bone('lowerarm_' + s),
    wrist: bone('hand_' + s), side: i ? -1 : 1,
  })).filter(a => a.shoulder && a.elbow && a.wrist)
  const saved = [spine, head, ...arms.flatMap(a => [a.shoulder, a.elbow])]
    .filter(Boolean).map(joint => ({ joint, rest: joint.quaternion.clone() }))
  const from = new THREE.Vector3(), goal = new THREE.Vector3(), origin = new THREE.Vector3()
  const inv = new THREE.Quaternion(), turn = new THREE.Quaternion()
  function aim(joint, child, x, y, z) {
    inv.setFromRotationMatrix(rotation.extractRotation(joint.parent.matrixWorld)).invert()
    origin.setFromMatrixPosition(joint.matrixWorld)
    from.setFromMatrixPosition(child.matrixWorld).sub(origin).normalize().applyQuaternion(inv)
    goal.set(x, y, z).transformDirection(model.matrixWorld).applyQuaternion(inv)
    joint.quaternion.premultiply(turn.setFromUnitVectors(from, goal))
    joint.updateWorldMatrix(false, true)
  }
  const rotation = new THREE.Matrix4()
  let active = false
  return {
    restore() {
      if (!active) return
      for (const { joint, rest } of saved) joint.quaternion.copy(rest)
      active = false
    },
    update({ role, step, index, energy, cheer }) {
      if (role !== 'dance' && role !== 'dj') return
      for (const { joint, rest } of saved) rest.copy(joint.quaternion)
      active = true
      const sway = Math.sin(step), pulse = Math.cos(step * 2), dj = role === 'dj'
      if (spine) {
        spine.rotation.z += (.04 + energy * .1) * sway
        spine.rotation.x += (dj ? .2 : .05) + (.03 + energy * .05) * pulse
        spine.rotation.y += .13 * Math.cos(step)
      }
      if (head) head.rotation.x += .1 * pulse
      model.updateMatrixWorld(true)
      for (const { shoulder, elbow, wrist, side } of arms) {
        if (dj) {
          aim(shoulder, elbow, side * .4, -.8, .6)
          aim(elbow, wrist, side * .2 + .24 * sway, .2 + .22 * pulse, 1)
          continue
        }
        const lead = side === (index % 2 ? 1 : -1)
        // Some guests pump a fist, some wave, others keep dancing.
        const wave = Math.sin(step + index) * .5 + .5
        const raise = cheer && (lead || index % 3 === 2) && index % 5 !== 0 ? .85 + .15 * wave :
          lead && index % 4 !== 0 ? Math.max(0, Math.sin(step * .5)) * energy : 0
        const pump = .2 * Math.cos(step * 2 + side)
        aim(shoulder, elbow, side * (.28 + .16 * Math.cos(step) + (.12 + .27 * wave) * raise),
          -.85 + 1.78 * raise, .3 + pump)
        aim(elbow, wrist, side * (-.25 + .36 * sway),
          .18 + raise + pump + (lead ? .38 : -.3), 1 - .84 * raise)
      }
    },
  }
}
