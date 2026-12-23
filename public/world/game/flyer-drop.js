/** A two-ink bill pasted to the apartment wall at the end of Mae’s route.
 * The delivery number and DJ credit come from existing records, including
 * older saves. No separate poster to buy, collect, store or lose. */
import * as THREE from 'three'
import { PRINT_PALETTES } from './print-core.js'

const inks = Object.values(PRINT_PALETTES)
export const HENRY_WALL = { x: -412.56, z: -177.75 }

function pull(ctx, edition, headliner) {
  const [dark, light] = inks[(edition - 1) % inks.length]
  const paper = '#ffedc5'
  const text = (words, y, size, color, weight = 900) => {
    ctx.fillStyle = color
    ctx.font = weight + ' ' + size + 'px sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(words, 180, y, 318)
  }
  ctx.fillStyle = paper
  ctx.fillRect(0, 0, 360, 480)
  text('HENRY ST   /   MAE’S PRESS   /   № ' + String(edition).padStart(2, '0'), 27, 14, dark)
  text('CASA', 106, 89, dark)
  text('ESTRELLA', 163, 63, dark)
  // An off-register sun behind the grooves of a vinyl star.
  ctx.fillStyle = light
  ctx.fillRect(18, 178, 324, 180)
  const disc = (radius, color, offset = 0) => {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(180 + offset, 268 - offset, radius, 0, 2 * Math.PI)
    ctx.fill()
  }
  disc(85, paper, 5)
  disc(84, dark)
  ctx.lineWidth = 1.5
  ctx.strokeStyle = light
  for (let r = 34; r < 81; r += 7) {
    ctx.beginPath()
    ctx.arc(180, 268, r, 0, 2 * Math.PI)
    ctx.stroke()
  }
  ctx.beginPath()
  for (let i = 0; i < 16; i++) {
    const a = i * Math.PI / 8
    const r = i % 2 ? 20 : i % 4 ? 51 : 78
    ctx.lineTo(180 + r * Math.cos(a), 268 + r * Math.sin(a))
  }
  ctx.closePath()
  ctx.fillStyle = paper
  ctx.fill()
  disc(9, dark)
  text(headliner ? 'RAF' : 'OPEN DECKS', 425, headliner ? 80 : 54, dark)
  text('PATIO SETS   •   BERGEN ST', 460, 21, dark)
}

export function createHenryWall(root) {
  let face = null, edition = 0, headliner = false
  return {
    update(wins, played) {
      if (wins === edition && played === headliner) return
      edition = wins
      headliner = played
      if (!edition) {
        if (face) face.visible = false
        return
      }
      if (!face) {
        const canvas = document.createElement('canvas')
        canvas.width = 360
        canvas.height = 480
        const map = new THREE.CanvasTexture(canvas)
        map.colorSpace = THREE.SRGBColorSpace
        map.anisotropy = 4
        const paper = new THREE.MeshStandardMaterial({ map, roughness: .98, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: .18 })
        face = new THREE.Mesh(new THREE.PlaneGeometry(1.74, 2.32), paper)
        face.name = 'henry-st-flyer'
        face.position.set(HENRY_WALL.x, 1.65, HENRY_WALL.z)
        face.rotation.y = Math.PI / 2
        face.receiveShadow = true
        root.add(face)
      }
      face.visible = true
      const map = face.material.map
      pull(map.image.getContext('2d'), edition, headliner)
      map.needsUpdate = true
    },
    snapshot: () => ({ ...HENRY_WALL, edition, headliner, visible: !!face?.visible && root.visible }),
  }
}
