/** The end of Fulton is a shared plaza, outside the traffic graph. Its two
 * shop windows fit inside the existing lobby walls. Signs, shadows, small
 * goods and lamps use the district batches and the city's power grid. */
import { emitSurfaceTiles } from './roads.js'
import { emitProp } from './props.js'
import { emitBranch, emitLeafCluster } from './foliage.js'

const ink = '#19333c', brass = '#cc9049', cream = '#ffe6b3', red = '#ad432a'
const north = Math.PI
const vertical = ['north', 'east', 'west']
const display = [...vertical, 'up']
const boards = [
  ['NICO’S DISPATCH', ink, cream],
  ['FULTON COFFEE', red, cream],
  ['NIGHT SHIFT PRESS', '#23494b', '#9ee6ce'],
  ['LOADING ONLY', '#363b3e', '#f6c566'],
]

/** Four enamel signs in one tile. The clock over the counter and the
 * record at your feet are the same drawing, even on Performance. */
export function paintFulton(c, signs, record) {
  c.save()
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.font = '900 29px Arial, sans-serif'
  boards.forEach(([name, background, foreground], i) => {
    const y = signs.cy + i * 64
    c.fillStyle = background
    c.fillRect(signs.cx, y, 256, 64)
    c.fillStyle = foreground
    c.fillText(name, signs.cx + 128, y + 33, 226)
    for (const dy of [12, 51]) c.fillRect(signs.cx + 12, y + dy, 232, 1.5)
  })

  c.clearRect(record.cx, record.cy, 256, 256)
  c.translate(record.cx + 128, record.cy + 128)
  const circle = (radius, color) => {
    c.fillStyle = color
    c.beginPath()
    c.arc(0, 0, radius, 0, Math.PI * 2)
    c.fill()
  }
  const gold = '#ffcf42'
  circle(121, '#fff9c2')
  circle(117, gold)
  circle(108, '#18242e')
  for (let r = 103; r >= 54; r -= 7) {
    c.strokeStyle = '#455668'
    c.lineWidth = 2
    c.beginPath()
    c.arc(0, 0, r, 0, Math.PI * 2)
    c.stroke()
  }
  for (let i = 0; i < 12; i++) {
    c.fillStyle = i % 3 ? cream : gold
    c.fillRect(-3, -104, 6, i % 3 ? 9 : 18)
    c.rotate(Math.PI / 6)
  }
  circle(52, gold)
  c.fillStyle = ink
  c.rotate(-Math.PI / 3)
  c.fillRect(-4, -32, 8, 32)
  c.rotate(2 * Math.PI / 3)
  c.fillRect(-3, -44, 6, 44)
  circle(8, ink)
  circle(3, cream)
  c.restore()
}

function board(atlas, index) {
  const r = atlas.uv('fulton-signs')
  const px = (r.v1 - r.v0) / 248
  const top = r.v1 + (4 - index * 64) * px
  return { ...r, v0: top - 57 * px, v1: top - 7 * px }
}

function lamp(set, atlas, x, y, z, color) {
  set.emissive.box({ x, y, z, w: 3.5, h: .06, d: .11, color, emissive: true })
  atlas.lightSources?.push({ x, y: y - .08, z, color, power: 52, distance: 10, type: 'shop' })
}

/** Cut a display window back into the first floor. The awning over the
 * door belongs to the camera hull, never to the walking collision. */
