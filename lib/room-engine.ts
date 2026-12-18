import { newYorkWall } from "./on-air"

export type Lighting = "golden" | "blue" | "midnight"

export function brooklynLight(time: number): Lighting {
  const { hour } = newYorkWall(time)
  if (hour >= 7 && hour < 17) return "golden"
  return hour >= 21 || hour < 5 ? "midnight" : "blue"
}

export const BADCO_PRINTS = {
  fabolous: { name: "Fabolous", x: -2.73, y: 2.495 },
  lillistar: { name: "LilliStar", x: -2.13, y: 2.495 },
  iceSpice: { name: "Ice Spice", x: -1.53, y: 2.495 },
  halloween: { name: "Cyberphunk", x: -0.93, y: 2.495 },
  heatwave: { name: "Heatwave", x: -2.73, y: 1.87 },
  keed: { name: "Lil Keed", x: -2.13, y: 1.87 },
  baileFunk: { name: "Baile Funk", x: -1.53, y: 1.87 },
  collage: { name: "BADCO kids", x: -0.93, y: 1.87 },
} as const
export type BadcoPrint = keyof typeof BADCO_PRINTS
export const printIds = Object.keys(BADCO_PRINTS) as BadcoPrint[]
export function isPrint(place: string): place is BadcoPrint {
  return Object.prototype.hasOwnProperty.call(BADCO_PRINTS, place)
}

export const places = {
  ...Object.fromEntries(printIds.map(id => [id, BADCO_PRINTS[id].name])) as Record<BadcoPrint, string>,
  badco: "BADCOMPANY flyers",
  overview: "Raffi’s room",
  computer: "XP desktop",
  decks: "DJ booth",
  speakers: "JBL L52",
  crate: "Vinyl crate",
  radio: "RAF RADIO",
  tv: "TV",
  books: "Bookshelf",
  bench: "Workbench",
  mini: "Mac mini",
  posters: "Poster wall",
  spw: "iLoveRaffi",
  mainstage: "DJ Sweeterman",
  fireplace: "Fireplace",
  couch: "Cream sectional",
  college: "College corner",
  hoops: "Room Hoops",
  bronx: "Home & Home",
  runaway: "Runaway",
  rug: "Liliyan rug",
  marni: "Marni",
  cap: "NY Cubans",
  keys: "Car keys",
  parking: "Parking ticket",
  window: "Brooklyn Heights",
  door: "Front door",
  ipod: "iPod",
  tickets: "Ticket stubs",
} as const
export type Place = keyof typeof places

export type PetResponse = {
  mood: "purr" | "warning" | "scratch"
  at: number
  until: number
  strokes: number
}

// Count distinct strokes, never frames or pointer moves. A pause lets him settle.
export function petMarni(last: PetResponse | undefined, now: number): PetResponse {
  if (last?.mood === "scratch" && now < last.until) return last
  const strokes = last && now < last.until ? last.strokes + 1 : 1
  const mood = strokes >= 4 ? "scratch" : strokes === 3 ? "warning" : "purr"
  return { mood, at: now, until: now + (mood === "scratch" ? 4200 : 3000), strokes }
}

// The desktop is live HTML. Give the surrounding geometry enough samples to
// match it on a Retina display, including when zooming in on small labels.
export function roomPixelRatio(w: number, h: number, dpr: number, moving: boolean) {
  const desired = moving ? Math.min(2, dpr) : Math.max(1.5, Math.min(3, dpr * 1.25))
  return Math.min(desired, Math.sqrt((moving ? 3000000 : 6400000) / Math.max(1, w * h)))
}

// On tall screens the 94° vertical lens limit can leave too little width.
// Step away along the same sightline, keeping the eye inside the apartment.
export function detailScale(aspect: number, horizontal: number) {
  const halfWidth = Math.tan(horizontal * Math.PI / 360)
  return Math.max(1, halfWidth / (Math.max(0.36, aspect) * Math.tan(47 * Math.PI / 180)))
}

export function wrap(index: number, length: number) {
  return ((index % length) + length) % length
}

/** The TV's channels in dial order: 07 Scores, 08 MTV BADCO, 09 MTV Teenage Angst. */
export const TV_CHANNELS = ["scores", "badco", "angst"] as const
export type TVChannel = (typeof TV_CHANNELS)[number]

/** Channel up (+1) or down (-1), wrapping past either end of the dial. */
export function stepChannel(channel: TVChannel, step: number): TVChannel {
  return TV_CHANNELS[wrap(TV_CHANNELS.indexOf(channel) + step, TV_CHANNELS.length)]
}

// One remote per room. Native YouTube controls own the current clip's mute
// choice. A new iframe may restore a different choice from another visit.
interface TVPlayer {
  isMuted?(): boolean
  mute?(): void
  unMute?(): void
}
export function roomTVSound() {
  let muted = false
  return {
    get muted() { return muted },
    remember(player?: TVPlayer | null) {
      const choice = player?.isMuted?.()
      if (typeof choice === "boolean") muted = choice
    },
    restore(player?: TVPlayer | null) {
      if (!player || player.isMuted?.() === muted) return
      if (muted) player.mute?.()
      else player.unMute?.()
    },
  }
}

