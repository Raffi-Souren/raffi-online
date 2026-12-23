/**
 * Across Bedford from B-Side: five shops, the yard beside them where the Union
 * Street Regulars used to play, and the piano works at the back of it.
 *
 * `buildShopRow` is everything that never moves, and every solid. What comes
 * and goes with the hour is dressing only (`dayThings`, `nightThings`): it sits
 * on those same solids, so nobody walks into a chair that went in at seven.
 */
import { makeRng } from '../engine/state.js'
import { buildMusicVenue, streetTree } from './brooklyn.js'
import { emitPavement, emitSurfaceTiles } from './roads.js'
import { flowers, tools } from './shop-rooms.js'

const WALK = 0.222
const APRON = 0.03
const IRON = '#2f3b37', OAK = '#a8794a', GREEN = '#35564a', BONE = '#ddd2b9'

export function buildShopRow(set, atlas, propsData, landmark) {
  const { yard, trees, works } = landmark.frontage
  const colliders = buildMusicVenue(set, atlas, propsData, landmark)
  for (const tree of trees || []) colliders.push(streetTree(set, atlas, tree))
  if (works) colliders.push(buildWorks(set, atlas, works))
  if (yard) colliders.push(...buildYard(set, atlas, yard))
  return colliders
}

/** A bone-painted workshop: four wide bays, two you can see right into, and steel windows above. */
function buildWorks(set, atlas, { x, z, w, d, h }) {
  const f = d / 2, bay = w / 4, wall = 0.5, sill = 0.24, head = 3.62
  const place = (u, y, v) => ({ x: x + u, y, z: z + v })
  const k = { ...tools(set, atlas, place), f }
  const { slab, bit, turned, glow, lamp } = k
  const brick = atlas.uv('flat/stucco-cream'), glass = atlas.uv('window-reflection')
  const front = (u, y, v, ww, hh, rect, color = '#ffffff') => set.opaque.billboard({ ...place(u, y, v), w: ww, h: hh, rect, color })
  slab({ y: h / 2, w, h, d, faces: ['north', 'east', 'west'], rect: brick })
  slab({ y: 0.12, z: f + 0.02, w: w + 0.08, h: 0.24, d: 0.12, color: '#8d8676' })
  emitSurfaceTiles(set.opaque, { ...place(0, h - 0.4, 0), w: w - 0.5, d: d - 0.5, rect: atlas.uv('roof-tar'), color: '#ffffff' })
  // Ground floor: piers, a deep lintel, and a room behind each opening.
  for (let i = 0; i <= 4; i++) slab({ x: -w / 2 + i * bay + (i === 0 ? 0.35 : i === 4 ? -0.35 : 0), y: head / 2, z: f - wall / 2, w: i % 4 ? 1.3 : 0.7, h: head, d: wall, rect: brick })
  slab({ y: (head + 5.05) / 2, z: f - wall / 2, w, h: 5.05 - head, d: wall, rect: brick })
  slab({ y: head + 0.13, z: f + 0.05, w: w - 0.3, h: 0.26, d: 0.22, color: '#5c554a' })
  slab({ y: (7.95 + h) / 2, z: f - wall / 2, w, h: h - 7.95, d: wall, rect: brick })
  for (const [y, out, high] of [[5.02, 0.14, 0.16], [h - 0.1, 0.24, 0.26], [h + 0.08, 0.36, 0.12]]) slab({ y, z: f + out / 2, w: w + 0.12, h: high, d: out + 0.2, color: '#c9bea5' })
  for (const side of [-1, 1]) slab({ x: side * (w / 2 - 0.1), y: h + 0.05, w: 0.2, h: 0.5, d, color: '#c9bea5' })
  slab({ y: h + 0.05, z: -f + 0.1, w, h: 0.5, d: 0.2, color: '#c9bea5' })
  for (let i = 0; i < 4; i++) {
    const u = -w / 2 + (i + 0.5) * bay, open = bay - 1.3
    slab({ x: u - bay / 2 + (i ? 0 : 0.35), y: 6.5, z: f - wall / 2, w: i ? 1.3 : 0.7, h: 2.9, d: wall, rect: brick })
    if (i === 3) slab({ x: w / 2 - 0.35, y: 6.5, z: f - wall / 2, w: 0.7, h: 2.9, d: wall, rect: brick })
    // A steel window with small panes, sunk to the back of the wall. Some are still working late.
    front(u, 6.5, f - 0.36, open, 2.9, glass, '#a9bcc0')
    for (let c = -2; c <= 2; c++) slab({ x: u + c * open / 5, y: 6.5, z: f - 0.31, w: 0.06, h: 2.9, d: 0.08, color: GREEN })
    for (const v of [-0.72, 0, 0.72]) slab({ x: u, y: 6.5 + v, z: f - 0.31, w: open, h: 0.05, d: 0.08, color: GREEN })
    slab({ x: u, y: 5.02, z: f - 0.1, w: open + 0.1, h: 0.12, d: 0.5, color: '#c9bea5' })
    if (i % 2) for (const c of [-1, 0]) set.emissive.billboard({ ...place(u + (c + 0.5) * open / 2.5, 6.14, f - 0.345), w: open / 2.6, h: 2.1, color: '#6e5636', rect: atlas.uv('white'), lightAt: 0.3 + i * 0.1, emissive: true })
    if (i === 3) {
      // The loading door, down. The truck is what it is for.
      slab({ x: u, y: (sill + head) / 2, z: f - 0.3, w: open, h: head - sill, d: 0.08, color: '#6d7a72', faces: ['south'] })
      for (let r = 0; r < 14; r++) bit({ x: u, y: sill + 0.14 + r * 0.24, z: f - 0.25, w: open, h: 0.03, d: 0.03, color: '#525d57' })
      slab({ x: u, y: 0.62, z: f + 0.2, w: open + 0.3, h: 0.24, d: 0.5, color: '#4b4942' })
      continue
    }
    workRoom(k, u, open, i, { sill, head, wall })
    // Folding doors stand open at the middle bay. The others are glazed to the knee.
    if (i === 1) {
      for (const side of [-1, 1]) for (const leaf of [0, 1]) slab({ x: u + side * (open / 2 - 0.05 - leaf * 0.1), y: 1.86, z: f + 0.32 + leaf * 0.02, w: 0.07, h: 3.2, d: 0.86, color: GREEN })
    } else {
      set.alpha.billboard({ ...place(u, (0.85 + head) / 2, f - 0.24), w: open, h: head - 0.85, rect: atlas.uv('shop-glass'), color: '#ffffff' })
      slab({ x: u, y: 0.55, z: f - 0.24, w: open, h: 0.62, d: 0.12, color: GREEN })
      for (let c = -2; c <= 2; c++) slab({ x: u + c * open / 4, y: 2.2, z: f - 0.22, w: 0.07, h: 2.9, d: 0.09, color: GREEN })
      slab({ x: u, y: 2.72, z: f - 0.22, w: open, h: 0.06, d: 0.09, color: GREEN })
    }
  }
  // Gooseneck lamps, tucked under the cornice and over the sign: they come on with the street.
  for (const u of [-5.4, -1.8, 1.8, 5.4]) {
    bit({ x: u, y: 8.93, z: f + 0.02, w: 0.13, h: 0.13, d: 0.05, color: IRON })
    k.tilted({ x: u, y: 8.99, z: f + 0.3, w: 0.045, h: 0.045, d: 0.6, tilt: -0.24, color: IRON })
    turned({ x: u, y: 8.82, z: f + 0.6, seg: 9, color: IRON, profile: [[0.24, 0], [0.1, 0.14], [0.035, 0.18], [0.03, 0.26]] })
    glow({ x: u, y: 8.82, z: f + 0.6, w: 0.24, h: 0.03, d: 0.24, color: '#ffdf9f' })
  }
  lamp({ x: -bay / 2, y: 2.9, z: f - 0.6, color: '#ffd79b', power: 46, distance: 10 })
  for (let i = 0; i < 6; i++) for (const y of [2.4, 6.5]) set.opaque.billboard({ ...place(-w / 2 + (i + 0.5) * w / 6, y, -f - 0.02), ry: Math.PI, w: 2.3, h: 1.9, rect: glass, color: '#84918a' })
  return { type: 'box', x, z, hx: w / 2, hz: d / 2, height: h, tag: 'building' }
}

