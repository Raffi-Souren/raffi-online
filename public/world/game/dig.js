/**
 * RAFFI WORLD — B-Side Records and the crate you fill there (rules in
 * dig-core.js, the shop itself in gen/b-side.js).
 */
import { state, data } from '../engine/state.js'
import { interiorById } from './interiors.js'
import { pressingAt } from './pressing-core.js'
import { PARTS } from './dig-core.js'
import { loadSleeves } from './dig-kit.js'

let deps = null

/** `facts()`: { small, done, parts } — a phone, the job finished, the part indexes in hand right now. */
export function initDig(options) { deps = options }

export async function enterShop() {
  const shop = interiorById('b-side')?.shop
  if (!shop) return
  const { small, night } = deps.facts()
  shop.dress({ night, parts: partsInHand() })
  if (shop.painted) return
  // A record with no picture of its front wears the sleeve Bea lettered for it.
  const drawn = await loadSleeves().catch(() => null)
  shop.print({
    small,
    titles: PARTS.map((_, i) => pressingAt(i).title),
    records: data.crate.jackets.map(({ title, by }) => ({ title, artist: by || 'The Regulars' })),
    fronts: data.crate.records.map(({ id, front }) => (front ? `assets/records/${id}.webp` : drawn?.(id))),
  })
}

/** Every part once the song is back together, else the ones this job has found. */
export function partsInHand() {
  const { done, parts } = deps.facts()
  return done ? PARTS.map((_, i) => i) : parts
}

export function shopSpotContext() {
  if (state.interior?.id !== 'b-side' || state.mode !== 'foot') return null
  const spot = state.interior.spots.find((s) => Math.hypot(s.x - state.player.x, s.z - state.player.z) <= s.radius)
  return spot ? { ...spot, kind: 'b-side', key: 'E', target: spot.id } : null
}
