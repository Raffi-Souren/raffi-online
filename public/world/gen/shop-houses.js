/**
 * The four shops you can walk into (world.json `storefronts`) each get a
 * building of their own, and one thing on it you could describe over the phone:
 * a barber's with a face and a flat top, a coat on a hanger the size of a van,
 * a station that knows what time it is, a cantina under a star.
 *
 * Measured in the shop's own meters: `u` along the front, `v` out into the
 * street. The doorstep, the door and the way in are where they always were.
 */
import { makeRng } from '../engine/state.js'
import { groundKit } from './grounds.js'
import { tools } from './shop-rooms.js'

/** `w` across the front, `d` back from the street, `h` to the roof, `g` to the first floor. */
export const HOUSES = {
  barber: { w: 10, d: 12, h: 11.8, g: 4.5, deep: 2.4 },
  thrift: { w: 12, d: 13, h: 8.8, g: 4.4, deep: 2.2 },
  'atlantic-terminal': { w: 24, d: 12, h: 9.4, g: 0, deep: 0 },
  venue: { w: 16, d: 11, h: 5.3, g: 5.3, deep: 2.2 },
}
/** Where the face looks out, over the shop. */
export const EYES = { u: 1.95, y: 8.35, r: 1.18 }
export const JACKET = { u: 4.3, v: -2.6, y: 13.1, w: 6, h: 6 }
export const CLOCK = { y: 10.7, r: 1.35, v: 0.42 }
export const STAR = { u: -5.4, v: -1.2, y: 9.3, r: 1.5 }
export const PATIO = { u0: -21.4, u1: -8.4, v0: -10.6, v1: -0.4 }
/** The three tall windows of the station, and the ones round its sides. */
export const ARCH = { w: 4.4, h: 6, y: 4.05, step: 7.3 }

/** A front's own frame: meters along it and out from it, to meters in the city. */
export function frameOf({ x, z, ry = 0 }) {
  const c = Math.cos(ry), s = Math.sin(ry)
  return (u, y, v) => ({ x: x + u * c - v * s, y, z: z + u * s + v * c })
}

function kitFor(set, atlas, front) {
  const place = frameOf(front), ground = groundKit(set, atlas), ry = front.ry || 0
  const k = { ...ground, ...tools(set, atlas, place, ry), city: ground, place, ry }
  k.put = (tag, u, v, hu, hv, height) => { const p = place(u, 0, v); ground.solid(tag, p.x, p.z, hu, hv, height, ry) }
  /** Paving, in the shop's meters. Fronts face the road squarely, so it stays a rectangle. */
  k.floor = (tile, u0, u1, v0, v1, how) => {
    const p = place(u0, 0, v0), q = place(u1, 0, v1)
    ground.lay(tile, { x0: Math.min(p.x, q.x), x1: Math.max(p.x, q.x), z0: Math.min(p.z, q.z), z1: Math.max(p.z, q.z) }, how)
  }
  k.pane = (o) => set.alpha.billboard({ ...place(o.x, o.y, o.z), w: o.w, h: o.h, ry: ry + (o.turn || 0), color: '#ffffff', rect: atlas.uv('shop-glass') })
  /** A lit window. It waits for dusk, and not every one is home. */
  k.late = (o, lightAt) => set.emissive.billboard({ ...place(o.x, o.y, o.z), w: o.w, h: o.h, ry: ry + (o.turn || 0), color: o.color || '#ffd89c', rect: atlas.uv('litwindow'), emissive: true, lightAt })
  return k
}

/** A wall with holes in it, `thick` back from the front. */
function wall(k, { u0, u1, y0, y1, thick = 0.4, color, rect, openings }) {
  let at = u0
  const piece = (a, b, c, e) => { if (b - a > 0.01 && e - c > 0.01) k.slab({ x: (a + b) / 2, y: (c + e) / 2, z: -thick / 2, w: b - a, h: e - c, d: thick, color, rect }) }
  for (const { u, w, y, top } of openings) { piece(at, u - w / 2, y0, y1); piece(u - w / 2, u + w / 2, y0, y); piece(u - w / 2, u + w / 2, top, y1); at = u + w / 2 }
  piece(at, u1, y0, y1)
}