/** An upright, seen from in front of the keys; `lid` false leaves the fallboard down. */
export function upright(k, { x, y, z, turn = 0, color = '#5a3524', lid = true }) {
  const c = Math.cos(turn), s = Math.sin(turn)
  const put = (tool, u, v, q, o) => tool({ x: x + u * c - q * s, y: y + v, z: z + u * s + q * c, turn, ...o })
  put(k.slab, 0, 0.66, -0.1, { w: 1.46, h: 1.22, d: 0.34, color })
  put(k.bit, 0, 1.29, -0.09, { w: 1.54, h: 0.05, d: 0.42, color })
  put(k.bit, 0, 0.62, 0.2, { w: 1.46, h: 0.09, d: 0.34, color })
  for (const side of [-1, 1]) {
    put(k.bit, side * 0.7, 0.42, 0.28, { w: 0.07, h: 0.4, d: 0.07, color })
    put(k.bit, side * 0.7, 0.74, 0.2, { w: 0.07, h: 0.2, d: 0.34, color })
  }
  if (lid) {
    put(k.bit, 0, 0.685, 0.235, { w: 1.28, h: 0.035, d: 0.2, color: '#f3ecd9' })
    for (let i = 0; i < 17; i++) if (![2, 6, 9, 13].includes(i)) put(k.bit, -0.6 + i * 0.075, 0.712, 0.2, { w: 0.034, h: 0.024, d: 0.11, color: '#1d1c1e' })
    put(k.bit, 0, 0.98, 0.085, { w: 0.5, h: 0.32, d: 0.02, color: '#f0e6cd' })
  } else put(k.bit, 0, 0.71, 0.2, { w: 1.34, h: 0.05, d: 0.28, color })
  put(k.bit, 0, 0.36, 0.08, { w: 1.2, h: 0.5, d: 0.02, color: '#42261a' })
}

