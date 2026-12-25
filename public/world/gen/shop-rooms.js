/**
 * Rooms you can see into. A front from this list opens on a real room several
 * metres deep, with its counter, shelves and stock, instead of a shallow
 * display. Everything stays inside the building's own footprint, so none of it
 * is solid by itself. Used by buildBrownstoneRow (brooklyn.js) for the shops
 * across Bedford from B-Side and the lobbies the Deal Clock envelopes go to;
 * small stock shares the distance cull for trim.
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

// ------------------------------------------- the four Deal Clock addresses ---

const HOUSE = 6.9
const pair = x => ({ ...door(x), w: 1.7 })

/** Round things hung on the back wall: a clock, a dial, a reel. */
function disc(k, { x, y, z, r, color, thick = 0.03 }) { k.ball({ x, y, z, r, sz: thick / r, seg: 14, rings: 6, color }) }
function clock(k, x, y, z, r, hour, minute) {
  disc(k, { x, y, z, r: r * 1.14, color: '#a8823c' })
  disc(k, { x, y, z: z + 0.014, r, color: '#f5eed9' })
  for (const [turn, long, wide] of [[hour / 12, 0.5, 0.05], [minute / 60, 0.78, 0.035]]) {
    const a = turn * Math.PI * 2
    k.bit({ x: x + Math.sin(a) * r * long / 2, y: y + Math.cos(a) * r * long / 2, z: z + 0.05, w: Math.max(wide, Math.abs(Math.sin(a)) * r * long), h: Math.max(wide, Math.abs(Math.cos(a)) * r * long), d: 0.012, color: '#23282a' })
  }
}

/** 300 Smith: marble, brass, and a lift that is always on its way down. */
function lobbyRoom(k) {
  const { bit, slab, tube, ball, glow } = k
  const { front, back } = shell(k, { depth: 4.5, wall: '#cfba90', floor: '#ebe4d2', ceiling: '#f0e8d3', width: HOUSE })
  for (let i = 0; i < 9; i++) for (let j = 0; j < 6; j++) if ((i + j) % 2) k.mat({ x: -3.04 + i * 0.76, y: FLOOR + 0.006, z: front - 0.38 - j * 0.75, w: 0.76, d: 0.75, color: '#3f4643' })
  slab({ y: 0.86, z: back + 0.03, w: HOUSE, h: 1.28, d: 0.06, color: '#5e3f2b', faces: ['south'] })
  bit({ y: 1.52, z: back + 0.05, w: HOUSE, h: 0.05, d: 0.1, color: '#a8823c' })
  // The lift: brass doors, and a hand of lamps for the floors above.
  slab({ x: -1.9, y: 1.38, z: back + 0.05, w: 1.72, h: 2.34, d: 0.12, color: '#8c6a2e' })
  for (const side of [-1, 1]) slab({ x: -1.9 + side * 0.36, y: 1.3, z: back + 0.13, w: 0.7, h: 2.12, d: 0.05, color: '#c6a257' })
  for (let i = 0; i < 5; i++) { const a = Math.PI * (i + 0.5) / 5; glow({ x: -1.9 - Math.cos(a) * 0.34, y: 2.62 + Math.sin(a) * 0.24, z: back + 0.12, w: 0.08, h: 0.08, d: 0.03, color: i === 1 ? '#ffb347' : '#7a5a35' }) }
  // Brass letterboxes: where the envelopes really end up.
  slab({ x: 0.62, y: 1.98, z: back + 0.05, w: 1.74, h: 1.02, d: 0.1, color: '#6b4c2a' })
  for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) bit({ x: -0.05 + i * 0.268, y: 1.62 + j * 0.24, z: back + 0.11, w: 0.235, h: 0.2, d: 0.03, color: (i * 3 + j) % 7 ? '#c9a55a' : '#e2c883' })
  slab({ x: 0.9, y: 0.75, z: back + 1.75, w: 2.3, h: 1.06, d: 0.6, color: '#6e462a' })
  for (const x of [0.1, 0.9, 1.7]) bit({ x, y: 0.74, z: back + 2.06, w: 0.66, h: 0.72, d: 0.03, color: '#845737' })
  slab({ x: 0.9, y: 1.31, z: back + 1.77, w: 2.44, h: 0.07, d: 0.74, color: '#2c312f' })
  bit({ x: 0.55, y: 1.365, z: back + 1.8, w: 0.5, h: 0.035, d: 0.36, color: '#f4ecd8' })
  tube({ x: 1.72, y: 1.5, z: back + 1.74, r: 0.02, h: 0.34, seg: 6, color: '#b8923f' })
  tube({ x: 1.72, y: 1.72, z: back + 1.74, r: 0.17, rTop: 0.09, h: 0.17, seg: 10, color: '#2d6a55' })
  k.bulb({ x: 1.72, y: 1.63, z: back + 1.74, r: 0.07, color: '#ffe2a6' })
  // A palm in the window, and a bench nobody is ever seen to use.
  tube({ x: -2.6, y: 0.48, z: front - 0.62, r: 0.24, rTop: 0.3, h: 0.52, seg: 9, color: '#b0562f' })
  for (let i = 0; i < 9; i++) { const a = i * 2.4; ball({ x: -2.6 + Math.cos(a) * 0.32, y: 1.16 + (i % 3) * 0.27, z: front - 0.62 + Math.sin(a) * 0.26, r: 0.26, sy: 0.42, seg: 6, rings: 4, color: i % 2 ? '#3f6d46' : '#5b8a55' }) }
  slab({ x: -0.75, y: 0.66, z: front - 0.62, w: 1.9, h: 0.13, d: 0.5, color: '#8d3432' })
  for (const x of [-1.55, 0.05]) bit({ x, y: 0.42, z: front - 0.62, w: 0.09, h: 0.4, d: 0.42, color: '#8c6a2e' })
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; k.bulb({ x: -0.3 + Math.cos(a) * 0.42, y: 2.78, z: front - 2 + Math.sin(a) * 0.42, r: 0.075, color: '#ffe3ab' }) }
  tube({ x: -0.3, y: 3.02, z: front - 2, r: 0.025, h: 0.56, seg: 5, color: '#a8823c' })
  lit(k, back + 0.9, { w: 4.8 })
}

