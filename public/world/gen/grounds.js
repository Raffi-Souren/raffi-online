/**
 * What open ground is made of: surfaces, painted lines, fences, tables, strings
 * of bulbs and the trees between them. Red Hook (red-hook.js) and the streets
 * round the stadium (match-day.js) are built from these.
 *
 * Paving here is flush and flat: you can drive off the road and across all of
 * it. Only what a builder returns is solid.
 */
import { makeRng } from '../engine/state.js'
import { emitBranch, emitLeafCluster } from './foliage.js'
import { emitSurfaceTiles } from './roads.js'
import { tools } from './shop-rooms.js'

/** Above the district's own pad, and paint above that. */
export const FLOOR = 0.022, PAINT = 0.036
/** Car parks are worn concrete. The street's asphalt is close to black on Performance: fine for a road, a hole in the ground at this size. */
export const LOT = '#a39f97'

/** What is left of a rectangle once others are cut out of it. */
export function cutOut(area, holes = []) {
  let parts = [area]
  for (const h of holes) parts = parts.flatMap((p) => {
    const x0 = Math.max(p.x0, h.x0), x1 = Math.min(p.x1, h.x1), z0 = Math.max(p.z0, h.z0), z1 = Math.min(p.z1, h.z1)
    if (x0 >= x1 || z0 >= z1) return [p]
    return [{ ...p, x1: x0 }, { ...p, x0: x1 }, { x0, x1, z0: p.z0, z1: z0 }, { x0, x1, z0: z1, z1: p.z1 }].filter(r => r.x1 - r.x0 > 0.01 && r.z1 - r.z0 > 0.01)
  })
  return parts
}

