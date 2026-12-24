/** The decks face up Bedford. Keep a path between the two halves of the floor
 * so you can walk from the street to the booth without pushing anyone. */
export const BOOTH = { x: -60, z: 113.2 }
export const PARTY_BARS = 16

// Two small groups stand at different depths on return visits. Keep the
// larger finale's sight lines above the lanes and both sides of the aisle.
const ENCORE_DEPTHS = [108.1, 109.45, 108.75, 108.35, 107.7, 109.1]
export function floorSpot(i, encore = false) {
  const row = Math.floor(i / 6), col = i % 6
  const offset = col < 3 ? 2 - col : col - 3
  const x = BOOTH.x + (col < 3 ? -1 : 1) * (1.13 + offset * 1.33 + (row % 2) * .59)
  const z = encore ? ENCORE_DEPTHS[i] : 108.5 - row * 1.23 - .18 * Math.sin(i * 4)
  return { x, z, y: z > 106.2 ? .22 : .02, yaw: Math.atan2(BOOTH.x - x, BOOTH.z - z) }
}

/** A walk-off leaves the decks waiting. Even with an empty floor, the tape ran. */
export function partyResult(summary) {
  if (!['cleared', 'emptied'].includes(summary?.status)) return null
  return { clean: summary.status === 'cleared', grade: summary.grade, score: summary.score, status: summary.status }
}

/** The smaller gathering is a free encore. Leave the road open and the regulars
 * at their posts. A little distance hysteresis prevents rebuilding at the edge. */
export function afterPartyNear(player, visible) {
  return Math.hypot(player.x - BOOTH.x, player.z - BOOTH.z) < (visible ? 84 : 70)
}
