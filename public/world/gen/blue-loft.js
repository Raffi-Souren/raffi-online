/** Willow Place back court. Everything here is built in metres from the same
 * layout as the movement rules. All masonry shares the normal city atlas. */
import * as THREE from 'three'
import { MeshBuilder } from './builder.js'
import { createMural } from './loft-mural.js'
import { LOFT, loftColliders } from '../game/loft-layout-core.js'

const blue = '#1475ae', navy = '#153858', iron = '#374753', cream = '#ffeed2'
const brass = '#ffb33e', red = '#c94a3d', teal = '#357b77', shadow = '#292434'
const walls = ['east', 'west', 'north', 'south']
const deck = [...walls, 'up']
const floor = id => LOFT.surfaces.find(s => s.id === id)
const prop = id => LOFT.obstacles.find(s => s.id === id)
const point = (x, y, z) => ({ x, y, z })

// A triangular tube between two points, for railings too narrow
// to see the cross section, including the diagonal braces on the scaffold.
function rail(b, a, end, radius, color) {
  const axis = new THREE.Vector3().subVectors(end, a).normalize()
  const u = new THREE.Vector3(0, 1, 0)
  if (Math.abs(axis.y) > .95) u.set(1, 0, 0)
  u.cross(axis).normalize().multiplyScalar(radius)
  const v = new THREE.Vector3().crossVectors(axis, u)
  const at = (p, i) => new THREE.Vector3().copy(p)
    .addScaledVector(u, Math.cos(i * Math.PI * 2 / 3))
    .addScaledVector(v, Math.sin(i * Math.PI * 2 / 3))
  for (let i = 0; i < 3; i++) b.quad([at(a, i), at(a, i + 1), at(end, i + 1), at(end, i)], color)
}

function building(b, s) {
  const w = s.hx * 2, d = s.hz * 2
  const { x, z, y } = s
  const brick = s.id === 'garden' ? 'brick-red' : 'brick-brown'
  b.box({ x, z, y: y / 2, w, d, h: y, faces: deck, rect: b.atlas.uv('flat/' + brick), topRect: b.atlas.uv('roof-tar') })
  for (const [elevation, h, color] of [[.3, .6, '#554844'], [y - .44, .23, shadow], [y - .14, .27, '#b69577']]) {
    b.box({ x, z, y: elevation, w: w + .16, d: d + .16, h, color, faces: walls })
  }
  // Paired sash windows on every face, recessed dark surrounds and stone sills.
  for (let side = 0; side < 4; side++) {
    const ry = side * Math.PI / 2
    const width = side % 2 ? d : w, depth = side % 2 ? w : d
    const bays = Math.max(2, Math.round(width / 3.5))
    for (let bay = 0; bay < bays; bay++) {
      const u = ((bay + .5) / bays - .5) * width
      for (const y of [2.3, 5.9]) {
        const panel = (offset, vertical, w, h, color, texture) => {
          const v = depth / 2 + offset
          b.billboard({ x: x + u * Math.cos(ry) - v * Math.sin(ry), z: z + v * Math.cos(ry) + u * Math.sin(ry),
            y: y + vertical, w, h, color, ry, rect: b.atlas.uv(texture || 'white') })
        }
        panel(.015, 0, 1.58, 2.24, shadow)
        panel(.03, 0, 1.34, 1.99, '#8b959c', 'window-reflection')
        panel(.042, -.1, 1.43, .09, navy)
        panel(.05, -1.15, 1.83, .14, '#ceac8c')
      }
    }
  }
}

