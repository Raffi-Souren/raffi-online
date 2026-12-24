/** Original street-vehicle kit: shaped sheet metal, wheel openings and glazed cabins.
 * All surfaces share the physical atlas so a complete vehicle remains one
 * instanced draw. The coarse variant removes small fittings and wheel detail.
 */
import * as THREE from 'three'
import { hexToRgb } from '../engine/state.js'
import { MeshBuilder } from './builder.js'

const v = (x, y, z) => ({ x, y, z })

function append(builder, geometry, color, tile) {
  const start = builder.vertCount, rgb = hexToRgb(color)
  const p = geometry.attributes.position, n = geometry.attributes.normal
  const index = geometry.index?.array || Array.from({ length: p.count }, (_, i) => i)
  const used = [...new Set(index)], remap = new Map(used.map((value, i) => [value, i]))
  for (const i of used) {
    builder.pos.push(p.getX(i), p.getY(i), p.getZ(i))
    builder.normals.push(n.getX(i), n.getY(i), n.getZ(i))
    const uv = builder.atlas.uvAt(tile, (p.getX(i) + p.getZ(i)) % 1 * .45 + .5, p.getY(i) % 1 * .45 + .5)
    builder.uvs.push(...uv)
    const shade = (n.getY(i) < -.5 ? .82 : 1) * (.71 + .29 * THREE.MathUtils.smoothstep(p.getY(i), .2, .91))
    builder.col.push(rgb.r * shade, rgb.g * shade, rgb.b * shade)
  }
  for (const i of index) builder.idx.push(start + remap.get(i))
  builder.vertCount += used.length
  geometry.dispose()
  return { start, end: builder.vertCount }
}

// Three subdivisions place vertices on the actual bevel rather than spending
// a uniform grid across the flat panels. Normals follow the rounded surface.
function rounded(builder, { x = 0, y = 0, z = 0, w, h, d, r = .04, color, tile, ry = 0 }) {
  r = Math.min(r, w * .45, h * .45, d * .45)
  const g = new THREE.BoxGeometry(1, 1, 1, 3, 3, 3)
  const p = g.attributes.position, n = g.attributes.normal
  const size = [w, h, d], normal = new THREE.Vector3(), point = new THREE.Vector3()
  const cs = Math.cos(ry), sn = Math.sin(ry)
  for (let i = 0; i < p.count; i++) {
    const src = [p.getX(i), p.getY(i), p.getZ(i)]
    const q = src.map((value, axis) => Math.sign(value) * (size[axis] / 2 - (Math.abs(value) > .4 ? 0 : r)))
    const core = q.map((value, axis) => THREE.MathUtils.clamp(value, -size[axis] / 2 + r, size[axis] / 2 - r))
    normal.set(q[0] - core[0], q[1] - core[1], q[2] - core[2]).normalize()
    point.set(core[0] + normal.x * r, core[1] + normal.y * r, core[2] + normal.z * r)
    p.setXYZ(i, x + point.x * cs + point.z * sn, y + point.y, z - point.x * sn + point.z * cs)
    n.setXYZ(i, normal.x * cs + normal.z * sn, normal.y, -normal.x * sn + normal.z * cs)
  }
  return append(builder, g, color, tile)
}

function range(builder, fn, color) {
  const start = builder.vertCount
  fn()
  const end = builder.vertCount, rgb = hexToRgb(color), channels = [rgb.r, rgb.g, rgb.b]
  const channel = channels.indexOf(Math.max(...channels)), shade = new Float32Array(end - start)
  for (let i = start; i < end; i++) shade[i - start] = builder.col[i * 3 + channel] / Math.max(channels[channel], 1e-6)
  return { start, end, shade }
}

function panel(builder, points, color, tile, inset = 0) {
  if (inset) {
    const centre = points.reduce((c, p) => v(c.x + p.x / 4, c.y + p.y / 4, c.z + p.z / 4), v(0, 0, 0))
    points = points.map(p => v(p.x + (centre.x - p.x) * inset, p.y + (centre.y - p.y) * inset, p.z + (centre.z - p.z) * inset))
  }
  builder.quad(points, color, tile)
}

// Reuse the four vertices of each narrow sun strip for the near, physical
// batch. The driver and dashboard must draw before the tinted glass in the
// same submission. The simulation mesh retains the open sight lines.
export function glazeCabin(geometry, panes) {
  const { position, color } = geometry.attributes
  const rgba = new THREE.BufferAttribute(new Float32Array(color.count * 4), 4)
  for (let i = 0; i < color.count; i++) rgba.setXYZW(i, color.getX(i), color.getY(i), color.getZ(i), 1)
  const indices = geometry.index.array
  for (let i = panes.length - 1; i >= 0; i--) {
    const { start, index, corners } = panes[i]
    for (const [j, point] of corners.entries()) {
      position.setXYZ(start + j, point.x, point.y, point.z)
      const top = point.y > (corners[0].y + corners[2].y) / 2
      rgba.setXYZW(start + j, .83, top ? 1.12 : 1, top ? 1.26 : 1.08, top ? .56 : .32)
    }
    const face = indices.slice(index, index + 6)
    indices.copyWithin(index, index + 6)
    indices.set(face, indices.length - 6)
  }
  geometry.setAttribute('color', rgba)
}

