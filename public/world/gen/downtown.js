/**
 * Downtown at walking height. The towers were always handsome; this is what
 * happens round their feet: shops along the bottom of them, a greenmarket on
 * Montague, a parking garage that thinks it is a tape deck, a square with
 * trees in it, and a wall on Smith where they show films once it is dark.
 *
 * Paving is flush, so you can still cut across all of it. Everything painted
 * is in downtown-paint.js; the film and the reels are in game/downtown.js.
 */
import { makeRng } from '../engine/state.js'
import { LOT, groundKit } from './grounds.js'
import { mix } from './paint-kit.js'
import { tools } from './shop-rooms.js'

const NORTH = Math.PI, SOUTH = 0, WEST = Math.PI / 2, EAST = -Math.PI / 2
/** Which way a face looks, the way a billboard counts it. */
const out = ry => [-Math.sin(ry), Math.cos(ry)]

/**
 * Shops along the street side of a tower: `u` is the middle of the row, on the
 * wall at `x`/`z`. Every bay is one of the painted fronts, in this order.
 */
export const ROW = { bay: 6.2, h: 4.4, deep: 1.1 }
export const ROWS = [
  { id: 'court-tower', x: -81.95, z: -232.4, ry: WEST, fronts: [0, 1, 2, 3, 4] },
  { id: 'court-south', x: -86.45, z: -152.8, ry: WEST, fronts: [5, 6, 7, 2] },
  { id: 'atlantic-corner', x: -67.2, z: -136.7, ry: SOUTH, fronts: [3, 0, 7, 1, 6] },
  { id: 'court-west', x: -113.55, z: -194, ry: EAST, fronts: [6, 4, 0, 5, 7, 3] },
  { id: 'smith-west', x: 206.45, z: -319.3, ry: EAST, fronts: [1, 7, 5, 3, 0, 2] },
  { id: 'smith-north', x: 233.55, z: -330, ry: WEST, fronts: [4, 2, 6, 1, 7] },
  { id: 'smith-ramp', x: 238.35, z: -368.9, ry: WEST, fronts: [0, 5, 3, 6, 4] },
  { id: 'smith-mid', x: 239.4, z: -235.1, ry: WEST, fronts: [2, 7, 1, 4, 5] },
  { id: 'montague', x: 120.3, z: -396.15, ry: SOUTH, fronts: [7, 3, 6, 0, 2, 1] },
]
/** The middle of each bay, on the face of the shops. */
export function bays(row) {
  const [ox, oz] = out(row.ry), c = Math.cos(row.ry), s = Math.sin(row.ry), n = row.fronts.length
  return row.fronts.map((front, i) => { const u = (i - (n - 1) / 2) * ROW.bay; return { front, u, x: row.x + u * c + ox * ROW.deep, z: row.z + u * s + oz * ROW.deep, ry: row.ry } })
}

export const GARAGE = { x: -55.25, z: -275.9, w: 42.56, d: 37.37, h: 9.6 }
/** Two spools a side, in meters from the middle of the wall. */
export const REELS = { r: 1.55, u: 5.7, y: 4.9 }
export const DECKS = [{ x: GARAGE.x - GARAGE.w / 2 - 0.3, z: GARAGE.z, ry: WEST }, { x: GARAGE.x, z: GARAGE.z - GARAGE.d / 2 - 0.3, ry: NORTH }]

export const MARKET = { x0: -58, x1: 6, z0: -360, z1: -306, arch: { x: -26, z: -360.6, half: 4.6 } }
export const TENTS = [-352, -343, -334, -325, -316].flatMap((z, i) => [[-46, z, EAST], [-33.6, z, WEST], [-18.4, z, EAST], [-6, z, WEST]].map(([x, zz, ry], j) => ({ x, z: zz, ry, i: i * 4 + j })))

export const GREEN = { x0: 88, x1: 168, z0: -364, z1: -302 }
export const CINEMA = { x0: 150, x1: 207, z0: -216, z1: -152, screen: { x: 147.6, z: -193.4, y: 9.6, w: 22, h: 12.4, ry: EAST }, booth: { x: 201, z: -177.6 } }

/** Where each street tree stands: checked against every door, curb and stop by tools/downtown.test.mjs. */
export const AVENUES = [
  ...[-352, -336, -320, -306].flatMap(z => [[-111, z], [-88.6, z]]), ...[-206, -184, -166, -142].map(z => [-88.6, z]), ...[-168, -158].map(z => [-111, z]),
  ...[-52, -37, -14, 8, 26].map(x => [x, -367.4]), ...[-84, -58, -40, -22, -4, 14, 30].map(x => [x, -392.6]), ...[106, 122, 138, 156, 174, 192].flatMap(x => [[x, -392.6], [x, -367.4]]),
  ...[-352, -338, -324].flatMap(z => [[208.8, z], [231.2, z]]), ...[-236, -218, -200, -180, -162, -146].flatMap(z => [[208.8, z], [231.2, z]]),
  ...[-30, -14, 4, 22, 42, 74, 90, 106, 122].map(x => [x, -131.2]), ...[88, 104, 120, 134, 147.5, 174].map(x => [x, -108.8]),
]

const PRODUCE = [['#c8402f', '#d95a3c'], ['#e39a32', '#eeb54c'], ['#6f9a45', '#87b055'], ['#7a3f6c', '#93548a'], ['#e8d9a8', '#f2e8c4'], ['#d86f4a', '#e98a5e'], ['#4c7a3c', '#a8c05a'], ['#a3262e', '#b93a3f']]
const CLOTH = ['#d9583f', '#2f8f92', '#e3a83c', '#4f7f4a', '#7b4f86', '#3f6f9f']

