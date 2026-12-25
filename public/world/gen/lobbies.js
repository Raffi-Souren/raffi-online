/**
 * The four Deal Clock addresses, from the wall to the kerb: what covers the
 * door, what stands outside it, the bay painted along the kerb and the 15 on
 * the road before it. The houses are brooklyn.js, the rooms behind the glass
 * shop-rooms.js and the lettering lobby-paint.js.
 *
 * Metres are the house's own: u along its wall, v out towards the street, with
 * the wall at 0. Whatever is solid hugs the wall or the kerb, so the pavement
 * between them stays open.
 */
import { brownstoneLayout } from './apartment.js'
import { buildMusicVenue, streetTree } from './brooklyn.js'
import { ROAD_Y } from './roads.js'
import { tools } from './shop-rooms.js'

const WALK = 0.222
/** From the wall to the edge of the kerb: a stoop, then the pavement. */
export const KERB = 6.5
/** The middle of every lobby's pair of doors. */
export const DOOR = 1.95
/** What lobby-paint.js letters: the canopy's cloth, the studio's reel and road cases, the book box. */
export const CANOPY = { half: 1.12, spring: 2.62, rise: 0.5, out: 5.9, drop: 0.36 }
export const REEL = { u: -3.02, v: 1.14, y: 5.7, r: 0.82 }
const STACK = [[-2.62, 1.05, 0.72, 0.62, 0], [-2.5, 0.72, 0.5, 0.5, 0.72], [-1.55, 0.72, 1.12, 0.6, 0]]
export const CASES = STACK.map(([u, w, h, d, base]) => ({ u, w, y: WALK + 0.06 + base + h * 0.74, v: 0.42 + d / 2 + 0.012 }))
export const BOOKS = { u: -2.3, v: 5.83, y: WALK + 0.86 }
const BRASS = '#b8923f', CREAM = '#f1e5c8', IRON = '#293735'

/** The lobby's own frame: `place(u, y, v)` in the street, and its yaw. */
export function lobbyFrame(row) {
  const { yaw, depth, bay } = brownstoneLayout(row), { point } = bay(0)
  return { yaw, place: (u, y, v) => point(u, y, depth / 2 + v) }
}

/** A cloth vault on two brass posts, from the door to the kerb. */
function canopy(k, set, white) {
  const { half, spring, rise, out, drop } = CANOPY, cloth = '#1f4a3b', n = 8
  const at = (t, v) => k.place(DOOR - Math.cos(t) * half, spring + Math.sin(t) * rise, v)
  for (let i = 0; i < n; i++) {
    const a = Math.PI * i / n, b = Math.PI * (i + 1) / n, stripe = i === 1 || i === n - 2
    set.opaque.quad([at(a, out), at(b, out), at(b, 0.04), at(a, 0.04)], stripe ? CREAM : cloth, white)
    set.opaque.quad([at(b, out), at(a, out), at(a, 0.04), at(b, 0.04)], '#17382d', white)
    // The end is closed, so the number has something to be painted on.
    set.opaque.quad([k.place(DOOR, spring, out), at(b, out), at(a, out), k.place(DOOR, spring, out - 0.001)].reverse(), cloth, white)
  }
  for (const side of [-1, 1]) {
    k.slab({ x: DOOR + side * half, y: spring - drop / 2 + 0.01, z: out / 2, w: 0.03, h: drop, d: out, color: cloth })
    k.bit({ x: DOOR + side * half, y: spring - drop, z: out / 2, w: 0.045, h: 0.03, d: out, color: CREAM })
    k.tube({ x: DOOR + side * (half - 0.05), y: (spring + WALK) / 2, z: out - 0.14, r: 0.036, h: spring - WALK, seg: 8, color: BRASS })
    k.tube({ x: DOOR + side * (half - 0.05), y: WALK + 0.05, z: out - 0.14, r: 0.085, h: 0.1, seg: 9, color: BRASS })
    // Clipped box either side of the doors.
    const u = DOOR + side * 1.38
    k.slab({ x: u, y: WALK + 0.24, z: 0.36, w: 0.5, h: 0.48, d: 0.5, color: '#23302c' })
    k.bit({ x: u, y: WALK + 0.45, z: 0.36, w: 0.54, h: 0.05, d: 0.54, color: BRASS })
    k.tube({ x: u, y: WALK + 0.62, z: 0.36, r: 0.03, h: 0.3, seg: 5, color: '#5a452e' })
    k.ball({ x: u, y: WALK + 0.88, z: 0.36, r: 0.29, seg: 9, rings: 6, color: '#3f6b42' })
    k.ball({ x: u, y: WALK + 1.3, z: 0.36, r: 0.2, seg: 8, rings: 5, color: '#4a7a4b' })
  }
  k.slab({ x: DOOR, y: spring - drop / 2 + 0.01, z: out, w: half * 2, h: drop, d: 0.03, color: cloth })
  k.bit({ x: DOOR, y: spring - drop, z: out, w: half * 2, h: 0.03, d: 0.045, color: CREAM })
  k.glow({ x: DOOR, y: spring + rise - 0.1, z: 3.1, w: 0.16, h: 0.05, d: 4.2, color: '#ffdca2' })
  k.lamp({ x: DOOR, y: spring - 0.2, z: 3.9, color: '#ffd08c', power: 46, distance: 11 })
  carpet(k, '#7d2a2c')
  return {
    solids: [
      ...[-1, 1].map(side => ({ u: DOOR + side * (half - 0.05), v: out - 0.14, r: 0.09, height: spring, tag: 'lobby-post' })),
      ...[-1, 1].map(side => ({ u: DOOR + side * 1.38, v: 0.36, hx: 0.27, hz: 0.27, height: 1.7, tag: 'lobby-planter' })),
    ],
    covers: [{ u: DOOR, v: out / 2, hx: half, hz: out / 2, y: spring - drop, height: drop + rise }],
  }
}

