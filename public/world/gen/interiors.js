/**
 * RAFFI WORLD — generated interior scenes.
 *
 * Three small rooms swapped in at door triggers. Geometry is built from the
 * same atlas / vertex-lighting path as the city; no downloaded assets.
 */

import { makeBuilderSet, meshesFrom } from './builder.js'
import { emitProp } from './props.js'
import { makeRng } from '../engine/state.js'
import { CollisionWorld } from '../engine/physics.js'

function wallBox(set, atlas, x, y, z, w, h, d, color) {
  set.opaque.box({
    x, y, z, w, h, d, color, rect: atlas.uv('white'),
    faces: ['east', 'west', 'south', 'north', 'up'],
  })
  return { type: 'box', x, z, hx: w / 2, hz: d / 2, tag: 'interior-wall' }
}

function buildClub(spec, atlas, materials, props, lighting) {
  const set = makeBuilderSet(lighting, atlas)
  const white = atlas.uv('white')
  const b = spec.bounds
  const w = b.maxX - b.minX
  const d = b.maxZ - b.minZ
  const colliders = []
  const rng = makeRng('interior:club-floor')

  set.opaque.plane({ x: 0, y: 0.02, z: 0, w, d, color: '#1a1220', rect: atlas.uv('road') })
  set.emissive.plane({ x: 0, y: 0.03, z: 0, w: 18, d: 18, color: '#3a1840', rect: white, emissive: true })

  const wallH = 8
  colliders.push(wallBox(set, atlas, 0, wallH / 2, b.minZ + 0.4, w, wallH, 0.8, '#241828'))
  colliders.push(wallBox(set, atlas, 0, wallH / 2, b.maxZ - 0.4, w, wallH, 0.8, '#241828'))
  colliders.push(wallBox(set, atlas, b.minX + 0.4, wallH / 2, 0, 0.8, wallH, d, '#1c1422'))
  colliders.push(wallBox(set, atlas, b.maxX - 0.4, wallH / 2, 0, 0.8, wallH, d, '#1c1422'))

  // DJ booth at the south end — the player stands here for SET TIME.
  colliders.push(wallBox(set, atlas, 0, 0.6, -22, 8, 1.2, 2.4, '#2a2030'))
  set.emissive.box({
    x: 0, y: 1.5, z: -22, w: 6.4, h: 0.18, d: 1.6,
    color: '#39E6FF', rect: white, emissive: true, faces: ['up', 'south', 'east', 'west'],
  })
  for (const x of [-10, 10]) {
    set.emissive.box({
      x, y: 5.4, z: 0, w: 0.3, h: 3.2, d: 16,
      color: '#FF3D8A', rect: white, emissive: true, faces: ['east', 'west', 'south', 'north'],
    })
  }
  emitProp(set, atlas, props, 'blade-sign', -16, 0, 8, 1.57, rng)
  emitProp(set, atlas, props, 'blade-sign', 16, 0, -6, -1.57, rng)

  const group = meshesFrom(set, materials, 'interior:club-floor')
  return { group, colliders, triangles: set.triangleCount }
}

