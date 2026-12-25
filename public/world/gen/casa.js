/**
 * Casa Estrella: a covered patio on Bergen Street. Marisol runs the bar along
 * the east wall, a trompo turns behind her, and a star hangs over the decks
 * where Raf plays. The middle of the floor stays empty, since that is where
 * people dance (their places are in game/dj-gig.js).
 *
 * Every picture, name and pattern here is made up for this room.
 */
import { makeRng } from '../engine/state.js'
import { tools } from './shop-rooms.js'

const PAPER = ['#e83e8c', '#15a9a5', '#f5a623', '#7a4fd0', '#5aa845', '#e6492f']
const WOOD = '#5a3018', DARK = '#2a1a10', STEEL = '#a7adaf', BRASS = '#b8923f', CREAM = '#f1e6cf'
/** How far the bar stands from the wall, so there is room to work behind it. */
const BAR = { out: 1.75, half: 3, top: 1.13 }

/** Marisol's place, and yours across from it. */
export const casaBar = (bounds) => ({ x: bounds.maxX - 1.02, z: 1, stool: bounds.maxX - BAR.out - 0.98 })

/** Flat shapes on a wall you are facing: u runs to your right, y up. */
function painter(builder, atlas, point) {
  const white = atlas.uv('white')
  const lit = (o) => ({ emissive: true, ...o })
  const poly = (points, color, o) => {
    for (let i = 1; i < points.length - 1; i += 2) {
      const four = [points[0], points[i], points[i + 1], points[i + 2] || points[i + 1]]
      builder.quad(four.map(([u, y]) => point(u, y)), color, white, 1, 1, o)
    }
  }
  const stroke = (u0, y0, u1, y1, w, color, o) => {
    const l = Math.hypot(u1 - u0, y1 - y0) || 1, a = -(y1 - y0) / l * w / 2, b = (u1 - u0) / l * w / 2
    poly([[u0 - a, y0 - b], [u1 - a, y1 - b], [u1 + a, y1 + b], [u0 + a, y0 + b]], color, o)
  }
  const path = (points, w, color, o) => { for (let i = 1; i < points.length; i++) stroke(...points[i - 1], ...points[i], w, color, o) }
  return { poly, stroke, path, lit }
}
const arc = (u, y, ru, ry, from, to, n = 9) => Array.from({ length: n + 1 }, (_, i) => {
  const a = (from + (to - from) * i / n) * Math.PI / 180
  return [u + Math.cos(a) * ru, y + Math.sin(a) * ry]
})
const star = (u, y, r, inner = 0.42, turn = 90) => Array.from({ length: 10 }, (_, i) => {
  const a = (turn + i * 36) * Math.PI / 180, l = i % 2 ? r * inner : r
  return [u + Math.cos(a) * l, y + Math.sin(a) * l]
})

/** TACOS in one bent tube, a star before it and an arrow to the bar. */
function neon(set, atlas, z) {
  const wall = painter(set.emissive, atlas, (x, y) => ({ x, y, z: z + 0.05 })), pink = '#ff2d72', gold = '#ffb02e'
  const letters = [
    [[[0, 0.6], [0.42, 0.6]], [[0.21, 0.6], [0.21, 0]]],
    [[[0, 0], [0.21, 0.6], [0.42, 0]], [[0.07, 0.21], [0.35, 0.21]]],
    [arc(0.23, 0.3, 0.22, 0.3, 48, 312)],
    [arc(0.22, 0.3, 0.22, 0.3, 0, 360, 12)],
    [[...arc(0.21, 0.45, 0.18, 0.15, 25, 270, 7), ...arc(0.21, 0.15, 0.2, 0.15, 90, -155, 7).slice(1)]],
  ]
  letters.forEach((strokes, i) => {
    for (const points of strokes) wall.path(points.map(([u, y]) => [2.3 + i * 0.6 + u, 2.12 + y]), 0.05, pink, wall.lit())
  })
  const five = star(1.62, 2.44, 0.33)
  wall.path([...five, five[0]], 0.045, gold, wall.lit())
  wall.path([[2.3, 1.86], [5.1, 1.86]], 0.04, gold, wall.lit())
  wall.path([[4.92, 1.98], [5.12, 1.86], [4.92, 1.74]], 0.04, gold, wall.lit())
  set.alpha.billboard({ x: 3.5, y: 2.3, z: z + 0.03, w: 5.4, h: 2.3, color: '#d8245c', rect: atlas.uv('warm-pool'), emissive: true })
}