/** Montague Sound: the control room, with the tape still going round. */
function studioRoom(k) {
  const { bit, slab, tube, ball, glow } = k
  const { front, back } = shell(k, { depth: 4.4, wall: '#4a5470', floor: '#9a7350', ceiling: '#343a48', width: HOUSE })
  for (let i = 0; i < 11; i++) for (let j = 0; j < 4; j++) bit({ x: -3 + i * 0.6, y: 1.02 + j * 0.6, z: back + 0.05, w: 0.56, h: 0.56, d: (i + j) % 2 ? 0.1 : 0.18, color: (i + j) % 2 ? '#39425a' : '#2d3448', faces: ['south', 'up', 'east', 'west'] })
  // Eight bars of something good, in neon.
  for (let i = 0; i < 25; i++) glow({ x: -1.5 + i * 0.125, y: 2.42, z: back + 0.2, w: 0.05, h: 0.08 + 0.62 * Math.abs(Math.sin(i * 0.9) * Math.cos(i * 0.27)), d: 0.03, color: i < 15 ? '#ff7a59' : '#8a4a45' })
  const desk = back + 1.75
  slab({ x: -0.6, y: 0.62, z: desk, w: 4.3, h: 0.8, d: 0.5, color: '#6f4a31' })
  k.tilted({ x: -0.6, y: 1.12, z: desk + 0.06, w: 4.4, h: 0.09, d: 1.05, tilt: -0.24, color: '#23272f' })
  k.tilted({ x: -0.6, y: 1.36, z: desk - 0.54, w: 4.4, h: 0.32, d: 0.1, tilt: -0.24, color: '#2e333d' })
  for (let i = 0; i < 18; i++) {
    const x = -2.62 + i * 0.238
    glow({ x, y: 1.37, z: desk - 0.475, w: 0.12, h: 0.035 + 0.05 * ((i * 5) % 4), d: 0.02, color: (i * 7) % 5 ? '#8ce09a' : '#ffb84d' })
    for (let j = 0; j < 3; j++) bit({ x, y: 1.255 - j * 0.045, z: desk - 0.28 + j * 0.17, w: 0.055, h: 0.05, d: 0.055, color: ['#d8573c', '#e5c15a', '#c8ccd2'][(i + j) % 3] })
    bit({ x, y: 1.09, z: desk + 0.24 + 0.09 * ((i * 3) % 4), w: 0.07, h: 0.05, d: 0.1, color: '#e9ebee' })
  }
  for (const x of [-2.35, 1.15]) {
    slab({ x, y: 1.72, z: desk - 0.78, w: 0.44, h: 0.68, d: 0.36, color: '#1b1e23' })
    ball({ x, y: 1.6, z: desk - 0.6, r: 0.155, sz: 0.24, seg: 12, rings: 5, color: '#e7b23f' })
    ball({ x, y: 1.88, z: desk - 0.6, r: 0.06, sz: 0.4, seg: 8, rings: 4, color: '#8d939b' })
  }
  // The two-inch machine, reels up.
  slab({ x: 2.6, y: 0.86, z: back + 1.1, w: 1.24, h: 1.28, d: 0.66, color: '#a5a9ae' })
  k.tilted({ x: 2.6, y: 1.78, z: back + 1.02, w: 1.24, h: 0.8, d: 0.12, tilt: -0.3, color: '#c3c6ca' })
  for (const side of [-1, 1]) {
    disc(k, { x: 2.6 + side * 0.3, y: 1.84, z: back + 1.14, r: 0.265, color: '#5a3622', thick: 0.05 })
    disc(k, { x: 2.6 + side * 0.3, y: 1.84, z: back + 1.18, r: 0.1, color: '#e6e8ea', thick: 0.04 })
  }
  // In the window: the good microphone, and the couch the band sleeps on.
  tube({ x: 0.25, y: FLOOR + 0.02, z: front - 0.72, r: 0.2, h: 0.04, seg: 10, color: '#24282e' })
  tube({ x: 0.25, y: 0.98, z: front - 0.72, r: 0.018, h: 1.5, seg: 6, color: '#b9bec4' })
  k.turned({ x: 0.25, y: 1.72, z: front - 0.72, seg: 10, color: '#c9ccd0', profile: [[0.045, 0], [0.075, 0.05], [0.075, 0.2], [0.05, 0.27], [0, 0.29]] })
  slab({ x: -1.5, y: 0.56, z: front - 0.86, w: 2.2, h: 0.42, d: 0.78, color: '#b4502f' })
  slab({ x: -1.5, y: 0.92, z: front - 1.2, w: 2.2, h: 0.5, d: 0.2, color: '#a24628' })
  for (const x of [-2.5, -0.5]) slab({ x, y: 0.72, z: front - 0.86, w: 0.2, h: 0.5, d: 0.78, color: '#a24628' })
  lit(k, back + 2.7, { w: 3.6, color: '#ffd9a0' })
}

