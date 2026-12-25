/**
 * The streets round the stadium, dressed for a game. Brooklyn Regulars play here
 * on Saturdays: arches and banners all the way round the ground, a gate with a
 * name on it, a striped walk up from Bergen St, a pub with its tables out, a
 * painted five-a-side court, and the lot across Clinton where people cook.
 *
 * Every position is here, in the city's own metres. What is painted hangs from
 * the same numbers (grounds-paint.js); tools/grounds.test.mjs checks that the
 * gate, the shootout, the stalls and the streets all stay open.
 */
import { makeRng } from '../engine/state.js'
import { buildStore, groundKit } from './grounds.js'
import { emitProp } from './props.js'

export const CLUB = { teal: '#1f6b68', deep: '#12403f', gold: '#e6a63a', cream: '#f2e7cf' }
/** The ring world.js builds: 22 stands, one of them facing due north. */
export const RING = { x: -420, z: 230, r: 108, sides: 22, wall: 22, top: 25.2 }
const turn = i => i / RING.sides * Math.PI * 2
/** The middle of each stand's outer wall, and which way it looks. */
export const standAt = (i, out = 0) => {
  const a = turn(i + 0.5), q = RING.r + out
  return { x: RING.x + Math.cos(a) * q, z: RING.z + Math.sin(a) * q, yaw: a - Math.PI / 2, a }
}
/** The buttresses between them. */
export const ribAt = (i, out = 0) => { const a = turn(i), q = RING.r + 0.6 + out; return { x: RING.x + Math.cos(a) * q, z: RING.z + Math.sin(a) * q, yaw: a - Math.PI / 2, a } }

export const GATE = { x: -420, z: 121.4, half: 7.4, tower: 3.2, height: 27.5 }
/** What fills the gate, and what is where in the picture painted on it, in pixels of its 960 x 716. */
export const DOORS = { w: 14.2, h: 10.6, y: 5.4 }
export const VIEW = { w: 960, h: 716, x0: 300, x1: 660, sky: 120, stand: 330, board: 492, grass: 516, floor: 606 }
/** The walk up to it from the crossing at Henry St. */
export const WALK = { x0: -433, x1: -407, z0: 29.6, z1: 121 }
export const PUB = { lot: 'bowl-6', x: -445.72, z: 58.26, w: 21.4, d: 19, floors: 3, floor: 3.5, brick: 'brick-red', tint: '#f0d8c8', doors: 0, trim: '#e8d6b4' }
export const GARDEN = { x0: -458, x1: -435.5, z0: 31, z1: 47.4 }
export const SOCIAL = { lot: 'bowl-5', x: -498.7, z: 96.68, w: 21.9, d: 18.6, floors: 3, floor: 3.6, brick: 'brick-brown', tint: '#ffeedd', doors: 0, trim: '#cdb792' }
export const COURT = { x: -289, z: 61, w: 26, d: 40 }
/** People have been here since ten. */
export const TAILGATE = { x0: -248, x1: -194, z0: 34, z1: 146 }
export const COACH = { x: -201.5, z: 92, long: 11.4, wide: 2.6 }

const post = (k, x, z, h, color = '#dfd8c6') => { k.tube({ x, y: h / 2, z, r: 0.07, rTop: 0.05, h, seg: 6, color }); k.post('flagpole', x, z, 0.12, h) }