/** The cast iron inside a piano, leaning on the wall: the strings fan out like a harp. */
function harp(k, x, y, z) {
  const gold = '#b98f3e'
  k.tilted({ x: x - 0.62, y: y + 0.85, z, w: 0.1, h: 1.7, d: 0.06, tilt: -0.14, color: gold })
  k.tilted({ x: x + 0.62, y: y + 0.62, z, w: 0.1, h: 1.24, d: 0.06, tilt: -0.14, color: gold })
  k.tilted({ x, y: y + 0.12, z: z + 0.11, w: 1.34, h: 0.16, d: 0.06, tilt: -0.14, color: gold })
  for (let i = 0; i < 6; i++) k.tilted({ x: x - 0.5 + i * 0.2, y: y + 0.9 - i * 0.06, z: z - 0.01, w: i % 2 ? 0.012 : 0.05, h: 1.4 - i * 0.12, d: 0.02, tilt: -0.14, color: i % 2 ? '#d9d4c4' : gold })
}

function workRoom(k, u, open, index, { sill, head, wall }) {
  const { slab, bit, glow, turned, f } = k
  const depth = 4.6, front = f - wall, back = front - depth, mid = (front + back) / 2, high = head - sill, y = (head + sill) / 2
  slab({ x: u, y, z: back - 0.05, w: open + 1.2, h: high, d: 0.1, color: '#c5b48f', faces: ['south'] })
  for (const side of [-1, 1]) slab({ x: u + side * (open / 2 + 0.65), y, z: mid, w: 0.1, h: high, d: depth, color: '#bcab87', faces: [side < 0 ? 'east' : 'west'] })
  slab({ x: u, y: sill - 0.05, z: mid, w: open + 1.2, h: 0.1, d: depth, color: '#87694a', faces: ['up'] })
  slab({ x: u, y: head + 0.05, z: mid, w: open + 1.2, h: 0.1, d: depth, color: '#d2c7ad', faces: ['down'] })
  for (const c of [-1, 1]) {
    glow({ x: u + c * 1.4, y: head - 0.22, z: mid + 0.6, w: 1.5, h: 0.05, d: 0.14, color: '#ffe4b6' })
    bit({ x: u + c * 1.4, y: head - 0.16, z: mid + 0.6, w: 1.6, h: 0.08, d: 0.3, color: '#4b5a52' })
  }
  if (index === 1) {
    // Half a piano: the bench, the iron, and a case with its front off.
    harp(k, u - 1.5, sill, back + 0.5)
    upright(k, { x: u + 1.35, y: sill, z: back + 1.3, turn: -0.5, color: '#75452b' })
    slab({ x: u - 0.2, y: sill + 0.44, z: front - 2.1, w: 2.2, h: 0.86, d: 0.8, color: '#6e4f33' })
    bit({ x: u - 0.2, y: sill + 0.9, z: front - 2.1, w: 2.3, h: 0.07, d: 0.88, color: OAK })
    for (let i = 0; i < 12; i++) bit({ x: u - 1 + i * 0.14, y: sill + 0.99, z: front - 2.05 + (i % 3) * 0.05, w: 0.045, h: 0.07, d: 0.4, color: i % 5 ? '#e9dcc0' : '#b3402f' })
    for (let i = 0; i < 7; i++) bit({ x: u - 0.7 + i * 0.22, y: 2.5, z: back + 0.08, w: 0.05, h: 0.4 + (i % 3) * 0.14, d: 0.04, color: i % 2 ? '#8a8f8c' : OAK })
    turned({ x: u + 0.55, y: sill, z: front - 1.05, seg: 9, color: '#3b3f3e', profile: [[0.2, 0], [0.05, 0.05], [0.04, 0.5], [0.19, 0.53], [0.19, 0.6], [0, 0.61]] })
    return
  }
  const cases = index ? ['#2b2320', '#7a4a2d'] : ['#5a3524', '#e6dcc4', '#3d4b45']
  cases.forEach((color, i) => upright(k, { x: u + (i - (cases.length - 1) / 2) * 1.75, y: sill, z: front - 1.5 - (i % 2) * 0.55, turn: (i - 1) * -0.12, color }))
  for (let i = 0; i < 4; i++) bit({ x: u - 1.8 + i * 1.2, y: 2.35, z: back + 0.05, w: 0.7, h: 0.86, d: 0.03, color: ['#33465a', '#8e5b3a', '#6f7a58', '#c9b78f'][(i + index) % 4] })
}

