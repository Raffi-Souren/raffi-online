/**
 * Red Hook: a working waterfront the neighbors took over. Boxes stacked in a
 * canyon with one mural across them, a ball field with food trucks along the
 * fence, a farm on the old truck lot, brick stores from when it was coffee and
 * rope, and a row of grain silos somebody wired up to the radio.
 *
 * Every position is here, in the city's own metres. What is painted hangs from
 * the same numbers (grounds-paint.js), and the tests drive the Yard Run through
 * it (tools/grounds.test.mjs).
 */
import { makeRng } from '../engine/state.js'
import { BOX, LOT, PAINT, buildStore, groundKit, stack } from './grounds.js'
import { emitProp } from './props.js'

/**
 * The old dock railroad, still in the stones. It calls at every stop of the
 * Yard Run, in order, so the rails lead to the next one. First the line round
 * the yards, then the way back up to Bergen, then the siding the boxcar is on.
 */
export const RAILS = [
  [[364, 24], [380, 120], [405, 143], [567, 143], [611, 262], [470, 331], [374, 219], [430, 143], [446, 143]],
  [[440, 143], [456, 143], [520, 40], [529, 26]],
  [[462, 143], [474, 143], [486, 146.6], [512, 146.6]],
]
/** The same line with its corners eased, a point every few metres: what the rails are laid along. */
export function eased(points, r = 24) {
  const line = [points[0]]
  for (let i = 1; i < points.length - 1; i++) {
    const [p, c, q] = [points[i - 1], points[i], points[i + 1]], a = Math.hypot(p[0] - c[0], p[1] - c[1]), b = Math.hypot(q[0] - c[0], q[1] - c[1])
    const u = [(p[0] - c[0]) / a, (p[1] - c[1]) / a], v = [(q[0] - c[0]) / b, (q[1] - c[1]) / b], cut = Math.min(r, a * 0.45, b * 0.45)
    for (let j = 0; j <= 7; j++) { const t = j / 7, m = (1 - t) ** 2, n = t * t; line.push([c[0] + cut * (u[0] * m + v[0] * n), c[1] + cut * (u[1] * m + v[1] * n)]) }
  }
  line.push(points.at(-1))
  return line.flatMap((p, i) => { const q = line[i + 1]; if (!q) return [p]; const n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 40); return Array.from({ length: n }, (_, j) => [p[0] + (q[0] - p[0]) * j / n, p[1] + (q[1] - p[1]) * j / n]) })
}

/** Two boxes long and four high, facing the start of the Yard Run. */
export const MURAL = { x: 426.4, z: 46.6, w: BOX.long * 2, h: BOX.high * 4 }

/** Grain silos in a row, their west faces painted as a meter. */
export const SILOS = { x: 652, z: 220, r: 4.9, step: 10, count: 10, height: 26, low: 3.6, high: 23.6, segments: 12 }
export const siloAt = i => ({ x: SILOS.x, z: SILOS.z + i * SILOS.step })
/** The house along the top of them, where the belts ran. */
export const HEADHOUSE = { x: 652, z: SILOS.z + 45, w: 8.6, d: 99, y0: 26, h: 5.4 }

/** The brick stores stand on the old warehouses' lots. `band` is what is painted on the long wall. */
export const STORES = [
  { lot: 'yards-7', x: 478.65, z: 188.22, w: 72.1, d: 28.9, floors: 4, brick: 'brick-red', band: 'stores-rope', face: Math.PI },
  { lot: 'yards-8', x: 507.47, z: 237.3, w: 45.6, d: 37.5, ry: -Math.PI / 2, floors: 5, brick: 'brick-brown', band: 'stores-coffee', face: 0 },
  { lot: 'yards-0', x: 371.01, z: 339.06, w: 52.2, d: 31.7, floors: 3, brick: 'brick-red', tint: '#e9cfc0', band: 'stores-records', face: Math.PI },
  { lot: 'yards-5', x: 438.18, z: 358.95, w: 66.6, d: 39.9, floors: 4, brick: 'brick-brown', tint: '#fff0df', band: 'stores-ice', face: Math.PI },
]

/** The ball field, north of Bergen. */
export const FIELD = { x: 487, z: -37, w: 70, d: 45, fence: { x0: 447, x1: 527, z0: -66, z1: -9 }, gate: [480, 494] }
/** Trucks along the fence, serving the sidewalk. */
export const TRUCKS = [
  { x: 455, z: 0.4, color: '#e2a53a', trim: '#b8402f' }, { x: 466, z: 0.2, color: '#2f7d74', trim: '#f1e2bd' },
  { x: 502, z: 0.3, color: '#c4473a', trim: '#f4e6c4' }, { x: 513, z: 0.1, color: '#e9dcc0', trim: '#2f5d7c' },
]
export const TRUCK = { long: 7, wide: 2.5, tall: 2.95 }
/** High Tide Farm: beds, a glasshouse, a shed for the tools. */
export const FARM = { x0: 441, x1: 484, z0: 208, z1: 283, gate: [456, 463], house: { x: 474.5, z: 224, w: 8, d: 20 }, shed: { x: 446, z: 213, w: 5, d: 4 } }
/** Tied up on the far side of the sea wall. */
export const SHIP = { x: 692, z: 74, long: 118, wide: 17, deck: 7.6 }

