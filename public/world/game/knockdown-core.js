/**
 * RAFFI WORLD — people going down. Pure rules, no DOM.
 *
 * A hard shove (a sprint into someone, sometimes a run), a jab, or the jab
 * that ends a scrap can put a pedestrian on the ground: they tip over away
 * from you, land with a little bounce, lie there a beat, and get back up
 * (then keep their distance). Nobody is hurt and nobody stays down.
 */

export const KNOCKDOWN = {
  fall: 0.42,      // seconds tipping over
  down: 1.5,       // seconds on the ground
  rise: 0.8,       // seconds getting back up
  tilt: 1.42,      // radians from upright when flat (a touch short of 90°)
  slide: 0.4,      // metres the feet skid along the shove while falling
  bounce: 0.08,    // radians of bounce on landing
  lift: 0.13,      // metres the body is raised when flat, so the back sits on the pavement
  // Chances by what happened (deterministic per person and moment).
  chance: { jab: 0.5, jabAgain: 1, run: 0.2, sprint: 0.6, scrapWin: 1 },
  againWithin: 6,  // a second jab within this many seconds always lands them
  // A jab already costs Heat where it lands; an accidental shove never does (WORLD-BIBLE §2).
  heat: { jab: 0, shove: 0 },
}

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

/** Starts a fall away from (fromX, fromZ). */
export function startKnockdown(now, x, z, fromX, fromZ) {
  let dx = x - fromX, dz = z - fromZ
  const d = Math.hypot(dx, dz)
  if (d < 1e-4) { dx = 0; dz = 1 } else { dx /= d; dz /= d }
  return { start: now, dirX: dx, dirZ: dz }
}

export function knockdownEnds(knockdown) {
  return knockdown.start + KNOCKDOWN.fall + KNOCKDOWN.down + KNOCKDOWN.rise
}

/**
 * The pose at `now`: `tilt` (radians toward the fall direction), `slide`
 * (metres along it), `lift` (metres up), and the `phase`.
 */
export function knockdownPose(knockdown, now) {
  const { fall, down, rise, tilt, slide, bounce, lift } = KNOCKDOWN
  const t = now - knockdown.start
  if (!(t >= 0)) return { phase: 'standing', tilt: 0, slide: 0, lift: 0 }
  if (t < fall) {
    // Gravity: slow to start, fast at the end.
    const u = t / fall, eased = u * u
    return { phase: 'fall', tilt: tilt * eased, slide: slide * Math.sin(u * Math.PI / 2), lift: lift * Math.sin(tilt * eased) }
  }
  if (t < fall + down) {
    const u = (t - fall) / down
    // A small bounce off the pavement in the first fifth, then still.
    const settle = u < 0.2 ? Math.sin(u / 0.2 * Math.PI) * bounce * (1 - u / 0.2) : 0
    return { phase: 'down', tilt: tilt - settle, slide, lift }
  }
  if (t < fall + down + rise) {
    // Getting up: quick at first, easing into standing.
    const u = (t - fall - down) / rise, eased = 1 - (1 - u) * (1 - u) * (1 - u)
    return { phase: 'rise', tilt: tilt * (1 - eased), slide, lift: lift * (1 - eased) }
  }
  return { phase: 'done', tilt: 0, slide, lift: 0 }
}

/** What a fallen person says (scrap-style lines, by person). */
export const KNOCKDOWN_LINES = ['Yo! Really?', 'Watch it, man!', 'Okay. Ow.', 'Are you serious right now?', 'Sidewalk’s not a rink, bro.', 'I’m calling your mother.']

export function knockdownLine(id, salt = 0) {
  return KNOCKDOWN_LINES[Math.floor(hash(`${id}:down:${salt}`) * KNOCKDOWN_LINES.length)]
}