// Broad coping, a copper downspout, flower boxes and repaired brickwork
// distinguish the two houses. The full-size face material is shared.
function sashDetails(b) {
  const g = floor('garden')
  const z = g.z + g.hz
  for (const side of [-1, 1]) {
    const x = g.x + 1.75 * side
    for (const y of [2.3, 5.9]) {
      b.box({ x, y: y + 1.21, z: z + .085, w: 1.94, h: .21, d: .23,
        color: side < 0 ? '#c5a783' : '#d2b596', faces: deck })
      b.billboard({ x, y, z: z + .055, w: .08, h: 2.1, color: navy })
    }
    const ledge = side < 0 ? 4.74 : 1.15
    b.box({ x, y: ledge + .095, z: z + .18, w: 1.41, h: .27, d: .36, color: teal, topColor: shadow })
    for (let i = -2; i <= 2; i++) {
      const pot = x + i * .25, h = ledge + (i % 2 ? .36 : .45)
      b.cone({ x: pot, y: h - .06, z: z + .25, r: .173, h: .32, color: '#7f9b38', seg: 4, flipY: true })
      b.billboard({ x: pot, y: h + .07, z: z + .32, w: .14, h: .13, color: i % 2 ? '#ef6f5c' : brass })
    }
  }
  for (const x of [-469.72, -463.28]) {
    b.cylinder({ x, y: 3.93, z: z + .093, r: .085, h: 7.86, color: '#aa643b', caps: false })
    for (const y of [.72, 3.92, 7.24]) b.billboard({ x, y, z: z + .21, w: .235, h: .095, color: iron })
  }
}

function stairs(b) {
  const { x, z, y, hx, hz, steps: count } = floor('stairs')
  const tread = 2 * hz / count, rise = y / count
  for (let i = 0; i < count; i++) {
    b.box({ x, z: z + hz - (i + .5) * tread, y: (i + .5) * rise,
      w: hx * 2, d: tread, h: rise, faces: ['up', 'south'], topColor: '#92877b',
      color: i % 9 === 0 ? brass : i % 2 ? '#54555b' : '#374753' })
  }
  b.box({ x, z: -159.36, y: .46, w: 3.75, d: .08, h: .6, color: navy })
  for (const sign of [-1, 1]) {
    const edge = x + sign * (hx - .05)
    const p = (t, lift) => point(edge, y * t + lift, z + hz * (1 - 2 * t))
    rail(b, p(0, 0), p(1, 0), .23, navy)
    rail(b, p(0, 1), p(1, 1), .09, cream)
    rail(b, p(0, .52), p(1, .52), .052, blue)
    for (let i = 0; i <= 8; i++) {
      const t = i / 8
      rail(b, p(t, i % 2 ? 0 : -t * y), p(t, 1.06), .078, iron)
    }
  }
  b.quad([point(x - hx, -.06, z + hz), point(x - hx, y - .06, z - hz),
    point(x + hx, y - .06, z - hz), point(x + hx, -.06, z + hz)], iron)
}

function ironwork(b) {
  const gate = prop('gate'), bar = prop('bar')
  b.box({ ...gate, w: gate.hx * 2, d: gate.hz * 2, h: gate.height, y: gate.height / 2, color: red, faces: deck })
  b.box({ ...gate, w: gate.hx * 2 + .1, d: .4, h: .1, y: gate.height - .05, color: brass })
  b.box({ ...bar, w: bar.hx * 2, d: bar.hz * 2, h: .48, y: bar.y + bar.height + .24, color: red })
  for (const id of ['scaffold', 'escape']) {
    const { x, z, y, hx, hz } = floor(id)
    const front = z + hz, back = z - hz
    b.box({ x, y: y - .1, z, w: hx * 2, d: hz * 2, h: .2, color: iron, topColor: '#716a60' })
    for (const sign of [-1, 1]) {
      const edge = x + sign * (hx - .065)
      for (const stop of [front, z, back]) {
        rail(b, point(edge, 0, stop), point(edge, y + 1.04, stop), .11, iron)
      }
      rail(b, point(edge, .2, front), point(edge, y, back), .085, iron)
      rail(b, point(edge, y, front), point(edge, .2, back), .085, iron)
      const end = id === 'escape' ? back + 2.8 : back
      rail(b, point(edge, y + 1, front), point(edge, y + 1, end), .09, brass)
      rail(b, point(edge, y + .5, front), point(edge, y + .5, end), .045, iron)
    }
    for (let i = 0; i < 2 * hz; i++) {
      b.plane({ x, y: y + .012, z: front - i - .1, w: 2 * hx, d: .075, color: navy })
    }
  }
  for (const c of LOFT.climbs) {
    const z = c.z - .38, h = c.top - c.y
    if (c.id === 'pipe') {
      b.cylinder({ x: c.x, y: c.y + h / 2, z, h, r: .16, seg: 8, color: brass })
      for (let i = 1; i < h; i += 1.4) {
        b.cylinder({ x: c.x, y: c.y + i, z, h: .11, r: .19, seg: 8, color: navy, caps: false })
      }
    } else {
      for (const sign of [-1, 1]) {
        b.box({ x: c.x + sign * .55, y: c.y + h / 2 + .27, z, h: h + .54, w: .11, d: .14, color: blue })
      }
      for (let i = .3; i < h; i += .38) {
        rail(b, point(c.x - .56, c.y + i, z), point(c.x + .56, c.y + i, z), .07, brass)
      }
    }
  }
  // Striped catch awning bridges the alley and meets the fire escape.
  const a = floor('awning')
  for (let i = 0; i < 15; i++) {
    const w = a.hx * 2 / 15
    b.box({ x: a.x - a.hx + (i + .5) * w, y: a.y - .08, z: a.z, w, d: a.hz * 2, h: .16,
      color: i % 2 ? cream : red, faces: ['up', 'down', 'south', 'north'] })
  }
  for (const side of [-1, 1]) {
    b.box({ x: a.x + a.hx * side, y: a.y - .12, z: a.z, w: .08, h: .24, d: a.hz * 2, color: navy })
  }
}