export function groundKit(set, atlas) {
  const white = atlas.uv('white'), b = set.opaque, fine = set.detail || set.opaque, solids = []
  const k = tools(set, atlas)
  const solid = (tag, x, z, hx, hz, height, ry = 0) => { solids.push({ type: 'box', tag, x, z, hx, hz, height, ry }) }
  const post = (tag, x, z, r, height) => { solids.push({ type: 'circle', tag, x, z, r, height }) }

  /** One surface over a rectangle, less its holes. */
  function lay(tile, area, { color = '#ffffff', y = FLOOR, span = 24, holes } = {}) {
    for (const { x0, x1, z0, z1 } of cutOut(area, holes)) {
      emitSurfaceTiles(b, { x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, y, color, rect: atlas.uv(tile) }, span)
    }
  }
  /** A painted mark: a strip from one point to another. */
  function stripe(x0, z0, x1, z1, width, color, y = PAINT) {
    const dx = x1 - x0, dz = z1 - z0, long = Math.hypot(dx, dz) || 1, nx = -dz / long * width / 2, nz = dx / long * width / 2
    b.quad([{ x: x0 + nx, y, z: z0 + nz }, { x: x1 + nx, y, z: z1 + nz }, { x: x1 - nx, y, z: z1 - nz }, { x: x0 - nx, y, z: z0 - nz }], color, white)
  }
  /** A painted ring, or part of one. */
  function arc(x, z, r, width, color, { from = 0, to = Math.PI * 2, seg = 28, y = PAINT } = {}) {
    const at = (a, q) => ({ x: x + Math.cos(a) * q, y, z: z + Math.sin(a) * q })
    for (let i = 0; i < seg; i++) {
      const p = from + (to - from) * i / seg, q = from + (to - from) * (i + 1) / seg
      b.quad([at(q, r + width / 2), at(p, r + width / 2), at(p, r - width / 2), at(q, r - width / 2)], color, white)
    }
  }
  /** Four corners on the ground, any order you walked them. */
  function patch(points, color, y = PAINT) {
    const [p, q, r] = points, up = (q[1] - p[1]) * (r[0] - q[0]) - (q[0] - p[0]) * (r[1] - q[1])
    const at = (up > 0 ? points : [...points].reverse()).map(([x, z]) => ({ x, y, z }))
    b.quad(at, color, white)
  }
  /** Bays along a line of parked cars, open on the driving side. */
  function bays({ x, z, count, along = 'x', side = 1, wide = 2.9, deep = 5.2, color = '#ddd6c2' }) {
    for (let i = 0; i <= count; i++) {
      const u = i * wide
      if (along === 'x') stripe(x + u, z, x + u, z + side * deep, 0.12, color)
      else stripe(x, z + u, x + side * deep, z + u, 0.12, color)
    }
  }
  /** Chain link with a rail: `height` metres, posts every four. */
  function fence(x0, z0, x1, z1, { height = 2.4, color = '#5c676b', tag = 'chainlink' } = {}) {
    const dx = x1 - x0, dz = z1 - z0, long = Math.hypot(dx, dz), ry = Math.atan2(dz, dx), n = Math.max(1, Math.round(long / 4))
    for (let i = 0; i <= n; i++) b.box({ x: x0 + dx * i / n, z: z0 + dz * i / n, y: height / 2, w: 0.09, h: height, d: 0.09, color, rect: white, faces: ['east', 'west', 'south', 'north'] })
    b.box({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, y: height, w: long, h: 0.07, d: 0.07, ry, color, rect: white })
    for (let i = 0; i < n; i++) set.alpha.billboard({ x: x0 + dx * (i + 0.5) / n, z: z0 + dz * (i + 0.5) / n, y: height / 2, w: long / n, h: height, ry, color: '#9aa7ab', rect: atlas.uv('chainlink') })
    solid(tag, (x0 + x1) / 2, (z0 + z1) / 2, long / 2, 0.08, height, ry)
  }
  /** Bulbs on a sagging wire. No light of their own beyond the glow: the lamps under them do that. */
  function bulbs(a, c, { count = 9, sag = 0.7, colors = ['#ffe2a6'], size = 0.13 } = {}) {
    const at = t => ({ x: a.x + (c.x - a.x) * t, z: a.z + (c.z - a.z) * t, y: a.y + (c.y - a.y) * t - 4 * sag * t * (1 - t) })
    const ry = Math.atan2(c.z - a.z, c.x - a.x), steps = 6
    for (let i = 0; i < steps; i++) {
      const p = at(i / steps), q = at((i + 1) / steps), nx = -Math.sin(ry) * 0.012, nz = Math.cos(ry) * 0.012
      for (const s of [1, -1]) fine.quad([{ x: p.x + nx * s, y: p.y - 0.012, z: p.z + nz * s }, { x: q.x + nx * s, y: q.y - 0.012, z: q.z + nz * s }, { x: q.x + nx * s, y: q.y + 0.012, z: q.z + nz * s }, { x: p.x + nx * s, y: p.y + 0.012, z: p.z + nz * s }][s > 0 ? 'slice' : 'reverse'](), '#2b3032', white)
    }
    for (let i = 0; i < count; i++) {
      const p = at((i + 0.5) / count)
      set.emissive.box({ ...p, y: p.y - size * 0.7, w: size, h: size * 1.2, d: size, ry, color: colors[i % colors.length], rect: white, emissive: true, faces: ['east', 'west', 'south', 'north', 'down'] })
    }
  }
  /** A wheel you see from the side of the road: it turns about z, or about x with `along`. */
  function wheel({ x, y, z, r, w = 0.24, seg = 10, along = false, color = '#1d1f20', hub = '#8d9290' }) {
    const at = (a, q, v) => along ? { x: x + v, y: y + Math.sin(a) * q, z: z - Math.cos(a) * q } : { x: x + Math.cos(a) * q, y: y + Math.sin(a) * q, z: z + v }
    for (let i = 0; i < seg; i++) {
      const p = i / seg * Math.PI * 2, q = (i + 1) / seg * Math.PI * 2
      fine.quad([at(p, r, w / 2), at(p, r, -w / 2), at(q, r, -w / 2), at(q, r, w / 2)], color, white)
      for (const s of [1, -1]) {
        const face = [at(p, r * 0.45, s * w / 2), at(p, r, s * w / 2), at(q, r, s * w / 2), at(q, r * 0.45, s * w / 2)], cap = [at(0, 0, s * w * 0.4), at(p, r * 0.46, s * w * 0.4), at(q, r * 0.46, s * w * 0.4), at(q, r * 0.46, s * w * 0.4)]
        fine.quad(s > 0 ? face : face.reverse(), color, white); fine.quad(s > 0 ? cap : cap.reverse(), hub, white)
      }
    }
  }
  /** A table with its benches on, and an umbrella if it is that kind of place. */
  function table(x, z, ry = 0, { wood = '#9a6f45', cloth } = {}) {
    const t = tools(set, atlas, (u, y, v) => ({ x: x + u * Math.cos(ry) - v * Math.sin(ry), y, z: z + u * Math.sin(ry) + v * Math.cos(ry) }), ry)
    t.slab({ y: 0.76, w: 2, h: 0.07, d: 0.8, color: wood })
    for (const side of [-1, 1]) {
      t.slab({ y: 0.45, z: side * 0.72, w: 2, h: 0.06, d: 0.28, color: wood })
      t.bit({ x: side * 0.7, y: 0.42, w: 0.08, h: 0.66, d: 1.5, color: '#6d4d2e' })
    }
    if (cloth) {
      t.tube({ y: 1.45, r: 0.03, h: 2.2, seg: 6, color: '#e8dfca' })
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * Math.PI * 2, c = (i + 1) / 8 * Math.PI * 2, rim = q => t.place(Math.cos(q) * 1.45, 2.12, Math.sin(q) * 1.45), top = t.place(0, 2.62, 0)
        for (const under of [0, 1]) fine.quad(under ? [rim(a), rim(c), top, top] : [rim(c), rim(a), top, { ...top, x: top.x + 1e-4 }], i % 2 ? cloth[0] : cloth[1], white)
      }
    }
    solid('picnic-table', x, z, 1, 0.86, 0.8, ry)
  }
  /** A street tree without the grate, sized for open ground. */
  function tree(x, z, { size = 1, colors = ['#5e874e', '#789548', '#48765a', '#8d9f4b'] } = {}) {
    const rng = makeRng(`ground-tree:${x}:${z}`), height = rng.range(5, 6.4) * size, spin = rng.range(0, Math.PI)
    set.alpha.plane({ x: x + 0.2, z, y: 0.045, w: 4.6 * size, d: 4 * size, color: '#243325', rect: atlas.uv('blob') })
    b.cylinder({ x, y: 1.48 * size, z, r: 0.22 * size, rTop: 0.12 * size, h: 3 * size, seg: 6, caps: false, color: '#615444', rect: white })
    for (let i = 0; i < 4; i++) {
      const a = spin + i * 2.4, reach = i === 3 ? 0.2 : rng.range(1.1, 1.8) * size
      const tip = { x: x + Math.cos(a) * reach, y: height + (i === 3 ? 0.4 : rng.range(-1.1, -0.2)), z: z + Math.sin(a) * reach }
      emitBranch(b, atlas, { x, y: (2.2 + i * 0.18) * size, z }, tip, 0.1)
      emitLeafCluster(atlas, { ...tip, r: rng.range(1.5, 2) * size, sy: 0.88, color: rng.pick(colors), seed: 'ground' })
    }
    post('street-tree', x, z, 0.25 * size, height)
  }
  /** Drawn once, solid once: a waist-high wall, a kerb, a crate. */
  function block(tag, { x, y, z, w, h, d, ry = 0, color, rect, topColor, faces }) {
    b.box({ x, y: y ?? h / 2, z, w, h, d, ry, color, rect: rect || white, topColor, topRect: white, faces })
    if (tag) solid(tag, x, z, w / 2, d / 2, (y ?? h / 2) + h / 2, ry)
  }
  return { ...k, set, fine, atlas, white, solids, solid, post, lay, stripe, arc, patch, bays, fence, bulbs, wheel, table, tree, block }
}

