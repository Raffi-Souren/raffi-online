import * as THREE from 'three'

/**
 * Something that takes both arms: elbows in, forearms out flat, hands under
 * it. Sits on top of the walk like the club and fight poses, on both resident
 * LODs, so the legs and their stride are untouched.
 */
export function createCarryPose(model) {
  const arms = ['l', 'r'].map((s, i) => ['upperarm_', 'lowerarm_', 'hand_'].map(name => model.getObjectByName(name + s)).concat(i ? -1 : 1))
    .filter(arm => arm.every(Boolean))
  const saved = arms.flatMap(([shoulder, elbow]) => [shoulder, elbow]).map(joint => ({ joint, rest: joint.quaternion.clone() }))
  const from = new THREE.Vector3(), goal = new THREE.Vector3(), origin = new THREE.Vector3()
  const inverse = new THREE.Quaternion(), turn = new THREE.Quaternion(), rotation = new THREE.Matrix4()
  let active = false
  function aim(joint, child, x, y, z) {
    inverse.setFromRotationMatrix(rotation.extractRotation(joint.parent.matrixWorld)).invert()
    origin.setFromMatrixPosition(joint.matrixWorld)
    from.setFromMatrixPosition(child.matrixWorld).sub(origin).normalize().applyQuaternion(inverse)
    goal.set(x, y, z).transformDirection(model.matrixWorld).applyQuaternion(inverse)
    joint.quaternion.premultiply(turn.setFromUnitVectors(from, goal))
    joint.updateWorldMatrix(false, true)
  }
  return {
    restore() {
      if (active) for (const { joint, rest } of saved) joint.quaternion.copy(rest)
      active = false
    },
    update() {
      for (const { joint, rest } of saved) rest.copy(joint.quaternion)
      active = true
      model.updateMatrixWorld(true)
      for (const [shoulder, elbow, wrist, side] of arms) {
        aim(shoulder, elbow, side * 0.1, -0.98, 0.16)
        aim(elbow, wrist, side * -0.16, -0.12, 1)
      }
    },
  }
}