function rod(builder, a, b, width, color, tile, caps = true) {
  const start = builder.vertCount
  builder.cylinder({ r: width / 2, h: Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z), seg: 6, color, rect: tile, caps })
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(b.x - a.x, b.y - a.y, b.z - a.z).normalize())
  const p = new THREE.Vector3(), n = new THREE.Vector3()
  for (let i = start; i < builder.vertCount; i++) {
    const o = i * 3
    p.fromArray(builder.pos, o).applyQuaternion(q).add(new THREE.Vector3((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2))
    n.fromArray(builder.normals, o).applyQuaternion(q)
    p.toArray(builder.pos, o); n.toArray(builder.normals, o)
  }
}

function wheel(builder, { x, z, radius, width, side, detail, atlas, sport, utility }) {
  const start = builder.vertCount, seg = detail ? 24 : 10
  // Profile runs inboard to outboard. Keep both tyres closed at the disc,
  // spending the hidden second inboard bevel on a machined lip instead.
  const rings = detail
    ? [[-.5, .7], [-.34, 1], [.34, 1], [.5, .91], [.5, .715], [.555, .635]]
    : [[-.5, .7], [-.32, 1], [.32, 1], [.5, .7]]
  // Keep increasing X for both windings. Mirror the profile, not the normals.
  if (side < 0) {
    rings.reverse()
    for (const ring of rings) ring[0] *= -1
  }
  const P = (ring, a) => v(x + ring[0] * width, radius + Math.cos(a) * radius * ring[1], z + Math.sin(a) * radius * ring[1])
  for (let r = 0; r < rings.length - 1; r++) for (let s = 0; s < seg; s++) {
    const a = s / seg * Math.PI * 2, b = (s + 1) / seg * Math.PI * 2
    const points = [P(rings[r], a), P(rings[r], b), P(rings[r + 1], b), P(rings[r + 1], a)]
    const dr = (rings[r + 1][1] - rings[r][1]) * radius, dx = (rings[r + 1][0] - rings[r][0]) * width
    const len = Math.hypot(dr, dx), normals = [a, b, b, a].map(angle => v(-dr / len, Math.cos(angle) * dx / len, Math.sin(angle) * dx / len))
    const lip = detail && r === (side > 0 ? rings.length - 2 : 0)
    builder.quad(points, lip ? '#e3e2dc' : '#d2d2d2', atlas.uv(lip ? 'car-chrome' : 'car-rubber'), 1, 1, { normals })
  }
  const outerX = x + side * width * (detail ? .495 : .505)
  const disc = (r, color, offset = 0) => {
    for (let s = 0; s < seg; s++) {
      const a = s / seg * Math.PI * 2, b = (s + 1) / seg * Math.PI * 2
      const p0 = v(outerX + side * offset, radius + Math.cos(a) * r, z + Math.sin(a) * r)
      const p1 = v(outerX + side * offset, radius + Math.cos(b) * r, z + Math.sin(b) * r)
      builder._tri(v(outerX + side * offset, radius, z), side > 0 ? p0 : p1, side > 0 ? p1 : p0, color, atlas.uv('car-chrome'), 1)
    }
  }
  disc(radius * (detail ? .7 : .73), '#454b50')
  if (detail) {
    // The spoke tips meet the bevel. A dished centre shows the spin
    // through a glint even when the face is almost edge-on.
    const spokes = sport ? 7 : utility ? 6 : 5
    const half = sport ? .068 : utility ? .175 : .115
    const point = (r, angle, depth) => v(x + side * width * depth, radius + Math.cos(angle) * r * radius, z + Math.sin(angle) * r * radius)
    for (let s = 0; s < spokes; s++) {
      const a = s / spokes * Math.PI * 2
      const points = [point(.16, a - .16, .52), point(.65, a - half, .555), point(.65, a + half, .555), point(.16, a + .38, .52)]
      panel(builder, side > 0 ? points : points.toReversed(), '#ced2d3', atlas.uv('car-chrome'))
    }
    disc(radius * (utility ? .28 : .2), '#838b93', width * .045)
  } else disc(radius * .53, '#a0a6ab', .012)
  return { start, end: builder.vertCount, front: z > 0, pivot: { x, y: radius, z } }
}

// Smoked buckets sit below the deck. Only the two red lenses use the
// brake and damage channel. The clear and amber inserts stay unlit.
function rearLamp(b, { side, width, belt, rear, detail, inner }) {
  const red = '#f94a38', lamp = b.atlas.uv('taillamp')
  if (!detail) return range(b, () => b.box({
    x: side * width * .34, y: belt - .09, z: rear - .027, w: width * .24, h: .12, d: .065, color: red, rect: lamp,
  }), red)

  const rubber = b.atlas.uv('car-rubber'), chrome = b.atlas.uv('car-chrome')
  const point = (u, h, d) => v(side * width * u, belt - h, rear - d)
  const corners = (left, right, top, bottom, d) =>
    [point(right, bottom, d), point(left, bottom, d), point(left, top, d), point(right, top, d)]
  const lens = (points, color, tile) => panel(b, side > 0 ? points : points.toReversed(), color, tile)
  const back = corners(inner - .01, .468, .004, .17, 0)
  const face = corners(inner, .46, .022, .158, .07)
  for (let i = 0; i < 4; i++) {
    const next = (i + 1) % 4
    lens([back[i], back[next], face[next], face[i]], '#92959a', rubber)
  }
  lens(face, '#454d50', rubber)
  lens(corners(inner + .007, inner + .04, .043, .137, .073), '#dadbd3', chrome)
  lens(corners(.42, .453, .043, .137, .073), '#df741f', b.atlas.uv('white'))
  // One metal strip links the two lamp housings across the tailgate.
  if (side > 0) lens(corners(-inner, inner, .144, .159, .04), '#626c71', chrome)
  return range(b, () => {
    lens(corners(inner + .048, .413, .035, .082, .074), red, lamp)
    lens(corners(inner + .048, .413, .098, .145, .074), red, lamp)
  }, red)
}

