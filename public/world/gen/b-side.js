/**
 * RAFFI WORLD — inside B-SIDE RECORDS. The crates hold the records of
 * data/crate.json, and Raffi's own have a shelf to themselves by the door.
 *
 * The light is baked into the vertices, so the shop is as warm on a phone as
 * on a gaming PC, and the whole room is a handful of draws.
 */
import * as THREE from 'three'
import { MeshBuilder } from './builder.js'
import { JACKETS, SHEET_SIZE, SLEEVES, paintFront, paintSheet, sheet } from './b-side-print.js'
import { data, hexToRgb, makeRng } from '../engine/state.js'

const WALL = 3.7
/** Where the lamps hang: place, colour, strength, reach in metres. */
const LAMPS = [
  { x: 0, y: 2.7, z: 4.3, color: [1, 0.78, 0.5], power: 1.05, reach: 3.2 },
  { x: 0, y: 2.7, z: 0.2, color: [1, 0.78, 0.5], power: 1.05, reach: 3.2 },
  { x: -6.1, y: 2.35, z: -5.3, color: [1, 0.74, 0.44], power: 1.15, reach: 2.4 },
  { x: -1.35, y: 2.35, z: -5.3, color: [1, 0.74, 0.44], power: 1.15, reach: 2.4 },
  { x: -3.7, y: 3.1, z: -5.8, color: [1, 0.86, 0.66], power: 0.7, reach: 2 },
  { x: 5.6, y: 2.2, z: -5.9, color: [1, 0.5, 0.3], power: 1.1, reach: 1.9 },
  { x: 6.2, y: 2.9, z: 1.2, color: [1, 0.36, 0.16], power: 0.75, reach: 2.6 },
  { x: 5.4, y: 2.6, z: 4.6, color: [1, 0.86, 0.66], power: 0.8, reach: 2.2 },
  { x: -6.0, y: 2.8, z: 1.2, color: [1, 0.82, 0.58], power: 0.7, reach: 2.8 },
]
const FILL = [0.36, 0.34, 0.37]

function lightAt(x, y, z, nx, ny, nz) {
  const lift = 0.86 + ny * 0.14
  const out = FILL.map((c) => c * lift)
  for (const lamp of LAMPS) {
    const dx = lamp.x - x, dy = lamp.y - y, dz = lamp.z - z
    const d = Math.hypot(dx, dy, dz) || 1
    const facing = Math.max(0, (dx * nx + dy * ny + dz * nz) / d) * 0.82 + 0.18
    const k = lamp.power * facing / (1 + (d / lamp.reach) ** 2)
    for (let i = 0; i < 3; i++) out[i] += lamp.color[i] * k
  }
  return out
}

/** Stain on printed timber. The grain is warm already, so the colour over it is kept greyer. */
const GRAIN = new Set(['wood', 'wainscot', 'floor'])
function stain(color, name) {
  if (!GRAIN.has(name)) return color
  const { r, g, b } = hexToRgb(color), grey = r * 0.3 + g * 0.59 + b * 0.11
  return { r: (r * 0.62 + grey * 0.38) * 1.12, g: (g * 0.62 + grey * 0.38) * 1.12, b: (b * 0.62 + grey * 0.38) * 1.12 }
}

/** Lamplight into the colours, once, after everything is in place. */
function bake(builder) {
  const { pos, normals, col } = builder
  for (let i = 0; i < pos.length; i += 3) {
    const light = lightAt(pos[i], pos[i + 1], pos[i + 2], normals[i], normals[i + 1], normals[i + 2])
    for (let c = 0; c < 3; c++) col[i + c] *= light[c]
  }
}

