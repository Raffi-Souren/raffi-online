/**
 * RAFFI WORLD — the rules of the five relays that end the blackout. Pure: no
 * DOM, no sound, no clock of their own. Each relay is a plain object that a
 * 60 Hz step moves on, and a few verbs the player has. Harder with `level`,
 * how many districts are already back (0 to 4). A miss never ends the job: it
 * costs time, says why in `event`, and hands the controls straight back.
 *
 * Every state has `phase` ('done' at the end), `ticks` in that phase,
 * `mistakes`, and `gentle`, the slower option, which can still be a clean win.
 */
const TICK = 1 / 60
const TAU = Math.PI * 2
const clamp = (value, low, high) => Math.max(low, Math.min(high, value))
const at = (list, level) => list[clamp(level | 0, 0, list.length - 1)]

/** Small seeded generator, so a night can be told again exactly. */
export function dice(seed) {
  let a = (seed >>> 0) + 0x6d2b79f5
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), a | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const relayQuality = (state) => (state.mistakes ? 'steady' : 'clean')

// ------------------------------------------------- Downtown: the tangle ---

/** What the board feeds, in the order a city comes back: people first, signs last. */
export const LOADS = ['Hospital', 'Signals', 'Lifts', 'Lamps', 'Signs']
const CABLES = [3, 4, 4, 5, 5]
const CROSSINGS = [[3, 5], [5, 8], [6, 10], [9, 15], [11, 17]]
const BOARD_SECONDS = [34, 32, 31, 30, 29]
const POP_TICKS = 34
const TRIP_TICKS = 66
export const CABLE_SAMPLES = 54

/** A smooth cable through its bends, as [x, y] samples in a unit square: socket at y 0, plug at y 1. */
function lay(points) {
  const last = points.length - 1
  // It leaves its socket and enters its plug straight, and bends like rubber in between.
  const lean = points.map((_, k) => {
    const before = points[Math.max(0, k - 1)], after = points[Math.min(last, k + 1)]
    return [k < 2 || k > last - 2 ? 0 : (after[0] - before[0]) / 2, (after[1] - before[1]) / 2]
  })
  return Array.from({ length: CABLE_SAMPLES + 1 }, (_, i) => {
    const u = (i / CABLE_SAMPLES) * last, k = Math.min(last - 1, Math.floor(u)), t = u - k
    const near = (1 + 2 * t) * (1 - t) ** 2, far = t * t * (3 - 2 * t), out = t * (1 - t) ** 2, into = t * t * (t - 1)
    return [0, 1].map((axis) => near * points[k][axis] + out * lean[k][axis] + far * points[k + 1][axis] + into * lean[k + 1][axis])
  })
}

function cross(a, b, c, d) {
  const rx = b[0] - a[0], ry = b[1] - a[1], sx = d[0] - c[0], sy = d[1] - c[1]
  const area = rx * sy - ry * sx
  if (!area) return null
  const u = ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / area
  const v = ((c[0] - a[0]) * ry - (c[1] - a[1]) * rx) / area
  return u >= 0 && u < 1 && v >= 0 && v < 1 ? { u, v } : null
}

/** How sharply two directions cross in degrees, 0 to 90, on a board `tall` times as high as it is wide. */
function slant(a, b, c, d, tall) {
  const p = Math.atan2((b[1] - a[1]) * tall, b[0] - a[0]), q = Math.atan2((d[1] - c[1]) * tall, d[0] - c[0])
  const angle = Math.abs(p - q) % Math.PI * 180 / Math.PI
  return Math.min(angle, 180 - angle)
}

