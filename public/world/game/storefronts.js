/**
 * RAFFI WORLD — the shops on the street (world.json `storefronts`): what turns,
 * what stops you, and what E does. Their buildings are gen/shop-houses.js and
 * their paint is gen/downtown-paint.js. Doors into rooms are the interiors' own
 * (their `exit` is the doorstep); a storefront with an `action` (the train)
 * offers that instead.
 */
import * as THREE from 'three'
import { mergeGeometries } from '../vendor/utils/BufferGeometryUtils.js'
import { state, data } from '../engine/state.js'

const RADIUS = 3.2
let fronts = []
let poles = []

export function initStorefronts({ scene, collision }) {
  fronts = data.world.storefronts || []
  poles = []
  const group = new THREE.Group()
  group.name = 'storefronts'
  for (const front of fronts) {
    collision?.add({ type: 'box', x: front.x, z: front.z - Math.cos(front.ry || 0) * 0.25, hx: 3.2, hz: 0.3, ry: front.ry || 0, tag: 'storefront' })
    if (front.style !== 'barber') continue
    // The pole turns, as they do. Somebody ordered the big one.
    const shop = new THREE.Group()
    shop.name = 'storefront:' + front.id
    shop.position.set(front.x, 0, front.z)
    shop.rotation.y = front.ry || 0
    const { x, y, z, r, h } = POLE, texture = poleTexture()
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 20, 1, true), new THREE.MeshBasicMaterial({ map: texture, fog: true }))
    pole.position.set(x, y, z)
    const ends = [1, -1].flatMap(s => [new THREE.SphereGeometry(r * 1.18, 14, 8).translate(x, y + s * (h / 2 + r * 0.45), z), new THREE.BoxGeometry(0.1, 0.1, z).translate(x, y + s * (h / 2 + r * 0.45), z / 2)])
    const caps = new THREE.Mesh(mergeGeometries(ends), new THREE.MeshStandardMaterial({ color: '#e7e3d8', roughness: 0.35, metalness: 0.4 }))
    for (const geometry of ends) geometry.dispose()
    shop.add(pole, caps)
    group.add(shop)
    poles.push(texture)
  }
  scene.add(group)
}
/** Off the corner of the shop, clear of the glass and of anybody's head. */
export const POLE = { x: 4.72, y: 3.2, z: 0.55, r: 0.24, h: 1.9 }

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