function buildMainframe(spec, atlas, materials, props, lighting) {
  const set = makeBuilderSet(lighting, atlas)
  const white = atlas.uv('white')
  const b = spec.bounds
  const w = b.maxX - b.minX
  const d = b.maxZ - b.minZ
  const colliders = []
  const rng = makeRng('interior:mainframe')

  set.opaque.plane({ x: 0, y: 0.02, z: 30, w, d, color: '#0c1824', rect: atlas.uv('dirt') })

  const wallH = 7
  colliders.push(wallBox(set, atlas, 0, wallH / 2, b.minZ + 0.5, w, wallH, 1, '#163044'))
  colliders.push(wallBox(set, atlas, 0, wallH / 2, b.maxZ - 0.5, w, wallH, 1, '#163044'))
  colliders.push(wallBox(set, atlas, b.minX + 0.5, wallH / 2, 30, 1, wallH, d, '#122838'))
  colliders.push(wallBox(set, atlas, b.maxX - 0.5, wallH / 2, 30, 1, wallH, d, '#122838'))

  // Server cabinets along the long walls.
  for (let i = 0; i < 8; i++) {
    const z = 90 - i * 16
    for (const x of [-28, 28]) {
      set.opaque.box({
        x, y: 1.8, z, w: 4.2, h: 3.6, d: 2.2,
        color: '#2a3a48', rect: white, faces: ['east', 'west', 'south', 'north', 'up'],
      })
      set.emissive.box({
        x: x + (x > 0 ? -2.05 : 2.05), y: 1.8, z, w: 0.08, h: 2.4, d: 1.6,
        color: i % 2 ? '#39E6FF' : '#3DFF9E', rect: white, emissive: true,
        faces: ['east', 'west', 'south', 'north'],
      })
      colliders.push({ type: 'box', x, z, hx: 2.2, hz: 1.2, tag: 'cabinet' })
    }
  }

  // Terminal at the authored goto.
  set.opaque.box({
    x: 0, y: 1.1, z: -48, w: 3.4, h: 2.2, d: 1.6,
    color: '#1a2834', rect: white, faces: ['east', 'west', 'south', 'north', 'up'],
  })
  set.emissive.box({
    x: 0, y: 1.6, z: -47.1, w: 2.4, h: 1.3, d: 0.08,
    color: '#7ecbff', rect: white, emissive: true, faces: ['south', 'east', 'west'],
  })
  colliders.push({ type: 'box', x: 0, z: -48, hx: 1.8, hz: 0.9, tag: 'terminal' })
  emitProp(set, atlas, props, 'beacon', 0, 0, 100, 0, rng)

  const group = meshesFrom(set, materials, 'interior:mainframe')
  return { group, colliders, triangles: set.triangleCount }
}

function buildPitch(spec, atlas, materials, _props, lighting) {
  const set = makeBuilderSet(lighting, atlas)
  const white = atlas.uv('white')
  const b = spec.bounds
  const w = b.maxX - b.minX
  const d = b.maxZ - b.minZ
  const colliders = []

  set.opaque.plane({ x: 0, y: 0.02, z: 0, w, d, color: '#2f6b38', rect: atlas.uv('grass') })
  set.opaque.plane({ x: 0, y: 0.04, z: 0, w: 0.2, d, color: '#f4f0e0', rect: white })
  set.opaque.plane({ x: 0, y: 0.04, z: 0, w, d: 0.2, color: '#f4f0e0', rect: white })

  const wallH = 4.2
  colliders.push(wallBox(set, atlas, 0, wallH / 2, b.minZ + 0.4, w, wallH, 0.8, '#6e6a62'))
  colliders.push(wallBox(set, atlas, 0, wallH / 2, b.maxZ - 0.4, w, wallH, 0.8, '#6e6a62'))
  colliders.push(wallBox(set, atlas, b.minX + 0.4, wallH / 2, 0, 0.8, wallH, d, '#5c584e'))
  colliders.push(wallBox(set, atlas, b.maxX - 0.4, wallH / 2, 0, 0.8, wallH, d, '#5c584e'))

  // North goal.
  for (const x of [-4.2, 4.2]) {
    set.opaque.box({
      x, y: 1.6, z: -30, w: 0.28, h: 3.2, d: 0.28,
      color: '#f2f2f0', rect: white, faces: ['east', 'west', 'south', 'north', 'up'],
    })
    colliders.push({ type: 'box', x, z: -30, hx: 0.14, hz: 0.14, tag: 'goal-post' })
  }
  set.opaque.box({
    x: 0, y: 3.2, z: -30, w: 8.8, h: 0.24, d: 0.24,
    color: '#f2f2f0', rect: white, faces: ['east', 'west', 'south', 'north', 'up'],
  })
  set.emissive.plane({ x: 0, y: 0.05, z: 18, w: 2.4, d: 2.4, color: '#FFE347', rect: white, emissive: true })

  const group = meshesFrom(set, materials, 'interior:pitch')
  return { group, colliders, triangles: set.triangleCount }
}

// ------------------------------------------------------- walk-in shops ---