function ground(k) {
  const { deep, gold, teal, cream } = CLUB, b = k.set.opaque
  for (let i = 0; i < RING.sides; i++) {
    const rib = ribAt(i)
    // Concrete buttress, tapering in club gold at the head.
    b.box({ x: rib.x, y: 12.6, z: rib.z, w: 5, h: 25.2, d: 3.2, ry: rib.yaw, color: '#d6cbb6', rect: k.atlas.uv('white'), faces: ['east', 'west', 'south', 'north'] })
    b.box({ x: rib.x, y: 25.7, z: rib.z, w: 5.4, h: 1, d: 3.6, ry: rib.yaw, color: gold, rect: k.white })
    b.box({ x: rib.x, y: 0.7, z: rib.z, w: 5.4, h: 1.4, d: 3.6, ry: rib.yaw, color: '#a99e8b', rect: k.white, faces: ['east', 'west', 'south', 'north', 'up'] })
    k.solid('stadium', rib.x, rib.z, 2.7, 1.8, 26.2, rib.yaw)
    const side = standAt(i, 0.06), n = { x: Math.cos(side.a), z: Math.sin(side.a) }
    const band = (y, h, out, color) => b.box({ x: side.x + n.x * out / 2, y, z: side.z + n.z * out / 2, w: 26, h, d: out, ry: side.yaw, color, rect: k.white })
    band(11.3, 0.7, 0.5, cream); band(21.4, 1.2, 0.7, teal); band(0.6, 1.2, 0.35, '#a99e8b')
    // The roof leans out over the street all the way round.
    const out = 3.4, p = (u, y, v) => ({ x: side.x + u * Math.cos(side.yaw) + n.x * v, y, z: side.z + u * Math.sin(side.yaw) + n.z * v })
    b.quad([p(-15.4, 25.6, out), p(15.4, 25.6, out), p(13, 27.6, -9), p(-13, 27.6, -9)], teal, k.white)
    b.quad([p(15.4, 25.2, out), p(-15.4, 25.2, out), p(-13, 25.2, -1), p(13, 25.2, -1)], '#c8bda8', k.white)
    b.quad([p(-15.4, 25.2, out), p(15.4, 25.2, out), p(15.4, 25.6, out), p(-15.4, 25.6, out)], gold, k.white)
    // Lamps on the wall, one each side of the middle, washing the arches.
    for (const u of [-6.5, 6.5]) {
      const at = p(u, 10.4, 0.5)
      k.set.emissive.box({ ...at, w: 0.7, h: 0.24, d: 0.3, ry: side.yaw, color: '#ffe3ae', rect: k.white, emissive: true })
    }
  }
}

function gate(k) {
  const { x, z, half, tower, height } = GATE, { teal, gold, cream, deep } = CLUB, b = k.slab, face = z - 2.8
  for (const s of [-1, 1]) {
    b({ x: x + s * (half + tower), y: height / 2, z: z - 0.6, w: tower * 2, h: height, d: 5.6, color: '#e2d7c0' })
    b({ x: x + s * (half + tower), y: height + 0.5, z: z - 0.6, w: tower * 2 + 0.8, h: 1, d: 6.4, color: gold })
    b({ x: x + s * (half + tower), y: 1, z: z - 0.6, w: tower * 2 + 0.4, h: 2, d: 6, color: deep })
    for (const y of [9, 13.5, 18, 22.5]) b({ x: x + s * (half + tower), y, z: face - 0.62, w: tower * 2 + 0.14, h: 0.3, d: 0.16, color: teal })
    k.solid('stadium-gate', x + s * (half + tower), z - 0.6, tower + 0.2, 3, height)
    // A lantern on each, lit on match nights.
    k.glow({ x: x + s * (half + tower), y: height + 2.1, z: z - 0.6, w: 1.6, h: 2.2, d: 1.6, color: '#ffe2a0' })
    b({ x: x + s * (half + tower), y: height + 3.4, z: z - 0.6, w: 2.2, h: 0.4, d: 2.2, color: deep })
  }
  // The beam with the name on it, and the arch under it.
  b({ x, y: 14.6, z: z - 0.4, w: half * 2, h: 5.2, d: 4.4, color: deep }); b({ x, y: 17.5, z: z - 0.5, w: half * 2 + 0.2, h: 0.6, d: 5, color: gold })
  b({ x, y: 11.7, z: z - 0.5, w: half * 2 + 0.2, h: 0.5, d: 5, color: gold })
  // The light behind the picture on the doors: floodlit sky and tunnel lamps, green where the grass is, and something frying.
  const px = DOORS.h / VIEW.h
  k.glow({ x, y: DOORS.y, z: z + 0.35, w: DOORS.w, h: DOORS.h, d: 0.1, color: '#d3e4e6', faces: ['north'] })
  k.glow({ x: x + DOORS.w * 0.34, y: 3.2, z: z + 0.33, w: 3.4, h: 4, d: 0.1, color: '#f2b45c', faces: ['north'] })
  k.glow({ x, y: DOORS.y + DOORS.h / 2 - (VIEW.grass + VIEW.floor) / 2 * px, z: z + 0.33, w: (VIEW.x1 - VIEW.x0) * px + 0.1, h: (VIEW.floor - VIEW.grass) * px, d: 0.1, color: '#5fae52', faces: ['north'] })
  for (let i = 0; i < 5; i++) b({ x: x - 5.6 + i * 2.8, y: 5.6, z: z + 0.2, w: 0.3, h: 11.2, d: 0.3, color: deep })
  for (let i = 0; i < 4; i++) k.bit({ x: x - 4.2 + i * 2.8, y: 1.05, z: z - 0.1, w: 2, h: 0.1, d: 0.1, color: '#b9c0bd' })
  k.lamp({ x, y: 9.6, z: z - 5, color: '#ffd592', power: 26, distance: 30 })
}

