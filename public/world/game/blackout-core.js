/**
 * RAFFI WORLD — the rules of the blackout. Pure: no DOM, no Three.js and no
 * clock of its own, so the tests play the same night the city does.
 *
 * Light is safety. The dark is where they look for you, harder with every
 * district you bring back. A relay hears you coming: roll in at the speed DEAL
 * CLOCK taught you and nobody knows, and Heat cools quickly in that district from
 * then on, where a friend covers for you, once. Arrive fast and it comes back
 * lit but watched: a tier of Heat now, no cooling, no cover, hotter dark
 * streets, and patrols waiting at the next relay. The next quiet arrival calls
 * one watch off. A repaint calls off all of them, and nobody knows the car until
 * the next relay. Being caught costs you the street, not the light: what you
 * relit is still lit when you try again, and by then nobody is watching it.
 */
import { barEvents } from './set-time-song.js'

const clamp01 = (value) => Math.max(0, Math.min(1, value))
const MPH = 2.23694

/** Fast enough to be heard is anything over this: DEAL CLOCK's handoff speed. */
export const QUIET_MPH = 15
/** How far a dark relay hears an engine, in metres. */
export const EARSHOT = 30
/** Clear of them in the light, Heat holds this long and then falls a tier every so often, in seconds. */
export const LIT_COOLING = { wait: 2, each: 4 }
/** With the whole city lit nowhere is watched, but each one you woke makes them this much slower to let go. */
export const GRUDGE = 3
/** Nobody opens a relay with a patrol in earshot of it. Shake them first. */
export const TAILED = EARSHOT
/** The most Heat there is. */
const TOP_HEAT = 5

/**
 * One attempt at the night. `relays` are the stops that have one, as
 * { id, x, z }; `kept` is what an earlier attempt left lit (keepNight).
 */
export function createNight(relays, kept = null) {
  const known = (ids) => (ids || []).filter((id) => relays.some((relay) => relay.id === id))
  return {
    relays,
    lit: known(kept?.lit), // in the order they came back
    quiet: known(kept?.quiet),
    watched: [], // lit, but they heard you: oldest first, and forgotten between attempts
    fresh: false, // repainted since the last relay: they do not know this car
    covered: [], // whose friend has already stepped in, this attempt
    covers: kept?.covers || 0,
    tries: (kept?.tries || 0) + 1,
    approach: null, // { id, heard } inside a dark relay's earshot
  }
}

/** What outlasts being caught, a clock run out or a job walked away from. Null with nothing lit. */
export function keepNight(night) {
  return night?.lit.length ? { lit: [...night.lit], quiet: [...night.quiet], covers: night.covers, tries: night.tries } : null
}

export const isLit = (night, id) => night.lit.includes(id)
export const allLit = (night) => night.lit.length >= night.relays.length

function nearestDark(night, x, z) {
  let best = null
  for (const relay of night.relays) {
    if (isLit(night, relay.id)) continue
    const distance = Math.hypot(relay.x - x, relay.z - z)
    if (!best || distance < best.distance) best = { ...relay, distance }
  }
  return best
}

/** Follows the way in to a dark relay. Once heard, you stay heard until you leave its ring and come back. */
export function stepApproach(night, { x, z, speed = 0, onFoot = false }) {
  const near = nearestDark(night, x, z)
  if (!near || near.distance > EARSHOT) return (night.approach = null)
  if (night.approach?.id !== near.id) night.approach = { id: near.id, heard: false }
  if (!onFoot && Math.round(Math.abs(speed) * MPH) > QUIET_MPH) night.approach.heard = true
  return night.approach
}

/**
 * What to say on the way in: { kind: 'ease' | 'quiet' | 'heard', id }, or null.
 * `ease` comes with room left to brake, by the same sum the deal clock uses.
 */
export function approachCue(night, { x, z, speed = 0, onFoot = false }) {
  const near = nearestDark(night, x, z)
  if (!near) return null
  if (near.distance <= EARSHOT) return { kind: night.approach?.id === near.id && night.approach.heard ? 'heard' : 'quiet', id: near.id }
  const fast = !onFoot && Math.round(Math.abs(speed) * MPH) > QUIET_MPH
  return fast && near.distance <= EARSHOT + 12 + speed * speed / 16 ? { kind: 'ease', id: near.id } : null
}

/**
 * A relay goes over: its district is lit from here on, and watched if they heard
 * you. Returns { quiet, heat, part, eased }, or null if it already was. `eased` is
 * the watched district a quiet arrival called them off, if there was one.
 */
export function relight(night, id) {
  if (isLit(night, id) || !night.relays.some((relay) => relay.id === id)) return null
  const quiet = !(night.approach?.id === id && night.approach.heard)
  const eased = quiet ? night.watched.shift() || null : null
  if (quiet) night.quiet.push(id)
  else night.watched.push(id)
  night.lit.push(id)
  night.fresh = false
  night.approach = null
  return { quiet, heat: quiet ? 0 : 1, part: STRUT[night.lit.length - 1] || null, eased }
}

/** Lit, but they heard you there: no cooling and no cover until it is called off, or the whole city is lit. */
export const isWatched = (night, id) => !allLit(night) && night.watched.includes(id)

/** A different car: every watch is off, and the dark is safe as far as the next relay. */
export function freshCoat(night) {
  night.watched = []
  night.fresh = true
}

/**
 * Heard once, they know the job: the dark relay they expect you at next, going
 * by where you are and which way you are headed, or null while nowhere is
 * watched. `now` is their last guess, which they drop only for a better one.
 */
