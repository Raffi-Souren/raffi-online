import * as THREE from 'three'
import { createKnockdownPose } from '../engine/knockdown-pose.js'

const { clamp, smoothstep } = THREE.MathUtils
const v = () => new THREE.Vector3()

// Metres from the wrist joint. A flattened striking pad, rolled over the
// knuckles, with a little waist where the hand meets the taped cuff.
function glovePair(arms, scene, material, resources) {
  const turned = profile => new THREE.LatheGeometry(profile.map(([y, r]) => new THREE.Vector2(r, y)), 16)
  const pad = turned([[-.012, .043], [.008, .057], [.022, .056], [.05, .069],
    [.087, .076], [.126, .075], [.151, .065], [.17, .043], [.177, .021], [.178, 0]])
  pad.scale(1, 1, .91)
  const roll = new THREE.SphereGeometry(1, 12, 8)
  const band = turned([[-.069, .047], [-.066, .054], [-.057, .054], [-.055, .052],
    [-.052, .054], [-.017, .057], [-.014, .055], [-.011, .057], [.004, .057], [.006, .049]])
  const tape = new THREE.MeshStandardMaterial({ color: '#fff4d6', roughness: .78 })
  for (const item of [pad, roll, band, tape]) resources.add(item)
  return arms.map((arm, i) => {
    const glove = new THREE.Group(), mitt = new THREE.Mesh(pad, material)
    const thumb = new THREE.Mesh(roll, material), cuff = new THREE.Mesh(band, tape)
    mitt.castShadow = true
    thumb.scale.set(.028, .054, .032)
    thumb.position.set(i ? .065 : -.065, .066, -.029)
    thumb.rotation.z = i ? .38 : -.38
    // The ring uses its own actor clones. Tuck the open fingers of the
    // walking clip into a fist without modifying the shared rig or sleeve.
    if (arm.hand) arm.hand.scale.multiplyScalar(.56)
    glove.add(mitt, thumb, cuff)
    scene.add(glove)
    return glove
  })
}