function walk(k, props, rng) {
  const { x0, x1, z0, z1 } = WALK, mid = (x0 + x1) / 2, { teal, gold, cream } = CLUB
  // Paving for everybody else, then the stripes: teal, cream, gold, up to the gate.
  k.lay('sidewalk', { x0: -468, x1: -372, z0, z1: z1 + 3 }, { color: '#eadfca', span: 24, holes: [{ x0: PUB.x - PUB.w / 2, x1: PUB.x + PUB.w / 2, z0: PUB.z - PUB.d / 2, z1: PUB.z + PUB.d / 2 }] })
  for (let i = 0; i < 15; i++) {
    const z = z0 + 2 + i * 6, color = [teal, cream, gold][i % 3]
    // Chevrons, so your eye goes where your feet should.
    k.patch([[mid - 11, z + 3], [mid, z], [mid, z + 2.6], [mid - 11, z + 5.6]], color); k.patch([[mid, z], [mid + 11, z + 3], [mid + 11, z + 5.6], [mid, z + 2.6]], color)
  }
  for (let i = 0; i < 6; i++) for (const x of [x0 + 0.8, x1 - 0.8]) post(k, x, z0 + 8 + i * 13, 9.2)
  // Trees in their own beds, a seat round each.
  for (const [x, z] of [[-399, 40], [-399, 56], [-399, 72], [-399, 88], [-384, 48], [-384, 64], [-384, 80], [-441, 78], [-441, 94], [-456, 86], [-456, 102]]) {
    k.block('planter-bed', { x, z, w: 3, h: 0.46, d: 3, color: '#b6aa94', topColor: '#5a4a35' }); k.tree(x, z)
  }
  // Scarves, shirts, and a van that sells tea.
  for (const [x, z, tent] of [[-389.5, 100, teal], [-383, 100, gold], [-376.5, 100, teal], [-464, 114, gold]]) stall(k, x, z, tent, rng)
  for (const [x, z] of [[-402, 47], [-402, 63], [-402, 79], [-438, 86]]) { const c = emitProp(k.set, k.atlas, props, 'bench', x, 0, z, x > mid ? Math.PI / 2 : -Math.PI / 2, rng); if (c) k.solids.push(c) }
}

function stall(k, x, z, color, rng) {
  const { cream } = CLUB
  for (const u of [-1, 1]) for (const v of [-1, 1]) k.bit({ x: x + u * 1.9, y: 1.15, z: z + v * 1.2, w: 0.07, h: 2.3, d: 0.07, color: '#59666a' })
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) k.tilted({ x: x - 1.75 + i * 0.7, y: 2.62, z: z + s * 0.7, w: 0.7, h: 0.05, d: 1.62, tilt: s * 0.4, color: i % 2 ? cream : color })
  k.slab({ x, y: 0.46, z: z - 0.7, w: 3.5, h: 0.92, d: 0.8, color })
  for (let i = 0; i < 7; i++) k.bit({ x: x - 1.5 + i * 0.5, y: 1.0, z: z - 0.7, w: 0.4, h: 0.14, d: 0.56, color: rng.pick([CLUB.teal, CLUB.gold, CLUB.cream, CLUB.deep]) })
  // Scarves over the rail, two colors each.
  k.bit({ x, y: 2.05, z: z + 1.1, w: 3.8, h: 0.05, d: 0.05, color: '#59666a' })
  for (let i = 0; i < 9; i++) for (const [j, c] of [CLUB.teal, CLUB.gold, CLUB.teal].entries()) k.bit({ x: x - 1.6 + i * 0.4, y: 1.86 - j * 0.34, z: z + 1.1, w: 0.24, h: 0.34, d: 0.05, color: i % 3 === 2 ? [CLUB.cream, CLUB.teal, CLUB.cream][j] : c })
  k.solid('market-stall', x, z, 1.95, 1.3, 2.4)
}