/** One of the round tables, its three or four chairs, and the pole its umbrella stands in. */
function tableSet(k, { x, z, y = WALK, seats }) {
  k.ground({ x, y: y + 0.012, z, w: 2.5, d: 2.5 })
  k.tube({ x, y: y + 0.03, z, r: 0.26, h: 0.06, seg: 10, color: IRON })
  k.tube({ x, y: y + 0.38, z, r: 0.035, h: 0.68, seg: 6, caps: false, color: IRON })
  k.tube({ x, y: y + 0.735, z, r: 0.37, h: 0.045, seg: 14, color: BONE })
  return seats
}

export function chair(k, { x, y, z, turn = 0, color = GREEN, tip = 0 }) {
  const c = Math.cos(turn), s = Math.sin(turn)
  // Facing +z before the turn. Tipped, it leans in on its front legs until it meets the table.
  const ct = Math.cos(tip), st = Math.sin(tip)
  const put = (u, v, q, o) => {
    const h = v * ct - (q - 0.17) * -st, fwd = 0.17 + (q - 0.17) * ct + v * st
    const p = k.place(x + u * c - fwd * s, y + h, z + u * s + fwd * c)
    k.bit({ x: p.x, y: p.y, z: p.z, turn, ...o })
  }
  put(0, 0.455, 0, { w: 0.38, h: 0.03, d: 0.37, color })
  for (const side of [-1, 1]) {
    put(side * 0.17, 0.22, 0.17, { w: 0.028, h: 0.45, d: 0.028, color: IRON })
    put(side * 0.17, 0.42, -0.19, { w: 0.028, h: 0.86, d: 0.028, color: IRON })
  }
  for (const v of [0.62, 0.73, 0.84]) put(0, v, -0.195, { w: 0.36, h: 0.06, d: 0.02, color })
}