// Size the wheel and both kinds of driver to the same headroom and footwell.
export function driverScale(seat) {
  return Math.min(1, (seat.y - .04) / 1.209, (seat.roof - seat.y - .09) / .20)
}

export function appendSteeringWheel(b, seat) {
  // The drive clip curls both index fingers around the rim, 43 cm in
  // front of the head. Use the same seated scale as player-character.
  const scale = driverScale(seat)
  const x = seat.x, y = seat.y - .23 * scale, z = seat.z + .43 * scale
  const rubber = b.atlas.uv('car-rubber'), chrome = b.atlas.uv('car-chrome')
  const rim = new THREE.TorusGeometry(.17 * scale, .022 * scale, 4, 12)
  append(b, rim.rotateX(.38).translate(x, y, z), '#232932', rubber)
  // Both ends of the column are inside the hub and dashboard.
  rod(b, v(x, y, z), v(x, seat.belt - .03, seat.cabFront - .04), .058, '#30353b', rubber, false)
  b.box({ x, y, z, w: .32 * scale, h: .028, d: .024, color: '#838f98', rect: chrome })
  b.box({ x, y, z, w: .12 * scale, h: .075 * scale, d: .05, color: '#343d46', rect: rubber })
}

// Hide daylight through both wheel wells, even at full droop.
export function appendWheelLiners(b, silhouette, clearance = .07) {
  const { wheelRadius: r, wheelbase, trackWidth, wheelWidth } = silhouette
  const top = 2 * r + clearance + .005, bottom = .7 * r - .025
  for (const side of [-1, 1]) for (const end of [-1, 1]) {
    b.box({ x: side * (trackWidth / 2 - wheelWidth / 2 - .025), y: (top + bottom) / 2, z: end * wheelbase / 2,
      w: .01, h: top - bottom, d: 2 * r + .43, faces: [side > 0 ? 'east' : 'west'],
      color: '#656976', rect: b.atlas.uv('car-rubber') })
  }
}

// Form the return under the fender from the same ring samples as the paint.
// The dark inner edge meets the liner behind the wheel, leaving room for
// the full suspension stroke. Both move with the shell, never with the tyre.
function wheelWells(b, arches, silhouette) {
  const inside = (silhouette.trackWidth - silhouette.wheelWidth) / 2 - .02
  const rubber = b.atlas.uv('car-rubber')
  for (const edge of arches) for (const side of [-1, 1]) {
    for (let i = 1; i < edge.length; i++) {
      const a = edge[i - 1], c = edge[i]
      const lip = [v(side * inside, a.y, a.z), v(side * a.x, a.y, a.z),
        v(side * c.x, c.y, c.z), v(side * inside, c.y, c.z)]
      b.quad(side > 0 ? lip : lip.toReversed(), '#a7acb5', rubber)
      for (const corner of [0, 3]) {
        const k = (b.vertCount - 4 + corner) * 3
        for (let j = 0; j < 3; j++) b.col[k + j] *= .31
      }
    }
  }
}