function pub(k, props, rng) {
  buildStore(k, PUB)
  const { x, z, w, d } = PUB, { x0, x1, z0, z1 } = GARDEN, green = '#173f38', gold = CLUB.gold, front = z - d / 2
  // A dark green front on the two sides the street sees, the windows lit from inside.
  for (const [cx, cz, long, yaw, n] of [[x, front, w, 0, [0, -1]], [x + w / 2, z, d, Math.PI / 2, [1, 0]]]) {
    const at = (u, y, out) => ({ x: cx + (yaw ? 0 : u) + n[0] * out, y, z: cz + (yaw ? u : 0) + n[1] * out })
    k.slab({ ...at(0, 1.75, 0.16), w: yaw ? 0.34 : long + 0.5, h: 3.5, d: yaw ? long + 0.5 : 0.34, color: green })
    k.slab({ ...at(0, 3.62, 0.34), w: yaw ? 0.6 : long + 0.9, h: 0.9, d: yaw ? long + 0.9 : 0.6, color: '#0f2d28' })
    k.slab({ ...at(0, 4.1, 0.4), w: yaw ? 0.8 : long + 1.1, h: 0.12, d: yaw ? long + 1.1 : 0.8, color: gold })
    const count = yaw ? 4 : 5
    for (let i = 0; i < count; i++) {
      const u = (i - (count - 1) / 2) * (long / count), isDoor = !yaw && i === 2, h = isDoor ? 2.5 : 1.75, y = isDoor ? 1.35 : 1.85, wide = isDoor ? 1.5 : 2.7
      k.slab({ ...at(u, y, 0.36), w: yaw ? 0.08 : wide + 0.24, h: h + 0.24, d: yaw ? wide + 0.24 : 0.08, color: '#c9a55e' })
      k.glow({ ...at(u, y, 0.42), w: yaw ? 0.05 : wide, h, d: yaw ? wide : 0.05, color: isDoor ? '#e8a95a' : '#ffcf86' })
      for (const v of [-0.33, 0, 0.33]) k.bit({ ...at(u + v * wide, y, 0.46), w: yaw ? 0.05 : 0.07, h, d: yaw ? 0.07 : 0.05, color: green })
      k.bit({ ...at(u, y + h * 0.18, 0.46), w: yaw ? 0.05 : wide, h: 0.07, d: yaw ? wide : 0.05, color: green })
      if (!isDoor) { k.bit({ ...at(u, 0.98, 0.62), w: yaw ? 0.4 : 2.5, h: 0.26, d: yaw ? 2.5 : 0.4, color: '#6b4a32' }); for (let j = 0; j < 5; j++) k.ball({ ...at(u - 1 + j * 0.5, 1.18, 0.62), r: 0.17, seg: 5, rings: 3, color: rng.pick(['#dd5a45', '#efc046', '#f6efe0', '#4c6b41', '#4c6b41']) }) }
    }
  }
  // The sign that hangs out, so you find it from Bergen.
  k.bit({ x: x + w / 2 + 0.9, y: 6.7, z: front + 0.2, w: 1.7, h: 0.09, d: 0.09, color: '#23292b' })
  k.lamp({ x, y: 2.7, z: front - 2.4, color: '#ffc87c', power: 16, distance: 18 }); k.lamp({ x: x + w / 2 + 2.2, y: 2.7, z, color: '#ffc87c', power: 12, distance: 14 })
  // Tables out front, a hedge round them, bulbs over all of it.
  k.lay('cobble', { x0, x1, z0, z1 }, { color: '#cbb8a2', span: 12, y: 0.027 })
  for (const [i, [tx, tz]] of [[-454, 35.4], [-449, 41.6], [-443.6, 35.2], [-438.6, 41.4], [-454.4, 43.4]].entries()) k.table(tx, tz, i * 0.12 - 0.2, { cloth: i % 2 ? undefined : [CLUB.teal, CLUB.cream] })
  for (const [hx, hz, hw, hd] of [[(x0 - 0.4), (z0 + z1) / 2, 0.9, z1 - z0], [-453, z0 - 0.1, 9, 0.8], [-440, z0 - 0.1, 8, 0.8]]) {
    k.block('planter-bed', { x: hx, z: hz, w: hw, h: 0.55, d: hd, color: '#6b4a32', topColor: '#4c3a28' })
    const long = Math.max(hw, hd), n = Math.floor(long / 0.95)
    for (let i = 0; i < n; i++) { const u = (i - (n - 1) / 2) * 0.95; k.ball({ x: hx + (hw > hd ? u : 0), y: 0.86, z: hz + (hw > hd ? 0 : u), r: 0.55, sy: 0.85, seg: 6, rings: 4, color: i % 3 ? '#4c7a46' : '#5f9150' }) }
  }
  for (const px of [-457, -443.8, -436.2]) post(k, px, z0 + 0.9, 4.6, '#39474a')
  for (const px of [-457, -443.8, -436.2]) k.bulbs({ x: px, y: 4.5, z: z0 + 0.9 }, { x: px + 1, y: 5.2, z: front - 0.3 }, { count: 11, colors: ['#ffe2a6', '#ffc46a'] })
  for (const [a, c] of [[-457, -443.8], [-443.8, -436.2]]) k.bulbs({ x: a, y: 4.5, z: z0 + 0.9 }, { x: c, y: 4.5, z: z0 + 0.9 }, { count: 8, colors: ['#ffe2a6', '#8fd6c6'] })
}