/** The music the silos play, painted on the stones in front of them, and the seats for it. */
export const WAVES = { x: SILOS.x, z: SILOS.z + 45, half: 0.74, rings: [['#58a893', 36], ['#5fae88', 44], ['#86b27a', 52], ['#b9b768', 60.5], ['#d9ad55', 69.5], ['#d98d4f', 79], ['#cf6c4b', 89]], row: 30, seats: [-0.6, -0.36, -0.12, 0.12, 0.36, 0.6] }
/** Boxes on the quay with nowhere to be until the ship is. Lanes stay open between them. */
const WAITING = [[628, -2, 2, 2], [628, 30, 1, 3], [628, 62, 2, 1], [628, 96, 2, 3], [628, 140, 1, 2], [628, 172, 2, 2], [646, 158, 1, 2], [646, 186, 1, 3], [641, 62, 1, 1], [571, -26, 1, 2], [568, 30, 2, 1], [583, 118, 1, 1]]

const LINE = '#ece5d3', SAFETY = '#e5ae2f'

function field(k) {
  const { x, z, w, d, fence: f, gate } = FIELD, hw = w / 2, hd = d / 2
  k.lay('grass', { x0: f.x0, x1: f.x1, z0: f.z0, z1: f.z1 }, { span: 9 })
  // Mown in stripes, one way and then the other.
  for (let i = 0; i < 7; i++) k.patch([[x - hw + i * 10, z - hd], [x - hw + i * 10 + 5, z - hd], [x - hw + i * 10 + 5, z + hd], [x - hw + i * 10, z + hd]], '#6f9a55', 0.029)
  const line = (a, b, c, e) => k.stripe(x + a, z + b, x + c, z + e, 0.13, LINE)
  line(-hw, -hd, hw, -hd); line(-hw, hd, hw, hd); line(-hw, -hd, -hw, hd); line(hw, -hd, hw, hd); line(0, -hd, 0, hd)
  k.arc(x, z, 7, 0.13, LINE)
  for (const s of [-1, 1]) {
    line(s * hw, -14, s * (hw - 12), -14); line(s * hw, 14, s * (hw - 12), 14); line(s * (hw - 12), -14, s * (hw - 12), 14)
    // A goal: two posts, a bar, and the net hung off the back.
    const gx = x + s * hw
    for (const p of [-1, 1]) {
      k.slab({ x: gx, y: 1.2, z: z + p * 3.4, w: 0.13, h: 2.4, d: 0.13, color: '#f4f1e6' }); k.post('goal-post', gx, z + p * 3.4, 0.1, 2.4)
      k.bit({ x: gx + s * 0.8, y: 0.05, z: z + p * 3.4, w: 1.6, h: 0.08, d: 0.08, color: '#e8e4d8' })
      k.set.alpha.billboard({ x: gx + s * 0.75, y: 1.1, z: z + p * 3.4, w: 1.5, h: 2.2, color: '#eef0ec', rect: k.atlas.uv('chainlink') })
    }
    k.slab({ x: gx, y: 2.4, z, w: 0.13, h: 0.13, d: 6.9, color: '#f4f1e6' })
    k.set.alpha.billboard({ x: gx + s * 1.5, y: 1.1, z, w: 6.8, h: 2.2, ry: Math.PI / 2, color: '#eef0ec', rect: k.atlas.uv('chainlink') })
  }
  k.fence(f.x0, f.z0, f.x1, f.z0, { height: 3.4 }); k.fence(f.x0, f.z0, f.x0, f.z1, { height: 3.4 }); k.fence(f.x1, f.z0, f.x1, f.z1, { height: 3.4 })
  k.fence(f.x0, f.z1, gate[0], f.z1, { height: 1.1 }); k.fence(gate[1], f.z1, f.x1, f.z1, { height: 1.1 })
}

/** Seats three deep, facing the field. */
function stands(k, props, rng) {
  for (const x of [462, 472, 504, 514]) {
    const c = emitProp(k.set, k.atlas, props, 'bleacher', x, 0, FIELD.fence.z1 + 2.2, Math.PI, rng)
    if (c) k.solids.push(c)
  }
}