export function buildStreetVehicle({ archetype, appearance = {}, silhouette: S, length, width, paint, atlas, lighting, detail = true }) {
  const b = new MeshBuilder(lighting, atlas), white = atlas.uv('white'), metal = atlas.uv('car-paint')
  const rubber = atlas.uv('car-rubber'), chrome = atlas.uv('car-chrome'), glass = atlas.uv('car-glass')
  const [bodyColor, roofColor] = paint, wr = S.wheelRadius
  const van = archetype === 'van', bus = archetype === 'bus', truck = Boolean(S.boxBody), pickup = Boolean(S.bed)
  const sport = appearance.bodyStyle === 'sport' || archetype === 'coupe-sport' || archetype === 'grand-tourer'
  const suv = appearance.bodyStyle === 'suv'
  const wagon = archetype === 'wagon' || suv, hatch = archetype === 'compact'
  const utility = van || bus || truck || pickup
  const belt = bus ? 1.3 : truck ? 1.2 : pickup ? 1.08 : van ? 1.12 : suv ? 1.11 : sport ? .82 : .94
  const roof = bus ? 2.9 : van ? 2.3 : truck ? 2.35 : pickup ? 1.88 : suv ? 1.86 : sport ? 1.31 : hatch ? 1.52 : wagon ? 1.55 : 1.47
  const cabFront = length / 2 - S.hood.length + (van || bus ? .14 : 0)
  // On the two generated coupes sweep the rear glass back over the axle,
  // keeping the original hard point for the seat, wheel and door hinge.
  const fastback = sport && archetype !== 'grand-tourer'
  const cabinEnd = cabFront - S.cabin.length
  const cabRear = van || bus || wagon || hatch ? -length / 2 + .22 : cabinEnd - (fastback ? .65 : 0)
  const roofFront = cabFront - (bus ? .16 : van || truck ? .28 : sport ? .62 : .5)
  const roofRear = cabRear + (van || bus || wagon ? .12 : hatch ? .24 : fastback ? .65 : sport ? .45 : .34)
  // The car faces +Z, so its left seat is at positive local X. Anchor the
  // driver's head to the windshield, not the midpoint of a long truck bed.
  const driverSeat = { x: width * .21, y: (belt + roof) / 2,
    z: Math.max((fastback ? cabinEnd + .45 : roofRear) + .20, Math.min(roofFront - .42, cabFront - .67)),
    belt, roof, roofFront, roofRear, cabFront, cabRear }
  const cabW = width * .465, roofW = width * (van || bus || truck ? .438 : pickup ? .415 : .38)
  const hullRanges = [], cabinRanges = [], wheels = [], heads = [], tails = []
  // Only the near shell ever opens. Each fitting keeps its own paint slot,
  // but shares a hinge with its door's sheet metal and window.
  const hinge = cabFront - .05, latch = Math.max(cabRear + .07, driverSeat.z - .39)
  const door = side => detail && !bus ? { pivot: v(side * width * .48, wr, hinge), span: hinge - latch, ranges: [], angle: 0 } : null
  const driverDoor = door(1), passengerDoor = door(-1)
  function onDoor(side, start) { (side > 0 ? driverDoor : passengerDoor)?.ranges.push({ start, end: b.vertCount }) }
  const box = (o, color = '#24292d', tile = rubber) => b.box({ ...o, color, rect: tile })
  const round = (o, color = bodyColor, tile = metal) => detail ? rounded(b, { ...o, color, tile }) : box(o, color, tile)
  const marking = (index) => {
    const r = atlas.uv('fleet-markings'), du = (r.u1 - r.u0) / 2, dv = (r.v1 - r.v0) / 2
    const col = index % 2, row = 1 - Math.floor(index / 2), pad = .001
    return { ...r, u0: r.u0 + col * du + pad, u1: r.u0 + (col + 1) * du - pad, v0: r.v0 + row * dv + pad, v1: r.v0 + (row + 1) * dv - pad }
  }
  const sideDecal = (side, y, z, w, h, tile) => {
    const start = b.vertCount
    b.billboard({ x: side * (width / 2 + .009), y, z, w, h, ry: -side * Math.PI / 2, color: '#ffffff', rect: tile })
    onDoor(side, start)
  }

  // Longitudinal sheet-metal rings leave genuinely open wheel arches. The
  // floor pan is narrower and lower, so tires do not intersect a solid box.
  const archEnd = S.wheelbase / 2 + wr + .07
  const arches = [[], []]
  const sill = utility ? .25 : .21, apron = Math.max(sill, belt - .59)
  const dash = cabFront - .08, seatBack = Math.max(cabRear + .08, driverSeat.z - .52)
  hullRanges.push(range(b, () => {
    const zValues = new Set([-length / 2, -length / 2 + .1, length / 2 - .1, length / 2])
    if (pickup) zValues.add(cabRear)
    if (detail) { zValues.add(seatBack); zValues.add(dash) }
    if (driverDoor) { zValues.add(latch); zValues.add(hinge) }
    // Spend the straight sill's redundant divisions on the arch returns.
    const steps = detail ? 16 : 10
    for (let i = 1; i < steps; i++) zValues.add(-length / 2 + length * i / steps)
    for (const cz of [-S.wheelbase / 2, S.wheelbase / 2]) for (let i = 0; i <= (detail ? 14 : 6); i++) {
      const a = i / (detail ? 14 : 6) * Math.PI
      zValues.add(cz + Math.cos(a) * (wr + .07))
    }
    const zs = [...new Set([...zValues].filter(z => Math.abs(z) <= length / 2).map(z => Math.round(z * 1e6) / 1e6))].sort((a, b) => a - b)
    const pos = [], idx = [], left = [], right = []
    for (const z of zs) {
      const end = Math.max(0, (Math.abs(z) - (length / 2 - .32)) / .32)
      const w = width / 2 * (1 - .08 * end), top = belt - .08 * end
      // Raise the overhang gently to meet the lower bumper, leaving the
      // opening itself and the sill between the tires untouched.
      let bottom = sill + (apron - sill) * THREE.MathUtils.smoothstep(Math.abs(z), archEnd, length / 2)
      const dz = Math.abs(Math.abs(z) - S.wheelbase / 2), r = wr + .07
      const flare = 1 - THREE.MathUtils.smoothstep(dz, r, r + .14)
      const edge = w * .975 + Math.max(.024, S.trackWidth / 2 + S.wheelWidth * .6 - w * .975) * flare
      if (dz <= r + 1e-6) {
        bottom = Math.max(bottom, wr + Math.sqrt(Math.max(0, r * r - dz * dz)))
        arches[z > 0 ? 1 : 0].push(v(edge, bottom, z))
      }
      const sideMid = Math.max(bottom + .025, top - .11)
      for (const [x, y] of [[-edge, bottom], [-w, sideMid], [-w * .97, top - .03], [-w * .82, top + .025], [0, top + .04], [w * .82, top + .025], [w * .97, top - .03], [w, sideMid], [edge, bottom]]) pos.push(x, y, z)
    }
    for (let r = 0; r < zs.length - 1; r++) for (let j = 0; j < 8; j++) {
      const mid = (zs[r] + zs[r + 1]) / 2
      if (j === 3 || j === 4) {
        if (pickup && mid < cabRear) continue
        if (detail && mid > seatBack && mid < dash) continue
      }
      const a = r * 9 + j, c = (r + 1) * 9 + j
      const panel = driverDoor && mid > latch && mid < hinge
      const faces = panel && j >= 5 ? left : panel && j < 3 ? right : idx
      faces.push(a, c, c + 1, a, c + 1, a + 1)
    }
    // Remapping the panels separately duplicates only the vertices on the
    // seam. An open door cannot stretch a triangle still bound to the car.
    for (const faces of [idx, left, right]) {
      if (!faces.length) continue
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(faces); g.computeVertexNormals()
      const panel = append(b, g, bodyColor, metal)
      if (faces !== idx) onDoor(faces === left ? 1 : -1, panel.start)
    }
    // Close both ends of the shell, from the exact lower corners of
    // the terminal ring to behind the bumper. No detached side flaps.
    for (const side of [-1, 1]) {
      const z = side * length / 2, w = side * width * .46
      panel(b, [v(-w * .975, apron, z), v(w * .975, apron, z),
        v(w, belt - .19, z), v(-w, belt - .19, z)], bodyColor, metal)
    }
    round({ x: 0, y: belt - .23, z: length / 2 - .055, w: width * .97, h: .4, d: .18, r: .065 })
    round({ x: 0, y: belt - .23, z: -length / 2 + .055, w: width * .97, h: .4, d: .18, r: .065 })
  }, bodyColor))
  box({ x: 0, y: .24, z: 0, w: width * .7, h: .14, d: S.wheelbase + .3 })
  appendWheelLiners(b, S)
  if (detail) wheelWells(b, arches, S)

  // Performance keeps the glass strips and dark dashboard lip. The physical
  // batch can extend each strip to a whole pane with the same triangle count.
  const panes = [], glazing = []
  // A shallow crown sends a moving highlight across the glass as the
  // viewer passes. Keep the actual corners flush with the pillars.
  function windowPane(points, inset = 0) {
    const start = b.vertCount
    glazing.push(start)
    panel(b, points, '#ffffff', glass, inset)
    const tangent = new THREE.Vector3().subVectors(points[1], points[0]).normalize()
    const normal = new THREE.Vector3()
    for (let i = 0; i < 4; i++) {
      const j = (start + i) * 3
      normal.fromArray(b.normals, j).addScaledVector(tangent, i === 1 || i === 2 ? .071 : -.071)
      normal.y += i >= 2 ? .032 : -.032
      normal.normalize().toArray(b.normals, j)
    }
  }
  cabinRanges.push(range(b, () => {
    round({ x: 0, y: roof - .035, z: (roofFront + roofRear) / 2, w: roofW * 2 + .09, h: .105, d: roofFront - roofRear + .1, r: .045 }, roofColor)
    for (const side of [-1, 1]) {
      rod(b, v(side * cabW, belt, cabFront), v(side * roofW, roof - .055, roofFront), .065, roofColor, metal)
      rod(b, v(side * cabW, belt, cabRear), v(side * roofW, roof - .055, roofRear), utility ? .11 : .09, roofColor, metal)
    }
  }, roofColor))
  const front = [v(-cabW + .025, belt + .025, cabFront), v(cabW - .025, belt + .025, cabFront), v(roofW - .035, roof - .072, roofFront), v(-roofW + .035, roof - .072, roofFront)]
  const strip = (bottom, top, t) => v(bottom.x + t * (top.x - bottom.x),
    bottom.y + t * (top.y - bottom.y), bottom.z + t * (top.z - bottom.z))
  if (detail) {
    const [a, d, e, f] = front
    panel(b, [a, d, strip(d, e, .12), strip(a, f, .12)], '#1d2931', rubber)
    panes.push({ start: b.vertCount, index: b.idx.length, corners: [strip(a, f, .12), strip(d, e, .12), e, f] })
    windowPane([strip(a, f, .88), strip(d, e, .88), e, f])
    // Recess the cockpit below the belt. The hood used to continue
    // through the driver and would hide the lower half of the rim.
    box({ x: 0, y: sill + .04, z: (seatBack + dash) / 2,
      w: width * .84, d: dash - seatBack, h: .04, faces: ['up'] }, '#252d35')
    if (driverDoor) for (const side of [-1, 1]) box({ x: side * width * .45, y: sill + .04, z: (latch + hinge) / 2,
      w: width * .08, d: hinge - latch, h: .08, faces: ['up', side > 0 ? 'east' : 'west'] }, '#303b46')
    for (const z of [seatBack, dash]) {
      box({ x: 0, y: (belt + sill) / 2 + .045, z, w: width * .84, d: .035, h: belt - sill,
        faces: ['up', z === dash ? 'north' : 'south'] }, '#303b46')
    }
    appendSteeringWheel(b, driverSeat)
    // Seat backs are dark even when an empty car is seen against a bright sky.
    for (const side of [-1, 1]) {
      if (driverDoor) {
        const inside = side > 0 ? 'west' : 'east'
        const start = b.vertCount
        const bottom = 2 * wr + .07
        box({ x: side * width * .448, y: (belt + bottom) / 2, z: (latch + hinge) / 2,
          w: width * .066, h: belt - bottom, d: hinge - latch, faces: [inside, 'north', 'down'] }, '#303b46')
        box({ x: side * width * .448, y: (sill + bottom) / 2, z: (latch + S.wheelbase / 2 - wr - .07) / 2,
          w: width * .066, h: bottom - sill, d: S.wheelbase / 2 - wr - .07 - latch, faces: [inside, 'north', 'down'] }, '#303b46')
        box({ x: side * width * .41, y: belt - .16, z: latch + .45, w: .066, h: .07, d: .51,
          faces: ['up', inside, 'north', 'south'] }, '#51595e')
        box({ x: side * width * .407, y: belt - .083, z: latch + .52, w: .024, h: .026, d: .14,
          faces: ['up', inside, 'north', 'south'] }, '#a6adb0', chrome)
        onDoor(side, start)
      } else box({ x: side * width * .415, y: (belt + sill) / 2, z: (seatBack + dash) / 2,
        w: width * .01, h: belt - sill, d: dash - seatBack, faces: [side > 0 ? 'west' : 'east'] }, '#303b46')
      box({ x: side * driverSeat.x, y: belt, z: driverSeat.z - .21,
        w: .44, d: .11, h: (roof - belt) * .66, faces: ['up', 'south', 'west', 'east'] }, '#25313a')
    }
  } else {
    panel(b, front, '#10171b', rubber)
    windowPane(front.map(p => v(p.x, p.y + .004, p.z + .008)), .075)
  }
  const rear = [v(cabW - .02, belt, cabRear), v(-cabW + .02, belt, cabRear), v(-roofW + .035, roof - .08, roofRear), v(roofW - .035, roof - .08, roofRear)]
  if (!van && !truck && !pickup) {
    panel(b, rear, '#111a20', rubber)
    windowPane(rear.map(p => v(p.x, p.y + .004, p.z - .008)), .1)
  } else cabinRanges.push(range(b, () => panel(b, rear, roofColor, metal), roofColor))

  for (const side of [-1, 1]) {
    const sidePanel = (frontZ, rearZ, topFront, topRear, color, tile) => {
      const bottom = tile === glass ? belt + .055 : belt - .01
      // Swap left and right on the other side, keeping sky above pavement.
      const lower = z => v(side * (cabW + .006), bottom, z)
      const upper = z => v(side * (roofW + .015), roof - .085, z)
      const points = side > 0 ? [lower(frontZ), lower(rearZ), upper(topRear), upper(topFront)]
        : [lower(rearZ), lower(frontZ), upper(topFront), upper(topRear)]
      if (detail && tile === glass && frontZ > roofFront - .1) {
        panes.push({ start: b.vertCount, index: b.idx.length, corners: points.slice() })
        points[2] = strip(points[1], points[2], .09)
        points[3] = strip(points[0], points[3], .09)
      }
      const start = b.vertCount
      if (tile === glass) windowPane(points)
      else panel(b, points, color, tile)
      if (tile === glass && frontZ > roofFront - .1) onDoor(side, start)
    }
    if (van || truck || pickup) {
      const split = driverDoor ? latch : cabFront - Math.min(1.32, S.cabin.length - .12)
      sidePanel(cabFront - .08, split, roofFront - .045, Math.max(roofRear + .045, split + .02), '#ffffff', glass)
      cabinRanges.push(range(b, () => sidePanel(split, cabRear + .02, Math.max(roofRear + .045, split + .02), roofRear + .01, roofColor, metal), roofColor))
    } else if (bus) {
      const count = 7
      for (let i = 0; i < count; i++) {
        const f = cabFront - .08 - (cabFront - cabRear - .16) * i / count, r = cabFront - .08 - (cabFront - cabRear - .16) * (i + 1) / count
        sidePanel(f, r + .06, Math.min(roofFront - .025, f - .025), Math.max(roofRear + .025, r + .06), '#ffffff', glass)
      }
    } else {
      const split = driverDoor ? latch : THREE.MathUtils.clamp(cabFront - (sport ? 1.15 : .97), roofRear + .15, roofFront - .15)
      const post = Math.max(roofRear + .15, split)
      sidePanel(cabFront - .07, split + .035, roofFront - .05, post + .035, '#ffffff', glass)
      sidePanel(split - .035, cabRear + .09, post - .035, roofRear + .04, '#ffffff', glass)
      rod(b, v(side * (cabW + .012), belt + .03, split), v(side * (roofW + .025), roof - .075, post), .067, '#171e22', rubber)
    }
    if (driverDoor) {
      const strip = (a, z) => box({ x: side * (cabW + .018), y: belt + .015, z: (a + z) / 2,
        w: .026, h: .026, d: z - a, faces: ['up', 'east', 'west'] }, '#a6adb0', chrome)
      strip(cabRear + .02, latch)
      const start = b.vertCount
      strip(latch, hinge)
      onDoor(side, start)
    } else rod(b, v(side * (cabW + .018), belt + .015, cabRear + .02), v(side * (cabW + .018), belt + .015, cabFront - .02), .026, '#a6adb0', chrome)
    if (detail) {
      // Door shut lines, recessed handles, mirror stems and housings remain
      // dimensional at walking distance and disappear in the coarse mesh.
      const doors = sport || pickup || truck ? [cabFront - .95] : [cabFront - .82, cabRear + .48]
      for (const [i, centre] of doors.entries()) {
        const start = b.vertCount
        const z = !i && driverDoor ? latch + .2 : centre
        box({ x: side * width * .495, y: belt - .08, z, w: .018, h: .026, d: .17 }, '#b3b9bd', chrome)
        box({ x: side * width * .496, y: belt - .3, z: z - .2, w: .007, h: .42, d: .012 }, '#3b4246', rubber)
        if (!i) onDoor(side, start)
      }
      const mirror = b.vertCount
      rod(b, v(side * cabW, belt + .12, cabFront - .16), v(side * (width / 2 + .09), belt + .17, cabFront - .2), .044, '#292e32', rubber)
      hullRanges.push(range(b, () => round({ x: side * (width / 2 + .11), y: belt + .18, z: cabFront - .24, w: .19, h: .13, d: .27, r: .045 }), bodyColor))
      box({ x: side * (width / 2 + .115), y: belt + .18, z: cabFront - .382, w: .135, h: .085, d: .012 }, '#ffffff', glass)
      onDoor(side, mirror)
      rod(b, v(side * width * .49, .29, -S.wheelbase / 2 + wr + .09), v(side * width * .49, .29, S.wheelbase / 2 - wr - .09), .05, '#353d42', rubber)
    }
  }

  if (pickup) {
    // Meet the cab at its actual rear seam even with length variation.
    const bedLength = cabRear + length / 2 - .09, bedZ = cabRear - bedLength / 2
    const floor = belt - .14
    box({ x: 0, y: floor, z: bedZ, w: width * .88, h: .1, d: bedLength }, '#303638', rubber)
    hullRanges.push(range(b, () => {
      box({ x: 0, y: belt - .03, z: cabRear, w: cabW * 2, h: .24, d: .085 }, bodyColor, metal)
      for (const side of [-1, 1]) round({ x: side * width * .466, y: belt + .12, z: bedZ, w: .12, h: .34, d: bedLength, r: .03 })
      round({ x: 0, y: belt + .12, z: -length / 2 + .07, w: width * .92, h: .34, d: .13, r: .03 })
    }, bodyColor))
  }
  if (truck) {
    const z = -length / 2 + S.boxBody.length / 2 + .06
    // Preserve the cargo roof, but keep the floor and rail above the tyre
    // even with the larger box truck wheels at full compression.
    const floor = wr * 2 + .09, height = .85 + S.boxBody.height - floor
    round({ x: 0, y: floor + height / 2, z, w: width * .97, h: height, d: S.boxBody.length, r: .05 }, '#d2d1c9', metal)
    for (const side of [-1, 1]) box({ x: side * width * .49, y: floor + .08, z, w: .04, h: .1, d: S.boxBody.length }, '#929a9e', chrome)
    if (detail) for (let i = 0; i < 9; i++) box({ x: 0, y: 1 + i * .25, z: -length / 2 - .007, w: width * .9, h: .016, d: .018 }, '#7c8387', chrome)
  }
  if (van && detail) {
    const z = (cabRear + cabFront - 1.3) / 2
    for (const side of [-1, 1]) box({ x: side * width * .464, y: belt + .15, z, w: .016, h: .02, d: 1.75 }, '#778083', chrome)
  }
  if ((wagon || bus) && detail) for (const side of [-1, 1]) rod(b, v(side * roofW * .88, roof + .055, roofRear + .18), v(side * roofW * .88, roof + .055, roofFront - .15), .045, '#4b5357', rubber)

  if (appearance.taxi) {
    const z = (roofFront + roofRear) / 2
    box({ y: roof + .055, z, w: .74, h: .065, d: .38 }, '#30383a', rubber)
    box({ y: roof + .18, z, w: .66, h: .23, d: .26 }, '#eeb528', metal)
    for (const side of [-1, 1]) {
      b.billboard({ y: roof + .18, z: z + side * .136, w: .61, h: .20, ry: side > 0 ? 0 : Math.PI, color: '#ffffff', rect: marking(1) })
      sideDecal(side, belt - .19, cabFront - 1.05, .41, .41, marking(0))
      if (detail) for (let i = 0; i < 10; i++) {
        const start = b.vertCount, z = cabRear + .22 + i * .1
        box({ x: side * width * .497, y: belt - .07, z, w: .018, h: .045, d: .058 }, '#29302d', rubber)
        if (z > latch) onDoor(side, start)
      }
    }
  }
  if (appearance.rideshare && detail) {
    // Restrained service decal in the windshield corner and dark privacy glass.
    b.billboard({ x: -.48, y: belt + .12, z: cabFront - .075, w: .13, h: .085, color: '#bbbdb5', rect: white })
    for (const side of [-1, 1]) box({ x: side * width * .487, y: belt - .19, z: 0, w: .02, h: .025, d: S.wheelbase - .25 }, '#a4acae', chrome)
  }
  if (appearance.track) {
    const stripe = appearance.stripe || '#234439'
    // Narrow painted bands and a modest track wing distinguish the one rare
    // weekend car without adding a separate transparent decal material.
    for (const side of [-1, 1]) {
      b.plane({ x: side * .18, y: belt + .049, z: (length / 2 + cabFront) / 2 - .10, w: .12, d: Math.max(.12, length / 2 - cabFront - .28), color: stripe, rect: metal })
      sideDecal(side, belt - .14, cabFront - .94, .40, .34, marking(2))
      box({ x: side * width * .38, y: belt + .12, z: -length / 2 + .30, w: .05, h: .29, d: .13 }, '#26342f', rubber)
    }
    box({ y: belt + .29, z: -length / 2 + .29, w: width * .92, h: .055, d: .31 }, stripe, metal)
    box({ y: .245, z: length / 2 + .12, w: width * .93, h: .055, d: .24 }, '#25312d', rubber)
    if (detail) for (const side of [-1, 1]) for (let i = 0; i < 3; i++) box({ x: side * width * .4, y: belt + .025, z: cabFront + .17 + i * .065, w: .16, h: .015, d: .025 }, '#24332c', rubber)
  }
  if (appearance.delivery) {
    const z = -length / 2 + S.boxBody.length / 2 + .06
    for (const side of [-1, 1]) {
      b.billboard({ x: side * width * .493, y: 2.1, z, w: 1.55, h: 1.05, ry: -side * Math.PI / 2, color: '#ffffff', rect: marking(3) })
      box({ x: side * width * .492, y: 1.21, z, w: .016, h: .12, d: S.boxBody.length - .12 }, '#34534a', metal)
    }
  }

  // Recessed grille, bumper valance, plates and separate light housings.
  const bumpers = {}
  for (const side of [-1, 1]) {
    const z = side * (length / 2 + .048), start = b.vertCount
    round({ x: 0, y: belt - .27, z, w: width * .91, h: .19, d: .12, r: .045 }, '#737d85', rubber)
    if (detail) {
      const plate = (y, depth, w, h, color, tile) => box({ y: belt - y, z: z + side * depth,
        w, h, d: .01, faces: [side > 0 ? 'south' : 'north'] }, color, tile)
      // Keep the trim and plate on the breakaway bumper, including its
      // recessed dark surround and the narrow enamel band.
      plate(.224, .057, width * .86, .014, sport ? '#555c62' : '#b1b5b8', chrome)
      plate(.274, .06, .38, .16, '#373836', rubber)
      plate(.274, .063, .329, .13, '#e2dac0', white)
      plate(.228, .066, .329, .018, '#334455', white)
    }
    bumpers[side > 0 ? 'front' : 'rear'] = { start, end: b.vertCount }
  }
  round({ x: 0, y: belt - .085, z: length / 2 + .06, w: width * .46, h: .2, d: .07, r: .028 }, '#a4aaad', chrome)
  box({ x: 0, y: belt - .085, z: length / 2 + .102, w: width * .415, h: .14, d: .012 })
  if (detail) for (let i = -2; i <= 2; i++) box({ x: i * width * .075, y: belt - .085, z: length / 2 + .115, w: .018, h: .13, d: .012 }, '#939a9f', chrome)
  if (detail) {
    // The lower intake and outlets belong to the apron. They stay on
    // the body when a bumper drops and fold with the surrounding metal.
    const vent = (x, front, w, h, depth, color, tile) => {
      const y = belt - .48, z = front * (length / 2 + depth)
      const corners = [v(x - w, y - h, z), v(x + w, y - h, z),
        v(x + w * .83, y + h, z), v(x - w * .83, y + h, z)]
      panel(b, front > 0 ? corners : corners.toReversed(), color, tile)
    }
    vent(0, 1, width * (sport ? .35 : .26), .053, .006, '#636466', rubber)
    vent(0, 1, width * (sport ? .32 : .23), .006, .009, '#515656', chrome)
    if (!utility) for (const side of sport ? [-1, 1] : [-1]) {
      const x = side * width * .3
      vent(x, -1, .115, .052, .006, '#777f81', chrome)
      vent(x, -1, .102, .039, .009, '#373d42', rubber)
    }
  }
  for (const side of [-1, 1]) {
    const x = side * width * .34
    round({ x, y: belt - .055, z: length / 2 + .025, w: width * .23, h: .15, d: .115, r: .037 }, '#222c33', rubber)
    const head = (offset, w, color, tile) => box({ x: x + side * width * offset, y: belt - .05,
      z: length / 2 + .089, w: width * w, h: .072, d: .014 }, color, tile)
    if (detail) head(.085, .025, '#e78d36', white)
    heads.push(range(b, () => {
      const light = atlas.uv('headlamp')
      if (detail) {
        head(-.063, .071, '#e3e8e8', light)
        head(.021, .081, '#e3e8e8', light)
      } else head(0, .195, '#e3e8e8', light)
    }, '#e3e8e8'))
    tails.push(rearLamp(b, { side, width, belt, rear: -length / 2, detail, inner: sport ? .15 : utility ? .27 : .215 }))
  }
  let strobe = null, strobeB = null
  const strobeColors = S.strobe?.colors?.length === 2 ? S.strobe.colors.slice() : null
  if (strobeColors) {
    // A patrol car's light bar: two halves that flash in turn.
    const half = S.strobe.width / 2, z = (roofRear + roofFront) / 2
    strobe = range(b, () => round({ x: -half / 2 - .01, y: roof + .1, z, w: half - .02, h: S.strobe.height, d: .24, r: .04 }, strobeColors[0], atlas.uv('beacon')), strobeColors[0])
    strobeB = range(b, () => round({ x: half / 2 + .01, y: roof + .1, z, w: half - .02, h: S.strobe.height, d: .24, r: .04 }, strobeColors[1], atlas.uv('beacon')), strobeColors[1])
  } else if (S.strobe) strobe = range(b, () => round({ x: 0, y: roof + .1, z: (roofRear + roofFront) / 2, w: S.strobe.width, h: S.strobe.height, d: .24, r: .04 }, S.strobe.color, atlas.uv('beacon')), S.strobe.color)
  for (const side of [-1, 1]) for (const z of [-S.wheelbase / 2, S.wheelbase / 2]) wheels.push(wheel(b, { x: side * S.trackWidth / 2, z, radius: wr, width: S.wheelWidth, side, detail, atlas, sport, utility }))
  // No alpha blob is embedded in the body: physical tire contact and the
  // renderer's cheap fallback shadow own grounding without translucent faces.
  const geometry = b.build()
  return { geometry, driverSeat, driverDoor, passengerDoor, apron, panes, glazing, windshield: front, paintRanges: { hull: hullRanges, cabin: cabinRanges }, wheels, lights: { head: heads, tail: tails }, bumpers, strobe, strobeB, strobeColors, roofHeight: roof,
    basePositions: new Float32Array(geometry.attributes.position.array), baseNormals: new Float32Array(geometry.attributes.normal.array) }
}