/** Floor and four walls for a small room (open above, for the camera). */
function shell(set, atlas, b, { wallH = 3.6, wall = '#d8cfc0', trim = '#3b3430', floor = null } = {}) {
  const white = atlas.uv('white')
  const w = b.maxX - b.minX, d = b.maxZ - b.minZ, cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2
  const colliders = []
  if (floor) floor()
  colliders.push(wallBox(set, atlas, cx, wallH / 2, b.minZ + 0.2, w, wallH, 0.4, wall))
  colliders.push(wallBox(set, atlas, cx, wallH / 2, b.maxZ - 0.2, w, wallH, 0.4, wall))
  colliders.push(wallBox(set, atlas, b.minX + 0.2, wallH / 2, cz, 0.4, wallH, d, wall))
  colliders.push(wallBox(set, atlas, b.maxX - 0.2, wallH / 2, cz, 0.4, wallH, d, wall))
  // Skirting along the walls.
  for (const z of [b.minZ + 0.42, b.maxZ - 0.42]) set.opaque.box({ x: cx, y: 0.08, z, w: w - 0.8, h: 0.16, d: 0.04, color: trim, rect: white, faces: ['south', 'north', 'up'] })
  for (const x of [b.minX + 0.42, b.maxX - 0.42]) set.opaque.box({ x, y: 0.08, z: cz, w: 0.04, h: 0.16, d: d - 0.8, color: trim, rect: white, faces: ['east', 'west', 'up'] })
  return colliders
}

/** The way out, lit, at the +Z end where the exit prompt is. */
function doorway(set, atlas, b, color = '#2f2a26') {
  const white = atlas.uv('white')
  const cx = (b.minX + b.maxX) / 2
  set.opaque.box({ x: cx, y: 1.15, z: b.maxZ - 0.43, w: 1.5, h: 2.3, d: 0.06, color, rect: white, faces: ['north'] })
  set.emissive.box({ x: cx, y: 1.15, z: b.maxZ - 0.46, w: 1.2, h: 2.0, d: 0.02, color: '#f6e9c4', rect: white, emissive: true, faces: ['north'] })
}