function pigeonHouse(b) {
  const { x, y, z, hx, hz } = prop('coop')
  const f = z + hz, ridge = y + 3.25, eave = y + 2.55
  b.box({ x, y: y + .14, z, w: hx * 2 + .18, h: .28, d: hz * 2 + .18, color: navy, faces: deck })
  b.box({ x, y: y + 1.28, z, w: hx * 2, h: 2.56, d: hz * 2, color: blue, faces: walls })
  for (let i = -6; i <= 6; i++) {
    b.billboard({ x: x + .38 * i, y: y + 1.26, z: f + .01, w: .024, h: 2.52, color: navy })
  }
  for (const side of [-1, 1]) {
    const gable = z + hz * side
    b._tri(point(x - hx * side, eave, gable), point(x + hx * side, eave, gable), point(x, ridge, gable), blue, b.atlas.uv('white'), 1)
    const corner = side * (hx + .25)
    b.quad([point(x, ridge, z + 1.85 * side), point(x + corner, eave - .07, z + 1.85 * side),
      point(x + corner, eave - .07, z - 1.85 * side), point(x, ridge, z - 1.85 * side)], navy)
    const trim = [point(x, ridge - .13, f + .39), point(x + corner, eave - .2, f + .39),
      point(x + corner, eave + .015, f + .39), point(x, ridge + .08, f + .39)]
    b.quad(side > 0 ? trim : trim.reverse(), cream)
    const soffit = [point(x, ridge, f + .34), point(x + corner, eave - .07, f + .34),
      point(x + corner, eave - .07, f), point(x, ridge, f)]
    b.quad(side > 0 ? soffit.reverse() : soffit, navy)
    for (let i = 0; i < 8; i++) {
      const start = point(x + corner * i / 8, ridge - .77 * i / 8, f + .35)
      const end = point(start.x + corner / 8, start.y - .77 / 8, start.z)
      const tip = point((start.x + end.x) / 2, start.y - .29, start.z)
      const mid = (a, k) => point(a.x + Math.abs(corner) * k, a.y - .22, a.z)
      const [left, right] = side > 0 ? [start, end] : [end, start]
      b.quad([mid(left, .006), mid(right, -.006), right, left], cream)
      b._tri(mid(left, .006), tip, mid(right, -.006), cream, b.atlas.uv('white'), 1)
    }
    b.box({ x: x + side * 2.4, y: y + 1.3, z: f, w: .13, h: 2.6, d: .17, color: cream })
  }
  for (const row of [1, 1.72]) {
    b.box({ x, y: y + row - .08, z: f + .24, w: 4.78, d: .52, h: .11, color: brass })
    for (let i = -3; i <= 3; i++) {
      b.billboard({ x: x + .65 * i, y: y + row + .22, z: f + .03, w: .47, h: .49, color: navy })
      b.billboard({ x: x + .65 * i, y: y + row + .2, z: f + .04, w: .39, h: .4, color: shadow })
    }
  }
}