/** A small devil with a moustache and a good opinion of himself. */
function devil(set, atlas, x) {
  const wall = painter(set.opaque, atlas, (z, y) => ({ x, y, z })), z = 4.3, y = 2.05
  const at = (points) => points.map(([u, v]) => [z + u, y + v])
  wall.poly(at([[-0.62, -0.84], [0.62, -0.84], [0.62, 0.84], [-0.62, 0.84]]), '#d99a2b')
  const step = (n, points, color) => {
    // Each coat sits a hair in front of the last.
    const layer = painter(set.opaque, atlas, (a, b) => ({ x: x - n * 0.004, y: b, z: a }))
    layer.poly(at(points), color)
  }
  const pair = (n, points, color) => { step(n, points, color); step(n, points.map(([u, v]) => [-u, v]).reverse(), color) }
  step(1, [[-0.55, -0.77], [0.55, -0.77], [0.55, 0.77], [-0.55, 0.77]], '#1e7f86')
  step(2, star(0, 0.08, 0.6, 0.72, 90), '#f0c04a')
  pair(3, [[0.1, 0.32], [0.24, 0.24], [0.36, 0.5], [0.3, 0.66]], CREAM)
  step(4, arc(0, 0, 0.33, 0.4, 0, 330, 11), '#c22f22')
  pair(5, [[0.05, 0.07], [0.2, 0.05], [0.22, 0.14], [0.06, 0.17]], CREAM)
  pair(6, [[0.09, 0.07], [0.15, 0.065], [0.15, 0.145], [0.09, 0.15]], '#1c1210')
  pair(6, [[0.03, 0.2], [0.24, 0.27], [0.23, 0.21], [0.05, 0.16]], '#1c1210')
  pair(5, [[0, -0.1], [0.14, -0.13], [0.27, -0.05], [0.12, -0.07]], '#1c1210')
  step(5, [[-0.16, -0.18], [0, -0.23], [0.16, -0.18], [0, -0.28]], CREAM)
  step(5, [[-0.07, -0.36], [0.07, -0.36], [0, -0.58], [0, -0.58]], '#1c1210')
}

/** A lantern with fourteen points, each in two colours so the folds read. */
function starLantern(set, atlas, x, y, z, r) {
  const white = atlas.uv('white'), ways = []
  for (const a of [-1, 1]) {
    ways.push([a, 0, 0], [0, a, 0], [0, 0, a])
    for (const b of [-1, 1]) for (const c of [-1, 1]) ways.push([a * 0.577, b * 0.577, c * 0.577])
  }
  ways.forEach(([a, b, c], n) => {
    const long = Math.abs(a + b + c) === 1 && [a, b, c].filter(Boolean).length === 1 ? r : r * 0.74, wide = r * 0.24
    const up = Math.abs(b) > 0.9 ? [1, 0, 0] : [0, 1, 0]
    const s = [b * up[2] - c * up[1], c * up[0] - a * up[2], a * up[1] - b * up[0]], l = Math.hypot(...s)
    const u = s.map((v) => v / l), v = [b * u[2] - c * u[1], c * u[0] - a * u[2], a * u[1] - b * u[0]]
    const at = (along, k, m) => ({
      x: x + a * along + u[0] * k + v[0] * m, y: y + b * along + u[1] * k + v[1] * m, z: z + c * along + u[2] * k + v[2] * m,
    })
    const base = [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([k, m]) => at(r * 0.2, k * wide, m * wide)), tip = at(long, 0, 0)
    for (const [i, color] of [[1, n % 2 ? '#ffcf6b' : '#ffe2a0'], [3, n % 2 ? '#f08a2c' : '#f7a93d']]) {
      set.emissive.quad([base[i], base[(i + 1) % 4], tip, base[i - 1]], color, white, 1, 1, { emissive: true })
    }
  })
}