function tent(k, { x, z, ry, i }) {
  const c = Math.cos(ry), s = Math.sin(ry), place = (u, y, v) => ({ x: x + u * c - v * s, y, z: z + u * s + v * c }), t = tools(k.set, k.atlas, place, ry), rng = makeRng('stall:' + i), color = CLOTH[i % CLOTH.length], cream = '#f4ecd8'
  for (const u of [-1.5, 1.5]) for (const v of [-1.5, 1.5]) t.bit({ x: u, y: 1.15, z: v, w: 0.06, h: 2.3, d: 0.06, color: '#d5d8d6' })
  const top = place(0, 3.25, 0)
  for (const [a, b] of [[[-1.6, 1.6], [1.6, 1.6]], [[1.6, 1.6], [1.6, -1.6]], [[1.6, -1.6], [-1.6, -1.6]], [[-1.6, -1.6], [-1.6, 1.6]]]) {
    const at = q => [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q]
    for (let j = 0; j < 4; j++) {
      const p = at(j / 4), q = at((j + 1) / 4), tone = j % 2 ? cream : color
      k.fine.quad([place(p[0], 2.3, p[1]), place(q[0], 2.3, q[1]), top, top], tone, k.white); k.fine.quad([place(q[0], 2.28, q[1]), place(p[0], 2.28, p[1]), top, top], tone, k.white)
      k.fine.quad([place(p[0], 2.02, p[1]), place(q[0], 2.02, q[1]), place(q[0], 2.3, q[1]), place(p[0], 2.3, p[1])], tone, k.white)
    }
  }
  t.slab({ y: 0.72, z: 0.85, w: 2.9, h: 0.08, d: 0.95, color: '#a9814f' }); t.bit({ y: 0.36, z: 1.28, w: 2.9, h: 0.66, d: 0.03, color })
  for (let j = 0; j < 4; j++) {
    const u = -1.08 + j * 0.72, [deep, light] = PRODUCE[(i * 3 + j) % PRODUCE.length]
    t.bit({ x: u, y: 0.86, z: 0.9, w: 0.62, h: 0.2, d: 0.66, color: '#7d5a34' }); t.mat({ x: u, y: 0.965, z: 0.9, w: 0.56, d: 0.6, color: deep })
    for (let n = 0; n < 4; n++) t.ball({ x: u + (n % 2 ? 0.13 : -0.13), y: 1, z: 0.9 + (n < 2 ? 0.14 : -0.14), r: rng.range(0.11, 0.15), seg: 5, rings: 3, color: n % 2 ? deep : light })
  }
  t.bit({ x: rng.range(-0.8, 0.8), y: 0.22, z: -0.7, w: 0.6, h: 0.42, d: 0.46, color: '#7d5a34' })
  const p = place(0, 0, 0.85); k.solid('market-stall', p.x, p.z, 1.5, 0.52, 0.95, ry)
}

function market(k) {
  const { x0, x1, z0, z1, arch } = MARKET
  k.lay('cobble', MARKET, { color: '#dccbb0', span: 16 })
  for (const x of [-39.8, -26, -12.2]) k.lay('sidewalk', { x0: x - 2.4, x1: x + 2.4, z0, z1 }, { color: '#efe4cd', y: 0.029, span: 12 })
  for (const t of TENTS) tent(k, t)
  // The way in from Montague: two timber posts and a painted board (downtown-paint.js).
  for (const s of [-1, 1]) { k.box({ x: arch.x + s * arch.half, y: 2.4, z: arch.z, w: 0.34, h: 4.8, d: 0.34, color: '#5d7a4c' }); k.solid('market-arch', arch.x + s * arch.half, arch.z, 0.18, 0.18, 4.8) }
  k.box({ x: arch.x, y: 4.62, z: arch.z, w: arch.half * 2 + 1.4, h: 1.3, d: 0.14, color: '#3f5a36' })
  // Bulbs from corner to corner of each aisle, on poles between the tents: over your head, and over the camera behind it.
  for (const x of [-39.8, -12.2]) {
    for (const [px, pz] of [[x - 6.2, -347.5], [x + 6.2, -329.5], [x - 6.2, -329.5], [x + 6.2, -320.5]]) { k.tube({ x: px, y: 2.35, z: pz, r: 0.05, h: 4.7, seg: 6, color: '#5d7a4c' }); k.post('light-pole', px, pz, 0.08, 4.7) }
    for (const [a, b] of [[-347.5, -329.5], [-329.5, -320.5]]) k.bulbs({ x: x - 6.2, y: 4.6, z: a }, { x: x + 6.2, y: 4.6, z: b }, { count: 13, sag: 0.35, colors: ['#ffe2a6', '#ffd08a'] })
  }
  for (const [x, z] of [[-39.8, -343], [-12.2, -343], [-39.8, -325], [-12.2, -325], [-26, -356]]) k.set.emissive && k.lamp({ x, y: 2.6, z, color: '#ffd59a', power: 15, distance: 16 })
  // A piano somebody rolls out, crates to sit on, the farm's own truck.
  const [px, pz] = [-26, -331], t = tools(k.set, k.atlas, (u, y, v) => ({ x: px + u, y, z: pz + v }), 0)
  t.slab({ y: 0.72, w: 1.5, h: 1.24, d: 0.56, color: '#3a6f73' }); t.bit({ y: 0.78, z: 0.42, w: 1.4, h: 0.08, d: 0.3, color: '#f4ecd8' }); t.bit({ y: 0.83, z: 0.38, w: 1.3, h: 0.03, d: 0.16, color: '#1f2426' }); t.bit({ y: 0.42, z: 1, w: 0.8, h: 0.1, d: 0.36, color: '#8a5a38' }); k.solid('piano', px, pz, 0.76, 0.4, 1.35)
  for (const [x, z, color] of [[-28.4, -329.4, '#7d5a34'], [-24.2, -328.8, '#8a6540'], [-27.6, -327.6, '#7d5a34']]) { k.box({ x, y: 0.21, z, w: 0.5, h: 0.42, d: 0.42, color }); k.solid('crate', x, z, 0.25, 0.21, 0.42) }
  for (const [x, z] of [[-54.6, -309.4], [-54.6, -322], [2.6, -309.4], [2.6, -324], [2.6, -340]]) k.tree(x, z, { size: 1.05 })
  farmTruck(k, -46, -309.6)
}
function farmTruck(k, x, z) {
  const t = tools(k.set, k.atlas, (u, y, v) => ({ x: x + u, y, z: z + v }), 0)
  t.slab({ x: -0.9, y: 0.78, w: 4, h: 0.2, d: 2, color: '#5b4632' }); for (const v of [-0.96, 0.96]) for (const y of [1.08, 1.42]) t.bit({ x: -0.9, y, z: v, w: 4, h: 0.2, d: 0.07, color: '#a9814f' }); t.bit({ x: -2.86, y: 1.25, w: 0.07, h: 0.56, d: 1.9, color: '#a9814f' })
  t.slab({ x: 1.95, y: 1.3, w: 1.5, h: 1.24, d: 1.9, color: '#3f7f86' }); t.slab({ x: 1.95, y: 2.06, w: 1.34, h: 0.3, d: 1.76, color: '#357078' }); t.slab({ x: 3.15, y: 0.98, w: 1.0, h: 0.6, d: 1.8, color: '#3f7f86' }); t.bit({ x: 2.72, y: 1.62, w: 0.04, h: 0.5, d: 1.6, color: '#1c2a30' })
  for (const u of [-1.9, 2.7]) for (const v of [-0.95, 0.95]) k.wheel({ x: x + u, y: 0.42, z: z + v, r: 0.42 })
  for (let i = 0; i < 5; i++) t.ball({ x: -2.2 + i * 0.62, y: 1.36, z: (i % 2) * 0.7 - 0.35, r: 0.36, seg: 6, rings: 4, color: i % 2 ? '#e07b2e' : '#d96a26' })
  k.solid('farm-truck', x + 0.3, z, 3.4, 1.05, 2.1)
}