/** A steel shelf full of bulbs, a red lamp, and the cases nobody has carried in yet. */
function marquee(k) {
  const y = 3.14, deep = 1.75, half = 3.35
  k.slab({ y, z: deep / 2, w: half * 2, h: 0.24, d: deep, color: '#1c2028' })
  k.bit({ y: y - 0.1, z: deep + 0.012, w: half * 2 + 0.03, h: 0.035, d: 0.03, color: '#d8573c' })
  k.bit({ y: y + 0.1, z: deep + 0.012, w: half * 2 + 0.03, h: 0.035, d: 0.03, color: '#d8573c' })
  for (let i = 0; i < 9; i++) for (let j = 0; j < 2; j++) k.glow({ x: -2.96 + i * 0.74, y: y - 0.135, z: 0.55 + j * 0.72, w: 0.13, h: 0.04, d: 0.13, color: '#ffe0a3' })
  for (let i = 0; i < 17; i++) k.glow({ x: -3.2 + i * 0.4, y, z: deep + 0.02, w: 0.07, h: 0.07, d: 0.04, color: i % 2 ? '#ffd58e' : '#ff9e6b' })
  for (const side of [-1, 1]) k.tilted({ x: side * 2.7, y: 3.86, z: 0.78, w: 0.035, h: 0.035, d: 1.95, tilt: 0.68, color: IRON })
  // ON AIR, over the doors. The words are on the sign sheet.
  k.slab({ x: DOOR, y: 2.79, z: 0.13, w: 1, h: 0.32, d: 0.2, color: '#15181d' })
  k.glow({ x: DOOR, y: 2.79, z: 0.235, w: 0.9, h: 0.23, d: 0.02, color: '#e2331f' })
  // Road cases: one tall, one low, both stencilled and neither opened.
  for (const [u, w, h, d, base] of STACK) {
    const mid = WALK + 0.06 + base + h / 2
    k.slab({ x: u, y: mid, z: 0.42, w, h, d, color: '#2d323b' })
    for (const v of [-1, 1]) for (const side of [-1, 1]) k.bit({ x: u + side * (w / 2 - 0.02), y: mid, z: 0.42 + v * (d / 2 - 0.02), w: 0.05, h: h + 0.02, d: 0.05, color: '#b7bcc2' })
    for (const v of [-1, 1]) k.bit({ x: u, y: mid + v * (h / 2 - 0.01), z: 0.42 + d / 2, w: w + 0.01, h: 0.035, d: 0.025, color: '#b7bcc2' })
    k.bit({ x: u, y: mid, z: 0.42 + d / 2 + 0.01, w: 0.14, h: 0.09, d: 0.02, color: '#d8a23c' })
  }
  // A tape reel the size of a table, on a bracket where drivers see it: both faces are painted (lobby-paint.js).
  k.turned({ x: REEL.u, y: REEL.y, z: REEL.v, seg: 24, across: true, color: '#c4523a', profile: [[REEL.r - 0.01, -0.065], [REEL.r - 0.01, 0.065]] })
  k.slab({ x: REEL.u, y: REEL.y + 0.34, z: 0.2, w: 0.08, h: 0.08, d: 0.44, color: IRON })
  k.slab({ x: REEL.u, y: REEL.y - 0.34, z: 0.2, w: 0.08, h: 0.08, d: 0.44, color: IRON })
  for (const side of [-1, 1]) for (let i = 0; i < 14; i++) {
    const a = i / 14 * Math.PI * 2
    k.glow({ x: REEL.u + side * 0.09, y: REEL.y + Math.sin(a) * (REEL.r - 0.05), z: REEL.v + Math.cos(a) * (REEL.r - 0.05), w: 0.03, h: 0.06, d: 0.06, color: '#ffd58e' })
  }
  k.lamp({ x: 0.8, y: 2.75, z: 1.5, color: '#ffc987', power: 48, distance: 11 })
  carpet(k, '#2f3644')
  return {
    solids: [{ u: -2.6, v: 0.42, hx: 0.56, hz: 0.34, height: 1.6, tag: 'lobby-cases' }, { u: -1.55, v: 0.42, hx: 0.38, hz: 0.32, height: 1.4, tag: 'lobby-cases' }],
    covers: [{ u: 0, v: deep / 2, hx: half, hz: deep / 2, y: y - 0.16, height: 0.4 }],
  }
}