function truck(k, { x, z, color, trim }, i) {
  const { long, wide, tall } = TRUCK, b = k.slab, y = 0.62
  b({ x: x + 0.7, y: y + (tall - y) / 2, z, w: long - 1.5, h: tall - y, d: wide, color })
  b({ x: x - long / 2 + 0.95, y: y + 0.72, z, w: 1.7, h: 1.45, d: wide - 0.1, color })
  b({ x: x - long / 2 + 0.55, y: y + 1.52, z, w: 0.7, h: 0.72, d: wide - 0.3, color: '#26353c' })
  b({ x: x + 0.7, y: 1.02, z, w: long - 1.44, h: 0.24, d: wide + 0.06, color: trim })
  k.bit({ x: x - long / 2 + 0.05, y: 0.68, z, w: 0.14, h: 0.26, d: wide, color: '#4b5254' })
  for (const u of [-2.35, 2.1]) for (const v of [-1, 1]) k.wheel({ x: x + u, y: 0.42, z: z + v * (wide / 2 - 0.12), r: 0.42 })
  // The window: a counter, a lit kitchen behind it, an awning in two colors.
  const front = z + wide / 2
  k.glow({ x: x + 0.9, y: 1.86, z: front - 0.02, w: 3.4, h: 0.92, d: 0.06, color: '#ffdf9f', faces: ['south'] })
  k.bit({ x: x + 0.9, y: 1.34, z: front + 0.22, w: 3.7, h: 0.07, d: 0.5, color: '#d8d2c2' })
  for (let j = 0; j < 8; j++) k.tilted({ x: x - 0.85 + j * 0.5, y: 2.52, z: front + 0.5, w: 0.5, h: 0.05, d: 1.15, tilt: 0.32, color: j % 2 ? trim : '#f6efdd' })
  // Whoever is cooking, from the shoulders up.
  k.ball({ x: x + 0.35 + (i % 2) * 1.1, y: 1.92, z: front - 0.1, r: 0.15, seg: 7, rings: 5, color: ['#8a5a3a', '#c68f62', '#6d4430', '#dcae86'][i] })
  k.bit({ x: x + 0.35 + (i % 2) * 1.1, y: 1.6, z: front - 0.08, w: 0.46, h: 0.38, d: 0.1, color: ['#f3efe4', '#b8402f', '#2c3a52', '#e2a53a'][i] })
  k.tube({ x: x + 2.6, y: tall + 0.22, z: z - 0.5, r: 0.13, h: 0.5, seg: 7, color: '#8f9494' })
  k.lamp({ x: x + 0.9, y: 2.3, z: front + 1.4, color: '#ffd79a', power: 9, distance: 11 })
  k.ground({ x, y: 0.045, z, w: long + 1, d: wide + 1.4 })
  k.solid('food-truck', x, z, long / 2, wide / 2, tall)
}

function market(k) {
  k.lay('sidewalk', { x0: 446, x1: 528, z0: -4.6, z1: 10.6 }, { color: '#efe2cc', span: 8 })
  TRUCKS.forEach((t, i) => truck(k, t, i))
  const cloths = [['#e2a53a', '#f6efdd'], ['#c4473a', '#f6efdd'], ['#2f7d74', '#f6efdd']]
  for (const [i, x] of [451.6, 460.6, 471.4, 498, 507.6, 518.4].entries()) k.table(x, 6.6, (i % 2 ? 0.08 : -0.06), { cloth: i % 2 ? undefined : cloths[i / 2] })
  // Bulbs from pole to pole, all the way along.
  const poles = [448, 462, 476, 496, 510, 525]
  for (const x of poles) { k.tube({ x, y: 2.3, z: 9.2, r: 0.06, h: 4.6, seg: 6, color: '#4c5557' }); k.post('light-pole', x, 9.2, 0.1, 4.6) }
  for (let i = 0; i < poles.length - 1; i++) k.bulbs({ x: poles[i], y: 4.5, z: 9.2 }, { x: poles[i + 1], y: 4.5, z: 9.2 }, { count: 10, colors: ['#ffe2a6', '#ffb469', '#ffe2a6', '#ff8f76', '#ffe2a6', '#8fd6c6'] })
}

function terminal(k, props, rng) {
  // Concrete where the stackers run, painted for them.
  k.lay('sidewalk', { x0: 389.6, x1: 530.4, z0: 29.6, z1: 112 }, { color: LOT, span: 24 })
  for (const z of [41.2, 51.6, 62]) k.stripe(436, z, 486, z, 0.16, SAFETY)
  for (let i = 0; i < 9; i++) k.stripe(391.5, 32 + i * 3, 397.5, 35 + i * 3, 0.34, SAFETY)
  // The wall the mural is on, plain so the paint reads, then a second course to hold it up.
  stack(k, { x: MURAL.x, z: MURAL.z, along: 'z', long: 2, high: 4, plain: true, colors: ['#b9543a'] })
  stack(k, { x: MURAL.x + 2.7, z: MURAL.z, along: 'z', long: 2, high: 3, seed: 1 })
  for (const [x, z, long, high] of [[467, 36.4, 4, 3], [461, 46.4, 3, 2], [458, 56.8, 3, 3], [455, 67.4, 2, 2], [446, 95, 2, 2], [399, 104, 1, 2]]) stack(k, { x, z, long, high, seed: 2 })
  stack(k, { x: 524.4, z: 84, along: 'z', long: 2, high: 3, seed: 3 })
  stack(k, { x: 519.6, z: 90, along: 'z', long: 1, high: 2, seed: 4 })
  // The old freight line, still in the stones, with one car nobody came back for.
  k.lay('cobble', { x0: 389.6, x1: 530.4, z0: 143.2, z1: 150.6 }, { color: '#d6cbbb', span: 12 })
  for (const v of [-0.72, 0.72]) k.slab({ x: 460, y: 0.045, z: 146.6 + v, w: 46, h: 0.05, d: 0.09, color: '#5d5148', faces: ['up', 'south', 'north'] })
  boxcar(k, 497, 146.6)
}