function buildBarber(spec, atlas, materials, props, lighting) {
  const set = makeBuilderSet(lighting, atlas)
  const white = atlas.uv('white')
  const b = spec.bounds
  const colliders = shell(set, atlas, b, {
    wall: '#e7e0d2', trim: '#7b1f24',
    floor: () => {
      // Black and white tiles.
      for (let x = b.minX; x < b.maxX; x += 1) for (let z = b.minZ; z < b.maxZ; z += 1) {
        set.opaque.plane({ x: x + 0.5, y: 0.02, z: z + 0.5, w: 1, d: 1, color: (Math.floor(x) + Math.floor(z)) & 1 ? '#f1ece2' : '#1c1b1d', rect: white })
      }
    },
  })
  // Mirror wall on the west side with a shelf under it, and three chairs facing it.
  const west = b.minX + 0.42
  for (const z of [-3.2, 0, 3.2]) {
    set.opaque.box({ x: west + 0.02, y: 1.7, z, w: 0.05, h: 1.5, d: 2.2, color: '#5b4632', rect: white, faces: ['east'] })
    set.emissive.box({ x: west + 0.05, y: 1.7, z, w: 0.02, h: 1.3, d: 2.0, color: '#b9cbd2', rect: white, emissive: true, faces: ['east'] })
    set.opaque.box({ x: west + 0.3, y: 0.95, z, w: 0.55, h: 0.08, d: 2.2, color: '#efe9de', rect: white, faces: ['east', 'up', 'south', 'north'] })
    // Chair: chrome base, red seat and back, footrest.
    const cx = west + 1.9
    set.opaque.cylinder({ x: cx, y: 0.25, z, r: 0.32, h: 0.1, seg: 10, color: '#c9ccd0' })
    set.opaque.cylinder({ x: cx, y: 0.45, z, r: 0.07, h: 0.4, seg: 6, color: '#d6d9dc' })
    set.opaque.box({ x: cx, y: 0.72, z, w: 0.62, h: 0.16, d: 0.62, color: '#8d2329', rect: white })
    set.opaque.box({ x: cx + 0.3, y: 1.15, z, w: 0.12, h: 0.75, d: 0.58, color: '#8d2329', rect: white })
    set.opaque.box({ x: cx, y: 0.86, z: z - 0.36, w: 0.5, h: 0.08, d: 0.1, color: '#b9bcc0', rect: white })
    set.opaque.box({ x: cx, y: 0.86, z: z + 0.36, w: 0.5, h: 0.08, d: 0.1, color: '#b9bcc0', rect: white })
    set.opaque.box({ x: cx - 0.42, y: 0.3, z, w: 0.3, h: 0.05, d: 0.42, color: '#b9bcc0', rect: white })
    colliders.push({ type: 'box', x: cx, z, hx: 0.36, hz: 0.36, tag: 'barber-chair' })
  }
  // Waiting bench, a rack of magazines and two framed photos on the east wall.
  const east = b.maxX - 0.42
  set.opaque.box({ x: east - 0.35, y: 0.45, z: 0, w: 0.6, h: 0.1, d: 4.2, color: '#5c3d28', rect: white })
  set.opaque.box({ x: east - 0.05, y: 0.85, z: 0, w: 0.1, h: 0.7, d: 4.2, color: '#5c3d28', rect: white })
  colliders.push({ type: 'box', x: east - 0.35, z: 0, hx: 0.35, hz: 2.1, tag: 'bench' })
  for (const [z, color] of [[-4, '#d9a441'], [4, '#4b7aa8']]) {
    set.opaque.box({ x: east - 0.02, y: 2.1, z, w: 0.04, h: 0.9, d: 0.7, color: '#2a2422', rect: white, faces: ['west'] })
    set.emissive.box({ x: east - 0.05, y: 2.1, z, w: 0.02, h: 0.74, d: 0.56, color, rect: white, emissive: true, faces: ['west'] })
  }
  // A barber pole by the door.
  for (let i = 0; i < 6; i++) set.emissive.cylinder({ x: b.maxX - 1.4, y: 0.9 + i * 0.16, z: b.maxZ - 0.7, r: 0.09, h: 0.16, seg: 8, color: ['#d8232a', '#f4f1ea', '#2c5aa0'][i % 3], emissive: true })
  doorway(set, atlas, b)
  const group = meshesFrom(set, materials, 'interior:barber')
  return { group, colliders, triangles: set.triangleCount }
}

