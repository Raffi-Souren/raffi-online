/**
 * The block across from B-Side, pure rules: when it is open, what Crate Dig
 * changes, and when nobody is looking. No browser, clock or scene in here.
 */
import { withinHours } from './regulars-core.js'
import { CHORDS, SONG } from './set-time-song.js'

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

/**
 * Walt's part, the way you would hum it: his two bars from UNION ST STRUT,
 * one note out of each chord, where he played them. { beat, note } in
 * quarter notes and semitones over the song's key.
 */
const TOP = [0, 1, 2, 3, 3, 2, 1, 0]
export const HUM = SONG.sections.groove.parts.clav.flatMap(({ steps, chords }, bar) =>
  [...steps].flatMap((hit, step) => hit === '0' ? [] : [{ beat: bar * 4 + step / 4, chord: chords }])
    .map(({ beat, chord }, i) => ({ beat, chord: chord[i % chord.length] })))
  .map(({ beat, chord }, i) => ({ beat, note: CHORDS[chord][TOP[i]] }))

/** She takes it slower than the record, then thinks about something else for a while. */
const BEAT = 60 / (SONG.bpm * 0.75), ROUND = 28 * BEAT

/** The notes that start after `from` and by `to`, both in seconds. */
export function humBetween(from, to) {
  if (!(to > from) || to - from > 1) return []
  return HUM.filter(({ beat }) => Math.floor((to - beat * BEAT) / ROUND) > Math.floor((from - beat * BEAT) / ROUND)).map(({ note }) => note)
}