export function buildShopWindow(set, atlas, wall, shop) {
  const { x, hx, height } = wall, front = wall.z - wall.hz
  const cafe = shop === 'coffee'
  const trim = cafe ? red : '#1d5757'
  const lit = cafe ? '#ffb871' : '#89ddd1'
  const main = set.opaque, detail = set.detail || main
  const box = (u, y, v, w, h, d, color, faces) => main.box({ x: x + u, y, z: front + v, w, h, d, color, faces })
  const face = (u, y, v, w, h) => ({ x: x + u, y, z: front + v, w, h, ry: north })
  const top = 4.1

  // Four glass bays above the lintel. Each office lights up at its own dusk.
  for (let i = 0; i < 4; i++) {
    const u = hx * (i * .5 - .75)
    main.billboard({ ...face(u, (height + top) / 2, 0, hx / 2, height - top), rect: atlas.uv('flat/glass-smoke') })
    for (let j = 0; j < 3; j++) {
      const pane = face(u, 5.8 + j * 3.25, -.05, hx / 2 - .4, 2.62)
      main.billboard({ ...pane, rect: atlas.uv('window-reflection'), color: j === 0 ? '#a4adb4' : '#c4cbd1' })
      if ((i + 2 * j + Number(cafe)) % 3 === 0) {
        set.emissive.billboard({ ...pane, z: pane.z - .02, rect: atlas.uv('litwindow'),
          lightAt: .25 + i * .12 + j * .06, color: j === 2 ? '#b88a5f' : '#82776b', emissive: true })
      }
    }
  }
  for (const i of [-2, -1, 0, 1, 2]) {
    const u = i * (hx - .14) / 2
    box(u, height / 2, .005, .28, height, .27, '#b7ac99', display)
    box(u, 2, .1, .48, 4, .36, '#393f40', vertical)
  }
  box(0, 3.92, -.18, hx * 2, .36, .64, '#bcb29f')
  main.billboard({ ...face(0, 1.9, .79, hx * 2, 3.8), color: ink })
  box(0, .32, .37, hx * 2, .64, .84, '#514b47', display)
  box(0, 3.2, -.64, hx * 2, .18, 1.45, trim)
  wall.overhangs = [{ type: 'box', tag: 'awning', x, z: front - .7, hx, hz: .7, y: 2.78, height: 1.32 }]
  for (const u of [-9, -3, 3, 9]) {
    const door = cafe ? u === 3 : u === -3
    const panel = face(u, 1.84, .7, 5.55, 2.4)
    main.billboard({ ...panel, rect: atlas.uv(cafe ? 'window-reflection' : 'record-window') })
    if (door) {
      const doorX = u + (cafe ? 1 : -1)
      box(doorX, 1.4, .1, 1.64, 2.8, .32, ink, display)
      main.billboard({ ...face(doorX, 1.57, -.07, 1.4, 2.2), rect: atlas.uv('window-reflection') })
      box(doorX - .58, 1.1, -.1, .045, .42, .055, brass)
      detail.plane({ x: x + doorX, y: .029, z: front - .55, w: 1.74, d: .95, color: ink })
    } else {
      main.billboard({ ...face(u, 1.72, .5, 1, 1.36), rect: atlas.uv(cafe ? 'cafe-menu' : 'music-flyer') })
      box(u, .89, .35, 5.52, .1, .7, '#995634')
      // Paper coffee bags in the bakery, folded print runs next door.
      for (let i = 0; i < 4; i++) {
        const h = (cafe ? .31 : .14) + (i % 3) * .065
        detail.box({ x: x + u + (i - 1.5) * .97, y: .94 + h / 2, z: front + .24,
          w: cafe ? .26 : .55, h, d: .24, color: [brass, cream, trim, '#df8843'][i], faces: display })
      }
    }
    set.alpha.billboard({ ...face(u, 1.84, .02, 5.54, 2.4), rect: atlas.uv('shop-glass') })
    box(u, 2.88, -1.3, 5.97, .47, .14, trim)
    if (!door) set.emissive.billboard({ ...face(u, 2.85, -1.38, 4.8, .065), color: lit, emissive: true })
  }
  set.emissive.billboard({ ...face(0, 3.37, -1.39, 6.4, 1.2), rect: board(atlas, cafe ? 1 : 2), emissive: true })
  lamp(set, atlas, x, 3.03, front - .9, lit)
  for (const u of [-8, 0, 8]) {
    set.alpha.plane({ x: x + u, y: .034, z: front, w: 14, d: 8, color: '#1f2028', rect: atlas.uv('blob') })
  }
}