function buildThrift(spec, atlas, materials, props, lighting) {
  const set = makeBuilderSet(lighting, atlas)
  const white = atlas.uv('white')
  const b = spec.bounds
  const rng = makeRng('interior:thrift')
  const colliders = shell(set, atlas, b, {
    wall: '#d9d2c3', trim: '#4a3b2c',
    floor: () => {
      // Worn wood planks.
      for (let x = b.minX, i = 0; x < b.maxX; x += 0.6, i++) set.opaque.plane({ x: x + 0.3, y: 0.02, z: (b.minZ + b.maxZ) / 2, w: 0.58, d: b.maxZ - b.minZ, color: ['#8a6a48', '#7d5f40', '#93714d'][i % 3], rect: white })
    },
  })
  const muted = ['#3c4a5c', '#7a3b32', '#c9b48e', '#2f3a2d', '#5d4a6b', '#b7a07a', '#1f2124', '#8f8a7e', '#a85b3c', '#e4dccb', '#4f6b73']
  // Four clothing racks either side of a clear centre aisle: a chrome bar with garments hanging off it.
  for (const [rx, rz] of [[-4.6, -1.5], [-4.6, 2.5], [3.8, -1.5], [3.8, 2.5]]) {
    set.opaque.box({ x: rx, y: 1.45, z: rz, w: 3.2, h: 0.04, d: 0.04, color: '#c4c7ca', rect: white })
    for (const ex of [-1.6, 1.6]) set.opaque.box({ x: rx + ex, y: 0.73, z: rz, w: 0.05, h: 1.46, d: 0.05, color: '#c4c7ca', rect: white })
    for (let i = 0; i < 14; i++) {
      const gx = rx - 1.45 + i * 0.22, len = 0.7 + rng.next() * 0.35
      set.opaque.box({ x: gx, y: 1.4 - len / 2, z: rz, w: 0.05, h: len, d: 0.52, color: muted[Math.floor(rng.next() * muted.length)], rect: white })
    }
    colliders.push({ type: 'box', x: rx, z: rz, hx: 1.7, hz: 0.35, tag: 'rack' })
  }
  // Record crates on a table by the east wall.
  set.opaque.box({ x: b.maxX - 1.3, y: 0.42, z: 0.5, w: 1.6, h: 0.84, d: 3.6, color: '#5c3d28', rect: white })
  for (let i = 0; i < 4; i++) {
    const z = -0.9 + i * 0.95
    set.opaque.box({ x: b.maxX - 1.3, y: 1.0, z, w: 0.5, h: 0.32, d: 0.85, color: '#b08d5b', rect: white })
    for (let k = 0; k < 6; k++) set.opaque.box({ x: b.maxX - 1.3 - 0.18 + k * 0.07, y: 1.2, z, w: 0.02, h: 0.3, d: 0.31, color: muted[(i * 6 + k) % muted.length], rect: white })
  }
  colliders.push({ type: 'box', x: b.maxX - 1.3, z: 0.5, hx: 0.8, hz: 1.8, tag: 'record-table' })
  // The consignment corner at the back: a pale platform, two dressed forms and spotlights.
  const back = b.minZ + 1.6
  set.opaque.box({ x: 3.5, y: 0.12, z: back, w: 5, h: 0.24, d: 2.2, color: '#efebe2', rect: white })
  for (const [mx, top, bottom] of [[2.3, '#e7e3d8', '#1c1d20'], [4.7, '#111215', '#e3ded2']]) {
    set.opaque.cylinder({ x: mx, y: 0.6, z: back, r: 0.04, h: 0.75, seg: 6, color: '#9a9a9a' })
    set.opaque.box({ x: mx, y: 1.0, z: back, w: 0.36, h: 0.55, d: 0.2, color: bottom, rect: white })
    set.opaque.box({ x: mx, y: 1.55, z: back, w: 0.5, h: 0.6, d: 0.26, color: top, rect: white })
    set.opaque.box({ x: mx, y: 1.95, z: back, w: 0.14, h: 0.2, d: 0.14, color: '#d7d2c8', rect: white })
    set.emissive.cylinder({ x: mx, y: 3.4, z: back + 0.6, r: 0.12, h: 0.1, seg: 8, color: '#fff7e0', emissive: true })
  }
  set.emissive.box({ x: 3.5, y: 2.9, z: b.minZ + 0.45, w: 3.4, h: 0.5, d: 0.04, color: '#f2bd45', rect: white, emissive: true, faces: ['south'] })
  colliders.push({ type: 'box', x: 3.5, z: back, hx: 2.5, hz: 1.1, tag: 'consignment' })
  // A tall mirror on the west wall, and the counter by the door.
  set.opaque.box({ x: b.minX + 0.45, y: 1.2, z: -1, w: 0.06, h: 2.1, d: 1.0, color: '#4a3b2c', rect: white, faces: ['east'] })
  set.emissive.box({ x: b.minX + 0.49, y: 1.2, z: -1, w: 0.02, h: 1.9, d: 0.84, color: '#c3d1d6', rect: white, emissive: true, faces: ['east'] })
  set.opaque.box({ x: -6.5, y: 0.55, z: b.maxZ - 2.2, w: 2.6, h: 1.1, d: 0.7, color: '#6b4a2f', rect: white })
  set.opaque.box({ x: -6.9, y: 1.25, z: b.maxZ - 2.2, w: 0.5, h: 0.3, d: 0.4, color: '#2b2b2e', rect: white })
  colliders.push({ type: 'box', x: -6.5, z: b.maxZ - 2.2, hx: 1.3, hz: 0.35, tag: 'counter' })
  doorway(set, atlas, b, '#4a3b2c')
  const group = meshesFrom(set, materials, 'interior:thrift')
  return { group, colliders, triangles: set.triangleCount }
}

