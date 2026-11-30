/**
 * RAFFI WORLD — the Hudson Line and the antique barn (data/finds.json).
 * Atlantic Terminal sells a ticket upstate; the ride is a few seconds out
 * the window (river, hills, poles going by) and lands you in the Hudson
 * Antique Barn, where each crate can be dug once a trip for a record, a
 * one-off piece of clothing, or a few dollars. The ride home is free.
 */
import { state, data, bus } from '../engine/state.js'
import { enterInterior, exitInterior } from './interiors.js'
import { CRATE_KEY, readCrate, writeCrate, rollFind, crateDepth } from './finds-core.js'
import { own, owns } from './wardrobe.js'
import { earn, pay } from './life.js'
import { toast } from './hud.js'

const LISTS = { tops: 'top', tees: 'tee', bottoms: 'bottom', shoes: 'shoes', caps: 'cap', glasses: 'glasses', hair: 'hair', beards: 'beard' }
const storage = () => { try { return globalThis.localStorage } catch { return null } }
let crate = null
let dug = new Set()
let riding = false
let els = {}
let skip = null
let lines = 0

const finds = () => data.finds
const barn = () => (data.world.interiors || []).find((room) => room.train)

export function initUpstate() {
  let stored = null
  try { stored = storage()?.getItem(CRATE_KEY) ?? null } catch {}
  crate = readCrate(stored, finds())
  const $ = (id) => document.getElementById(id)
  els = { root: $('train-ride'), canvas: $('train-view'), next: $('train-next') }
  const end = () => skip?.()
  els.root?.addEventListener('pointerup', end)
  window.addEventListener('keydown', (event) => { if (riding && (event.key === 'e' || event.key === 'E' || event.key === 'Enter' || event.key === ' ')) end() })
}

function save() {
  try { storage()?.setItem(CRATE_KEY, writeCrate(crate)) } catch {}
}

function say(kind) {
  const list = finds()?.ownerLines?.[kind] || []
  if (!list.length) return
  bus.emit('dialogue', { text: list[lines++ % list.length], label: finds().owner || 'OWNER', accent: '#C9A45A', duration: 3 })
}

/** Rides the train: 'up' from Atlantic Terminal (paid), 'home' from the barn. */
export async function rideTrain(direction) {
  if (riding) return false
  const room = barn()
  if (!room) return false
  if (direction === 'up') {
    if (state.interior || state.mode !== 'foot') return false
    if (!pay(finds().fare, 'A ticket upstate')) return false
    toast(`HUDSON LINE · −$${finds().fare} · round trip`, 2.4)
  }
  riding = true
  bus.emit('sfx', 'ui-confirm')
  if (els.next) els.next.textContent = direction === 'up' ? `NEXT STOP · ${room.name}` : 'NEXT STOP · ATLANTIC TERMINAL, BROOKLYN'
  els.root?.classList.remove('hidden')
  requestAnimationFrame(() => els.root?.classList.add('show'))
  await wait(450)
  // Behind the window, the world swaps.
  if (direction === 'up') {
    enterInterior(room.id)
    crate.trips++
    dug = new Set()
    save()
  } else exitInterior()
  await ride(direction === 'up' ? -1 : 1, (finds().rideSeconds || 5) * 1000)
  els.root?.classList.remove('show')
  await wait(350)
  els.root?.classList.add('hidden')
  riding = false
  if (direction === 'up') say('arrive')
  bus.emit('train', { direction })
  return true
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** The view out the window until the time is up or the player taps through. */
function ride(direction, duration) {
  return new Promise((resolve) => {
    const canvas = els.canvas, ctx = canvas?.getContext('2d')
    const start = performance.now()
    let done = false
    const finish = () => { if (!done) { done = true; skip = null; resolve() } }
    // A tap skips, once the ride has had a moment.
    skip = () => { if (performance.now() - start > 900) finish() }
    const frame = (now) => {
      if (done) return
      const t = (now - start) / 1000
      if (ctx) paintWindow(ctx, canvas.width, canvas.height, t, direction)
      if (now - start >= duration) finish()
      else requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  })
}

function paintWindow(ctx, w, h, t, direction) {
  const scroll = (speed) => ((direction * t * speed) % w + w) % w
  // Sky.
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.6)
  sky.addColorStop(0, '#7fa8c9'); sky.addColorStop(1, '#e9e1cf')
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h)
  // Far hills (slow), the river, near hills, trees, poles (fast).
  const ridge = (y, amp, period, color, speed, seed) => {
    const off = scroll(speed)
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(0, h)
    for (let x = 0; x <= w; x += 8) {
      const u = (x + off) / period
      ctx.lineTo(x, y - amp * (0.6 * Math.sin(u + seed) + 0.4 * Math.sin(u * 2.3 + seed * 2)))
    }
    ctx.lineTo(w, h); ctx.fill()
  }
  ridge(h * 0.42, 34, 90, '#8ea0a8', 14, 1)
  ridge(h * 0.5, 26, 60, '#6f8a6a', 30, 2)
  ctx.fillStyle = '#9bb4bf'; ctx.fillRect(0, h * 0.56, w, h * 0.1)
  ctx.fillStyle = 'rgba(255,255,255,0.35)'
  for (let i = 0; i < 12; i++) { const x = (i * 97 + scroll(60)) % w; ctx.fillRect(x, h * 0.58 + (i % 3) * 9, 26, 2) }
  ridge(h * 0.72, 18, 40, '#4c6b45', 120, 3)
  const trees = scroll(260)
  for (let i = -1; i < 9; i++) {
    const x = ((i * 92 + trees) % (w + 92)) - 46
    ctx.fillStyle = '#2f4a2c'; ctx.beginPath(); ctx.moveTo(x, h * 0.82); ctx.lineTo(x + 22, h * 0.62); ctx.lineTo(x + 44, h * 0.82); ctx.fill()
  }
  ctx.fillStyle = '#3a3027'; ctx.fillRect(0, h * 0.82, w, h * 0.18)
  const poles = scroll(520)
  ctx.fillStyle = '#1f1a16'
  for (let i = -1; i < 3; i++) ctx.fillRect(((i * 300 + poles) % (w + 300)) - 150, h * 0.18, 6, h * 0.72)
  // The window frame and a little sway.
  const sway = Math.sin(t * 9) * 1.5
  ctx.strokeStyle = '#d9d2c3'; ctx.lineWidth = 26; ctx.strokeRect(13, 13 + sway, w - 26, h - 26)
  ctx.strokeStyle = '#8b8378'; ctx.lineWidth = 4; ctx.strokeRect(26, 26 + sway, w - 52, h - 52)
}