/** Every place two cables (or one with itself) cross: { a, b, at, along: [index on a, index on b], slant }. */
export function crossings(cables) {
  const found = []
  for (let a = 0; a < cables.length; a++) for (let b = a; b < cables.length; b++) {
    const p = cables[a], q = cables[b]
    for (let i = 0; i < p.length - 1; i++) for (let j = a === b ? i + 3 : 0; j < q.length - 1; j++) {
      // Two pieces this far apart can't touch.
      if (Math.abs(p[i][0] - q[j][0]) > 0.12 || Math.abs(p[i][1] - q[j][1]) > 0.12) continue
      const hit = cross(p[i], p[i + 1], q[j], q[j + 1])
      if (!hit) continue
      found.push({
        a, b, along: [i + hit.u, j + hit.v],
        at: [p[i][0] + (p[i + 1][0] - p[i][0]) * hit.u, p[i][1] + (p[i + 1][1] - p[i][1]) * hit.u],
        // The worse of the two shapes a screen gives it: wide and squat, or a phone held up.
        slant: Math.min(slant(p[i], p[i + 1], q[j], q[j + 1], 0.62), slant(p[i], p[i + 1], q[j], q[j + 1], 1.45)),
      })
    }
  }
  return found
}

/**
 * How hard a tangle is on the eye, 0 for fair: cables that graze instead of
 * crossing, crossings on top of each other, a loop, or one cable lying along another.
 */
export function eyestrain(cables, found = crossings(cables)) {
  let strain = 0
  for (const one of found) {
    // A cable that loops over itself is a puzzle about drawing, not about following.
    if (one.slant < 24 || one.a === one.b) strain += 3
    if (one.at[1] < 0.075 || one.at[1] > 0.925) strain += 3
  }
  for (let i = 0; i < found.length; i++) for (let j = i + 1; j < found.length; j++) {
    if (Math.hypot(found[i].at[0] - found[j].at[0], found[i].at[1] - found[j].at[1]) < 0.045) strain += 2
  }
  for (const cable of cables) for (const [x, y] of cable) if (x < 0.02 || x > 0.98 || y < -0.001 || y > 1.001) strain += 1
  for (let a = 0; a < cables.length; a++) for (let b = a + 1; b < cables.length; b++) {
    for (let i = 3; i < CABLE_SAMPLES - 3; i += 2) for (let j = 3; j < CABLE_SAMPLES - 3; j += 2) {
      const p = cables[a], q = cables[b]
      if (Math.abs(p[i][0] - q[j][0]) > 0.032 || Math.abs(p[i][1] - q[j][1]) > 0.032) continue
      if (slant(p[i], p[i + 1], q[j], q[j + 1], 1) < 20) strain += 1
    }
  }
  return strain
}

/** Which slot each cable's plug hangs in. Never an order that sweeping along the row, or hammering one plug, gets right. */
function slots(count, roll) {
  for (;;) {
    const order = Array.from({ length: count }, (_, i) => i)
    for (let i = count - 1; i > 0; i--) { const j = Math.floor(roll() * (i + 1)); [order[i], order[j]] = [order[j], order[i]] }
    if (order[0] !== 0 && !order.every((slot, i) => slot === count - 1 - i)) return order
  }
}

/**
 * A tangle nobody has to squint at: { order, cables, crossings, strain }.
 * Thrown down at random, then combed: one cable at a time is laid again, and
 * stays where it is easier on the eye.
 */
export function createTangle(level, seed) {
  const roll = dice(seed * 31 + level)
  const count = at(CABLES, level), [few, many] = at(CROSSINGS, level)
  const bends = level < 2 ? 2 : 3
  const order = slots(count, roll)
  const throwDown = (i) => {
    const top = (i + 0.5) / count, bottom = (order[i] + 0.5) / count
    const points = [[top, 0], [top, 0.09]]
    let x = top
    for (let k = 0; k < bends; k++) {
      // Each bend swings well across the board, so cables cross instead of keeping company.
      let next
      do next = 0.07 + roll() * 0.86; while (Math.abs(next - x) < 0.18)
      x = next
      points.push([x, 0.2 + (0.6 * (k + 0.5)) / bends + (roll() - 0.5) * (0.42 / bends)])
    }
    points.push([bottom, 0.91], [bottom, 1])
    return lay(points)
  }
  const judge = (cables) => {
    const found = crossings(cables)
    return { order, cables, crossings: found, strain: eyestrain(cables, found) + 2 * Math.max(0, few - found.length, found.length - many) }
  }
  let best = judge(order.map((slot, i) => throwDown(i)))
  for (let turn = 0; best.strain && turn < 400; turn++) {
    const i = turn % count
    const tried = judge(best.cables.map((cable, k) => (k === i ? throwDown(i) : cable)))
    if (tried.strain <= best.strain) best = tried
  }
  return best
}

