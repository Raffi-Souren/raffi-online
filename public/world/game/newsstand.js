/** RAF DAILY's street edition on Atlantic Avenue. */
import * as THREE from 'three'
import { data, state } from '../engine/state.js'
import { standBoard, wrapLines } from './daily-core.js'
import { readDaily } from './daily-feed.js'

const WIDTH = 2.5
const DEPTH = 1.3
const FETCH_RADIUS = 70
const READ_RADIUS = 1.7
let stand, action, texture, printed, nextRead = 0
let pending = false

// The enamel cabinet, canopy, counter and bundled papers share one draw call.
function cabinet() {
  const parts = [
    // width, height, depth, center x/y/z, paint
    [WIDTH, 0.42, DEPTH, 0, 0.21, 0, '#283e3d'],
    [2.4, 2.12, 1.04, 0, 1.45, 0, '#3c655c'],
    [WIDTH, 0.1, DEPTH, 0, 2.51, 0, '#d78958'],
    [WIDTH, 0.09, DEPTH, 0, 2.605, 0, '#284340'],
    [2.4, 0.07, 0.2, 0, 0.79, 0.55, '#935f48'],
  ]
  for (const x of [-0.79, 0, 0.79]) {
    parts.push([0.62, 0.09, 0.16, x, 0.87, 0.55, '#ded6bd'])
    parts.push([0.034, 0.096, 0.166, x + 0.08, 0.87, 0.55, '#997354'])
  }
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.8 }), parts.length)
  const matrix = new THREE.Matrix4()
  parts.forEach(([w, h, d, x, y, z, paint], i) => {
    mesh.setMatrixAt(i, matrix.makeScale(w, h, d).setPosition(x, y, z))
    mesh.setColorAt(i, new THREE.Color(paint))
  })
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}

function printBoard(board) {
  if (printed && board.headline === printed.headline && board.score === printed.score) return
  printed = board
  const canvas = texture.image
  const ctx = canvas.getContext('2d')
  const margin = 32
  const fits = (line) => ctx.measureText(line).width <= canvas.width - 2 * margin
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#faf4e5'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = '#192825'
  ctx.font = '900 72px Arial, sans-serif'
  ctx.fillText('RAF DAILY', margin, 57)
  ctx.fillRect(margin, 108, canvas.width - 2 * margin, 5)
  ctx.fillRect(margin, 118, canvas.width - 2 * margin, 2)
  ctx.font = 'bold 49px Georgia, serif'
  const headline = wrapLines(board.headline || 'Awaiting the next edition', fits, 3)
  headline.forEach((line, i) => ctx.fillText(line, margin, 160 + i * 56))
  ctx.fillStyle = '#244840'
  ctx.fillRect(0, 346, canvas.width, 154)
  ctx.fillStyle = '#ffd89b'
  ctx.font = 'bold 28px Arial, sans-serif'
  ctx.fillText('THE BOX', margin, 376)
  ctx.fillStyle = '#fffaf0'
  ctx.font = 'bold 36px Arial, sans-serif'
  const scores = wrapLines(board.score || 'Waiting for scores', fits, 2)
  scores.forEach((line, i) => ctx.fillText(line, margin, 419 + i * 43))
  texture.needsUpdate = true
}

export function initNewsstand({ scene, collision }) {
  stand = data.world.newsstand
  if (!stand) return
  const { x, z, ry } = stand
  const kiosk = new THREE.Group()
  kiosk.name = 'newsstand'
  kiosk.position.set(x, 0, z)
  kiosk.rotation.y = ry
  const canvas = document.createElement('canvas')
  canvas.width = 800
  canvas.height = 500
  texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  const face = new THREE.Mesh(new THREE.PlaneGeometry(2.24, 1.4), new THREE.MeshBasicMaterial({ map: texture, fog: true }))
  face.name = 'newsstand-board'
  face.position.set(0, 1.66, 0.524)
  kiosk.add(cabinet(), face)
  scene.add(kiosk)
  // The physics engine measures XZ rotation in the opposite direction to Three.
  collision.add({ type: 'box', x, z, hx: WIDTH / 2, hz: DEPTH / 2, height: 2.65, ry: -ry, tag: 'newsstand' })
  action = {
    x: x + Math.sin(ry) * 1.25, z: z + Math.cos(ry) * 1.25, radius: READ_RADIUS,
    kind: 'newsstand', key: 'E', label: 'READ', prompt: 'READ RAF DAILY',
  }
  printed = null
  printBoard(standBoard(null, null))
}

export function newsstandContext() {
  if (!action || state.mode !== 'foot' || state.interior) return null
  return Math.hypot(state.player.x - action.x, state.player.z - action.z) <= READ_RADIUS ? action : null
}

export function updateNewsstand() {
  if (!stand || state.interior || pending || performance.now() < nextRead) return
  const dx = state.player.x - stand.x, dz = state.player.z - stand.z
  if (dx * dx + dz * dz > FETCH_RADIUS * FETCH_RADIUS) return
  pending = true
  // The phone and board share the edition cache. Recheck it only while nearby.
  void readDaily().then(({ news, sports }) => printBoard(standBoard(news, sports))).finally(() => {
    nextRead = performance.now() + 30_000
    pending = false
  })
}
