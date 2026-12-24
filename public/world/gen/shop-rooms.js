/**
 * Rooms you can see into. A front from this list opens on a real room several
 * metres deep, with its counter, shelves and stock, instead of a shallow
 * display. Everything stays inside the building's own footprint, so none of it
 * is solid by itself. Used by buildBrownstoneRow (brooklyn.js) for the shops
 * across Bedford from B-Side; small stock shares the distance cull for trim.
 */
import { makeRng } from '../engine/state.js'

const FLOOR = 0.222
const CEILING = 3.32
/** The front wall's own thickness (brooklyn.js). Rooms start behind it. */
const WALL = 0.46
export const CLOTH = { charcoal: '#3b3d40', bone: '#e2d8c2', navy: '#2c3a52', olive: '#5c6243', denim: '#6d88a3', tobacco: '#8a5f3b' }
const BLOOMS = ['#dd5a45', '#efc046', '#e88fa4', '#f6efe0', '#8b67ac', '#ee8a4a', '#d1405f']
const window_ = (x, w, more) => ({ x, y: 1.62, w, h: 2.24, shop: true, ...more })
const door = x => ({ x, y: 1.44, w: 1.1, h: 2.34, door: true, glazed: true })

/**
 * Small tools for things made by hand. `place` turns local metres into the
 * world, so a shop can face any way. Big pieces go in the solid batch; the rest
 * in the detail batch, which stops drawing when you are too far off to tell.
 */
export function tools(set, atlas, place = (x, y, z) => ({ x, y, z }), yaw = 0, { solid = set.opaque, fine = set.detail || set.opaque } = {}) {
  const white = atlas.uv('white')
  const at = (o) => ({ ...o, ...place(o.x || 0, o.y || 0, o.z || 0), ry: yaw + (o.turn || 0), rect: o.rect || white })
  const zero = place(0, 0, 0)
  const heading = (x, y, z) => { const p = place(x, y, z); return { x: p.x - zero.x, y: p.y - zero.y, z: p.z - zero.z } }
  /** Anything round: `profile` is [radius, height] from the bottom up; `sz` flattens it, `across` lays it down along x. */
  function turned({ x = 0, y = 0, z = 0, seg = 8, sz = 1, across = false, color, profile }) {
    const point = ([r, h], a) => across
      ? place(x + h, y + Math.sin(a) * r, z + Math.cos(a) * r)
      : place(x + Math.cos(a) * r, y + h, z + Math.sin(a) * r * sz)
    for (let j = 1; j < profile.length; j++) {
      const low = profile[j - 1], high = profile[j]
      const rise = high[1] - low[1], out = low[0] - high[0], len = Math.hypot(rise, out) || 1
      const normal = a => across
        ? heading(out / len, Math.sin(a) * rise / len, Math.cos(a) * rise / len)
        : heading(Math.cos(a) * rise / len, out / len, Math.sin(a) * rise / len)
      for (let i = 0; i < seg; i++) {
        const a = i / seg * Math.PI * 2, b = (i + 1) / seg * Math.PI * 2
        const na = normal(a), nb = normal(b)
        fine.quad([point(low, b), point(low, a), point(high, a), point(high, b)], color, white, 1, 1, { normals: [nb, na, na, nb] })
      }
    }
  }
  /** A box tipped about its own x axis. */
  function tilted({ x = 0, y = 0, z = 0, w, h, d, tilt, color }) {
    const c = Math.cos(tilt), s = Math.sin(tilt)
    const p = (u, v, q) => place(x + u * w / 2, y + (v * h * c - q * d * s) / 2, z + (v * h * s + q * d * c) / 2)
    for (const [a, b, e, g] of [
      [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]],
      [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]], [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]],
      [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]], [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]],
    ]) fine.quad([p(...a), p(...b), p(...e), p(...g)], color, white)
  }
  return {
    turned, tilted, place,
    slab: o => solid.box(at(o)),
    bit: o => fine.box(at(o)),
    tube: o => fine.cylinder(at(o)),
    ball: o => fine.sphere(at(o)),
    mat: o => fine.plane(at(o)),
    glow: o => set.emissive.box({ ...at(o), emissive: true }),
    bulb: o => set.emissive.sphere({ seg: 7, rings: 4, ...at(o), emissive: true }),
    lamp: ({ x = 0, y, z, color, power, distance }) => atlas.lightSources?.push({ ...place(x, y, z), color, power, distance, type: 'shop' }),
    /** What sits on the ground darkens it. */
    ground: ({ x, y, z, w, d }) => set.alpha.plane({ ...at({ x, y, z }), w, d, color: '#000000', rect: atlas.uv('blob') }),
  }
}