function shopRow(k, row) {
  const [ox, oz] = out(row.ry), n = row.fronts.length, long = n * ROW.bay, { h, deep } = ROW
  const t = tools(k.set, k.atlas, (u, y, v) => ({ x: row.x + u * Math.cos(row.ry) - v * Math.sin(row.ry), y, z: row.z + u * Math.sin(row.ry) + v * Math.cos(row.ry) }), row.ry)
  t.slab({ y: h / 2, z: deep / 2, w: long, h, d: deep, color: '#4a4d50', topColor: '#7c776c', topRect: k.white, faces: ['south', 'east', 'west', 'up'] })
  t.slab({ y: h + 0.1, z: deep / 2 + 0.06, w: long + 0.3, h: 0.28, d: deep + 0.14, color: '#c9bfa8' })
  k.solid('shop-row', row.x + ox * deep / 2, row.z + oz * deep / 2, long / 2, deep / 2, h, row.ry)
  for (const [i, { front, u }] of bays(row).entries()) {
    t.bit({ x: u - ROW.bay / 2 + 0.02, y: h / 2, z: deep + 0.08, w: 0.34, h, d: 0.2, color: '#c9bfa8' })
    // Light over the glass, so the window under it stays a picture.
    k.set.emissive.billboard({ ...t.place(u, 3.02, deep + 0.05), w: 4.9, h: 0.3, ry: row.ry, color: '#ffe0a6', rect: k.white, emissive: true, lightAt: 0.12 + ((front * 7 + i * 3) % 5) * 0.12 })
    if ((front + i) % 2) for (let j = 0; j < 8; j++) {
      const a = u - 2.5 + j * 0.625, b = a + 0.625, color = j % 2 ? '#f4ecd8' : CLOTH[front % CLOTH.length], p = t.place, F = deep + 0.08
      k.fine.quad([p(a, 2.55, F + 1), p(b, 2.55, F + 1), p(b, 3.24, F), p(a, 3.24, F)], color, k.white); k.fine.quad([p(b, 2.53, F + 1), p(a, 2.53, F + 1), p(a, 3.22, F), p(b, 3.22, F)], color, k.white); k.fine.quad([p(a, 2.33, F + 1), p(b, 2.33, F + 1), p(b, 2.55, F + 1), p(a, 2.55, F + 1)], color, k.white)
    } else {
      // A round one on a bracket, for people walking with their heads down.
      const sign = u + 2.5, y = 3.05; t.bit({ x: sign, y: y + 0.56, z: deep + 0.5, w: 0.05, h: 0.05, d: 1, color: '#23292b' }); t.bit({ x: sign, y: y + 0.45, z: deep + 0.62, w: 0.03, h: 0.2, d: 0.03, color: '#23292b' })
      t.turned({ x: sign - 0.05, y, z: deep + 0.62, seg: 9, across: true, color: '#f4ecd8', profile: [[0.02, 0], [0.36, 0], [0.36, 0.1], [0.02, 0.1]] }); t.turned({ x: sign - 0.065, y, z: deep + 0.62, seg: 9, across: true, color: CLOTH[(front + 2) % CLOTH.length], profile: [[0.02, 0], [0.27, 0], [0.27, 0.13], [0.02, 0.13]] })
    }
    if (i % 2) t.lamp({ x: u - ROW.bay / 2, y: 2.7, z: deep + 1.1, color: '#ffdca4', power: 11, distance: 12 })
  }
}
/** Paving from the curb to the shops, so a row stands on a street and not beside one. */
const APRONS = [
  { x0: -90.8, x1: -81.9, z0: -250.8, z1: -214 }, { x0: -90.8, x1: -86.4, z0: -168.6, z1: -129.2 }, { x0: -86.4, x1: -48, z0: -136.8, z1: -129.2 }, { x0: -113.6, x1: -109.2, z0: -213.4, z1: -174.6 },
  { x0: 206.3, x1: 210.8, z0: -340.4, z1: -298.6 }, { x0: 229.2, x1: 233.8, z0: -346.4, z1: -312 }, { x0: 229.2, x1: 238.6, z0: -386.6, z1: -350.8 }, { x0: 229.2, x1: 239.6, z0: -251.8, z1: -218.6 }, { x0: 100, x1: 140.6, z0: -396.4, z1: -389.2 },
]