/** A parcel window with the four stamped envelopes ready to go. */
function dispatch(set, atlas, { x, z }) {
  const b = set.opaque, small = set.detail || b
  const hx = 3.6, hz = 2, front = z + hz
  const box = (u, y, v, w, h, d, color) => b.box({ x: x + u, y, z: z + v, w, h, d, color })
  box(0, .52, 0, hx * 2, 1.04, hz * 2, '#225455')
  box(0, .14, 0, 7.24, .26, 4.04, ink)
  box(0, 1.07, 0, 7.28, .1, 4.12, '#bb7646')
  box(0, 1.95, -.48, 7.2, 1.7, 3.04, ink)
  b.billboard({ x, y: 1.87, z: front - .94, w: 6.8, h: 1.49, rect: atlas.uv('window-reflection') })
  for (const side of [-1, 1]) {
    box(side * 3.45, 1.92, 1.52, .3, 1.64, .96, '#225455')
    box(side * 1.6, 1.92, 1.91, .09, 1.64, .15, brass)
    b.billboard({ x: x + side * 2.31, y: 1.92, z: front - .91, w: .84, h: 1.2,
      rect: atlas.uv(side > 0 ? 'music-flyer' : 'sign-van-a') })
    b.billboard({ x: x + side * 3.62, y: 1.95, z: z - .5, ry: -side * Math.PI / 2,
      w: 1, h: 1.32, rect: atlas.uv('music-flyer') })
  }
  for (let i = 0; i < 4; i++) {
    const letter = { x: x + (i - 1.5) * .48, z: front - .25 + (i % 2) * .045, ry: (i - 2) * .06 }
    small.box({ ...letter, y: 1.137, w: .4, h: .034, d: .29, color: cream })
    small.plane({ ...letter, x: letter.x + .13, z: letter.z - .09, y: 1.157, w: .068, d: .075, color: red })
  }
  box(0, 2.84, 0, 8, .22, 4.95, red)
  box(0, 3.38, 0, 7.77, .86, 4.7, ink)
  box(0, 3.87, 0, 8.1, .13, 5, brass)
  for (const side of [-1, 1]) {
    set.emissive.billboard({ x, y: 3.37, z: z + side * 2.37, ry: side > 0 ? 0 : north,
      w: 5.42, h: .87, rect: board(atlas, 0), emissive: true })
    set.emissive.billboard({ x: x + side * 3.91, y: 3.37, z, ry: -side * Math.PI / 2,
      w: 4.42, h: .8, rect: board(atlas, 0), emissive: true })
  }
  box(0, 4.65, 0, .22, 1.5, .22, ink)
  set.alpha.billboard({ x, y: 5.07, z: z + .13, w: 2.4, h: 2.4, rect: atlas.uv('gold-record') })
  set.alpha.plane({ x, y: .033, z, w: 15, d: 10, color: '#14151c', rect: atlas.uv('blob') })
  lamp(set, atlas, x, 2.68, front + .24, '#ffc779')
  return { type: 'box', tag: 'dispatch', x, z, hx, hz, height: 3.94,
    overhangs: [{ type: 'box', tag: 'awning', x, z, hx: 4.05, hz: 2.5, y: 2.73, height: 1.21 }] }
}

/** A strand from the kiosk roof to the café lintel. Seven bulbs share the
 * window emission batch and never occupy the local light pool. */
function festoon(set, kiosk) {
  const start = { x: kiosk.x - 3.85, z: kiosk.z + 1.99 }
  const end = { x: 45.86, z: -242.99 }
  let previous = { ...start, y: 3.87 }
  for (let i = 1; i <= 8; i++) {
    const t = i / 8
    const p = { x: start.x + (end.x - start.x) * t, z: start.z + (end.z - start.z) * t,
      y: 3.87 + .06 * t - 2 * t * (1 - t) }
    set.alpha.quad([previous, p, { ...p, y: p.y + .03 }, { ...previous, y: previous.y + .03 }], ink)
    previous = p
    if (i < 8) {
      for (const ry of [-Math.PI / 2, Math.PI / 2]) {
        set.emissive.billboard({ ...p, y: p.y - .08, w: .12, h: .16, ry, color: '#ffb862', emissive: true })
      }
    }
  }
}

/** A narrow strip of cobbles from Court between two existing buildings opens
 * out into a level square. A service lane angles off towards Smith. */
