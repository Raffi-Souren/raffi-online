/**
 * RAFFI WORLD — people going down. Pure rules, no DOM.
 *
 * A hard shove (a sprint into someone, sometimes a run), a jab, or the jab
 * that ends a scrap can put a pedestrian on the ground, and they go down the
 * way a body does: the hit snaps the head back and carries them a stumbling
 * step, the knees buckle so they sit down before they go back, the back hits
 * the pavement and the legs swing up with what is left of the momentum, then
 * flop. They lie there breathing, then get up in stages: sit up on their
 * hands, feet under them, a push up and a wobble. Nobody is hurt and nobody
 * stays down. engine/knockdown-pose.js lays this on the skeleton.
 */

export const KNOCKDOWN = {
  stagger: 0.28,   // seconds from the hit to the knees going
  fall: 0.4,       // seconds from the knees going to the back on the pavement
  down: 1.3,       // seconds lying there
  rise: 1.35,      // seconds getting up: sit up, feet under, stand
  flat: 1.53,      // radians the trunk is back when lying (flat, the head a touch up)
  slide: 0.55,     // metres the hit carries them
  floor: 0.11,     // hip height lying or sitting (about 10 cm), as a share of standing hip height
  bounce: 0.09,    // radians the trunk rebounds off the pavement
  // Chances by what happened (deterministic per person and moment).
  chance: { jab: 0.5, jabAgain: 1, run: 0.2, sprint: 0.6, scrapWin: 1 },
  againWithin: 6,  // a second jab within this many seconds always lands them
  // A jab already costs Heat where it lands; an accidental shove never does (WORLD-BIBLE §2).
  heat: { jab: 0, shove: 0 },
}
/** Seconds from the hit to the back hitting the pavement (the thud). */
KNOCKDOWN.land = KNOCKDOWN.stagger + KNOCKDOWN.fall

function hash(text) {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619) }
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15
  return (h >>> 0) / 4294967296
}

/**
 * Whether this contact puts them down. `by`: 'jab' | 'bump' | 'scrap';
 * `tier`: the bump tier (1 brush, 2 run, 3 sprint); `lastJabAt`: when you
 * last jabbed this person; `salt`: varies the roll (a count, a time).
 */
export function shouldKnockDown({ by, tier = 0, temper = 'calm', lastJabAt = -Infinity, now = 0, id = '', salt = 0, story = false } = {}) {
  if (story) return false
  const { chance } = KNOCKDOWN
  let odds = 0
  if (by === 'scrap') odds = chance.scrapWin
  else if (by === 'jab') odds = now - lastJabAt <= KNOCKDOWN.againWithin ? chance.jabAgain : chance.jab
  else if (by === 'bump') odds = tier >= 3 ? chance.sprint : tier === 2 ? chance.run : 0
  // Tough ones keep their feet against a shove (they square up instead).
  if (temper === 'tough' && by === 'bump') odds = 0
  return odds >= 1 || hash(`${id}:${by}:${salt}`) < odds
}

/** Starts a fall away from (fromX, fromZ). `side` is the hand they push up with (±1). */
export function startKnockdown(now, x, z, fromX, fromZ) {
  let dx = x - fromX, dz = z - fromZ
  const d = Math.hypot(dx, dz)
  if (d < 1e-4) { dx = 0; dz = 1 } else { dx /= d; dz /= d }
  return { start: now, dirX: dx, dirZ: dz, side: hash(`${x.toFixed(2)}:${z.toFixed(2)}:${now.toFixed(2)}`) < 0.5 ? -1 : 1 }
}

export function knockdownEnds(knockdown) {
  return knockdown.start + KNOCKDOWN.stagger + KNOCKDOWN.fall + KNOCKDOWN.down + KNOCKDOWN.rise
}

const clamp01 = (u) => (u < 0 ? 0 : u > 1 ? 1 : u)
const EASE = {
  linear: (u) => u,
  in: (u) => u * u,                         // gravity: slow to start
  out: (u) => 1 - (1 - u) * (1 - u),        // a push that settles
  inOut: (u) => u * u * (3 - 2 * u),
}
const lerp = (a, b, u) => a + (b - a) * u

