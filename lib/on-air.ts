/**
 * RAF RADIO, on the air. One station runs on the New York clock: every
 * listener works out the same track and the same second from the time of day,
 * so everyone hears the same moment and nothing streams from a server.
 *
 * The broadcast day signs on at 6 AM in New York. Each show starts at its
 * hour and plays its tape's music back to back, in that day's order. A show
 * that runs long lets its last track finish, and the next show starts after
 * it. The day signs off at 6 AM the next morning, mid-track if it has to.
 */

export const NEW_YORK = "America/New_York"

export type TapeId = "badco" | "crate" | "clickwheel"

export interface OnAirTrack {
  id: string
  title: string
  artist: string
  url: string
}

export interface Show {
  id: string
  name: string
  /** The tape this show plays from. */
  tape: TapeId
  /** The New York hour it starts; it runs until the next show. */
  hour: number
  blurb: string
}

/** The day's lineup, in New York time, from sign-on. */
export const SHOWS: readonly Show[] = [
  { id: "morning-crate", name: "Morning Crate", tape: "crate", hour: 6, blurb: "Singles pulled from Raf's crate." },
  { id: "matinee", name: "BADCO Matinee", tape: "badco", hour: 12, blurb: "BADCOMPANY mixes, start to finish." },
  { id: "rush-hour", name: "Rush Hour", tape: "crate", hour: 15, blurb: "More of the crate, for the ride home." },
  { id: "night-shift", name: "Night Shift", tape: "badco", hour: 19, blurb: "BADCOMPANY mixes into the night." },
  { id: "after-hours", name: "After Hours", tape: "clickwheel", hour: 22, blurb: "DJ sets off Raf's iPod, till sign-off." },
]

export const SIGN_ON_HOUR = SHOWS[0].hour

export interface Programme {
  tracks: Readonly<Record<TapeId, readonly OnAirTrack[]>>
  /** How long each sound runs, in seconds, by URL. A track without one stays off the air. */
  seconds: Readonly<Record<string, number>>
}

export interface ShowSlot {
  show: Show
  /** When the show is billed to start, in ms since the epoch. */
  startsAt: number
}

export interface OnAirMoment {
  show: Show
  track: OnAirTrack
  /** When this track started and stops on the air, in ms since the epoch. */
  startedAt: number
  endsAt: number
  /** Seconds into the track at the moment asked about. */
  offset: number
  /** The broadcast day: sign-on, sign-off and the billed start of every show. */
  day: { start: number; end: number; key: string; shows: ShowSlot[] }
}

// ----------------------------------------------------------- New York clock

let wallFormat: Intl.DateTimeFormat | null = null

/** What a clock in New York reads at `time`. */
export function newYorkWall(time: number) {
  wallFormat ??= new Intl.DateTimeFormat("en-US", {
    timeZone: NEW_YORK, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
  })
  const parts: Record<string, number> = {}
  for (const part of wallFormat.formatToParts(new Date(time))) if (part.type !== "literal") parts[part.type] = Number(part.value)
  return { year: parts.year, month: parts.month, day: parts.day, hour: parts.hour % 24, minute: parts.minute, second: parts.second }
}

/** The moment New York's clocks read this date at this hour (DST included). */
export function newYorkTime(year: number, month: number, day: number, hour: number): number {
  const wall = Date.UTC(year, month - 1, day, hour)
  const offset = (time: number) => {
    const at = newYorkWall(time)
    return Date.UTC(at.year, at.month - 1, at.day, at.hour, at.minute, at.second) - Math.floor(time / 1000) * 1000
  }
  const guess = wall - offset(wall)
  return wall - offset(guess)
}

/** The broadcast day `time` falls in: 6 AM New York to 6 AM the next day. */
export function broadcastDay(time: number) {
  const wall = newYorkWall(time)
  // Before sign-on, it's still the previous day's broadcast.
  const date = new Date(Date.UTC(wall.year, wall.month - 1, wall.day - (wall.hour < SIGN_ON_HOUR ? 1 : 0)))
  const [year, month, day] = [date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate()]
  const start = newYorkTime(year, month, day, SIGN_ON_HOUR)
  const end = newYorkTime(year, month, day + 1, SIGN_ON_HOUR)
  const key = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
  return { start, end, key, shows: SHOWS.map((show) => ({ show, startsAt: newYorkTime(year, month, day, show.hour) })) }
}

