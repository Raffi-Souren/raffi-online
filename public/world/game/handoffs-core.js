/**
 * DEAL CLOCK's envelope, pure rules: when the driver lets go, the way it
 * flies, and what the person on the sidewalk does about it. courier-core.js
 * has already decided what the stop is worth; nothing here changes that. No
 * scene, save or clock in here.
 */
const clamp = (n, low, high) => Math.min(high, Math.max(low, n))
/** 0 to 1 and gentle at both ends. */
const ease = (n) => { const t = clamp(n, 0, 1); return t * t * (3 - 2 * t) }
const GRAVITY = 9.8

/** Close enough to throw, and the longest a driver holds on for a better angle. Any later and it reads as a late reward. */
export const LEVEL = 4.6
export const HOLD = 0.9
/** Where a left hand is when it is out for something (engine/reach-pose.js): in front of them, and as high as `palm` on their post in regulars.json. */
export const PALM = { out: 0.48, left: 0.24 }

/** Let go at the closest you are going to get. `before` is how far it was a step ago. */
export function letGo({ held, distance, before = Infinity }) {
  return held >= HOLD || distance <= LEVEL || distance > before - 0.001
}

/** The window on their side of the car, whichever way round it stopped. Scooters have none: it goes from the hand. */
export function windowOf({ x, y = 0, z, yaw, width = 0.7, seat = null }, at) {
  const c = Math.cos(yaw), s = Math.sin(yaw)
  const side = (at.x - x) * c - (at.z - z) * s < 0 ? -1 : 1
  const across = side * width / 2, along = seat ? seat.z : 0.2
  return { x: x + across * c + along * s, y: y + (seat ? seat.y : 1.15), z: z - across * s + along * c }
}

/** Slow enough, and it goes to their hand. Too fast, and it keeps the car's idea of where it was going. */
export function aimFor(at, from, smooth, yaw = 0) {
  const away = Math.hypot(from.x - at.x, from.z - at.z) || 1, x = (from.x - at.x) / away, z = (from.z - at.z) / away
  if (smooth) return { x: at.x + x * PALM.out + z * PALM.left, y: at.y + at.palm, z: at.z + z * PALM.out - x * PALM.left }
  return { x: at.x + Math.sin(yaw) * 1.7 - x * 0.35, y: at.y + 0.02, z: at.z + Math.cos(yaw) * 1.7 - z * 0.35 }
}

/** A flat throw out of a car window. Farther takes longer, but never long. */
export function toss(from, to, smooth) {
  const time = clamp(Math.hypot(to.x - from.x, to.z - from.z) / 9.5, 0.4, 0.95)
  return { from, to, smooth, time, rise: (to.y - from.y) / time + GRAVITY * time / 2, heading: Math.atan2(to.x - from.x, to.z - from.z) }
}

/** Where it is `t` seconds after the window. It turns like a record, tipped back so a driver can see it go, then stands up for a hand or skids flat along a pavement. */
export function tossAt({ from, to, smooth, time, rise, heading }, t) {
  const s = clamp(t, 0, time), k = s / time
  const skid = smooth ? 0 : 0.6 * (1 - (1 - clamp((t - time) / 0.5, 0, 1)) ** 2)
  return {
    x: from.x + (to.x - from.x) * k + Math.sin(heading) * skid,
    y: from.y + rise * s - GRAVITY * s * s / 2,
    z: from.z + (to.z - from.z) * k + Math.cos(heading) * skid,
    turn: heading + (1 - k) * Math.PI * 4 + skid * 1.6,
    flat: smooth ? 0.62 * (1 - ease((k - 0.6) / 0.4)) : t < time ? 0.62 : 1,
    landed: t >= time,
  }
}

/** Seconds from landing until they have finished with you. */
export const ANSWER = 3
const spell = (t, from, to, soft = 0.25) => ease((t - from) / soft) * (1 - ease((t - to + soft) / soft))

/**
 * What they do about it. `up`: an arm out for it; `read`: looking at what is
 * in their hand; `nod` and `shake`: the answer, in radians of head.
 */
export function answer({ smooth, time }, t) {
  const since = t - time
  if (!smooth) {
    return {
      up: 0.8 * ease(t / (time * 0.7)) * (1 - ease(since / 0.4)), read: 0, hail: 0, sway: 0, holds: false,
      nod: 0.3 * spell(since, 0.1, 2.7, 0.3), shake: 0.36 * Math.sin((since - 0.6) * 8.2) * spell(since, 0.6, 2.2),
    }
  }
  const dip = (at, deep) => since > at && since < at + 0.44 ? deep * Math.sin((since - at) / 0.44 * Math.PI) : 0
  return {
    up: ease(t / (time * 0.75)) * (1 - ease((since - 2.35) / 0.5)), read: ease((since - 0.12) / 0.4), hail: 0, sway: 0,
    holds: since >= 0 && since < 2.75, nod: 0.2 * spell(since, 0.15, 1.1) + dip(1.05, 0.36) + dip(1.5, 0.22), shake: 0,
  }
}

/** From here they have seen you coming, and up to here a wave is any use. */
const SEEN = { far: 48, near: 10 }
/** A hand up for the car they are expecting. `raise` is where the arm was a step ago. */
export function hail(raise, distance, dt) {
  const want = distance < SEEN.far && distance > SEEN.near ? 1 : 0
  const next = raise + (want - raise) * (1 - Math.exp(-dt * 5))
  return next < 0.004 && !want ? 0 : next
}
export const wave = (raise, time) => ({ up: raise, read: 0, hail: 1, sway: Math.sin(time * 6.4) * 0.42, holds: false, nod: 0, shake: 0 })