export function createPatchbay(level = 0, seed = 1) {
  const tangle = createTangle(level, seed)
  return {
    level, seed, ...tangle, count: tangle.order.length,
    phase: 'trace', ticks: 0, next: 0, heat: 0, mistakes: 0, gentle: false, event: null,
  }
}

/** Which cable hangs in a slot. */
export const cableAt = (bay, slot) => bay.order.indexOf(slot)

/** Pushes the plug in `slot` onto the live bar. */
export function seatPlug(bay, slot) {
  if (bay.phase !== 'trace') return bay
  const cable = cableAt(bay, slot)
  if (cable < 0 || cable < bay.next) return bay
  if (cable === bay.next) {
    const next = bay.next + 1
    return { ...bay, next, heat: Math.max(0, bay.heat - 0.16), ticks: 0, phase: next === bay.count ? 'done' : 'trace', event: { type: 'seated', cable } }
  }
  const heat = bay.heat + 0.24
  return { ...bay, heat, mistakes: bay.mistakes + 1, ticks: 0, phase: 'pop', event: { type: 'wrong', cable, wanted: bay.next } }
}

/** Shaking a cable shows where it goes. It is help, so it is no longer a clean job. */
export function shakeCable(bay) {
  if (bay.phase !== 'trace') return bay
  return { ...bay, heat: Math.min(0.94, bay.heat + 0.08), mistakes: bay.mistakes + 1, event: { type: 'shake', cable: bay.next } }
}

export function stepPatchbay(bay) {
  const ticks = bay.ticks + 1
  if (bay.phase === 'done') return { ...bay, ticks }
  if (bay.phase === 'trip') return ticks < TRIP_TICKS ? { ...bay, ticks, heat: Math.max(0, bay.heat - 1 / TRIP_TICKS) } : { ...bay, ticks: 0, phase: 'trace', heat: 0 }
  if (bay.phase === 'pop' && ticks < POP_TICKS) return { ...bay, ticks }
  const heat = bay.heat + TICK / (at(BOARD_SECONDS, bay.level) * (bay.gentle ? 2.4 : 1))
  // Too hot: the board drops everything. The cables have not moved, so what you traced still holds.
  if (heat >= 1) return { ...bay, heat: 1, ticks: 0, next: 0, phase: 'trip', mistakes: bay.mistakes + 1, event: { type: 'trip' } }
  return { ...bay, heat, ticks, phase: 'trace' }
}

// ------------------------------------------------------ Yards: the lift ---

/** A side-on pier, in the drawing's 600-wide units: the trolley at the top, the pad's deck below. */
export const TROLLEY = { x: 300, y: 40 }
export const PAD_Y = 396
/** The tank swings slow and heavy; the bushings are light, and the wind finds them. */
export const PIECES = [
  { id: 'tank', name: 'Transformer', height: 96, sail: 0.75 },
  { id: 'bushings', name: 'Bushings', height: 74, sail: 1.25, sits: 96 },
]
const GRAVITY = 520
const TOP = 104
const LOWER = 128
const WINCH = 330
const SETTLE_TICKS = 40
const PAD = { reach: [46, 58, 70, 80, 90], period: [7.4, 6.8, 6.2, 5.7, 5.2] }
const WIND = [38, 58, 78, 96, 114]
export const GRIP = [36, 33, 30, 27, 25]
const TRUE = 0.6

