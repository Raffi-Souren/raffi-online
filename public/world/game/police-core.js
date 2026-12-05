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

/** The fine for an arrest at `tier`, never more than you have. */
export function arrestFine(tier, cash) {
  const fine = POLICE.fine.base + POLICE.fine.perTier * Math.max(1, Math.floor(Number(tier) || 0))
  return Math.max(0, Math.min(Math.floor(Number(cash) || 0), fine))
}