/** One folded tortilla with something good in it. */
function taco(k, set, atlas, x, y, z, turn) {
  const white = atlas.uv('white'), c = Math.cos(turn), s = Math.sin(turn), r = 0.075
  const at = (u, v, w) => ({ x: x + u * c - w * s, y: y + v, z: z + u * s + w * c })
  const rim = arc(0, 0, r, r * 0.92, 0, 180, 6)
  for (const side of [-1, 1]) {
    const lean = (v) => side * (0.008 + v * 0.42)
    for (let i = 0; i < 6; i += 2) {
      const four = [[0, 0], rim[i], rim[i + 1], rim[i + 2]].map(([u, v]) => at(u, v, lean(v)))
      set.opaque.quad(side > 0 ? four : four.toReversed(), '#e6c475', white)
      set.opaque.quad(side > 0 ? four.toReversed() : four, '#d9b25f', white)
    }
  }
  const rng = makeRng('taco:' + x + z)
  for (let i = 0; i < 5; i++) k.ball({ ...at(-0.045 + i * 0.022, r * 0.8, 0), r: 0.017, seg: 5, rings: 3, color: rng.pick(['#8f3318', '#8f3318', '#5b9440', CREAM, '#e2b23a']) })
}

function strings(k, set, atlas, b) {
  const white = atlas.uv('white'), left = b.minX + 0.4, span = b.maxX - b.minX - 0.8
  const hung = (z, high, dip, n, each) => {
    const at = (i) => ({ x: left + span * i / n, y: high - Math.sin(i / n * Math.PI) * dip, z })
    for (let i = 0; i < n; i++) {
      const p = at(i), q = at(i + 1), t = 0.008
      const line = [{ ...p, y: p.y - t }, { ...q, y: q.y - t }, { ...q, y: q.y + t }, { ...p, y: p.y + t }]
      set.opaque.quad(line, DARK, white); set.opaque.quad(line.toReversed(), DARK, white)
      each?.(at(i + 0.5), i)
    }
  }
  for (let line = 0; line < 4; line++) {
    hung(b.minZ + 2 + line * 2.4, 3.66, 0.42, 18, (p) => {
      k.bit({ ...p, y: p.y - 0.035, w: 0.03, h: 0.06, d: 0.03, color: DARK, faces: ['east', 'west', 'south', 'north'] })
      k.bulb({ ...p, y: p.y - 0.1, r: 0.045, sy: 1.25, seg: 6, rings: 3, color: '#ffdf9a' })
    })
  }
  // Cut paper between the lights, with a star's worth of sky through each one.
  for (const [row, z] of [[0, b.minZ + 3.2], [1, b.minZ + 8]]) {
    hung(z, 3.6, 0.3, 21, (p, i) => {
      const color = PAPER[(i * 5 + row * 2) % PAPER.length], w = 0.26, h = 0.37, tilt = Math.sin(i * 2.3) * 0.03
      const at = (u, v) => ({ x: p.x + u, y: p.y - 0.2 + v, z: z + (v < 0 ? tilt : 0) })
      const [A, B, C, D] = [at(-w, -h / 2), at(w, -h / 2), at(w, h / 2), at(-w, h / 2)], y = 0.02
      const [s, e, n, o] = [at(0, y - 0.11), at(0.11, y), at(0, y + 0.11), at(-0.11, y)]
      const parts = [[A, B, s, o], [B, C, e, s], [C, D, n, e], [D, A, o, n]]
      for (let j = 0; j < 4; j++) {
        const u = -w + j * w / 2
        parts.push([at(u, -h / 2), at(u + w / 4, -h / 2 - 0.07), at(u + w / 2, -h / 2), at(u + w / 4, -h / 2)])
      }
      for (const part of parts) { set.opaque.quad(part, color, white); set.opaque.quad(part.toReversed(), color, white) }
    })
  }
}