function boxcar(k, x, z) {
  const rust = '#8e3b2c', dark = '#3a2620'
  k.slab({ x, y: 2.45, z, w: 13, h: 2.9, d: 2.9, color: rust, rect: k.atlas.uv('flat/corrugated-rust') })
  k.slab({ x, y: 3.98, z, w: 13.2, h: 0.16, d: 3.1, color: dark }); k.slab({ x, y: 0.92, z, w: 13.1, h: 0.22, d: 2.7, color: dark })
  for (const s of [-1, 1]) {
    k.bit({ x, y: 2.4, z: z + s * 1.5, w: 2.9, h: 2.7, d: 0.09, color: '#a5503a' })
    for (const u of [-1.5, 1.5]) k.bit({ x: x + u, y: 2.4, z: z + s * 1.55, w: 0.09, h: 2.7, d: 0.06, color: dark })
    for (const u of [-4.7, -3.5, 3.5, 4.7]) k.wheel({ x: x + u, y: 0.46, z: z + s * 0.76, r: 0.42, w: 0.14, color: dark })
    k.slab({ x: x + s * 4.1, y: 0.56, z, w: 2.3, h: 0.36, d: 1.9, color: dark })
  }
  k.ground({ x, y: 0.046, z, w: 14, d: 4 })
  k.solid('boxcar', x, z, 6.6, 1.55, 4.1)
}

function farm(k, props, rng) {
  const { x0, x1, z0, z1, gate, house, shed } = FARM
  k.lay('grass', { x0, x1, z0, z1 }, { span: 9, color: '#f3ffe6' })
  k.lay('dirt', { x0: 456, x1: 463, z0, z1 }, { span: 7, y: 0.028, color: '#fff0dc' })
  k.fence(x0, z0, x0, z1, { height: 1.5, color: '#7b6a4c' }); k.fence(x1, z0, x1, z1, { height: 1.5, color: '#7b6a4c' })
  k.fence(x0, z0, gate[0], z0, { height: 1.5, color: '#7b6a4c' }); k.fence(gate[1], z0, x1, z0, { height: 1.5, color: '#7b6a4c' })
  k.fence(x0, z1, gate[0], z1, { height: 1.5, color: '#7b6a4c' }); k.fence(gate[1], z1, x1, z1, { height: 1.5, color: '#7b6a4c' })
  // The gate is always open, with the sign over it.
  for (const z of [z0, z1]) {
    for (const x of gate) k.slab({ x, y: 1.75, z, w: 0.2, h: 3.5, d: 0.2, color: '#7b6a4c' })
    k.slab({ x: (gate[0] + gate[1]) / 2, y: 3.42, z, w: 7.4, h: 0.18, d: 0.2, color: '#7b6a4c' })
  }
  const crops = [{ leaf: '#5d8c43', fruit: '#d5432f' }, { leaf: '#7ea653', fruit: '#e8b23c' }, { leaf: '#46764c', fruit: '#7a3f77' }, { leaf: '#93a95a', fruit: '#e07a34' }]
  let n = 0
  for (let z = 236; z <= 276; z += 8) for (const x of [444.6, 451.4, 467.6, 474.4, 480.6]) {
    const { leaf, fruit } = crops[(n * 7 + Math.round(z / 8)) % 4], w = 4.6, d = 1.7
    k.block('planter-bed', { x, z, w, h: 0.5, d, color: '#8b6844', topColor: '#4f3a29' })
    for (let i = 0; i < 6; i++) {
      const at = { x: x - 1.9 + i * 0.76, z: z + (i % 2 ? 0.34 : -0.34) }
      k.ball({ ...at, y: 0.74, r: rng.range(0.3, 0.44), sy: 0.9, seg: 6, rings: 4, color: leaf })
      if (i % 2) for (const a of [0.4, 2.6]) k.ball({ x: at.x + Math.cos(a) * 0.3, y: 0.86, z: at.z + Math.sin(a) * 0.3, r: 0.08, seg: 5, rings: 3, color: fruit })
    }
    n++
  }
  // Sunflowers along the street side, looking where sunflowers look.
  for (let i = 0; i < 16; i++) {
    const x = x0 + 0.9, z = 232 + i * 2.9, h = rng.range(1.9, 2.7)
    k.tube({ x, y: h / 2, z, r: 0.035, h, seg: 5, color: '#5b7a3a' })
    k.ball({ x: x + 0.12, y: h * 0.45, z: z + 0.14, r: 0.22, sy: 0.4, seg: 5, rings: 3, color: '#5f8a42' })
    k.turned({ x: x - 0.06, y: h, z, seg: 9, across: true, color: '#efb52e', profile: [[0.34, -0.03], [0.34, 0.03], [0.16, 0.05]] })
    k.turned({ x: x - 0.12, y: h, z, seg: 8, across: true, color: '#4b3020', profile: [[0, -0.04], [0.16, -0.03], [0.16, 0.05]] })
  }
  glasshouse(k, house)
  // A shed for the tools, and a barrel under its downpipe.
  k.slab({ x: shed.x, y: 1.25, z: shed.z, w: shed.w, h: 2.5, d: shed.d, color: '#a8483a', rect: k.atlas.uv('flat/corrugated-rust') })
  k.tilted({ x: shed.x, y: 2.72, z: shed.z, w: shed.w + 0.6, h: 0.12, d: shed.d + 0.8, tilt: 0.14, color: '#5a6266' })
  k.bit({ x: shed.x + 0.9, y: 1.05, z: shed.z + 2.03, w: 1.1, h: 2.1, d: 0.06, color: '#f0e3c4' })
  k.tube({ x: shed.x + 3.1, y: 0.55, z: shed.z + 1.4, r: 0.42, h: 1.1, seg: 9, color: '#3f6f8a' }); k.post('rain-barrel', shed.x + 3.1, shed.z + 1.4, 0.45, 1.1)
  k.solid('building', shed.x, shed.z, shed.w / 2, shed.d / 2, 2.6)
  scarecrow(k, 471, 231)
}