function buildYard(set, atlas, yard) {
  const k = tools(set, atlas)
  const { slab, bit, glow, bulb, lamp, ground, turned, tilted } = k
  const colliders = []
  const { ground: floor, apron, tables, stand, piano, hatch, bins, pallet, door, board, gate, lights } = yard
  emitPavement(set.opaque, colliders, { ...floor, y: WALK, color: '#e9e0d2', rect: atlas.uv('cobble') }, 5)
  emitSurfaceTiles(set.opaque, { ...apron, y: APRON, color: '#cfc9bf', rect: atlas.uv('cobble') }, 5)
  // A stone edge where the yard steps down to the loading side.
  slab({ x: floor.x + floor.w / 2, y: 0.115, z: floor.z, w: 0.2, h: 0.23, d: floor.d, color: '#b4b0a4' })

  for (const t of tables) {
    tableSet(k, t)
    const solid = { type: 'box', x: t.x, z: t.z, hx: t.hx, hz: t.hz, height: WALK + 0.86, tag: 'cafe-table' }
    // The canvas belongs to the camera, not to anybody walking under it.
    if (t.umbrella) solid.overhangs = [{ type: 'box', tag: 'awning', x: t.x, z: t.z, hx: 1.1, hz: 1.1, y: 2.5, height: 0.62 }]
    colliders.push(solid)
  }

  // Two Lips' stand: three steps of old timber, bare at night.
  for (let i = 0; i < 3; i++) {
    const h = 0.26 + i * 0.24
    slab({ x: stand.x, y: WALK + h / 2, z: stand.z + stand.hz - 0.18 - i * 0.34, w: stand.hx * 2, h, d: 0.36, color: i % 2 ? '#7f6646' : '#8d7350' })
  }
  ground({ x: stand.x, y: WALK + 0.012, z: stand.z, w: stand.hx * 2 + 0.8, d: stand.hz * 2 + 0.7 })
  colliders.push({ type: 'box', ...stand, height: WALK + 0.74, tag: 'flower-stand' })

  // The yard piano, against the painted wall and facing the chairs.
  slab({ x: piano.x + 0.05, y: WALK + 0.06, z: piano.z, w: 1.1, h: 0.12, d: 1.9, color: '#6e5a42' })
  ground({ x: piano.x + 0.1, y: WALK + 0.012, z: piano.z, w: 1.9, d: 2.7 })
  colliders.push({ type: 'box', x: piano.x, z: piano.z, hx: 0.5, hz: 0.95, height: WALK + 1.4, tag: 'yard-piano' })

  // Side door for deliveries, with the cellar hatch beside it.
  slab({ x: door.x + 0.04, y: WALK + 1.1, z: door.z, w: 0.12, h: 2.2, d: 1.12, color: GREEN })
  slab({ x: door.x + 0.05, y: WALK + 2.27, z: door.z, w: 0.2, h: 0.16, d: 1.4, color: '#c9bea5' })
  slab({ x: door.x + 0.24, y: WALK + 0.05, z: door.z, w: 0.6, h: 0.1, d: 1.3, color: '#9b9484' })
  bit({ x: door.x + 0.12, y: WALK + 1.02, z: door.z - 0.42, w: 0.05, h: 0.14, d: 0.04, color: '#c9a75c' })
  glow({ x: door.x + 0.2, y: WALK + 2.5, z: door.z, w: 0.16, h: 0.16, d: 0.24, color: '#ffd590' })
  lamp({ x: door.x + 0.5, y: WALK + 2.45, z: door.z, color: '#ffcf8d', power: 22, distance: 7 })
  slab({ x: hatch.x, y: WALK + 0.17, z: hatch.z, w: hatch.hx * 2, h: 0.34, d: hatch.hz * 2, color: '#565f5a' })
  for (const side of [-1, 1]) bit({ x: hatch.x + 0.02, y: WALK + 0.35, z: hatch.z + side * 0.05, w: hatch.hx * 1.9, h: 0.03, d: 0.04, color: '#8b938d' })
  colliders.push({ type: 'box', ...hatch, height: WALK + 0.36, tag: 'cellar-hatch' })

  // A two-leaf gate closes the alley between the luncheonette and the works.
  const top = WALK + 2.5
  slab({ x: gate.x, y: (WALK + top) / 2, z: gate.z, w: gate.hx * 2, h: top - WALK - 0.1, d: 0.05, color: '#5c7a69' })
  for (let i = 0; i < 9; i++) bit({ x: gate.x - gate.hx + (i + 0.5) * gate.hx * 2 / 9, y: (WALK + top) / 2 + (i % 2) * 0.03, z: gate.z + 0.045, w: gate.hx * 2 / 9 - 0.025, h: top - WALK - 0.12, d: 0.04, color: i % 3 ? '#64836f' : '#587563' })
  for (const y of [0.5, 2.05]) slab({ x: gate.x, y: WALK + y, z: gate.z + 0.085, w: gate.hx * 2, h: 0.13, d: 0.05, color: GREEN })
  slab({ x: gate.x, y: top + 0.05, z: gate.z + 0.02, w: gate.hx * 2, h: 0.09, d: 0.2, color: '#c9bea5' })
  for (const side of [-1, 1]) bit({ x: gate.x + side * 0.07, y: WALK + 1.2, z: gate.z + 0.12, w: 0.035, h: 0.2, d: 0.05, color: IRON })
  colliders.push({ type: 'box', ...gate, height: top + 0.1, tag: 'gate' })

  // Odette's chalkboard stays out. She rewrites it, but she does not carry it in. The writing is with the signs.
  tilted({ ...board, w: 0.66, h: 1.02, d: 0.05, tilt: -0.2, color: '#6d4a30' })
  tilted({ ...board, z: board.z - 0.27, w: 0.6, h: 0.96, d: 0.04, tilt: 0.22, color: '#59402d' })
  ground({ x: board.x, y: WALK + 0.012, z: board.z - 0.12, w: 1, d: 0.9 })
  colliders.push({ type: 'box', x: board.x, z: board.z - 0.13, hx: 0.34, hz: 0.27, height: WALK + 1, tag: 'chalkboard' })

  // Loading pallet at the truck's tail.
  for (let i = 0; i < 4; i++) bit({ x: pallet.x, y: APRON + 0.12, z: pallet.z - pallet.hz + 0.14 + i * (pallet.hz * 2 - 0.28) / 3, w: pallet.hx * 2, h: 0.035, d: 0.2, color: '#a98b62' })
  for (const side of [-1, 0, 1]) bit({ x: pallet.x + side * (pallet.hx - 0.08), y: APRON + 0.055, z: pallet.z, w: 0.1, h: 0.1, d: pallet.hz * 2, color: '#8a6e4a' })
  colliders.push({ type: 'box', ...pallet, height: 0.9, tag: 'loading-pallet' })

  // Three dented cans by the curb. Lids on in the day; at night they are not enough.
  for (const b of bins) {
    for (let i = -1; i <= 1; i++) {
      const x = b.x + i * 0.62
      // Outside, over the rim, and back down the inside to what is left in there.
      turned({ x, y: WALK, z: b.z, seg: 10, color: i ? '#8b938f' : '#78817d', profile: [[0.2, 0], [0.225, 0.02], [0.25, 0.62], [0.265, 0.64], [0.265, 0.67], [0.24, 0.67]] })
      turned({ x, y: WALK, z: b.z, seg: 10, color: '#4c5451', profile: [[0.24, 0.67], [0.224, 0.32], [0, 0.36]] })
      ground({ x, y: WALK + 0.012, z: b.z, w: 0.9, d: 0.9 })
    }
    colliders.push({ type: 'box', x: b.x, z: b.z, hx: 0.9, hz: 0.29, height: WALK + 0.8, tag: 'trash-cans' })
  }

  // Party lights from the roof of the luncheonette to the works, looped twice across.
  for (const [a, b] of lights) {
    const n = 12
    let last = null
    for (let i = 0; i <= n; i++) {
      const t = i / n
      const p = { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t - 3.4 * t * (1 - t), z: a[2] + (b[2] - a[2]) * t }
      if (last) set.alpha.quad([last, p, { ...p, y: p.y + 0.025 }, { ...last, y: last.y + 0.025 }], '#22282a', atlas.uv('white'))
      if (last) set.alpha.quad([p, last, { ...last, y: last.y + 0.025 }, { ...p, y: p.y + 0.025 }], '#22282a', atlas.uv('white'))
      if (i && i < n) bulb({ x: p.x, y: p.y - 0.08, z: p.z, r: 0.07, sy: 1.2, color: ['#ffcf84', '#ffe9bd', '#ff9f6b'][i % 3] })
      last = p
    }
  }
  return colliders
}