/** The supporters' own place, paid for with raffles. Its end wall is the famous save. */
function social(k) {
  buildStore(k, SOCIAL)
  const { x, z, w, d } = SOCIAL, front = z - d / 2
  k.lay('sidewalk', { x0: -516, x1: -481, z0: 72, z1: 87.4 }, { color: '#eadfca', span: 9 })
  k.lay('grass', { x0: -549, x1: -468.4, z0: 30, z1: 71.6 }, { span: 9 })
  for (const s of [-1, 1]) for (let i = 0; i < 2; i++) { k.block('planter-bed', { x: x + s * (5 + i * 4), z: front - 2, w: 2.6, h: 0.5, d: 1, color: '#6b4a32', topColor: '#4c3a28' }); for (let j = 0; j < 4; j++) k.ball({ x: x + s * (5 + i * 4) - 0.9 + j * 0.6, y: 0.68, z: front - 2, r: 0.28, seg: 5, rings: 3, color: ['#dd5a45', '#efc046', '#5f9150', '#f6efe0'][(i + j) % 4] }) }
}

/** Five a side, painted by whoever was around that weekend. */
function court(k) {
  const { x, z, w, d } = COURT, hw = w / 2, hd = d / 2, { teal, gold, cream } = CLUB, line = (a, b, c, e) => k.stripe(x + a, z + b, x + c, z + e, 0.11, cream, 0.046)
  k.lay('sidewalk', { x0: x - hw - 1.4, x1: x + hw + 1.4, z0: z - hd - 1.4, z1: z + hd + 1.4 }, { color: '#dcd2be', span: 15 })
  k.patch([[x - hw, z - hd], [x + hw, z - hd], [x + hw, z + hd], [x - hw, z + hd]], '#2a7f78', 0.03)
  // Big shapes under the lines: a sun, a wave, somebody's initials that are not initials.
  k.arc(x, z, 7.4, 3.6, gold, { y: 0.036 }); k.arc(x, z, 2.7, 5.4, '#d9583c', { y: 0.036, seg: 20 })
  for (const s of [-1, 1]) { k.arc(x + s * hw, z + s * hd, 11, 3, '#d9583c', { from: s > 0 ? Math.PI : 0, to: s > 0 ? Math.PI * 1.5 : Math.PI / 2, y: 0.035, seg: 12 }); k.arc(x + s * hw, z + s * hd, 6.6, 3, '#8fd0c4', { from: s > 0 ? Math.PI : 0, to: s > 0 ? Math.PI * 1.5 : Math.PI / 2, y: 0.035, seg: 10 }) }
  line(-hw, -hd, hw, -hd); line(-hw, hd, hw, hd); line(-hw, -hd, -hw, hd); line(hw, -hd, hw, hd); line(-hw, 0, hw, 0); k.arc(x, z, 3, 0.11, cream, { y: 0.046 })
  for (const s of [-1, 1]) {
    k.arc(x, z + s * hd, 5, 0.11, cream, { from: s > 0 ? Math.PI : 0, to: s > 0 ? Math.PI * 2 : Math.PI, y: 0.046, seg: 16 })
    const gz = z + s * (hd - 0.1)
    for (const p of [-1, 1]) k.slab({ x: x + p * 1.8, y: 1, z: gz, w: 0.12, h: 2, d: 0.12, color: '#f4f1e6' })
    k.slab({ x, y: 2, z: gz, w: 3.72, h: 0.12, d: 0.12, color: '#f4f1e6' })
  }
  const X = [x - hw - 1, x + hw + 1], Z = [z - hd - 1, z + hd + 1]
  k.fence(X[0], Z[0], X[1], Z[0], { height: 3.6, color: '#2b5f5c' }); k.fence(X[0], Z[1], X[1], Z[1], { height: 3.6, color: '#2b5f5c' }); k.fence(X[1], Z[0], X[1], Z[1], { height: 3.6, color: '#2b5f5c' })
  k.fence(X[0], Z[0], X[0], z - 3, { height: 3.6, color: '#2b5f5c' }); k.fence(X[0], z + 3, X[0], Z[1], { height: 3.6, color: '#2b5f5c' })
  for (const cx of X) for (const cz of Z) { k.tube({ x: cx, y: 4.4, z: cz, r: 0.12, h: 8.8, seg: 6, color: '#2b5f5c' }); k.bit({ x: cx, y: 8.8, z: cz, w: 1.6, h: 0.5, d: 0.4, color: '#23302f' }); k.glow({ x: cx + (cx < x ? 0.1 : -0.1), y: 8.6, z: cz, w: 1.4, h: 0.12, d: 0.36, color: '#fff2cc' }) }
  k.lamp({ x, y: 6, z, color: '#fff0c8', power: 24, distance: 30 })
}