/** The gusts, -1 to 1: one long breath, one short one, and now and then both at once. */
export function gust(lift) {
  const t = lift.air
  return clamp(0.62 * Math.sin(1.55 * t + lift.breath[0]) + 0.3 * Math.sin(2.6 * t + lift.breath[1]) + 0.3 * Math.sin(0.43 * t + lift.breath[2]), -1, 1)
}

/** Where everything is now: the pad, the hook, the load's base and how far apart they are. */
export function liftPose(lift) {
  const period = at(PAD.period, lift.level)
  const pad = 300 + at(PAD.reach, lift.level) * Math.sin(TAU * lift.sea / period + lift.breath[3])
  const deck = PAD_Y + 4 * Math.sin(TAU * lift.sea / 3.9)
  const piece = PIECES[Math.min(lift.piece, PIECES.length - 1)]
  const rest = deck - (piece.sits || 0)
  const hook = { x: TROLLEY.x + lift.length * Math.sin(lift.angle), y: TROLLEY.y + lift.length * Math.cos(lift.angle) }
  return { pad, deck, rest, hook, base: hook.y + piece.height + 26, offset: hook.x - pad, tilt: -lift.angle * 14 }
}

export function createLift(level = 0, seed = 1) {
  // Skip a night where simply holding the lever down happens to land it.
  for (let offset = 0; ; offset++) {
    const lift = rig(level, (seed >>> 0) + offset)
    if (offset > 60 || !nods(lift)) return lift
  }
}

function rig(level, seed) {
  const roll = dice(seed * 17 + level)
  const breath = [roll() * TAU, roll() * TAU, roll() * TAU, roll() * TAU]
  return hang({ level, seed, breath, air: 0, sea: 0, piece: 0, mistakes: 0, tries: 0, gentle: false, phase: 'hang', ticks: 0, lowering: false, event: null }, roll() < 0.5 ? -1 : 1)
}

/** The next piece, up under the trolley and already on the move. */
function hang(lift, side) {
  return { ...lift, phase: 'hang', ticks: 0, length: TOP, angle: side * 0.34, spin: 0, lowering: false, tries: 0 }
}

function nods(lift) {
  for (const beat of [Infinity, 24, 12]) {
    let state = lift
    for (let i = 0; i < 1200 && !state.mistakes && state.phase !== 'done'; i++) state = stepLift(holdLift(state, i % beat < beat / 2 || beat === Infinity))
    if (!state.mistakes) return true
  }
  return false
}

/** Holding the lever pays out cable; letting go holds the load where it hangs. */
export function holdLift(lift, down) {
  return lift.lowering === down ? lift : { ...lift, lowering: down }
}

export function stepLift(lift) {
  if (lift.phase === 'done') return { ...lift, ticks: lift.ticks + 1 }
  const pace = lift.gentle ? 0.5 : 1
  const next = { ...lift, ticks: lift.ticks + 1, air: lift.air + TICK * pace, sea: lift.sea + TICK * pace }
  if (lift.phase === 'set') {
    if (next.ticks < SETTLE_TICKS) return next
    const piece = lift.piece + 1
    if (piece === PIECES.length) return { ...next, piece, ticks: 0, phase: 'done' }
    return hang({ ...next, piece }, Math.sin(lift.breath[1]) < 0 ? -1 : 1)
  }
  const { sail } = PIECES[lift.piece]
  // Every clip and the wind drops a little, so nobody is out here all night.
  const wind = at(WIND, lift.level) * sail * gust(next) * Math.max(0.5, 1 - lift.tries * 0.14) * (lift.gentle ? 0.6 : 1)
  const pull = lift.phase === 'clip' ? -WINCH : lift.lowering ? LOWER : 0
  const length = Math.max(TOP, lift.length + pull * TICK)
  const rate = (length - lift.length) / TICK
  // A pendulum on a cable that changes length: paying out slows the swing, winching in quickens it.
  const pushed = -(GRAVITY / length) * Math.sin(lift.angle) - (2 * rate / length) * lift.spin - 0.34 * lift.spin + (wind / length) * Math.cos(lift.angle)
  const spin = lift.spin + pushed * TICK * pace
  Object.assign(next, { length, spin, angle: clamp(lift.angle + spin * TICK * pace, -0.62, 0.62) })
  if (lift.phase === 'clip') return length <= TOP ? { ...next, phase: 'hang', ticks: 0 } : next
  const pose = liftPose(next)
  // A swell can lift the deck to a load that is only hanging there. Setting it down is your call.
  if (pose.base < pose.rest || !lift.lowering) return next
  const grip = at(GRIP, lift.level) * (lift.gentle ? 1.25 : 1)
  if (Math.abs(pose.offset) <= grip) {
    // On its edge, the guides still pull it square, but that is not a clean lift.
    const scraped = Math.abs(pose.offset) > grip * TRUE
    return { ...next, phase: 'set', ticks: 0, lowering: false, mistakes: lift.mistakes + (scraped ? 1 : 0), event: { type: 'set', piece: lift.piece, offset: pose.offset, scraped } }
  }
  return { ...next, phase: 'clip', ticks: 0, lowering: false, mistakes: lift.mistakes + 1, tries: lift.tries + 1, event: { type: 'clip', side: Math.sign(pose.offset), offset: pose.offset } }
}