/** Two stone columns, two globes, a bench, and a box of books for whoever wants one. */
function portico(k, set, white) {
  const deep = 1.35, top = 2.86, stone = '#d9c9a5', shade = '#bba987'
  for (const side of [-1, 1]) {
    const x = DOOR + side * 1.12
    k.slab({ x, y: WALK + 0.09, z: deep - 0.2, w: 0.44, h: 0.18, d: 0.44, color: shade })
    k.turned({ x, y: WALK + 0.18, z: deep - 0.2, seg: 12, color: stone, profile: [[0.19, 0], [0.16, 0.07], [0.15, 1.1], [0.128, 2.24], [0.17, 2.3], [0.18, 2.38]] })
    k.slab({ x, y: top - 0.05, z: deep - 0.2, w: 0.42, h: 0.1, d: 0.42, color: shade })
    // Globes on iron stalks, milk glass, on before the street lamps are.
    k.tube({ x: DOOR + side * 1.12, y: 1.96, z: deep + 0.12, r: 0.02, h: 0.02, seg: 5, color: IRON })
    k.bit({ x: DOOR + side * 1.12, y: 1.92, z: deep + 0.06, w: 0.04, h: 0.04, d: 0.2, color: IRON })
    k.bulb({ x: DOOR + side * 1.12, y: 2.08, z: deep + 0.16, r: 0.135, color: '#ffedc2' })
  }
  k.slab({ x: DOOR, y: top + 0.14, z: deep / 2, w: 2.82, h: 0.28, d: deep, color: stone })
  k.slab({ x: DOOR, y: top + 0.31, z: deep / 2 + 0.03, w: 2.98, h: 0.07, d: deep + 0.12, color: shade })
  // A low gable, closed at the front.
  const eave = top + 0.345, peak = 0.62, half = 1.5, p = (u, y, v) => k.place(DOOR + u, y, v)
  set.opaque.quad([p(-half, eave, deep), p(half, eave, deep), p(0.01, eave + peak, deep), p(-0.01, eave + peak, deep)], stone, white)
  for (const side of [-1, 1]) {
    const roof = [p(side * half, eave, 0), p(side * half, eave, deep + 0.05), p(0, eave + peak, deep + 0.05), p(0, eave + peak, 0)]
    set.opaque.quad(side > 0 ? roof.reverse() : roof, shade, white)
  }
  // The bench under the window, and the pile somebody is halfway through.
  k.slab({ x: -1.05, y: WALK + 0.44, z: 0.5, w: 2.3, h: 0.06, d: 0.46, color: '#8a5d38' })
  for (const u of [-2.05, -0.05]) k.bit({ x: u, y: WALK + 0.21, z: 0.5, w: 0.08, h: 0.42, d: 0.4, color: IRON })
  for (const [i, color] of ['#8c2f2a', '#dfcfaa', '#2f4f4a', '#c49a4a'].entries()) k.bit({ x: -0.55 + (i % 2) * 0.03, y: WALK + 0.5 + i * 0.05, z: 0.5, w: 0.3, h: 0.046, d: 0.22, turn: (i * 7 % 5 - 2) * 0.09, color })
  // Take one, leave one: a house for books on a post by the kerb.
  const u = -2.3, v = 5.62
  k.bit({ x: u, y: WALK + 0.5, z: v, w: 0.1, h: 1, d: 0.1, color: '#6d4526' })
  k.slab({ x: u, y: WALK + 1.24, z: v, w: 0.62, h: 0.5, d: 0.4, color: '#2f6f6a', faces: ['north', 'east', 'west', 'up', 'down'] })
  k.slab({ x: u, y: WALK + 1.24, z: v - 0.12, w: 0.56, h: 0.44, d: 0.05, color: '#214d4a' })
  for (let i = 0; i < 7; i++) k.bit({ x: u - 0.23 + i * 0.076, y: WALK + 1.16 + (i % 3) * 0.015, z: v + 0.05, w: 0.062, h: 0.28 + (i % 3) * 0.03, d: 0.2, color: ['#d9573c', '#f1e5c8', '#e0a83c', '#6d3b52', '#8fb4c4', '#4b5a33', '#c9853f'][i] })
  for (const side of [-1, 1]) k.bit({ x: u + side * 0.29, y: WALK + 1.24, z: v + 0.2, w: 0.05, h: 0.5, d: 0.03, color: CREAM })
  for (const side of [-1, 1]) k.bit({ x: u, y: WALK + 1.24 + side * 0.235, z: v + 0.2, w: 0.62, h: 0.04, d: 0.03, color: CREAM })
  const roof = (s, q) => k.place(u + s * 0.4, WALK + 1.48, v + q * 0.28), ridge = q => k.place(u, WALK + 1.78, v + q * 0.28)
  for (const side of [-1, 1]) {
    const slope = [roof(side, -1), roof(side, 1), ridge(1), ridge(-1)]
    set.opaque.quad(side > 0 ? slope.reverse() : slope, '#b5432f', white)
  }
  for (const q of [-1, 1]) { const end = [roof(-1, q), roof(1, q), ridge(q), ridge(q * 0.999)]; set.opaque.quad(q > 0 ? end : end.reverse(), CREAM, white) }
  k.lamp({ x: DOOR, y: 2.3, z: deep + 0.7, color: '#ffe2ae', power: 38, distance: 10 })
  carpet(k, '#4c5a4a')
  return {
    solids: [
      ...[-1, 1].map(side => ({ u: DOOR + side * 1.12, v: deep - 0.2, hx: 0.22, hz: 0.22, height: top, tag: 'lobby-column' })),
      { u: -1.05, v: 0.5, hx: 1.15, hz: 0.25, height: 0.9, tag: 'bench' },
      { u, v, hx: 0.3, hz: 0.2, height: 2, tag: 'book-box' },
    ],
    covers: [{ u: DOOR, v: deep / 2, hx: 1.5, hz: deep / 2 + 0.05, y: top - 0.1, height: 1 }],
  }
}

