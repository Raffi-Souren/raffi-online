/** Original two-colour wing cuts and cream lettering on the Willow Place wall.
 * The underpaint stays translucent so the brickwork shows through. */
import * as THREE from 'three'
import { makeRng } from '../engine/state.js'

export function createMural() {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 512
  const ctx = canvas.getContext('2d')
  const ink = '#152e43', gold = '#ffb848', paper = '#fff2cd', blue = '#2b959e', fire = '#e46437'
  function shape(color, path) {
    ctx.fillStyle = color
    ctx.fill(new Path2D(path))
  }
  function spot(x, y, r, color) {
    ctx.beginPath()
    ctx.arc(x, y, r, 0, 2 * Math.PI)
    ctx.fillStyle = color
    ctx.fill()
  }
  shape(ink, 'M16 93 L1004 8 1004 432 16 503Z')
  shape(blue, 'M16 430 L1004 354 1004 399 16 485Z')
  shape(fire, 'M16 455 L1004 374 1004 390 16 478Z')
  spot(254, 252, 168, fire)
  spot(254, 252, 145, gold)
  // A racing homer wheeling over the rooftops, one wing in shadow.
  shape(blue, 'M222 258 Q269 84 424 29 L388 105 410 94 371 166 384 162 332 252Z')
  shape(paper, 'M263 210 Q191 62 12 12 Q64 104 124 135 L63 110 Q96 173 160 193 L109 184 Q140 227 197 246 L148 243 207 276 Q199 306 239 324 L101 431 212 403 225 412 288 342 Q376 347 387 266 L455 241 394 228 Q377 173 327 206 L293 239Z')
  shape(ink, 'M296 254 Q335 193 366 221 L382 244 Q362 314 315 312 L286 314Z')
  shape(blue, 'M320 235 Q311 269 351 285 Q331 310 292 307Z')
  shape(ink, 'M270 259 Q197 87 54 42 L240 227 144 153 238 253 178 218 252 280Z')
  shape(fire, 'M382 227 L433 241 379 250Z')
  spot(357, 231, 10, gold)
  spot(358, 231, 5, ink)
  spot(360, 229, 2, paper)
  ctx.translate(473, 146)
  ctx.transform(1, -.088, 0, 1, 0, 0)
  function letters(text, y, size, color) {
    ctx.font = '900 ' + size + 'px sans-serif'
    ctx.fillStyle = color
    ctx.fillText(text, 0, y, 486)
  }
  letters('W I L L O W   P L A C E', 0, 36, gold)
  letters('HOMING', 108, 128, paper)
  letters('CLUB', 210, 122, paper)
  letters('BROOKLYN HEIGHTS    •    NY', 319, 29, paper)
  // Dry-brush gaps and worn paint. Use a private stream, separate from the city.
  const rng = makeRng('willow-ink')
  ctx.resetTransform()
  ctx.globalCompositeOperation = 'destination-out'
  for (let i = 0; i < 2300; i++) {
    ctx.globalAlpha = rng.range(.12, .65)
    ctx.fillRect(rng.range(0, 1024), rng.range(0, 512), rng.range(1, 11), rng.range(.35, 2))
  }
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  const mural = new THREE.Mesh(new THREE.PlaneGeometry(16, 7.5),
    new THREE.MeshBasicMaterial({ map, transparent: true, opacity: .86, depthWrite: false }))
  mural.name = 'willow-landing:homing-club'
  mural.position.set(-485.445, 4.5, -166.8)
  mural.rotation.y = Math.PI / 2
  return mural
}