function buildAntique(spec, atlas, materials, props, lighting) {
  const set = makeBuilderSet(lighting, atlas)
  const white = atlas.uv('white')
  const b = spec.bounds
  const rng = makeRng('interior:antique')
  const colliders = shell(set, atlas, b, {
    wallH: 7, wall: '#7a5a3c', trim: '#3a2a1c',
    floor: () => set.opaque.plane({ x: (b.minX + b.maxX) / 2, y: 0.02, z: (b.minZ + b.maxZ) / 2, w: b.maxX - b.minX, d: b.maxZ - b.minZ, color: '#6d5a44', rect: atlas.uv('dirt') }),
  })
  // Timber posts and beams.
  for (let x = b.minX + 6; x < b.maxX - 3; x += 8) for (const z of [b.minZ + 7, b.maxZ - 9]) {
    set.opaque.box({ x, y: 3.5, z, w: 0.4, h: 7, d: 0.4, color: '#4b3523', rect: white })
    colliders.push({ type: 'box', x, z, hx: 0.25, hz: 0.25, tag: 'post' })
  }
  for (let x = b.minX + 6; x < b.maxX - 3; x += 8) set.opaque.box({ x, y: 6.6, z: (b.minZ + b.maxZ) / 2, w: 0.35, h: 0.35, d: b.maxZ - b.minZ - 1, color: '#4b3523', rect: white })
  // Big loading door on the north wall: the valley outside, green hills under a pale sky.
  set.emissive.box({ x: 0, y: 2.8, z: b.minZ + 0.45, w: 9, h: 4.4, d: 0.04, color: '#cfe0e6', rect: white, emissive: true, faces: ['south'] })
  set.emissive.box({ x: 0, y: 1.4, z: b.minZ + 0.47, w: 9, h: 1.6, d: 0.04, color: '#5f8a4a', rect: white, emissive: true, faces: ['south'] })
  set.emissive.box({ x: -2, y: 2.35, z: b.minZ + 0.48, w: 4, h: 0.6, d: 0.04, color: '#7aa05e', rect: white, emissive: true, faces: ['south'] })
  // Aisles of old furniture and boxes.
  const wood = ['#5e4330', '#7a5638', '#4a3527', '#8b6a48', '#6b4e36']
  for (let i = 0; i < 26; i++) {
    const x = b.minX + 3 + rng.next() * (b.maxX - b.minX - 6), z = b.minZ + 3 + rng.next() * (b.maxZ - b.minZ - 10)
    if (Math.abs(x) < 3.5) continue // keep the centre aisle clear
    if ((spec.spots || []).some((spot) => Math.hypot(spot.x - x, spot.z - z) < 3)) continue // and the crates
    const w = 0.8 + rng.next() * 1.6, h = 0.5 + rng.next() * 1.6, d = 0.6 + rng.next() * 1.2
    set.opaque.box({ x, y: h / 2, z, w, h, d, color: wood[i % wood.length], rect: white })
    colliders.push({ type: 'box', x, z, hx: w / 2, hz: d / 2, tag: 'antique' })
  }
  // The crates you dig through, and the clothes rail at the back.
  const sleeves = ['#b23a2e', '#e2c35a', '#2e5e8c', '#efe6d2', '#1f1f22', '#3d6b45', '#d06f3a', '#7a4f8f']
  for (const spot of spec.spots || []) {
    if (spot.kind !== 'dig') continue
    if (spot.id === 'rail') {
      set.opaque.box({ x: spot.x, y: 1.5, z: spot.z - 0.9, w: 2.6, h: 0.04, d: 0.04, color: '#8a8d90', rect: white })
      for (const ex of [-1.3, 1.3]) set.opaque.box({ x: spot.x + ex, y: 0.75, z: spot.z - 0.9, w: 0.05, h: 1.5, d: 0.05, color: '#8a8d90', rect: white })
      for (let i = 0; i < 10; i++) set.opaque.box({ x: spot.x - 1.15 + i * 0.25, y: 1.05, z: spot.z - 0.9, w: 0.06, h: 0.85, d: 0.5, color: ['#3b2619', '#24304a', '#6b4a2f', '#5a3b24', '#2d2d31'][i % 5], rect: white })
      colliders.push({ type: 'box', x: spot.x, z: spot.z - 0.9, hx: 1.35, hz: 0.3, tag: 'rail' })
      continue
    }
    const out = Math.sign(spot.x) // crates sit against the side walls
    const cx = spot.x + out * 0.9
    set.opaque.box({ x: cx, y: 0.45, z: spot.z, w: 0.9, h: 0.9, d: 1.6, color: '#9a7448', rect: white })
    for (let k = 0; k < 3; k++) {
      set.opaque.box({ x: cx, y: 1.0, z: spot.z - 0.5 + k * 0.5, w: 0.62, h: 0.34, d: 0.42, color: '#b58b56', rect: white })
      for (let r = 0; r < 5; r++) set.opaque.box({ x: cx - 0.2 + r * 0.1, y: 1.22, z: spot.z - 0.5 + k * 0.5, w: 0.02, h: 0.32, d: 0.33, color: sleeves[(k * 5 + r + Math.round(spot.z)) % sleeves.length], rect: white })
    }
    colliders.push({ type: 'box', x: cx, z: spot.z, hx: 0.45, hz: 0.8, tag: 'crate' })
  }
  // Old enamel signs on the walls.
  for (const [x, color] of [[-12, '#b23a2e'], [-6, '#2e5e8c'], [6, '#d9a441'], [12, '#3d6b45']]) set.emissive.box({ x, y: 4.6, z: b.maxZ - 0.45, w: 2.2, h: 1, d: 0.04, color, rect: white, emissive: true, faces: ['north'] })
  doorway(set, atlas, b, '#3a2a1c')
  const group = meshesFrom(set, materials, 'interior:antique-barn')
  return { group, colliders, triangles: set.triangleCount }
}