/** Digging in the barn: the context at a crate you haven't dug this trip. */
export function digContext() {
  const room = state.interior
  if (!room?.train || state.mode !== 'foot' || riding) return null
  for (const spot of room.spots || []) {
    if (spot.kind !== 'dig') continue
    if (Math.hypot(spot.x - state.player.x, spot.z - state.player.z) > spot.radius) continue
    if (dug.has(spot.id)) return { x: spot.x, z: spot.z, radius: spot.radius, kind: 'dug', key: 'E', label: 'DUG', prompt: 'PICKED CLEAN · TRY ANOTHER', target: spot.id }
    return { x: spot.x, z: spot.z, radius: spot.radius, kind: 'dig', key: 'E', label: spot.label, prompt: spot.prompt, target: spot.id }
  }
  return null
}

function findPieces() {
  const out = []
  for (const [list, slot] of Object.entries(LISTS)) for (const [id, piece] of Object.entries(data.looks?.[list] || {})) if (piece.find) out.push({ slot, id, name: piece.name })
  return out
}

/** Digs one crate; returns what turned up. */
export function dig(spotId) {
  if (dug.has(spotId)) { say('empty'); return null }
  dug.add(spotId)
  const pieces = findPieces()
  const owned = new Set(pieces.filter((piece) => owns(piece.slot, piece.id)).map((piece) => `${piece.slot}:${piece.id}`))
  const spot = (barn()?.spots || []).find((entry) => entry.id === spotId)
  const found = rollFind({ spot: spotId, trip: crate.trips, crate, finds: finds(), findPieces: pieces, ownedPieces: owned, prefer: spot?.prefer || null })
  if (found.type === 'record') {
    crate.records.push(found.id)
    save()
    toast(`RECORD · ${found.title} — ${found.artist} (${found.year}) · ${crate.records.length}/${finds().records.length} in your crate`, 4.5)
    say('record')
  } else if (found.type === 'piece') {
    own(found.slot, found.id)
    toast(`FOUND · ${found.name.toUpperCase()} · change into it at any mirror`, 4.5)
    say('piece')
  } else {
    earn(found.amount, { quiet: true })
    toast(`SOLD TO ${finds().owner} · +$${found.amount}`, 3)
    say('cash')
  }
  bus.emit('sfx', 'pickup')
  bus.emit('dig', found)
  return found
}

/** How deep your record crate is, 0..1 (the gig reads it). */
export function crateLevel() {
  return crate ? crateDepth(crate, finds()) : 0
}

/** Read-only, for smokes. */
export function upstateSnapshot() {
  return { riding, trips: crate?.trips || 0, records: [...(crate?.records || [])], dug: [...dug] }
}
