/** On-foot presentation only. The movement step owns the position and timing. */
import { JUMP } from '../game/locomotion-core.js'
import { LOFT } from '../game/loft-layout-core.js'
import { nearLoft, traversalFloor } from '../game/traversal-core.js'

const unit = (v) => Math.max(0, Math.min(v, 1))

/** Hold one shoe on a tread while the other clears the riser. Reversing
 * travel plays the same path backwards, lowering the toe after the edge. */
export function stairPose(stair, yaw, speed, reduced = false, phase = 0) {
  const { along, rise, run, count, height, base, sin, cos } = stair
  const alignment = Math.sin(yaw) * sin - Math.cos(yaw) * cos
  // The limb solver places each ankle 11 cm either side of a 95 cm hip.
  // At a turn the two shoes can be over completely different treads.
  const side = (Math.cos(yaw) * sin + Math.sin(yaw) * cos) * .11 / .95
  const step = Math.floor(along), t = along - step
  const moving = unit(speed / .7)
  // When stopping astride a riser, leave the feet on adjacent treads.
  // Ease them together only as the body comes over the middle of a step.
  const transfer = 1 - (1 - moving) * smooth(3 * Math.min(t, 1 - t))
  const weight = smooth((Math.abs(alignment) - .3) / .38)
  const floor = i => base + rise * Math.max(0, Math.min(count, i + 1))
  const lift = smooth(t * 1.8)
  const swing = floor(step - 1) * (1 - lift) + floor(step + 1) * lift + Math.sin(Math.PI * t) * (reduced ? .04 : .085)
  const cycle = phase * Math.PI * 2
  function shoe(index) {
    const sign = index ? -1 : 1
    const planted = index === step % 2
    const reach = .5 - t + (planted ? 0 : (2 * smooth((t - .16) / .84) - 1) * transfer)
    // Project the travel back into the body's forward axis. A diagonal
    // stride is longer. Ease back into a normal walk across the flight.
    const stride = (reach * run - sign * side) * Math.sign(alignment) / Math.max(.65, Math.abs(alignment))
    const cross = sign * .24 * Math.cos(cycle) * moving
    // Centre the sole. The shipped shoe extends 21 cm forward and 9 cm
    // behind the ankle, with 10 cm between the heel and ankle.
    const forward = weight * stride + (1 - weight) * cross - .065
    const toe = Math.abs(alignment) * .15 + Math.abs(side) * .5
    const depth = along + ((forward + .065) * alignment + sign * side + toe) / run
    const tread = Math.floor(depth)
    const support = floor(tread + smooth((depth - tread - .97) / .03))
    const arc = Math.max(0, -sign * Math.sin(cycle)) * moving * (reduced ? .045 : .11)
    const level = planted ? floor(step) : support + (swing - support) * moving
    return [forward, Math.max(support, level * weight + (support + arc) * (1 - weight)) - height + .04]
  }
  const feet = [shoe(0), shoe(1)]
  // Lower the hip far enough to keep the trailing heel within reach of
  // the two-bone solve. Keep both ankles level through the weight transfer.
  const drop = ([forward, up]) => .035 - up + .65 * forward * forward
  return { feet, grip: 0, plant: 1, arch: (alignment > 0 ? -.12 : -.025) * moving * weight,
    nod: .075 * moving * weight, drop: Math.max(.085, drop(feet[0]), drop(feet[1])) }
}
function smooth(v) {
  const t = unit(v)
  return t * t * (3 - 2 * t)
}

/**
 * Aim for the first surface the descending shoes would cross, including
 * narrow awnings. Sample only the descent, using the simulation's floor
 * lookup. A released jump already has its vertical speed cut by the player.
 */
export function predictTouchdown(p, vx, vz) {
  const { phase, vy } = p.traversal
  const drifting = phase === 'drift'
  const apex = drifting ? 0 : Math.max(0, vy / JUMP.gravity)
  const rise = 0.5 * apex * vy
  const top = p.y + rise
  const down = drifting ? JUMP.driftSpeed : Math.max(0, -vy)
  const fallTime = (height) => drifting
    ? height / down
    : (Math.sqrt(down * down + 2 * JUMP.gravity * height) - down) / JUMP.gravity
  // A bridge or a ramp elsewhere in town already supplies its own floor.
  // Do not point a short hop on the bridge all the way down to sea level.
  if (!nearLoft(LOFT, p)) {
    const y = p.traversal.groundY ?? 0
    const flight = apex + fallTime(Math.max(0, rise + (p.y - y)))
    return { x: p.x + vx * flight, y, z: p.z + vz * flight }
  }
  const duration = fallTime(Math.max(0, top))
  // A running jump advances at most 30 cm between samples.
  const steps = Math.max(1, Math.min(96, Math.ceil(duration * Math.hypot(vx, vz) / 0.3)))
  let lastY = top, lastX = p.x + vx * apex, lastZ = p.z + vz * apex
  for (let i = 1; i <= steps; i++) {
    const t = duration * i / steps
    const y = top - down * t - (drifting ? 0 : JUMP.gravity * t * t * 0.5)
    const x = p.x + vx * (apex + t), z = p.z + vz * (apex + t)
    const floor = traversalFloor(LOFT, x, z, lastY, 0, lastX, lastZ)
    if (floor >= y - 1e-5 || i === steps) {
      const flight = apex + fallTime(Math.max(0, rise + (p.y - floor)))
      return { x: p.x + vx * flight, y: floor, z: p.z + vz * flight }
    }
    lastX = x
    lastY = y
    lastZ = z
  }
}

