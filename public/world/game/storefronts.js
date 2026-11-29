/**
 * RAFFI WORLD — shopfronts on the street (world.json `storefronts`): a facade
 * set back behind the pavement with lit windows, a door and a painted sign.
 * Doors into rooms are the interiors' own (their `exit` is the doorstep);
 * a storefront with an `action` (the train) offers that instead.
 */
import * as THREE from 'three'
import { mergeGeometries } from '../vendor/utils/BufferGeometryUtils.js'
import { state, data } from '../engine/state.js'

const STYLES = {
  barber: { wall: '#ece6da', trim: '#8d2329', sign: ['#8d2329', '#f6f1e6'], glow: '#ffe7bf' },
  thrift: { wall: '#2f4a3a', trim: '#c9a45a', sign: ['#1f3328', '#f2d58c'], glow: '#ffdca0' },
  station: { wall: '#1f3b57', trim: '#e7e3d8', sign: ['#0f2236', '#f4f1ea'], glow: '#d8ecff' },
  venue: { wall: '#9a4e24', trim: '#f2bd45', sign: ['#3a1a0c', '#ffd27a'], glow: '#ffc27a' },
}
const RADIUS = 3.2
let fronts = []
let poles = []

export function initStorefronts({ scene, collision }) {
  fronts = data.world.storefronts || []
  poles = []
  const group = new THREE.Group()
  group.name = 'storefronts'
  for (const front of fronts) {
    const style = STYLES[front.style] || STYLES.thrift
    const shop = new THREE.Group()
    shop.name = 'storefront:' + front.id
    shop.position.set(front.x, 0, front.z)
    shop.rotation.y = front.ry || 0
    // Parts are gathered by kind and merged: one draw for the build, one for
    // everything lit, one for the sign (and the barber's pole).
    const solids = [], lits = []
    const part = (list, geometry, color, x, y, z) => {
      const flat = geometry.index ? geometry.toNonIndexed() : geometry
      if (flat !== geometry) geometry.dispose()
      flat.translate(x, y, z)
      const c = new THREE.Color(color), colors = new Float32Array(flat.attributes.position.count * 3)
      for (let i = 0; i < colors.length; i += 3) { colors[i] = c.r; colors[i + 1] = c.g; colors[i + 2] = c.b }
      flat.setAttribute('color', new THREE.BufferAttribute(colors, 3))
      if (!flat.attributes.uv) flat.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(flat.attributes.position.count * 2), 2))
      list.push(flat)
    }
    const solid = (geometry, color, x, y, z) => part(solids, geometry, color, x, y, z)
    const lit = (geometry, color, x, y, z) => part(lits, geometry, color, x, y, z)
    solid(new THREE.BoxGeometry(6.4, 4.4, 0.5), style.wall, 0, 2.2, -0.25)
    solid(new THREE.BoxGeometry(6.6, 0.18, 0.62), style.trim, 0, 4.45, -0.2)
    solid(new THREE.BoxGeometry(6.4, 0.3, 0.56), style.trim, 0, 0.15, -0.22)
    // Windows either side of the door glow with the room inside.
    for (const x of [-2.15, 2.15]) {
      solid(new THREE.BoxGeometry(1.9, 1.75, 0.06), style.trim, x, 1.55, 0.01)
      lit(new THREE.PlaneGeometry(1.7, 1.55), style.glow, x, 1.55, 0.05)
    }
    solid(new THREE.BoxGeometry(1.4, 2.5, 0.06), '#2a2420', 0, 1.25, 0.01)
    lit(new THREE.PlaneGeometry(1.1, 2.2), style.glow, 0, 1.2, 0.05)
    if (front.style === 'barber') {
      // The pole turns, as they do.
      const texture = poleTexture()
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 1.1, 16, 1, true), new THREE.MeshBasicMaterial({ map: texture, fog: true }))
      pole.position.set(3.35, 2.3, 0.25)
      shop.add(pole)
      solid(new THREE.SphereGeometry(0.16, 12, 8), '#e7e3d8', 3.35, 2.92, 0.25)
      solid(new THREE.SphereGeometry(0.16, 12, 8), '#e7e3d8', 3.35, 1.68, 0.25)
      poles.push(texture)
    } else if (front.style === 'station') {
      // Globe lamps either side of the entrance.
      for (const x of [-3.5, 3.5]) {
        solid(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 6), '#1c2a36', x, 1.3, 0.3)
        lit(new THREE.SphereGeometry(0.22, 12, 8), '#7fe0a0', x, 2.75, 0.3)
      }
    } else if (front.style === 'venue') {
      // String lights along the top of the front.
      for (let i = 0; i <= 14; i++) {
        const u = i / 14
        lit(new THREE.SphereGeometry(0.06, 6, 4), '#ffe6a8', -3.1 + u * 6.2, 4.15 - Math.sin(u * Math.PI) * 0.35, 0.3)
      }
    }
    const build = new THREE.Mesh(mergeGeometries(solids), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }))
    build.castShadow = build.receiveShadow = true
    const glow = new THREE.Mesh(mergeGeometries(lits), new THREE.MeshBasicMaterial({ vertexColors: true, fog: true }))
    for (const geometry of [...solids, ...lits]) geometry.dispose()
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 0.95), new THREE.MeshBasicMaterial({ map: signTexture(front, style), fog: true }))
    sign.position.set(0, 3.35, 0.03)
    sign.name = 'storefront-sign:' + front.id
    shop.add(build, glow, sign)
    group.add(shop)
    collision?.add({ type: 'box', x: front.x, z: front.z - Math.cos(front.ry || 0) * 0.25, hx: 3.2, hz: 0.3, ry: front.ry || 0, tag: 'storefront' })
  }
  scene.add(group)
}