/** A milk crate. The slots are the point: anything else reads as a box. */
export function crate(k, { x, y, z, turn = 0, color = '#4b7394', goods = null }) {
  const c = Math.cos(turn), s = Math.sin(turn)
  const put = (tool, u, v, q, o) => tool({ x: x + u * c - q * s, y: y + v, z: z + u * s + q * c, turn, ...o })
  put(k.bit, 0, 0.02, 0, { w: 0.36, h: 0.04, d: 0.36, color })
  for (const v of [0.075, 0.17, 0.275]) {
    for (const side of [-1, 1]) {
      put(k.bit, 0, v, side * 0.17, { w: 0.36, h: v > 0.2 ? 0.05 : 0.04, d: 0.02, color })
      put(k.bit, side * 0.17, v, 0, { w: 0.02, h: v > 0.2 ? 0.05 : 0.04, d: 0.34, color })
    }
  }
  for (const a of [-1, 1]) for (const b of [-1, 1]) put(k.bit, a * 0.165, 0.15, b * 0.165, { w: 0.035, h: 0.28, d: 0.035, color })
  if (goods === 'milk') for (let i = 0; i < 9; i++) {
    const u = (i % 3 - 1) * 0.1, q = (Math.floor(i / 3) - 1) * 0.1
    put(k.tube, u, 0.16, q, { r: 0.042, h: 0.24, seg: 6, caps: false, color: '#f4f1e6' })
    put(k.tube, u, 0.3, q, { r: 0.022, h: 0.05, seg: 6, color: i % 2 ? '#b3402f' : '#d9a93c' })
  } else if (goods === 'greens') for (let i = 0; i < 5; i++) {
    put(k.ball, (i % 2 - 0.5) * 0.16, 0.27, (i - 2) * 0.062, { r: 0.085, sy: 0.7, seg: 6, rings: 3, color: i % 2 ? '#6d8f4c' : '#8aa85c' })
  } else if (goods === 'bread') for (let i = 0; i < 4; i++) put(k.bit, (i - 1.5) * 0.078, 0.3, 0, { w: 0.062, h: 0.07, d: 0.42, color: i % 2 ? '#c98f4e' : '#b87a3c' })
}