/** Old window frames, reglazed. Tomatoes to the roof inside. */
function glasshouse(k, { x, z, w, d }) {
  const white = '#e9e6d9', hw = w / 2, hd = d / 2, eave = 2.3, ridge = 4.3
  k.block(null, { x, z, w: w + 0.3, h: 0.7, d: d + 0.3, y: 0.35, color: '#a86f56', topColor: '#4f3a29' })
  for (let i = 0; i <= 8; i++) {
    const v = z - hd + d * i / 8
    for (const s of [-1, 1]) k.slab({ x: x + s * hw, y: (0.7 + eave) / 2, z: v, w: 0.09, h: eave - 0.7, d: 0.09, color: white })
  }
  const pane = k.atlas.uv('white'), glass = '#dff0e4'
  const sheet = (a, b, c, e) => k.set.alpha.quad([a, b, c, e], glass, k.atlas.uv('chainlink'))
  for (const s of [-1, 1]) {
    k.slab({ x: x + s * hw, y: eave, z, w: 0.14, h: 0.12, d: d + 0.1, color: white })
    const rib = (v) => {
      const a = { x: x + s * hw, y: eave, z: v }, c = { x, y: ridge, z: v }, o = 0.05
      k.set.opaque.quad([{ ...a, z: v - o }, { ...a, z: v + o }, { ...c, z: v + o }, { ...c, z: v - o }][s > 0 ? 'reverse' : 'slice'](), white, pane)
      k.set.opaque.quad([{ ...a, y: a.y - 0.1, z: v + o }, { ...a, z: v + o }, { ...c, z: v + o }, { ...c, y: c.y - 0.1, z: v + o }][s > 0 ? 'reverse' : 'slice'](), white, pane)
    }
    for (let i = 0; i <= 8; i++) rib(z - hd + d * i / 8)
    const low = { x: x + s * hw, y: eave }, high = { x, y: ridge }
    const roof = [{ ...low, z: z - hd }, { ...low, z: z + hd }, { ...high, z: z + hd }, { ...high, z: z - hd }]
    sheet(...(s > 0 ? roof.reverse() : roof))
  }
  k.slab({ x, y: ridge, z, w: 0.16, h: 0.14, d: d + 0.2, color: white })
  for (let i = 0; i < 14; i++) for (const s of [-1, 1]) {
    k.ball({ x: x + s * 2.1, y: 1.35, z: z - hd + 1.2 + i * 1.36, r: 0.62, sy: 1.15, seg: 6, rings: 4, color: i % 3 ? '#4f8043' : '#6b9a4c' })
    if (i % 2) k.ball({ x: x + s * 2.62, y: 1.2 + (i % 4) * 0.2, z: z - hd + 1.3 + i * 1.36, r: 0.11, seg: 5, rings: 3, color: '#d5432f' })
  }
  k.glow({ x, y: ridge - 0.5, z, w: 0.1, h: 0.08, d: d - 3, color: '#ffd9ec' })
  k.solid('glasshouse', x, z, hw + 0.15, hd + 0.15, 4.2)
}

/** Headphones on. It has never scared anything. */
function scarecrow(k, x, z) {
  k.bit({ x, y: 1, z, w: 0.09, h: 2, d: 0.09, color: '#7b6a4c' }); k.bit({ x, y: 1.45, z, w: 1.7, h: 0.09, d: 0.09, color: '#7b6a4c' })
  k.bit({ x, y: 1.24, z, w: 0.6, h: 0.74, d: 0.24, color: '#b8402f' })
  for (const s of [-1, 1]) { k.bit({ x: x + s * 0.55, y: 1.45, z, w: 0.6, h: 0.22, d: 0.2, color: '#b8402f' }); k.tube({ x: x + s * 0.23, y: 1.88, z, r: 0.1, h: 0.16, seg: 7, color: '#1f2426' }) }
  k.ball({ x, y: 1.86, z, r: 0.21, seg: 8, rings: 6, color: '#e6cf98' }); k.tube({ x, y: 2.09, z, r: 0.42, h: 0.04, seg: 10, color: '#d8b25a' }); k.tube({ x, y: 2.2, z, r: 0.2, rTop: 0.15, h: 0.22, seg: 9, color: '#d8b25a' })
  k.post('scarecrow', x, z, 0.12, 2)
}