// -------------------------------------------- Strip: joining the grid ---

/** The city's frequency, in hertz. The needle turns at the difference between this and yours. */
export const GRID = 60
const SPAN = 4
const HEAVY = [0.45, 0.5, 0.56, 0.62, 0.68]
const HUNT = [0, 0.04, 0.07, 0.1, 0.13]
/** How slow the needle must be (turns a second) and how near twelve (degrees) for the breaker to hold. */
export const HOLDS = { slip: [0.34, 0.3, 0.27, 0.24, 0.21], arc: [27, 23, 20, 17, 15] }
/** A breaker this size takes a tenth of a second to close, so you go just before twelve. */
export const CLOSING_TICKS = 6
const RECHARGE_TICKS = 72

export function createSync(level = 0, seed = 1) {
  const roll = dice(seed * 13 + level)
  // Where the pitch really matches is never the middle of the fader.
  const match = roll() < 0.5 ? 0.28 + roll() * 0.12 : 0.6 + roll() * 0.12
  const start = (level === 0 || roll() < 0.6 ? -1 : 1) * (0.85 + 0.12 * level)
  const fader = clamp(match + start / SPAN, 0.02, 0.98)
  return {
    level, seed, match, fader, slip: (fader - match) * SPAN, turn: 0.35 + roll() * 0.3, hunt: roll() * TAU, clock: 0,
    phase: 'run', ticks: 0, mistakes: 0, gentle: false, event: null,
  }
}

/** The incoming generator's frequency, as its meter reads. */
export const running = (sync) => GRID + sync.slip

/** How far from twelve, in degrees: under zero is before it, for a needle turning clockwise. */
export function pastTwelve(sync) {
  const turn = sync.turn - Math.floor(sync.turn)
  return (turn > 0.5 ? turn - 1 : turn) * 360
}

export function moveFader(sync, value) { return { ...sync, fader: clamp(value, 0, 1) } }

const holds = (sync) => {
  const ease = sync.gentle ? 1.6 : 1
  return { slip: at(HOLDS.slip, sync.level) * ease, arc: at(HOLDS.arc, sync.level) * ease }
}
export const syncHolds = holds

/** Throws the breaker. It is judged when the contacts meet, a tenth of a second on. */
export function closeBreaker(sync) {
  return sync.phase === 'run' ? { ...sync, phase: 'closing', ticks: 0 } : sync
}