/** The bar: tiles on the front, everything you would want on the top. */
function bar(k, set, atlas, b, colliders) {
  const x = b.maxX - BAR.out, front = x - 0.36, wall = b.maxX - 0.4, { half, top } = BAR
  const facing = painter(set.opaque, atlas, (z, y) => ({ x: front - 0.004, y, z }))
  k.slab({ x, y: top / 2 - 0.03, z: 0, w: 0.72, h: top - 0.06, d: half * 2, color: WOOD, faces: ['east', 'north', 'south'] })
  k.slab({ x: front + 0.02, y: 0.06, z: 0, w: 0.04, h: 0.12, d: half * 2, color: DARK, faces: ['west'] })
  // Hand-painted tiles: a cream square, a coloured diamond, and now and then the tile that did not match.
  const rng = makeRng('casa-tiles'), size = 0.31, blooms = ['#1f6f8f', '#c4512b', '#1f6f8f', '#d99a2b']
  for (let row = 0; row < 3; row++) for (let i = 0; i < 19; i++) {
    const z = -half + 0.055 + (i + 0.5) * size, y = 0.13 + (row + 0.5) * size, h = size / 2 - 0.006, odd = rng.chance(0.06)
    facing.poly([[z - h, y - h], [z + h, y - h], [z + h, y + h], [z - h, y + h]], odd ? '#2f7f5b' : (i + row) % 2 ? '#efe3c8' : '#e6d6b4')
    const r = 0.105, color = odd ? CREAM : blooms[(i + row * 3) % 4]
    const over = painter(set.opaque, atlas, (u, v) => ({ x: front - 0.008, y: v, z: u }))
    over.poly([[z, y - r], [z + r, y], [z, y + r], [z - r, y]], color)
    over.poly([[z - h, y - h], [z - h + 0.05, y - h], [z - h, y - h + 0.05], [z - h, y - h + 0.05]], color)
    over.poly([[z + h, y + h], [z + h - 0.05, y + h], [z + h, y + h - 0.05], [z + h, y + h - 0.05]], color)
  }
  k.slab({ x: x - 0.02, y: top, z: 0, w: 0.94, h: 0.07, d: half * 2 + 0.12, color: '#6d3c1e', topColor: '#7c4a27' })
  k.bit({ x: front - 0.13, y: 0.22, z: 0, w: 0.035, h: 0.035, d: half * 2, color: BRASS, faces: ['west', 'up'] })
  for (const z of [-2.6, 0, 2.6]) k.bit({ x: front - 0.065, y: 0.22, z, w: 0.13, h: 0.03, d: 0.03, color: BRASS })
  colliders.push({ type: 'box', x: x - 0.02, z: 0, hx: 0.47, hz: half + 0.06, tag: 'bar' })
  // Closed at both ends, so behind the bar stays hers.
  for (const z of [-half, half]) {
    const w = wall - x - 0.36
    k.slab({ x: wall - w / 2, y: 0.5, z, w, h: 1, d: 0.07, color: WOOD, faces: ['north', 'south', 'up'] })
    colliders.push({ type: 'box', x: wall - w / 2, z, hx: w / 2, hz: 0.06, tag: 'bar' })
  }

  const y = top + 0.035
  // Three salsas, by how sorry you will be.
  for (const [i, color] of [[0, '#b3271c'], [1, '#6f9a35'], [2, '#e07b1f']]) {
    k.turned({ x: x - 0.2, y, z: -0.62 + i * 0.2, seg: 8, color: '#8c4a2f', profile: [[0.045, 0], [0.075, 0.05], [0.075, 0.062], [0.062, 0.05]] })
    k.tube({ x: x - 0.2, y: y + 0.045, z: -0.62 + i * 0.2, r: 0.062, h: 0.01, seg: 8, color })
  }
  k.turned({ x: x + 0.1, y, z: -1.35, seg: 9, color: '#2b6d86', profile: [[0.06, 0], [0.13, 0.08], [0.14, 0.1], [0.12, 0.085]] })
  for (const [u, v, w] of [[0, 0.1, 0], [0.06, 0.09, 0.03], [-0.05, 0.09, 0.05], [0.01, 0.09, -0.06], [0, 0.145, 0.01]]) k.ball({ x: x + 0.1 + u, y: y + v, z: -1.35 + w, r: 0.036, seg: 6, rings: 4, color: '#7fae3a' })
  k.bit({ x: x - 0.12, y: y + 0.07, z: -2.1, w: 0.1, h: 0.14, d: 0.15, color: STEEL })
  k.bit({ x: x - 0.175, y: y + 0.07, z: -2.1, w: 0.012, h: 0.1, d: 0.1, color: CREAM, faces: ['west'] })
  // Your plate is always ready.
  k.turned({ x: x - 0.16, y, z: 1.72, seg: 12, color: '#f3eee2', profile: [[0.08, 0], [0.17, 0.022], [0.165, 0.028], [0.06, 0.014]] })
  k.tube({ x: x - 0.16, y: y + 0.01, z: 1.72, r: 0.12, h: 0.012, seg: 10, color: '#f3eee2' })
  for (const [u, w, turn] of [[-0.05, -0.05, 1.45], [0.0, 0.02, 1.62], [0.055, 0.085, 1.5]]) taco(k, set, atlas, x - 0.16 + u, y + 0.02, 1.72 + w, turn)
  k.ball({ x: x - 0.06, y: y + 0.035, z: 1.62, r: 0.022, seg: 6, rings: 3, color: '#7fae3a' })
  // The tip jar. It has seen better Fridays and worse ones.
  k.tube({ x: x - 0.1, y: y + 0.08, z: 0.28, r: 0.055, h: 0.16, seg: 8, caps: false, color: '#b9cbc8' })
  for (const [u, w, turn] of [[0, 0, 0.4], [0.015, 0.02, 1.7], [-0.02, 0.01, 2.6]]) k.bit({ x: x - 0.1 + u, y: y + 0.12, z: 0.28 + w, w: 0.055, h: 0.13, d: 0.006, turn, color: '#6f8f5e' })
  for (const z of [-2.75, 2.7]) {
    k.tube({ x: x + 0.05, y: y + 0.05, z, r: 0.045, h: 0.1, seg: 7, color: '#a4432a' })
    k.bulb({ x: x + 0.05, y: y + 0.13, z, r: 0.022, sy: 1.8, seg: 5, rings: 3, color: '#ffc45e' })
  }
  // Stools, no two the same. The gap is where you order.
  for (const [i, z] of [-2.45, -1.55, -0.65, 2.45].entries()) {
    const seat = x - 0.92, color = [PAPER[1], PAPER[0], PAPER[2], PAPER[4]][i]
    k.turned({ x: seat, y: 0.7, z, seg: 10, color, profile: [[0.13, 0], [0.18, 0.02], [0.18, 0.055], [0, 0.07]] })
    for (let leg = 0; leg < 4; leg++) {
      const a = Math.PI / 4 + leg * Math.PI / 2
      k.bit({ x: seat + Math.cos(a) * 0.13, y: 0.35, z: z + Math.sin(a) * 0.13, w: 0.028, h: 0.7, d: 0.028, turn: a, color: '#3a2a22', faces: ['east', 'west', 'south', 'north'] })
    }
    for (const turn of [Math.PI / 4, -Math.PI / 4]) k.bit({ x: seat, y: 0.24, z, w: 0.27, h: 0.02, d: 0.02, turn, color: '#3a2a22' })
    colliders.push({ type: 'circle', x: seat, z, r: 0.19, tag: 'stool' })
  }

  // Behind her: the shelves, then three jars of something cold.
  k.slab({ x: wall - 0.18, y: 0.48, z: 0.5, w: 0.36, h: 0.96, d: 3.6, color: WOOD, topColor: '#7c4a27', faces: ['west', 'up', 'south', 'north'] })
  for (const [shelf, yy] of [[0, 1.62], [1, 2.06]]) {
    k.slab({ x: wall - 0.13, y: yy, z: 0.5, w: 0.26, h: 0.035, d: 3.5, color: DARK })
    k.glow({ x: wall - 0.02, y: yy - 0.03, z: 0.5, w: 0.02, h: 0.02, d: 3.4, color: '#ffb35c', faces: ['west', 'down'] })
    for (let i = 0; i < 13; i++) {
      const tall = rng.range(0.15, 0.22), r = rng.range(0.032, 0.045), color = rng.pick(['#7a3d14', '#a86a22', '#2f5d3a', '#c9b68a', '#244f63', '#8a2f25', '#d7d0be'])
      k.turned({ x: wall - 0.14, y: yy + 0.018, z: -1.1 + i * 0.265 + rng.range(-0.03, 0.03), seg: 6, color, profile: [[r, 0], [r, tall * 0.62], [0.013, tall * 0.8], [0.013, tall * 1.25]] })
    }
  }
  for (const [i, color] of [[0, '#a3122f'], [1, '#f0e4c9'], [2, '#7fab46']]) {
    const z = -0.92 + i * 0.4, jar = { x: wall - 0.19, y: 0.96, z, seg: 10 }
    k.turned({ ...jar, color, profile: [[0.105, 0], [0.142, 0.05], [0.142, 0.25]] })
    k.turned({ ...jar, color: '#c3d3d1', profile: [[0.143, 0.25], [0.143, 0.33], [0.11, 0.38], [0.115, 0.41]] })
    k.tube({ x: jar.x, y: 1.21, z, r: 0.138, h: 0.012, seg: 10, color })
    k.bit({ x: jar.x - 0.03, y: 1.36, z, w: 0.014, h: 0.36, d: 0.014, color: STEEL })
  }

  // The trompo. Pineapple on top, fire at its back.
  const post = { x: wall - 0.36, z: -2.32 }
  k.slab({ x: wall - 0.32, y: 0.46, z: -2.12, w: 0.64, h: 0.92, d: 1.62, color: STEEL, topColor: '#c3c8c9', faces: ['west', 'up', 'south', 'north'] })
  k.tube({ ...post, y: 0.945, r: 0.25, h: 0.03, seg: 12, color: '#c9cecf' })
  k.tube({ ...post, y: 1.4, r: 0.012, h: 0.95, seg: 5, color: '#d6dadb' })
  k.turned({ ...post, y: 0.98, seg: 11, color: '#a5421d', profile: [[0.05, 0], [0.12, 0.03], [0.165, 0.13], [0.19, 0.31], [0.175, 0.45], [0.125, 0.54], [0.06, 0.57]] })
  for (const [yy, r] of [[0.1, 0.156], [0.2, 0.181], [0.3, 0.193], [0.41, 0.184]]) k.turned({ ...post, y: 0.98 + yy, seg: 11, color: '#6b2310', profile: [[r, 0], [r + 0.004, 0.012], [r, 0.028]] })
  k.turned({ ...post, y: 1.55, seg: 8, color: '#e5ad2f', profile: [[0.055, 0], [0.088, 0.04], [0.088, 0.12], [0.05, 0.17]] })
  for (let i = 0; i < 5; i++) k.bit({ x: post.x + Math.cos(i * 1.26) * 0.03, y: 1.78, z: post.z + Math.sin(i * 1.26) * 0.03, w: 0.02, h: 0.15 - (i % 2) * 0.04, d: 0.008, turn: i * 1.26, color: '#4c7a33' })
  k.slab({ x: wall - 0.03, y: 1.36, z: post.z, w: 0.06, h: 0.86, d: 0.6, color: '#3b3f41', faces: ['west', 'up', 'south', 'north'] })
  for (let i = 0; i < 5; i++) k.glow({ x: wall - 0.065, y: 1.05 + i * 0.15, z: post.z, w: 0.02, h: 0.085, d: 0.48, color: i % 2 ? '#ff6a1c' : '#ff4a12', faces: ['west'] })
  k.slab({ x: wall - 0.32, y: 0.945, z: -1.66, w: 0.5, h: 0.03, d: 0.56, color: '#26282a' })
  for (const [u, w] of [[-0.12, -0.12], [0.1, -0.13], [-0.1, 0.12], [0.11, 0.1]]) k.tube({ x: wall - 0.32 + u, y: 0.966, z: -1.66 + w, r: 0.082, h: 0.012, seg: 9, color: '#e8cd8b' })
  k.slab({ x: wall - 0.38, y: 2.5, z: -2.12, w: 0.76, h: 0.3, d: 1.66, color: '#8d9598', faces: ['west', 'down', 'south', 'north', 'up'] })
  k.slab({ x: wall - 0.24, y: 3.2, z: -2.12, w: 0.4, h: 1.2, d: 0.5, color: '#7c8487', faces: ['west', 'south', 'north'] })
}