function roofLife(b) {
  const { x, y, z } = prop('tank')
  for (const side of [-1, 1]) {
    for (const dx of [-1, 1]) {
      rail(b, point(x + dx, y, z + side), point(x + dx, y + 2, z + side), .14, iron)
      rail(b, point(x + dx, y, z + side), point(x - dx, y + 1.8, z + side), .07, iron)
    }
  }
  b.cylinder({ x, y: y + 3.35, z, r: 1.42, h: 3.2, seg: 12, smooth: false, color: '#ad6c3e' })
  for (let i = 0; i < 16; i++) {
    const dx = Math.sin(i * Math.PI / 8) * 1.43, dz = Math.cos(i * Math.PI / 8) * 1.43
    b.billboard({ x: x + dx, y: y + 3.35, z: z + dz, h: 3.12, w: .045, ry: -i * Math.PI / 8, color: '#61382c' })
  }
  for (const h of [1.8, 2.15, 3.42, 4.61, 4.9]) {
    b.cylinder({ x, y: y + h, z, r: 1.46, h: .095, seg: 12, color: iron, caps: false })
  }
  b.cone({ x, y: y + 5.28, z, r: 1.61, h: .78, color: teal, seg: 12 })
  // The rail with the note tucked under it. Leave the rest of this edge clear.
  for (const dz of [-175.3, -178.3]) rail(b, point(-481.8, y, dz), point(-481.8, y + 1.12, dz), .08, iron)
  for (const h of [.52, 1.04]) rail(b, point(-481.8, y + h, -175.3), point(-481.8, y + h, -178.3), .09, cream)

  const garden = floor('garden')
  for (const sign of [-1, 1]) {
    const edge = garden.x + (garden.hx - .32) * sign
    b.box({ x: edge, y: y + .22, z: garden.z, w: .63, h: .44, d: 6.6, color: '#b96640', topColor: shadow, faces: deck })
    for (let i = 0; i < 8; i++) {
      const p = { x: edge, z: garden.z - 2.8 + .8 * i }
      const h = .58 + .19 * (i % 3)
      b.cone({ ...p, y: y + .38 + h / 2, r: .44, h, color: i % 2 ? '#78a341' : '#3f7743', seg: 5, flipY: true })
      b.cone({ ...p, y: y + .36 + h, r: .44, h: .22, color: i % 2 ? '#a9c257' : '#789a45', seg: 5 })
      if (i % 2) b.box({ x: edge - sign * .37, y: y + .3 + h, z: p.z, w: .16, h: .17, d: .18, color: red })
    }
  }
}

// A single small sheet of hand-painted wayfinding. Keep text in world space,
// including the markings over the vault, under the crossbar and at the jump.
function enamel() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const c = canvas.getContext('2d')
  const b = new MeshBuilder({}, { uvAt: (r, u, v) => [.01 + .98 * u, 1 - (r + .98 - .96 * v) / 8] })
  function sign(i, text, color, x, y, z, w, h) {
    const top = i * 64
    c.fillStyle = color
    c.fillRect(0, top, 512, 64)
    c.strokeStyle = cream
    c.lineWidth = 2
    c.strokeRect(10, top + 4, 492, 56)
    c.fillStyle = cream
    c.font = 'bold 42px sans-serif'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(text, 256, top + 34, 458)
    b.billboard({ x, y, z, w, h, color: '#ffffff', rect: i })
  }
  sign(1, 'WILLOW  •  BLUE LOFT', navy, -477, 10.64, -182.4, 3.95, .46)
  sign(2, '↑   FIRE ESCAPE   ↑', navy, -473, .56, -159.84, 2.84, .41)
  sign(3, '↓   SLIDE UNDER   ↓', red, -466.5, 3.89, -161.64, 3.6, .45)
  sign(4, '↑   ROOF STAIRS   ↑', teal, -478, .46, -159.31, 3.62, .53)
  sign(5, '↑   HOLD TO CLIMB   ↑', navy, -466.5, 2.27, -159.3, 3.4, .41)
  sign(6, '↑   UP TO THE LOFT   ↑', blue, -473, 7.63, -174.84, 3.81, .5)
  sign(7, '1936', navy, -464.92, 7.58, -163.81, 1.76, .54)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  return new THREE.Mesh(b.build(), new THREE.MeshBasicMaterial({ map }))
}

