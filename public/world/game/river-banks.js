/** East River waterfront. Metres, east is +X and north is −Z.
 * The skyline and its reflection share the same city blocks. */
const crossings = [
  { z: 100, road: 26, top: 75, width: 22, stone: true },
  { z: -390, road: 32, top: 88, width: 19, stone: false },
]

function seeded(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

export function skylineBoxes() {
  const next = seeded(718)
  const blocks = []
  // Across the water the old financial district climbs in deep setbacks.
  // This bank starts with brick warehouses, then glass on the high ground.
  for (const side of [-1, 1]) {
    for (const [row, offset] of [181, 240, 319, 420].entries()) {
      let z = -880
      while (z < 880) {
        const w = 24 + next() * (row ? 19 : 8)
        const d = 22 + next() * (row ? 29 : 16)
        const x = side * (offset + 10 * next())
        z += d / 2
        const ridge = Math.exp(-(((z + (side < 0 ? 88 : 280)) / 336) ** 2))
        const slope = side < 0 ? 1 : .63
        const h = 3.5 * Math.ceil(row
          ? 5 + (row + 2) * slope * (1 + 1.7 * ridge) * (1 + next() ** 2 * 4)
          : side < 0 ? 6 + next() * 12 : 3 + next() * 5)
        if (row > 1 || crossings.every(span => Math.abs(z - span.z) > 19 + d / 2)) {
          blocks.push({ x, z, w, h, d })
        }
        z += d / 2 + 3 + 13 * next()
      }
    }
  }
  return blocks
}

// Seamless blocks of sixteen floors. Window lights and blinds are drawn once,
// so a tower with hundreds of offices still needs just four textured quads.
function facade(T, style, night) {
  const next = seeded(220 + style)
  const size = 256
  const pixels = new Uint8Array(size * size * 4)
  const wall = [0xbb7757, 0xcfc5ab, 0x667890, 0x9fbfca][style]
  const glass = style >= 2
  const paint = (x, y, w, h, rgb, shade) => {
    const r = Math.min(255, (rgb >> 16) * shade)
    const g = Math.min(255, (rgb >> 8 & 255) * shade)
    const b = Math.min(255, (rgb & 255) * shade)
    for (let j = y; j < y + h; j++) {
      let i = (j * size + x) * 4
      for (let k = 0; k < w; k++) {
        pixels[i++] = r
        pixels[i++] = g
        pixels[i++] = b
        pixels[i++] = 255
      }
    }
  }
  const shade = 1 - .79 * night
  for (let y = 0; y < size; y += 16) {
    const occupied = .11 + .43 * next()
    for (let x = 0; x < size; x += 16) {
      const lit = next() < occupied && night > .14
      const tint = lit ? (next() < .78 ? 0xffbd64 : 0xfff4cf)
        : glass ? 0x89acc5 : 0x344656
      const energy = lit ? (.42 + .92 * night) * (.56 + .62 * next())
        : (.63 + .41 * next()) * shade
      paint(x, y, 16, 16, wall, shade * (.87 + .13 * next()))
      paint(x, y, 16, 1, 0x263447, shade)
      paint(x, y + 1, 16, 1, wall, shade * 1.17)
      const offset = glass ? 1 : 3
      const width = 16 - 2 * offset
      paint(x + offset, y + 3, width, 11, tint, energy)
      paint(x + offset, y + 12, width, 2, tint, .69 * energy)
      if (!glass) paint(x + 8, y + 3, 1, 11, wall, .68 * shade)
      else paint(x, y + 2, 1, 14, wall, shade * 1.31)
    }
  }
  const map = new T.DataTexture(pixels, size, size)
  map.colorSpace = T.SRGBColorSpace
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.generateMipmaps = true
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.needsUpdate = true
  return map
}

export function makeBanks(T, scene, { night, sun, quality }) {
  const banks = new T.Group()
  banks.name = 'east-river:banks'
  scene.add(banks)
  const next = seeded(11201)
  const sides = [-1, 1]
  const batches = new Map()
  const halos = [], hues = []
  const sunset = Math.max(0, 1 - sun.y * 1.9) * (1 - night)
  const ambient = new T.Color(.39, .46, .56).lerp(new T.Color(.043, .069, .155), night)
  const direct = new T.Color(1.08, 1 - .46 * sunset, .92 - .6 * sunset).multiplyScalar(1 - night)
  const lighting = new T.Color(), white = new T.Color(0xffffff)
  const amber = new T.Color(.65, .36, .12).multiplyScalar(night)
  const blue = new T.Color(.21, .53, .74).multiplyScalar(night)
  const colour = new T.Color()
  const a = new T.Vector3(), b = new T.Vector3()
  const normal = new T.Vector3()
  let group = 'city'
  function face(tint, p, q, r, s, style = -1, width = 1, height = 1) {
    const key = style < 0 ? group : 'fronts-' + style
    if (!batches.has(key)) batches.set(key, { positions: [], colors: [], index: [], uv: [], style })
    const batch = batches.get(key)
    const base = batch.positions.length / 3
    const up = a.fromArray(q).sub(b.fromArray(p))
    const right = b.fromArray(r).sub(normal.fromArray(p))
    normal.crossVectors(up, right).normalize()
    const sunlit = Math.max(0, sun.dot(normal))
    if (style >= 0) {
      const x = (Math.round(p[0] + p[2]) % 16) / 16
      const y = Math.round(p[1] / 3.5) / 16
      const u = x + Math.max(1, Math.round(width / 2.55)) / 16
      const v = y + Math.max(1, Math.round(height / 3.5)) / 16
      batch.uv.push(x, y, u, y, u, v, x, v)
    }
    colour.set(tint)
    if (group !== 'lamps') {
      lighting.copy(direct).multiplyScalar(sunlit).add(ambient)
      if (style >= 0) lighting.lerp(white, night)
      // Floods wash the upper stone and steel. The deck stays in silhouette.
      const peak = Math.max(p[1], q[1], r[1])
      if (group === 'arches' && peak > 33) lighting.add(amber)
      if (group === 'truss' && peak > 39) lighting.add(blue)
      colour.multiply(lighting)
    }
    batch.positions.push(...p, ...q, ...r)
    batch.index.push(base, base + 1, base + 2)
    if (s) {
      batch.positions.push(...s)
      batch.index.push(base, base + 2, base + 3)
    }
    for (let i = 0; i < (s ? 4 : 3); i++) {
      const gain = style < 0 ? 1 : i < 2 ? .64 : 1.03
      batch.colors.push(colour.r * gain, colour.g * gain, colour.b * gain)
    }
  }
  function box(tint, x, y, z, w, h, d, style = -1) {
    const lo = y - h / 2, hi = y + h / 2
    const x0 = x - w / 2, x1 = x + w / 2
    const z0 = z - d / 2, z1 = z + d / 2
    const p = [x0, lo, z0], q = [x1, lo, z0], r = [x1, lo, z1], s = [x0, lo, z1]
    const a = [x0, hi, z0], b = [x1, hi, z0], c = [x1, hi, z1], e = [x0, hi, z1]
    face(tint, q, p, a, b, style, w, h)
    face(tint, s, r, c, e, style, w, h)
    face(tint, p, s, e, a, style, d, h)
    face(tint, r, q, b, c, style, d, h)
    face(style >= 0 ? 0x70695f : tint, e, c, b, a)
    if (style < 0) face(tint, p, q, r, s)
  }

  for (const { x, z, w, h, d } of skylineBoxes()) {
    const brick = Math.abs(x) < 205
    const style = brick ? (x > 0 ? 0 : 1) : Math.floor(next() * 3) + 1
    const tint = [0xd9d2cf, 0xf1f5ff, 0xf4dfc8, 0xd6e1df, 0xe4cdba][Math.floor(next() * 5)]
    const roof = style < 2 ? 0xc1b5a2 : 0x638093
    if (h > 70) {
      box(tint, x, .35 * h, z, w, .7 * h, d, style)
      box(tint, x, .85 * h, z, .78 * w, .3 * h, .78 * d, style)
      box(roof, x, h + 1, z, w * .79, 2, d * .79)
      if (h > 122) {
        box(tint, x, h + 6, z, w * .5, 11, d * .5, style)
        box(roof, x, h + 23, z, 1.65, 24, 1.65)
      }
    } else {
      box(tint, x, h / 2, z, w, h, d, style)
      box(roof, x, h, z, w + .5, .95, d + .5)
      if (brick && next() < .53) tank(x, h, z)
    }
  }

  function tank(x, h, z) {
    for (const s of sides) {
      box(0x3b3643, x + s * 1.7, h + 1.9, z, .45, 3.8, 2.5)
    }
    for (let i = 0; i < 8; i++) {
      const t = i * Math.PI / 4, u = t + Math.PI / 4
      const p = (a, y, radius = 2.8) => [x + Math.cos(a) * radius, h + y, z + Math.sin(a) * radius]
      face(0x97583a, p(u, 3.2), p(t, 3.2), p(t, 8.5), p(u, 8.5))
      face(0x413c41, p(u, 8.5), p(t, 8.5), [x, h + 10, z])
      face(0x3b3643, p(u, 7.6, 2.84), p(t, 7.6, 2.84), p(t, 7.8, 2.84), p(u, 7.8, 2.84))
    }
  }

  // Triangular steel sections read from below and edge-on at water level.
  function beam(tint, p, q, radius) {
    const t = new T.Vector3().fromArray(q).sub(new T.Vector3().fromArray(p)).normalize()
    const u = new T.Vector3(0, 1, 0)
    if (Math.abs(t.y) > .95) u.set(0, 0, 1)
    u.cross(t).normalize().multiplyScalar(radius)
    const v = new T.Vector3().crossVectors(t, u)
    const at = (pt, i) => {
      const angle = i * Math.PI * 2 / 3
      return new T.Vector3().fromArray(pt)
        .addScaledVector(u, Math.cos(angle)).addScaledVector(v, Math.sin(angle)).toArray()
    }
    for (let i = 0; i < 3; i++) face(tint, at(p, i), at(p, i + 1), at(q, i + 1), at(q, i))
  }
  function bulb(x, y, z, size, tint = 0xffcf79) {
    const before = group
    group = 'lamps'
    face(tint, [x - size, y, z], [x, y - size, z], [x + size, y, z], [x, y + size, z])
    face(tint, [x, y, z - size], [x, y - size, z], [x, y, z + size], [x, y + size, z])
    if (quality.atmosphere && night > .1) {
      halos.push(x, y, z)
      hues.push(colour.r, colour.g, colour.b)
    }
    group = before
  }
  for (const { z, road, top, width, stone } of crossings) {
    group = stone ? 'arches' : 'truss'
    const wall = stone ? 0xceae86 : 0x6795b1
    const cap = stone ? 0xf3d8af : 0xbad2d0
    const steel = stone ? 0x534745 : 0x345d72
    const cable = stone ? 0x5a5047 : 0x668798
    box(steel, 0, road, z, 464, 2.4, width)
    for (const side of sides) {
      const x = side * 131
      box(0x524e48, x, 2.5, z, 12, 8, 34)
      box(0x786858, x, road / 2 + 3, z, 10, road - 5, 31)
      box(0xb39878, x, 7, z, 11.3, 1.4, 33)
      box(wall, x, top - 5, z, 8.5, 9, 31)
      box(cap, x, top - 1.8, z, 9.2, 1.6, 32)
      for (const offset of [-13, 0, 13]) {
        if (offset === 0 && !stone) continue
        const h = top - road
        box(wall, x, road + h * .5, z + offset, 8.5, h, 4.3)
        box(cap, x, top - .1, z + offset, 9.2, 1.8, 4.8)
        box(cap, x, road + 9, z + offset, 9.1, 1.3, 4.8)
        box(steel, x, top + 1.7, z + offset, 1.4, 2.1, 1.4)
        bulb(x, top + 3, z + offset, .87, 0xff6941)
      }
      for (const s of sides) {
        if (stone) {
          for (const c of sides) {
            const center = z + c * 6.5
            const knee = [x, top - 20, center + s * 4.7]
            const point = [x, top - 9, center]
            for (const dx of [-4.25, 4.25]) {
              face(wall, [x + dx, knee[1], knee[2]], [x + dx, top - 9, knee[2]], [x + dx, point[1], center])
            }
            face(wall, [x - 4.25, knee[1], knee[2]], [x + 4.25, knee[1], knee[2]],
              [x + 4.25, point[1], center], [x - 4.25, point[1], center])
            const dx = x - side * 4.4
            beam(cap, [dx, knee[1], knee[2]], [dx, point[1], center], .54)
          }
        } else {
          const dx = x + s * 4.25
          for (const dir of sides) {
            beam(steel, [dx, road + 2, z + dir * 12], [dx, top - 10, z - dir * 12], 1.2)
          }
        }
      }
      const edge = z + side * width / 2
      box(cap, 0, road + 1.3, edge, 462, .65, .72)
      box(steel, 0, road + 4, edge, 462, .58, .58)
      for (let i = -33; i <= 33; i++) {
        const dx = i * 7
        for (const dir of sides) beam(steel, [dx, road + 1.3, edge], [dx + 3.5 * dir, road + 4, edge], .28)
        if (i % 3 === 0) {
          beam(steel, [dx, road + 3.9, edge], [dx, road + 7, edge], .19)
          bulb(dx, road + 7, edge, .51)
        }
      }
      // The deck is clear between the piers. The stays fan out towards
      // midspan while the hangers meet a continuous parabolic main cable.
      for (const dir of sides) {
        const summit = [dir * 131, top, edge]
        for (let i = 1; i < 10; i++) {
          beam(cable, summit, [dir * (131 - 8 * i), road + 4, edge], .143)
        }
        for (const outer of [false, true]) {
          const count = outer ? 11 : 16
          let last = summit
          for (let i = 1; i <= count; i++) {
            const t = i / count
            const x = dir * (131 + (outer ? 96 : -131) * t)
            const y = road + 7 + (top - road - 7) * (1 - t) ** 2
            const point = [x, y, edge]
            beam(cable, last, point, .72)
            beam(steel, [x, road + 4, edge], point, .216)
            if (night > .1 && (dir > 0 || x !== 0)) {
              bulb(x, y + .78, edge, .72, stone ? 0xffbb61 : 0x91dfff)
            }
            last = point
          }
        }
      }
    }
    for (let i = -20; i <= 20; i++) {
      box(steel, i * 11, road - 1.65, z, .76, .95, width)
    }
  }

  function tree(x, z) {
    const y = 6 + 3.8 * next()
    const tint = [0x5c8d3b, 0x99a24e, 0x378161, 0x33754d][Math.floor(4 * next())]
    const r = y * (.41 + .18 * next())
    beam(0x473b2f, [x, 2, z], [x, y, z], .36)
    const upper = [x + .2 * r, y + r, z]
    const lower = [x, y - r * .59, z]
    const crown = [], skirt = []
    for (let i = 0; i < 7; i++) {
      const theta = y + i * Math.PI * 2 / 7
      const w = (.86 + .32 * next()) * r
      skirt.push([x + w * Math.cos(theta), y - next() * .39 * r, z + w * Math.sin(theta)])
      crown.push([x + .75 * w * Math.cos(theta + .33), y + (.35 + .42 * next()) * r,
        z + .75 * w * Math.sin(theta + .33)])
    }
    for (let i = 0; i < 7; i++) {
      const j = (i + 1) % 7
      face(tint, crown[j], crown[i], upper)
      face(tint, skirt[j], skirt[i], crown[i], crown[j])
      face(0x295939, skirt[i], skirt[j], lower)
    }
  }
  function jetty(side, z, number) {
    const deck = 2.27
    box(0x533b36, 133 * side, deck - .39, z, 20, .78, 37)
    box(0xb98b61, 133 * side, deck, z, 20.3, .22, 37.4)
    for (let k = -3; k <= 3; k++) {
      const h = k % 2 ? 3.2 : 3.8
      const dz = z + k * 6
      box(0x473d37, 123 * side, h * .5 - 1, dz, .8, h + 2, .8)
      box(0xd5c9af, 123 * side, h, dz, .92, .23, .92)
      box(0x343135, 132 * side, .6, dz, .7, 3, .7)
      if (k % 2 === 0 && night > .1) bulb(123 * side, h + .23, dz, .32)
    }
    box(0x22303a, 123 * side, 3.28, z, .13, .12, 36)
    for (const offset of sides) {
      const dz = z + offset * 13
      box(0xb68447, 127 * side, 2.94, dz, .85, .2, 3.3)
      for (const k of sides) box(0x25292b, 127 * side, 2.65, dz + k, .62, .57, .18)
    }
    if (number % 2) {
      const fabric = side > 0 ? 0xe65731 : 0x238b92
      for (const dz of [-6, 0, 6]) {
        box(0xffedc3, 134 * side, 4.6, z + dz, .15, 4.56, .16)
        const peak = [134 * side, 6.8, z + dz]
        const corners = [[-2,-2], [2,-2], [2,2], [-2,2]]
        for (let i = 0; i < 4; i++) {
          const edge = j => [134 * side + corners[j][0], 5.6, z + dz + corners[j][1]]
          face(i % 2 === 0 ? fabric : 0xfff2df, edge((i + 1) % 4), edge(i), peak)
        }
      }
    } else {
      // Ferry shelter and slatted windbreak.
      for (const dx of sides) {
        for (const dz of [-9, -3, 3, 9]) box(0x2d3d49, (132 + dx * 3) * side, 4.6, z + dz, .23, 4.8, .23)
      }
      box(0x356876, 132 * side, 7.2, z, 8, .62, 21)
      box(0xdcd8b3, 132 * side, 6.94, z, 8.4, .17, 21.4)
      for (let i = 0; i < 6; i++) box(0x9b7044, 135 * side, 3.1 + .53 * i, z, .32, .34, 18)
    }
  }
  for (const side of sides) {
    group = side === 1 ? 'heights' : 'quay'
    box(0x514c4a, side * 367, -1.25, 0, 454, 7.5, 2100)
    box(0x9f9a94, side * 151, 2.55, 0, 23, .31, 1700)
    box(0x254350, side * 140, .19, 0, .44, .76, 1700)
    box(0x6b803a, side * 157, 2.87, 0, 15, .46, 1700)
    box(0x493227, side * 140, 3.75, 0, .23, .19, 1700)
    for (let i = -42; i <= 42; i++) {
      const z = 16 * i
      box(0x242d36, side * 140, 2.56, z, .56, 2.55, .52)
      box(0x635e58, side * 140, 1.2, z, .94, 2.44, .82)
      if (i % 2) {
        box(0x343b42, side * 145, 5, z + 3, .22, 5, .22)
        box(0x364451, side * 145, 7.8, z + 3, 1.06, .24, 1.06)
        bulb(side * 145, 7.34, z + 3, .51)
      }
      if (crossings.some(span => Math.abs(z - span.z) <= 25)) continue
      tree(side * (149 + 5 * next()), z + 6 * next())
      tree(side * (155 + 3 * next()), z + 9 + 4 * next())
    }
    const piers = side > 0 ? [-526, -304, -102, 26, 218, 424] : [-475, -205, -43, 184, 337, 515]
    piers.forEach((z, i) => jetty(side, z, i))
    // A second shore closes the river beyond its playable turns.
    group = 'inlet'
    box(0x514c4a, 0, 1, side * 742, 290, 4, 190)
    for (let i = -12; i <= 12; i++) {
      const h = 25 + 92 * next() ** 2
      box(0xc0cfe7, i * 26, h / 2 - 2, side * (740 + 60 * next()), 24, h + 6, 27, i % 3 ? 2 : 1)
    }
  }

  if (halos.length) {
    // One batch of soft glows, independent of scene lights and post effects.
    const pixels = new Uint8Array(32 * 32 * 4).fill(255)
    for (let i = 0; i < 1024; i++) {
      const d = Math.hypot(i % 32 - 15.5, (i >> 5) - 15.5)
      pixels[i * 4 + 3] = 255 * Math.max(0, 1 - d / 16) ** 3
    }
    const map = new T.DataTexture(pixels, 32, 32)
    map.magFilter = map.minFilter = T.LinearFilter
    map.needsUpdate = true
    const points = new T.BufferGeometry()
    points.setAttribute('position', new T.Float32BufferAttribute(halos, 3))
    points.setAttribute('color', new T.Float32BufferAttribute(hues, 3))
    const glow = new T.Points(points, new T.PointsMaterial({ size: 12, map, vertexColors: true,
      transparent: true, opacity: night * .83, blending: T.AdditiveBlending, depthWrite: false }))
    glow.name = 'river:glow'
    banks.add(glow)
  }

  // The gulls bank as a flock, in a slow turn just above the ferry channel.
  const flocks = []
  if (quality.atmosphere && night < .8) {
    for (let j = 0; j < 3; j++) {
      group = 'gulls-' + j
      for (let i = -3; i <= 3; i++) {
        const x = i * (3.4 + next()), y = 11 + next() * 3, z = Math.abs(i) * 2.4 + next()
        for (const dir of sides) {
          const elbow = [x + .52 * dir, y + .24, z]
          const edge = [x + .52 * dir, y + .21, z + .28]
          face(0xf6f2e7, [x, y, z - .24], elbow, edge, [x, y, z + .46])
          face(0x283540, elbow, [x + dir * 1.15, y + next() * .38, z + .4], edge)
        }
      }
    }
  }

  for (const [key, { positions, colors, index, uv, style }] of batches) {
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    if (uv.length) geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    geometry.setIndex(index)
    const material = new T.MeshBasicMaterial({ side: T.DoubleSide, vertexColors: true,
      map: style >= 0 ? facade(T, style, night) : null })
    const mesh = new T.Mesh(geometry, material)
    mesh.name = 'river:' + key
    banks.add(mesh)
    if (key.startsWith('gulls-')) flocks.push(mesh)
  }
  function update(time) {
    for (let i = 0; i < flocks.length; i++) {
      const yaw = time * (.14 + .02 * i) + i * 2.2
      const flock = flocks[i]
      flock.position.set(44 * Math.cos(yaw), Math.sin(time + i), 236 - i * 260 - 44 * Math.sin(yaw))
      flock.rotation.set(0, yaw, .095 * Math.sin(yaw * 2), 'YXZ')
    }
  }
  update(0)
  return { update }
}