/** The shop itself: a floor to stand things on, a back wall, light in the ceiling, glass in front. */
function room(k, { w, d, h, g, deep }, { front, brick, tint = '#ffffff', inside, floor, frame, openings }) {
  const { atlas } = k, half = w / 2
  wall(k, { u0: -half, u1: half, y0: 0, y1: g, color: front, openings })
  // Behind the room, and over it.
  const rect = atlas.uv(brick)
  k.slab({ y: h / 2, z: -(d + deep) / 2, w, h, d: d - deep, color: tint, rect, topColor: '#6d6a63', topRect: k.white, faces: ['east', 'west', 'north', 'up'] })
  if (h > g + 0.1) k.slab({ y: (g + h) / 2, z: -deep / 2, w, h: h - g, d: deep, color: tint, rect, topColor: '#6d6a63', topRect: k.white, faces: ['east', 'west', 'south', 'up'] })
  for (const s of [-1, 1]) k.slab({ x: s * (half - 0.15), y: g / 2, z: -(deep + 0.4) / 2, w: 0.3, h: g, d: deep - 0.4, color: tint, rect })
  k.slab({ y: g / 2, z: -deep + 0.03, w: w - 0.6, h: g, d: 0.06, color: inside, faces: ['south'] })
  k.slab({ y: 0.06, z: -(deep + 0.4) / 2, w: w - 0.6, h: 0.12, d: deep - 0.4, color: floor, faces: ['up'] })
  k.slab({ y: g - 0.2, z: -(deep + 0.4) / 2, w: w - 0.6, h: 0.1, d: deep - 0.4, color: '#efe6d2', faces: ['down'] })
  k.glow({ y: 3.42, z: -deep * 0.55, w: w - 2, h: 0.05, d: 0.2, color: '#fff0cf', faces: ['down', 'south'] })
  for (const o of openings) {
    const mid = (o.y + o.top) / 2, tall = o.top - o.y
    for (const s of [-1, 1]) k.bit({ x: o.u + s * (o.w / 2 - 0.05), y: mid, z: -0.02, w: 0.1, h: tall, d: 0.14, color: frame })
    for (const y of [o.y + 0.05, o.top - 0.05]) k.bit({ x: o.u, y, z: -0.02, w: o.w, h: 0.1, d: 0.14, color: frame })
    if (o.door) {
      k.bit({ x: o.u, y: 0.5, z: -0.06, w: o.w - 0.2, h: 0.8, d: 0.07, color: frame }); k.bit({ x: o.u + o.w / 2 - 0.26, y: 1.2, z: 0.03, w: 0.05, h: 0.5, d: 0.08, color: '#c9a45a' })
      k.slab({ x: o.u, y: 0.05, z: 0.3, w: o.w + 0.5, h: 0.1, d: 0.6, color: '#c8bfae' })
    } else k.slab({ x: o.u, y: o.y - 0.05, z: 0.08, w: o.w + 0.2, h: 0.1, d: 0.26, color: frame })
    k.pane({ x: o.u, y: mid, z: -0.08, w: o.w - 0.2, h: tall - 0.1 })
  }
  k.lamp({ y: 2.7, z: 0.9, color: '#ffd9a0', power: 13, distance: 13 })
  k.put('storefront-house', 0, -d / 2, half, d / 2, h)
}

/** Two lengths of awning cloth and what hangs off the front of it. */
function awning(k, { u, w, y, out = 1.25, colors, drop = 0.7 }) {
  const n = Math.max(2, Math.round(w / 0.55))
  for (let i = 0; i < n; i++) {
    const a = u - w / 2 + w * i / n, b = a + w / n, color = colors[i % colors.length], p = k.place, back = y, low = y - drop
    k.set.opaque.quad([p(a, low, out), p(b, low, out), p(b, back, 0.04), p(a, back, 0.04)], color, k.white)
    k.fine.quad([p(b, low - 0.02, out), p(a, low - 0.02, out), p(a, back - 0.02, 0.04), p(b, back - 0.02, 0.04)], color, k.white)
    k.fine.quad([p(a, low - 0.24, out), p(b, low - 0.24, out), p(b, low, out), p(a, low, out)], color, k.white)
  }
}

function barberChair(k, x, z, turn = 0) {
  k.turned({ x, y: 0.12, z, color: '#b9bcc0', profile: [[0.34, 0], [0.34, 0.05], [0.09, 0.1], [0.08, 0.42]] })
  k.bit({ x, y: 0.62, z, w: 0.6, h: 0.16, d: 0.58, turn, color: '#8d2329' }); k.tilted({ x, y: 1.06, z: z - 0.3, w: 0.56, h: 0.8, d: 0.12, tilt: -0.16, color: '#8d2329' }); k.bit({ x, y: 1.55, z: z - 0.38, w: 0.3, h: 0.18, d: 0.12, color: '#a13139' })
  for (const s of [-1, 1]) k.bit({ x: x + s * 0.34, y: 0.86, z: z + 0.02, w: 0.08, h: 0.08, d: 0.5, color: '#e9e4d6' })
  k.bit({ x, y: 0.34, z: z + 0.46, w: 0.44, h: 0.06, d: 0.24, color: '#b9bcc0' })
}