/** An umbrella over a table, open or tied up for the night. */
function umbrella(k, { x, z, y = WALK, color }, open) {
  k.tube({ x, y: y + 1.35, z, r: 0.022, h: 2.7, seg: 5, caps: false, color: '#c9b48a' })
  if (!open) {
    k.turned({ x, y: y + 1.25, z, seg: 7, color, profile: [[0.05, 0], [0.13, 0.12], [0.1, 0.8], [0.035, 1.42], [0, 1.46]] })
    k.tube({ x, y: y + 1.78, z, r: 0.125, h: 0.03, seg: 7, caps: false, color: '#6d4a30' })
    return
  }
  const rim = y + 2.3, tip = y + 2.78, r = 1.28
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2 + 0.2, b = (i + 1) / 8 * Math.PI * 2 + 0.2
    const p = k.place(x + Math.cos(a) * r, rim, z + Math.sin(a) * r), q = k.place(x + Math.cos(b) * r, rim, z + Math.sin(b) * r), top = k.place(x, tip, z)
    const tint = i % 2 ? color : '#efe6d0', drop = 0.17
    k.sheet([q, p, top, top], tint)
    k.sheet([p, q, top, top], tint)
    k.sheet([{ ...q, y: rim - drop }, { ...p, y: rim - drop }, p, q], tint)
    k.sheet([{ ...p, y: rim - drop }, { ...q, y: rim - drop }, q, p], tint)
  }
}

function bag(k, { x, y, z, r = 0.3 }) {
  k.turned({ x, y, z, seg: 8, color: '#23262a', profile: [[r * 0.62, 0], [r, r * 0.38], [r * 0.94, r * 0.9], [r * 0.4, r * 1.4], [r * 0.13, r * 1.5], [r * 0.3, r * 1.78]] })
}

function kit(set, atlas) {
  const k = tools(set, atlas, undefined, 0, { solid: set.opaque, fine: set.opaque })
  k.sheet = (verts, color) => set.opaque.quad(verts, color, atlas.uv('white'))
  return k
}

/** Seven in the morning to seven at night: umbrellas up, flowers out, the delivery on the apron. */
export function dayThings(set, atlas, { yard }) {
  const k = kit(set, atlas), rng = makeRng('odettes:day')
  const { tables, stand, piano, hatch, bins, pallet } = yard
  for (const t of tables) {
    if (t.umbrella) umbrella(k, { ...t, color: t.umbrella }, true)
    for (const [dx, dz, turn] of t.seats) chair(k, { x: t.x + dx, y: WALK, z: t.z + dz, turn, color: t.color })
    for (const [dx, dz, what] of t.things || []) tableThing(k, t.x + dx, WALK + 0.758, t.z + dz, what)
  }
  for (let row = 0; row < 3; row++) {
    const n = Math.floor(stand.hx * 2 / 0.4)
    for (let i = 0; i < n; i++) flowers(k, rng, { x: stand.x - stand.hx + 0.22 + i * 0.4, y: WALK + 0.26 + row * 0.24, z: stand.z + stand.hz - 0.18 - row * 0.34, r: 0.125, stems: 8 })
  }
  upright(k, { ...piano, y: WALK + 0.12, turn: -Math.PI / 2, color: '#6b8577' })
  // The bench goes back under the keys. House rule.
  k.bit({ x: piano.x + 0.43, y: WALK + 0.6, z: piano.z + 0.06, w: 0.3, h: 0.05, d: 0.62, color: '#7a4a2d' })
  for (const a of [-1, 1]) for (const b of [-1, 1]) k.bit({ x: piano.x + 0.43 + a * 0.12, y: WALK + 0.35, z: piano.z + 0.06 + b * 0.27, w: 0.04, h: 0.46, d: 0.04, color: '#5a3524' })
  crate(k, { x: hatch.x - 0.2, y: WALK + 0.36, z: hatch.z + 0.32, color: '#b3402f', goods: 'milk' })
  crate(k, { x: hatch.x - 0.18, y: WALK + 0.36, z: hatch.z - 0.22, turn: 0.2, color: '#4b7394', goods: 'greens' })
  crate(k, { x: hatch.x - 0.19, y: WALK + 0.66, z: hatch.z + 0.3, turn: -0.1, color: '#4b7394', goods: 'bread' })
  for (const [i, goods] of ['milk', 'bread', 'greens', 'milk', 'greens'].entries()) {
    crate(k, { x: pallet.x + (i % 2 ? 0.24 : -0.24), y: APRON + 0.14 + Math.floor(i / 4) * 0.3, z: pallet.z + (Math.floor(i / 2) % 2 ? 0.22 : -0.22), turn: (i % 3 - 1) * 0.06, color: ['#4b7394', '#b3402f', '#d6cfba', '#5d6b45', '#4b7394'][i], goods })
  }
  for (const b of bins) for (let i = -1; i <= 1; i++) k.turned({ x: b.x + i * 0.62, y: WALK + 0.67, z: b.z, seg: 10, color: i ? '#9aa29e' : '#858e8a', profile: [[0.28, -0.03], [0.285, 0.01], [0.2, 0.07], [0.04, 0.09], [0.035, 0.13], [0, 0.135]] })
}