function signTexture(front, style) {
  const canvas = document.createElement('canvas')
  canvas.width = 768; canvas.height = 126
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = style.sign[0]; ctx.fillRect(0, 0, 768, 126)
  ctx.strokeStyle = style.sign[1]; ctx.lineWidth = 4; ctx.strokeRect(8, 8, 752, 110)
  ctx.fillStyle = style.sign[1]
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  ctx.font = 'bold 52px Georgia, "Times New Roman", serif'
  ctx.fillText(fit(ctx, front.title, 700), 384, 52)
  ctx.font = 'bold 20px Tahoma, Verdana, sans-serif'
  ctx.fillText(fit(ctx, front.sub || '', 700), 384, 98)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

function poleTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 64; canvas.height = 128
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#f4f1ea'; ctx.fillRect(0, 0, 64, 128)
  for (let i = -4; i < 8; i++) {
    ctx.fillStyle = i % 2 ? '#c8232c' : '#2c5aa0'
    ctx.beginPath(); ctx.moveTo(0, i * 24); ctx.lineTo(64, i * 24 + 40); ctx.lineTo(64, i * 24 + 52); ctx.lineTo(0, i * 24 + 12); ctx.fill()
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapT = THREE.RepeatWrapping
  return texture
}

function fit(ctx, text, width) {
  let value = text
  while (value.length > 1 && ctx.measureText(value).width > width) value = value.slice(0, -2) + '…'
  return value
}

export function updateStorefronts(dt) {
  for (const texture of poles) texture.offset.y = (texture.offset.y + dt * 0.35) % 1
}

/** A storefront with an action of its own (the train), on foot at its door. */
export function storefrontContext() {
  if (state.mode !== 'foot' || state.interior) return null
  let best = null, bestDistance = RADIUS
  for (const front of fronts) {
    if (!front.action) continue
    const dx = front.x + Math.sin(front.ry || 0) * 1.6 - state.player.x, dz = front.z + Math.cos(front.ry || 0) * 1.6 - state.player.z
    const distance = Math.hypot(dx, dz)
    if (distance <= bestDistance) { best = front; bestDistance = distance }
  }
  return best && { x: best.x, z: best.z, radius: RADIUS, kind: best.action, key: 'E', label: best.action === 'train' ? 'TRAIN' : 'ENTER', prompt: best.action === 'train' ? `TRAIN UPSTATE · ${best.title}` : best.title, target: best.id }
}

/** Read-only, for smokes. */
export function storefrontsSnapshot() {
  return fronts.map((front) => ({ id: front.id, x: front.x, z: front.z, interior: front.interior || null, action: front.action || null }))
}