/** Bucket and flowers, base at y. Used behind the glass and out on the stand. */
export function flowers({ tube, ball }, rng, { x, y, z, r = 0.13, h = 0.27, color = rng.pick(BLOOMS), stems = 7 }) {
  tube({ x, y: y + h / 2, z, r: r * 0.82, rTop: r, h, seg: 7, caps: false, color: '#9aa7a3' })
  tube({ x, y: y + h + 0.075, z, r: r * 0.72, rTop: r * 1.35, h: 0.17, seg: 6, color: '#4c6b41' })
  for (let i = 0; i < stems; i++) {
    const a = i * 2.4 + rng.range(-0.3, 0.3), out = r * (i ? rng.range(0.55, 1.45) : 0.1)
    ball({ x: x + Math.cos(a) * out, y: y + h + rng.range(0.17, 0.3), z: z + Math.sin(a) * out,
      r: r * rng.range(0.36, 0.52), sy: 0.86, seg: 5, rings: 3, color })
  }
}

function shell(k, { depth, wall, floor, width = 6.5, ceiling = '#ded5c0' }) {
  const { slab, f } = k
  const front = f - WALL, back = front - depth, mid = (front + back) / 2
  const h = CEILING - FLOOR, y = (CEILING + FLOOR) / 2
  slab({ y, z: back - 0.05, w: width, h, d: 0.1, color: wall, faces: ['south'] })
  for (const side of [-1, 1]) {
    slab({ x: side * (width / 2 + 0.05), y, z: mid, w: 0.1, h, d: depth, color: wall, faces: [side < 0 ? 'east' : 'west'] })
  }
  slab({ y: FLOOR - 0.05, z: mid, w: width, h: 0.1, d: depth, color: floor, faces: ['up'] })
  slab({ y: CEILING + 0.05, z: mid, w: width, h: 0.1, d: depth, color: ceiling, faces: ['down'] })
  return { front, back, mid }
}

/** Shaded tubes across the ceiling, and one real light for the pavement outside. */
function lit(k, z, { w = 4.6, color = '#ffe3b4', power = 0, distance = 9 } = {}) {
  k.glow({ y: CEILING - 0.07, z, w, h: 0.05, d: 0.16, color })
  k.bit({ y: CEILING - 0.03, z, w: w + 0.1, h: 0.05, d: 0.24, color: '#8d8873' })
  if (power) k.lamp({ y: 2.5, z: k.f - 0.7, color, power, distance })
}

function shelf(k, { x = 0, y, z, w, d = 0.34, color = '#8b6a45' }) { k.bit({ x, y, z, w, h: 0.05, d, color }) }

/** A jacket on a form: soft shoulders, a nipped waist and a skirt, open on a shirt. */
function dressForm(k, x, z, cloth, shirt) {
  const { bit, tube, turned } = k, y = FLOOR + 0.18
  tube({ x, y: y + 0.02, z, r: 0.19, h: 0.04, seg: 9, color: '#4b3a2b' })
  tube({ x, y: y + 0.42, z, r: 0.022, h: 0.8, seg: 5, caps: false, color: '#a98a5a' })
  turned({ x, y, z, seg: 10, sz: 0.68, color: cloth, profile: [[0.1, 0.72], [0.245, 0.76], [0.215, 0.94], [0.185, 1.1], [0.215, 1.26], [0.245, 1.39], [0.2, 1.46], [0.08, 1.5]] })
  turned({ x, y, z, seg: 8, color: '#d9c39c', profile: [[0.062, 1.47], [0.055, 1.57], [0.03, 1.6], [0, 1.61]] })
  for (const side of [-1, 1]) {
    turned({ x: x + side * 0.262, y, z: z + 0.015, seg: 7, color: cloth, profile: [[0.052, 0.8], [0.062, 1.08], [0.076, 1.33], [0.03, 1.44]] })
    k.tilted({ x: x + side * 0.062, y: y + 1.29, z: z + 0.158, w: 0.05, h: 0.27, d: 0.022, tilt: -0.1, color: '#24282c' })
  }
  bit({ x, y: y + 1.3, z: z + 0.146, w: 0.075, h: 0.28, d: 0.03, color: shirt })
  bit({ x: x + 0.115, y: y + 1.27, z: z + 0.153, w: 0.055, h: 0.022, d: 0.02, color: '#efe6d2' })
}