/** FRESH LINE. The building got a cut too: the hedge on the roof is a flat top, tight at the sides. */
function barber(k, H) {
  const half = H.w / 2
  room(k, H, {
    front: '#ece6da', brick: 'flat/brick-red', inside: '#cfe0dc', floor: '#d8d2c2', frame: '#8d2329',
    openings: [{ u: -2.9, w: 3.1, y: 0.8, top: 3.1 }, { u: 0, w: 1.5, y: 0.02, top: 2.7, door: true }, { u: 2.9, w: 3.1, y: 0.8, top: 3.1 }],
  })
  for (let i = 0; i < 12; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2) k.mat({ x: -4.3 + i * 0.78, y: 0.13, z: -0.9 - j * 0.78, w: 0.78, d: 0.78, color: '#2a2d30' })
  for (const s of [-1, 1]) { barberChair(k, s * 2.9, -1.35); k.slab({ x: s * 2.9, y: 1.95, z: -2.3, w: 2.2, h: 1.5, d: 0.05, color: '#f2f7f5' }); k.bit({ x: s * 2.9, y: 1.12, z: -2.22, w: 2.5, h: 0.1, d: 0.34, color: '#6b4a32' }); for (let i = 0; i < 5; i++) k.tube({ x: s * 2.9 - 0.8 + i * 0.4, y: 1.28, z: -2.2, r: 0.05, h: 0.22, seg: 6, color: ['#3aa0c8', '#d8523d', '#efe6d2', '#4c9a6b', '#d8a33c'][i] }) }
  // Ears, in the same brick as the face.
  for (const s of [-1, 1]) k.turned({ x: s > 0 ? half : -half - 0.34, y: 7.75, z: -1.5, seg: 12, across: true, color: '#a9683f', profile: s > 0 ? [[1.1, 0], [0.95, 0.3], [0.02, 0.34]] : [[0.02, 0], [0.95, 0.04], [1.1, 0.34]] })
  // The hedge: a skin fade, a taper, then height. Somebody shaves the part back in on Saturdays.
  const y = H.h
  k.slab({ y: y + 0.1, z: -H.d / 2, w: H.w + 0.5, h: 0.2, d: H.d + 0.5, color: '#4d3327' })
  for (const [low, h, out, color, top] of [[0.2, 0.5, 0, '#5c4433', '#5c4433'], [0.7, 0.5, 0.06, '#3f4a33', '#3f4a33'], [1.2, 0.7, 0.16, '#3d5a35', '#3d5a35'], [1.9, 1.7, 0.34, '#4c7a40', '#639a52']]) k.slab({ y: y + low + h / 2, z: -2.3, w: H.w - 0.2 + out * 2, h, d: 4.2 + out * 2, color, topColor: top, topRect: k.white })
  const rng = makeRng('flat-top')
  for (let i = 0; i < 13; i++) for (const v of [0.1, -4.7]) k.ball({ x: -5 + i * 0.83, y: y + rng.range(2.3, 3.3), z: v + rng.range(-0.1, 0.1), r: rng.range(0.42, 0.6), seg: 5, rings: 3, color: rng.pick(['#4c7a40', '#568746', '#639a52']) })
  k.bit({ x: 2.6, y: y + 2.85, z: 0.52, w: 0.16, h: 1.5, d: 0.3, turn: 0, color: '#2c3a26' })
  // The eyes are windows, and somebody lives behind them.
  for (const s of [-1, 1]) k.late({ x: s * EYES.u, y: EYES.y, z: 0.07, w: 1.24, h: 1.5, color: '#ffe2a8' }, 0.16)
  for (const u of [-2.9, 2.9]) awning(k, { u, w: 3.5, y: 3.42, out: 0.95, drop: 0.5, colors: ['#8d2329', '#f4ecd8'] })
  // Benches for the argument.
  for (const s of [-1, 1]) { k.bit({ x: s * 3.4, y: 0.46, z: 0.62, w: 1.9, h: 0.08, d: 0.42, color: '#8d2329' }); for (const e of [-1, 1]) k.bit({ x: s * 3.4 + e * 0.8, y: 0.22, z: 0.62, w: 0.08, h: 0.44, d: 0.36, color: '#2a2d30' }); k.put('bench', s * 3.4, 0.62, 0.95, 0.21, 0.5) }
}

