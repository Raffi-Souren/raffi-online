/** Visits to Blue Loft follow the visitor across save slots, like street stories. */
export const LOFT_KEY = 'raffi-world:blue-loft:v1'
export const KNOCK_MS = 700
const WINDOW_MS = 220
const FINDS = ['note', 'feather', 'garden']

export function readLoft(raw) {
  let value = raw
  if (typeof raw === 'string') {
    try { value = JSON.parse(raw) } catch { value = null }
  }
  const saved = value?.version === 1 && Array.isArray(value.found) ? value : null
  return {
    version: 1,
    found: saved ? [...new Set(saved.found.filter(id => FINDS.includes(id)))] : [],
    called: saved?.called === true,
  }
}

/** Measure the space between knocks. The player can take as long as needed to start. */
export function judgeEcho(firstMs, secondMs) {
  if (!Number.isFinite(firstMs) || !Number.isFinite(secondMs) || secondMs < firstMs) return 'retry'
  const gap = secondMs - firstMs
  if (gap < KNOCK_MS - WINDOW_MS) return 'early'
  if (gap > KNOCK_MS + WINDOW_MS) return 'late'
  return 'matched'
}

export function loftGreeting(route, called) {
  const line = {
    stairs: 'Back stairs. Smart. I lug forty pounds of seed up there. Myrtle flies up empty-handed.',
    escape: 'You made that fire escape sing. Third rung’s flat. Been meaning to tune it since ’88.',
    pipe: 'That pipe held you? Good. I’ve been meaning to hang a second clothesline.',
  }[route]
  return (line || 'I used to letter the awnings on Atlantic. These days it’s names on pigeon bands.') +
    (called ? ' Myrtle knows your knock.' : ' Want to call my birds?')
}

export function keeperHint(progress) {
  if (!progress.found.includes('note')) return 'Ani left a note under the white rail. Top of the stairs. She thinks nobody looks there.'
  if (!progress.found.includes('feather')) return 'Look behind the water tank. I painted something there with the last blue in my can.'
  if (!progress.found.includes('garden')) return 'Find the tomatoes across the gap when the sky goes pink. You can pick Dusk in the pause menu.'
  return 'You found the whole set. Ani says you can have the first tomato. Don’t tell Myrtle.'
}

/** Surface height matters here. Someone on the sidewalk can stand directly below Hagop. */
export function nearestLoftSpot(spots, player) {
  if (!Number.isFinite(player.y) || player.traversal?.grounded === false) return null
  let best = null
  let distance = Infinity
  for (const [id, point] of Object.entries(spots)) {
    if (Math.abs(player.y - point.y) > 0.55) continue
    const d = Math.hypot(player.x - point.x, player.z - point.z)
    const radius = id === 'keeper' ? 2.7 : 1.65
    if (d <= radius && d < distance) {
      best = { id, radius, x: point.x, z: point.z }
      distance = d
    }
  }
  return best
}

/** Nothing here gates the campaign. Each discovery pays once, in any order. */
export function discoverLoft(progress, id, grade) {
  if (!FINDS.includes(id) || progress.found.includes(id)) return { progress, reward: 0 }
  if (id === 'garden' && grade !== 'dusk') return { progress, reward: 0, waiting: true }
  return { progress: { ...progress, found: [...progress.found, id] }, reward: 5 }
}