function tableThing(k, x, y, z, what) {
  if (what === 'cup') {
    k.tube({ x, y: y + 0.008, z, r: 0.075, h: 0.012, seg: 10, color: '#efe7d2' })
    k.tube({ x, y: y + 0.05, z, r: 0.03, rTop: 0.042, h: 0.075, seg: 9, color: '#efe7d2' })
    k.tube({ x, y: y + 0.082, z, r: 0.037, h: 0.006, seg: 9, color: '#4b2d1b' })
  } else if (what === 'crossword') {
    k.mat({ x, y: y + 0.006, z, w: 0.3, d: 0.22, turn: 0.2, color: '#f1ead8' })
    for (let i = 0; i < 7; i++) k.mat({ x: x - 0.06 + (i * 5 % 4) * 0.035, y: y + 0.008, z: z - 0.05 + (i * 3 % 4) * 0.033, w: 0.03, d: 0.03, turn: 0.2, color: '#26282b' })
    k.bit({ x: x + 0.1, y: y + 0.014, z: z + 0.09, w: 0.14, h: 0.012, d: 0.012, turn: 0.5, color: '#d9a93c' })
  } else if (what === 'pie') {
    k.tube({ x, y: y + 0.008, z, r: 0.09, h: 0.012, seg: 10, color: '#efe7d2' })
    k.bit({ x, y: y + 0.035, z, w: 0.09, h: 0.045, d: 0.07, turn: 0.4, color: '#b4532f' })
  } else if (what === 'jar') {
    k.tube({ x, y: y + 0.06, z, r: 0.04, h: 0.12, seg: 8, color: '#a9c0bb' })
    for (let i = 0; i < 3; i++) k.ball({ x: x + (i - 1) * 0.045, y: y + 0.19 + (i % 2) * 0.03, z: z + (i % 2) * 0.03, r: 0.035, seg: 5, rings: 3, color: ['#efc046', '#dd5a45', '#f6efe0'][i] })
  }
}

/** After hours: umbrellas tied, chairs tipped in, the piano under its canvas, bags out for the morning. */
export function nightThings(set, atlas, { yard }) {
  const k = kit(set, atlas)
  const { tables, piano, bins, pallet, stand } = yard
  for (const t of tables) {
    if (t.umbrella) umbrella(k, { ...t, color: t.umbrella }, false)
    for (const [dx, dz, turn] of t.seats) chair(k, { x: t.x + dx * 0.86, y: WALK, z: t.z + dz * 0.86, turn, color: t.color, tip: 0.3 })
  }
  // Canvas over the piano, roped at the knee.
  k.slab({ x: piano.x + 0.03, y: WALK + 0.78, z: piano.z, w: 0.62, h: 1.24, d: 1.6, color: '#7d8272' })
  k.slab({ x: piano.x + 0.08, y: WALK + 0.38, z: piano.z, w: 0.78, h: 0.5, d: 1.68, color: '#747968' })
  k.slab({ x: piano.x + 0.06, y: WALK + 0.66, z: piano.z, w: 0.74, h: 0.04, d: 1.66, color: '#c9b48a' })
  for (const b of bins) {
    for (const [dx, y, dz, r] of [[-0.6, 0.6, 0, 0.3], [0.04, 0.62, 0.02, 0.32], [0.62, 0.58, -0.02, 0.29], [-0.28, 0.95, 0, 0.25]]) bag(k, { x: b.x + dx, y: WALK + y, z: b.z + dz, r })
    k.bit({ x: b.x + 0.35, y: WALK + 1.02, z: b.z - 0.05, w: 0.62, h: 0.16, d: 0.42, turn: 0.2, color: '#b08a5a' })
  }
  crate(k, { x: pallet.x - 0.2, y: APRON + 0.14, z: pallet.z - 0.2, color: '#4b7394' })
  crate(k, { x: pallet.x - 0.2, y: APRON + 0.44, z: pallet.z - 0.2, turn: 0.1, color: '#b3402f' })
  for (let i = 0; i < 4; i++) k.tube({ x: stand.x - stand.hx + 0.3, y: WALK + 0.36 + i * 0.09, z: stand.z + stand.hz - 0.2, r: 0.125, h: 0.18, seg: 7, color: '#9aa7a3' })
}
