/** Presentation rules only. The crowd simulation still owns the route, verb and facing. */
import { cinematicQuality } from './quality-core.js'

export function residentDetails(tier) {
  return cinematicQuality(tier === 'medium' ? 'balanced' : tier === 'cinematic' ? 'ultra' : tier).details > 0
}

// Linear multipliers keep the texture and seams of the original garment.
const DYES = [[1, 1, 1], [1.1, .77, .58], [.65, .99, 1.1], [.95, .72, .93], [.76, .95, .67]]
const ORIGINAL = { width: 1, depth: 1, dye: DYES[0], activity: null, phase: 0 }

// Workwear comes from the route and what is in hand. The same print can
// be worn by any actor, independent of the world-seeded face assignment.
function streetPrint(activityId, role, item, hash) {
  if (role === 'doorstep-delivery' || item === 'parcel') return 'courier'
  if (role === 'waterfront-jogger' || ['hicks-river-run', 'prospect-loop', 'bowl-warmup'].includes(activityId)) return 'track'
  if (item === 'records' || ['record-friends-a', 'record-browse', 'bedford-bins'].includes(activityId)) return 'vinyl'
  if (['yard-shift', 'columbia-crew'].includes(activityId)) return 'work'
  if (['union-club', 'smith-night', 'venue-walk', 'record-friends-b'].includes(activityId)) return 'night'
  if (['court-errand', 'henry-lunch', 'willow-commute'].includes(activityId)) return 'tweed'
  return ['rugby', 'denim', 'rust', 'forest', 'plum'][(hash >>> 8) % 5]
}

export function residentStyle({ npcId, appearanceSeed, appearanceId, conversationCharacter, activityId, activityRole, carriedItem, outfit }) {
  let hash = 2166136261
  for (const letter of String(appearanceSeed || npcId)) hash = Math.imul(hash ^ letter.charCodeAt(0), 16777619) >>> 0
  const phase = (hash >>> 10) % 628 * .01
  // A regular's own clothes: the garment tinted by a linear `dye`, and their build.
  if (outfit) return { ...ORIGINAL, phase, ...outfit }
  // Keep the player's custom clothes and recurring hosts exactly as dressed.
  if (appearanceId || conversationCharacter || !/^npc-\d+$/.test(npcId)) return { ...ORIGINAL, phase }
  const activity = carriedItem ? null
    : ['willow-stroll', 'waterfront-walk'].includes(activityId) ? 'walk-dog'
    : ['willow-neighbor', 'waterfront-friend'].includes(activityId) ? 'phone'
    : null
  return {
    print: streetPrint(activityId, activityRole, carriedItem, hash),
    width: .96 + hash % 9 * .01, depth: .97 + hash % 7 * .01,
    dye: DYES[hash % DYES.length], phase, activity,
  }
}

/** Arm eases into reading position only at stops. A stride stays tied to distance walked. */
export function residentGesture(style, animation, speed, time, reducedMotion, dt, previous) {
  const reading = style.activity === 'phone' && animation === 'idle'
  const raise = reducedMotion ? Number(reading) : previous.raise + (Number(reading) - previous.raise) * (1 - Math.exp(-7 * dt))
  const moving = ['walk', 'purposeful', 'run', 'sprint'].includes(animation)
  const t = time + style.phase
  const talking = animation === 'talk' && !reducedMotion
  return {
    raise,
    nod: .38 * raise + (talking ? .08 * Math.sin(5 * t) * Math.sin(1.8 * t) : 0),
    turn: talking ? .16 * Math.sin(1.6 * t) : 0,
    stride: moving ? (previous.stride + speed * dt * 9) % (2 * Math.PI) : previous.stride,
    wag: reducedMotion ? 0 : .068 * Math.sin(t * 8),
    sniff: moving || reducedMotion ? 0 : .11 * Math.max(0, Math.sin(t * 2)),
  }
}

/** Does a standing passerby cover the player's torso from a close chase
 * lens? Test only the segment behind the player. A small margin on release
 * keeps walking shoulders from flashing in and out at the edge of the view. */
export function coversPlayer(lens, player, position, hidden = false) {
  const dx = lens.x - player.x, dz = lens.z - player.z
  const length2 = dx * dx + dz * dz
  if (length2 < .01 || length2 > 100) return false
  const x = position.x - player.x, z = position.z - player.z
  const t = (x * dx + z * dz) / length2
  if (t <= 0 || t > 1) return false
  const shoulder = hidden ? .41 : .32
  const across = dx * z - dz * x
  if (across * across > shoulder * shoulder * length2) return false
  const chest = (player.y || 0) + 1.16
  const height = chest + t * (lens.y - chest) - position.y
  return height > 0 && height < (hidden ? 1.88 : 1.80)
}
