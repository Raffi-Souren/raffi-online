import { BADCOMPANY_MIXES, FEATURED_RAFS_CRATE, type Track } from "./audio-library"

/**
 * The desktop's two stations. A station's name and frequency never change with
 * the track, so the welcome deck, the tuner and the World all read the same.
 */
export interface RadioStation {
  id: "badco" | "crate"
  name: string
  frequency: string
  tagline: string
  tracks: Track[]
}

export const RADIO_STATIONS: readonly RadioStation[] = [
  { id: "badco", name: "BADCO FM", frequency: "98.7", tagline: "BADCOMPANY mixes and sets.", tracks: BADCOMPANY_MIXES },
  { id: "crate", name: "CRATE FM", frequency: "104.3", tagline: "Singles pulled from Raf’s crate.", tracks: FEATURED_RAFS_CRATE },
]

const MIX_IDS = new Set(BADCOMPANY_MIXES.map((track) => track.id))

/** The station a track plays on: the mixes are BADCO FM, everything else is the crate. */
export function stationFor(track: Pick<Track, "id"> | null | undefined): RadioStation {
  return track && !MIX_IDS.has(track.id) ? RADIO_STATIONS[1] : RADIO_STATIONS[0]
}

/** Where a frequency sits on an 88–108 dial, from 0 to 1. */
export function dialPosition(frequency: string): number {
  const value = Number.parseFloat(frequency)
  return Number.isFinite(value) ? Math.min(1, Math.max(0, (value - 88) / 20)) : 0.5
}