// ------------------------------------------------------------ the running order

/** A small seeded random number generator, so every listener shuffles alike. */
function seeded(seed: string) {
  let hash = 2166136261
  for (let index = 0; index < seed.length; index++) hash = Math.imul(hash ^ seed.charCodeAt(index), 16777619)
  return () => {
    hash = (hash + 0x6d2b79f5) | 0
    let mixed = Math.imul(hash ^ (hash >>> 15), 1 | hash)
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
  }
}

function shuffled<T>(items: readonly T[], seed: string): T[] {
  const random = seeded(seed)
  const out = [...items]
  for (let index = out.length - 1; index > 0; index--) {
    const swap = Math.floor(random() * (index + 1))
    ;[out[index], out[swap]] = [out[swap], out[index]]
  }
  return out
}

/** A tape's tracks in the day's order, round after round, never the same one twice in a row. */
function runningOrder(tracks: readonly OnAirTrack[], seed: string) {
  let round = 0
  let order = shuffled(tracks, `${seed}:0`)
  let index = 0
  let last: OnAirTrack | null = null
  return () => {
    if (index >= order.length) {
      round += 1
      order = shuffled(tracks, `${seed}:${round}`)
      if (order.length > 1 && order[0].url === last?.url) [order[0], order[1]] = [order[1], order[0]]
      index = 0
    }
    last = order[index++]
    return last
  }
}

/** The tracks that can go on the air: measured, and not whole playlists. */
export function playable(tracks: readonly OnAirTrack[], seconds: Programme["seconds"]) {
  return tracks.filter((track) => !track.url.includes("/playlists/") && (seconds[track.url] ?? 0) > 0)
}

/** What's on the air at `time`, or null when no tape has a single playable track. */
export function onAirAt(time: number, programme: Programme): OnAirMoment | null {
  const day = broadcastDay(time)
  const tapes = new Map<TapeId, () => OnAirTrack>()
  const fallback = (Object.keys(programme.tracks) as TapeId[]).find((tape) => playable(programme.tracks[tape], programme.seconds).length)
  if (!fallback) return null
  const orderFor = (tape: TapeId) => {
    // A tape with nothing playable lends its slot to one that has music.
    const source = playable(programme.tracks[tape], programme.seconds).length ? tape : fallback
    let next = tapes.get(source)
    if (!next) {
      next = runningOrder(playable(programme.tracks[source], programme.seconds), `${day.key}:${source}`)
      tapes.set(source, next)
    }
    return next
  }
  let cursor = day.start
  for (let index = 0; index < day.shows.length; index++) {
    const { show } = day.shows[index]
    const last = index === day.shows.length - 1
    const until = last ? day.end : day.shows[index + 1].startsAt
    const next = orderFor(show.tape)
    while (cursor < until) {
      const track = next()
      const length = programme.seconds[track.url] * 1000
      // The last show signs off at 6 AM, even mid-track.
      const endsAt = last ? Math.min(cursor + length, day.end) : cursor + length
      if (time < endsAt) return { show, track, startedAt: cursor, endsAt, offset: Math.max(0, (time - cursor) / 1000), day }
      cursor = endsAt
    }
  }
  // Only reachable at the very end of the day; the next day has signed on.
  return onAirAt(day.end, programme)
}

/** What comes on after the current track, for "Up next". */
export function upNext(moment: OnAirMoment, programme: Programme): OnAirMoment | null {
  return onAirAt(moment.endsAt, programme)
}

/** "4:05 PM", on the New York clock. */
export function newYorkClock(time: number) {
  const wall = newYorkWall(time)
  const hour = wall.hour % 12 || 12
  return `${hour}:${String(wall.minute).padStart(2, "0")} ${wall.hour < 12 ? "AM" : "PM"}`
}

/** "6 AM", "12 PM": a show's billed hour. */
export function showHour(show: Show) {
  return `${show.hour % 12 || 12} ${show.hour < 12 ? "AM" : "PM"}`
}
