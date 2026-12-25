/**
 * RAFFI WORLD — the police. Pure rules, no DOM.
 *
 * What you do on the street adds Heat; Heat sets how many patrols come
 * (data/npcs.json `pursuers`, tiers 1–5 on the HUD's HEAT boxes). A patrol
 * only puts the cuffs on once you have stopped, or slowed to a crawl beside
 * it, or on foot; flooring it away is how you lose them. An arrest is a fine
 * and a walk home: you are let out on foot, the job you were on is off, and
 * the Heat is gone. Nobody is hurt (WORLD-BIBLE §2).
 */

export const POLICE = {
  // Heat at which each tier starts: any Heat is tier 1, a patrol car comes at 3.
  tierAt: [0, 1, 15, 30, 50, 75],
  maxHeat: 100,
  crimes: {
    jab: 8,             // swinging at someone who did nothing
    scrapJab: 3,        // trading jabs in a scrap you started
    rammedPatrol: 10,   // driving into a patrol car
  },
  // You are only arrested when stopped, crawling, or on foot.
  arrestMaxSpeed: 3.2,
  // A patrol car pulled up and stopped near you: the officers get out, so it
  // reaches a car's length further than its intercept radius.
  parkedSpeed: 1.5,
  pulledUpReach: 2.6,
  // Boxed in where no car can pull up beside you: after `wait` seconds an
  // officer gets out of the nearest one, if it has stopped this near, and
  // comes over on foot. They give up `after` that long, or once you drive off.
  walkUp: { wait: 3.5, near: 26, speed: 3, after: 22, lost: 0.8 },
  fine: { base: 50, perTier: 50 },
  // Losing a tier lets the Heat fall to where that tier starts.
}

/** The HEAT tier (0–5) for a Heat value. */
export function heatTier(heat) {
  const h = Number(heat) || 0
  if (h <= 0) return 0
  let tier = 1
  for (let t = 2; t < POLICE.tierAt.length; t++) if (h >= POLICE.tierAt[t]) tier = t
  return tier
}

/** Where a tier's Heat starts (what is left after cooling off to it). */
export function heatForTier(tier) {
  const t = Math.max(0, Math.min(POLICE.tierAt.length - 1, Math.floor(Number(tier) || 0)))
  return POLICE.tierAt[t]
}

/**
 * Adds `heat` for something you did. Never lowers the tier a mission or a
 * chase already set; can raise it.
 * @returns {{ tier: number, heat: number, raised: boolean }}
 */
export function reportCrime(current, heat) {
  const tier = Math.max(0, Math.floor(Number(current?.tier) || 0))
  const next = Math.min(POLICE.maxHeat, Math.max(0, Number(current?.heat) || 0) + Math.max(0, Number(heat) || 0))
  const nextTier = Math.max(tier, heatTier(next), heat > 0 ? 1 : 0)
  return { tier: Math.min(5, nextTier), heat: next, raised: nextTier > tier }
}

/** Heat after cooling off from one tier to a lower one. */
export function cooledHeat(heat, tier) {
  return Math.min(Math.max(0, Number(heat) || 0), heatForTier(tier))
}

/**
 * Whether a patrol in reach can put the cuffs on: on foot always; in a car
 * only once it has stopped or is crawling.
 */
export function canBeArrested({ mode, speed }) {
  if (mode !== 'vehicle') return true
  return Math.abs(Number(speed) || 0) <= POLICE.arrestMaxSpeed
}

/**
 * How near a unit has to be to make the arrest: its intercept radius, or a
 * car's length more for a patrol car that has pulled up and stopped.
 */
export function arrestReach({ kind, interceptRadius, unitSpeed = 0 }) {
  const radius = Number(interceptRadius) || 0
  if (radius <= 0) return 0
  return kind === 'vehicle' && Math.abs(Number(unitSpeed) || 0) < POLICE.parkedSpeed ? radius + POLICE.pulledUpReach : radius
}

/** The car somebody should get out of, once you have sat stopped and out of reach for `waited` seconds. Null while there is still a chance to drive up. */
export function carToWalkFrom(cars, x, z, waited) {
  if (waited < POLICE.walkUp.wait) return null
  let best = null, nearest = POLICE.walkUp.near
  for (const car of cars) {
    const d = Math.hypot(car.x - x, car.z - z)
    if (car.wrecked || Math.abs(Number(car.speed) || 0) >= POLICE.parkedSpeed || d >= nearest) continue
    nearest = d; best = car
  }
  return best
}

/** The fine for an arrest at `tier`, never more than you have. */
export function arrestFine(tier, cash) {
  const fine = POLICE.fine.base + POLICE.fine.perTier * Math.max(1, Math.floor(Number(tier) || 0))
  return Math.max(0, Math.min(Math.floor(Number(cash) || 0), fine))
}

