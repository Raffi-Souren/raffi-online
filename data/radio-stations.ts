import { BADCOMPANY_MIXES, CURATED_MIXES, FEATURED_RAFS_CRATE, type Track } from "./audio-library"

/**
 * The desktop radio is a tape deck with three tapes. A station's name and
 * cassette never change with the track, so the welcome card and the deck read
 * the same.
 */
export interface RadioStation {
  id: "badco" | "crate" | "clickwheel"
  name: string
  tagline: string
  /** The cassette: shell and its edge, paper label, the stripe across it, and the reel hubs. */
  look: { shell: string; edge: string; label: string; stripe: string; hub: string }
  tracks: Track[]
}

export const RADIO_STATIONS: readonly RadioStation[] = [
  {
    id: "badco",
    name: "BADCO",
    tagline: "BADCOMPANY mixes, start to finish.",
    look: { shell: "#1b2027", edge: "#5a6470", label: "#f2e6c8", stripe: "#e8692f", hub: "#e9edf2" },
    tracks: BADCOMPANY_MIXES,
  },
  {
    id: "crate",
    name: "CRATE",
    tagline: "Singles pulled from Raf’s crate.",
    look: { shell: "#6e3426", edge: "#3e1a12", label: "#efe4cc", stripe: "#c9a227", hub: "#f3e7c9" },
    tracks: FEATURED_RAFS_CRATE,
  },
  {
    id: "clickwheel",
    name: "CLICKWHEEL",
    tagline: "The DJ sets on Raf’s iPod.",
    look: { shell: "#e9ecf0", edge: "#a3abb5", label: "#ffffff", stripe: "#3d7bd9", hub: "#9aa3ad" },
    tracks: CURATED_MIXES,
  },
]

const MIX_IDS = new Set(BADCOMPANY_MIXES.map((track) => track.id))
const SET_IDS = new Set(CURATED_MIXES.map((track) => track.id))

/** The tape a track is on: the BADCOMPANY mixes, the iPod's DJ sets, or else the crate. */
export function stationFor(track: Pick<Track, "id"> | null | undefined): RadioStation {
  if (!track || MIX_IDS.has(track.id)) return RADIO_STATIONS[0]
  return SET_IDS.has(track.id) ? RADIO_STATIONS[2] : RADIO_STATIONS[1]
}
