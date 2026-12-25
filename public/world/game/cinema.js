/**
 * Paints the film (script in cinema-core.js) on the wall on Smith: once a
 * shot by day, when it is only a title card, and eight times a second after
 * dark, when somebody is near enough to be watching it.
 */
import * as THREE from 'three'
import { audioBeat } from '../engine/audio.js'
import { addStreetPower, powerAt } from '../engine/city-power.js'
import { state } from '../engine/state.js'
import { brush } from '../gen/brush.js'
import { CINEMA } from '../gen/downtown.js'
import { ROOFS, filmAt } from './cinema-core.js'

const W = 320, H = 180, CREAM = '#f4ecd8', GOLD = '#ffd27a', INK = '#0e141c'
/** Pictures a second. Anyone who asked for less motion gets a slide show: a new one every six seconds. */
const FAR = 130, RATE = 8, SLIDES = 1 / 6
/** Fixed windows and stars: the same city every night. */
const speck = (i, n) => { const v = Math.sin(i * 127.1 + n * 311.7) * 43758.5453; return v - Math.floor(v) }

function sky(ctx, dawn) {
  const g = ctx.createLinearGradient(0, 0, 0, H)
  g.addColorStop(0, dawn ? '#3d4f86' : '#141d3c'); g.addColorStop(0.62, dawn ? '#c9788a' : '#3a3f78'); g.addColorStop(1, dawn ? '#ffc27a' : '#8a5a8a')
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)
  if (!dawn) for (let i = 0; i < 40; i++) { ctx.fillStyle = 'rgba(244,236,216,' + (0.3 + speck(i, 3) * 0.6) + ')'; ctx.fillRect(speck(i, 1) * W, speck(i, 2) * 80, 1.4, 1.4) }
}
const moon = (ctx, x, y, r) => { ctx.fillStyle = '#f8e6b4'; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = 'rgba(214,186,130,.5)'; for (const [u, v, q] of [[-0.3, -0.2, 0.22], [0.35, 0.1, 0.16], [-0.05, 0.42, 0.13]]) { ctx.beginPath(); ctx.arc(x + u * r, y + v * r, q * r, 0, Math.PI * 2); ctx.fill() } }