function booth(k, set, atlas, at, colliders) {
  const { x, z } = at
  k.slab({ x, y: 0.42, z, w: 2.0, h: 0.84, d: 0.9, color: '#c96a2c' })
  k.slab({ x, y: 0.86, z, w: 2.04, h: 0.05, d: 0.94, color: '#b8d1a9' })
  k.slab({ x, y: 0.93, z, w: 1.5, h: 0.09, d: 0.6, color: '#151517' })
  for (const dx of [-0.48, 0.48]) {
    k.tube({ x: x + dx, y: 0.99, z: z + 0.04, r: 0.19, h: 0.03, seg: 16, color: '#2a2b2f' })
    k.tube({ x: x + dx, y: 1.008, z: z + 0.04, r: 0.065, h: 0.008, seg: 10, color: dx < 0 ? '#d8481f' : '#1f8f8a' })
  }
  for (let i = 0; i < 8; i++) k.glow({ x: x - 0.14 + (i % 4) * 0.09, y: 0.985, z: z - 0.12 + Math.floor(i / 4) * 0.12, w: 0.05, h: 0.01, d: 0.05, color: i % 3 ? '#e7e4dc' : '#3d7bff' })
  // A star on the cloth, facing the room.
  const cloth = painter(set.opaque, atlas, (u, y) => ({ x: x + u, y, z: z + 0.456 }))
  const five = star(0, 0.42, 0.27)
  for (let i = 1; i < 10; i += 2) cloth.poly([[0, 0.42], five[(i + 8) % 10 | 0], five[(i + 9) % 10], five[i]], '#f2d9a0')
  colliders.push({ type: 'box', x, z, hx: 1.0, hz: 0.45, tag: 'dj-table' })
  for (const side of [-1, 1]) {
    const sx = x + side * 1.82, sz = z - 0.72
    k.slab({ x: sx, y: 0.66, z: sz, w: 0.56, h: 1.32, d: 0.46, color: '#1d1a1c', topColor: '#2d282a' })
    for (const [y, r] of [[0.38, 0.2], [0.84, 0.15], [1.14, 0.07]]) {
      const face = painter(set.opaque, atlas, (u, v) => ({ x: sx + u, y: v, z: sz + 0.236 }))
      face.poly(arc(0, y, r, r, 0, 330, 11), '#39343a')
      const cap = painter(set.opaque, atlas, (u, v) => ({ x: sx + u, y: v, z: sz + 0.24 }))
      cap.poly(arc(0, y, r * 0.42, r * 0.42, 0, 324, 9), '#8b8388')
    }
    colliders.push({ type: 'box', x: sx, z: sz, hx: 0.28, hz: 0.23, tag: 'speaker' })
  }
  // Somebody's crate, half dug.
  const cx = x - 1.42, cz = z + 0.12, rng = makeRng('casa-crate')
  k.slab({ x: cx, y: 0.17, z: cz, w: 0.42, h: 0.34, d: 0.36, color: '#a9794a', topColor: DARK })
  for (let i = 0; i < 9; i++) k.bit({ x: cx - 0.17 + i * 0.042, y: 0.31, z: cz + rng.range(-0.02, 0.02), w: 0.018, h: 0.16, d: 0.31, color: rng.pick([...PAPER, CREAM, '#2b2326']) })
  colliders.push({ type: 'box', x: cx, z: cz, hx: 0.22, hz: 0.19, tag: 'crate' })
  starLantern(set, atlas, x, 2.72, z - 0.2, 0.44)
  k.bit({ x, y: 3.4, z: z - 0.2, w: 0.012, h: 0.6, d: 0.012, color: DARK })
}

