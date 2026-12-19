/** Transfer horizontal momentum once, on deliberate car exits only. */
export function exitMomentum(v, deliberate) {
  const coast = deliberate && (!v.kind || v.kind === 'car') && Math.abs(v.speed) > 1
  if (!coast || Math.abs(v.speed) <= 7) return { coast, vx: 0, vz: 0, roll: 0 }
  const sin = Math.sin(v.yaw), cos = Math.cos(v.yaw)
  const side = v.lateral || 0
  return {
    coast, roll: .45,
    vx: .55 * (sin * v.speed + cos * side),
    vz: .55 * (cos * v.speed - sin * side),
  }
}

/** A signed pedal brakes reverse travel as well. Never accelerate through a stop. */
export function coastControls(speed) {
  return { throttle: speed < 0 ? .65 : 0, brake: speed < 0 ? 0 : .65,
    serviceBrake: true, handbrake: false, steer: 0 }
}

// Vertical offsets from a circular arc. The shoulder must clear the
// ground on entry, then the lower back and trailing shoe take the load.
const support = [[0, 0], [.10, .06], [.22, .16], [.30, .15], [.41, .01],
  [.52, .15], [.61, .5], [.70, .36], [.75, .24], [.86, .10], [.92, .04], [1, 0]]

function rollDrop(u) {
  for (let i = 1; i < support.length; i++) {
    const [end, b] = support[i]
    if (u > end) continue
    const [start, a] = support[i - 1]
    const t = (u - start) / (end - start)
    return a + (b - a) * t * t * (3 - 2 * t)
  }
  return 0
}

/** Root turns around the tucked pelvis rather than around the planted shoe. */
export function exitRollPose(remaining, reduced) {
  const u = Math.max(0, Math.min(1, 1 - remaining / .45))
  const tuck = Math.sin(Math.PI * u)
  const angle = reduced ? 0 : Math.PI * 2 * u * u * (3 - 2 * u)
  const pivot = .72
  return {
    angle, lift: pivot * (1 - Math.cos(angle)) - (reduced ? 0 : rollDrop(u)), shift: -pivot * Math.sin(angle),
    drop: (reduced ? .2 : .42) * tuck, arch: -.63 * tuck, nod: -.3 * tuck, grip: tuck, plant: 1,
    hands: [[.2, .59, .63], [.19, .56, .55]],
    feet: [[.11 * tuck, reduced ? 0 : .28 * tuck], [-.15 * tuck, reduced ? 0 : .22 * tuck]],
  }
}