function shoes(k, x, y, z, color) {
  for (const side of [-1, 1]) {
    k.bit({ x: x + side * 0.055, y: y + 0.035, z: z + 0.03, w: 0.08, h: 0.06, d: 0.25, color })
    k.bit({ x: x + side * 0.055, y: y + 0.085, z: z - 0.05, w: 0.075, h: 0.07, d: 0.1, color })
  }
}

function keysRoom(k) {
  const { bit, tube, slab } = k
  const { back } = shell(k, { depth: 2.5, wall: '#c9b98f', floor: '#76644c' })
  lit(k, back + 1.4)
  slab({ x: -0.6, y: 0.74, z: back + 1.05, w: 4.1, h: 1.04, d: 0.58, color: '#4e5a55' })
  bit({ x: -0.6, y: 1.28, z: back + 1.05, w: 4.2, h: 0.06, d: 0.66, color: '#c0a070' })
  // The cutter, a till, and a carousel of blanks turned towards the window.
  bit({ x: -1.7, y: 1.46, z: back + 1.05, w: 0.52, h: 0.3, d: 0.34, color: '#a63d2c' })
  tube({ x: -1.55, y: 1.66, z: back + 1.16, r: 0.09, h: 0.09, seg: 10, color: '#b9b9ae' })
  bit({ x: 0.45, y: 1.43, z: back + 1.02, w: 0.36, h: 0.24, d: 0.32, color: '#33383b' })
  for (let i = 0; i < 3; i++) tube({ x: -0.55, y: 1.44 + i * 0.17, z: back + 1.1, r: 0.17 - i * 0.02, h: 0.05, seg: 10, color: i % 2 ? '#c9a24a' : '#b88b34' })
  for (let i = 0; i < 6; i++) {
    const x = -2.3 + i * 0.52
    bit({ x, y: 0.62 + (i % 2) * 0.05, z: k.f - 0.72, w: 0.24, h: 0.2, d: 0.13, color: i % 2 ? '#c9a24a' : '#a7adab' })
    bit({ x, y: 0.8 + (i % 2) * 0.05, z: k.f - 0.72, w: 0.16, h: 0.16, d: 0.05, color: '#8e9594' })
  }
  slab({ x: -0.95, y: 0.36, z: k.f - 0.72, w: 3.3, h: 0.3, d: 0.42, color: '#5b4733' })
  // The key over the door is as long as you are. It hangs out across the walk.
  const gold = '#d9a93c', y = 5.15, u = 3.18
  bit({ x: u, y: y + 0.62, z: k.f + 0.62, w: 0.05, h: 0.05, d: 1.3, color: '#2b3431' })
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * Math.PI * 2
    k.tilted({ x: u, y: y + Math.sin(a) * 0.29, z: k.f + 0.44 + Math.cos(a) * 0.29, h: 0.2, d: 0.11, w: 0.09, tilt: -a, color: gold })
  }
  slab({ x: u, y, z: k.f + 1.17, w: 0.09, h: 0.12, d: 0.94, color: gold })
  for (const [z, h] of [[1.3, 0.26], [1.46, 0.19], [1.6, 0.3]]) slab({ x: u, y: y - 0.05 - h / 2, z: k.f + z, w: 0.09, h, d: 0.1, color: gold })
}

