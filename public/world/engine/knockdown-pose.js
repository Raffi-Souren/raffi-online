/**
 * A knockdown laid on a character's skeleton (game/knockdown-core.js says
 * where everything is, moment to moment). The caller turns the whole body
 * about the hips; this bends the spine and head, then puts the feet and
 * hands where the pose wants them with a two-bone solve each, so the legs
 * fold under a body sitting down, kick up off the pavement, and the hands
 * brace and push. Like fight-pose, the clip's own values go back before the
 * next animation step (three.js only rewrites a bone whose value changes).
 */
import * as THREE from 'three'

const v = () => new THREE.Vector3()
const FOOT_SPREAD = 0.11  // metres either side of the hips, at standing hip height 0.95 m

/** Shared with the hero's running stance. Keep the scratch space off the hot path. */
export function createLimbSolver() {
  const a = v(), b = v(), c = v(), dir = v(), bend = v(), mid = v(), from = v(), to = v(), root = v()
  const delta = new THREE.Quaternion(), parent = new THREE.Quaternion(), inverse = new THREE.Quaternion()

  function aim(joint, child, point) {
    joint.getWorldPosition(a); child.getWorldPosition(b)
    from.copy(b).sub(a).normalize(); to.copy(point).sub(a).normalize(); delta.setFromUnitVectors(from, to)
    joint.parent.getWorldQuaternion(parent)
    joint.quaternion.premultiply(inverse.copy(parent).invert().multiply(delta).multiply(parent))
    joint.updateWorldMatrix(false, true)
  }
  return function solve(chain, point, bendToward, floor = -Infinity) {
    chain.a.getWorldPosition(a); chain.b.getWorldPosition(b); chain.c.getWorldPosition(c)
    root.copy(a)
    const l1 = a.distanceTo(b), l2 = b.distanceTo(c)
    const distance = Math.min(l1 + l2 - 0.0001, Math.max(0.05, root.distanceTo(point)))
    dir.copy(point).sub(root).normalize()
    bend.copy(bendToward).addScaledVector(dir, -bendToward.dot(dir))
    if (bend.lengthSq() < 1e-8) return
    bend.normalize()
    const along = (l1 * l1 - l2 * l2 + distance * distance) / (2 * distance)
    mid.copy(root).addScaledVector(dir, along).addScaledVector(bend, Math.sqrt(Math.max(0, l1 * l1 - along * along)))
    mid.y = Math.max(floor, mid.y)
    aim(chain.a, chain.b, mid)
    aim(chain.b, chain.c, point)
  }
}

export function createKnockdownPose(model) {
  const bone = (name) => model.getObjectByName(name)
  const spine = ['spine_01', 'spine_02', 'spine_03'].map(bone).filter(Boolean)
  const head = bone('head')
  const limb = (a, b, c) => ['l', 'r'].map((side) => ({ side, a: bone(a + side), b: bone(b + side), c: bone(c + side) })).filter((item) => item.a && item.b && item.c)
  const legs = limb('thigh_', 'calf_', 'foot_')
  const arms = limb('upperarm_', 'lowerarm_', 'hand_')
  const touched = [...spine, head, ...legs.flatMap((leg) => [leg.a, leg.b]), ...arms.flatMap((arm) => [arm.a, arm.b])].filter(Boolean)
  const goal = v(), clip = v(), pole = v()
  const solve = createLimbSolver()
  let saved = null

  /** A point on the ground frame: `out` to the side, `up`, `forward`, all in hip heights. */
  function onGround(out, frame, sideways, up, forward) {
    return out.copy(frame.origin)
      .addScaledVector(frame.right, sideways * frame.hip)
      .addScaledVector(frame.up, up * frame.hip)
      .addScaledVector(frame.forward, forward * frame.hip)
  }

  return {
    restore() {
      if (!saved) return
      touched.forEach((item, i) => item.quaternion.copy(saved[i]))
      saved = null
    },
    /**
     * `pose` from knockdownPose; `frame` is the ground under the hips:
     * { origin, right (the body's left-hand side is +), forward, up, hip (m) }.
     */
    update(pose, frame) {
      if (!pose || pose.phase === 'standing' || pose.phase === 'done') return
      saved = touched.map((item) => item.quaternion.clone())
      // The spine and head first: they carry the shoulders the arms hang from.
      for (const item of spine) item.rotation.x -= pose.arch / spine.length
      if (head) head.rotation.x -= pose.nod
      model.updateMatrixWorld(true)
      const plant = Math.max(0, Math.min(1, pose.plant ?? 1))
      // Knees bend the way the body faces, however it is lying.
      pole.set(0, 0, 1).transformDirection(model.matrixWorld)
      for (const leg of legs) {
        const sign = leg.side === 'l' ? 1 : -1
        const [forward, up] = pose.feet[leg.side === 'l' ? 0 : 1]
        onGround(goal, frame, sign * FOOT_SPREAD / 0.95, up + 0.06, forward)
        leg.c.getWorldPosition(clip)
        goal.lerpVectors(clip, goal, plant)
        solve(leg, goal, pole)
      }
      const grip = Math.max(0, Math.min(1, pose.grip))
      if (grip > 0.001) {
        for (const arm of arms) {
          const sign = arm.side === 'l' ? 1 : -1
          const [out, up, forward] = pose.hands[arm.side === 'l' ? 0 : 1]
          onGround(goal, frame, sign * out, up, forward)
          arm.c.getWorldPosition(clip)
          goal.lerpVectors(clip, goal, grip)
          // A jumping hand sweeps past the outward brace direction.
          // Guide the elbow behind it so the forearm cannot flip sides.
          if (pose.phase === 'jump') pole.set(sign * .25, -.55, -1)
          else pole.set(sign * .8, -.5, -.35)
          pole.transformDirection(model.matrixWorld)
          // Leave room for the sleeve when the elbow braces on the ground.
          solve(arm, goal, pole, frame.origin.y + frame.hip * .05)
        }
      }
    },
  }
}