/** A shape in a coat, no head. */
function mannequin(k, x, z, coat, trousers) {
  k.turned({ x, y: 0.12, z, seg: 7, sz: 0.62, color: trousers, profile: [[0.16, 0], [0.18, 0.5], [0.22, 0.86]] }); k.turned({ x, y: 0.94, z, seg: 8, sz: 0.62, color: coat, profile: [[0.27, 0], [0.24, 0.3], [0.32, 0.62], [0.12, 0.74]] }); k.ball({ x, y: 1.76, z, r: 0.07, seg: 5, rings: 3, color: '#c9a45a' })
  for (const s of [-1, 1]) k.bit({ x: x + s * 0.32, y: 1.26, z, w: 0.1, h: 0.6, d: 0.14, color: coat })
}
const RAIL = ['#b5402f', '#e0a83c', '#2f6f73', '#e9dfc8', '#7a3b46', '#4c6b41', '#2c3a52', '#d98a5c', '#8fb7b4']
/** A rolling rail. Everything on it is somebody's favorite, once. */
function rack(k, x, z, long, seed, turn = 0) {
  const rng = makeRng('rack:' + seed), c = Math.cos(turn), s = Math.sin(turn), at = (u, v = 0) => ({ x: x + u * c - v * s, z: z + u * s + v * c })
  for (const e of [-1, 1]) { k.bit({ ...at(e * long / 2), y: 0.85, w: 0.05, h: 1.7, d: 0.05, color: '#23292b' }); k.bit({ ...at(e * long / 2), y: 0.06, w: 0.06, h: 0.08, d: 0.6, turn, color: '#23292b' }) }
  k.bit({ ...at(0), y: 1.68, w: long, h: 0.05, d: 0.05, turn, color: '#23292b' })
  for (let i = 0, n = Math.floor(long / 0.17); i < n; i++) { const h = rng.range(0.72, 1.1); k.bit({ ...at((i - (n - 1) / 2) * 0.17), y: 1.6 - h / 2, w: 0.1, h, d: rng.range(0.42, 0.52), turn, color: rng.pick(RAIL) }) }
}