function courtyard(b) {
  // Blue and yellow chevrons lead from the street to all three ascents.
  const paint = (x, y, z, color) => {
    for (const side of [-1, 1]) {
      b.plane({ x: x + side * .33, y, z, w: .88, d: .21, color, ry: side * .68 })
    }
  }
  b.plane({ x: -472, y: .018, z: -166, w: 22, d: 17.9, rect: b.atlas.uv('cobble'), color: '#d6c6bb' })
  for (const { x } of Object.values(LOFT.starts)) {
    for (let i = 0; i < 3; i++) paint(x, .034, -155.8 - i * .92, i === 2 ? brass : blue)
  }
  paint(-473, 6.28, -173, brass)
  paint(-466.5, 8.28, -171, brass)
  // Seams in the tar, painted jump lips and a small spill of feed by the pail.
  const tar = floor('loft')
  for (let i = 1; i < 8; i++) {
    b.plane({ x: tar.x, y: tar.y + .005, z: tar.z - tar.hz + i * 1.625,
      w: tar.hx * 2, d: .032, color: '#4d4945' })
  }
  for (const z of [-172.19, -175.1]) {
    b.plane({ x: -466.5, z, y: tar.y + .01, w: 5.81, d: .15, color: brass })
  }
  b.cylinder({ x: -474.1, z: -182.31, y: tar.y + .21, h: .42, r: .26, rTop: .21, color: teal })
  b.cylinder({ x: -474.1, z: -182.31, y: tar.y + .06, h: .096, r: .27, caps: false, color: cream })
  for (let i = 0; i < 14; i++) {
    b.plane({ x: -474.32 + Math.sin(i * 13.8) * .51, z: -181.56 + Math.cos(i * 3.1 + i) * .47,
      y: tar.y + .012, w: .054, d: .037, ry: i * 4.2, color: i % 2 ? cream : brass })
  }
  // Laundry poles are on the far parapet so the sightline to the keeper stays open.
  for (const x of [-474, -466]) rail(b, point(x, 8.25, -187.65), point(x, 11.63, -187.65), .075, iron)
  // Festoon lights strung between the water tank and the house eaves.
  const cable = i => point(-474.56 + i * 1.49, 10.76 - .62 * Math.sin(i / 5 * Math.PI), -182.45 + i * .29)
  for (let i = 0; i < 5; i++) {
    const p = cable(i)
    rail(b, p, cable(i + 1), .025, iron)
    if (i) b.cone({ ...p, y: p.y - .1, r: .116, h: .22, seg: 5, color: '#ffdb6a' })
  }
  rail(b, point(-474, 11.45, -187.65), point(-466, 11.45, -187.65), .045, iron)
}

function pigeons(atlas) {
  const b = new MeshBuilder({}, atlas)
  const white = atlas.uv('white')
  const ranges = []
  for (let i = 0; i < 5; i++) {
    const start = b.vertCount
    const back = i % 2 ? '#a5b1c0' : '#e1e4de'
    const tail = point(0, .12, -.28), breast = point(0, .11, .18), belly = point(0, 0, 0)
    const peak = point(0, .235, -.015), head = point(0, .315, .116)
    const tri = (a, b1, c, tint) => b._tri(a, b1, c, tint, white, 1)
    for (const s of [-1, 1]) {
      const mid = point(.105 * s, .12, -.015)
      const neck = point(.065 * s, .215, .132)
      const eye = point(0, .235, .195)
      function face(a, c, d, tint) { s > 0 ? tri(a, c, d, tint) : tri(a, d, c, tint) }
      face(tail, peak, mid, back)
      face(mid, peak, breast, back)
      face(mid, belly, tail, iron)
      face(mid, breast, belly, back)
      face(breast, peak, neck, teal)
      face(peak, head, neck, navy)
      face(neck, head, eye, navy)
      face(breast, neck, eye, back)
      face(neck, eye, point(0, .208, .267), brass)
      const wing = point(.52 * s, .17, -.095)
      face(peak, wing, tail, back)
      face(tail, wing, peak, iron)
    }
    ranges.push({ start, end: b.vertCount })
  }
  return { b, ranges }
}