/** A row of buildings sliding by at `speed`. `lit` is how many of their windows are up. */
function city(ctx, shift, base, color, seed, lit, glow = GOLD) {
  for (let i = -1; i < 9; i++) {
    const n = i + Math.floor(shift / 52), x = i * 52 - (shift % 52), h = 34 + speck(n, seed) * 62
    ctx.fillStyle = color; ctx.fillRect(x, base - h, 50, h + 80)
    if (speck(n, seed + 1) > 0.6) { ctx.fillRect(x + 14, base - h - 13, 16, 13); ctx.fillRect(x + 20, base - h - 18, 4, 6) }
    for (let r = 0; r < Math.floor(h / 13); r++) for (let c = 0; c < 4; c++) if (speck(n * 31 + r * 7 + c, seed + 2) < 0.12 + lit * 0.75) { ctx.fillStyle = glow; ctx.fillRect(x + 7 + c * 11, base - h + 7 + r * 13, 5, 7) }
  }
}
function boombox(ctx, x, y, on, beat) {
  const bump = on ? Math.max(0, 1 - (beat % 1) * 2.4) : 0
  ctx.strokeStyle = '#aeb6b8'; ctx.lineWidth = 3; ctx.strokeRect(x + 14, y - 47, 48, 10)
  ctx.fillStyle = '#d9583f'; ctx.fillRect(x, y - 38, 76, 38); ctx.fillStyle = '#23262b'; ctx.fillRect(x + 27, y - 33, 22, 14); ctx.fillStyle = on ? GOLD : '#5b626c'; ctx.fillRect(x + 27, y - 15, 22, 5)
  for (const s of [14, 62]) { ctx.fillStyle = '#23262b'; ctx.beginPath(); ctx.arc(x + s, y - 18, 11.5, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = on ? '#8fd6c6' : '#5b626c'; ctx.beginPath(); ctx.arc(x + s, y - 18, 5 + bump * 3, 0, Math.PI * 2); ctx.fill() }
}
function notes(ctx, x, y, s) {
  for (let i = 0; i < 5; i++) {
    const t = (s * 0.32 + i / 5) % 1, u = x + (i % 3 - 1) * 24 + Math.sin(t * 7 + i) * 8, v = y - t * 74
    ctx.globalAlpha = Math.min(1, (1 - t) * 2); ctx.fillStyle = ctx.strokeStyle = [GOLD, '#8fd6c6', '#ff9d6b', CREAM, '#d9b3e6'][i]; ctx.beginPath(); ctx.ellipse(u, v, 4, 3, -0.4, 0, Math.PI * 2); ctx.fill(); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(u + 3.4, v); ctx.lineTo(u + 3.4, v - 13); ctx.lineTo(u + 9, v - 9); ctx.stroke()
  }
  ctx.globalAlpha = 1
}
/** Feet at `y`, middle at `x`. Without her sheet the film still runs; she is just somewhere else in it. */
function cat(ctx, sheet, { x, y, frame }, size = 1) {
  if (!sheet) return
  ctx.imageSmoothingEnabled = false; ctx.drawImage(sheet, frame * 128, 0, 128, 96, x - 64 * size, y - 91 * size, 128 * size, 96 * size)
}

/** By day the wall is a card telling you to come back. */
export function drawCard(ctx) {
  ctx.fillStyle = '#efe4c8'; ctx.fillRect(0, 0, W, H); ctx.fillStyle = '#d9583f'; ctx.fillRect(0, 0, W, 13); ctx.fillRect(0, H - 13, W, 13)
  for (let i = 0; i < 20; i++) { ctx.fillStyle = '#efe4c8'; ctx.fillRect(i * 16 + 5, 4, 6, 5); ctx.fillRect(i * 16 + 5, H - 9, 6, 5) }
  brush(ctx, 'TONIGHT', W / 2, 52, 22, '#d9583f', { weight: 0.24, nib: 0.5 }); brush(ctx, 'NINE LIVES,', W / 2, 87, 24, '#1b2226', { weight: 0.24, nib: 0.5 }); brush(ctx, 'ONE RADIO', W / 2, 117, 24, '#1b2226', { weight: 0.24, nib: 0.5 })
  brush(ctx, 'WITH MARNI, AS HERSELF · WHEN IT IS DARK', W / 2, 146, 9, '#1b2226', { weight: 0.18, fit: 280 })
}

export function drawFilm(ctx, seconds, sheet, beat = seconds * 1.6) {
  const f = filmAt(seconds)
  if (f.id === 'title' || f.id === 'end') {
    sky(ctx, f.id === 'end'); if (f.id === 'title') moon(ctx, 160, 74, 48); city(ctx, 40, 176, '#0e141c', 5, 0.12)
    if (f.id === 'title') { brush(ctx, 'NINE LIVES,', W / 2, 74, 27, '#1b2226', { weight: 0.24, nib: 0.5 }); brush(ctx, 'ONE RADIO', W / 2, 106, 27, '#1b2226', { weight: 0.24, nib: 0.5 }) } else { brush(ctx, 'THE END', W / 2, 78, 32, CREAM, { weight: 0.22, nib: 0.5 }); brush(ctx, 'STAY PUT, IT STARTS AGAIN', W / 2, 104, 11, CREAM, { weight: 0.18 }) }
    return f
  }
  if (f.id === 'roofs') {
    const view = f.cat.x - 120
    sky(ctx); moon(ctx, 250 - view * 0.02, 38, 19); city(ctx, 400 + view * 0.22, 128, '#262d54', 11, 0.2); city(ctx, 900 + view * 0.5, 150, '#1b2142', 17, 0.16)
    for (const [a, b, y] of ROOFS) {
      const x = a - view; ctx.fillStyle = INK; ctx.fillRect(x, y, b - a, H - y); ctx.fillStyle = '#4a3a4e'; ctx.fillRect(x - 3, y - 3, b - a + 6, 6)
      ctx.fillStyle = '#19202c'; ctx.fillRect(x + 34, y - 20, 13, 18); ctx.fillRect(x + b - a - 56, y - 14, 9, 12); ctx.fillStyle = '#c98a5a'; for (let i = 0; i < Math.floor((b - a) / 26); i++) if (speck(i + a, 9) > 0.55) ctx.fillRect(x + 12 + i * 26, y + 16, 9, 13)
    }
    cat(ctx, sheet, { ...f.cat, x: f.cat.x - view }, 0.72)
    return f
  }
  // The roof where somebody left a radio.
  sky(ctx, f.id === 'sleep' && f.t > 0.55); if (f.id !== 'sleep') moon(ctx, 42, 40, 17); city(ctx, 700, 122, '#232a50', 23, f.lit, f.on && f.id === 'radio' && Math.floor(beat) % 2 ? '#ffb48a' : GOLD); city(ctx, 260, 138, '#181e3a', 29, f.lit)
  ctx.fillStyle = INK; ctx.fillRect(0, 140, W, 40); ctx.fillStyle = '#4a3a4e'; ctx.fillRect(0, 137, W, 6)
  if (f.id === 'sleep') { boombox(ctx, 158, 138, true, beat); cat(ctx, sheet, f.cat, 0.8); notes(ctx, 232, 104, f.into * 0.5) } else { boombox(ctx, 212, 138, f.on, beat); cat(ctx, sheet, f.cat, 0.95); if (f.on) notes(ctx, 252, 92, f.into) }
  return f
}

let show = null
export function initCinema({ root, small, glow, reducedMotion = () => false }) {
  const canvas = document.createElement('canvas'), scale = small ? 1 : 2
  canvas.width = W * scale; canvas.height = H * scale
  const ctx = canvas.getContext('2d'); ctx.scale(scale, scale)
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.generateMipmaps = false; map.minFilter = THREE.LinearFilter
  const material = new THREE.MeshBasicMaterial({ map, name: 'world:cinema' }); addStreetPower(material)
  const { screen } = CINEMA, mesh = new THREE.Mesh(new THREE.PlaneGeometry(screen.w, screen.h), material)
  mesh.position.set(screen.x + 0.04, screen.y, screen.z); mesh.rotation.y = Math.PI / 2; mesh.name = 'cinema'; mesh.matrixAutoUpdate = false; mesh.updateMatrix()
  root.add(mesh)
  show = { mesh, map, ctx, glow, reducedMotion, sheet: null, asked: false, frame: null, dark: null, shot: null, drawn: 0 }
  drawCard(ctx); map.needsUpdate = true
  return mesh
}
/** Her picture is only sent for when there is a film to be in. */
function send(view) {
  view.asked = true
  if (typeof Image === 'undefined') return
  const image = new Image(); image.onload = () => { view.sheet = image; view.frame = null }; image.src = '/room/marni.png'
}
export function stepCinema(now = Date.now() / 1000) {
  if (!show || state.interior) return
  const { screen } = CINEMA, view = show, dark = (view.glow?.color.r ?? 0) > 0.9 && powerAt(screen.x, screen.z) > 0 // no picture in a power cut
  view.mesh.material.color.setScalar(dark ? 1.12 : 0.86)
  if (Math.hypot(state.player.x - screen.x, state.player.z - screen.z) > FAR && view.dark === dark) return
  if (!dark) { if (view.dark !== false) { drawCard(view.ctx); view.map.needsUpdate = true; view.shot = 'card' } view.dark = false; return }
  if (!view.asked) send(view)
  const calm = view.reducedMotion(), rate = calm ? SLIDES : RATE, frame = Math.floor(now * rate)
  if (frame === view.frame && view.dark) return
  view.frame = frame; view.dark = true; view.drawn++
  view.shot = drawFilm(view.ctx, frame / rate, view.sheet, calm ? 0 : audioBeat() ?? undefined).id
  view.map.needsUpdate = true
}
export const cinemaSnapshot = () => show && { dark: show.dark, shot: show.shot, cat: !!show.sheet, drawn: show.drawn }