/*
 * The body through a knockdown, key by key (seconds from the hit). Every
 * value is relative to standing hip height, so it fits anyone:
 *   hip    pelvis height (1 standing, `floor` sat or lying)
 *   tilt   trunk back from upright about the hips (negative leans forward)
 *   arch   spine bend (+ back, − curled), nod the head (+ chin up)
 *   feet   [left, right] as [forward, up] from under the hips
 *   hands  [left, right] as [out, up, forward] from the hips on the ground
 *          frame, with `grip` how much they reach for it (0 leaves the arm
 *          to the clip, 1 puts the hand there); `plant` the same for the feet
 *   roll   onto the pushing side, for the sit-up
 * The ease on a key shapes the run into it.
 */
const { stagger: S, fall: F, down: D, rise: R } = KNOCKDOWN
const L = S + F
const KEYS = [
  { t: 0, hip: 1, tilt: 0, arch: 0, nod: 0, roll: 0, feet: [[0, 0], [0, 0]], hands: [[0.2, 0.95, 0], [0.2, 0.95, 0]], grip: 0, plant: 0 },
  // The hit: head and chest snap back, arms fly up, a foot goes back to catch it.
  { t: 0.12, ease: 'out', hip: 0.97, tilt: 0.14, arch: 0.32, nod: 0.4, roll: 0, feet: [[-0.2, 0.06], [0.04, 0]], hands: [[0.35, 1.35, 0.32], [0.38, 1.3, 0.28]], grip: 1, plant: 1 },
  // Stumbling back, still on the feet, the arms out for balance.
  { t: S, ease: 'inOut', hip: 0.86, tilt: 0.28, arch: 0.12, nod: 0.15, roll: 0, feet: [[-0.06, 0], [-0.26, 0.05]], hands: [[0.5, 1.05, 0.12], [0.52, 1.0, 0.1]], grip: 1, plant: 1 },
  // The knees go: down onto the backside, chin tucked, hands reaching back to break it.
  { t: S + F * 0.62, ease: 'in', hip: 0.3, tilt: 0.62, arch: -0.12, nod: -0.35, roll: 0, feet: [[0.55, 0.02], [0.5, 0.03]], hands: [[0.32, 0.04, -0.3], [0.34, 0.04, -0.28]], grip: 1, plant: 1 },
  // The back hits the pavement.
  { t: L, ease: 'in', hip: KNOCKDOWN.floor, tilt: KNOCKDOWN.flat, arch: 0, nod: 0.05, roll: 0, feet: [[0.8, 0.12], [0.74, 0.16]], hands: [[0.62, 0.03, -0.42], [0.6, 0.03, -0.36]], grip: 1, plant: 1 },
  // What is left of the momentum swings the legs up...
  { t: L + 0.14, ease: 'out', hip: KNOCKDOWN.floor, tilt: KNOCKDOWN.flat, arch: 0.04, nod: 0, roll: 0, feet: [[0.72, 0.34], [0.62, 0.42]], hands: [[0.66, 0.03, -0.44], [0.64, 0.03, -0.4]], grip: 1, plant: 1 },
  // ...and they flop: one leg out, a knee up, a hand to the head.
  { t: L + 0.45, ease: 'inOut', hip: KNOCKDOWN.floor, tilt: KNOCKDOWN.flat, arch: 0, nod: 0.08, roll: 0, feet: [[0.9, 0.04], [0.5, 0.04]], hands: [[0.66, 0.03, -0.5], [0.12, 0.28, -0.72]], grip: 1, plant: 1 },
  { t: L + D, ease: 'linear', hip: KNOCKDOWN.floor, tilt: KNOCKDOWN.flat, arch: 0, nod: 0.18, roll: 0, feet: [[0.88, 0.04], [0.48, 0.04]], hands: [[0.64, 0.03, -0.48], [0.14, 0.3, -0.7]], grip: 1, plant: 1 },
  // Up on an elbow, turning onto the pushing side.
  { t: L + D + R * 0.24, ease: 'inOut', hip: KNOCKDOWN.floor, tilt: 1.12, arch: -0.1, nod: -0.1, roll: 0.35, feet: [[0.7, 0.03], [0.46, 0.03]], hands: [[0.3, 0.03, -0.24], [0.34, 0.03, -0.3]], grip: 1, plant: 1 },
  // Sat up on both hands, knees up.
  { t: L + D + R * 0.46, ease: 'inOut', hip: KNOCKDOWN.floor, tilt: 0.42, arch: -0.2, nod: -0.05, roll: 0.15, feet: [[0.46, 0.02], [0.34, 0.02]], hands: [[0.26, 0.03, -0.16], [0.28, 0.03, -0.18]], grip: 1, plant: 1 },
  // Feet under, weight over them, one hand down in front to push off.
  { t: L + D + R * 0.7, ease: 'inOut', hip: 0.44, tilt: -0.38, arch: -0.22, nod: 0.1, roll: 0.05, feet: [[0.1, 0], [0.14, 0]], hands: [[0.3, 0.03, 0.42], [0.22, 0.5, 0.36]], grip: 1, plant: 1 },
  // A push up; the arms come down.
  { t: L + D + R * 0.9, ease: 'out', hip: 0.96, tilt: -0.08, arch: 0, nod: 0, roll: 0, feet: [[0.02, 0], [0.04, 0]], hands: [[0.24, 0.92, 0.04], [0.24, 0.92, 0.04]], grip: 0.3, plant: 0.5 },
  { t: L + D + R, ease: 'inOut', hip: 1, tilt: 0, arch: 0, nod: 0, roll: 0, feet: [[0, 0], [0, 0]], hands: [[0.2, 0.95, 0], [0.2, 0.95, 0]], grip: 0, plant: 0 },
]