function tailorRoom(k) {
  const { bit, slab, tube } = k
  const { back } = shell(k, { depth: 2.7, wall: '#b9a98c', floor: '#8a6b49' })
  lit(k, back + 1.5)
  slab({ x: -0.85, y: 0.31, z: k.f - 1, w: 3.7, h: 0.18, d: 0.94, color: '#6a4d33' })
  dressForm(k, -2.2, k.f - 1.02, CLOTH.charcoal, CLOTH.bone)
  dressForm(k, -1.05, k.f - 0.92, CLOTH.olive, '#f2ead9')
  dressForm(k, 0.12, k.f - 1.04, CLOTH.tobacco, CLOTH.denim)
  // Bolts on the shelves behind, and a rail of work waiting to be collected.
  const bolts = [CLOTH.navy, CLOTH.bone, CLOTH.denim, CLOTH.olive, CLOTH.tobacco, CLOTH.charcoal]
  for (let row = 0; row < 4; row++) {
    shelf(k, { x: -0.9, y: 0.95 + row * 0.55, z: back + 0.24, w: 3.9, d: 0.44 })
    for (let i = 0; i < 7; i++) k.turned({ x: -2.55 + i * 0.55, y: 1.08 + row * 0.55, z: back + 0.24, seg: 7, across: true, color: bolts[(i * 5 + row * 2) % 6], profile: [[0.09, -0.25], [0.105, -0.24], [0.105, 0.24], [0.09, 0.25]] })
  }
  bit({ x: 2.15, y: 1.95, z: back + 0.75, w: 1.7, h: 0.035, d: 0.035, color: '#b9b2a2' })
  for (let i = 0; i < 9; i++) bit({ x: 1.42 + i * 0.18, y: 1.5, z: back + 0.75, w: 0.07, h: 0.84, d: 0.46, color: bolts[(i * 4 + 1) % 6] })
}

function cobblerRoom(k) {
  const { bit, slab, tube } = k
  const { back } = shell(k, { depth: 2.3, wall: '#a98f68', floor: '#5d4936' })
  lit(k, back + 1.3)
  const leather = ['#4d2f22', '#23262a', '#8a5a34', '#6b2f2a', '#c8a270', '#3d4a3a']
  for (let row = 0; row < 3; row++) {
    slab({ x: -1.75, y: 0.62 + row * 0.55, z: k.f - 0.92 - row * 0.14, w: 2.1, h: 0.05, d: 0.34, color: '#74553a' })
    for (let i = 0; i < 5; i++) shoes(k, -2.55 + i * 0.4, 0.645 + row * 0.55, k.f - 0.92 - row * 0.14, leather[(i + row * 2) % 6])
  }
  // The bench in the other window: a last, a boot half done, and tins of polish.
  slab({ x: 1.75, y: 0.66, z: k.f - 1, w: 2, h: 0.9, d: 0.62, color: '#5a4230' })
  bit({ x: 1.75, y: 1.13, z: k.f - 1, w: 2.1, h: 0.05, d: 0.7, color: '#b38c5c' })
  tube({ x: 1.2, y: 1.32, z: k.f - 0.98, r: 0.035, h: 0.34, seg: 6, color: '#2b2e30' })
  bit({ x: 1.2, y: 1.52, z: k.f - 0.92, w: 0.11, h: 0.09, d: 0.3, color: '#4d2f22' })
  bit({ x: 1.2, y: 1.66, z: k.f - 1.02, w: 0.11, h: 0.24, d: 0.13, color: '#4d2f22' })
  for (let i = 0; i < 5; i++) tube({ x: 1.72 + i * 0.17, y: 1.185, z: k.f - 0.86 - (i % 2) * 0.16, r: 0.062, h: 0.06, seg: 9, color: leather[i] })
  for (let i = 0; i < 9; i++) bit({ x: 0.95 + i * 0.2, y: 2.18, z: back + 0.1, w: 0.02, h: 0.85, d: 0.02, color: leather[(i * 5) % 6] })
}

function floristRoom(k) {
  const { bit, slab, glow } = k
  const { back } = shell(k, { depth: 2.6, wall: '#6f8067', floor: '#87816d', ceiling: '#cfd1bd' })
  const rng = makeRng('two-lips')
  lit(k, back + 1.5, { power: 34, color: '#fff0d0' })
  for (let row = 0; row < 3; row++) {
    const y = 0.42 + row * 0.42, z = k.f - 0.86 - row * 0.46
    slab({ x: -1.2, y: y / 2 + 0.11, z, w: 3.2, h: y - 0.22, d: 0.44, color: '#5a6a51' })
    for (let i = 0; i < 6; i++) flowers(k, rng, { x: -2.5 + i * 0.52, y, z, color: BLOOMS[(i + row * 3) % 7] })
  }
  // The cold case, still humming at night behind the gate.
  slab({ x: 2.3, y: 1.32, z: back + 0.34, w: 1.4, h: 2.2, d: 0.62, color: '#43524a' })
  glow({ x: 2.3, y: 1.42, z: back + 0.66, w: 1.2, h: 1.7, d: 0.02, color: '#7f9c96' })
  for (let i = 0; i < 6; i++) flowers(k, rng, { x: 1.92 + (i % 3) * 0.38, y: 0.72 + Math.floor(i / 3) * 0.78, z: back + 0.82, r: 0.1, h: 0.2, stems: 5 })
  bit({ x: 2.3, y: 1.5, z: back + 0.82, w: 1.3, h: 0.03, d: 0.26, color: '#c9d2cb' })
}