function table(k, set, atlas, x, z, color, colliders, plate) {
  k.turned({ x, y: 0.71, z, seg: 14, color, profile: [[0.4, 0], [0.43, 0.02], [0.42, 0.04], [0, 0.045]] })
  k.tube({ x, y: 0.36, z, r: 0.035, h: 0.7, seg: 6, caps: false, color: '#3a2a22' })
  k.turned({ x, y: 0, z, seg: 10, color: '#3a2a22', profile: [[0.23, 0.02], [0.22, 0.04], [0.035, 0.07]] })
  colliders.push({ type: 'circle', x, z, r: 0.44, tag: 'table' })
  k.tube({ x: x + 0.08, y: 0.8, z: z - 0.12, r: 0.04, h: 0.09, seg: 7, color: '#b23a2c' })
  k.bulb({ x: x + 0.08, y: 0.87, z: z - 0.12, r: 0.02, sy: 1.7, seg: 5, rings: 3, color: '#ffc45e' })
  if (plate) {
    k.turned({ x: x - 0.12, y: 0.755, z: z + 0.1, seg: 12, color: '#f3eee2', profile: [[0.07, 0], [0.14, 0.018], [0.135, 0.024], [0, 0.012]] })
    taco(k, set, atlas, x - 0.12, 0.775, z + 0.1, 0.5)
  }
  k.turned({ x: x + 0.17, y: 0.755, z: z + 0.16, seg: 8, color: plate ? '#a3122f' : '#7fab46', profile: [[0.03, 0], [0.04, 0.11], [0.036, 0.11], [0, 0.1]] })
  for (const [u, w, tint] of [[0.1, 0.72, PAPER[2]], [-0.16, -0.72, PAPER[0]]]) {
    k.turned({ x: x + u, y: 0.43, z: z + w, seg: 9, color: tint, profile: [[0.12, 0], [0.17, 0.015], [0.17, 0.045], [0, 0.055]] })
    k.tube({ x: x + u, y: 0.22, z: z + w, r: 0.1, rTop: 0.12, h: 0.43, seg: 6, caps: false, color: tint })
    colliders.push({ type: 'circle', x: x + u, z: z + w, r: 0.18, tag: 'stool' })
  }
}