function garage(k) {
  for (const { x, z, ry } of DECKS) {
    const long = ry === WEST ? GARAGE.d : GARAGE.w, [ox, oz] = out(ry)
    k.box({ x: x + ox * 0.02, y: 4.9, z: z + oz * 0.02, w: long - 2.6, h: 8.5, d: 0.3, ry, color: '#23262b' })
    for (const u of [-long / 2 + 3, 0, long / 2 - 3]) k.box({ x: x - ox * 0.24 + u * Math.cos(ry), y: 4.6, z: z - oz * 0.24 + u * Math.sin(ry), w: 0.3, h: 9.2, d: 0.3, ry, color: '#6c7074' })
  }
}

function green(k) {
  const { x0, x1, z0, z1 } = GREEN, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, path = 4.4
  k.lay('sidewalk', { x0: x0 - 2.4, x1: x1 + 2.4, z0: z0 - 2.4, z1: z1 + 2.4 }, { color: '#e6dcc6', span: 14 })
  const lawns = [[x0, cx - path / 2 - 6, z0, cz - path / 2 - 5], [cx + path / 2 + 6, x1, z0, cz - path / 2 - 5], [x0, cx - path / 2 - 6, cz + path / 2 + 5, z1], [cx + path / 2 + 6, x1, cz + path / 2 + 5, z1]]
  for (const [a, b, c, d] of lawns) {
    k.lay('grass', { x0: a, x1: b, z0: c, z1: d }, { color: '#d4e4b8', y: 0.03, span: 9 })
    for (const [x, z, w, dd] of [[(a + b) / 2, c, b - a, 0.2], [(a + b) / 2, d, b - a, 0.2], [a, (c + d) / 2, 0.2, d - c], [b, (c + d) / 2, 0.2, d - c]]) k.box({ x, y: 0.09, z, w: w + 0.2, h: 0.18, d: dd + 0.2, color: '#b9ae97', faces: ['east', 'west', 'south', 'north', 'up'] })
    for (const [u, v] of [[0.18, 0.2], [0.72, 0.28], [0.34, 0.78], [0.84, 0.8]]) k.tree(a + (b - a) * u, c + (d - c) * v, { size: 1.15 })
  }
  // The fountain is a record. The needle is the spout.
  const t = tools(k.set, k.atlas, (u, y, v) => ({ x: cx + u, y, z: cz + v }), 0)
  t.turned({ seg: 24, color: '#c3b79f', profile: [[4.4, 0], [4.4, 0.52], [4, 0.56], [3.95, 0.3]] }); t.turned({ y: 0.3, seg: 24, color: '#22333b', profile: [[3.95, 0], [1.3, 0.07]] })
  for (const r of [3.3, 2.7, 2.1]) k.arc(cx, cz, r, 0.07, '#4f7884', { y: 0.36 + (3.95 - r) * 0.027, seg: 24 })
  t.turned({ y: 0.36, seg: 18, color: '#d9583f', profile: [[1.3, 0], [0.12, 0.05]] }); t.turned({ y: 0.4, seg: 8, color: '#c9a45a', profile: [[0.12, 0], [0.09, 0.5], [0.02, 0.62]] })
  t.tilted({ x: 3.3, y: 1.12, z: -1.6, w: 0.14, h: 0.14, d: 4.6, tilt: 0.1, color: '#aeb6b8' }); t.tube({ x: 3.3, y: 0.7, z: -3.9, r: 0.3, h: 1.4, seg: 8, color: '#8a9396' }); t.bit({ x: 3.3, y: 0.86, z: 0.75, w: 0.5, h: 0.26, d: 0.8, color: '#23292b' })
  k.post('fountain', cx, cz, 4.4, 0.6)
  for (const [x, z, ry] of [[cx - 8.2, cz - 3, EAST], [cx - 8.2, cz + 3, EAST], [cx + 8.2, cz - 3, WEST], [cx + 8.2, cz + 3, WEST], [cx - 3, cz - 7.2, SOUTH], [cx + 3, cz + 7.2, NORTH]]) bench(k, x, z, ry)
  for (const [i, [x, z]] of [[x0 + 6, cz], [x0 + 10, cz], [x1 - 6, cz], [x1 - 10, cz]].entries()) chess(k, x, z, i)
  for (const [x, z] of [[cx - 9.6, cz - 8.4], [cx + 9.6, cz - 8.4], [cx - 9.6, cz + 8.4], [cx + 9.6, cz + 8.4]]) lampPost(k, x, z)
}
function bench(k, x, z, ry) {
  const t = tools(k.set, k.atlas, (u, y, v) => ({ x: x + u * Math.cos(ry) - v * Math.sin(ry), y, z: z + u * Math.sin(ry) + v * Math.cos(ry) }), ry)
  t.bit({ y: 0.46, w: 2, h: 0.07, d: 0.5, color: '#8a5a38' }); t.bit({ y: 0.82, z: -0.24, w: 2, h: 0.34, d: 0.06, color: '#8a5a38' }); for (const s of [-1, 1]) t.bit({ x: s * 0.86, y: 0.42, w: 0.07, h: 0.84, d: 0.48, color: '#23292b' })
  k.solid('bench', x, z, 1, 0.28, 0.9, ry)
}
function chess(k, x, z, i) {
  const t = tools(k.set, k.atlas, (u, y, v) => ({ x: x + u, y, z: z + v }), 0)
  t.turned({ color: '#a7a295', profile: [[0.3, 0], [0.14, 0.1], [0.14, 0.7]] }); t.slab({ y: 0.74, w: 0.92, h: 0.08, d: 0.92, color: '#cfc8b6' })
  for (let a = 0; a < 6; a++) for (let b = 0; b < 6; b++) if ((a + b) % 2) t.mat({ x: -0.35 + a * 0.14, y: 0.786, z: -0.35 + b * 0.14, w: 0.14, d: 0.14, color: '#3a3f42' })
  const rng = makeRng('chess:' + i); for (let n = 0; n < 5; n++) t.bit({ x: -0.35 + rng.int(0, 5) * 0.14, y: 0.84, z: -0.35 + rng.int(0, 5) * 0.14, w: 0.05, h: 0.11, d: 0.05, color: n % 2 ? '#1f2426' : '#f4ecd8' })
  for (const s of [-1, 1]) t.turned({ x: s * 0.98, color: '#a7a295', profile: [[0.26, 0], [0.26, 0.44], [0, 0.46]] })
  k.solid('chess-table', x, z, 1.24, 0.46, 0.8)
}
function lampPost(k, x, z) {
  k.tube({ x, y: 1.7, z, r: 0.06, h: 3.4, seg: 6, color: '#2c3a33' }); k.bulb({ x, y: 3.56, z, r: 0.22, seg: 8, rings: 5, color: '#ffe3ac' }); k.lamp({ x, y: 3.4, z, color: '#ffd9a0', power: 14, distance: 14 }); k.post('light-pole', x, z, 0.08, 3.5)
}