export function buildBSide(spec, atlas, materials, props, lighting) {
  const solid = new MeshBuilder(lighting, sheet), glow = new MeshBuilder(lighting, sheet), shade = new MeshBuilder(lighting, sheet)
  const lit = new MeshBuilder(lighting, sheet)
  const b = spec.bounds, rng = makeRng('b-side')
  const colliders = []
  const block = (x, z, hx, hz, tag, height) => colliders.push({ type: 'box', x, z, hx, hz, tag, height })
  const uv = (name) => sheet.uv(name)

  /** A flat surface, cut fine enough for the lamplight to fall across it. Corners run counter-clockwise. */
  function sheeted(builder, [p, q, r, s], color, name, { across = 1, up = 1, repeat = false } = {}) {
    const rect = uv(name)
    const mix = (u, v) => ['x', 'y', 'z'].reduce((o, k) => { o[k] = (p[k] * (1 - u) + q[k] * u) * (1 - v) + (s[k] * (1 - u) + r[k] * u) * v; return o }, {})
    for (let i = 0; i < across; i++) for (let j = 0; j < up; j++) {
      const u0 = i / across, u1 = (i + 1) / across, v0 = j / up, v1 = (j + 1) / up
      const part = repeat ? rect : {
        u0: rect.u0 + (rect.u1 - rect.u0) * u0, u1: rect.u0 + (rect.u1 - rect.u0) * u1,
        v0: rect.v0 + (rect.v1 - rect.v0) * v0, v1: rect.v0 + (rect.v1 - rect.v0) * v1,
      }
      builder.quad([mix(u0, v0), mix(u1, v0), mix(u1, v1), mix(u0, v1)], stain(color, name), part)
    }
  }
  const at = (x, y, z) => ({ x, y, z })
  /** Upright panels, seen from the named side of the room. */
  const upright = {
    back: (x0, x1, y0, y1, z) => [at(x0, y0, z), at(x1, y0, z), at(x1, y1, z), at(x0, y1, z)],
    front: (x0, x1, y0, y1, z) => [at(x1, y0, z), at(x0, y0, z), at(x0, y1, z), at(x1, y1, z)],
    west: (z0, z1, y0, y1, x) => [at(x, y0, z1), at(x, y0, z0), at(x, y1, z0), at(x, y1, z1)],
    east: (z0, z1, y0, y1, x) => [at(x, y0, z0), at(x, y0, z1), at(x, y1, z1), at(x, y1, z0)],
  }
  const hang = (builder, side, along, y, w, h, off, name, color = '#ffffff') =>
    sheeted(builder, upright[side](along - w / 2, along + w / 2, y - h / 2, y + h / 2, off), color, name)
  const box = (x, y, z, w, h, d, color, name = 'white', extra = {}) => solid.box({ x, y, z, w, h, d, color: stain(color, name), rect: uv(name), ...extra })
  const pool = (x, z, w, d, y = 0.035, color = '#ffffff') => shade.plane({ x, y, z, w, d, color, rect: uv('shade') })
  const halo = (x, y, z, size, color) => {
    for (const ry of [0, Math.PI / 2]) glow.billboard({ x, y, z, w: size, h: size, ry, color, rect: uv('glow') }), glow.billboard({ x, y, z, w: size, h: size, ry: ry + Math.PI, color, rect: uv('glow') })
  }

  // ----------------------------------------------------------- the room itself ---
  for (let x = b.minX; x < b.maxX; x += 3.5) for (let z = b.minZ; z < b.maxZ; z += 4) {
    sheeted(solid, [at(x, 0.02, z + 4), at(x + 3.5, 0.02, z + 4), at(x + 3.5, 0.02, z), at(x, 0.02, z)], '#c0a588', 'floor', { across: 3, up: 3 })
  }
  // Pressed tin, seen from below only, so a camera above the lamps still sees the room.
  for (let x = b.minX; x < b.maxX; x += 1) for (let z = b.minZ; z < b.maxZ; z += 1) {
    solid.quad([at(x, WALL, z), at(x + 1, WALL, z), at(x + 1, WALL, z + 1), at(x, WALL, z + 1)], '#8d9a8d', uv('tin'))
  }
  const sides = [['back', b.minX, b.maxX, b.minZ], ['front', b.minX, b.maxX, b.maxZ], ['west', b.minZ, b.maxZ, b.minX], ['east', b.minZ, b.maxZ, b.maxX]]
  for (const [side, from, to, off] of sides) {
    sheeted(solid, upright[side](from, to, 1.12, WALL, off), '#3f6b62', 'plaster', { across: 8, up: 3, repeat: true })
    sheeted(solid, upright[side](from, to, 0, 1.12, off), '#6b4a33', 'wainscot', { across: Math.round((to - from) * 1.6), repeat: true })
  }
  const w = b.maxX - b.minX, d = b.maxZ - b.minZ
  for (const y of [1.14, WALL - 0.08]) {
    for (const z of [b.minZ + 0.03, b.maxZ - 0.03]) box(0, y, z, w, 0.09, 0.07, '#5a3a26', 'wood')
    for (const x of [b.minX + 0.03, b.maxX - 0.03]) box(x, y, 0, 0.07, 0.09, d, '#5a3a26', 'wood')
  }
  block(0, b.minZ - 0.2, w / 2, 0.3, 'interior-wall'); block(0, b.maxZ + 0.2, w / 2, 0.3, 'interior-wall')
  block(b.minX - 0.2, 0, 0.3, d / 2, 'interior-wall'); block(b.maxX + 0.2, 0, 0.3, d / 2, 'interior-wall')
  sheeted(solid, [at(-1.05, 0.03, 5.6), at(1.05, 0.03, 5.6), at(1.05, 0.03, 2.5), at(-1.05, 0.03, 2.5)], '#d8c9b8', 'rug', { across: 2, up: 3 })
  sheeted(solid, [at(-1.05, 0.03, 1.7), at(1.05, 0.03, 1.7), at(1.05, 0.03, -1.4), at(-1.05, 0.03, -1.4)], '#d8c9b8', 'rug', { across: 2, up: 3 })

  // ----------------------------------------------------------------- front ---
  // The way out, with Bedford Street in the glass either side of it.
  box(0, 1.2, b.maxZ - 0.05, 1.5, 2.4, 0.1, '#7c2d2a', 'wood', { faces: ['north', 'east', 'west'] })
  for (const time of ['day', 'night']) {
    const glass = new MeshBuilder(lighting, sheet)
    hang(glass, 'front', 0, 1.45, 1.06, 1.55, b.maxZ - 0.12, 'street-' + time, '#c9c2b8')
    for (const x of [-4, 4]) hang(glass, 'front', x, 1.95, 4.3, 1.62, b.maxZ - 0.06, 'street-' + time, '#ffffff')
    lit[time] = glass
  }
  for (const x of [-4, 4]) {
    for (const [dx, dy, ww, hh] of [[0, 0.86, 4.5, 0.1], [0, -0.86, 4.5, 0.12], [-2.2, 0, 0.1, 1.8], [2.2, 0, 0.1, 1.8], [0, 0, 0.05, 1.7]]) box(x + dx, 1.95 + dy, b.maxZ - 0.08, ww, hh, 0.1, '#5a3a26', 'wood', { faces: ['north', 'up', 'down', 'east', 'west'] })
    box(x, 0.98, b.maxZ - 0.3, 4.5, 0.06, 0.5, '#8a5f3e', 'wood')
    for (let i = 0; i < 6; i++) leaning(x - 1.75 + i * 0.7, 1.01, b.maxZ - 0.3, 'front', 25 + ((i * 7 + (x > 0 ? 3 : 0)) % 23))
  }

  /** A sleeve on a ledge, tipped back against whatever is behind it. */
  function leaning(x, y, z, side, art, size = 0.32) {
    const back = side === 'back', lean = 0.07 * (back ? -1 : 1), s = size / 2
    const face = back
      ? [at(x - s, y, z), at(x + s, y, z), at(x + s, y + size, z + lean), at(x - s, y + size, z + lean)]
      : [at(x + s, y, z), at(x - s, y, z), at(x - s, y + size, z + lean), at(x + s, y + size, z + lean)]
    solid.quad(face, '#f3efe6', uv('sleeve' + art))
  }

  // ---------------------------------------------------------------- crates ---
  // Two double rows either side of the aisle. The first 25 sleeves on the
  // sheet are the real ones, so they come round again and again.
  let next = 0
  const order = Array.from({ length: SLEEVES }, (_, i) => (i * 11) % SLEEVES).flatMap((art, i) => (i % 2 ? [art] : [art, (i * 7) % 25]))
  for (const cx of [-3, 3]) {
    const from = -2.6, slots = 17, step = 0.4
    const long = slots * step, cz = from + long / 2
    box(cx, 0.79, cz, 1.5, 0.05, long + 0.1, '#8a5f3e', 'wood')
    for (const out of [-1, 1]) {
      box(cx + out * 0.74, 0.86, cz, 0.05, 0.2, long + 0.1, '#a87849', 'wood')
      // Dollar records underneath, spines out.
      const strips = 5
      for (let i = 0; i < strips; i++) {
        const z0 = from + (i / strips) * long, z1 = from + ((i + 1) / strips) * long
        sheeted(solid, upright[out < 0 ? 'east' : 'west'](z0 + 0.03, z1 - 0.03, 0.12, 0.46, cx + out * 0.62), '#b9ada0', 'spines' + (i % 2))
        box(cx + out * 0.68, 0.4, z1, 0.14, 0.76, 0.05, '#6b4a33', 'wood')
      }
      box(cx + out * 0.66, 0.08, cz, 0.18, 0.1, long + 0.1, '#6b4a33', 'wood')
      for (let i = 0; i < slots; i++) {
        const z = from + (i + 0.5) * step, front = cx + out * 0.66, s = 0.158
        // The front one leans on the rest, whose top edges show behind it.
        for (let k = 0; k < 4; k++) {
          const foot = front - out * k * 0.115, top = foot - out * 0.13, y = 0.83, h = 0.3 + (k ? 0.012 * (k % 2) : 0)
          const face = out > 0
            ? [at(foot, y, z + s), at(foot, y, z - s), at(top, y + h, z - s), at(top, y + h, z + s)]
            : [at(foot, y, z - s), at(foot, y, z + s), at(top, y + h, z + s), at(top, y + h, z - s)]
          solid.quad(face, k ? '#cfc7bb' : '#fffaf0', uv('sleeve' + order[next++ % order.length]))
        }
        if (i % 3 === 1) {
          const x = cx + out * 0.17, card = uv('card' + ((Math.floor(i / 3) + (cx > 0 ? 6 : 0) + (out > 0 ? 3 : 0)) % 12))
          const face = out > 0
            ? [at(x, 1.14, z + 0.2), at(x, 1.14, z - 0.2), at(x - 0.02, 1.25, z - 0.2), at(x - 0.02, 1.25, z + 0.2)]
            : [at(x, 1.14, z - 0.2), at(x, 1.14, z + 0.2), at(x + 0.02, 1.25, z + 0.2), at(x + 0.02, 1.25, z - 0.2)]
          solid.quad(face, '#ffffff', card)
        }
      }
    }
    box(cx, 1.0, cz, 0.06, 0.34, long, '#6b4a33', 'wood')
    for (const z of [from - 0.03, from + long + 0.03]) box(cx, 0.55, z, 1.5, 1.05, 0.06, '#8a5f3e', 'wood')
    // Keep the base solid for walking, but let the shoulder camera clear
    // the sleeve tops. The little genre dividers don't form a wall.
    block(cx, cz, 0.8, long / 2 + 0.08, 'record-bin', 1.15)
    pool(cx, cz, 2.6, long + 1.4)
  }

  // ------------------------------------------------------------- west wall ---
  // Floor to nearly the ceiling: everything Ray never got round to selling.
  const shelfFrom = -3.4, shelfTo = 6.8, shelfDeep = 0.36
  for (let row = 0; row < 6; row++) {
    const y = 0.1 + row * 0.43
    box(b.minX + shelfDeep / 2, y, (shelfFrom + shelfTo) / 2, shelfDeep, 0.045, shelfTo - shelfFrom, '#7a5236', 'wood', { faces: ['east', 'up', 'down', 'north', 'south'] })
    if (row === 5) break
    for (let i = 0; i < 7; i++) {
      const z0 = shelfFrom + (i / 7) * (shelfTo - shelfFrom), z1 = shelfFrom + ((i + 1) / 7) * (shelfTo - shelfFrom)
      sheeted(solid, upright.west(z0 + 0.03, z1 - rng.range(0.03, 0.2), y + 0.02, y + 0.35, b.minX + shelfDeep - 0.05), ['#d6cabb', '#c4b8aa', '#b9ad9f'][(row + i) % 3], 'spines' + ((row + i) % 2))
      if (!row) box(b.minX + shelfDeep / 2, 1.17, z1, shelfDeep, 2.2, 0.05, '#7a5236', 'wood')
    }
    sheeted(solid, upright.west(shelfFrom, shelfTo, y, y + 0.43, b.minX + 0.05), '#1f1712', 'white')
  }
  box(b.minX + shelfDeep / 2, 1.17, shelfFrom, shelfDeep, 2.2, 0.05, '#7a5236', 'wood')
  block(b.minX + 0.2, (shelfFrom + shelfTo) / 2, 0.24, (shelfTo - shelfFrom) / 2, 'record-shelf')
  for (let i = 0; i < 4; i++) hang(solid, 'west', -2.2 + i * 2.5, 3.02, 0.62, 0.93, b.minX + 0.04, 'poster' + i, '#e6ded2')

  // ------------------------------------------------------------- east wall ---
  // Raffi's own, facing out: the ones `own` marks in the crate.
  const own = (data.crate?.records || []).flatMap((record, i) => (record.own ? [i] : [])), perRow = Math.ceil(own.length / 2), pitch = 0.52
  own.forEach((art, i) => {
    const z = 4.1 + ((i % perRow) - (perRow - 1) / 2) * pitch, y = i < perRow ? 2.02 : 1.5
    solid.quad([at(b.maxX - 0.07, y - 0.21, z - 0.21), at(b.maxX - 0.07, y - 0.21, z + 0.21), at(b.maxX - 0.03, y + 0.21, z + 0.21), at(b.maxX - 0.03, y + 0.21, z - 0.21)], '#ffffff', uv('sleeve' + art))
  })
  for (const y of [1.78, 1.26]) box(b.maxX - 0.07, y, 4.1, 0.12, 0.04, perRow * pitch + 0.1, '#7a5236', 'wood')
  hang(solid, 'east', 4.1, 2.52, 1.5, 0.33, b.maxX - 0.04, 'sign-loan')
  hang(lit, 'east', 0.2, 2.75, 2.6, 0.81, b.maxX - 0.1, 'neon')
  halo(b.maxX - 0.5, 2.75, 0.2, 2.6, '#3a1206')
  hang(solid, 'east', 0.2, 1.72, 1.22, 0.84, b.maxX - 0.04, 'band', '#efe6d6')
  hang(solid, 'east', -1.3, 1.75, 0.78, 0.44, b.maxX - 0.04, 'sign-rules')
  hang(solid, 'east', -2.4, 1.78, 0.9, 0.5, b.maxX - 0.04, 'corkboard')

  // --------------------------------------------------------- the back wall ---
  hang(solid, 'back', -3.6, 2.72, 3.9, 1.52, b.minZ + 0.05, 'strut', '#ffffff')
  // One jacket goes up on the board for every part of the song you bring back.
  const found = new MeshBuilder(lighting, sheet)
  for (let i = 0; i < JACKETS.length; i++) hang(found, 'back', -3.6 + ((i - 2.5) * 160 / 1024) * 3.9, 2.72 - ((226 - 200) / 400) * 1.52, 0.44, 0.44, b.minZ + 0.09, 'jacket' + i)
  // Bea's shelf, under the board and behind the counter.
  box(-3.9, 1.5, b.minZ + 0.16, 4.6, 0.05, 0.28, '#7a5236', 'wood')
  for (let i = 0; i < 11; i++) leaning(-5.95 + i * 0.41, 1.53, b.minZ + 0.2, 'back', (i * 9 + 4) % 25, 0.33)
  hang(solid, 'back', -5.3, 1.2, 0.62, 0.39, b.minZ + 0.06, 'picks')
  box(-3.9, 0.55, b.minZ + 0.2, 4.6, 0.06, 0.36, '#7a5236', 'wood')
  for (let i = 0; i < 4; i++) sheeted(solid, upright.back(-6.1 + i * 1.13, -5.02 + i * 1.13, 0.58, 0.9, b.minZ + 0.34), '#a99d8f', 'spines' + (i % 2))
  hang(solid, 'back', -2.55, 1.2, 0.62, 0.23, b.minZ + 0.06, 'tapebox')

  // The door to the yard.
  box(1.7, 1.1, b.minZ + 0.05, 1.2, 2.2, 0.1, '#33443c', 'wood', { faces: ['south', 'east', 'west', 'up'] })
  hang(lit, 'back', 1.7, 1.62, 0.72, 0.62, b.minZ + 0.12, 'street-night', '#8fa0c8')
  for (const [dx, dy, ww, hh] of [[0, 0, 0.74, 0.03], [0, 0, 0.03, 0.64]]) box(1.7 + dx, 1.62 + dy, b.minZ + 0.13, ww, hh, 0.02, '#33443c', 'wood', { faces: ['south'] })
  solid.sphere({ x: 2.14, y: 1.0, z: b.minZ + 0.14, r: 0.04, seg: 6, color: '#d8a84e' })
  hang(solid, 'back', 1.7, 2.55, 1.7, 0.42, b.minZ + 0.05, 'sign-back')

  // -------------------------------------------------------------- counter ---
  const counter = { x: -3.9, z: -5.4, w: 4.8, d: 0.8 }
  sheeted(solid, upright.back(counter.x - counter.w / 2, counter.x + counter.w / 2, 0, 1.0, counter.z + counter.d / 2), '#8f4a32', 'wainscot', { across: 8, repeat: true })
  sheeted(solid, upright.west(counter.z - counter.d / 2, counter.z + counter.d / 2, 0, 1.0, counter.x + counter.w / 2), '#8f4a32', 'wainscot', { across: 2, repeat: true })
  box(counter.x, 0.5, counter.z - counter.d / 2, counter.w, 1, 0.03, '#4a3020', 'wood', { faces: ['north'] })
  box(counter.x, 1.03, counter.z, counter.w + 0.16, 0.07, counter.d + 0.14, '#b98a5a', 'wood')
  block(counter.x, counter.z, counter.w / 2 + 0.08, counter.d / 2 + 0.07, 'counter')
  pool(counter.x, counter.z + 0.3, counter.w + 1.4, 2.2)
  // Two decks and a mixer, facing Bea. The song goes back together here.
  for (const dx of [-0.52, 0.52]) {
    const x = -2.75 + dx
    box(x, 1.12, -5.42, 0.46, 0.1, 0.38, '#2f3236')
    solid.cylinder({ x: x - 0.04, y: 1.18, z: -5.42, r: 0.165, h: 0.025, seg: 20, color: '#141416' })
    solid.cylinder({ x: x - 0.04, y: 1.195, z: -5.42, r: 0.055, h: 0.012, seg: 12, color: dx < 0 ? '#f2958f' : '#8cbeff' })
    box(x + 0.17, 1.2, -5.4, 0.018, 0.018, 0.24, '#d8d8d6')
  }
  box(-2.75, 1.13, -5.42, 0.42, 0.12, 0.36, '#1e1f23')
  for (let i = 0; i < 6; i++) box(-2.92 + i * 0.068, 1.2, -5.36, 0.02, 0.02, 0.05, '#f0b441')
  for (let i = 0; i < 6; i++) lit.box({ x: -2.92 + i * 0.068, y: 1.197, z: -5.52, w: 0.026, h: 0.014, d: 0.026, color: JACKETS[i], rect: uv('white') })
  // The till, the open rare book, a green lamp, and Skip.
  box(-5.75, 1.18, -5.42, 0.46, 0.24, 0.42, '#7d2f28'); box(-5.75, 1.36, -5.5, 0.42, 0.18, 0.22, '#8f3a30'); box(-5.75, 1.37, -5.38, 0.32, 0.1, 0.02, '#efe3c4')
  sheeted(solid, [at(-4.98, 1.09, -5.12), at(-4.32, 1.09, -5.12), at(-4.32, 1.11, -5.53), at(-4.98, 1.11, -5.53)], '#ffffff', 'ledger')
  box(-4.65, 1.075, -5.325, 0.7, 0.02, 0.46, '#7c2d2a')
  solid.cylinder({ x: -5.2, y: 1.2, z: -5.6, r: 0.014, h: 0.28, seg: 6, color: '#c79b4e' })
  lit.cylinder({ x: -5.2, y: 1.38, z: -5.56, r: 0.13, rTop: 0.07, h: 0.1, seg: 10, color: '#4fbf83', rect: uv('white') })
  skip(-1.82, 1.065, -5.4)

  function skip(x, y, z) {
    const fur = { color: '#ffffff', rect: uv('fur') }
    solid.sphere({ x, y: y + 0.09, z, r: 0.13, sx: 1.45, sy: 0.75, sz: 0.95, seg: 12, ...fur })
    solid.sphere({ x: x + 0.17, y: y + 0.12, z: z + 0.07, r: 0.078, sx: 1.05, sy: 0.92, seg: 10, ...fur })
    for (const s of [-1, 1]) solid.cone({ x: x + 0.17 + s * 0.042, y: y + 0.2, z: z + 0.06, r: 0.03, h: 0.055, seg: 4, ...fur })
    for (let i = 0; i < 7; i++) { const a = 2.6 + i * 0.27; solid.sphere({ x: x + Math.cos(a) * 0.2, y: y + 0.035, z: z + Math.sin(a) * 0.13 + 0.03, r: 0.033, seg: 6, ...fur }) }
    for (const s of [-1, 1]) box(x + 0.17 + s * 0.03, y + 0.125, z + 0.143, 0.022, 0.005, 0.006, '#3a1e10')
    solid.sphere({ x: x + 0.17, y: y + 0.108, z: z + 0.146, r: 0.008, seg: 5, color: '#e58a86' })
  }

  // ------------------------------------------------------- listening booth ---
  const booth = { x: 5.55, z: -6.15, w: 2.6, d: 3.3 }
  const left = booth.x - booth.w / 2, near = booth.z + booth.d / 2
  sheeted(solid, upright.east(b.minZ, near, 0, 2.5, left - 0.05), '#a8644a', 'wainscot', { across: 5, repeat: true })
  box(left, 1.25, near, 0.12, 2.5, 0.12, '#7a5236', 'wood')
  sheeted(solid, upright.back(booth.x + 0.15, b.maxX, 0, 2.5, near + 0.05), '#a8644a', 'wainscot', { across: 2, repeat: true })
  box(booth.x + 0.15, 1.25, near, 0.12, 2.5, 0.12, '#7a5236', 'wood')
  box(booth.x, 2.46, near, booth.w, 0.14, 0.14, '#7a5236', 'wood')
  hang(solid, 'back', booth.x, 2.74, 2.1, 0.46, near + 0.08, 'sign-booth')
  sheeted(solid, upright.back(left + 0.06, b.maxX - 0.02, 0.1, 2.42, b.minZ + 0.04), '#a9583c', 'weave', { across: 3, up: 3, repeat: true })
  sheeted(solid, upright.east(b.minZ + 0.03, near - 0.05, 0.1, 2.42, b.maxX - 0.04), '#a9583c', 'weave', { across: 4, up: 3, repeat: true })
  sheeted(solid, upright.west(b.minZ + 0.03, near - 0.05, 0.1, 2.42, left + 0.06), '#a9583c', 'weave', { across: 4, up: 3, repeat: true })
  box(booth.x, 0.78, b.minZ + 0.42, booth.w - 0.2, 0.07, 0.72, '#8a5f3e', 'wood')
  box(booth.x - 0.1, 0.88, b.minZ + 0.42, 0.5, 0.12, 0.4, '#d8d2c4')
  solid.cylinder({ x: booth.x - 0.14, y: 0.95, z: b.minZ + 0.42, r: 0.165, h: 0.025, seg: 20, color: '#141416' })
  solid.cylinder({ x: booth.x - 0.14, y: 0.967, z: b.minZ + 0.42, r: 0.055, h: 0.012, seg: 12, color: '#fad565' })
  for (const s of [-1, 1]) solid.cylinder({ x: booth.x + 0.62 + s * 0.09, y: 0.87, z: b.minZ + 0.45, r: 0.055, h: 0.06, seg: 10, color: '#22232a' })
  box(booth.x + 0.62, 0.99, b.minZ + 0.45, 0.2, 0.025, 0.04, '#22232a')
  solid.cylinder({ x: booth.x, y: 0.5, z: b.minZ + 1.35, r: 0.2, h: 0.08, seg: 14, color: '#c8452b' })
  solid.cylinder({ x: booth.x, y: 0.24, z: b.minZ + 1.35, r: 0.04, h: 0.48, seg: 6, color: '#8d8a86' })
  pool(booth.x, b.minZ + 1.35, 0.9, 0.9)
  hang(solid, 'back', booth.x, 1.75, 0.62, 0.93, b.minZ + 0.06, 'poster0')
  block(left, booth.z, 0.08, booth.d / 2, 'booth-wall'); block(booth.x + 0.75, near, booth.w / 2 - 0.68, 0.08, 'booth-wall')
  block(booth.x, b.minZ + 0.42, booth.w / 2, 0.42, 'booth-desk')

  // Ray's bass, on the wall where nobody can reach it.
  const bass = [3.0, 1.72, b.minZ + 0.1]
  solid.sphere({ x: bass[0], y: bass[1] - 0.42, z: bass[2], r: 0.17, sx: 1.05, sy: 1.25, sz: 0.2, seg: 12, color: '#b5532a' })
  solid.sphere({ x: bass[0], y: bass[1] - 0.17, z: bass[2], r: 0.13, sy: 1.1, sz: 0.25, seg: 12, color: '#b5532a' })
  box(bass[0], bass[1] + 0.3, bass[2] + 0.02, 0.05, 0.86, 0.03, '#4a2c1a'); box(bass[0], bass[1] + 0.8, bass[2] + 0.01, 0.085, 0.18, 0.03, '#b5532a')
  box(bass[0], bass[1] - 0.44, bass[2] + 0.045, 0.13, 0.05, 0.02, '#17171a')
  for (let i = -1.5; i < 2; i++) box(bass[0] + i * 0.01, bass[1] + 0.13, bass[2] + 0.047, 0.003, 1.26, 0.003, '#d9d4c6')
  hang(solid, 'back', 3.0, 0.98, 0.5, 0.19, b.minZ + 0.05, 'plaque')

  // ----------------------------------------------------------------- lamps ---
  for (const [x, z, y, color] of [[0, 4.3, 2.75, '#c8452b'], [0, 0.2, 2.75, '#27544f'], [-6.1, -5.3, 2.4, '#c79b4e'], [-1.35, -5.3, 2.4, '#c79b4e'], [5.55, -5.9, 2.25, '#c79b4e']]) {
    solid.cylinder({ x, y: (WALL + y) / 2, z, r: 0.012, h: WALL - y, seg: 4, color: '#1c1a1a', caps: false })
    solid.cylinder({ x, y: y + 0.05, z, r: 0.24, rTop: 0.06, h: 0.18, seg: 16, color, caps: false })
    lit.sphere({ x, y: y - 0.02, z, r: 0.075, seg: 8, color: '#ffdca0', rect: uv('white') })
    halo(x, y - 0.04, z, 1.5, '#4a3115')
  }
  // A plant that is doing better than the business.
  solid.cylinder({ x: 6.35, y: 0.22, z: 7.2, r: 0.22, rTop: 0.27, h: 0.44, seg: 12, color: '#b0563a' })
  for (let i = 0; i < 16; i++) {
    const a = i * 2.4, r = 0.2 + (i % 4) * 0.09, y = 0.62 + (i % 5) * 0.17, c = Math.cos(a), s = Math.sin(a)
    for (const flip of [1, -1]) solid.quad(flip > 0
      ? [at(6.35, y - 0.12, 7.2), at(6.35 + c * r - s * 0.09, y, 7.2 + s * r + c * 0.09), at(6.35 + c * r * 1.9, y + 0.1, 7.2 + s * r * 1.9), at(6.35 + c * r + s * 0.09, y, 7.2 + s * r - c * 0.09)]
      : [at(6.35, y - 0.12, 7.2), at(6.35 + c * r + s * 0.09, y, 7.2 + s * r - c * 0.09), at(6.35 + c * r * 1.9, y + 0.1, 7.2 + s * r * 1.9), at(6.35 + c * r - s * 0.09, y, 7.2 + s * r + c * 0.09)], ['#3f7a48', '#4f8d50', '#2f6640'][i % 3], uv('white'))
  }
  block(6.35, 7.2, 0.26, 0.26, 'planter')

  bake(solid)
  const group = new THREE.Group()
  group.name = 'interior:b-side'
  const look = {
    printed: new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, name: 'world:b-side' }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, name: 'world:b-side-glow' }),
    shade: new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, transparent: true, opacity: 0.5, depthWrite: false, name: 'world:b-side-shade' }),
  }
  const mesh = (builder, material, name) => {
    const made = new THREE.Mesh(builder.build(), material)
    made.name = 'b-side:' + name
    made.matrixAutoUpdate = false
    group.add(made)
    return made
  }
  mesh(solid, look.printed, 'shop'); mesh(lit, look.printed, 'lit')
  const views = { day: mesh(lit.day, look.printed, 'day'), night: mesh(lit.night, look.printed, 'night') }
  const board = mesh(found, look.printed, 'found')
  mesh(shade, look.shade, 'shade').renderOrder = 1; mesh(glow, look.glow, 'glow').renderOrder = 2
  const all = [...board.geometry.index.array]

  const shop = {
    painted: false,
    /** The street in the windows, and the jackets on the board (part indexes 0–5). */
    dress({ night = true, parts = [] } = {}) {
      views.day.visible = !night
      views.night.visible = night
      board.geometry.setIndex(JACKETS.flatMap((_, i) => (parts.includes(i) ? all.slice(i * 6, i * 6 + 6) : [])))
      board.visible = parts.length > 0
    },
    /** Paints the sheet the first time somebody walks in. `fronts` is a list of image addresses. */
    print({ small = false, titles = [], records = [], fronts = [] } = {}) {
      if (shop.painted) return
      shop.painted = true
      const canvas = document.createElement('canvas'), scale = small ? 0.5 : 1
      canvas.width = canvas.height = SHEET_SIZE * scale
      const ctx = canvas.getContext('2d')
      ctx.scale(scale, scale)
      paintSheet(ctx, { titles, records })
      const map = new THREE.CanvasTexture(canvas)
      map.colorSpace = THREE.SRGBColorSpace
      map.anisotropy = small ? 2 : 4
      for (const material of Object.values(look)) { material.map = map; material.needsUpdate = true }
      // Each front replaces its place on the sheet when it lands; one upload covers the lot.
      void Promise.all(fronts.map((src, i) => new Promise((done) => {
        const image = new Image()
        image.onload = () => { paintFront(ctx, i, image); done() }
        image.onerror = done
        if (src) image.src = src
        else done()
      }))).then(() => { map.needsUpdate = true })
    },
  }
  shop.dress()
  const triangles = [solid, lit, lit.day, lit.night, found, shade, glow].reduce((sum, part) => sum + part.triangleCount, 0)
  return { group, colliders, triangles, shop }
}