/** HOTEL, straight strokes on a grid three wide and five high. */
const STROKES = {
  H: [[0, 0, 1, 5], [2, 0, 1, 5], [1, 2, 1, 1]], O: [[0, 0, 1, 5], [2, 0, 1, 5], [1, 0, 1, 1], [1, 4, 1, 1]], T: [[0, 0, 3, 1], [1, 1, 1, 4]],
  E: [[0, 0, 1, 5], [1, 0, 2, 1], [1, 2, 1.4, 1], [1, 4, 2, 1]], L: [[0, 0, 1, 5], [1, 4, 2, 1]],
}
/** Red canvas and brass at the door, and five letters you can read from the avenue. */
function hotelDoor(k) {
  const y = 2.98, deep = 2.5, half = 1.5
  k.slab({ x: DOOR, y, z: deep / 2, w: half * 2, h: 0.3, d: deep, color: '#7d1f2a' })
  for (const dy of [-0.14, 0.14]) k.bit({ x: DOOR, y: y + dy, z: deep / 2 + 0.01, w: half * 2 + 0.05, h: 0.035, d: deep + 0.03, color: BRASS })
  for (let i = 0; i < 9; i++) k.glow({ x: DOOR - 1.32 + i * 0.33, y, z: deep + 0.02, w: 0.085, h: 0.085, d: 0.05, color: '#ffe2a0' })
  for (const side of [-1, 1]) for (let i = 0; i < 7; i++) k.glow({ x: DOOR + side * (half + 0.02), y, z: 0.25 + i * 0.33, w: 0.05, h: 0.085, d: 0.085, color: '#ffe2a0' })
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) k.glow({ x: DOOR - 0.9 + i * 0.9, y: y - 0.165, z: 0.5 + j * 0.75, w: 0.15, h: 0.04, d: 0.15, color: '#ffdca0' })
  // The blade: neon on both cheeks, down two floors of brick.
  const u = -3.1, z = 0.92, low = 4.55, tall = 5.1, w = 0.24, d = 1.08
  k.slab({ x: u, y: low + tall / 2, z, w, h: tall, d, color: '#5a1a24' })
  for (const at of [low + 0.5, low + tall - 0.5]) k.bit({ x: u, y: at, z: 0.2, w: 0.08, h: 0.08, d: 0.44, color: IRON })
  for (const side of [-1, 1]) {
    const face = u + side * (w / 2 + 0.02), edge = u + side * (w / 2 + 0.01)
    for (const v of [z - d / 2 + 0.05, z + d / 2 - 0.05]) k.glow({ x: edge, y: low + tall / 2, z: v, w: 0.02, h: tall - 0.1, d: 0.035, color: '#ffc46b' })
    for (const at of [low + 0.05, low + tall - 0.05]) k.glow({ x: edge, y: at, z, w: 0.02, h: 0.035, d: d - 0.1, color: '#ffc46b' })
    for (const [i, letter] of [...'HOTEL'].entries()) {
      const top = low + tall - 0.24 - i * 0.95, cell = 0.155
      for (const [cx, cy, cw, ch] of STROKES[letter]) {
        // The strokes run left to right for whoever is looking at that side.
        const across = (cx + cw / 2 - 1.5) * 0.24 * -side
        k.glow({ x: face, y: top - (cy + ch / 2) * cell, z: z + across, w: 0.025, h: ch * cell - 0.02, d: cw * 0.24 - 0.02, color: '#ff5a45' })
      }
    }
  }
  k.lamp({ x: u, y: 6.4, z: 2.1, color: '#ff6a50', power: 30, distance: 11 })
  // A brass cart by the wall with somebody's whole tour on it.
  const cu = -3.1, cv = 0.62
  k.slab({ x: cu, y: WALK + 0.24, z: cv, w: 1.16, h: 0.1, d: 0.56, color: '#7d1f2a' })
  for (const a of [-1, 1]) for (const b of [-1, 1]) k.tube({ x: cu + a * 0.45, y: WALK + 0.1, z: cv + b * 0.2, r: 0.09, h: 0.06, seg: 8, color: '#22262a' })
  for (const a of [-1, 1]) for (const b of [-1, 1]) k.tube({ x: cu + a * 0.52, y: WALK + 0.95, z: cv + b * 0.22, r: 0.022, h: 1.34, seg: 6, color: '#d1a84e' })
  for (const b of [-1, 1]) k.bit({ x: cu, y: WALK + 1.62, z: cv + b * 0.22, w: 1.08, h: 0.045, d: 0.045, color: '#d1a84e' })
  for (const a of [-1, 1]) k.bit({ x: cu + a * 0.52, y: WALK + 1.62, z: cv, w: 0.045, h: 0.045, d: 0.44, color: '#d1a84e' })
  for (const [du, dy, sw, sh, color] of [[-0.2, 0, 0.62, 0.36, '#8a5a34'], [0.33, 0, 0.3, 0.56, '#2f4f4a'], [-0.2, 0.36, 0.54, 0.3, '#c9a05a'], [-0.16, 0.66, 0.4, 0.2, '#34373c']]) {
    k.slab({ x: cu + du, y: WALK + 0.29 + dy + sh / 2, z: cv, w: sw, h: sh, d: 0.4, color })
    k.bit({ x: cu + du, y: WALK + 0.29 + dy + sh / 2, z: cv + 0.205, w: 0.09, h: 0.06, d: 0.02, color: '#d1a84e' })
  }
  k.lamp({ x: DOOR, y: 2.7, z: deep + 0.3, color: '#ffd292', power: 46, distance: 11 })
  carpet(k, '#a02c2f')
  return {
    solids: [{ u: cu, v: cv, hx: 0.6, hz: 0.3, height: 1.7, tag: 'luggage-cart' }],
    covers: [{ u: DOOR, v: deep / 2, hx: half, hz: deep / 2, y: y - 0.2, height: 0.4 }, { u, v: z, hx: w / 2, hz: d / 2, y: low, height: tall }],
  }
}