export function stepSync(sync) {
  const ticks = sync.ticks + 1
  if (sync.phase === 'done') return { ...sync, ticks }
  const clock = sync.clock + TICK
  const target = (sync.fader - sync.match) * SPAN + (sync.gentle ? 0 : at(HUNT, sync.level) * Math.sin(clock * 1.15 + sync.hunt))
  // Tonnes of copper: it follows the throttle, but not at once.
  const slip = sync.slip + (target - sync.slip) * (TICK / at(HEAVY, sync.level))
  const next = { ...sync, ticks, clock, slip, turn: sync.turn + slip * TICK }
  if (sync.phase === 'charge') return ticks < RECHARGE_TICKS ? next : { ...next, phase: 'run', ticks: 0 }
  if (sync.phase !== 'closing' || ticks < CLOSING_TICKS) return next
  const { slip: slow, arc } = holds(sync)
  const off = pastTwelve(next)
  if (Math.abs(slip) <= slow && Math.abs(off) <= arc) {
    // Joined while running slow, the city has to turn you first. It holds, but it is not clean.
    const pushed = slip < 0
    return { ...next, slip: 0, turn: Math.round(next.turn), phase: 'done', ticks: 0, mistakes: sync.mistakes + (pushed ? 1 : 0), event: { type: 'joined', off, slip, pushed } }
  }
  const why = Math.abs(slip) > slow ? (slip > 0 ? 'fast' : 'slow') : 'early-late'
  return {
    ...next, phase: 'charge', ticks: 0, mistakes: sync.mistakes + 1,
    // Slammed together out of step, the rotor is dragged part of the way round.
    slip: slip * 0.55, turn: next.turn - (off / 360) * 0.45,
    event: { type: 'thrown-out', why, off, slip, clock: ((Math.round(off / 30) + 12) % 12) || 12 },
  }
}

// ------------------------------------------------- Bowl: the breakers ---

/** Metres. The ball is at the bottom of the bowl; the pole stands `far` away. */
export const KICK = { far: 9, ball: 0.11, side: 2.7, low: 1.2, high: 5.6 }
const HANDLES = [2, 3, 3, 3, 4]
const SWAY = [0, 0.3, 0.42, 0.52, 0.62]
const BREEZE = [0, 0, 1.1, 1.8, 2.5]
const CATCH = [0.52, 0.48, 0.45, 0.42, 0.4]
const LEAN = 3.4
const ROLL_BACK_TICKS = 26

export function createKick(level = 0, seed = 1) {
  const roll = dice(seed * 11 + level)
  const count = at(HANDLES, level)
  const side = roll() < 0.5 ? -1 : 1
  // Never two in a line, and none where an unaimed ball goes.
  const spots = count === 2 ? [[-1.35, 2.7], [1.3, 3.9]] : count === 3 ? [[-1.6, 2.8], [1.5, 3.3], [0.35, 4.75]] : [[-1.75, 2.5], [1.7, 3], [-0.75, 4.1], [0.95, 4.95]]
  return {
    level, seed, wind: side * at(BREEZE, level), clock: 0, aim: 0, rise: 0.12, lean: 0,
    handles: spots.map(([x, y], i) => ({ x: x * side, y, phase: roll() * TAU, pace: 1.7 + 0.35 * i + roll() * 0.3, thrown: false })),
    phase: 'aim', ticks: 0, ball: null, kicks: 0, misses: 0, mistakes: 0, gentle: false, event: null,
  }
}

/** Where a handle hangs at `clock`. Thrown ones stay put. */
export function handleAt(kick, handle, clock = kick.clock) {
  return { x: handle.x + (handle.thrown ? 0 : at(SWAY, kick.level) * (kick.gentle ? 0.5 : 1) * Math.sin(clock * handle.pace + handle.phase)), y: handle.y }
}

export const catchOf = (kick) => at(CATCH, kick.level) * (kick.gentle ? 1.25 : 1)

/** `aim` is -1 to 1 across the pole, `rise` 0 to 1 up it: where the ball would cross in still air. */
export function aimKick(kick, aim, rise) {
  return kick.phase === 'aim' ? { ...kick, aim: clamp(aim, -1, 1), rise: clamp(rise, 0, 1) } : kick
}

/** More weight flies higher and gets there sooner. */
export const flightOf = (rise) => 0.86 - 0.2 * rise