function tailgate(k, props, rng) {
  const { x0, x1, z0, z1 } = TAILGATE
  for (const z of [44, 76, 108]) { k.bays({ x: x0 + 6, z, count: 10, side: 1 }); k.bays({ x: x0 + 6, z: z + 10.6, count: 10, side: -1 }) }
  k.lay('grass', { x0: x0, x1, z0: 130, z1 }, { span: 9 })
  for (const [x, z] of [[-243, 138], [-229, 136], [-214, 139], [-200, 137], [-196, 40], [-196, 60], [-196, 120]]) k.tree(x, z)
  // Five crews, five tents, five opinions about charcoal.
  for (const [x, z, color] of [[-236.8, 47, CLUB.teal], [-222.2, 79.4, CLUB.gold], [-233.9, 112, '#c4453a'], [-216.6, 51.6, '#c4453a'], [-219.4, 114.6, CLUB.teal]]) crew(k, x, z, color, rng)
  crest(k)
  coach(k)
}

/** The club's badge, as big as a coach, done with a line marker one Friday night. */
export const CREST = { x: -231, z: 65.2, r: 7.4 }
function crest(k) {
  const { x, z, r } = CREST, { teal, gold, cream } = CLUB, up = 0.037
  k.arc(x, z, r / 2, r, teal, { seg: 26 }); k.arc(x, z, r, 0.5, gold, { seg: 26, y: up }); k.arc(x, z, r - 0.9, 0.16, cream, { seg: 26, y: up })
  // A drum, two sticks and a star for the one cup.
  for (const s of [-1, 1]) k.stripe(x - s * 4, z - 3.6, x + s * 2.6, z + 1.2, 0.42, cream, up)
  k.patch([[x - 3.2, z], [x + 3.2, z], [x + 2.9, z + 3.4], [x - 2.9, z + 3.4]], cream, 0.038); k.patch([[x - 3.4, z - 0.5], [x + 3.4, z - 0.5], [x + 3.3, z + 0.4], [x - 3.3, z + 0.4]], gold, 0.039)
  for (let i = 0; i < 5; i++) k.stripe(x - 2.6 + i * 1.3, i % 2 ? z + 0.5 : z + 3.2, x - 1.3 + i * 1.3 - (i === 4 ? 0.1 : 0), i % 2 ? z + 3.2 : z + 0.5, 0.16, teal, 0.039)
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 - Math.PI / 2, at = (q, w) => [x + Math.cos(q) * w, z - 4.6 + Math.sin(q) * w]; k.patch([at(a, 1.5), at(a + 0.63, 0.58), [x, z - 4.6], at(a - 0.63, 0.58)], gold, up) }
}

