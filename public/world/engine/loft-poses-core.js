/** On-foot presentation only. The movement step owns the position and timing. */
import { JUMP } from '../game/locomotion-core.js'
import { LOFT } from '../game/loft-layout-core.js'
import { nearLoft, traversalFloor } from '../game/traversal-core.js'

const unit = (v) => Math.max(0, Math.min(v, 1))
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
  let lastY = top
  for (let i = 1; i <= steps; i++) {
    const t = duration * i / steps
    const y = top - down * t - (drifting ? 0 : JUMP.gravity * t * t * 0.5)
    const floor = traversalFloor(LOFT, p.x + vx * (apex + t), p.z + vz * (apex + t), lastY, 0)
    if (floor >= y - 1e-5 || i === steps) {
      const flight = apex + fallTime(Math.max(0, rise + (p.y - floor)))
      return { x: p.x + vx * flight, y: floor, z: p.z + vz * flight }
    }
    lastY = y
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
  if (move.phase === 'ground' && move.surface) {
    return { x: 0, z: 0, lift: -0.15, pitch: 0.16, pullback: 0.45 }
  }
  if (move.phase === 'climb' || move.phase === 'grab' || move.phase === 'pull') {
    return { x: 0, z: 0, lift: 0.42, pitch: -0.08, pullback: 0.35 }
  }
  return null
}

/**
 * Targets for the shared two-bone limb solver in metres about the shoes.
 * Hands are [out, height, forward], feet [forward, height] left then right.
 * The pelvis shifts down by drop. Negative arch tips the chest forward.
 */
export function traversalPose(move, height) {
  if (!move) return null
  const t = unit(move.progress || 0)
  switch (move.phase) {
    case 'air': {
      const rise = unit(move.vy / JUMP.speed)
      const tuck = 0.25 + 0.75 * smooth((move.vy + 5) / 5)
      const blend = smooth(move.airTime / 0.1)
      return {
        drop: 0.05 * blend, arch: -0.16 * blend, nod: 0.07 * blend, grip: blend, plant: blend,
        hands: [[0.44 - rise * 0.12, 1.18, -0.26], [0.38, 1.3 + 0.17 * rise, 0.34]],
        feet: [[0.29 * tuck, 0.36 * tuck], [-0.31 * tuck, 0.19 * tuck]],
      }
    }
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
    case 'ground': {
      const bend = unit(move.squash || 0)
      if (!bend) return null
      return {
        drop: 0.24 * bend, arch: -0.47 * bend, nod: 0.22 * bend, grip: bend, plant: bend,
        hands: [[0.38, 0.9, 0], [0.38, 0.9, 0]], feet: [[0.13, 0], [-0.14, 0]],
      }
    }
    default:
      return null
  }
}