/** The ball `t` seconds after a still-air kick at (aim, rise), z towards the pole. */
export function arc(aim, rise, t) {
  const time = flightOf(rise), high = KICK.low + (KICK.high - KICK.low) * rise
  const up = (high - KICK.ball + 4.9 * time * time) / time
  return { x: (aim * KICK.side * t) / time, y: Math.max(KICK.ball, KICK.ball + up * t - 4.9 * t * t), z: (KICK.far * t) / time }
}

/** `curl` (-1 to 1) is what the foot put on it; leaning while it flies adds a bit more. */
export function strike(kick, curl = 0) {
  if (kick.phase !== 'aim') return kick
  return { ...kick, phase: 'fly', ticks: 0, kicks: kick.kicks + 1, ball: { aim: kick.aim, rise: kick.rise, curl: clamp(curl, -1, 1), push: 0, drift: 0, speed: 0 } }
}

export function leanKick(kick, lean) { return kick.lean === lean ? kick : { ...kick, lean: clamp(lean, -1, 1) } }

/** Where the ball is on screen terms: { x, y, z } in metres. A curled ball bows out and comes back. */
export function ballAt(kick) {
  if (!kick.ball) return { x: 0, y: KICK.ball, z: 0 }
  const t = Math.min(kick.ticks * TICK, flightOf(kick.ball.rise)), u = t / flightOf(kick.ball.rise)
  const spot = arc(kick.ball.aim, kick.ball.rise, t)
  return { ...spot, x: spot.x + kick.ball.drift - kick.ball.curl * 2.1 * u * (1 - u) }
}

export function stepKick(kick) {
  const next = { ...kick, ticks: kick.ticks + 1, clock: kick.clock + TICK }
  if (kick.phase === 'done') return next
  if (kick.phase === 'fly') {
    const breeze = kick.wind * (0.75 + 0.25 * Math.sin(next.clock * 0.9)) * (kick.gentle ? 0.6 : 1)
    const speed = kick.ball.speed + (breeze + kick.lean * LEAN) * TICK
    next.ball = { ...kick.ball, speed, drift: kick.ball.drift + speed * TICK }
    if (next.ticks * TICK < flightOf(kick.ball.rise)) return next
    const ball = ballAt(next), reach = catchOf(kick)
    const hit = kick.handles.findIndex((handle) => {
      const spot = handleAt(next, handle)
      return !handle.thrown && Math.abs(ball.x - spot.x) <= reach && Math.abs(ball.y - spot.y) <= reach
    })
    if (hit < 0) {
      const misses = kick.misses + 1
      const near = kick.handles.filter(({ thrown }) => !thrown).map((handle) => { const spot = handleAt(next, handle); return { dx: ball.x - spot.x, dy: ball.y - spot.y } })
        .sort((a, b) => Math.hypot(a.dx, a.dy) - Math.hypot(b.dx, b.dy))[0]
      // One stray ball is only finding your range.
      return { ...next, phase: 'back', ticks: 0, misses, mistakes: Math.max(0, misses - 1), event: { type: 'miss', ...near, why: Math.abs(near.dy) > reach && Math.abs(near.dy) >= Math.abs(near.dx) ? (near.dy > 0 ? 'over' : 'under') : near.dx > 0 ? 'right' : 'left' } }
    }
    const handles = kick.handles.map((handle, i) => (i === hit ? { ...handle, x: handleAt(next, handle).x, thrown: true } : handle))
    return { ...next, handles, ticks: 0, phase: handles.every(({ thrown }) => thrown) ? 'done' : 'back', event: { type: 'thrown', handle: hit } }
  }
  if (kick.phase === 'back' && next.ticks >= ROLL_BACK_TICKS) return { ...next, phase: 'aim', ticks: 0, ball: null }
  return next
}

// --------------------------------------------- Heights: the carrier ---

/** The sky is -1 to 1 both ways, up is positive. */
const BEAM = [0.5, 0.44, 0.39, 0.35, 0.31]
const DRIFT = [0.06, 0.12, 0.17, 0.22, 0.27]
const DRIFT_PACE = [0.5, 0.6, 0.7, 0.8, 0.9]
/** Seconds the song has to stay in the dish. */
export const HOLD_SECONDS = [2.2, 2.5, 2.8, 3.1, 3.4]
const SLEW = 1.35