/** ATLANTIC AVE THRIFT: racks in the yard, washing across the front, and the coat. */
function thrift(k, H) {
  const half = H.w / 2, gold = '#c9a45a', green = '#2f4a3a', rng = makeRng('thrift-house')
  room(k, H, {
    front: green, brick: 'flat/brick-grey', tint: '#b9c7ae', inside: '#d9c79c', floor: '#8a6442', frame: gold,
    openings: [{ u: -3.5, w: 4, y: 0.6, top: 3.1 }, { u: 0, w: 1.6, y: 0.02, top: 2.7, door: true }, { u: 3.5, w: 4, y: 0.6, top: 3.1 }],
  })
  for (const [u, coat, trousers] of [[-4.6, '#b5402f', '#2c3a52'], [-3.4, '#e0a83c', '#3b3d40'], [-2.3, '#2f6f73', '#d9c79c'], [2.5, '#6d88a3', '#2c3a52'], [4.5, '#7a3b46', '#e2d8c2']]) mannequin(k, u, -1.1, coat, trousers)
  k.bit({ x: 3.5, y: 0.5, z: -1.3, w: 0.95, h: 0.76, d: 0.7, color: '#5b3f2a' }); k.glow({ x: 3.5, y: 0.56, z: -0.93, w: 0.62, h: 0.46, d: 0.02, color: '#bfe3e8', faces: ['south'] })
  for (const [y, h, out, color] of [[H.g, 0.22, 0.16, gold], [H.h - 0.35, 0.5, 0.22, green], [H.h, 0.2, 0.42, gold]]) k.slab({ y, z: -H.d / 2, w: H.w + out * 2, h, d: H.d + out * 2, color })
  for (let i = 0; i < 4; i++) {
    const u = -4.35 + i * 2.9
    for (const [w, h, z, color] of [[1.5, 2.2, 0.05, gold], [1.26, 1.96, 0.08, '#20303a']]) k.slab({ x: u, y: 6.5, z, w, h, d: 0.08, color, faces: ['south', 'east', 'west', 'up', 'down'] })
    k.bit({ x: u, y: 6.5, z: 0.13, w: 1.26, h: 0.07, d: 0.04, color: gold }); if (i !== 2) k.late({ x: u, y: 6.5, z: 0.125, w: 1.2, h: 1.9 }, 0.2 + i * 0.17)
  }
  for (const u of [-3.5, 3.5]) awning(k, { u, w: 4.4, y: 3.42, out: 1, drop: 0.5, colors: ['#2f6f5a', '#f0e2bd'] })
  // Washing line, second floor to second floor: some of it is for sale.
  for (const s of [-1, 1]) k.bit({ x: s * (half - 0.2), y: 5.3, z: 0.5, w: 0.07, h: 0.07, d: 1, color: '#23292b' })
  k.bit({ y: 5.28, z: 0.95, w: H.w - 0.4, h: 0.025, d: 0.025, color: '#e9dfc8' })
  for (let i = 0; i < 9; i++) {
    const u = -4.9 + i * 1.22, color = rng.pick(RAIL), w = 0.62, h = rng.range(0.66, 0.95)
    k.bit({ x: u, y: 5.25 - h / 2, z: 0.95, w, h, d: 0.04, color }); for (const s of [-1, 1]) k.bit({ x: u + s * (w / 2 + 0.1), y: 5.1, z: 0.95, w: 0.24, h: 0.28, d: 0.04, color })
  }
  // The coat: bent wire, two legs down to the roof, visible from Court.
  const { u, v, y, h } = JACKET, wire = '#d8c48c', arm = (z0, y0, z1, y1) => { const long = Math.hypot(z1 - z0, y1 - y0); k.tilted({ x: u, y: (y0 + y1) / 2, z: (z0 + z1) / 2, w: 0.2, h: 0.2, d: long, tilt: -Math.atan2(y1 - y0, z1 - z0), color: wire }) }
  arm(v, y + 2.9, v + 3.1, y + 1.7); arm(v, y + 2.9, v - 3.1, y + 1.7); arm(v - 3.1, y + 1.7, v + 3.1, y + 1.7)
  k.bit({ x: u, y: y + 3.2, z: v, w: 0.2, h: 0.7, d: 0.2, color: wire })
  for (const [a, b] of [[0, 3.75], [0.45, 4.05], [0.8, 3.75], [0.62, 3.35]].entries()) k.bit({ x: u, y: y + b[1], z: v + b[0], w: 0.2, h: a === 1 ? 0.2 : 0.5, d: a === 1 ? 0.9 : 0.2, color: wire })
  for (const s of [-1, 1]) k.slab({ x: u, y: H.h + (y - h / 2 - H.h) / 2 + 0.9, z: v + s * 1.5, w: 0.22, h: y - h / 2 - H.h + 1.8, d: 0.22, color: '#23292b' })
  // The yard, both sides: racks, crates, an armchair with a lamp that works.
  for (const [a, b] of [[-half - 9, -half], [half, half + 9]]) { k.floor('sidewalk', a, b, -9.4, -0.2, { color: '#d9c9ac', span: 9 }) }
  for (const [x, z, long, i] of [[-8.6, -2.2, 3.2, 1], [-12.4, -2.4, 3, 2], [-9.6, -5.4, 3.4, 3], [8.8, -2.2, 3.2, 4], [12.4, -5.2, 3, 5]]) { rack(k, x, z, long, i); k.put('clothes-rack', x, z, long / 2, 0.3, 1.7) }
  for (const [i, x] of [-13.6, -12.7, -11.8].entries()) { k.bit({ x, y: 0.2, z: -5.6, w: 0.7, h: 0.4, d: 0.5, color: ['#d98a3d', '#4b7394', '#c0453a'][i] }); for (let j = 0; j < 6; j++) k.bit({ x: x - 0.26 + j * 0.1, y: 0.36, z: -5.6, w: 0.03, h: 0.34, d: 0.42, color: rng.pick(RAIL) }) }
  k.put('crate', -12.7, -5.6, 1.3, 0.28, 0.5)
  k.bit({ x: 10.9, y: 0.4, z: -7.6, w: 1.1, h: 0.4, d: 0.95, color: '#b06a3c' }); k.bit({ x: 10.9, y: 0.85, z: -8, w: 1.1, h: 0.9, d: 0.24, color: '#b06a3c' }); for (const s of [-1, 1]) k.bit({ x: 10.9 + s * 0.56, y: 0.55, z: -7.6, w: 0.2, h: 0.6, d: 0.9, color: '#9a5a32' }); k.put('armchair', 10.9, -7.7, 0.66, 0.56, 1.2)
  k.tube({ x: 12.2, y: 0.8, z: -7.9, r: 0.03, h: 1.6, seg: 6, color: gold }); k.turned({ x: 12.2, y: 1.55, z: -7.9, color: '#f0d9a4', profile: [[0.34, 0], [0.2, 0.36]] }); k.bulb({ x: 12.2, y: 1.6, z: -7.9, r: 0.1, color: '#ffe6b0' }); k.lamp({ x: 12.2, y: 1.7, z: -7.9, color: '#ffd9a0', power: 8, distance: 9 })
}