const DECKCHAIR = [['#d9583f', '#f4ecd8'], ['#2f8f92', '#f4ecd8'], ['#e3a83c', '#7b4f86'], ['#3f6f9f', '#f4ecd8']]
function cinema(k) {
  const { x0, x1, z0, z1, screen, booth } = CINEMA
  k.lay('sidewalk', { x0: x0 - 2.4, x1: 210.8, z0, z1 }, { color: '#e2d8c4', span: 14 })
  k.lay('grass', { x0: x0 + 6, x1: x1 - 12, z0: z0 + 5, z1: z1 - 5 }, { color: '#cfe0b4', y: 0.03, span: 9 })
  // The wall they paint white every May. The picture itself is game/downtown.js.
  k.box({ x: screen.x - 0.16, y: screen.y, z: screen.z, w: screen.w + 1.1, h: screen.h + 1.1, d: 0.3, ry: screen.ry, color: '#22262b' })
  for (let i = 0; i < 5; i++) for (let j = 0; j < 6; j++) if (j !== 2.5) deckchair(k, 165.5 + i * 4.6, screen.z + (j < 3 ? -3 - (2 - j) * 2.4 : 3 + (j - 3) * 2.4) , (i * 5 + j * 3) % DECKCHAIR.length)
  for (const [x, z, color] of [[160.5, -186, '#d9583f'], [160.2, -200.4, '#2f8f92'], [161.4, -207, '#e3a83c']]) for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) k.patch([[x + a * 0.55, z + b * 0.55], [x + a * 0.55 + 0.55, z + b * 0.55], [x + a * 0.55 + 0.55, z + b * 0.55 + 0.55], [x + a * 0.55, z + b * 0.55 + 0.55]], (a + b) % 2 ? '#f4ecd8' : color, 0.046)
  // The projector lives in a shed on legs, painted by whoever lost the bet.
  const t = tools(k.set, k.atlas, (u, y, v) => ({ x: booth.x + v, y, z: booth.z - u }), EAST)
  for (const u of [-1.2, 1.2]) for (const v of [-1.2, 1.2]) t.bit({ x: u, y: 0.8, z: v, w: 0.2, h: 1.6, d: 0.2, color: '#5b4632' })
  k.box({ x: booth.x, y: 2.75, z: booth.z, w: 3, h: 2.3, d: 3, color: '#2f6f73' }); k.box({ x: booth.x, y: 4, z: booth.z, w: 3.6, h: 0.2, d: 3.6, color: '#1f3b46' }); k.box({ x: booth.x - 1.52, y: 3, z: booth.z, w: 0.06, h: 0.7, d: 1.3, color: '#0f1518' }); k.glow({ x: booth.x - 1.6, y: 3, z: booth.z, w: 0.08, h: 0.26, d: 0.26, color: '#fff6d8' })
  k.solid('projector', booth.x, booth.z, 1.5, 1.5, 4)
  cart(k, 200.5, -209.4); cart(k, 200.5, -204.2, '#2f8f92')
  for (const s of [-1, 1]) { const z = screen.z + s * 17.4; for (const x of [156, 177, 198]) { k.tube({ x, y: 2.4, z, r: 0.07, h: 4.8, seg: 6, color: '#4a3a2c' }); k.post('light-pole', x, z, 0.08, 4.8) } for (const x of [156, 177]) k.bulbs({ x, y: 4.7, z }, { x: x + 21, y: 4.7, z }, { count: 12, sag: 0.45, colors: ['#ffe2a6', '#ff9d6b', '#8fd6c6'] }) }
  for (const [x, z] of [[177, screen.z - 15.6], [177, screen.z + 15.6], [203, -188]]) k.lamp({ x, y: 3.6, z, color: '#ffd09a', power: 14, distance: 16 })
  for (const [x, z] of [[153, -213], [168, -213.4], [184, -213.4], [153, -174], [168, -156], [184, -156], [153, -156]]) k.tree(x, z, { size: 1.1 })
}
function deckchair(k, x, z, i) {
  const [a, b] = DECKCHAIR[i], p = (dx, y, dz) => ({ x: x + dx, y, z: z + dz })
  for (let s = 0; s < 4; s++) {
    const u0 = -0.32 + s * 0.16, u1 = u0 + 0.16, color = s % 2 ? b : a
    // Low at the hips, high behind the head; the head end is towards Smith.
    for (const [q, r] of [[[-0.42, 0.42], [0.12, 0.26]], [[0.12, 0.26], [0.72, 0.98]]]) for (const turn of [0, 1]) { const quad = [p(q[0], q[1], u0), p(q[0], q[1], u1), p(r[0], r[1], u1), p(r[0], r[1], u0)]; k.fine.quad(turn ? quad.reverse() : quad, color, k.white) }
  }
  for (const s of [-0.36, 0.36]) k.bit({ x: x + 0.1, y: 0.22, z: z + s, w: 0.96, h: 0.05, d: 0.04, color: '#a9814f' })
  k.solid('deckchair', x + 0.14, z, 0.58, 0.36, 0.9)
}
function cart(k, x, z, color = '#d9583f') {
  k.box({ x, y: 0.82, z, w: 1.1, h: 0.9, d: 1.9, color }); k.box({ x, y: 1.3, z, w: 1.2, h: 0.08, d: 2, color: '#f4ecd8' }); for (const s of [-1, 1]) k.bit({ x, y: 1.86, z: z + s * 0.88, w: 0.06, h: 1.1, d: 0.06, color: '#c9a45a' })
  k.box({ x, y: 2.46, z, w: 1.5, h: 0.14, d: 2.3, color }); k.glow({ x, y: 1.66, z, w: 0.7, h: 0.6, d: 1.2, color: '#ffe6a8' }); for (const s of [-1, 1]) k.wheel({ x: x + s * 0.6, y: 0.34, z: z + 0.5, r: 0.34, along: true })
  k.solid('cart', x, z, 0.62, 1, 2.4)
}