export function createMast(level = 0, seed = 1) {
  const roll = dice(seed * 19 + level)
  const side = roll() < 0.5 ? -1 : 1
  const home = { x: side * (0.42 + roll() * 0.26), y: (roll() < 0.35 ? -1 : 1) * (0.28 + roll() * 0.3) }
  // Later on other people are on the air too. They are loud, and they are not the song.
  const others = Array.from({ length: level < 2 ? 0 : level < 4 ? 1 : 2 }, (_, i) => ({ x: -home.x * (0.8 + roll() * 0.3), y: (i ? home.y : -home.y) * (0.6 + roll() * 0.6), peak: 0.52 }))
  return {
    level, seed, home, others, aim: { x: 0, y: 0 }, push: { x: 0, y: 0 }, clock: 0, sway: [roll() * TAU, roll() * TAU], held: 0, best: 0, drops: 0, lost: 0,
    phase: 'seek', ticks: 0, mistakes: 0, gentle: false, event: null,
  }
}

/** Where the carrier is now. It wanders more once you have it. */
export function carrierAt(mast) {
  const reach = at(DRIFT, mast.level) * (mast.gentle ? 0.5 : 1), pace = at(DRIFT_PACE, mast.level)
  return {
    x: clamp(mast.home.x + reach * Math.sin(mast.clock * pace + mast.sway[0]), -0.92, 0.92),
    y: clamp(mast.home.y + reach * 0.8 * Math.sin(mast.clock * pace * 1.31 + mast.sway[1]), -0.92, 0.92),
  }
}

/** What the dish hears: `song` and `other`, 0 to 1 each. */
export function hears(mast) {
  const wide = at(BEAM, mast.level), spot = carrierAt(mast)
  const from = ({ x, y }) => Math.exp(-(((mast.aim.x - x) ** 2 + (mast.aim.y - y) ** 2) / wide ** 2))
  return { song: from(spot), other: Math.max(0, ...mast.others.map((other) => other.peak * from(other))) }
}

export const LOCK = 0.78

/** Which way the dish is being pushed, each axis -1 to 1. */
export function pushDish(mast, x, y) { return { ...mast, push: { x: clamp(x, -1, 1), y: clamp(y, -1, 1) } } }

export function stepMast(mast) {
  const ticks = mast.ticks + 1
  if (mast.phase === 'done') return { ...mast, ticks }
  const speed = SLEW * TICK
  const next = {
    ...mast, ticks, clock: mast.clock + TICK,
    aim: { x: clamp(mast.aim.x + mast.push.x * speed, -1, 1), y: clamp(mast.aim.y + mast.push.y * speed, -1, 1) },
  }
  const { song } = hears(next)
  const need = at(HOLD_SECONDS, mast.level)
  if (song >= LOCK) {
    next.held = mast.held + TICK
    // Remember the peak before the first tick of losing the carrier.
    next.best = Math.max(mast.best, next.held)
    next.lost = 0
    if (!mast.held) next.event = { type: 'found' }
    if (next.held + 1e-10 >= need) return { ...next, held: need, phase: 'done', ticks: 0, event: { type: 'locked' } }
    return next
  }
  next.lost = mast.held ? mast.lost + 1 : 0
  next.held = Math.max(0, mast.held - TICK * 0.6)
  // A quick correction is flying it. Letting it go for half a second is dropping it.
  if (next.lost === 30 && mast.best + 1e-10 >= 0.6) {
    const spot = carrierAt(next)
    const dx = spot.x - next.aim.x, dy = spot.y - next.aim.y
    Object.assign(next, { drops: mast.drops + 1, mistakes: mast.mistakes + 1, best: 0, event: { type: 'dropped', way: Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'up' : 'down' } })
    return next
  }
  if (!next.held) next.best = 0
  return next
}