/** ATLANTIC TERMINAL: limestone, three tall windows a side, a copper roof, and the right time. */
function terminal(k, H) {
  const half = H.w / 2, stone = '#ddd2ba', dark = '#1f3b57', copper = '#5f9f8b', b = k.set.opaque, p = k.place
  k.slab({ y: H.h / 2, z: -H.d / 2, w: H.w, h: H.h, d: H.d, color: '#ffffff', rect: k.atlas.uv('flat/stone-cream'), topRect: k.white, topColor: '#7c776c' })
  for (const [y, h, out, color] of [[0.45, 0.9, 0.14, '#a99f8a'], [H.h - 1.05, 0.24, 0.2, stone], [H.h - 0.1, 0.46, 0.52, stone]]) k.slab({ y, z: -H.d / 2, w: H.w + out * 2, h, d: H.d + out * 2, color })
  // Piers between the windows, on every side of it.
  for (const u of [-1.5, -0.5, 0.5, 1.5]) for (const v of [0, -H.d]) k.slab({ x: u * ARCH.step, y: H.h / 2, z: v, w: 1.5, h: H.h - 0.6, d: 0.5, color: stone })
  for (const s of [-1, 1]) for (const v of [-0.6, -H.d / 2, -H.d + 0.6]) k.slab({ x: s * half, y: H.h / 2, z: v, w: 0.5, h: H.h - 0.6, d: 1.3, color: stone })
  // Copper, gone green, with a flat on top.
  const low = H.h + 0.12, high = low + 2.5, eave = [half + 0.3, 0.3, -H.d - 0.3], flat = [half - 3, -3, -H.d + 3]
  const ring = (y, [x, near, far]) => [p(-x, y, near), p(x, y, near), p(x, y, far), p(-x, y, far)], A = ring(low, eave), B = ring(high, flat)
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; b.quad([A[i], A[j], B[j], B[i]], i % 2 ? '#549180' : copper, k.white) }
  b.quad([B[0], B[1], B[2], B[3]], '#6fae9a', k.white)
  for (let i = 0; i < 11; i++) { const u = -10 + i * 2; if (Math.abs(u) > 2.4) k.tilted({ x: u * 0.88, y: (low + high) / 2 + 0.05, z: -1.32, w: 0.07, h: 0.07, d: 4.1, tilt: Math.atan2(high - low, 3.3), color: '#4a8474' }) }
  // The clock stands out of the roof in its own stone, over the door.
  k.slab({ y: CLOCK.y - 0.2, z: -1.4, w: 3.9, h: 3.9, d: 3.4, color: stone }); k.slab({ y: CLOCK.y + 1.9, z: -1.4, w: 4.4, h: 0.3, d: 3.9, color: copper })
  // Doors under a steel canopy hung on two chains.
  for (const s of [-1, 1]) {
    k.slab({ x: s * 0.86, y: 1.35, z: 0.1, w: 1.6, h: 2.7, d: 0.14, color: dark }); k.pane({ x: s * 0.86, y: 1.6, z: 0.19, w: 1.2, h: 1.9 }); k.glow({ x: s * 0.86, y: 1.6, z: 0.175, w: 1.2, h: 1.9, d: 0.01, color: '#ffe3b0', faces: ['south'] }); k.bit({ x: s * 0.2, y: 1.25, z: 0.22, w: 0.05, h: 0.6, d: 0.06, color: '#c9a45a' })
    k.tilted({ x: s * 3, y: 4.35, z: 1.05, w: 0.05, h: 0.05, d: 2.4, tilt: 0.62, color: '#23292b' })
  }
  k.slab({ y: 3.35, z: 1.05, w: 7.2, h: 0.34, d: 2.1, color: dark }); k.glow({ y: 3.17, z: 1.05, w: 6.6, h: 0.03, d: 1.6, color: '#fff0cf', faces: ['down'] })
  k.lamp({ y: 2.9, z: 1.4, color: '#ffe3b0', power: 18, distance: 17 })
  // A green globe means open. It has never been red.
  for (const u of [-9.1, -5.4, 5.4, 9.1]) { k.tube({ x: u, y: 1.45, z: 0.55, r: 0.06, h: 2.9, seg: 6, color: '#1c2a36' }); k.bulb({ x: u, y: 3.06, z: 0.55, r: 0.25, seg: 9, rings: 6, color: '#7fe0a0' }); k.put('light-pole', u, 0.55, 0.07, 0.07, 3) }
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) for (const v of [0, -H.d]) k.late({ x: (i - 1) * ARCH.step + s * 0.85, y: 3.55, z: v ? v - 0.08 : 0.08, w: 1.5, h: 2.1, turn: v ? Math.PI : 0, color: '#ffdf9f' }, i === 1 ? 0.1 : 0.22)
  // Somebody is always early.
  k.put('storefront-house', 0, -H.d / 2, half + 0.1, H.d / 2, H.h)
}

