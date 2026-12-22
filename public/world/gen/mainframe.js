/** Lit block letters. Each bright run on a row is a single quad from the shared atlas. */
export function marquee(set, atlas, rows, { x = 0, y, z, unit, color, faces = 'south' }) {
  const side = faces === 'south' ? 1 : -1
  for (const [i, row] of rows.entries()) {
    for (const { index, 0: run } of row.matchAll(/#+/g)) {
      set.emissive.billboard({
        x: x + side * (index + (run.length - row.length) / 2) * unit, y: y + (2 - i) * unit, z,
        w: run.length * unit, h: unit * .92, color, ry: side > 0 ? 0 : Math.PI, rect: atlas.uv('white'), emissive: true,
      })
    }
  }
}

export const EXIT_SIGN = [
  '### #...# ### #####',
  '#.. .#.#. .#. ..#..',
  '### ..#.. .#. ..#..',
  '#.. .#.#. .#. ..#..',
  '### #...# ### ..#..',
]

/**
 * Cold Boot, the tape vault below the station. Work lights, monitors and
 * bounce on the floor use the shared unlit atlas stream so even the phone
 * renderer sees the route without a light per cabinet or a bloom pass.
 */
export function furnishMainframe(set, atlas, colliders, bounds) {
  const { minX, maxX, minZ, maxZ } = bounds
  const width = maxX - minX, depth = maxZ - minZ, mid = (minZ + maxZ) / 2
  const white = atlas.uv('white')
  const steel = '#385263', ink = '#0a1722', brass = '#9c663e'
  const amber = '#ff9b39', mint = '#48e7cd', lamp = '#ffcd86'
  const box = (x, y, z, w, h, d, color, lit = false, faces) =>
    (lit ? set.emissive : set.opaque).box({ x, y, z, w, h, d, color, rect: white, emissive: lit, faces })
  const panel = (x, y, z, w, h, color, ry = 0) =>
    set.emissive.billboard({ x, y, z, w, h, color, ry, rect: white, emissive: true })
  const floor = (x, z, w, d, color, y, ry = 0) =>
    set.emissive.plane({ x, y, z, w, d, color, ry, rect: white, emissive: true })
  const pool = (x, z, w, d) =>
    set.alpha.plane({ x, y: .052, z, w, d, color: '#ffffff', rect: atlas.uv('warm-pool'), emissive: true })
  const solid = (x, z, w, d, height, tag) =>
    colliders.push({ type: 'box', x, z, hx: w / 2, hz: d / 2, height, tag })

  // Steel ribs and recessed luminaires are visible only from below. The
  // overhead camera can see every pad, even when looking through the roof.
  box(0, 10, mid, width, .2, depth, '#132532', true, ['down'])
  floor(0, mid, width, depth, '#122736', .02)
  for (let z = minZ + 2; z < maxZ; z += 4) {
    for (let x = -16; x <= 16; x += 4) {
      const apron = z < 6 || z > 34
      const albedo = Math.abs(x) < 6 ? '#2b4152' : '#233a49'
      floor(x, z, 3.93, 3.93, apron && Math.abs(x) > 2 ? '#192e3c' : albedo, .026)
    }
    box(0, 9.75, z, width, .2, .74, steel, false, ['down'])
    box(0, 9.58, z, 8, .1, .22, '#916342', true, ['down'])
  }
  for (const z of [minZ + .5, maxZ - .5]) {
    box(0, 5, z, width, 10, 1, '#1a3141', true)
    solid(0, z, width, 1, 10, 'interior-wall')
  }
  for (const side of [-1, 1]) {
    const wallX = side * (maxX - .5)
    box(wallX, 5, mid, 1, 10, depth, '#182c39', true)
    solid(wallX, mid, 1, depth, 10, 'interior-wall')

    // Contiguous rack faces touch the outer edges of the 9×7 pad field.
    // Leave each cell walkable, with no invisible bypass down either side.
    const face = side * 18.06
    const casing = side * 19.56
    const turn = side * Math.PI / 2
    solid(casing, mid, 3, depth - 2, 7.8, 'cabinet')
    box(casing, 3.9, mid, 3, 7.8, depth - 2, steel)
    for (let z = -4; z <= 52; z += 4) {
      const at = (y, offset, w, h, color) => panel(face - side * .05, y, z + offset, w, h, color, turn)
      panel(face - side * .02, 2.64, z, 3.52, 4.84, ink, turn)
      for (let j = 0; j < 6; j++) {
        const y = .7 + j * .72
        at(y, -.68, 1.72, .33, '#243843')
        at(y, .71, .64, .09, (z / 4 + j) % 3 ? '#2b7976' : amber)
        at(y, 1.32, .13, .13, j % 2 ? mint : brass)
      }
      box(casing, 4.75, z - 1.94, 3.2, 9.5, .23, brass)
      box(side * 17.95, 6.9, z - 1.94, .12, 4.2, .15, amber, true)
      for (const h of [6.1, 6.7, 7.3]) at(h, 0, 3.6, .24, '#27495a')
      at(4.74, 0, 2.85, .09, lamp)
      if (z < 6 || z > 34) pool(side * 17.5, z, 6, 4)
    }

    // The amber bus stops at the first pad. No stripe crosses a sensor
    // where it could suggest a safe step when the pattern changes.
    for (const [z, d] of [[43, 17.6], [1, 9.6]]) {
      floor(side * 2.53, z, .86, d, ink, .032)
      floor(side * 2.4, z, .11, d, amber, .037)
      floor(side * 2.69, z, .05, d, brass, .037)
    }
    for (const z of [42, 39, 36, 4, 1]) {
      floor(side * .51, z, 1.35, .31, amber, .04, side * .56)
    }
    for (let row = 0; row < 7; row++) {
      const z = 8 + row * 4
      floor(side * 17.92, z, .09, 3.28, mint, .039)
      box(side * 18, .28, z, .05, .1, 3.34, mint, true)
    }
  }

  // Brass-framed lift at the return prompt behind the player.
  const door = maxZ - 1.04
  for (const side of [-1, 1]) {
    panel(side * 1.18, 2.1, door, 2.29, 4.2, '#354957', Math.PI)
    panel(side * 2.43, 2.15, door, .13, 4.3, lamp, Math.PI)
    panel(side * 1.2, 2.46, door - .05, .38, 1.64, ink, Math.PI)
  }
  panel(0, 4.4, door, 5, .22, lamp, Math.PI)
  marquee(set, atlas, EXIT_SIGN, { y: 5.42, z: door, unit: .24, color: lamp, faces: 'north' })
  pool(0, door - 1, 11, 7)

  // The master tape machine is the landmark from the door. Real open
  // sectors between the spokes let the backplate show through.
  const back = minZ + 1.08
  const reelY = 5.25
  const reel = (x, radius, hole, color, spokes = false) => {
    const point = (r, i) => {
      const angle = (i / 36) * Math.PI * 2 + (x > 0 ? .93 : 0)
      return { x: x + r * Math.cos(angle), y: reelY + r * Math.sin(angle), z: back + .08 }
    }
    for (let i = 0; i < 36; i++) {
      if (spokes && i % 12 > 1) continue
      set.emissive.quad([point(hole, i), point(radius, i), point(radius, i + 1), point(hole, i + 1)],
        color, white, 1, 1, { emissive: true })
    }
  }
  panel(0, 5, back, 15, 8.6, ink)
  for (const side of [-1, 1]) {
    const x = side * 3.58
    reel(x, 3.08, 2.93, amber)
    const tape = side < 0 ? 2.05 : 2.62
    reel(x, 2.93, tape, '#875038')
    reel(x, tape, .82, '#916341', true)
    reel(x, .82, .24, lamp)
    panel(side * 7.52, 5, back, .1, 8.6, brass)
    // Symmetric rows of brass patch bays and a stepped level display.
    for (let i = 0; i < 12; i++) {
      const bx = side * (8.14 + i * .78)
      const levels = 7 + Math.round(3 * Math.sin(i * .8))
      panel(bx, 5, back, .65, 8.6, ink)
      for (let j = 0; j < levels; j++) {
        panel(bx, 1.42 + j * .72, back + .05, .44, .45, j > 7 ? amber : '#287678')
      }
    }
  }
  panel(0, 1.92, back + .06, 7.2, .1, amber)

  // Set the panel back from the mission point. The actual interaction
  // position (0, -3) and the full width of the lit footplate stay clear.
  solid(0, -5.76, 6.4, 2.8, 3.1, 'terminal')
  box(0, 1.5, -6.2, 6.4, 3, 1.9, brass)
  box(0, 1.02, -4.85, 6.4, .32, .98, steel)
  box(0, .45, -5, 6, .9, .68, ink)
  box(0, .92, -4.34, 6.38, .07, .06, amber, true)
  box(0, 3.07, -6.18, 6.4, .13, 2, amber, true)
  box(0, 3.6, -5.86, 3.1, .94, .26, ink, true)
  marquee(set, atlas, [
    '#...# #...# #### ###.',
    '##.## ##..# #... #..#',
    '#.#.# #.#.# ###. ###.',
    '#...# #..## #... #.#.',
    '#...# #...# #... #..#',
  ], { y: 3.6, z: -5.7, unit: .125, color: lamp })
  panel(0, 2.06, -5.21, 6.13, 1.56, ink)
  panel(0, 2.06, -5.18, 3.58, 1.32, '#16484d')
  for (let i = -19; i <= 19; i++) {
    const amplitude = .08 + .86 * Math.abs(Math.sin(i * .63) * Math.cos(i * .26))
    panel(i * .085, 2.06, -5.14, .055, amplitude, mint)
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      panel(side * 2.41, 1.55 + i * .2, -5.18, .71, .09, i < 4 ? '#316768' : amber)
      box(side * (1.26 + .27 * i), 1.22, -4.86, .18, .08, .3, i === 0 ? mint : lamp, true)
    }
    floor(side * 1.38, -3, .1, 2.4, mint, .044)
  }
  floor(0, -1.8, 2.86, .1, mint, .044)
  pool(0, -3, 12, 9)
}