/** The rest of the pavement: back lots, lanes and a lot to leave the car in. */
function pavement(k) {
  for (const a of APRONS) k.lay('sidewalk', a, { color: '#e8decb', span: 12 })
  // Between the lobby and Atlantic: a lane through the middle, a lot either side.
  k.lay('sidewalk', { x0: -46, x1: 12, z0: -153.6, z1: -133 }, { color: LOT, span: 24 }); k.bays({ x: -44, z: -153, count: 18, deep: 5 }); k.bays({ x: -44, z: -133.6, count: 18, side: -1, deep: 5 })
  k.lay('sidewalk', { x0: 80, x1: 107, z0: -190, z1: -133 }, { color: LOT, span: 24 }); k.bays({ x: 80.6, z: -188, count: 18, along: 'z', side: 1, deep: 5 }); k.bays({ x: 106.4, z: -188, count: 18, along: 'z', side: -1, deep: 5 })
  k.lay('cobble', { x0: 10, x1: 78, z0: -194, z1: -160 }, { color: '#d6cab3', span: 16 }); k.lay('sidewalk', { x0: 42.6, x1: 54.4, z0: -160, z1: -129.2 }, { color: '#efe4cd', span: 12 })
  for (const x of [22, 34, 62, 74]) for (const z of [-186, -170]) planter(k, x, z)
  // Behind the shops on Montague, where the bins and the basketball are.
  k.lay('sidewalk', { x0: -52, x1: 40, z0: -432, z1: -404 }, { color: LOT, span: 24 }); k.bays({ x: -50, z: -404.6, count: 28, side: -1, deep: 5 })
}
function planter(k, x, z) {
  k.block('planter', { x, z, w: 3, h: 0.6, d: 3, color: '#b9ae97', topColor: '#6d5a3c' }); k.tree(x, z, { size: 0.9 })
}