/**
 * Brick, four walls of it: courses of windows, a stone course under the roof and
 * arched doors a cart could use. `sign` names what is painted between the
 * windows (grounds-paint.js hangs both). Returns where every opening is, so
 * the paint and the building can never disagree.
 */
export function storeLayout({ x, z, w, d, ry = 0, floors = 4, bay = 4.1, floor = 3.35, doors = 3 }) {
  const c = Math.cos(ry), s = Math.sin(ry), height = floors * floor + 0.9, openings = []
  for (const [turn, long, deep] of [[0, w, d], [Math.PI / 2, d, w], [Math.PI, w, d], [-Math.PI / 2, d, w]]) {
    const n = Math.floor((long - 1.6) / bay), yaw = ry + turn, cc = Math.cos(yaw), ss = Math.sin(yaw)
    for (let i = 0; i < n; i++) {
      const u = (i - (n - 1) / 2) * bay
      const at = { x: x + u * cc - (deep / 2) * ss, z: z + u * ss + (deep / 2) * cc }
      // Cart doors on the two long sides, spread along them.
      const door = turn % Math.PI === 0 && doors > 0 && (i - Math.floor(n / doors / 2)) % Math.floor(n / doors) === 0 && i < Math.floor(n / doors) * doors
      for (let f = 0; f < floors; f++) openings.push({ ...at, yaw, u, side: turn, bay: i, floor: f, y: f * floor + 2.05, kind: f === 0 && door ? 'door' : 'window' })
    }
  }
  return { height, openings, c, s }
}

