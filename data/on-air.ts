import type { Programme } from "../lib/on-air"
import { BADCOMPANY_MIXES, CURATED_MIXES, RAFS_CRATE } from "./audio-library"
import { SOUND_SECONDS } from "./radio-lengths"

// The crate shows play singles. The crate's long tapes (whole mixtapes and
// radio episodes) would eat an hour of a show, so they stay picks.
const SINGLE_SECONDS = 15 * 60

/**
 * What RAF RADIO plays on the air: each show's tape, and how long every sound
 * runs. The tapes on the deck are the same music, for picking your own.
 */
export const PROGRAMME: Programme = {
  tracks: {
    crate: RAFS_CRATE.filter((track) => (SOUND_SECONDS[track.url] ?? 0) <= SINGLE_SECONDS),
    badco: BADCOMPANY_MIXES,
    clickwheel: CURATED_MIXES,
  },
  seconds: SOUND_SECONDS,
}