/** Mini Brooklyn: the whole borough at knee height, for anybody learning to ride a bike. */
export const MINI = { x0: 92, x1: 190, z0: -104, z1: -86 }
function miniBrooklyn(k) {
  const { x0, x1, z0, z1 } = MINI, cz = (z0 + z1) / 2, r = 6.4, lane = 2.4, north = cz - r, south = cz + r, cross = [106, 120, 134, 148, 162, 176], rng = makeRng('mini-brooklyn')
  k.lay('sidewalk', { x0: x0 - 3, x1: x1 + 3, z0: z0 - 2, z1: z1 + 2 }, { color: '#8fb8a9', span: 20 })
  const road = '#4a5257', strip = (a, b, c, d, color, y) => k.patch([[a, c], [b, c], [b, d], [a, d]], color, y)
  for (const [x, from] of [[x0 + r, Math.PI / 2], [x1 - r, -Math.PI / 2]]) { k.arc(x, cz, r, lane, road, { from, to: from + Math.PI, seg: 16 }); for (let i = 0; i < 6; i++) k.arc(x, cz, r, 0.1, '#f8dc8e', { from: from + (i + 0.25) * Math.PI / 6, to: from + (i + 0.75) * Math.PI / 6, seg: 2, y: 0.05 }) }
  for (const z of [north, south]) { strip(x0 + r, x1 - r, z - lane / 2, z + lane / 2, road); for (let x = x0 + r + 0.6; x < x1 - r - 1; x += 2.4) strip(x, x + 1.1, z - 0.05, z + 0.05, '#f8dc8e', 0.05) }
  for (const x of cross) { strip(x - lane / 2, x + lane / 2, north + lane / 2, south - lane / 2, road); for (const z of [north + lane / 2 + 0.3, south - lane / 2 - 0.9]) for (let i = 0; i < 4; i++) strip(x - 0.95 + i * 0.52, x - 0.62 + i * 0.52, z, z + 0.6, '#f4ecd8', 0.05) }
  const t = tools(k.set, k.atlas)
  for (const [i, x] of cross.slice(0, -1).entries()) {
    // A block: five houses to a side of the street, none of them up to your belt.
    const mid = x + 7, w = 8.6; strip(mid - w / 2 - 0.7, mid + w / 2 + 0.7, cz - 3.6, cz + 3.6, ['#e8c6a0', '#e6dcc6', '#cfe0b4', '#e8c6a0', '#d9d3e6'][i], 0.045)
    for (let j = 0; j < 5; j++) {
      const h = rng.range(0.75, i === 2 ? 2.3 : 1.35), u = mid - w / 2 + (j + 0.5) * w / 5, color = rng.pick(['#a8513a', '#8a5a48', '#c98a5a', '#7b8794', '#b5673a', '#d8b98a', '#4f7f7a'])
      t.slab({ x: u, y: h / 2, z: cz, w: w / 5 - 0.04, h, d: 3, color, topColor: '#5b5650', topRect: k.white }); t.bit({ x: u, y: h + 0.03, z: cz, w: w / 5 + 0.04, h: 0.08, d: 3.12, color: mix(color, '#1b2226', 0.35) })
      for (const s of [-1, 1]) { for (let row = 0; row < Math.floor((h - 0.3) / 0.36); row++) for (const v of [-0.42, 0.42]) t.bit({ x: u + v, y: h - 0.26 - row * 0.36, z: cz + s * 1.51, w: 0.26, h: 0.2, d: 0.02, color: '#f8e3ae', faces: ['south', 'north'] }); t.bit({ x: u, y: 0.14, z: cz + s * 1.51, w: 0.24, h: 0.28, d: 0.02, color: '#1f3b46', faces: ['south', 'north'] }) }
    }
    k.solid('mini-block', mid, cz, w / 2, 1.5, 1.4)
  }
  for (const x of cross.slice(1, -1)) for (const s of [-1, 1]) { const px = x + s * 1.7, pz = cz + s * 4.6; t.bit({ x: px, y: 0.55, z: pz, w: 0.05, h: 1.1, d: 0.05, color: '#23292b' }); t.bit({ x: px, y: 1.2, z: pz, w: 0.16, h: 0.42, d: 0.14, color: '#e3a83c' }); for (const [y, color] of [[1.32, '#d9583f'], [1.2, '#e3a83c'], [1.08, '#4fb06a']]) t.bit({ x: px, y, z: pz + s * 0.075, w: 0.09, h: 0.09, d: 0.02, color }) }
  // Two bikes, left where bikes get left.
  for (const [x, z, color] of [[99.4, -90.4, '#d9583f'], [183.4, -98.6, '#3f6f9f']]) { for (const u of [-0.34, 0.34]) k.wheel({ x: x + u, y: 0.24, z, r: 0.24, along: false }); t.bit({ x, y: 0.42, z, w: 0.62, h: 0.06, d: 0.05, color }); t.bit({ x: x + 0.3, y: 0.56, z, w: 0.05, h: 0.34, d: 0.05, color }); t.bit({ x: x + 0.3, y: 0.74, z, w: 0.05, h: 0.05, d: 0.4, color: '#23292b' }); t.bit({ x: x - 0.2, y: 0.56, z, w: 0.2, h: 0.05, d: 0.12, color: '#23292b' }) }
  for (const x of [98.4, 141, 183.6]) bench(k, x, z1 + 1.1, NORTH)
}

/** Winner stays. The wall is painted both sides in downtown-paint.js. */
export const HANDBALL = { x: -136, z: -95, w: 12, h: 4.9 }
function handball(k) {
  const { x, z, w, h } = HANDBALL
  k.lay('sidewalk', { x0: x - 21, x1: x + 21, z0: z - 9, z1: z + 9 }, { color: '#84a898', span: 20 })
  k.box({ x, y: h / 2, z, w: 0.5, h, d: w, color: '#c9c3b2' }); k.solid('handball-wall', x, z, 0.25, w / 2, h)
  for (const s of [-1, 1]) { for (const v of [-w / 2, w / 2]) k.stripe(x + s * 0.3, z + v, x + s * 12, z + v, 0.09, '#f4ecd8'); for (const u of [5.6, 12]) k.stripe(x + s * u, z - w / 2, x + s * u, z + w / 2, 0.09, '#f4ecd8') }
  for (const [u, v] of [[-16, 6.6], [16, -6.6]]) bench(k, x + u, z + v, v > 0 ? NORTH : SOUTH)
  k.ball({ x: x + 4.4, y: 0.09, z: z + 1.2, r: 0.09, seg: 8, rings: 5, color: '#3f7fc0' })
}