export function expectedAt(night, { x, z, yaw }, now = null) {
  if (allLit(night) || !night.watched.length) return null
  let best = null, least = Infinity
  for (const relay of night.relays) {
    if (isLit(night, relay.id)) continue
    const dx = relay.x - x, dz = relay.z - z, d = Math.hypot(dx, dz)
    const ahead = d ? (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / d : 1
    const score = d * (1.6 - ahead) * (relay.id === now?.id ? 0.7 : 1)
    if (score < least) { least = score; best = relay }
  }
  return best
}

/**
 * The least Heat you can have where you stand. None in the light; in the dark
 * they are out looking, harder in what is left of it with every district back,
 * and one you woke counts twice. None either in a car they have not seen.
 */
export const watchIn = (night, district) =>
  night.fresh || isLit(night, district) || !night.relays.some((relay) => relay.id === district) ? 0
    : Math.min(TOP_HEAT, 1 + Math.floor((night.lit.length + night.watched.length) / 2))

/**
 * How Heat cools where you stand: { wait, each } in seconds, or null where it
 * does not, in the dark or a watched district. The last relay lights the whole
 * way home, slower for whoever made the most noise getting there.
 */
export function coolingIn(night, district) {
  if (allLit(night)) return { wait: LIT_COOLING.wait, each: LIT_COOLING.each + GRUDGE * night.watched.length }
  return isLit(night, district) && !isWatched(night, district) ? LIT_COOLING : null
}

/** Caught in the light: whose friend steps in, once each an attempt, or null when nobody can. */
export function coverIn(night, district) {
  if (!isLit(night, district) || isWatched(night, district) || night.covered.includes(district)) return null
  night.covered.push(district)
  night.covers++
  return district
}

/**
 * How lit the street around (x, z) is, 0 to 1. `districts` are { bounds, level }:
 * light spills this far over a border, so crossing one is a dusk and not a switch.
 */
const SPILL = 34
export function lightAt(x, z, districts) {
  let light = 0
  for (const { bounds, level } of districts) {
    const dx = Math.max(bounds.minX - x, 0, x - bounds.maxX), dz = Math.max(bounds.minZ - z, 0, z - bounds.maxZ)
    light = Math.max(light, level * clamp01(1 - Math.hypot(dx, dz) / SPILL))
  }
  return light
}

// ------------------------------------------------------------ the wave ---

/** How far the light has travelled from the switch after `t` seconds: a walk, then a run. */
export const WALK = 26, RUN = 56
export const waveReach = (t) => (t <= 0 ? 0 : WALK * t + RUN * t * t)
/** When it gets to `distance`, in seconds. */
export const waveArrival = (distance) => (Math.sqrt(WALK * WALK + 4 * RUN * Math.max(0, distance)) - WALK) / (2 * RUN)
/** Every lamp waits its own moment, up to this long, before it strikes. */
export const STRIKE_JITTER = 0.3
/** From strike to steady. */
export const STRIKE_SECONDS = 1.5
/** The furthest corner of any district from its relay, with room to spare. */
export const WAVE_SECONDS = waveArrival(520) + STRIKE_JITTER + STRIKE_SECONDS

/** An old lamp coming on, `age` seconds after its power does: a flash, a stumble, then bright and settling to 1. */
export function strike(age) {
  if (age <= 0) return 0
  if (age < 0.05) return 2.4
  if (age < 0.13) return 0.1
  if (age < 0.19) return 1.7
  if (age < 0.29) return 0.3
  return 1 + 1.1 * Math.max(0, 1 - (age - 0.29) / (STRIKE_SECONDS - 0.29)) ** 2
}

// ------------------------------------------------------------ the song ---

/**
 * UNION ST STRUT comes back a part at a time, in the order a band does: the
 * drums first, whichever relay that was. The names are the pressings from
 * CRATE DIG.
 */
export const STRUT = [
  { id: 'drums', name: 'YARD DRUMS', parts: ['kick', 'snare', 'hat', 'ohat'] },
  { id: 'bass', name: 'ROOF RACK BASS', parts: ['bass'] },
  { id: 'keys', name: 'STOOP KEYS', parts: ['clav'] },
  { id: 'organ', name: 'PLAZA ORGAN', parts: ['scratch'] },
  { id: 'horns', name: 'BACK DOOR BRASS', parts: ['horns', 'clap'], bar: 16 },
]
/** Four bars, round and round while you drive. */
export const LOOP_BARS = 4

/** One part's hits inside the loop: { beat, part, gain, hz }. */
export function strutLoop(id) {
  const part = STRUT.find((item) => item.id === id)
  if (!part) return []
  const first = part.bar || 4 // the band's groove, unless the part shines later
  const events = []
  for (let bar = 0; bar < LOOP_BARS; bar++) {
    for (const hit of barEvents(first + bar)) {
      if (part.parts.includes(hit.part)) events.push({ beat: hit.beat - first * 4, part: hit.part, gain: hit.gain, hz: hit.hz })
    }
  }
  // The organ only holds chords in the breakdown; here they sit under the vamp.
  if (id === 'organ') {
    const [home] = barEvents(24).filter((hit) => hit.part === 'organ'), [away] = barEvents(26).filter((hit) => hit.part === 'organ')
    for (const beat of [0, 8]) events.push({ beat, part: 'organ', gain: 0.62, hz: home.hz }, { beat: beat + 6, part: 'organ', gain: 0.55, hz: away.hz })
  }
  return events.sort((a, b) => a.beat - b.beat)
}

// ------------------------------------------------------------ after it ---

/** The night in numbers, for the end card and anyone else who asks. */
export function nightTally(night, seconds = 0) {
  return { relays: night.lit.length, quiet: night.quiet.length, covers: night.covers, tries: night.tries, seconds: Math.round(seconds) }
}
