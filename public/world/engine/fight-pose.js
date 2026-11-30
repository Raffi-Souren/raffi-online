/**
 * Fists up and a thrown jab for someone squaring up (game/scrap-core.js): a
 * two-bone arm solve laid over whatever clip is playing. Like the board pose,
 * the clip's own values are put back before the next animation step, since
 * three.js only rewrites a bone whose animated value changes.
 */
import * as THREE from 'three'

const v = () => new THREE.Vector3()

export function createFightPose(model) {
  const arms = ['l', 'r']
    .map((side) => ({ side, upper: model.getObjectByName('upperarm_' + side), elbow: model.getObjectByName('lowerarm_' + side), hand: model.getObjectByName('hand_' + side) }))
    .filter((arm) => arm.upper && arm.elbow && arm.hand)
  const touched = arms.flatMap((arm) => [arm.upper, arm.elbow])
  const a = v(), b = v(), c = v(), dir = v(), pole = v(), bend = v(), mid = v(), from = v(), to = v(), goal = v(), clip = v()
  const delta = new THREE.Quaternion(), parent = new THREE.Quaternion()
  let saved = null

  function aim(joint, child, point) {
    joint.getWorldPosition(a); child.getWorldPosition(b)
    from.copy(b).sub(a).normalize(); to.copy(point).sub(a).normalize(); delta.setFromUnitVectors(from, to)
    joint.parent.getWorldQuaternion(parent)
    joint.quaternion.premultiply(parent.clone().invert().multiply(delta).multiply(parent))
    joint.updateWorldMatrix(false, true)
  }
  function solve(arm, point, sign) {
    arm.upper.getWorldPosition(a); arm.elbow.getWorldPosition(b); arm.hand.getWorldPosition(c)
    const shoulder = a.clone(), l1 = a.distanceTo(b), l2 = b.distanceTo(c)
    const distance = Math.min(l1 + l2 - 0.0001, Math.max(0.05, a.distanceTo(point)))
    dir.copy(point).sub(shoulder).normalize()
    // Elbows down and a little out, the way a guard sits.
    pole.set(sign * 0.7, -1, -0.15).transformDirection(model.matrixWorld)
    bend.copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize()
    const along = (l1 * l1 - l2 * l2 + distance * distance) / (2 * distance)
    mid.copy(shoulder).addScaledVector(dir, along).addScaledVector(bend, Math.sqrt(Math.max(0, l1 * l1 - along * along)))
    aim(arm.upper, arm.elbow, mid)
    aim(arm.elbow, arm.hand, point)
  }

  return {
    restore() {
      if (!saved) return
      touched.forEach((bone, i) => bone.quaternion.copy(saved[i]))
      saved = null
    },
    /** guard 0..1 lifts the fists; punch -0.3..1 pulls the lead fist back, then throws it. */
    update({ guard = 0, punch = 0, lead = 'r' } = {}) {
      if (!arms.length || guard <= 0.001) return
      saved = touched.map((bone) => bone.quaternion.clone())
      model.updateMatrixWorld(true)
      for (const arm of arms) {
        const sign = arm.side === 'l' ? 1 : -1, leading = arm.side === lead
        // Fists by the chin, the lead one a little further out.
        goal.set(sign * 0.13, 1.4, leading ? 0.28 : 0.2)
        if (leading && punch) {
          // Pulled back on the wind-up, then straight out at the shoulder.
          goal.z += punch > 0 ? punch * 0.34 : punch * 0.3
          goal.x = sign * (0.13 - Math.max(0, punch) * 0.1)
          goal.y += Math.max(0, punch) * 0.02
        }
        model.localToWorld(goal)
        arm.hand.getWorldPosition(clip)
        goal.lerpVectors(clip, goal, guard)
        solve(arm, goal, sign)
      }
    },
  }
}