function silos(k) {
  const { x, r, count, height } = SILOS, b = k.set.opaque
  k.lay('sidewalk', { x0: 624, x1: 660, z0: 204, z1: 326 }, { color: LOT, span: 12 })
  // Where the trucks backed up, one to a silo.
  for (let i = 0; i <= count; i++) k.stripe(630, SILOS.z - 5 + i * 10, 644, SILOS.z - 5 + i * 10, 0.14, SAFETY)
  for (let i = 0; i < count; i++) {
    const at = siloAt(i)
    b.cylinder({ ...at, y: height / 2, r, h: height, seg: 20, caps: false, color: i % 2 ? '#d2c8b5' : '#cabfab', rect: k.white })
    // Hoops: every few metres the pour stopped for the night.
    for (const y of [8.6, 17.2]) b.cylinder({ ...at, y, r: r + 0.03, h: 0.12, seg: 20, caps: false, color: '#b3a892', rect: k.white })
  }
  const { z, w, d, y0, h } = HEADHOUSE, long = SILOS.step * (count - 1) / 2
  // The gaps between them, and the house on top.
  b.box({ x: x + 0.6, y: height / 2, z, w: 3.4, h: height, d: long * 2, color: '#a99e8a', rect: k.white, faces: ['east', 'west'] })
  for (const v of [-1, 0, 1]) b.box({ x, y: y0 + h / 2, z: z + v * d / 3, w, h, d: d / 3, color: '#d9cfbc', rect: k.white, faces: ['east', 'west', ...(v ? [v < 0 ? 'north' : 'south'] : []), 'up'] })
  for (let i = 0; i < 24; i++) k.bit({ x: x + w / 2 + 0.02, y: y0 + 3.1, z: z - 46 + i * 4, w: 0.05, h: 1.5, d: 2, color: '#53656b' })
  // The lift tower at the north end, with a tank on its head like every roof in Brooklyn.
  const top = SILOS.z - 10
  b.box({ x, y: (height + 16) / 2, z: top, w: 9.6, h: height + 16, d: 9.6, color: '#c8bda8', rect: k.white, faces: ['east', 'west', 'south', 'north', 'up'] })
  for (const y of [8, 15, 22, 29, 36]) for (const v of [-2.4, 2.4]) k.bit({ x: x - 4.83, y, z: top + v, w: 0.06, h: 2.2, d: 1.5, color: '#53656b' })
  for (const u of [-1, 1]) for (const v of [-1, 1]) b.box({ x: x + u * 1.6, y: height + 17.4, z: top + v * 1.6, w: 0.22, h: 2.8, d: 0.22, color: '#5a4734', rect: k.white })
  b.cylinder({ x, y: height + 21, z: top, r: 2.6, rTop: 2.4, h: 4.6, seg: 12, color: '#8a6243', rect: k.white })
  b.cone({ x, y: height + 24, z: top, r: 2.8, h: 1.6, seg: 12, color: '#54483b', rect: k.white })
  k.solid('silo', x, z, r + 0.1, long + r, height + h); k.solid('silo', x, top, 4.9, 5, height + 16)
}

/** Rings going out across the yard, one color hotter each time, and driftwood benches in the good spot. */
function waves(k) {
  const { x, z, half, rings, row, seats } = WAVES
  for (const [i, [color, r]] of rings.entries()) k.arc(x, z, r, 2.6 - i * 0.24, color, { from: Math.PI - half, to: Math.PI + half, seg: 16 + i })
  for (const [i, a] of seats.entries()) {
    const at = { x: x - Math.cos(a) * row, z: z + Math.sin(a) * row }, ry = Math.PI / 2 - a, c = Math.cos(ry), s = Math.sin(ry)
    k.set.opaque.box({ ...at, y: 0.47, w: 4.4, h: 0.16, d: 0.62, ry, color: i % 2 ? '#a5794f' : '#8f6643', rect: k.white })
    for (const u of [-1.5, 1.5]) k.set.opaque.box({ x: at.x + u * c, y: 0.2, z: at.z + u * s, w: 0.34, h: 0.4, d: 0.5, ry, color: '#4a4f50', rect: k.white, faces: ['east', 'west', 'south', 'north'] })
    k.solid('bench', at.x, at.z, 2.2, 0.32, 0.55, ry)
  }
  const ends = [-0.8, 0.8].map(a => ({ x: x - Math.cos(a) * 33, z: z + Math.sin(a) * 33 })), mid = { x: x - 33.5, z }
  for (const p of [...ends, mid]) { k.tube({ x: p.x, y: 2.5, z: p.z, r: 0.07, h: 5, seg: 6, color: '#4c5557' }); k.post('light-pole', p.x, p.z, 0.1, 5) }
  for (const p of ends) k.bulbs({ ...p, y: 4.8 }, { ...mid, y: 4.8 }, { count: 9, sag: 0.9, colors: ['#ffe2a6', '#8fd6c6', '#ffe2a6', '#ffb469'] })
}