function hash(text) {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619) }
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15
  return (h >>> 0) / 4294967296
}

/*
 * What a patrol shouts: a megaphone line from the unit nearest you, shown
 * over it on the screen (game/police-callouts.js) for a moment. The line
 * fits what you are doing: driving gets PULL OVER, stopped in the car gets
 * ENGINE OFF, on foot gets STOP RIGHT THERE; a drone only says it is
 * watching. When they give up, a unit on its way out says so: lost you, or
 * let you go if it is right there. Dry, procedural, never mean (WORLD-BIBLE §6).
 */
export const CALLOUTS = {
  drive: ['PULL OVER!', 'PULL THE CAR OVER!', 'STOP THE CAR!', 'PULL OVER, NOW!', 'TO THE CURB!'],
  stopped: ['ENGINE OFF!', 'STAY IN THE CAR!', 'HANDS ON THE WHEEL!'],
  foot: ['STOP RIGHT THERE!', 'HOLD IT!', 'DON’T MOVE!', 'STAY WHERE YOU ARE!', 'HANDS WHERE I CAN SEE THEM!'],
  drone: ['YOU’RE ON CAMERA.', 'STAY IN VIEW.', 'WE SEE YOU.'],
  wrecked: ['SHE’S DONE. SEND A TOW.', 'I’M OUT. WE’RE ALL FINE.', 'THAT WAS A NEW CAR.', 'THERE GOES MY COFFEE.'],
  lost: ['WE LOST THEM.', 'NO SIGN OF THEM.', 'LOST VISUAL.'],
  // Called off with you right there (a repaint, the Heat let go).
  off: ['CALLING IT OFF.', 'STAND DOWN.', 'OKAY. MOVE ALONG.'],
}

export const CALLOUT = {
  reach: 48,          // metres a patrol's megaphone carries
  droneReach: 36,     // a drone's little speaker
  lostReach: 90,      // how near a unit giving up has to be for you to hear it
  lostFrom: 25,       // nearer than this they haven't lost you, they've let you go
  gap: [3.4, 6.2],    // seconds between shouts
  life: 1.9,          // seconds a line stays up
}

/** What you are doing, as far as the shout goes: 'drive' | 'stopped' | 'foot' | 'drone'. */
export function calloutSituation({ speaker, mode, speed }) {
  if (speaker === 'drone') return 'drone'
  if (mode !== 'vehicle') return 'foot'
  return canBeArrested({ mode, speed }) ? 'stopped' : 'drive'
}

/** A line for the situation, never the same one twice running. */
export function pickCallout(situation, salt = 0, last = null) {
  const lines = CALLOUTS[situation] || []
  if (!lines.length) return null
  let i = Math.floor(hash(`${situation}:${salt}`) * lines.length)
  if (lines[i] === last && lines.length > 1) i = (i + 1) % lines.length
  return lines[i]
}

/** Seconds until the next shout. */
export function calloutGap(salt = 0) {
  const [lo, hi] = CALLOUT.gap
  return lo + (hi - lo) * hash(`gap:${salt}`)
}

/**
 * Who shouts: the nearest unit in reach that is still after you, a car or an
 * officer before a drone. `units`: [{ kind, x, z, leaving }].
 */
export function pickSpeaker(units, px, pz) {
  let best = null, bestScore = Infinity
  for (const unit of units) {
    if (!unit || unit.leaving) continue
    const d = Math.hypot(unit.x - px, unit.z - pz)
    if (d > (unit.kind === 'drone' ? CALLOUT.droneReach : CALLOUT.reach)) continue
    const score = d + (unit.kind === 'drone' ? 30 : 0)
    if (score < bestScore) { bestScore = score; best = unit }
  }
  return best
}

/** Show the next pip filling without misreporting the current pursuit tier. */
export function nextHeatFill(tier, heat) {
  if (!(tier > 0 && tier < POLICE.tierAt.length - 1)) return 0
  const start = POLICE.tierAt[tier], end = POLICE.tierAt[tier + 1]
  return Math.max(0, Math.min(1, ((heat || 0) - start) / (end - start)))
}

/** Hard rams and two distinct pieces of street furniture in quick
 * succession draw attention. A wall or a sustained rub earns no Heat. */
export function impactHeat(previous, now, { speed, car, prop }) {
  const next = { ...previous, heat: 0 }
  if (speed < 6) return next
  if (car) {
    if (now >= (previous?.ramAt ?? -Infinity) + 1.5) {
      next.ramAt = now
      next.heat = 6
    }
  } else if (prop && prop !== previous?.prop) {
    next.prop = prop
    next.propAt = now
    const gap = now - (previous?.propAt ?? -Infinity)
    if (gap >= .15 && gap <= 5) next.heat = 4
  }
  return next
}
