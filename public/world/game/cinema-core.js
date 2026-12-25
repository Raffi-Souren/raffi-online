/**
 * NINE LIVES, ONE RADIO. Fifty-four seconds, on a loop, on the wall on Smith.
 * This file is the script: which shot, where she is and what she is doing at
 * any second of it. It runs off the clock, so everybody on the lawn is
 * watching the same frame. game/cinema.js is the paint.
 */
export const SHOTS = [
  { id: 'title', from: 0 }, { id: 'roofs', from: 6 }, { id: 'found', from: 20 }, { id: 'radio', from: 28 }, { id: 'sleep', from: 42 }, { id: 'end', from: 50 },
]
export const RUNS = 54
/** Frames of her own sheet (public/room/marni.png), and how fast each reads as a cat. */
export const MOVES = { walk: [0, 8, 9], dash: [8, 8, 13], sit: [16, 2, 1.1], blink: [18, 1, 1], turn: [19, 1, 1], happy: [20, 4, 4], sleep: [24, 4, 1.6], settle: [28, 4, 3] }
const frameOf = (move, s) => { const [first, count, rate] = MOVES[move]; return first + Math.floor(s * rate) % count }

/** The rooftops, in screen widths of 320: where each roof starts and stops, and how high it is. */
export const ROOFS = [[-60, 190, 132], [232, 420, 118], [466, 640, 138], [692, 900, 126]]
export const PACE = 46
/** When she is over nothing, and how far through the jump. */
export function leapAt(x) {
  for (let i = 0; i < ROOFS.length - 1; i++) {
    const from = ROOFS[i][1] - 16, to = ROOFS[i + 1][0] + 16
    if (x > from && x < to) { const t = (x - from) / (to - from); return { t, y: ROOFS[i][2] + (ROOFS[i + 1][2] - ROOFS[i][2]) * t - Math.sin(t * Math.PI) * 26 } }
  }
  return null
}
export const roofAt = x => ROOFS.find(([a, b]) => x >= a && x <= b)?.[2] ?? null

/** Everything the picture needs to know at `seconds`. The film starts over whenever it ends. */
export function filmAt(seconds) {
  const s = ((seconds % RUNS) + RUNS) % RUNS, at = SHOTS.findLastIndex(({ from }) => s >= from), { id, from } = SHOTS[at]
  const long = (SHOTS[at + 1]?.from ?? RUNS) - from, into = s - from, scene = { id, into, t: into / long, cat: null, on: false, lit: 0 }
  if (id === 'roofs') {
    const x = 30 + into * PACE, leap = leapAt(x)
    scene.cat = { x, y: leap ? leap.y : roofAt(x), frame: leap ? MOVES.dash[0] + Math.min(7, Math.floor(leap.t * 8)) : frameOf('walk', into) }
  } else if (id === 'found') {
    // She walks in, stops, and looks at it for exactly as long as a cat does.
    const walking = into < 3
    scene.cat = { x: 40 + Math.min(into, 3) * PACE * 0.7, y: 140, frame: walking ? frameOf('walk', into) : into > 5 && into < 5.4 ? MOVES.blink[0] : into > 6 && into < 7.2 ? MOVES.turn[0] : frameOf('sit', into) }
  } else if (id === 'radio') {
    scene.on = into > 1.2; scene.lit = Math.min(1, Math.max(0, (into - 1.2) / 9))
    scene.cat = { x: 136, y: 140, frame: scene.on ? frameOf('happy', into) : frameOf('sit', into) }
  } else if (id === 'sleep') {
    scene.on = true; scene.lit = 1 - scene.t * 0.7
    // Down in reverse: the sheet has her getting up.
    scene.cat = { x: 196, y: 101, frame: into < 1.2 ? 31 - Math.min(3, Math.floor(into / 0.3)) : frameOf('sleep', into) }
  }
  return scene
}