// The flight from the promenade shares the same model and wing stroke as
// the pigeons on the roof. Move the returned group along the street path.
export function buildFlock(atlas, material) {
  const { b, ranges } = pigeons(atlas)
  const geometry = b.build()
  geometry.boundingSphere.set(new THREE.Vector3(), 4)
  const positions = geometry.getAttribute('position')
  const rest = positions.array.slice()
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'willow-landing:promenade'
  function animate(time) {
    for (let i = 0; i < ranges.length; i++) {
      const { start, end } = ranges[i]
      const t = time * 2.2 + i
      const x = (i - 2) * 1.28 + .21 * Math.sin(t)
      const y = .23 * Math.cos(t)
      const flap = .26 * Math.sin(22 * time + i)
      for (let k = start; k < end; k++) {
        const j = k * 3
        positions.setXYZ(k, x + rest[j], y + rest[j+1] + (Math.abs(rest[j]) > .5 ? flap : 0),
          rest[j+2] - .84 * Math.abs(2 - i))
      }
    }
    positions.needsUpdate = true
  }
  animate(0)
  return { mesh, animate }
}

function flock(atlas, material) {
  const { b, ranges } = pigeons(atlas)
  const cloth = b.vertCount
  for (let i = 0; i < 6; i++) {
    const x = -473.85 + i * 1.2, y = 11.44, z = -187.65
    const patch = [point(x + .35, y - 1, z), point(x + 1.25, y - 1, z),
      point(x + .9, y, z), point(x, y, z)]
    const color = [cream, red, teal, brass, cream, blue][i]
    b.quad(patch, color)
    b.quad(patch.reverse(), color)
  }
  const geometry = b.build()
  // One bounded mesh for the whole flock, with no per-frame allocations.
  geometry.boundingSphere.set(new THREE.Vector3(-472, 11, -177), 15)
  const positions = geometry.getAttribute('position')
  const rest = positions.array.slice()
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'willow-landing:flock'
  let wasCalled = false, since = -Infinity, frozen = false
  function animate(time, called, still) {
    if (called !== wasCalled) {
      since = time
      wasCalled = called
      frozen = false
    }
    if (still && frozen) return
    frozen = still
    for (let i = 0; i < ranges.length; i++) {
      const { start, end } = ranges[i]
      const progress = still ? 1 : Math.min(1, Math.max(0, (time - since - i * .19) / 4))
      const t = called ? progress : 1 - progress
      const air = Math.sin(t * Math.PI)
      const x = (-478.3 + .65 * i) * (1 - t) - 469.7 * t - 1.2 * air
      const y = 9.95 - .45 * t + 5.4 * air
      const z = -182.13 * (1 - t) + (-170.12 + .98 * i) * t
      const flap = Math.sin(time * 22 + i) * air * .26
      const facing = called || t === 0 ? 1 : -1
      for (let k = start; k < end; k++) {
        const j = 3 * k
        const tip = Math.abs(rest[j]) > .5
        positions.setXYZ(k, x + facing * rest[j] * (tip ? .22 + .78 * air : 1), y + rest[j + 1] + (tip ? flap : 0),
          z + facing * rest[j + 2])
      }
    }
    for (let k = cloth; k < positions.count; k++) {
      const j = k * 3
      if (rest[j + 1] < 11) {
        const sway = still ? 0 : .14 * Math.sin(3.2 * time + rest[j])
        positions.setXYZ(k, rest[j] + sway, rest[j + 1], rest[j + 2] + sway)
      }
    }
    positions.needsUpdate = true
  }
  return { mesh, animate }
}

export function buildBlueLoft(scene, collision, atlas, materials) {
  const root = new THREE.Group()
  root.name = 'willow-landing'
  const b = new MeshBuilder({}, atlas)
  for (const buildingRoof of LOFT.surfaces.filter(s => s.kind === 'roof')) building(b, buildingRoof)
  courtyard(b)
  sashDetails(b)
  stairs(b)
  ironwork(b)
  pigeonHouse(b)
  roofLife(b)
  const block = new THREE.Mesh(b.build(), materials.opaque)
  block.name = 'willow-landing:blue-loft'
  const signs = enamel()
  signs.name = 'willow-landing:signs'
  const birds = flock(atlas, materials.opaque)
  root.add(block, signs, birds.mesh, createMural())
  root.visible = false
  scene.add(root)
  collision.addAll(loftColliders())
  return {
    update({ x, z, time, tier, reducedMotion, called = false, hidden = false }) {
      const dx = x - LOFT.center.x, dz = z - LOFT.center.z
      root.visible = !hidden && dx * dx + dz * dz < 72 * 72
      if (root.visible) birds.animate(time, called, reducedMotion || tier === 'performance')
    },
  }
}