function luncheonetteRoom(k) {
  const { bit, slab, tube, ball, glow } = k
  const { front, back } = shell(k, { depth: 4.4, wall: '#d8c39a', floor: '#d9ccb0', ceiling: '#efe5cd' })
  // Checked floor, a rail of green tile, and the counter end to end.
  for (let i = 0; i < 9; i++) for (let j = 0; j < 6; j++) {
    if ((i + j) % 2) k.mat({ x: -2.88 + i * 0.72, y: FLOOR + 0.006, z: front - 0.37 - j * 0.73, w: 0.72, d: 0.73, color: '#7f3a2e' })
  }
  slab({ y: 1.02, z: back + 0.02, w: 6.5, h: 1.6, d: 0.04, color: '#6f9382', faces: ['south'] })
  const bar = back + 1.55
  slab({ x: -0.55, y: 0.73, z: bar, w: 5.1, h: 1.02, d: 0.52, color: '#8d3f31' })
  for (const y of [0.42, 0.78, 1.12]) bit({ x: -0.55, y, z: bar + 0.275, w: 5.1, h: 0.03, d: 0.03, color: '#ccc6b4' })
  slab({ x: -0.55, y: 1.27, z: bar + 0.05, w: 5.3, h: 0.07, d: 0.72, color: '#efe6cf' })
  for (let i = 0; i < 5; i++) {
    const x = -2.7 + i * 0.86, z = bar + 0.74
    tube({ x, y: FLOOR + 0.02, z, r: 0.18, h: 0.04, seg: 10, color: '#9a988c' })
    tube({ x, y: 0.55, z, r: 0.035, h: 0.62, seg: 6, color: '#c8c3b2' })
    tube({ x, y: 0.9, z, r: 0.2, h: 0.1, seg: 11, color: '#a8392b' })
    tube({ x, y: 0.835, z, r: 0.207, h: 0.03, seg: 11, color: '#d5cfbd' })
  }
  // Two urns, the pie under glass, cups, sauce bottles, and the radio that is always on.
  slab({ x: -0.55, y: 0.72, z: back + 0.34, w: 5.1, h: 1, d: 0.5, color: '#9c8e70' })
  for (const x of [-2.3, -1.75]) {
    tube({ x, y: 1.53, z: back + 0.36, r: 0.19, h: 0.6, seg: 12, color: '#c9c8c0' })
    ball({ x, y: 1.83, z: back + 0.36, r: 0.19, sy: 0.4, seg: 10, rings: 4, color: '#b3b1a6' })
  }
  for (const [x, color] of [[-0.95, '#c98a4b'], [-0.3, '#a34a33'], [0.35, '#e0b45a']]) {
    tube({ x, y: 1.37, z: bar - 0.02, r: 0.045, h: 0.13, seg: 7, color: '#d8d6c8' })
    tube({ x, y: 1.445, z: bar - 0.02, r: 0.19, h: 0.02, seg: 12, color: '#e8e4d6' })
    tube({ x, y: 1.49, z: bar - 0.02, r: 0.15, rTop: 0.165, h: 0.075, seg: 12, color })
  }
  for (let i = 0; i < 8; i++) tube({ x: -2.6 + i * 0.16, y: 2.22, z: back + 0.24, r: 0.05, h: 0.09, seg: 7, color: i % 3 ? '#efe7d2' : '#7f9d8d' })
  for (const [i, color] of ['#b63a28', '#d9a93c', '#b63a28', '#6f4a2c'].entries()) tube({ x: -2.35 + i * 1.05, y: 1.39, z: bar + 0.2, r: 0.032, h: 0.17, seg: 6, color })
  shelf(k, { x: -1.6, y: 2.15, z: back + 0.24, w: 2.9 })
  bit({ x: 1.35, y: 1.36, z: back + 0.36, w: 0.42, h: 0.27, d: 0.2, color: '#6b3a28' })
  glow({ x: 1.42, y: 1.41, z: back + 0.465, w: 0.2, h: 0.09, d: 0.01, color: '#ffc772' })
  for (const x of [-2.2, -0.75, 0.75]) {
    bit({ x, y: 3.02, z: front - 1.55, w: 0.02, h: 0.56, d: 0.02, color: '#3a3f3c' })
    tube({ x, y: 2.78, z: front - 1.55, r: 0.21, rTop: 0.07, h: 0.17, seg: 10, color: '#2f5a4b' })
    k.bulb({ x, y: 2.68, z: front - 1.55, r: 0.1, color: '#ffdca0' })
  }
  lit(k, back + 0.8, { w: 5 })
  k.lamp({ x: -1.2, y: 2.55, z: k.f - 0.5, color: '#ffcf8d', power: 58, distance: 11 })
  // The hatch: a deep oak ledge on brackets, worn pale where people lean.
  slab({ x: 0.75, y: 1.12, z: k.f + 0.13, w: 1.72, h: 0.08, d: 0.74, color: '#b98d58' })
  for (const x of [0.12, 1.38]) k.tilted({ x, y: 0.97, z: k.f + 0.24, w: 0.06, h: 0.05, d: 0.36, tilt: 0.7, color: '#2f3b37' })
  tube({ x: 1.33, y: 1.24, z: k.f + 0.2, r: 0.065, h: 0.16, seg: 9, color: '#c8d3c8' })
  bit({ x: 1.33, y: 1.2, z: k.f + 0.2, w: 0.07, h: 0.06, d: 0.07, color: '#8c9a5c' })
  bit({ x: 0.2, y: 1.22, z: k.f + 0.24, w: 0.13, h: 0.12, d: 0.1, color: '#c9ced0' })
  bit({ x: 0.2, y: 1.27, z: k.f + 0.24, w: 0.1, h: 0.05, d: 0.06, color: '#fbf6ea' })
  ball({ x: 1.05, y: 1.19, z: k.f + 0.32, r: 0.045, sy: 0.7, seg: 8, rings: 4, color: '#d9a93c' })
  tube({ x: 0.52, y: 1.215, z: k.f + 0.28, r: 0.034, rTop: 0.044, h: 0.1, seg: 8, color: '#efe7d2' })
}