/** Rails flush with the stones and the worn strip between them. Nothing stands up, so nothing is in a van's way. */
function rails(k) {
  for (const path of RAILS) {
    const line = eased(path), side = line.map((p, i) => { const a = line[i - 1] || p, b = line[i + 1] || p, long = Math.hypot(b[0] - a[0], b[1] - a[1]); return [-(b[1] - a[1]) / long, (b[0] - a[0]) / long] })
    const strip = (from, to, y, color) => { for (let i = 0; i < line.length - 1; i++) k.set.opaque.quad([[i, to], [i + 1, to], [i + 1, from], [i, from]].map(([j, u]) => ({ x: line[j][0] + side[j][0] * u, y, z: line[j][1] + side[j][1] * u })), color, k.white) }
    strip(-1.25, 1.25, PAINT + 0.006, '#4b4843')
    for (const s of [-1, 1]) strip(s * 0.72 - 0.08, s * 0.72 + 0.08, PAINT + 0.014, '#9c968a')
  }
}

/** Belgian block, crane rails and things waiting for a boat that is late. */
function piers(k, props, rng) {
  for (const x of [594.4, 605.6]) for (let z = -36; z < 200; z += 40) k.slab({ x, y: 0.045, z: z + 20, w: 0.12, h: 0.05, d: 40, color: '#5d5148', faces: ['up', 'east', 'west'] })
  for (const [x, z, long, high, along] of [[641, -24, 1, 2, 'z'], [641, 34, 2, 3, 'z'], [646, 34, 2, 2, 'z'], [641, 92, 2, 2, 'z'], [646, 98, 1, 3, 'z'], [641, 156, 2, 3, 'z'], [578, 8, 1, 2, 'z'], [578, 100, 2, 2, 'z']]) stack(k, { x, z, long, high, along, seed: 7 })
  for (const [i, [x, z, long, high]] of WAITING.entries()) stack(k, { x, z, long, high, along: 'z', seed: 11 + i, far: true })
  // Slots painted for the ones that have not come, and the lane the stackers keep to.
  for (let z = -40; z <= 198; z += 14) k.stripe(612, z, 624.6, z, 0.16, SAFETY)
  k.stripe(612, -40, 612, 198, 0.16, SAFETY)
  for (let z = -30; z <= 196; z += 15) { const x = 664; k.tube({ x, y: 0.36, z, r: 0.24, h: 0.72, seg: 8, color: '#2f3638' }); k.tube({ x, y: 0.74, z, r: 0.34, h: 0.12, seg: 8, color: '#2f3638' }); k.post('bollard', x, z, 0.32, 0.8) }
  for (const [x, z] of [[631, 14], [632.6, 15.4], [630, 60], [631.4, 124], [586, 60], [585, 152]]) { const c = emitProp(k.set, k.atlas, props, 'pallet', x, 0, z, rng.range(0, 3), rng); if (c) k.solids.push(c) }
}