/** Keep the shoes and touchdown in the same shot without steering the stick. */
export function traversalFrame(p, velocity, yaw, aspect) {
  const move = p.traversal
  if (!move) return null
  if (move.phase === 'air' || move.phase === 'drift') {
    const landing = predictTouchdown(p, velocity.x, velocity.z)
    const dx = landing.x - p.x, dz = landing.z - p.z
    const across = Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw))
    const narrow = unit((1.1 - aspect) / 0.65)
    const fall = unit((p.y - landing.y) / 7)
    // Keep long drifts within the local block. Recompute when the player
    // changes course, so the lens draws back in on the way to the ground.
    const lead = Math.min(0.42, 1.9 / Math.max(0.01, Math.hypot(dx, dz)))
    // Centre a sideways jump on narrow screens. Otherwise the rig's half
    // metre shoulder offset can push the trailing sleeve out of the shot.
    const centre = narrow * unit(across / 2) * 0.5
    return {
      x: dx * lead - Math.cos(yaw) * centre,
      z: dz * lead + Math.sin(yaw) * centre,
      lift: -0.28 - 1.3 * fall,
      pitch: 0.18 + 0.44 * fall,
      pullback: 0.6 + 1.15 * fall + Math.min(3, across * 0.8) * narrow,
    }
  }
  if (move.phase === 'ground' && move.stair) {
    // Keep the landing visible at either end of a flight. The camera can
    // face uphill even while the player is backing down the steps.
    const facing = Math.cos(yaw) * move.stair.cos - Math.sin(yaw) * move.stair.sin
    return { x: 0, z: 0, lift: -.08, pitch: .1 * (1 - facing), pullback: .35 }
  }
  if (move.phase === 'ground' && move.surface) {
    return { x: 0, z: 0, lift: -0.15, pitch: 0.16, pullback: 0.45 }
  }
  if (move.phase === 'climb' || move.phase === 'grab' || move.phase === 'pull') {
    return { x: 0, z: 0, lift: 0.42, pitch: -0.08, pullback: 0.35 }
  }
  return null
}

/** Reused by one character, keeping the takeoff leg through the descent. */
export function createJumpFrame() {
  return {
    phase: 0, speed: 0, reduced: false, lead: 0, pace: 0, airTime: -1, impact: 0,
    pose: { phase: 'jump', drop: 0, arch: 0, nod: 0, grip: 0, plant: 0,
      hands: [[0, 0, 0], [0, 0, 0]], feet: [[0, 0], [0, 0]] },
  }
}

function jumpPose(move, height, frame) {
  const pose = frame.pose
  const energy = frame.reduced ? .45 : 1
  const air = move.phase === 'air'
  if (air && (frame.airTime < 0 || move.airTime < frame.airTime)) {
    // Follow the leg already coming through, never switch knees at the apex.
    frame.lead = Math.cos((frame.phase + .09) * Math.PI * 2) >= 0 ? 0 : 1
    frame.pace = smooth(frame.speed / 6)
    frame.impact = 0
  }
  const front = pose.feet[frame.lead], back = pose.feet[1 - frame.lead]
  const drive = pose.hands[1 - frame.lead], trail = pose.hands[frame.lead]
  const pace = frame.pace * energy
  if (air) {
    frame.airTime = move.airTime
    const push = smooth(move.airTime / .115)
    const rise = unit(move.vy / JUMP.speed)
    // Unfold as the shoes approach the actual landing surface. Walking off
    // a ledge opens the arms for balance without the knee drive of a jump.
    const lift = unit((move.vy + move.airTime * JUMP.gravity) / JUMP.releaseSpeed)
    const clear = move.vy > 0 ? 1 : smooth((height - (move.groundY ?? 0)) / .74)
    const fall = unit(-move.vy / JUMP.speed)
    const tuck = clear * lift * energy * (1 - .54 * rise - .4 * fall)
    const spread = (1 - rise) * clear * energy * (1 - .25 * fall)
    pose.drop = push * (.025 + .055 * tuck)
    pose.arch = -push * (.09 + .15 * tuck + .05 * pace)
    pose.nod = push * (.055 + .084 * tuck)
    pose.grip = pose.plant = push
    front[0] = .12 + tuck * (.06 + .16 * pace)
    front[1] = .015 + tuck * (.21 + .2 * pace)
    back[0] = -.11 - tuck * (.045 + .17 * pace)
    back[1] = .012 + tuck * (.16 + .07 * pace)
    // Drive the opposite wrist up and forward, opening for balance at
    // the apex. Leave room to bend the trailing elbow behind the hand.
    drive[0] = .33 + .21 * spread
    drive[1] = 1.09 + .21 * spread + (.24 + .12 * pace) * rise * energy
    drive[2] = .19 + tuck * (.11 + .07 * pace)
    trail[0] = .36 + .2 * spread
    trail[1] = 1.08 + .14 * spread + .11 * rise * (1 - pace)
    trail[2] = .025 + tuck * (.06 - .14 * pace)
  } else {
    const squash = unit(move.squash)
    if (frame.airTime >= 0) frame.impact = squash
    frame.airTime = -1
    // Absorb the impact over the first part of the existing landing timer.
    // Let the stance travel under the body as the running clip comes back.
    const elapsed = Math.max(0, frame.impact - squash) * .19
    const weight = frame.impact ? smooth(squash / frame.impact) : squash
    const bend = frame.impact ? weight * frame.impact * (.32 + .68 * smooth(elapsed / .06)) : squash
    const travel = Math.min(.32, frame.speed * elapsed)
    pose.drop = .24 * bend * energy
    pose.arch = -.47 * bend * energy
    pose.nod = .22 * bend * energy
    pose.grip = pose.plant = weight
    front[0] = .13 - travel
    back[0] = -.12 - .45 * travel
    front[1] = back[1] = 0
    drive[0] = .33 + .07 * bend
    trail[0] = .36 + .06 * bend
    drive[1] = trail[1] = 1.08 - .25 * bend
    drive[2] = .19 - .12 * bend
    trail[2] = .025 - .08 * bend
  }
  return pose
}