/** From the doors to the kerb, with a bound edge. */
function carpet(k, color) {
  k.mat({ x: DOOR, y: WALK + 0.006, z: 3.05, w: 1.62, d: 6, color: CREAM })
  k.mat({ x: DOOR, y: WALK + 0.012, z: 3.05, w: 1.46, d: 5.84, color })
}

const COVERS = { canopy, marquee, portico, hotel: hotelDoor }

/** Long numerals, as they are painted for drivers: three wide, five deep. */
const DIGITS = { 1: [[1, 0, 1, 5], [0.35, 0, 0.65, 1]], 5: [[0, 0, 3, 1], [0, 1, 1, 1], [0, 2, 3, 1], [2, 3, 1, 1], [0, 4, 3, 1]] }
/** The speed the job asks for, ahead of the stop, read from the driver's seat. `yaw` is the way you are driving. */
export function paintSpeed(b, rect, { x, z, yaw }) {
  const c = Math.cos(yaw), s = Math.sin(yaw), across = 0.27, along = 0.56
  // Up the page is the way you are going; the driver's right is -c, +s.
  const mark = (u, v, w, d, color, y) => b.plane({ x: x - u * c + v * s, y: ROAD_Y + y, z: z + u * s + v * c, ry: -yaw, w, d, color, rect })
  for (const [i, digit] of ['1', '5'].entries()) for (const [cx, cy, cw, ch] of DIGITS[digit]) {
    mark((i - 0.5) * 1.12 + (cx + cw / 2 - 1.5) * across, (2.5 - cy - ch / 2) * along, cw * across, ch * along, '#e9dfc4', 0.013)
  }
  for (const v of [-1, 1]) mark(0, v * 2.05, 2.5, 0.2, '#e0a83c', 0.013)
}