function crew(k, x, z, color, rng) {
  for (const u of [-1, 1]) for (const v of [-1, 1]) k.bit({ x: x + u * 1.45, y: 1.15, z: z + v * 1.45, w: 0.07, h: 2.3, d: 0.07, color: '#7d878a' })
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4, p = q => ({ x: x + Math.cos(q) * 2.35, y: 2.3, z: z + Math.sin(q) * 2.35 }), top = { x, y: 3.2, z }
    k.set.opaque.quad([p(a + Math.PI / 2), p(a), top, { ...top, x: x + 1e-4 }], i % 2 ? CLUB.cream : color, k.white); k.set.opaque.quad([p(a), p(a + Math.PI / 2), top, { ...top, x: x + 1e-4 }], i % 2 ? '#cfc4ab' : color, k.white)
  }
  k.slab({ x, y: 0.74, z, w: 1.9, h: 0.05, d: 0.75, color: '#e9e1cd' }); for (const u of [-0.8, 0.8]) k.bit({ x: x + u, y: 0.36, z, w: 0.06, h: 0.72, d: 0.6, color: '#7d878a' })
  for (let i = 0; i < 6; i++) k.tube({ x: x - 0.7 + i * 0.28, y: 0.86, z: z + rng.range(-0.2, 0.2), r: 0.05, h: 0.18, seg: 6, color: rng.pick(['#d9583c', '#e6a63a', '#2f7d74', '#f2e7cf']) })
  // Grill, lid up.
  const gx = x + 3
  k.turned({ x: gx, y: 0.86, z: z + 0.4, seg: 10, color: '#24292b', profile: [[0.12, -0.24], [0.34, -0.08], [0.38, 0.06]] }); k.mat({ x: gx, y: 0.9, z: z + 0.4, w: 0.5, d: 0.5, color: '#c8502f' })
  for (const a of [0, 2.1, 4.2]) k.bit({ x: gx + Math.cos(a) * 0.22, y: 0.32, z: z + 0.4 + Math.sin(a) * 0.22, w: 0.04, h: 0.64, d: 0.04, color: '#4a5254' })
  k.turned({ x: gx + 0.35, y: 1.12, z: z + 0.4, seg: 10, sz: 1, color: '#24292b', profile: [[0.38, -0.02], [0.3, 0.16], [0, 0.24]] })
  // Cooler, and chairs with cup holders.
  k.slab({ x: x - 2.4, y: 0.26, z: z - 0.8, w: 0.9, h: 0.5, d: 0.5, color: '#c4453a' }); k.slab({ x: x - 2.4, y: 0.54, z: z - 0.8, w: 0.94, h: 0.1, d: 0.54, color: '#f2efe6' })
  for (const [u, v, c] of [[-2.2, 1, color], [-1, 2.1, CLUB.cream], [0.6, 2.3, color]]) { k.bit({ x: x + u, y: 0.42, z: z + v, w: 0.56, h: 0.05, d: 0.52, color: c }); k.bit({ x: x + u, y: 0.74, z: z + v + 0.26, w: 0.56, h: 0.62, d: 0.05, color: c }); for (const e of [-1, 1]) k.bit({ x: x + u + e * 0.28, y: 0.3, z: z + v, w: 0.04, h: 0.6, d: 0.5, color: '#4a5254' }) }
  k.solid('tailgate', x, z, 1.55, 1.55, 2.3); k.post('grill', gx, z + 0.4, 0.45, 1.2)
}

/** The supporters' coach. It was a school bus, and it has never been on time. */
function coach(k) {
  const { x, z, long, wide } = COACH, { teal, gold, cream } = CLUB, b = k.slab
  b({ x, y: 1.75, z: z + 0.7, w: wide, h: 2.3, d: long - 1.4, color: teal }); b({ x, y: 1.35, z: z - long / 2 + 0.75, w: wide - 0.2, h: 1.5, d: 1.5, color: teal })
  b({ x, y: 1.05, z: z + 0.7, w: wide + 0.05, h: 0.4, d: long - 1.36, color: gold }); b({ x, y: 2.95, z: z + 0.7, w: wide - 0.16, h: 0.16, d: long - 1.6, color: cream })
  b({ x, y: 0.62, z, w: wide - 0.1, h: 0.24, d: long + 0.1, color: '#262b2d' })
  for (const s of [-1, 1]) {
    for (let i = 0; i < 8; i++) k.bit({ x: x + s * (wide / 2 + 0.01), y: 2.2, z: z - 3.2 + i * 1.2, w: 0.05, h: 0.72, d: 0.94, color: '#2b4148' })
    for (const v of [-3.7, 3.4]) k.wheel({ x: x + s * (wide / 2 - 0.12), y: 0.5, z: z + v, r: 0.5, along: true })
    k.glow({ x: x + s * 0.85, y: 1.3, z: z - long / 2 - 0.01, w: 0.32, h: 0.32, d: 0.05, color: '#ffe7b0' })
  }
  k.bit({ x, y: 2.3, z: z - long / 2 + 1.47, w: wide - 0.4, h: 0.9, d: 0.05, color: '#2b4148' })
  k.ground({ x, y: 0.045, z, w: wide + 1.6, d: long + 1 })
  k.solid('coach', x, z, wide / 2, long / 2, 3)
}