/** Two windows in five have lost their shutters. Somebody works late behind those. */
export const isOpen = ({ bay, floor, side }) => (bay * 7 + floor * 3 + Math.round(side * 4)) % 5 < 2

export function buildStore(k, store) {
  const { x, z, w, d, ry = 0, floors = 4, floor = 3.35, brick = 'brick-red', tint = '#ffffff', trim = '#b9a487' } = store
  const { height, openings } = storeLayout(store), b = k.set.opaque, tone = { ry, rect: k.white }
  // Brick is a real photograph measured in metres, so one face can be one wall.
  b.box({ x, y: height / 2, z, w, h: height, d, ry, color: tint, rect: k.atlas.uv('flat/' + brick), faces: ['east', 'west', 'south', 'north'], topRect: k.white })
  b.box({ ...tone, x, y: height + 0.02, z, w: w - 0.5, h: 0.04, d: d - 0.5, color: '#6b675f', faces: ['up'] })
  for (const [y, out, h, color] of [[0.45, 0.16, 0.9, '#8f8675'], [floor + 0.12, 0.12, 0.2, trim], [height - 0.55, 0.3, 0.32, trim], [height + 0.1, 0.5, 0.42, trim]]) b.box({ ...tone, x, y, z, w: w + out * 2, h, d: d + out * 2, color })
  // Iron stars hold the floors to the walls. Every third bay wears one.
  for (const o of openings) if (o.kind === 'window' && o.floor && o.bay % 3 === 1 && o.floor < floors) {
    const n = { x: -Math.sin(o.yaw), z: Math.cos(o.yaw) }, side = { x: Math.cos(o.yaw), z: Math.sin(o.yaw) }
    k.fine.box({ x: o.x + side.x * 2.05 + n.x * 0.05, y: o.y - 1.72, z: o.z + side.z * 2.05 + n.z * 0.05, w: 0.34, h: 0.34, d: 0.08, ry: o.yaw, color: '#2a2d2c', rect: k.white })
  }
  // Late lights. The windows themselves are painted (grounds-paint.js).
  const evening = makeRng('store:' + (store.lot || x))
  for (const o of openings) if (o.kind === 'window' && isOpen(o) && !store.dark?.(o)) {
    k.set.emissive.billboard({ x: o.x - Math.sin(o.yaw) * 0.08, y: o.y - 0.06, z: o.z + Math.cos(o.yaw) * 0.08, w: 1.28, h: 1.76, ry: o.yaw, color: evening.pick(['#ffd79a', '#ffc982', '#fff0cf']), rect: k.atlas.uv('litwindow'), emissive: true, lightAt: evening.range(0.12, 0.84) })
  }
  // A beam and a hook over the first door, from when cargo went up by rope.
  for (const o of openings.filter(({ kind, bay }) => kind === 'door' && bay < 6)) {
    const n = { x: -Math.sin(o.yaw), z: Math.cos(o.yaw) }
    b.box({ x: o.x + n.x * 0.9, y: height - 1.35, z: o.z + n.z * 0.9, w: 0.26, h: 0.3, d: 2.1, ry: o.yaw, color: '#3a3026', rect: k.white })
    b.box({ x: o.x + n.x * 1.7, y: height - 2.6, z: o.z + n.z * 1.7, w: 0.05, h: 2.3, d: 0.05, ry: o.yaw, color: '#2a2d2c', rect: k.white, faces: ['east', 'west', 'south', 'north'] })
  }
  k.solid('building', x, z, w / 2, d / 2, height + 0.3, ry)
}