/** Where the envelope goes over: a bay along the kerb, open to the traffic. */
function paintStand(k, b, rect) {
  const line = (u, v, w, d) => b.plane({ ...k.place(u, ROAD_Y + 0.013, KERB + v), ry: k.yaw, w, d, color: '#e0a83c', rect })
  line(0, 0.16, 10.4, 0.14)
  for (const u of [-5.2, 5.2]) line(u, 1.2, 0.14, 2.2)
  for (let i = 0; i < 6; i++) line(-4.55 + i * 1.82, 2.3, 0.95, 0.14)
}

/** Everything outside one address. Returns what is solid, in the street's own metres. */
export function buildLobby(set, atlas, { house, cover, marks = [] }) {
  const white = atlas.uv('white'), { yaw, place } = lobbyFrame(house)
  const k = { ...tools(set, atlas, place, yaw), yaw }
  const { solids, covers } = COVERS[cover](k, set, white)
  paintStand(k, set.opaque, white)
  for (const mark of marks) paintSpeed(set.opaque, white, mark)
  const flat = ({ u, v }) => { const { x, z } = place(u, 0, v); return { x, z } }
  const out = solids.map(({ u, v, r, ...solid }) => r ? { type: 'circle', ...flat({ u, v }), r, ...solid } : { type: 'box', ...flat({ u, v }), ry: yaw, ...solid })
  // The walking camera stops under the cover, the way it does at a shop awning.
  out[0].overhangs = covers.map(({ u, v, ...box }) => ({ type: 'box', tag: 'awning', ...flat({ u, v }), ry: yaw, ...box }))
  return out
}

/** A row of brownstones with somebody waiting outside one of them. */
export function buildLobbyRow(set, atlas, propsData, landmark) {
  const { rows, trees, lobby } = landmark.frontage
  const colliders = buildMusicVenue(set, atlas, propsData, landmark)
  for (const tree of trees) colliders.push(streetTree(set, atlas, tree))
  colliders.push(...buildLobby(set, atlas, { house: rows.find(({ shops }) => shops), ...lobby }))
  return colliders
}
