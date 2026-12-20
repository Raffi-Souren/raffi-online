import * as THREE from 'three'
import { MeshBuilder } from './builder.js'

/** Every bank is cut from one profile for the tires and the visible deck. */
export function parkSurfaces(config) {
  const floor = config.ground.height
  const surfaces = []
  for (const f of config.features || []) {
    const { x, z, w, d, ry = 0, h = 0, steps } = f
    const baseHeight = floor + (f.base || 0)
    if (f.id !== 'quarter') {
      surfaces.push({ type: 'ramp', tag: 'skate-' + f.id, x, z, w, d, ry, baseHeight, h, steps })
      continue
    }
    // Equal angular spacing keeps the vertical lip from becoming a cliff.
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 16, b = (i + 1) * Math.PI / 16
      const start = z + d / 2 - d * Math.sin(a)
      const end = z + d / 2 - d * Math.sin(b)
      surfaces.push({
        type: 'ramp', tag: 'skate-quarter-' + i, x, w, ry, z: (start + end) / 2, d: start - end,
        baseHeight: baseHeight + h * (1 - Math.cos(a)), h: h * (Math.cos(a) - Math.cos(b)), quarterLip: i === 7,
      })
    }
  }
  return surfaces
}

/** Store existing street edges once, including the curb cuts authored by roads.js. */
export function streetRails(solids) {
  const rails = new Map()
  for (const c of solids) {
    if (c.curb) rails.set(c.curb.id, c.curb)
    if (c.tag !== 'bench' && c.tag !== 'park-bench') continue
    const id = 'seat:' + c.x + ':' + c.z
    const cos = Math.cos(c.ry || 0), sin = Math.sin(c.ry || 0)
    const x = c.x - sin * c.hz * .8, z = c.z + cos * c.hz * .8
    c.skateRailId = id
    rails.set(id, { id, x1: x - cos * c.hx, z1: z - sin * c.hx, x2: x + cos * c.hx, z2: z + sin * c.hx, height: c.seatY ?? .52 })
  }
  return [...rails.values()]
}

function buildBank(b, c, floor, rect) {
  const { x, z, w, d, h, ry, steps, baseHeight } = c
  const trim = '#175e60', stone = '#c0b9aa', edge = '#edac57'
  const plinth = baseHeight - floor
  if (plinth > .001) b.box({ x, z, w, d, y: floor + plinth / 2, h: plinth, color: trim, topColor: stone, rect })
  if (steps) {
    for (let i = 0; i < steps; i++) {
      const rise = h * (i + 1) / steps, depth = d / steps
      const mid = z + (i + .5) * depth - d / 2
      b.box({ x, z: mid, w, d: depth, h: rise, y: baseHeight + rise / 2, color: '#867869', topColor: stone, rect })
      b.box({ x, z: mid - depth / 2 + .035, w, d: .07, h: .012, y: baseHeight + rise, color: edge, rect })
    }
  } else if (h) {
    b.wedge({ x, z, w, d, ry, h, y: baseHeight + h / 2, color: stone, rect })
    for (const sign of [-1, 1]) b.wedge({ x: x + sign * (w - .1) / 2, z, w: .1, d, ry, h, y: baseHeight + h / 2 + .007, color: trim, rect })
    if (c.quarterLip || c.tag.startsWith('skate-kicker')) {
      b.box({ x, z: z - (d / 2 + .03) * Math.cos(ry), w, d: .06, h: .05, y: baseHeight + h, color: edge, rect })
    }
  }
}

function buildRail(b, r, floor, rect, collision) {
  const dx = r.x2 - r.x1, dz = r.z2 - r.z1
  const length = Math.hypot(dx, dz), ry = -Math.atan2(dx, dz)
  const x = (r.x1 + r.x2) / 2, z = (r.z1 + r.z2) / 2
  const drop = (r.height2 ?? r.height) - r.height
  const width = r.ledge ? .28 : .065
  const top = r.height + drop / 2
  // Shear the two ends of the cap to follow the exact playable spline.
  const start = b.vertCount
  b.box({ x, y: top - .025, z, w: width, h: .05, d: length, ry, color: r.height2 ? '#de8132' : '#a6ada9', rect })
  if (drop) {
    for (let i = start * 3; i < b.pos.length; i += 3) {
      b.pos[i + 1] += drop * ((b.pos[i] - x) * dx + (b.pos[i + 2] - z) * dz) / (length * length)
      const slope = b.normals[i + 1] * drop / (length * length)
      const u = b.normals[i] - dx * slope, v = b.normals[i + 2] - dz * slope
      const size = Math.hypot(u, b.normals[i + 1], v)
      b.normals[i] = u / size; b.normals[i + 1] /= size; b.normals[i + 2] = v / size
    }
  }
  if (r.ledge) {
    b.wedge({ x, z, y: top - .045, w: width, d: length, ry, h: -drop, color: '#347375', rect })
    b.box({ x, z, y: (r.height2 + floor) / 2 - .025, w: width, h: r.height2 - floor, d: length, ry, color: '#347375', rect })
  } else for (const t of [.05, .5, .95]) {
    const px = r.x1 + dx * t, pz = r.z1 + dz * t, height = r.height + drop * t
    b.box({ x: px, y: (height + floor) / 2, z: pz, w: .06, h: height - floor, d: .06, color: '#65786d', rect })
    if (!drop) b.box({ x: px, y: floor + .02, z: pz, w: .3, h: .04, d: .3, color: '#647267', rect })
  }
  collision.add({ type: 'box', x, z, hx: width / 2 + .015, hz: length / 2, ry, height: r.height, tag: 'skate-rail', skateRailId: r.id })
}

export function buildSkateRails(scene, materials, atlas, lighting, collision, config) {
  const ground = config.ground
  collision.add({ type: 'ramp', x: ground.x, z: ground.z, w: ground.width, d: ground.depth, h: 0, baseHeight: ground.height, ry: 0, tag: 'skate-plaza-floor' })
  const b = new MeshBuilder(lighting, atlas), white = atlas.uv('white')
  for (const surface of parkSurfaces(config)) {
    collision.add(surface)
    buildBank(b, surface, ground.height, white)
  }
  for (const r of config.rails) buildRail(b, r, ground.height, white, collision)
  collision.skateRails = streetRails(collision.all)
  const mesh = new THREE.Mesh(b.build(), materials.opaque)
  mesh.name = 'waterfront-skate-rails'
  mesh.castShadow = mesh.receiveShadow = true
  scene.add(mesh)

  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = 256
  const c = canvas.getContext('2d')
  c.fillStyle = '#174b47'
  c.fillRect(0, 0, 768, 256)
  c.fillStyle = '#f4ae55'
  c.textAlign = 'center'
  c.font = 'bold 44px system-ui'
  c.fillText('WATERFRONT SKATE LINE', 384, 72)
  c.fillStyle = '#eee6ce'
  c.font = '31px system-ui'
  c.fillText('Hold SPACE or OLLIE, release to pop', 384, 136)
  c.fillText('Line up a rail · Steer to balance', 384, 190)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 1.26), new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide }))
  sign.name = 'skate-line-sign'
  sign.position.set(config.sign.x, config.sign.y, config.sign.z)
  scene.add(sign)
  return { mesh, rails: config.rails }
}