// Match the glass to the viewport at the near end of the reveal. As the
// camera moves back, converge on the tube's physical 4:3 proportions.
export function glassSize(aspect: number, pullback: number) {
  const t = Math.max(0, Math.min(1, pullback / 0.18))
  const height = 0.32
  return { width: height * aspect * (1 - t) + 0.426 * t, height }
}

// Angles are clockwise on the control's own plane, even in an oblique view.
export function rotationDelta(from: number, to: number) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from))
}

// The overview moves the eye away from the wall we're facing. Follow one
// continuous path across the back wall, where the yaw wraps from π to −π.
export function roomPan(startYaw: number, dx: number, width: number, homeYaw: number) {
  const yaw = rotationDelta(0, startYaw - (dx / Math.max(width, 440)) * 2.55)
  const left = -1.58, right = 1.74
  const ratio = yaw < homeYaw ? (homeYaw - yaw) / (homeYaw - left) : (yaw - homeYaw) / (right - homeYaw)
  let lateral = Math.max(0, yaw / right)
  if (yaw > right || yaw < left) {
    const angle = yaw < left ? yaw + 2 * Math.PI : yaw
    const t = (angle - right) / (2 * Math.PI + left - right)
    lateral = 1 - t * t * (3 - 2 * t)
  }
  return { yaw, lateral, depth: Math.min(1, ratio * ratio) }
}

export function platterSeconds(position: number, radians: number, duration: number) {
  // One turn at 33⅓ rpm is 1.8 seconds. Stay short of the player's FINISH event.
  return Math.max(0, Math.min(duration - 0.05, position + radians * 1.8 / (2 * Math.PI)))
}

export type DeckSide = 0 | 1

export function deckTransport(deck: DeckSide, loaded: DeckSide | null, key: "start-stop" | "rewind", failed: boolean) {
  if (key === "rewind") return deck === loaded ? "rewind" : null
  if (deck !== loaded) return "load"
  return failed ? "retry" : "toggle"
}

// Up pulls the front sleeve, sideways browses. Never load a different
// record just because a sideways swipe ended slightly above its start.
export function sleeveGesture(dx: number, dy: number, onSleeve: boolean) {
  if (Math.abs(dx) > Math.abs(dy)) {
    return { lift: 0, flip: Math.abs(dx) > 30 ? (dx < 0 ? 1 : -1) : 0 }
  }
  return { lift: onSleeve ? Math.max(0, Math.min(1, -dy / 64)) : 0, flip: 0 }
}

type Finger = { x: number; y: number }

export function scratchTurn(from: Finger, to: Finger, axis?: "x" | "y") {
  const dx = to.x - from.x, dy = to.y - from.y
  if (axis) return (axis === "x" ? dx : -dy) * 1.45
  // A diameter swipe across the spindle isn't a half-turn. Fade the
  // angular change near the centre, even between sparse touch samples.
  const t = Math.max(0, Math.min(1, -(from.x * dx + from.y * dy) / (dx * dx + dy * dy || 1)))
  const radius = Math.hypot(from.x + dx * t, from.y + dy * t)
  return rotationDelta(Math.atan2(from.y, from.x), Math.atan2(to.y, to.x)) * Math.min(1, radius * 3)
}

// Metres from the centre of the top plate. The cap sits below the power
// dial and to the left of 33/45, on the same plane on both decks.
export const SPINDLE_X = -0.05
export const START_STOP = { x: -0.2, z: 0.155, width: 0.042, depth: 0.033 } as const

// The ray is relative to the spindle. Bias the extra finger room toward
// the clear outer corner, away from the platter, speed keys and mixer.
export function deckKey(x: number, z: number) {
  const dx = x + SPINDLE_X - START_STOP.x
  const dz = z - START_STOP.z
  if (dx >= -0.078 && dx <= 0.025 && dz >= -0.026 && dz <= 0.043) return "start-stop"
}

export function mixerVolume(x: number) {
  return Math.max(0, Math.min(100, Math.round(50 + 50 * x / 0.071)))
}

// Grabbing the handle keeps its initial offset under the finger. Tapping
// the bare rail still jumps straight to that position.
export function faderOffset(x: number, volume: number) {
  const offset = x - (volume / 50 - 1) * 0.071
  return Math.abs(offset) <= 0.015 ? offset : 0
}

export function wheelKey(x: number, y: number) {
  const r = Math.hypot(x, y)
  if (r > 1.1) return
  if (r <= 0.37) return "center"
  if (Math.abs(x) > Math.abs(y)) return x > 0 ? "next" : "prev"
  return y > 0 ? "play" : "menu"
}

// The stationary TV close-up faces the glass square on. The WebGL camera
// and the interactive film player use the same aperture, even on resize.
export function tvFraming(width: number, height: number, cassette = false) {
  const distance = 1.124
  // Leave the tape label above the bezel in reach. Very short screens
  // retain the existing 200px player minimum and the remote's VHS button.
  const glass = Math.min(width * 0.92, height * (cassette && height >= 400 ? 0.77 : 0.91), Math.max(268, (height - 136) * 4 / 3))
  const fov = 360 / Math.PI * Math.atan(0.288 * height / (distance * glass))
  return { distance, fov, glass }
}
