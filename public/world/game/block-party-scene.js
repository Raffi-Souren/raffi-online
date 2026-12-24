/** A folding table, two turntables and the lights borrowed from B-Side.
 * One batch each for solid kit, bulbs, cables and light on the pavement.
 * No extra shadow passes, light sources or downloaded textures. */
import * as THREE from 'three'
import { MeshBuilder } from '../gen/builder.js'
import { BOOTH } from './block-party-core.js'

const COLORS = ['#ffae52', '#fff7cb', '#fa6278', '#54e0cd']

export function partyScene({ scene, atlas, materials, collision }, lighting, full) {
  const body = new MeshBuilder(lighting, atlas)
  const bulbs = new MeshBuilder(lighting, atlas)
  const lines = [], pool = [], colors = []
  const { x, z } = BOOTH
  function light(cx, y, cz, w, d, color) {
    const tint = new THREE.Color(color)
    for (let i = 0; i < 16; i++) {
      pool.push(cx, y, cz)
      colors.push(tint.r, tint.g, tint.b, .49)
      for (const a of [i, i + 1]) {
        pool.push(cx + w * Math.cos(a * Math.PI / 8), y, cz + d * Math.sin(a * Math.PI / 8))
        colors.push(tint.r, tint.g, tint.b, 0)
      }
    }
  }

  // One low catenary over the dancers and three long strings across Bedford.
  function string(x0, z0, x1, z1, height, count) {
    let last
    for (let i = 0; i <= count; i++) {
      const t = i / count
      const bulb = [x0 + (x1 - x0) * t, height - 4.4 * t * (1 - t), z0 + (z1 - z0) * t]
      if (last) lines.push(...last, ...bulb)
      last = bulb
      if (i && i < count) bulbs.sphere({ x: bulb[0], y: bulb[1] - .088, z: bulb[2], r: .083,
        seg: 5, rings: 3, sy: 1.24, color: COLORS[i % COLORS.length], emissive: true })
    }
  }
  for (const side of [-1, 1]) {
    body.cylinder({ x: x + side * 6, y: 2.02, z: 107, r: .051, h: 4.04, color: '#806151' })
    light(x + side * 2.3, .245, 107.7, 3, 1.45, side < 0 ? '#ff8664' : '#1899c4')
    if (full) light(x + side * 3.4, .046, 104.2, 4.4, 2, '#ffa753')
  }
  string(x - 6, 107, x + 6, 107, 4.04, 14)
  if (full) for (const side of [-1, 0, 1]) {
    const end = x + 7 * side
    body.cylinder({ x: end, y: 2.88, z: 96.6, r: .072, h: 5.76, color: '#69493e' })
    string(x + 3 * side, 115.7, end, 96.6, 5.72, 22)
  }

  // Match the labels on the vinyl to the two outer lanes.
  const box = (dx, y, dz, w, h, d, color) => body.box({ x: x + dx, y, z: z + dz, w, h, d, color })
  // The 6.5 cm seams between the stacks and decks are too narrow for feet.
  // One continuous edge lets a saved player inside a seam slide straight out.
  const stackOffset = 1.96, stackWidth = .85, depth = .88, deckZ = -.8
  const booth = {
    type: 'box', tag: 'dj-booth', x, z: z + deckZ, hx: stackOffset + stackWidth / 2, hz: depth / 2,
    height: 1.32, vaultHeight: 0, overhangs: [],
  }
  box(0, .56, -.8, 2.8, 1.08, .8, '#734832')
  box(0, 1.13, deckZ, 2.94, .08, depth, '#e6bb7a')
  box(0, 1.21, -.8, .48, .09, .6, '#191824')
  for (const side of [-1, 1]) {
    const color = side < 0 ? '#45ebed' : '#ff5185'
    box(.8 * side, 1.21, -.8, .83, .1, .68, '#343240')
    for (const [r, y, tint] of [[.297, 1.273, '#0c0d1b'], [.098, 1.29, color]]) {
      body.cylinder({ x: x + side * .8, y, z: z - .8, r, h: .022, seg: 16, color: tint })
    }
    box(1.1 * side, 1.306, -.83, .023, .026, .35, '#eeebd6')
    const stackX = x + stackOffset * side
    box(stackOffset * side, .99, -.79, stackWidth, 1.93, stackWidth, '#1d1f26')
    // The camera clears the tabletop but cannot pass through a tall cabinet.
    booth.overhangs.push({ type: 'box', x: stackX, z: z - .79, hx: stackWidth / 2, hz: stackWidth / 2, height: 1.955 })
    for (const y of [.54, 1.36]) {
      body.sphere({ x: stackX, y, z: z - 1.2, r: .32, sz: .21, seg: 10, rings: 4, color: '#4c474f' })
    }
    for (const dz of [-1.23, -.35]) {
      bulbs.box({ x: stackX, y: 1.83, z: z + dz, w: .7, h: .055, d: .032, color, emissive: true })
    }
    light(x + 1.9 * side, .044, z - .87, 1.7, 1.85, color)
  }

  const root = new THREE.Group()
  root.name = 'Bedford Street · string lights'
  const halo = new THREE.BufferGeometry()
  halo.setAttribute('position', new THREE.Float32BufferAttribute(pool, 3))
  halo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4))
  const wire = new THREE.BufferGeometry()
  wire.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3))
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false,
    side: THREE.BackSide, blending: THREE.AdditiveBlending })
  const lamps = new THREE.MeshBasicMaterial({ vertexColors: true })
  root.add(
    new THREE.Mesh(body.build(), materials.actor),
    new THREE.Mesh(bulbs.build(), lamps),
    new THREE.Mesh(halo, glow),
    new THREE.LineSegments(wire, new THREE.LineBasicMaterial({ color: '#251d22' })),
  )
  scene.add(root)
  collision?.add(booth)
  return {
    pulse(value) {
      glow.opacity = .7 + value * .6
      lamps.color.setScalar(1 + value * .5)
    },
    dispose() {
      collision?.remove(booth)
      root.removeFromParent()
      for (const item of root.children) {
        item.geometry.dispose()
        if (item.material !== materials.actor) item.material.dispose()
      }
    },
  }
}
