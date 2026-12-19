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
export function carHitsPeople(speed, lateral = 0) {
  return Math.hypot(speed, lateral) >= CAR_HIT.minSpeed
}

/** Only the people with a recovery controller can take a hit. */
export function canRunOver(ud) {
  if (ud?.rig !== 'biped' || ud.storyCharacter || ud.conversationCharacter) return false
  if (ud.scrap && !ud.scrap.ended) return false
  return ud.patrolOfficer === true || (typeof ud.npcId === 'string' && ud.npcId.startsWith('npc-'))
}

function local(car, ped) {
  const dx = ped.x - car.x, dz = ped.z - car.z
  const sin = Math.sin(car.yaw || 0), cos = Math.cos(car.yaw || 0)
  return { x: dx * cos - dz * sin, z: dx * sin + dz * cos }
}

// Distance to the closest point on the body. Keep the bumper corners round.
function gap(p, car) {
  return Math.hypot(Math.max(0, Math.abs(p.x) - car.halfWidth), Math.max(0, Math.abs(p.z) - car.halfLength))
}

export function overlapsCar(car, ped) {
  return gap(local(car, ped), car) <= (ped.r || 0)
}

/**
 * Sweep the pedestrian circle through car-local space for one physics tick.
 * The closest approach on a straight segment is an endpoint, a face crossing,
 * or the projection of a corner. Split sharp turns to follow the bumper arc.
 */
export function sweptCarContact(car, end, ped) {
  const dx = end.x - car.x, dz = end.z - car.z
  const turn = (end.yaw ?? car.yaw) - car.yaw
  const angle = Math.atan2(Math.sin(turn), Math.cos(turn))
  const r = ped.r || 0
  const reach = Math.hypot(car.halfWidth, car.halfLength) + r + Math.hypot(dx, dz)
  if (Math.abs(ped.x - car.x) > reach || Math.abs(ped.z - car.z) > reach) return false
  const steps = Math.max(1, Math.ceil(Math.abs(angle) / 0.08))
  let a = local(car, ped)
  for (let i = 1; i <= steps; i++) {
    const t = i / steps
    const b = local({ x: car.x + dx * t, z: car.z + dz * t, yaw: car.yaw + angle * t }, ped)
    const x = b.x - a.x, z = b.z - a.z, len2 = x * x + z * z
    // A resting contact or one pulling away must not register as a fresh hit.
    if (gap(a, car) <= r) {
      const nx = Math.sign(a.x) * Math.max(0, Math.abs(a.x) - car.halfWidth)
      const nz = Math.sign(a.z) * Math.max(0, Math.abs(a.z) - car.halfLength)
      if (nx * x + nz * z < -1e-9) return true
    } else if (gap(b, car) <= r) return true
    else if (len2 > 0) {
      for (const cx of [-car.halfWidth, car.halfWidth]) {
        const u = (cx - a.x) / x
        if (u > 0 && u < 1 && Math.abs(a.z + z * u) <= car.halfLength) return true
        for (const cz of [-car.halfLength, car.halfLength]) {
          const v = (cz - a.z) / z
          if (v > 0 && v < 1 && Math.abs(a.x + x * v) <= car.halfWidth) return true
          const k = ((cx - a.x) * x + (cz - a.z) * z) / len2
          if (k > 0 && k < 1 && Math.hypot(a.x + x * k - cx, a.z + z * k - cz) <= r) return true
        }
      }
    }
    a = b
  }
  return false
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
  const { speed: longitudinal, lateral = 0 } = car
  const speed = Math.hypot(longitudinal, lateral)
  const sin = Math.sin(car.yaw || 0), cos = Math.cos(car.yaw || 0)
  // Throw along the incoming momentum, including a tail sliding sideways.
  const fx = (sin * longitudinal + cos * lateral) / (speed || 1)
  const fz = (cos * longitudinal - sin * lateral) / (speed || 1)
  const across = (ped.x - car.x) * fz - (ped.z - car.z) * fx
  const side = across < 0 ? -1 : 1
  let dirX = fx * CAR_HIT.forward + fz * side * CAR_HIT.sideways
  let dirZ = fz * CAR_HIT.forward - fx * side * CAR_HIT.sideways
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
    lift: Math.min(0.65, 0.12 + Math.max(0, speed - CAR_HIT.minSpeed) * 0.032),
    side,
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