/** Grass where there was only dust, with trees down both sides of Hicks all the way to the lookout. */
function greens(k, props, rng) {
  k.lay('grass', { x0: -550.6, x1: -540, z0: 72, z1: 300 }, { span: 9 }); k.lay('grass', { x0: -582, x1: -569.4, z0: 30, z1: 300 }, { span: 9 })
  k.lay('grass', { x0: -550, x1: -409.6, z0: -58, z1: 10 }, { span: 9 }); k.lay('grass', { x0: -390.4, x1: -270, z0: -58, z1: -12 }, { span: 9 })
  k.lay('grass', { x0: -505, x1: -270, z0: 352, z1: 398 }, { span: 9 }); k.lay('sidewalk', { x0: -505, x1: -270, z0: 347.4, z1: 352 }, { span: 12, color: '#f2e8d6' })
  // A path across the green from Hicks to Henry, and the kids' pitch beside it.
  k.lay('sidewalk', { x0: -550, x1: -409.6, z0: -3.4, z1: 0 }, { span: 12, y: 0.028, color: '#f2e8d6' })
  const kids = { x: -330, z: -37, w: 44, d: 28 }, l = (a, b, c, e) => k.stripe(kids.x + a, kids.z + b, kids.x + c, kids.z + e, 0.12, '#f3ecd9')
  l(-22, -14, 22, -14); l(-22, 14, 22, 14); l(-22, -14, -22, 14); l(22, -14, 22, 14); l(0, -14, 0, 14); k.arc(kids.x, kids.z, 5, 0.12, '#f3ecd9')
  for (const s of [-1, 1]) { for (const p of [-1, 1]) { k.slab({ x: kids.x + s * 22, y: 0.9, z: kids.z + p * 2, w: 0.1, h: 1.8, d: 0.1, color: '#f4f1e6' }); k.post('goal-post', kids.x + s * 22, kids.z + p * 2, 0.08, 1.8) } k.slab({ x: kids.x + s * 22, y: 1.8, z: kids.z, w: 0.1, h: 0.1, d: 4.1, color: '#f4f1e6' }) }
  for (let z = 46; z <= 290; z += 24) { k.tree(-546, z + 8); k.tree(-574.5, z) }
  for (const [x, z] of [[-544, -50], [-528, -46], [-512, -52], [-470, -50], [-452, -44], [-432, -52], [-416, -40], [-520, -8], [-500, 5], [-470, -9], [-446, 5], [-424, -9], [-384, -50], [-384, -20], [-276, -50], [-276, -22],
    [-500, 372], [-478, 380], [-456, 370], [-432, 382], [-410, 372], [-386, 380], [-362, 370], [-340, 382], [-316, 374], [-296, 384], [-354, 46], [-354, 62], [-340, 54], [-326, 46], [-326, 64], [-366, 40]]) k.tree(x, z)
  k.lay('grass', { x0: -371.6, x1: -318, z0: 34, z1: 72 }, { span: 9 })
  for (const x of [-490, -440, -398, -350, -306]) { const c = emitProp(k.set, k.atlas, props, 'bench', x, 0, 353.6, 0, rng); if (c) k.solids.push(c) }
  for (const x of [-534, -482, -458, -436]) { const c = emitProp(k.set, k.atlas, props, 'bench', x, 0, 1.4, 0, rng); if (c) k.solids.push(c) }
  for (const [x, z, ry] of [[-505, -24, 0.4], [-460, -26, -0.2], [-424, -24, 0.1], [-345, 58, 0.3], [-333, 42, -0.3]]) k.table(x, z, ry)
}

export function buildMatchDay(set, atlas, props) {
  const k = groundKit(set, atlas), rng = makeRng('match-day')
  ground(k); gate(k); walk(k, props, rng); pub(k, props, rng); social(k); court(k); tailgate(k, props, rng); greens(k, props, rng)
  return k.solids
}
