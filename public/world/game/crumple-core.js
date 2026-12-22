/**
 * RAFFI WORLD — where a car is bent, and what comes off it. Pure rules.
 *
 * Bodywork gives in six places: four corners and two flanks. A hit bends the
 * places nearest to it, so a car that clipped a pole on the left keeps its
 * right headlight. `damage` (car-damage-core) is the engine; this is the
 * metal, and it gives sooner: a tap that costs the engine nothing still
 * leaves a mark.
 *
 * Car frame: +z is the nose, +x the driver's side (left), metres.
 */
import { addImpactDamage } from './car-damage-core.js'

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n))

/** Index of each place in `zones`. */
export const ZONE = { frontLeft: 0, frontRight: 1, rearLeft: 2, rearRight: 3, left: 4, right: 5 }

export const CRUMPLE = {
  minImpact: 2,     // m/s: below this it is a parking nudge
  full: 17,         // m/s over the minimum that folds a corner right up
  lamp: 0.3,        // how bent a corner is when its lamp goes
  hubcap: 0.2,      // and when it throws the hubcap
  hang: 0.34,       // the bumper hangs off
  drop: 0.62,       // and lets go
}

export function freshBody() {
  return { zones: [0, 0, 0, 0, 0, 0], lost: 0 }
}

/** True once there is anything to see. */
export function isBent(body) {
  return !!body && body.zones.some((zone) => zone > 0)
}

/** A world point in the frame of a car at x, z facing yaw. */
export function carFrame(car, x, z) {
  const dx = x - car.x, dz = z - car.z
  const sin = Math.sin(car.yaw), cos = Math.cos(car.yaw)
  return { x: dx * cos - dz * sin, z: dx * sin + dz * cos }
}

/** How much of a hit at a point in the car's frame each place takes, 0 to 1. */
export function strikeWeights(point, width, length) {
  const u = clamp(point.z / (length / 2), -1, 1), s = clamp(point.x / (width / 2), -1, 1)
  const nose = clamp((u - .4) / .5, 0, 1), tail = clamp((-u - .4) / .5, 0, 1)
  // Dead centre takes both corners. Off centre spares the far one.
  const left = clamp(1 + s * 1.3, 0, 1), right = clamp(1 - s * 1.3, 0, 1)
  const middle = 1 - Math.max(nose, tail)
  return [nose * left, nose * right, tail * left, tail * right,
    middle * clamp(s * 1.6, 0, 1), middle * clamp(-s * 1.6, 0, 1)]
}

/** How far metal gives at a closing speed in m/s, 0 to 1. */
export function bend(closing) {
  const over = Number(closing) - CRUMPLE.minImpact
  return over > 0 ? Math.min(1, (over / CRUMPLE.full) ** .8) : 0
}

/**
 * What a blow takes out of everybody else's car. Theirs give up sooner than
 * yours does (car-damage-core.js), and in step with how they look: two flat-out
 * hits finish one, four or five good shoves, any number of taps.
 */
export function beaten(damage, closing, share = 1) {
  return Math.min(1, (damage || 0) + .52 * bend(closing) ** 1.6 * share)
}

const CORNERS = ['front-left', 'front-right', 'rear-left', 'rear-right']

/**
 * Bends a body where it was hit. Returns what broke in this hit, in order:
 * { part: 'lamp' | 'hubcap' | 'bumper', at: 'front-left' … | 'front' | 'rear' }.
 * Each thing breaks once until the car is repaired.
 */
export function crumple(body, point, closing, { width = 1.82, length = 4.5 } = {}) {
  const amount = bend(closing)
  if (!amount) return []
  const weights = strikeWeights(point, width, length)
  for (let i = 0; i < 6; i++) {
    // Metal that has already folded has less left to give.
    body.zones[i] = Math.min(1, body.zones[i] + weights[i] * amount * (1 - body.zones[i] * .45))
  }
  const broke = []
  const lose = (bit, part, at) => {
    if (body.lost & bit) return
    body.lost |= bit
    broke.push({ part, at })
  }
  for (let i = 0; i < 4; i++) {
    if (body.zones[i] >= CRUMPLE.hubcap) lose(1 << i, 'hubcap', CORNERS[i])
    if (body.zones[i] >= CRUMPLE.lamp) lose(16 << i, 'lamp', CORNERS[i])
  }
  if (Math.max(body.zones[0], body.zones[1]) >= CRUMPLE.drop) lose(256, 'bumper', 'front')
  if (Math.max(body.zones[2], body.zones[3]) >= CRUMPLE.drop) lose(512, 'bumper', 'rear')
  return broke
}

/** A hard corner can throw a hubcap without a scratch. Returns what came off, or null. */
export function throwHubcap(body, side, front = true) {
  const i = (front ? 0 : 2) + (side > 0 ? 0 : 1)
  if (body.lost & (1 << i)) return null
  body.lost |= 1 << i
  return { part: 'hubcap', at: CORNERS[i] }
}

/** 0 on, 1 hanging, 2 gone. */
export function bumperState(body, end) {
  if (body.lost & (end === 'front' ? 256 : 512)) return 2
  const at = end === 'front' ? 0 : 2
  return Math.max(body.zones[at], body.zones[at + 1]) >= CRUMPLE.hang ? 1 : 0
}

/** Lamps still working at one end, 0 to 2. */
export function lampsLeft(body, end) {
  if (!body) return 2
  const first = end === 'front' ? 16 : 64
  return 2 - !!(body.lost & first) - !!(body.lost & first << 1)
}

/**
 * Two cars meet. `normal` points from the struck car back towards the one
 * that hit it; `closing` is how fast they came together along it. Both take
 * the same blow: the lighter car is moved further and hurt more. Returns the
 * push each gets (world m/s), the turn a push off its middle gives it (rad/s),
 * and the engine damage each takes.
 */
export function carCrash({ hitter, struck, point, normal, closing }) {
  const a = hitter.mass || 1400, b = struck.mass || 1400
  const give = .72 // a little spring left in it, most of it goes into the metal
  const push = closing * give * a / (a + b)
  const arm = carFrame(struck, point.x, point.z)
  const force = { x: -normal.x, z: -normal.z }
  const sin = Math.sin(struck.yaw), cos = Math.cos(struck.yaw)
  const across = force.x * cos - force.z * sin, along = force.x * sin + force.z * cos
  // Torque about the car's middle: a tap behind the rear axle steps the tail out.
  const reach = ((struck.length || 4.5) / 2) ** 2 + ((struck.width || 1.82) / 2) ** 2
  const spin = clamp((arm.z * across - arm.x * along) * push / (reach * .55), -2.6, 2.6)
  const hurt = (car, other, face) => addImpactDamage(car.damage, closing,
    { handling: { mass: car.mass }, silhouette: { length: car.length, width: car.width } }, face, other).damage
  return {
    push: { x: force.x * push, z: force.z * push }, spin,
    struckDamage: hurt(struck, a, clamp(arm.z / ((struck.length || 4.5) / 2), -1, 1)),
  }
}

/** What a hurt car still does in traffic: how much of its pace, and whether it runs at all. */
export function limp(damage) {
  if (damage >= 1) return 0
  return damage > .35 ? 1 - (damage - .35) * .9 : 1
}