/** Agave: a pot and a rosette of pointed leaves. */
function agave(k, set, atlas, x, z, size, colliders) {
  const white = atlas.uv('white'), pot = 0.42 * size
  k.turned({ x, y: 0, z, seg: 10, color: '#a5532f', profile: [[0.17 * size, 0], [0.26 * size, pot * 0.86], [0.29 * size, pot * 0.86], [0.29 * size, pot], [0.24 * size, pot], [0, pot * 0.93]] })
  for (let i = 0; i < 15; i++) {
    const a = i * 2.4, up = 0.42 + (i / 15) * 0.95, long = size * (0.62 - i * 0.012), w = 0.062 * size
    const c = Math.cos(a), s = Math.sin(a), lift = Math.sin(up), out = Math.cos(up)
    const at = (t, side) => ({
      x: x + c * out * long * t - s * w * side, y: pot * 0.95 + lift * long * t - (1 - out) * 0, z: z + s * out * long * t + c * w * side,
    })
    const leaf = [at(0.02, -0.7), at(0.02, 0.7), at(0.55, 1), at(1, 0)], other = [at(0.02, -0.7), at(0.55, 1), at(1, 0), at(0.55, -1)]
    for (const [part, color] of [[leaf, i % 3 ? '#4d7d5c' : '#5c8d67'], [other, i % 3 ? '#47755a' : '#558563']]) { set.opaque.quad(part, color, white); set.opaque.quad(part.toReversed(), color, white) }
  }
  colliders.push({ type: 'circle', x, z, r: 0.3 * size, tag: 'plant' })
}