/** CASA ESTRELLA: one floor, thick walls, blue trim, and the patio everybody means when they say the Casa. */
function casa(k, H) {
  const half = H.w / 2, clay = '#d88454', blue = '#2b6f8f', cream = '#f3e6c8', rng = makeRng('casa-house')
  room(k, H, {
    front: clay, brick: 'flat/stucco-cream', tint: clay, inside: '#8d3a2a', floor: '#a8623c', frame: blue,
    openings: [{ u: -5.2, w: 2.6, y: 0.95, top: 2.9 }, { u: -2, w: 1.7, y: 0.95, top: 2.9 }, { u: 0, w: 1.7, y: 0.02, top: 2.8, door: true }, { u: 2.4, w: 1.9, y: 0.95, top: 2.9 }, { u: 5.4, w: 2.6, y: 0.95, top: 2.9 }],
  })
  // Bottles and a low lamp through the glass.
  for (const x of [-5.2, 5.4]) { k.bit({ x, y: 1.5, z: -1.9, w: 2.6, h: 0.08, d: 0.3, color: '#5b3426' }); for (let i = 0; i < 9; i++) k.tube({ x: x - 1.1 + i * 0.27, y: 1.72, z: -1.9, r: 0.05, h: rng.range(0.26, 0.4), seg: 6, color: rng.pick(['#4c9a6b', '#d8a33c', '#c0453a', '#7fc0c8']) }) }
  // A stepped parapet, and beams through the wall under it.
  for (const [w, h] of [[H.w + 0.3, 0.5], [9.4, 1.15], [5.2, 1.7]]) k.slab({ y: H.h + h / 2 - 0.1, z: -0.3, w, h, d: 0.6, color: clay, topColor: cream })
  for (const [u, w] of [[-half + 0.2, 0.7], [half - 0.2, 0.7]]) k.slab({ x: u, y: H.h / 2, z: -0.1, w, h: H.h, d: 0.7, color: '#cb7747' })
  for (let i = 0; i < 9; i++) if (i !== 4) k.bit({ x: -7 + i * 1.75, y: 4.72, z: 0.26, w: 0.24, h: 0.24, d: 0.6, color: '#6b4028' })
  // Cut paper across the terrace is painted; these are the posts it ties to.
  for (const s of [-1, 1]) { k.tube({ x: s * 7.4, y: 1.95, z: 1.25, r: 0.06, h: 3.9, seg: 6, color: blue }); k.put('light-pole', s * 7.4, 1.25, 0.07, 0.07, 3.9) }
  for (const s of [-1, 1]) { k.bit({ x: s * 4.2, y: 0.22, z: 0.7, w: 0.7, h: 0.44, d: 0.7, color: '#b4532f' }); agave(k, s * 4.2, 0.42, 0.7, 0.62); k.put('planter', s * 4.2, 0.7, 0.35, 0.35, 0.9) }
  // The star. Sixteen points of punched tin with a lamp inside; the whole of Bergen can see it.
  const { u, v, y, r } = STAR
  k.slab({ x: u, y: (H.h + y) / 2, z: v, w: 0.2, h: y - H.h, d: 0.2, color: '#4a2f24' })
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2 + Math.PI / 8, long = i % 2 ? r : r * 0.62, at = (q, w, d) => k.place(u + Math.cos(q) * w, y + Math.sin(q) * w, v + d), tip = at(a, long, 0), color = i % 2 ? '#ffd27a' : '#ff9a5c'
    for (const s of [1, -1]) { const c = [at(a - 0.42, 0.5, 0), tip, tip, at(0, 0, s * 0.42)], e = [tip, at(a + 0.42, 0.5, 0), at(a + 0.42, 0.5, 0), at(0, 0, s * 0.42)]; for (const q of [c, e]) k.set.emissive.quad(s > 0 ? q : [q[1], q[0], q[3], q[3]], color, k.white) }
  }
  k.lamp({ x: u, y: y - 2.4, z: v + 1.8, color: '#ffc27a', power: 20, distance: 18 })
  // The patio.
  const { u0, u1, v0, v1 } = PATIO, mid = (u0 + u1) / 2, post = u1 - 4.4
  k.floor('cobble', u0, u1, v0, v1, { color: '#dca680', span: 10 })
  for (const [x, z, w, d] of [[u0, (v0 + v1) / 2, 0.4, v1 - v0], [mid, v0, u1 - u0, 0.4], [u0 + 2.6, v1, 5.2, 0.4], [u1 - 2.2, v1, 4.4, 0.4]]) { k.slab({ x, y: 0.5, z, w, h: 1, d, color: clay }); k.slab({ x, y: 1.05, z, w: w + 0.12, h: 0.12, d: d + 0.12, color: blue }); k.put('patio-wall', x, z, w / 2, d / 2, 1.1) }
  for (const [i, [x, z]] of [[-18.6, -3.4], [-18.4, -7.4], [-14.6, -8], [-10.8, -7.2]].entries()) {
    const at = k.place(x, 0, z)
    k.city.table(at.x, at.z, i * 0.3, { cloth: [['#d8472f', cream], ['#2f8f92', cream]][i % 2], wood: '#8a5a38' })
  }
  k.city.tree(k.place(-20.2, 0, -9.4).x, k.place(-20.2, 0, -9.4).z, { size: 0.8 })
  for (const [a, c] of [[[u0, v1], [u1, v0]], [[u0, v0], [u1, v1]], [[post, v1], [mid, v0]]]) { const [q, e] = [a, c].map(([x, z]) => ({ ...k.place(x, 0, z), y: 4.8 })); k.city.bulbs(q, e, { count: 12, sag: 0.8, colors: ['#ffe2a6', '#ff9d6b', '#8fd6c6'] }) }
  for (const [x, z] of [[u0, v0], [u0, v1], [u1, v0], [u1, v1], [mid, v0], [post, v1]]) k.tube({ x, y: 2.45, z, r: 0.06, h: 4.9, seg: 6, color: '#4a2f24' })
  k.lamp({ x: mid, y: 3, z: (v0 + v1) / 2, color: '#ffc27a', power: 18, distance: 17 })
  for (const [x, z] of [[u0 + 1.1, v1 - 1.1], [u1 - 1.1, v0 + 1.1], [u0 + 1.2, -5.4]]) { k.turned({ x, y: 0, z, color: '#b4532f', profile: [[0.32, 0], [0.46, 0.5], [0.4, 0.54]] }); agave(k, x, 0.5, z, 0.8); k.put('planter', x, z, 0.42, 0.42, 1) }
}
/** A rosette of stiff blue-green leaves. */
function agave(k, x, y, z, size) {
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * Math.PI * 2, up = i % 2 ? 0.95 : 0.55, out = i % 2 ? 0.55 : 0.95, c = Math.cos(a), s = Math.sin(a), side = 0.12 * size
    const base = [k.place(x - s * side, y, z + c * side), k.place(x + s * side, y, z - c * side)], tip = k.place(x + c * out * size, y + up * size, z + s * out * size)
    k.fine.quad([base[0], base[1], tip, tip], i % 2 ? '#6fa08c' : '#5b8c7b', k.white); k.fine.quad([base[1], base[0], tip, tip], i % 2 ? '#6fa08c' : '#5b8c7b', k.white)
  }
}

const BUILD = { barber, thrift, 'atlantic-terminal': terminal, venue: casa }

/** One shop's building. `front` is its line in world.json's `storefronts`. */
export function buildShopHouse(set, atlas, front) {
  const k = kitFor(set, atlas, front)
  BUILD[front.id](k, HOUSES[front.id])
  return k.city.solids
}