/** Fronts by name. Openings are in the house's own metres, its middle at 0. The
 * first 0.7 m on the left stays wall: street-details hangs a poster there. */
export const SHOP_FRONTS = {
  keys: { stone: '#4a4c49', board: '#d8aa45', awning: '#3a4440', frame: '#2f3634', openings: [window_(-0.95, 3.3), door(2.03)], room: keysRoom },
  tailor: { stone: '#33435a', board: '#26324a', awning: '#2c3a52', frame: '#c8b88f', openings: [window_(-0.85, 3.7), door(2.05)], room: tailorRoom },
  cobbler: { stone: '#8a6442', board: '#5b3f2a', awning: '#6d4a30', frame: '#dccba6', openings: [window_(-1.75, 2.1), door(0), window_(1.75, 2.1)], room: cobblerRoom },
  florist: { stone: '#4b6652', board: '#33503f', awning: '#ece3cc', stripe: '#5f8465', frame: '#e8dfc9', openings: [window_(-1.2, 3.2), door(1.25), window_(2.6, 0.9)], room: floristRoom },
  luncheonette: { stone: '#e0d4b9', board: '#efe5cd', awning: '#f3ead6', stripe: '#b5402f', frame: '#8d3f31', openings: [window_(-1.55, 2.5), { x: 0.75, y: 1.88, w: 1.4, h: 1.44, shop: true, hatch: true }, door(2.55)], room: luncheonetteRoom },
}

export function buildShopRoom(set, atlas, front, { point, yaw, f }) {
  front.room({ ...tools(set, atlas, point, yaw), f })
}