/**
 * Targets for the shared two-bone limb solver in metres about the shoes.
 * Hands are [out, height, forward], feet [forward, height] left then right.
 * The pelvis shifts down by drop. Negative arch tips the chest forward.
 */
export function traversalPose(move, height, frame = null) {
  if (move?.phase === 'air' || (move?.phase === 'ground' && move.squash > 0)) {
    return jumpPose(move, height, frame || createJumpFrame())
  }
  if (frame) { frame.airTime = -1; frame.impact = 0 }
  if (!move) return null
  const t = unit(move.progress || 0)
  switch (move.phase) {
    case 'drift':
      return {
        drop: 0.04, arch: -0.13, nod: -0.14, grip: 1,
        hands: [[0.68, 1.58, -0.04], [0.68, 1.58, -0.04]],
        feet: [[0.12, 0.11], [-0.32, 0.21]],
      }
    case 'climb': {
      // Reach with the opposite hand to the knee on the next rung.
      const step = Math.sin(height * 2 * Math.PI / 1.12)
      return {
        drop: 0.09, arch: -0.08, nod: 0.2, grip: 1,
        hands: [[0.15, 1.42 + 0.28 * step, 0.39], [0.15, 1.42 - 0.28 * step, 0.39]],
        feet: [[0.21, 0.22 - 0.2 * step], [0.21, 0.22 + 0.2 * step]],
      }
    }
    case 'grab':
    case 'pull': {
      const pull = move.phase === 'pull' ? t : 0
      const reach = smooth(pull / 0.65)
      const over = smooth((pull - 0.55) / 0.45)
      const lip = move.move ? move.move.top - height : 1.55 - 1.65 * reach
      const hand = [0.21, lip, 0.44 - 0.25 * over]
      return {
        drop: 0.12 + 0.26 * reach - 0.24 * over, arch: -0.08 - 0.73 * reach + 0.58 * over,
        nod: 0.17, grip: 1 - over, plant: 1 - over,
        hands: [hand, hand], feet: [[0.25, 0.25 + 0.24 * reach], [0.11, 0.08]],
      }
    }
    case 'vault': {
      // The collision arc clears the whole gate. Tuck above that arc and
      // fold the torso over the supporting arm as the legs swing past it.
      const bend = Math.sin(t * Math.PI)
      const lip = move.move ? move.move.top - height : 0
      return {
        drop: 0.86 * bend, arch: -1.18 * bend, nod: 0.42 * bend, grip: bend, plant: bend,
        hands: [[0.25, lip, 0.68 - 0.78 * t], [0.42, 0.84, 0.53]],
        feet: [[0.67, -0.12 * bend], [-0.44, 0.05]],
      }
    }
    case 'slide': {
      // If the player stops under the bar, stay low until there is room.
      const bend = smooth(t * 6) * (move.nearBarrier === 'slide' ? 1 : smooth((1 - t) * 6))
      return {
        drop: 0.68 * bend, arch: 0.88 * bend, nod: -0.5 * bend, grip: bend, plant: bend,
        hands: [[0.32, 0.12, -0.47], [0.28, 0.31, 0.07]],
        feet: [[0.82, 0], [0.52, 0.02]],
      }
    }
    default:
      return null
  }
}
