/**
 * The block across from B-Side, pure rules: when it is open, what Crate Dig
 * changes, and when nobody is looking. No browser, clock or scene in here.
 */
import { withinHours } from './regulars-core.js'

/** Six in the morning to seven at night, by the city clock. */
export const OPEN = 6, SHUT = 19
/** From here on you cannot tell a folded umbrella from an open one. */
export const SWAP_AT = 70

/** How the block should look at this hour, with these jobs behind you. */
export function blockAt(hour, completed = []) {
  return { when: withinHours(hour, OPEN, SHUT) ? 'day' : 'night', repainted: completed.includes('crate-dig') }
}

/** How far you are from the nearest wall of it. */
export function distanceTo({ minX, maxX, minZ, maxZ }, { x, z }) {
  return Math.hypot(Math.max(minX - x, 0, x - maxX), Math.max(minZ - z, 0, z - maxZ))
}

export const sameBlock = (a, b) => !!a && a.when === b.when && a.repainted === b.repainted

/** Chairs do not fold themselves in front of you. The street changes while it loads, behind a door, or down the road. */
export function maySwap({ fresh = false, indoors = false, distance = 0 }) {
  return fresh || indoors || distance > SWAP_AT
}