function buildVenue(spec, atlas, materials, props, lighting) {
  const set = makeBuilderSet(lighting, atlas)
  const white = atlas.uv('white')
  const b = spec.bounds
  const colliders = shell(set, atlas, b, {
    wallH: 3.8, wall: '#9a5a2e', trim: '#5a3018',
    floor: () => {
      for (let z = b.minZ, i = 0; z < b.maxZ; z += 0.5, i++) set.opaque.plane({ x: (b.minX + b.maxX) / 2, y: 0.02, z: z + 0.25, w: b.maxX - b.minX, d: 0.48, color: i % 2 ? '#3a2a20' : '#433023', rect: white })
    },
  })
  // Old wood-framed windows, many panes, on the north and west walls; the night beyond.
  const pane = (x, y, z, along) => {
    set.emissive.box({ x, y, z, w: along === 'x' ? 0.62 : 0.02, h: 0.72, d: along === 'x' ? 0.02 : 0.62, color: '#1d2a44', rect: white, emissive: true, faces: along === 'x' ? ['south'] : ['east'] })
  }
  for (let col = 0; col < 10; col++) for (let row = 0; row < 3; row++) pane(b.minX + 1.5 + col * 0.72, 1.2 + row * 0.82, b.minZ + 0.44, 'x')
  for (let col = 0; col < 8; col++) for (let row = 0; row < 3; row++) pane(b.minX + 0.44, 1.2 + row * 0.82, b.minZ + 1.5 + col * 0.72, 'z')
  // Mullions read as the wood between the panes (the wall colour), so add the thick frames.
  set.opaque.box({ x: b.minX + 5.1, y: 2.85, z: b.minZ + 0.42, w: 7.6, h: 0.14, d: 0.06, color: '#6b3a1c', rect: white, faces: ['south'] })
  set.opaque.box({ x: b.minX + 5.1, y: 0.78, z: b.minZ + 0.42, w: 7.6, h: 0.14, d: 0.06, color: '#6b3a1c', rect: white, faces: ['south'] })
  // String lights: little warm stars swagged across the ceiling.
  for (let line = 0; line < 4; line++) {
    const z0 = b.minZ + 2 + line * 2.4
    for (let i = 0; i <= 18; i++) {
      const u = i / 18, x = b.minX + 1 + u * (b.maxX - b.minX - 2)
      const y = 3.55 - Math.sin(u * Math.PI) * 0.45
      set.emissive.box({ x, y, z: z0, w: 0.09, h: 0.09, d: 0.09, color: '#ffe6a8', rect: white, emissive: true })
    }
  }
  // The DJ table: a pale green top with an orange edge, the two-deck controller on it.
  const dj = spec.booth || { x: 0, z: b.minZ + 3 }
  set.opaque.box({ x: dj.x, y: 0.42, z: dj.z, w: 2.0, h: 0.84, d: 0.9, color: '#c96a2c', rect: white })
  set.opaque.box({ x: dj.x, y: 0.86, z: dj.z, w: 2.04, h: 0.05, d: 0.94, color: '#b8d1a9', rect: white })
  set.opaque.box({ x: dj.x, y: 0.93, z: dj.z, w: 1.5, h: 0.09, d: 0.6, color: '#151517', rect: white })
  for (const dx of [-0.48, 0.48]) set.opaque.cylinder({ x: dj.x + dx, y: 0.99, z: dj.z + 0.04, r: 0.19, h: 0.03, seg: 16, color: '#2a2b2f' })
  for (let i = 0; i < 8; i++) set.emissive.box({ x: dj.x - 0.14 + (i % 4) * 0.09, y: 0.985, z: dj.z - 0.12 + Math.floor(i / 4) * 0.12, w: 0.05, h: 0.01, d: 0.05, color: i % 3 ? '#e7e4dc' : '#3d7bff', rect: white, emissive: true })
  colliders.push({ type: 'box', x: dj.x, z: dj.z, hx: 1.0, hz: 0.45, tag: 'dj-table' })
  // A painted devil on the wall by the exit, and the bar along the east side.
  set.emissive.box({ x: b.maxX - 0.45, y: 2.1, z: b.maxZ - 3, w: 0.04, h: 2.2, d: 1.1, color: '#e2552a', rect: white, emissive: true, faces: ['west'] })
  set.opaque.box({ x: b.maxX - 1.2, y: 0.55, z: 0, w: 0.8, h: 1.1, d: 6, color: '#5a3018', rect: white })
  set.opaque.box({ x: b.maxX - 1.2, y: 1.12, z: 0, w: 0.9, h: 0.05, d: 6.1, color: '#2a1a10', rect: white })
  colliders.push({ type: 'box', x: b.maxX - 1.2, z: 0, hx: 0.45, hz: 3, tag: 'bar' })
  doorway(set, atlas, b, '#5a3018')
  const group = meshesFrom(set, materials, 'interior:venue')
  return { group, colliders, triangles: set.triangleCount }
}

const BUILDERS = {
  'club-floor': buildClub,
  mainframe: buildMainframe,
  pitch: buildPitch,
  barber: buildBarber,
  thrift: buildThrift,
  'antique-barn': buildAntique,
  venue: buildVenue,
}

export function buildInterior(spec, atlas, materials, props, lighting) {
  const builder = BUILDERS[spec.id]
  if (!builder) return null
  const built = builder(spec, atlas, materials, props, lighting)
  const collision = new CollisionWorld()
  collision.addAll(built.colliders)
  built.group.visible = false
  built.group.name = 'interior:' + spec.id
  return {
    spec,
    group: built.group,
    collision,
    colliders: built.colliders,
    triangles: built.triangles,
  }
}

export function buildAllInteriors(worldData, atlas, materials, props, lighting) {
  const rooms = new Map()
  for (const spec of worldData.interiors || []) {
    // One room failing to build leaves its door shut; it never stops the city loading.
    try {
      const built = buildInterior(spec, atlas, materials, props, lighting)
      if (built) rooms.set(spec.id, built)
    } catch (error) {
      console.error('[raffi-world] interior failed to build:', spec.id, error)
    }
  }
  return rooms
}