function paving(b, atlas, pickup) {
  const tile = (left, right, back, front, material = 'sidewalk') =>
    emitSurfaceTiles(b, { x: (left + right) / 2, z: (back + front) / 2,
      w: right - left, d: front - back, y: .02, rect: atlas.uv(material) }, 14)
  // Adjoining spans keep the surfaces flush without a second layer at long range.
  tile(-90.8, 12, -256.8, -251.2, 'cobble')
  tile(-32, 12, -262.5, -256.8)
  tile(-32, 12, -251.2, -244.2)
  tile(12, 100, -279, -262.5, 'cobble')
  tile(12, 68, -262.5, -242.7)
  tile(46, 74, -242.7, -197.3)
  tile(68, 100, -262.5, -261.5)
  tile(68, 100, -261.5, -254.5, 'road')
  tile(68, 100, -254.5, -242.7)
  const edge = (x, offset) => ({ x, y: .02, z: pickup.z + offset - (x - 100) * .255 })
  // Continue both sides of the plaza until they meet the raised walk on Smith.
  const walk = atlas.uv('sidewalk')
  for (let i = 0; i < 10; i++) {
    const x = 100 + i * 11.08, next = x + 11.08
    const strip = (a, b) => [edge(x, b), edge(next, b), edge(next, a), edge(x, a)]
    b.quad(strip(-21, -3.7), '#ffffff', atlas.uv('cobble'))
    b.quad(strip(-3.7, -3.5), cream)
    b.quad(strip(-3.5, 3.5), '#ffffff', atlas.uv('road'))
    b.quad(strip(3.5, 3.7), cream)
    b.quad(strip(3.7, 15.3), '#ffffff', walk)
  }
  const line = (x, z, w, d, color, ry = 0) => b.plane({ x, y: .03, z, w, d, color, ry })
  const stripe = '#edba64'
  for (const side of [-1, 1]) {
    line(pickup.x, pickup.z + side * 1.65, 6.3, .12, stripe)
    line(pickup.x - 3.1, pickup.z + side * 1.15, .12, 1, stripe)
    for (let i = 0; i < 6; i++) line(pickup.x - 2.65 + i * .9, pickup.z + side * 2.33, .14, 1.08, stripe, .52)
    for (const x of [81, 92]) line(x, pickup.z + side * .49, 1.67, .24, cream, -side * .65)
  }
  b.plane({ x: pickup.x + 5.6, y: .03, z: pickup.z + 2.35, w: 3.9, d: .7, rect: board(atlas, 3) })
  // Brass seams lead to the record. Leave the lobby's full centre aisle free.
  for (const x of [56, 64]) line(x, -250, .15, 12.2, brass)
  for (const z of [-246, -254]) line(60, z, 12.2, .15, brass)
}

/** A forked plane tree with two overlapping crowns. Both retain three leaf
 * sprays on Performance. The shadows still read beyond the square planter. */
function streetTree(set, atlas, x, z) {
  const b = set.opaque
  const h = 3.1 + Math.sin(x) * .3
  b.box({ x, y: .26, z, w: 1.8, d: 1.8, h: .52, color: '#b9ab92', topColor: '#93775e', topRect: atlas.uv('dirt') })
  b.cylinder({ x, y: h / 2 + .26, z, h: h - .52, r: .22, rTop: .14, seg: 6, caps: false, color: '#554235' })
  for (const side of [-1, 1]) {
    const fork = { x: x + .65 * side, y: h + 1.1 + .33 * side, z: z + .39 * side }
    emitBranch(b, atlas, { x, y: h - .2, z }, fork, .12)
    emitLeafCluster(atlas, { ...fork, r: 1.84, sy: .94, color: side > 0 ? '#74904c' : '#4e703e' })
  }
  const blob = atlas.uv('blob')
  set.alpha.plane({ x, y: .035, z, w: 4.1, d: 4.1, color: '#111116', rect: blob })
  set.alpha.plane({ x: x - .6, y: .035, z, w: 7, d: 6, color: '#34323a', rect: blob })
  return { type: 'box', tag: 'planter-tree', x, z, hx: .9, hz: .9 }
}

export function buildFulton(set, atlas, props, plan) {
  paving(set.opaque, atlas, plan.pickup)
  festoon(set, plan.dispatch)
  const solids = [dispatch(set, atlas, plan.dispatch)]
  for (const [x, z] of plan.trees) solids.push(streetTree(set, atlas, x, z))
  for (const [kind, points] of [['bench', plan.benches], ['streetlight-modern', plan.lights]]) {
    for (const [x, z] of points) {
      const yaw = kind === 'streetlight-modern' ? -Math.PI / 2 : z > -250 ? Math.PI : 0
      const solid = emitProp(set, atlas, props, kind, x, 0, z, yaw)
      if (solid) solids.push(solid)
    }
  }
  return solids
}