/** Steel boxes, 12.2 by 2.44 by 2.6, stacked the way a crane leaves them. */
export const BOX = { long: 12.2, wide: 2.44, high: 2.6 }
const LINES = ['#a8482f', '#2f5d7c', '#c99a35', '#3f6f5a', '#d7cfbd', '#7a3b46', '#34434c', '#5b8f8a']
/** `far` is for boxes nobody walks up to: no door bars, no rails. */
export function stack(k, { x, z, along = 'x', long = 1, high = 2, seed = 0, colors = LINES, plain = false, far = false }) {
  const ry = along === 'x' ? 0 : Math.PI / 2, b = k.set.opaque, dark = '#23292b', rect = k.atlas.uv('flat/corrugated-grey')
  const rng = makeRng(`stack:${x}:${z}:${seed}`)
  const place = (u, v) => along === 'x' ? { x: x + u, z: z + v } : { x: x - v, z: z + u }
  for (let j = 0; j < high; j++) for (let i = 0; i < long; i++) {
    const u = (i - (long - 1) / 2) * BOX.long, y = 0.06 + j * BOX.high, color = plain ? colors[0] : rng.pick(colors)
    const sideways = plain ? 0 : rng.range(-0.05, 0.05), c = place(u, sideways)
    b.box({ ...c, y: y + BOX.high / 2, w: BOX.long - 0.12, h: BOX.high - 0.05, d: BOX.wide, ry, color, rect, topColor: color, topRect: rect, faces: j === high - 1 ? ['east', 'west', 'south', 'north', 'up'] : ['east', 'west', 'south', 'north'] })
    for (const e of [-1, 1]) {
      const end = place(u + e * (BOX.long / 2 - 0.13), sideways)
      b.box({ ...end, y: y + BOX.high / 2, w: 0.2, h: BOX.high, d: BOX.wide + 0.05, ry, color, rect: k.white, faces: [e > 0 ? 'east' : 'west', 'south', 'north'] })
      // Door gear: four bars.
      if (e === 1 && !far) for (const v of [-0.8, -0.3, 0.3, 0.8]) k.fine.box({ ...place(u + BOX.long / 2 - 0.01, v), y: y + BOX.high / 2, w: 0.05, h: BOX.high - 0.4, d: 0.05, ry, color: dark, rect: k.white, faces: ['east', 'south', 'north'] })
    }
    if (!far) for (const v of [-1, 1]) for (const dy of [0.06, BOX.high - 0.06]) b.box({ ...place(u, sideways + v * BOX.wide / 2), y: y + dy, w: BOX.long - 0.1, h: 0.12, d: 0.07, ry, color, rect: k.white, faces: [v > 0 ? 'south' : 'north', 'up'] })
  }
  const w = long * BOX.long
  k.solid('container', x, z, w / 2, BOX.wide / 2, high * BOX.high, ry)
}