/** The dog run on Court. The tunnel is theirs; the benches are for the people. */
export const RUN = { x0: -160, x1: -116, z0: -343, z1: -311 }
function dogRun(k) {
  const { x0, x1, z0, z1 } = RUN, gate = -327
  k.lay('dirt', RUN, { color: '#e2cfa8', span: 9 }); k.lay('sidewalk', { x0: x1, x1: -109.2, z0: gate - 3, z1: gate + 3 }, { color: '#e8decb', span: 12 })
  for (const [a, b, c, d] of [[x0, z0, x1, z0], [x0, z1, x1, z1], [x0, z0, x0, z1], [x1, z0, x1, gate - 1.6], [x1, gate + 1.6, x1, z1]]) k.fence(a, b, c, d, { height: 1.5 })
  const t = tools(k.set, k.atlas), rng = makeRng('dog-run')
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) t.tilted({ x: -146, y: 0.62 + Math.cos((i / 8 - 0.5) * 2.6) * 0.5, z: -334 + (i / 8 - 0.5) * 1.9, w: 3.4, h: 0.07, d: 0.3, tilt: (i / 8 - 0.5) * 2.6 * 0.9, color: s > 0 ? '#2f8f92' : '#2f8f92' })
  for (const s of [-1, 1]) k.solid('dog-tunnel', -146, -334 + s * 0.95, 1.7, 0.12, 0.9)
  // The ramp nobody has ever seen a dog use on purpose.
  t.tilted({ x: -132, y: 0.55, z: -318.6, w: 1, h: 0.08, d: 2.6, tilt: -0.42, color: '#e3a83c' }); t.tilted({ x: -132, y: 0.55, z: -316.3, w: 1, h: 0.08, d: 2.6, tilt: 0.42, color: '#d9583f' }); k.solid('dog-ramp', -132, -317.4, 0.5, 2.2, 1.1)
  for (const [x, z, color] of [[-151, -318, '#c8402f'], [-124.5, -337, '#e6a63a']]) { t.turned({ x, z, color, profile: [[0.24, 0], [0.2, 0.08], [0.18, 0.56], [0.22, 0.6], [0.14, 0.76], [0.03, 0.8]] }); t.bit({ x, y: 0.42, z, w: 0.52, h: 0.14, d: 0.14, color }); k.post('hydrant', x, z, 0.24, 0.8) }
  for (let i = 0; i < 9; i++) t.ball({ x: rng.range(x0 + 3, x1 - 3), y: 0.08, z: rng.range(z0 + 3, z1 - 3), r: 0.075, seg: 6, rings: 4, color: '#cfe04a' })
  for (const [x, z, ry] of [[-138, z0 + 1.4, SOUTH], [-128, z0 + 1.4, SOUTH], [-142, z1 - 1.4, NORTH]]) bench(k, x, z, ry)
  for (const [x, z] of [[-154, -338], [-121, -316], [-138, -327]]) k.tree(x, z, { size: 1.15 })
}

const ROWS_OF = ['#d9583f', '#e6a63a', '#f4ecd8', '#c04f86', '#7b4f86', '#e6863a']
/** Something flowering in lines, low enough to see over. */
function bed(k, x0, x1, z, deep = 2.6) {
  const n = 4, long = x1 - x0, rng = makeRng('bed:' + x0 + ':' + z), clumps = Math.round(long / 1.9), wide = (long - 0.5) / clumps
  k.block('planter', { x: (x0 + x1) / 2, z, w: long, h: 0.34, d: deep, color: '#b9ae97', topColor: '#5b4a32' })
  for (let i = 0; i < n; i++) for (let j = 0; j < clumps; j++) {
    const h = rng.range(0.16, 0.42), color = ROWS_OF[(i * 2 + (rng.chance(0.2) ? 1 : 0) + Math.abs(Math.round(x0))) % ROWS_OF.length]
    k.box({ x: x0 + 0.25 + (j + 0.5) * wide, y: 0.34 + h / 2, z: z - deep / 2 + (i + 0.5) * deep / n + rng.range(-0.07, 0.07), w: wide * rng.range(0.72, 0.94), h, d: rng.range(0.34, 0.5), color: '#5f8f4a', topColor: color, faces: ['east', 'west', 'south', 'north', 'up'] })
  }
}
/** Lawns, beds and somewhere to leave the car, where there used to be only paving. */
function lots(k) {
  const lawn = (x0, x1, z0, z1, trees) => { k.lay('grass', { x0, x1, z0, z1 }, { color: '#d4e4b8', span: 9 }); for (const [u, v] of trees) k.tree(x0 + (x1 - x0) * u, z0 + (z1 - z0) * v, { size: 1.1 }) }
  // The end of Fulton, clear of the way the loaner leaves for Smith.
  lawn(146, 204, -245, -224, [[0.1, 0.5], [0.36, 0.8], [0.66, 0.5], [0.92, 0.8]]); bed(k, 152, 174, -242.4); bed(k, 178, 200, -242.4)
  lawn(110, 144, -298, -284, [[0.14, 0.4], [0.5, 0.3], [0.86, 0.35]])
  // Behind the parking garage's front row, where lunch goes to happen.
  lawn(-86, -60, -339, -299, [[0.16, 0.12], [0.84, 0.3], [0.2, 0.9]]); for (const [i, [x, z]] of [[-79, -328], [-67, -334], [-73, -319], [-66, -310], [-80, -308]].entries()) k.table(x, z, i * 0.4, { cloth: [CLOTH[i % CLOTH.length], '#f4ecd8'], wood: '#8a5a38' })
  // Montague, north side.
  lawn(148, 204, -426, -395, [[0.1, 0.35], [0.32, 0.7], [0.56, 0.3], [0.8, 0.68]])
  // Smith, between the towers.
  k.lay('sidewalk', { x0: 236, x1: 300, z0: -214, z1: -172 }, { color: LOT, span: 24 }); k.bays({ x: 240, z: -213.4, count: 20, deep: 5 }); k.bays({ x: 240, z: -172.6, count: 20, side: -1, deep: 5 }); bed(k, 244, 266, -193); bed(k, 270, 292, -193)
}

/** Everything Downtown stands on or walks past. Returns what is solid. */
export function buildDowntown(set, atlas) {
  const k = groundKit(set, atlas)
  k.box = o => set.opaque.box({ color: '#ffffff', rect: k.white, topRect: k.white, ...o })
  pavement(k)
  for (const row of ROWS) shopRow(k, row)
  market(k); garage(k); green(k); cinema(k)
  miniBrooklyn(k); handball(k); dogRun(k); lots(k)
  for (const [x, z] of AVENUES) k.tree(x, z, { size: 0.95 })
  return k.solids
}