/** Court St Reading Room: two walls of books and the green lamps. */
function readingRoom(k) {
  const { bit, slab, tube, glow } = k
  const { front, back } = shell(k, { depth: 4.6, wall: '#7a5536', floor: '#8b6240', ceiling: '#e3d7bd', width: HOUSE })
  const rng = makeRng('court-reading-room')
  const cloth = ['#8c2f2a', '#2f4f4a', '#c49a4a', '#38476a', '#6d3b52', '#dfcfaa', '#4b5a33', '#a5583a']
  for (let row = 0; row < 5; row++) {
    const y = 0.5 + row * 0.52
    slab({ y: y - 0.03, z: back + 0.2, w: HOUSE - 0.1, h: 0.045, d: 0.4, color: '#5b3c25', faces: ['south', 'up', 'down'] })
    for (let x = -3.3; x < 3.28;) {
      const w = rng.range(0.05, 0.13), h = rng.range(0.29, 0.42)
      if (!rng.chance(0.06)) bit({ x: x + w / 2, y: y + h / 2, z: back + 0.24, w: w - 0.008, h, d: 0.24, color: rng.pick(cloth), faces: ['south', 'up'] })
      x += w
    }
  }
  for (const x of [-3.36, -1.14, 1.14, 3.36]) slab({ x, y: 1.65, z: back + 0.22, w: 0.09, h: 2.86, d: 0.46, color: '#4e331f' })
  // The rolling ladder, left where somebody stopped.
  for (const side of [-1, 1]) k.tilted({ x: 2.1 + side * 0.2, y: 1.52, z: back + 0.72, w: 0.05, h: 2.7, d: 0.05, tilt: -0.14, color: '#b98a4e' })
  for (let i = 0; i < 7; i++) bit({ x: 2.1, y: 0.5 + i * 0.36, z: back + 0.88 - i * 0.05, w: 0.4, h: 0.035, d: 0.06, color: '#b98a4e' })
  for (const [z, x] of [[back + 1.75, -0.7], [front - 1.02, -0.9]]) {
    slab({ x, y: 0.96, z, w: 4, h: 0.07, d: 0.84, color: '#9a6538' })
    for (const u of [-1.85, 1.85]) for (const v of [-0.33, 0.33]) bit({ x: x + u, y: 0.58, z: z + v, w: 0.08, h: 0.72, d: 0.08, color: '#6d4526' })
    for (const u of [-1.2, 0, 1.2]) {
      tube({ x: x + u, y: 1.01, z, r: 0.09, h: 0.03, seg: 9, color: '#b8923f' })
      tube({ x: x + u, y: 1.17, z, r: 0.016, h: 0.32, seg: 5, color: '#b8923f' })
      k.turned({ x: x + u, y: 1.34, z, seg: 8, sz: 0.6, color: '#2f7d55', profile: [[0.2, 0], [0.18, 0.07], [0.09, 0.11], [0, 0.12]] })
      glow({ x: x + u, y: 1.335, z, w: 0.28, h: 0.02, d: 0.13, color: '#ffe9ab' })
      k.mat({ x: x + u + 0.36, y: 1.0, z: z + 0.12, w: 0.36, d: 0.26, color: '#f3ead3' })
      bit({ x: x + u + 0.36, y: 1.004, z: z + 0.12, w: 0.012, h: 0.012, d: 0.26, color: '#b8a98a' })
    }
    for (const u of [-1.5, -0.35, 0.85]) {
      slab({ x: x + u, y: 0.66, z: z + 0.66, w: 0.42, h: 0.05, d: 0.4, color: '#6d4526' })
      bit({ x: x + u, y: 1.0, z: z + 0.85, w: 0.42, h: 0.6, d: 0.04, color: '#7f5230' })
      for (const v of [-0.17, 0.17]) bit({ x: x + u + v, y: 0.43, z: z + 0.66, w: 0.04, h: 0.42, d: 0.34, color: '#5b3c25' })
    }
  }
  clock(k, 0, 3.0, back + 0.47, 0.2, 4.6, 36)
  lit(k, back + 2.6, { w: 4.4, color: '#ffe0a8' })
}

