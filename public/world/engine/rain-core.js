/** Rain is presentation only. No shared simulation RNG, physics or saved state. */
import { cinematicQuality } from './quality-core.js'

const LEVELS = [
  null,
  { drops: 1100, cars: 3, mist: 9 },
  { drops: 1800, cars: 4, mist: 12 },
  { drops: 2400, cars: 6, mist: 14 },
]
export const MAX_DROPS = LEVELS[3].drops
// Two arms and two blades per car. Each of the four tires throws a small fan.
export const MAX_QUADS = LEVELS[3].cars * (4 + 4 * LEVELS[3].mist)

export function rainLevel({ tier, rain, reducedMotion, interior }) {
  if (interior || reducedMotion || !(rain > 0)) return null
  return LEVELS[cinematicQuality(tier).details]
}

/** Prioritise the player's car even if traffic is closer to the chase camera. */
export function wetCars(vehicles, eye, limit) {
  const nearby = []
  for (const ride of vehicles) {
    const mesh = ride.mesh
    if (ride.kind !== 'car' || !(ride.traffic || ride.occupied) || !mesh?.parent || !mesh.visible) continue
    const { x, y, z } = mesh.position
    const d2 = (x - eye.x) ** 2 + (y - eye.y) ** 2 + (z - eye.z) ** 2
    if (d2 < 30 ** 2) nearby.push({ ride, d2 })
  }
  nearby.sort((a, b) => Number(!!b.ride.occupied) - Number(!!a.ride.occupied) || a.d2 - b.d2)
  if (nearby.length > limit) nearby.length = limit
  return nearby
}

/** One outward and return stroke per 1.4 s. Slow at both ends of the arc. */
export function wiperAngle(time, phase) {
  return 0.78 - 0.70 * Math.cos((time / 1.4 + phase) * 2 * Math.PI)
}

/** A short ballistic arc, measured from the tire contact patch. Reverse the
 * trail with the direction of travel. Spray dissipates as the wheel stops. */
export function tirePlume(speed, age, scatter, out) {
  const strength = Math.min(1, Math.max(0, (Math.abs(speed) - 1.5) / 13))
  const seconds = age * 0.22
  const drift = Math.min(14, Math.abs(speed) * 0.7)
  out.side = (0.7 + scatter * 1.0) * seconds
  out.up = 0.035 + seconds * (0.98 + strength * scatter * 0.6 - 4.9 * seconds)
  out.trail = -Math.sign(speed) * (0.14 + seconds * drift)
  out.size = 0.035 + age * (0.06 + strength * 0.1)
  // Stretch the mist along the road until neighbouring streaks overlap.
  out.streak = drift * (0.025 + age * 0.026)
  out.alpha = strength * (1 - age) ** 2 * 0.135
  return out
}
