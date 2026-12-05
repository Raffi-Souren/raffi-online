/**
 * RAFFI WORLD — a car into a person. Pure rules, no DOM.
 *
 * Below a walking pace a car noses up to people and stops, as before. Faster
 * than that it goes through: the person is thrown clear along the bumper,
 * lands, lies there a beat and gets up (knockdown-core) and runs off. Still a
 * cartoon (WORLD-BIBLE §2): nobody bleeds and nobody stays down. It is not an
 * accident the way a shoulder bump is, so it costs Heat (police-core), more the
 * faster you were going.
 */

export const CAR_HIT = {
  minSpeed: 3.5,          // m/s, about 8 mph: slower than this, people are solid
  fling: { base: 1.3, perSpeed: 0.2, max: 5.5 },  // metres thrown along the hit
  duration: { base: 0.38, perMetre: 0.07 },       // seconds to land
  forward: 0.55,          // share of the throw along the car's travel...
  sideways: 0.85,         // ...and off to the side they were standing on
  slow: 0.1,              // share of the car's speed one person takes off it
  heat: { base: 10, perSpeed: 0.6, max: 24 },
  cooldown: 2.5,          // seconds before the same person can be hit again
  shake: 0.16,
}

/** True when a car moving at `speed` (m/s, either way) runs people over instead of stopping. */
export function carHitsPeople(speed) {
  return Math.abs(Number(speed) || 0) >= CAR_HIT.minSpeed
}

/**
 * Whether a person's circle overlaps the car's footprint.
 * @param car  { x, z, yaw, halfWidth, halfLength }
 * @param ped  { x, z, r }
 */
export function overlapsCar(car, ped) {
  const dx = ped.x - car.x
  const dz = ped.z - car.z
  const sin = Math.sin(car.yaw || 0)
  const cos = Math.cos(car.yaw || 0)
  const along = dx * sin + dz * cos
  const across = dx * cos - dz * sin
  const r = ped.r || 0
  return Math.abs(along) <= car.halfLength + r && Math.abs(across) <= car.halfWidth + r
}

/**
 * Plans a hit. Returns the throw in the shape npc-sim plays as a bump
 * (`start`, `duration`, `distance`, `dirX`, `dirZ`, `lookUntil`), where to fall
 * from (`fromX`, `fromZ`, behind them along the throw), the `heat` it costs and
 * the share of the car's speed it takes (`slow`).
 * @param car  { x, z, yaw, speed }
 * @param ped  { x, z }
 */
export function planCarHit(car, ped, now) {
  const speed = Math.abs(Number(car.speed) || 0)
  const reverse = (Number(car.speed) || 0) < 0 ? -1 : 1
  const sin = Math.sin(car.yaw || 0)
  const cos = Math.cos(car.yaw || 0)
  // The way the car was going, and the side of it the person was on.
  const fx = sin * reverse
  const fz = cos * reverse
  const across = (ped.x - car.x) * cos - (ped.z - car.z) * sin
  const side = across < 0 ? -1 : 1
  let dirX = fx * CAR_HIT.forward + cos * side * CAR_HIT.sideways
  let dirZ = fz * CAR_HIT.forward - sin * side * CAR_HIT.sideways
  const length = Math.hypot(dirX, dirZ) || 1
  dirX /= length
  dirZ /= length
  const distance = Math.min(CAR_HIT.fling.max, CAR_HIT.fling.base + speed * CAR_HIT.fling.perSpeed)
  const heat = Math.min(CAR_HIT.heat.max, Math.round(CAR_HIT.heat.base + speed * CAR_HIT.heat.perSpeed))
  return {
    bump: {
      tier: 3,
      name: 'car',
      start: now,
      duration: CAR_HIT.duration.base + distance * CAR_HIT.duration.perMetre,
      distance,
      dirX,
      dirZ,
      fromX: car.x,
      fromZ: car.z,
      // Thrown, not turning round to look.
      lookUntil: now,
      startleUntil: now,
    },
    fromX: ped.x - dirX,
    fromZ: ped.z - dirZ,
    heat,
    slow: CAR_HIT.slow,
    shake: CAR_HIT.shake,
  }
}

/** What someone says from the pavement after a car (by person, like knockdown-core's lines). */
export const CAR_HIT_LINES = [
  'I had the light!',
  'Are you kidding me?!',
  'Learn to drive!',
  'I got your plate!',
  'That was a crosswalk!',
  'My coffee! Come on!',
]

function hash(text) {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619) }
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15
  return (h >>> 0) / 4294967296
}

export function carHitLine(id, salt = 0) {
  return CAR_HIT_LINES[Math.floor(hash(`${id}:car:${salt}`) * CAR_HIT_LINES.length)]
}