/** The hotel on Atlantic: a key for every room, and the night porter's chair. */
function hotelRoom(k) {
  const { bit, slab, tube, ball } = k
  const { front, back } = shell(k, { depth: 4.5, wall: '#7e3236', floor: '#c9a673', ceiling: '#ead9b6', width: HOUSE })
  slab({ y: 0.78, z: back + 0.03, w: HOUSE, h: 1.12, d: 0.06, color: '#4b2a20', faces: ['south'] })
  k.mat({ x: 1.95, y: FLOOR + 0.006, z: front - 1.5, w: 1.5, d: 3, color: '#a02c2f' })
  slab({ x: -0.55, y: 0.76, z: back + 1.35, w: 3.7, h: 1.08, d: 0.62, color: '#5d3424' })
  for (let i = 0; i < 4; i++) bit({ x: -1.92 + i * 0.91, y: 0.76, z: back + 1.67, w: 0.74, h: 0.76, d: 0.03, color: '#7a4a30' })
  slab({ x: -0.55, y: 1.33, z: back + 1.37, w: 3.86, h: 0.07, d: 0.76, color: '#e8dfcc' })
  // Pigeonholes: some with a key, some with a message.
  slab({ x: -0.55, y: 2.06, z: back + 0.1, w: 3.3, h: 1.34, d: 0.2, color: '#3a2018', faces: ['south', 'east', 'west', 'up', 'down'] })
  for (let i = 0; i < 9; i++) for (let j = 0; j < 4; j++) {
    const x = -1.99 + i * 0.36, y = 1.56 + j * 0.33
    bit({ x, y: y - 0.135, z: back + 0.22, w: 0.34, h: 0.025, d: 0.05, color: '#a8693f' })
    if ((i * 5 + j * 3) % 4) { bit({ x, y: y - 0.02, z: back + 0.215, w: 0.035, h: 0.15, d: 0.02, color: '#e0b659' }); bit({ x, y: y - 0.1, z: back + 0.215, w: 0.09, h: 0.055, d: 0.02, color: '#b5302f' }) }
    else bit({ x: x + 0.02, y: y - 0.06, z: back + 0.215, w: 0.2, h: 0.12, d: 0.02, color: '#f6efdc' })
  }
  for (let i = 0; i < 9; i += 1) bit({ x: -2.17 + i * 0.36, y: 2.06, z: back + 0.22, w: 0.025, h: 1.32, d: 0.05, color: '#a8693f' })
  for (const [i, hour] of [[0, 1.2], [1, 7.2], [2, 10.2]]) clock(k, 1.72 + i * 0.6, 2.42, back + 0.08, 0.2, hour, 12)
  tube({ x: 0.35, y: 1.395, z: back + 1.45, r: 0.07, h: 0.03, seg: 10, color: '#3a2018' })
  ball({ x: 0.35, y: 1.41, z: back + 1.45, r: 0.06, sy: 0.7, seg: 10, rings: 5, color: '#d9b04c' })
  bit({ x: -0.7, y: 1.385, z: back + 1.42, w: 0.52, h: 0.035, d: 0.34, color: '#f6efdc' })
  tube({ x: -1.95, y: 1.53, z: back + 1.35, r: 0.022, h: 0.34, seg: 6, color: '#b8923f' })
  tube({ x: -1.95, y: 1.74, z: back + 1.35, r: 0.18, rTop: 0.11, h: 0.2, seg: 10, color: '#f2dcae' })
  k.bulb({ x: -1.95, y: 1.65, z: back + 1.35, r: 0.075, color: '#ffe1a0' })
  // Two club chairs and a lamp in the window.
  for (const [x, side] of [[-2.35, 1], [-0.55, -1]]) {
    slab({ x, y: 0.56, z: front - 0.86, w: 0.78, h: 0.4, d: 0.74, color: '#2f5a52' })
    slab({ x: x - side * 0.34, y: 0.86, z: front - 0.86, w: 0.18, h: 0.78, d: 0.8, color: '#294e47' })
    for (const z of [-0.36, 0.36]) slab({ x, y: 0.72, z: front - 0.86 + z, w: 0.76, h: 0.34, d: 0.14, color: '#294e47' })
  }
  tube({ x: -1.45, y: 0.72, z: front - 0.86, r: 0.28, h: 0.04, seg: 12, color: '#7a4a30' })
  tube({ x: -1.45, y: 0.46, z: front - 0.86, r: 0.04, h: 0.48, seg: 6, color: '#b8923f' })
  tube({ x: -1.45, y: 0.9, z: front - 0.86, r: 0.025, h: 0.32, seg: 6, color: '#b8923f' })
  tube({ x: -1.45, y: 1.14, z: front - 0.86, r: 0.2, rTop: 0.12, h: 0.22, seg: 10, color: '#f2dcae' })
  k.bulb({ x: -1.45, y: 1.05, z: front - 0.86, r: 0.08, color: '#ffe1a0' })
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; k.bulb({ x: Math.cos(a) * 0.5, y: 2.74 + (i % 2) * 0.12, z: front - 2.1 + Math.sin(a) * 0.5, r: 0.07, color: '#ffe3ab' }) }
  tube({ x: 0, y: 3.02, z: front - 2.1, r: 0.03, h: 0.6, seg: 5, color: '#b8923f' })
  lit(k, back + 0.8, { w: 4.6 })
}