/** A coaster with a lot of paint on her. She is longer than she needs to be and in no hurry. */
function ship(k) {
  const { x, z, long, wide, deck } = SHIP, hl = long / 2, hw = wide / 2, sea = -1.7, red = '#a03c30', black = '#22303a'
  const hull = (y0, y1, color, out = 0) => {
    // Straight sides, then the bow drawn in to a point at the north end.
    const ring = [[-hw, hl], [-hw, -hl + 16], [-hw * 0.55, -hl + 6], [0, -hl - out], [hw * 0.55, -hl + 6], [hw, -hl + 16], [hw, hl]]
    for (let i = 0; i < ring.length; i++) {
      const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % ring.length], cuts = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 34))
      for (let j = 0; j < cuts; j++) {
        const p = t => [x + ax + (bx - ax) * t, z + az + (bz - az) * t], a = p(j / cuts), c = p((j + 1) / cuts)
        k.set.opaque.quad([{ x: a[0], y: y0, z: a[1] }, { x: c[0], y: y0, z: c[1] }, { x: c[0], y: y1, z: c[1] }, { x: a[0], y: y1, z: a[1] }].reverse(), color, k.white)
      }
    }
  }
  hull(sea, 1.4, red, 0.6); hull(1.4, deck, black, 2.2); hull(deck, deck + 0.5, '#e9e0cb', 2.6)
  for (const v of [-1, 0, 1]) k.slab({ x, y: deck + 0.02, z: z + 6 + v * 34, w: wide - 0.4, h: 0.04, d: 34, color: '#8d5c45', faces: ['up'] })
  // The house at the stern, a funnel, and boxes the rest of the way.
  const s = z + hl - 11
  k.slab({ x, y: deck + 5, z: s, w: wide - 3, h: 10, d: 12, color: '#f0e9d8' }); k.slab({ x, y: deck + 11.6, z: s - 1, w: wide + 1, h: 3.2, d: 7, color: '#f0e9d8' })
  k.slab({ x, y: deck + 11.9, z: s - 4.55, w: wide, h: 1.4, d: 0.1, color: '#22303a' }); k.slab({ x: x - hw - 0.52, y: deck + 11.9, z: s - 1, w: 0.1, h: 1.4, d: 6, color: '#22303a' })
  for (const y of [2.4, 5.4, 8.4]) for (let i = 0; i < 4; i++) k.bit({ x: x - (wide - 3) / 2 - 0.03, y: deck + y, z: s - 4 + i * 2.7, w: 0.08, h: 1, d: 1.1, color: '#2d4452' })
  k.set.opaque.cylinder({ x, y: deck + 15.5, z: s + 3, r: 2, rTop: 1.7, h: 6, seg: 10, color: '#d9583c', rect: k.white }); k.set.opaque.cylinder({ x, y: deck + 16.6, z: s + 3, r: 1.98, rTop: 1.9, h: 1.2, seg: 10, color: '#f0e9d8', rect: k.white })
  const rng = makeRng('ship'), colors = ['#c99a35', '#2f5d7c', '#d7cfbd', '#a8482f', '#3f6f5a', '#5b8f8a', '#7a3b46']
  for (let i = 0; i < 6; i++) for (const u of [-5.2, -2.6, 0, 2.6, 5.2]) {
    const high = 1 + rng.int(0, 2)
    for (let j = 0; j < high; j++) k.slab({ x: x + u, y: deck + 1.4 + j * 2.6, z: z - 36 + i * 13, w: 2.44, h: 2.56, d: 12.1, color: rng.pick(colors), rect: k.atlas.uv('flat/corrugated-grey'), faces: j === high - 1 ? ['east', 'west', 'south', 'north', 'up'] : ['east', 'west', 'south', 'north'] })
  }
  k.set.opaque.cylinder({ x, y: deck + 5, z: z - hl + 9, r: 0.2, h: 10, seg: 6, color: '#e9e0cb', rect: k.white })
  k.glow({ x, y: deck + 10.2, z: z - hl + 9, w: 0.4, h: 0.4, d: 0.4, color: '#ff6a55' })
  for (const v of [-38, 0, 38]) k.fine.quad([{ x: x - hw, y: deck - 0.6, z: z + v }, { x: 664, y: 0.7, z: z + v + 5 }, { x: 664, y: 0.78, z: z + v + 5 }, { x: x - hw, y: deck - 0.52, z: z + v }], '#d8c9a4', k.white)
}

/** Grass down to the water on both ends of the neighborhood, and trees to sit under. */
function greens(k, props, rng) {
  // North-west corner: the lawn by the ramp.
  k.lay('grass', { x0: 342, x1: 384, z0: -78, z1: -34 }, { span: 9 })
  // The point: a lawn looking up the river, a path, and benches along it.
  k.lay('grass', { x0: 536, x1: 656, z0: -78, z1: -44 }, { span: 9, color: '#f4ffe9' })
  k.lay('sidewalk', { x0: 536, x1: 656, z0: -44, z1: -40.6 }, { span: 12, color: '#f2e8d6' })
  // The south shore, end to end.
  k.lay('grass', { x0: 345, x1: 656, z0: 385, z1: 398 }, { span: 9 })
  k.lay('sidewalk', { x0: 345, x1: 656, z0: 381.4, z1: 385 }, { span: 12, color: '#f2e8d6' })
  for (const [x, z] of [[349, -70], [359, -58], [372, -71], [378, -47], [350, -44], [546, -70], [562, -60], [580, -71], [598, -61], [618, -70], [636, -60], [650, -71],
    [352, 391], [372, 393], [398, 390], [421, 393], [446, 391], [472, 393], [498, 390], [524, 393], [548, 391], [618, 392], [640, 390],
    [437, 214], [437, 232], [488, 268], [492.5, 279], [538, -2], [546, -14], [441, 2], [424, 176], [430, 196], [395, 176]]) k.tree(x, z, { size: 1 })
  for (const x of [556, 590, 626]) { const c = emitProp(k.set, k.atlas, props, 'bench', x, 0, -46.4, Math.PI, rng); if (c) k.solids.push(c) }
  for (const x of [361, 385, 434, 459, 511, 536, 629]) { const c = emitProp(k.set, k.atlas, props, 'bench', x, 0, 386.8, 0, rng); if (c) k.solids.push(c) }
  for (const [x, z, ry] of [[571, -66, 0.3], [607, -55, -0.2], [641, -68, 0.1]]) k.table(x, z, ry)
}

export function buildHarborYard(set, atlas, props) {
  const k = groundKit(set, atlas), rng = makeRng('red-hook')
  field(k); stands(k, props, rng); market(k); terminal(k, props, rng); farm(k, props, rng); silos(k); waves(k); rails(k); piers(k, props, rng); ship(k); greens(k, props, rng)
  // Yard around the stores: stone up to their doors.
  k.lay('cobble', { x0: 440, x1: 530.4, z0: 169.6, z1: 206 }, { color: '#cfc6b8', span: 12 })
  for (const store of STORES) buildStore(k, store)
  return k.solids
}
