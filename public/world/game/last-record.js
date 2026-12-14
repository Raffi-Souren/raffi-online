/**
 * Tess at the Crib Garage cabinet, the board beside it, and the paint. The
 * race runs in the host page; this side issues the challenge, believes only a
 * checked result, and lets the block remember it.
 */
import * as THREE from 'three'
import { state, data } from '../engine/state.js'
import { resetInput } from '../engine/input.js'
import { makePed } from '../gen/peds.js'
import { toast, setWaypoint, getWaypoint } from './hud.js'
import { drawPrintArt } from './print-art.js'
import { PAPER, recordLine, victoryDesign, paintNozzle, sprayStroke, drawTags, drawBoardArt } from './last-record-art.js'
import {
  RACE_CHALLENGE, RACE_REQUEST, RACE_STOP, FLYER_BOARD, TAG_SPOT, TESS_SPOT, TAG_CANS, TAG_POINT_LIMIT,
  recordById, loadLastRecord, storeLastRecord, createChallenge, raceChallengePrompt, checkRaceResult,
  applyRaceResult, seconds, hangFlyer, tagFlyer, tagPointCount,
} from './last-record-core.js'

const MAE = { x: -333, z: -403 }

let deps = null, memory = null, pending = null, opened = false
let boardCanvas = null, boardTexture = null
const seen = new Set()
const session = []
const nonce = () => (globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`).toLowerCase()
const storage = () => { try { return window.localStorage } catch { return null } }
const save = () => { if (!storeLastRecord(storage(), memory)) deps?.onStorageProblem?.() }

const stamps = new Map()
const nozzle = color => {
  if (!stamps.has(color)) stamps.set(color, paintNozzle(document.createElement('canvas'), color))
  return stamps.get(color)
}

function drawBoard() {
  if (!boardCanvas) return
  drawBoardArt(boardCanvas.getContext('2d'), memory, nozzle)
  boardTexture.needsUpdate = true
}

function buildBoard() {
  const wood = new THREE.MeshStandardMaterial({ color: '#2a1d16', roughness: .85 })
  const group = new THREE.Group()
  group.name = 'last-record-board'
  const post = new THREE.BoxGeometry(.07, 2.05, .07)
  for (const x of [-.52, .52]) { const mesh = new THREE.Mesh(post, wood); mesh.position.set(x, 1.025 + .22, -.02); group.add(mesh) }
  const back = new THREE.Mesh(new THREE.BoxGeometry(1.06, 1.3, .04), wood)
  back.position.set(0, 1.47, -.04)
  group.add(back)
  boardCanvas = document.createElement('canvas')
  boardCanvas.width = 600; boardCanvas.height = 720
  boardTexture = new THREE.CanvasTexture(boardCanvas)
  boardTexture.colorSpace = THREE.SRGBColorSpace
  boardTexture.anisotropy = 4
  // A little light of its own, so the flyer reads under the street lamps.
  const face = new THREE.Mesh(new THREE.PlaneGeometry(.98, 1.18), new THREE.MeshStandardMaterial({ map: boardTexture, emissiveMap: boardTexture, emissive: '#ffffff', emissiveIntensity: .32, roughness: .92 }))
  face.position.set(0, 1.47, -.015)
  face.name = 'last-record-flyer'
  group.add(face)
  group.position.set(FLYER_BOARD.x, 0, FLYER_BOARD.z)
  group.traverse(node => { if (node.isMesh) node.castShadow = node.receiveShadow = true })
  deps.scene.add(group)
  deps.collision?.add({ type: 'box', x: FLYER_BOARD.x, z: FLYER_BOARD.z - .03, hx: FLYER_BOARD.hx, hz: FLYER_BOARD.hz, height: 2.3, tag: 'flyer-board' })
  drawBoard()
}

function buildTess() {
  const tess = makePed(data.npcs, 'commuter', state.seed + ':race:tess', deps.materials.actor, deps.atlas, data.blocks.vertexLighting)
  tess.name = 'ped:race-tess'
  tess.position.set(TESS_SPOT.x, .2, TESS_SPOT.z)
  tess.rotation.y = -.75
  Object.assign(tess.userData, { npcId: 'race:tess', appearanceId: 'tess', conversationCharacter: true, locomotionStyle: 'relaxed' })
  ;(deps.actorScene || deps.scene).add(tess)
}

// ------------------------------------------------------------------ challenge and result

/** Steps up to the cabinet (start) or asks from the phone or the arcade menu (no start). */
export function requestRace(start) {
  if (!deps || window.parent === window) return false
  const challenge = createChallenge(memory, start, nonce())
  if (!challenge) return false
  pending = challenge
  resetInput()
  window.parent.postMessage({ type: RACE_CHALLENGE, challenge }, location.origin)
  return true
}

function newsForSession() {
  const won = session.filter(entry => entry.outcome === 'record').map(entry => recordById(entry.result.stake)?.title).filter(Boolean)
  const last = session.at(-1)
  session.length = 0
  if (!last) return
  if (memory.flyer) {
    const lead = won.length ? `You took ${won.join(' and ')} off Tess.` : `You beat Tess by ${seconds(memory.flyer.rival - memory.flyer.time)}s.`
    toast(`${lead} Mae can pull your victory flyer at her print table.`, 6)
    if (!state.mission.active && (!getWaypoint() || getWaypoint().label?.startsWith('MAE'))) setWaypoint(MAE, 'MAE · VICTORY FLYER')
  } else if (last.outcome === 'lost') {
    toast(`Tess pinned a card on her board: “${last.result.verdict} Rematch?”`, 6)
  }
}

function receive(event) {
  if (event.source !== window.parent || event.origin !== location.origin) return
  const value = event.data
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== 2) return
  if (value.type === 'raffi-world:activity' && typeof value.active === 'boolean') {
    // Back in the city: this cabinet visit is over, and any news is shown now.
    if (value.active) { pending = null; newsForSession() }
    return
  }
  if (value.type === RACE_REQUEST && value.action === 'challenge') { requestRace(false); return }
  const check = checkRaceResult(event, window.parent, location.origin, pending, memory, seen)
  if (!check.ok) return
  seen.add(check.result.race)
  const applied = applyRaceResult(memory, check.result)
  if (!applied.outcome) return
  memory = applied.memory
  save()
  drawBoard()
  session.push({ outcome: applied.outcome, result: check.result })
}

// ------------------------------------------------------------------ city hooks

export function initLastRecord(options) {
  deps = options
  memory = loadLastRecord(storage())
  buildBoard()
  buildTess()
  window.addEventListener('message', receive)
}

/** The cabinet's prompt names what is on the line. */
export function raceCabinetContext(ctx) {
  if (!deps || !ctx || ctx.target !== RACE_STOP.id) return ctx
  return { ...ctx, label: 'RACE', prompt: raceChallengePrompt(memory) }
}

export function lastRecordContext() {
  if (!deps || opened || !memory?.hung || state.mode !== 'foot' || state.interior || state.mission.active) return null
  return { ...TAG_SPOT, kind: 'tag-flyer', key: 'E', label: 'TAG', prompt: 'TAG YOUR VICTORY FLYER', target: TAG_SPOT }
}

/** For Mae's table: the win waiting to be pulled, if there is one. */
export function pendingVictoryFlyer() {
  return memory?.flyer ? { ...structuredClone(memory.flyer), recordLine: recordLine(memory.flyer) } : null
}

export function hangVictoryFlyer(layers) {
  const result = hangFlyer(memory, layers)
  if (!result.hung) return false
  memory = result.memory
  save()
  drawBoard()
  if (!state.mission.active && (!getWaypoint() || getWaypoint().label?.startsWith('MAE'))) setWaypoint({ x: TAG_SPOT.x, z: TAG_SPOT.z }, 'YOUR FLYER · CRIB GARAGE')
  return true
}

export const lastRecordSnapshot = () => ({ memory: structuredClone(memory), pending: pending ? structuredClone(pending) : null, tagOpen: opened })

// ------------------------------------------------------------------ tag

let root, canvas, art, hand, meter, undoButton, clearButton, strokes = [], can = 5, cap = 1, aim = { x: 500, y: 500 }, painting = null

const HAND = (color) => `<svg viewBox="0 0 76 139" aria-hidden="true"><defs><linearGradient id="lr-metal"><stop stop-color="#181717"/><stop offset=".26" stop-color="#766f65"/><stop offset=".68" stop-color="#241f1a"/><stop offset="1" stop-color="#15120e"/></linearGradient><radialGradient id="lr-palm" cx=".38" cy=".68" r=".68"><stop stop-color="#ffe8bd" stop-opacity=".34"/><stop offset=".79" stop-color="#ffefda" stop-opacity=".7"/><stop offset="1" stop-color="#fffbda" stop-opacity=".91"/></radialGradient></defs><g stroke="#fff8dc9c"><rect x="11" y="14" width="12" height="14" rx="2" fill="#c7bdb1"/><path d="M1 34Q2 24 20 21T43 34V124Q42 133 22 133T1 124Z" fill="url(#lr-metal)"/><path fill="${color}" d="M1 34Q22 40 43 34V72L1 86Z"/><path d="M1 123Q22 131 43 123M1 120Q22 127 43 120M11 108H33M11 111H33" fill="none"/><path d="M64 88Q52 82 44 85Q43 75 35 69L8 55Q1 52 4 46Q7 42 13 44L25 48L27 36L10 18Q4 10 11 7Q16 5 21 11L34 21Q39 18 43 24Q49 23 52 30Q57 29 61 36L69 49Q73 57 68 66Z" stroke-width="1.5" fill="url(#lr-palm)"/><path d="M35 22L46 36M44 25L53 37M53 31L60 41M25 48Q33 47 38 54" fill="none"/></g></svg>`

function buildTagUi() {
  const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = new URL('./last-record.css', import.meta.url).href; document.head.append(css)
  root = document.createElement('section')
  root.className = 'tag-flyer hidden'
  root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-labelledby', 'tag-flyer-title')
  root.innerHTML = `<div class="tag-card"><header><h2 id="tag-flyer-title">Tag your flyer</h2><p class="tag-meter" aria-live="polite"></p><button type="button" data-tag="undo">Undo</button><button type="button" data-tag="clear">Clear</button><button type="button" data-tag="done" class="tag-done">Done</button></header>
    <div class="tag-wall"><canvas width="468" height="610" tabindex="0" role="application" aria-label="Your victory flyer. Drag to spray, or aim with the arrow keys and hold Space to paint. Done keeps your paint on the block."></canvas><span class="tag-hand" hidden></span></div>
    <div class="tag-tools"><div class="tag-caps" role="group" aria-label="Spray size"></div><div class="tag-cans" role="group" aria-label="Paint colour"></div></div></div>`
  document.body.append(root)
  canvas = root.querySelector('canvas'); hand = root.querySelector('.tag-hand'); meter = root.querySelector('.tag-meter')
  undoButton = root.querySelector('[data-tag=undo]'); clearButton = root.querySelector('[data-tag=clear]')
  art = document.createElement('canvas'); art.width = 600; art.height = 720
  const caps = root.querySelector('.tag-caps'), cans = root.querySelector('.tag-cans')
  ;['Fine', 'Medium', 'Wide'].forEach((name, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', name); b.title = name
    b.innerHTML = `<span style="width:${6 + 6 * i}px;height:${6 + 6 * i}px"></span>`
    b.addEventListener('click', () => { cap = i; syncTools() }); caps.append(b)
  })
  ;['Ivory', 'Black', 'Cherry', 'Taxi', 'Mint', 'Blue', 'Orchid'].forEach((name, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', name); b.title = name
    b.innerHTML = `<span class="tag-can" style="background:${TAG_CANS[i]}"><b>BC</b></span>`
    b.addEventListener('click', () => { can = i; syncTools() }); cans.append(b)
  })
  undoButton.addEventListener('click', () => { if (!painting) { strokes.pop(); redraw(); syncTools() } })
  clearButton.addEventListener('click', () => { if (!painting) { strokes = []; redraw(); syncTools() } })
  root.querySelector('[data-tag=done]').addEventListener('click', closeFlyerTag)
  canvas.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || painting !== null) return
    event.preventDefault(); canvas.focus({ preventScroll: true })
    try { canvas.setPointerCapture(event.pointerId) } catch { /* released below either way */ }
    begin(event.pointerId); point(event)
  })
  canvas.addEventListener('pointermove', event => { if (event.isPrimary) point(event) })
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(name, event => { if (painting === event.pointerId) painting = null })
  canvas.addEventListener('pointerleave', () => { hand.hidden = true })
  canvas.addEventListener('blur', () => { painting = null })
  canvas.addEventListener('keydown', event => {
    const dx = Number(event.key === 'ArrowRight') - Number(event.key === 'ArrowLeft'), dy = Number(event.key === 'ArrowDown') - Number(event.key === 'ArrowUp')
    if (!dx && !dy && event.key !== ' ') return
    event.preventDefault(); event.stopPropagation()
    if (event.key === ' ' && !event.repeat && painting === null) begin('keyboard')
    const step = event.shiftKey ? 6 : 22
    moveAim(Math.max(0, Math.min(1000, aim.x + dx * step)), Math.max(0, Math.min(1000, aim.y + dy * step)))
  })
  canvas.addEventListener('keyup', event => { if (event.key === ' ' && painting === 'keyboard') painting = null })
  root.addEventListener('keydown', event => {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeFlyerTag(); return }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') { event.preventDefault(); undoButton.click(); return }
    if (event.key !== 'Tab') return
    const nodes = [...root.querySelectorAll('button:not([disabled]),canvas')].filter(n => n.getClientRects().length), i = nodes.indexOf(document.activeElement)
    if (event.shiftKey && i <= 0) { event.preventDefault(); nodes.at(-1)?.focus() } else if (!event.shiftKey && i === nodes.length - 1) { event.preventDefault(); nodes[0]?.focus() }
  })
  window.addEventListener('blur', () => { painting = null })
}

function syncTools() {
  root.querySelectorAll('.tag-caps button').forEach((b, i) => b.setAttribute('aria-pressed', String(i === cap)))
  root.querySelectorAll('.tag-cans button').forEach((b, i) => b.setAttribute('aria-pressed', String(i === can)))
  hand.innerHTML = HAND(TAG_CANS[can])
  const left = Math.max(0, 1 - tagPointCount(strokes) / TAG_POINT_LIMIT)
  meter.textContent = left > 0 ? `Paint left ${Math.round(left * 100)}%` : 'Out of paint. Undo to keep going.'
  undoButton.disabled = clearButton.disabled = !strokes.length
}

function redraw() {
  const c = canvas.getContext('2d')
  c.clearRect(0, 0, canvas.width, canvas.height)
  c.drawImage(art, PAPER.x, PAPER.y, PAPER.w, PAPER.h, 0, 0, canvas.width, canvas.height)
  drawTags(c, { x: 0, y: 0, w: canvas.width, h: canvas.height }, strokes, nozzle)
}

function begin(source) {
  if (tagPointCount(strokes) >= TAG_POINT_LIMIT) return
  painting = source
  strokes.push({ c: can, s: cap, p: [] })
  syncTools()
}

function point(event) {
  const b = canvas.getBoundingClientRect()
  moveAim(Math.round(Math.max(0, Math.min(1, (event.clientX - b.left) / b.width)) * 1000), Math.round(Math.max(0, Math.min(1, (event.clientY - b.top) / b.height)) * 1000))
}

function moveAim(x, y) {
  aim = { x, y }
  hand.hidden = false
  hand.style.left = x / 10 + '%'; hand.style.top = y / 10 + '%'
  const stroke = strokes.at(-1)
  if (painting === null || !stroke) return
  const n = stroke.p.length
  // Spaced points keep a long stroke within the paint budget.
  if (n && Math.hypot(stroke.p[n - 2] - x, stroke.p[n - 1] - y) < 6) return
  if (tagPointCount(strokes) >= TAG_POINT_LIMIT) { painting = null; syncTools(); return }
  stroke.p.push(x, y)
  sprayStroke(canvas.getContext('2d'), { x: 0, y: 0, w: canvas.width, h: canvas.height }, stroke, stroke.p.length / 2 - 1, nozzle)
  if (stroke.p.length % 20 === 0) syncTools()
}

export function openFlyerTag() {
  if (!lastRecordContext()) return false
  if (!root) buildTagUi()
  opened = true
  painting = null
  strokes = structuredClone(memory.hung.tags)
  drawPrintArt(art.getContext('2d'), victoryDesign(memory.hung), memory.hung.layers)
  deps.onOpen?.()
  root.classList.remove('hidden')
  redraw(); syncTools()
  canvas.focus({ preventScroll: true })
  return true
}

/** Done and Escape both keep the paint: nothing on the block is lost by leaving. */
export function closeFlyerTag() {
  if (!opened) return
  opened = false
  painting = null
  const kept = tagFlyer(memory, strokes.filter(stroke => stroke.p.length >= 2))
  if (kept.tagged) { memory = kept.memory; save(); drawBoard() }
  if (getWaypoint()?.label === 'YOUR FLYER · CRIB GARAGE') setWaypoint(null)
  root.classList.add('hidden')
  resetInput()
  deps.onClose?.()
  document.getElementById('view')?.focus({ preventScroll: true })
}

export const isFlyerTagOpen = () => opened