/** Stance, footwork, gloves and flinches on one skinned character. */
export function makeBoxer(actor, scene, material, resources) {
  const { group } = actor
  const bone = name => group.getObjectByName(name)
  const arms = ['l', 'r'].map(side => ({ upper: bone('upperarm_' + side), elbow: bone('lowerarm_' + side), hand: bone('hand_' + side) }))
  const pelvis = bone('pelvis'), spine = bone('spine_02'), head = bone('head')
  const pose = createKnockdownPose(group)
  const gloves = glovePair(arms, scene, material, resources)
  const cheek = v(), roll = new THREE.Quaternion(), forearm = v()
  const hip = pelvis ? group.worldToLocal(pelvis.getWorldPosition(v())).y : .95
  const stood = v(), point = v(), shoulder = v(), elbow = v(), wrist = v(), from = v(), to = v(), target = v(), direction = v(), pole = v(), up = v().set(0, 1, 0)
  const frame = { origin: v(), right: v(), forward: v(), up, hip }
  const turn = new THREE.Quaternion(), facing = new THREE.Quaternion(), parent = new THREE.Quaternion(), local = new THREE.Quaternion(), euler = new THREE.Euler()
  const rotate = (joint, rotation) => {
    joint.parent.getWorldQuaternion(parent)
    local.copy(parent).invert().multiply(rotation).multiply(parent)
    joint.quaternion.premultiply(local)
    joint.updateWorldMatrix(false, true)
  }
  /** A lean, twist and roll in the body's own frame, whatever way it faces. */
  const bend = (joint, lean, twist, roll) => {
    if (!joint) return
    turn.setFromEuler(euler.set(lean, twist, roll)).premultiply(facing).multiply(local.copy(facing).invert())
    rotate(joint, turn)
  }
  // Resolve the elbow on the downward side of the shoulder-to-wrist line.
  // One geometric solve avoids elbows flipping as the walk cycle blends.
  const solve = (arm, goal, side, out, pad) => {
    if (!arm.upper || !arm.elbow || !arm.hand) return false
    arm.upper.getWorldPosition(shoulder); arm.elbow.getWorldPosition(elbow); arm.hand.getWorldPosition(wrist)
    // Blend the contact point from wrist to knuckles as the punch
    // extends. The pad continues the forearm along the same line.
    const a = shoulder.distanceTo(elbow), b = elbow.distanceTo(wrist) + pad
    const d = clamp(shoulder.distanceTo(goal), Math.abs(a - b) + .001, a + b - .001)
    direction.subVectors(goal, shoulder).normalize()
    pole.set(side * (.22 + out), -1 + out * .7, -.15).applyQuaternion(group.quaternion)
    pole.addScaledVector(direction, -pole.dot(direction)).normalize()
    const along = (a * a - b * b + d * d) / (2 * d)
    to.copy(direction).multiplyScalar(along).addScaledVector(pole, Math.sqrt(Math.max(0, a * a - along * along)))
    rotate(arm.upper, turn.setFromUnitVectors(from.subVectors(elbow, shoulder).normalize(), to.normalize()))
    arm.elbow.getWorldPosition(elbow); arm.hand.getWorldPosition(wrist)
    to.copy(shoulder).addScaledVector(direction, d).sub(elbow).normalize()
    rotate(arm.elbow, turn.setFromUnitVectors(from.subVectors(wrist, elbow).normalize(), to))
    return true
  }
  let guard = 0, tired = 0, slip = 0, posed = false
  const hit = { age: 9, side: 1, low: false, power: 0 }
  return {
    gloves,
    /** Where a glove aimed at this person lands. */
    spot(low, out) { (low ? spine : head)?.getWorldPosition(out); if (!head) out.copy(group.position).setY(low ? 1.2 : 1.6); if (!low) out.y += .07; return out },
    flinch(side, low, power) { Object.assign(hit, { age: 0, side, low, power }) },
    reset() { if (!posed) return; pose.restore(); if (pelvis) pelvis.position.copy(stood); posed = false },
    update(fighter, time, dt, { beat = 0, winded = false, second = false, high = false, contact = null } = {}) {
      group.updateMatrixWorld(true)
      group.getWorldQuaternion(facing)
      hit.age += dt
      const ease = rate => 1 - Math.exp(-rate * dt)
      guard += ((fighter.guarding ? 1 : 0) - guard) * ease(25)
      tired += ((winded ? 1 : 0) - tired) * ease(7)
      slip += ((fighter.slipUntil > time ? fighter.slipSide : 0) - slip) * ease(fighter.slipUntil > time ? 30 : 9)
      const attack = fighter.attack, kind = attack?.kind
      // Which hand: crosses, hooks and the big one come from the back.
      const lead = !attack ? -1 : kind === 'counter' || kind === 'big' || kind === 'hook' || (kind === 'quick' && second) ? 1 : 0
      const wide = kind === 'hook' ? 1 : kind === 'big' ? .55 : kind === 'body' ? .35 : 0
      const load = kind === 'big' ? 2.1 : kind === 'hook' ? 1.35 : 1
      const t = attack ? attack.elapsed - attack.impactAt : -1
      const rise = attack ? Math.min(.16, attack.impactAt) : .16
      let extension = t < 0 ? smoothstep(t, -rise, 0) : 1 - smoothstep(t, .03, .26)
      if (kind === 'feint') extension *= .38
      const wind = attack && t < 0 ? Math.min(1, attack.elapsed / .3) * (1 - extension) : 0
      const pulse = Math.sin(time * (winded ? 11 : 8.4) + beat)
      const shock = hit.power * Math.exp(-hit.age * 9), recoil = shock * Math.min(1, hit.age * 45)
      const low = kind === 'body'

      // Feet: a bladed, bent-kneed stance that gives way to the walk when moving.
      if (pelvis) {
        posed = true
        stood.copy(pelvis.position)
        const walking = smoothstep(fighter.speed, .3, 1.9)
        const plant = 1 - .9 * walking
        const crouch = (.085 + .035 * guard + .02 * pulse + .07 * Math.abs(slip) + (low ? .17 * (wind + extension) : 0) + .05 * tired + (hit.low ? .09 * recoil : 0)) * plant
        frame.origin.copy(group.position)
        frame.forward.set(0, 0, 1).applyQuaternion(facing)
        frame.right.set(1.75, 0, 0).applyQuaternion(facing)
        pelvis.getWorldPosition(point).addScaledVector(up, -crouch * hip)
          .addScaledVector(frame.forward, .15 * extension - .06 * wind * load - .1 * recoil + .03)
          .addScaledVector(frame.right, .1 * slip)
        pelvis.position.copy(pelvis.parent.worldToLocal(point))
        pose.update({
          arch: -.1 - .1 * guard - (low ? .3 * (wind * .5 + extension) : 0) - .24 * tired - (hit.low ? .5 : -.16) * recoil, nod: .06 + .12 * guard + .22 * tired,
          plant, grip: 0, hands: [[0, 0, 0], [0, 0, 0]],
          feet: [[.23 + .05 * extension, .02], [-.21, .02 + (lead === 1 ? .045 * extension : 0)]],
        }, frame)
      }
      bend(spine, .06 + .1 * extension - .05 * wind * load, (lead === 1 ? 1 : -1) * (lead < 0 ? 0 : .44 * extension - .24 * wind * load) - .2, .03 * pulse - .42 * slip)
      if (!hit.low) bend(head, -.55 * recoil, .75 * hit.side * recoil, .3 * hit.side * recoil)

      // Read the posed head in the fighter's frame. The shortest sparring
      // partner is over 20 cm below the player, and a slip moves the jaw.
      if (head) group.worldToLocal(head.getWorldPosition(cheek))
      else cheek.set(0, 1.52, .15)
      const cover = Math.max(guard, high && !attack ? .85 : 0)
      for (const [i, arm] of arms.entries()) {
        const side = i === 0 ? 1 : -1, active = lead === i
        const front = i === 0
        const reach = active ? extension : 0
        const sweep = active ? wide * (.31 * wind + .24 * Math.sin(Math.PI * reach)) : 0
        // The lead hand measures distance. The other stays by the chin,
        // including on the follow-through. Bring both in for a high block.
        target.set(
          cheek.x + side * ((front ? .158 : .143) - .047 * cover + sweep - .095 * reach),
          cheek.y - (front ? .203 - .129 * cover : .135 - .077 * cover) - .13 * tired
            + (active ? (low ? -.26 : .11 * reach + .045 * wind * (load - 1)) : 0),
          cheek.z + (front ? .254 - .09 * cover : .108 + .028 * cover)
            + (active ? .44 * reach - .095 * wind * load : 0),
        )
        group.localToWorld(target)
        if (contact && reach > 0 && kind !== 'feint') target.lerp(contact, reach)
        const glove = gloves[i]
        if (solve(arm, target, side, sweep * 1.6, contact && kind !== 'feint' ? .17 * reach : 0)) {
          arm.hand.getWorldPosition(glove.position)
          // Turn the thumb in with the shoulder. Work in local space so
          // circling the ring doesn't twist the palm around the wrist.
          forearm.subVectors(glove.position, elbow).normalize().applyQuaternion(local.copy(facing).invert())
          roll.setFromAxisAngle(up, side * (.48 + .91 * reach))
          glove.quaternion.setFromUnitVectors(up, forearm).multiply(roll).premultiply(facing)
        } else { glove.position.copy(target); glove.quaternion.copy(facing) }
      }
      return extension
    },
    status: arms.map(arm => Boolean(arm.upper && arm.elbow && arm.hand)),
  }
}