export function furnishCasa(set, atlas, colliders, spec) {
  const b = spec.bounds, k = tools(set, atlas, undefined, 0, { fine: set.opaque })
  strings(k, set, atlas, b)
  neon(set, atlas, b.minZ + 0.4)
  bar(k, set, atlas, b, colliders)
  booth(k, set, atlas, spec.booth || { x: 0, z: b.minZ + 2.4 }, colliders)
  devil(set, atlas, b.maxX - 0.42)
  table(k, set, atlas, b.minX + 1.35, -1.5, PAPER[1], colliders, true)
  table(k, set, atlas, b.minX + 1.35, 1.9, '#d99a2b', colliders, false)
  agave(k, set, atlas, b.minX + 1, b.minZ + 1, 1.25, colliders)
  agave(k, set, atlas, b.minX + 1, b.maxZ - 1, 1.05, colliders)
  agave(k, set, atlas, b.maxX - 0.95, b.minZ + 1, 1.05, colliders)
  for (const [x, z, w, d, color] of [[0, 0.4, 9, 7, '#a05a24'], [5, 1, 3.4, 6, '#a05a24'], [0, -4.4, 4.4, 2.6, '#a86d2a']]) {
    set.alpha.plane({ x, y: 0.035, z, w, d, rect: atlas.uv('warm-pool'), color, emissive: true })
  }
}