/** Fronts by name. Openings are in the house's own metres, its middle at 0. The
 * first 0.7 m on the left stays wall: street-details hangs a poster there. */
export const SHOP_FRONTS = {
  keys: { stone: '#4a4c49', board: '#d8aa45', awning: '#3a4440', frame: '#2f3634', openings: [window_(-0.95, 3.3), door(2.03)], room: keysRoom },
  tailor: { stone: '#33435a', board: '#26324a', awning: '#2c3a52', frame: '#c8b88f', openings: [window_(-0.85, 3.7), door(2.05)], room: tailorRoom },
  cobbler: { stone: '#8a6442', board: '#5b3f2a', awning: '#6d4a30', frame: '#dccba6', openings: [window_(-1.75, 2.1), door(0), window_(1.75, 2.1)], room: cobblerRoom },
  florist: { stone: '#4b6652', board: '#33503f', awning: '#ece3cc', stripe: '#5f8465', frame: '#e8dfc9', openings: [window_(-1.2, 3.2), door(1.25), window_(2.6, 0.9)], room: floristRoom },
  luncheonette: { stone: '#e0d4b9', board: '#efe5cd', awning: '#f3ead6', stripe: '#b5402f', frame: '#8d3f31', openings: [window_(-1.55, 2.5), { x: 0.75, y: 1.88, w: 1.4, h: 1.44, shop: true, hatch: true }, door(2.55)], room: luncheonetteRoom },
  // The Deal Clock addresses are a little wider, with a pair of doors and no
  // awning: each has its own cover out to the kerb (gen/lobbies.js).
  smith: { stone: '#c9b995', board: '#1f4438', awning: null, frame: '#a8823c', openings: [window_(-1.05, 3.4), pair(1.95)], room: lobbyRoom },
  studio: { stone: '#39404f', board: '#1c2028', awning: null, frame: '#d8573c', openings: [window_(-1.05, 3.4), pair(1.95)], room: studioRoom },
  reading: { stone: '#a48f6c', board: '#33241a', awning: null, frame: '#4a3323', openings: [window_(-1.05, 3.4), pair(1.95)], room: readingRoom },
  hotel: { stone: '#dccdad', board: '#641c25', awning: null, frame: '#a8823c', openings: [window_(-1.05, 3.4), pair(1.95)], room: hotelRoom },
}

export function buildShopRoom(set, atlas, front, { point, yaw, f }) {
  front.room({ ...tools(set, atlas, point, yaw), f })
}
