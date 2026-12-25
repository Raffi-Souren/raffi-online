import * as THREE from 'three'

/**
 * One arm and an opinion: out for something thrown, up for a wave, in to read
 * what was caught, then a nod or a shake of the head. It sits on top of the
 * clip like the club and carry poses, on both resident LODs, and only ever
 * touches the left arm and the head.
 */
const POSES = {
  // [upper arm, forearm], as directions in front of them. +x is their left.
  reach: [[0.3, -0.12, 0.95], [-0.1, 0.42, 0.9]],
  read: [[0.22, -0.86, 0.46], [-0.42, 0.42, 0.8]],
  hail: [[0.72, 0.42, 0.55], [0, 0.96, 0.24]],
}

export function createReachPose(model) {
  const [shoulder, elbow, wrist, head] = ['upperarm_l', 'lowerarm_l', 'hand_l', 'head'].map(name => model.getObjectByName(name))
  const joints = [shoulder, elbow, head].filter(Boolean), rest = joints.map(() => new THREE.Quaternion())
  const from = new THREE.Vector3(), goal = new THREE.Vector3(), origin = new THREE.Vector3()
  const inverse = new THREE.Quaternion(), turn = new THREE.Quaternion(), rotation = new THREE.Matrix4()
  let active = false
  function aim(joint, child, part, { up, read, hail, sway }) {
    const [a, b, c] = [POSES.reach[part], POSES.read[part], POSES.hail[part]]
    goal.set(...a.map((n, i) => (n + (b[i] - n) * read) * (1 - hail) + (c[i] + (part && !i ? sway : 0)) * hail)).normalize()
    inverse.setFromRotationMatrix(rotation.extractRotation(joint.parent.matrixWorld)).invert()
    origin.setFromMatrixPosition(joint.matrixWorld)
    from.setFromMatrixPosition(child.matrixWorld).sub(origin).normalize().applyQuaternion(inverse)
    goal.transformDirection(model.matrixWorld).applyQuaternion(inverse)
    turn.setFromUnitVectors(from, goal).multiply(joint.quaternion)
    joint.quaternion.slerp(turn, up)
    joint.updateWorldMatrix(false, true)
  }
  return {
    restore() {
      if (active) joints.forEach((joint, i) => joint.quaternion.copy(rest[i]))
      active = false
    },
    update(reach) {
      joints.forEach((joint, i) => rest[i].copy(joint.quaternion))
      active = true
      model.updateMatrixWorld(true)
      if (reach.up > 0 && shoulder && elbow && wrist) {
        aim(shoulder, elbow, 0, reach)
        aim(elbow, wrist, 1, reach)
      }
      if (head) { head.rotation.x += reach.nod; head.rotation.y += reach.shake }
    },
  }
}