function blend(a, b, u) {
  if (Array.isArray(a)) return a.map((value, i) => blend(value, b[i], u))
  return lerp(a, b, u)
}

/**
 * The pose at `now`: `phase` (standing, stagger, fall, down, rise, done),
 * `slide` (metres along the fall), `turn` (0..1, squared up to where the
 * hit came from), `side` (the pushing hand), and the key values above.
 */
export function knockdownPose(knockdown, now) {
  const t = now - knockdown.start
  const side = knockdown.side || 1
  const end = L + D + R
  if (!(t >= 0) || t >= end) {
    const rest = { ...KEYS[0], phase: t >= end ? 'done' : 'standing', slide: t >= end ? KNOCKDOWN.slide : 0, turn: 0, side }
    delete rest.t; delete rest.ease
    return rest
  }
  let i = 1
  while (i < KEYS.length - 1 && KEYS[i].t <= t) i++
  const from = KEYS[i - 1], to = KEYS[i]
  const u = EASE[to.ease || 'inOut'](clamp01((t - from.t) / (to.t - from.t)))
  const pose = {}
  for (const key of ['hip', 'tilt', 'arch', 'nod', 'roll', 'feet', 'hands', 'grip', 'plant']) pose[key] = blend(from[key], to[key], u)
  pose.phase = t < S ? 'stagger' : t < L ? 'fall' : t < L + D ? 'down' : 'rise'
  // A bumper takes the feet off the pavement. The arc and shoulder roll
  // both settle exactly on the existing landing beat, before the rebound.
  if (knockdown.lift && t < L) {
    const u = t / L
    pose.lift = knockdown.lift * 4 * u * (1 - u)
    pose.roll += pose.lift * 0.85
    pose.tilt += pose.lift * 0.55
  }
  // The hit carries them back: fast off the punch, slowing as the feet drag.
  pose.slide = KNOCKDOWN.slide * EASE.out(clamp01(t / (L + 0.1)))
  // Square up to the hit in the first instant; turn back to the street as they stand.
  pose.turn = Math.min(EASE.out(clamp01(t / 0.12)), 1 - EASE.inOut(clamp01((t - (end - 0.35)) / 0.35)))
  pose.side = side
  // Physics on top of the keys: the rebound off the pavement, breath while
  // lying there, and a wobble finding balance on the way up.
  if (t >= L && t < L + 0.5) {
    const k = t - L
    pose.tilt -= KNOCKDOWN.bounce * Math.exp(-9 * k) * Math.abs(Math.sin(k * 22))
    pose.hip += KNOCKDOWN.floor * 0.25 * Math.exp(-11 * k) * Math.abs(Math.sin(k * 22))
  }
  if (t >= L + 0.45 && t < L + D) pose.arch += 0.035 * Math.sin((t - L) * Math.PI * 2 / 1.05)
  if (t >= L + D + R * 0.9) {
    const k = t - (L + D + R * 0.9)
    pose.tilt += 0.05 * Math.exp(-7 * k) * Math.sin(k * 14)
  }
  return pose
}

/** What a fallen person says (scrap-style lines, by person). */
export const KNOCKDOWN_LINES = ['Yo! Really?', 'Watch it, man!', 'Okay. Ow.', 'Are you serious right now?', 'Sidewalk’s not a rink, bro.', 'I’m calling your mother.']

export function knockdownLine(id, salt = 0) {
  return KNOCKDOWN_LINES[Math.floor(hash(`${id}:down:${salt}`) * KNOCKDOWN_LINES.length)]
}
