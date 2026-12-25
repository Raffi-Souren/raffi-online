/**
 * RAFFI WORLD — the DJ gig at Casa Estrella (Bergen St), played on Ghost Deck.
 * Marisol books you at her door; the booth in the patio room opens your set: the
 * real Ghost Deck fills the screen with the set clock and the crowd meter
 * over it, and the desktop mix and the city's radio step aside. End the set
 * and the room goes off, you get paid (more for a deep record crate and a
 * fresh cut), and Marisol texts about it. Rules in dj-gig-core.js.
 */
import * as THREE from 'three'
import { clone } from '../vendor/utils/SkeletonUtils.js'
import { state, data, bus } from '../engine/state.js'
import { loadPopulation, loadPopulationTemplate } from '../engine/population.js'
import { requestMusicFocus } from '../engine/audio.js'
import { getQuality } from '../engine/render.js'
import { interiorById } from './interiors.js'
import { earn, eatTaco, lifeEvent } from './life.js'
import { registerActivity } from './regulars.js'
import { crateLevel } from './upstate.js'
import { toast, setObjective } from './hud.js'
import { DANCERS, DJ_KEY, GIG, boothReady, clock, crowdBars, crowdEnergy, readRecord, setPay, writeRecord } from './dj-gig-core.js'

export const GHOST_DECK_URL = 'https://raffi-souren.github.io/ghost-deck/'
const VENUE = 'venue'
/** What she puts on it, in the order she trusts you with it. */
const SALSA = ['Green one first. It’s friendly.', 'Orange. It has opinions.', 'Red. I warned you. This is me warning you.', 'Red again? Does your family know about this?']
const CHEERS = ['ONE MORE!', 'Who IS this?!', 'Run it back!', 'Okay DJ!', 'This is my song!']
const storage = () => { try { return globalThis.localStorage } catch { return null } }

let deps = null
let els = {}
let record = null
let set = null            // { startedAt (ms), played (s), lastTick (ms) } while the deck is open
let lastSetAt = -Infinity
let energy = GIG.idleEnergy
let invited = false
let tacos = 0, tacoAt = -Infinity
let crowd = null, crowdLoading = false
let ticker = 0

export function initDjGig(options) {
  deps = options
  let stored = null
  try { stored = storage()?.getItem(DJ_KEY) ?? null } catch {}
  record = readRecord(stored)
  const $ = (id) => document.getElementById(id)
  els = { root: $('dj-set'), deck: $('dj-deck'), clock: $('dj-clock'), meter: $('dj-meter'), end: $('dj-end'), hint: $('dj-hint') }
  els.end?.addEventListener('click', () => endSet())
  // One at a time: while you finish it she has time to talk.
  registerActivity('taco', () => {
    if (!eatTaco(record.sets > 0)) return
    tacoAt = state.time
    marisol(SALSA[Math.min(tacos++, SALSA.length - 1)], 3)
  }, () => state.time - tacoAt > 60)
  els.deck?.addEventListener('load', () => { if (set && els.deck.src.startsWith('http')) { set.loaded = true; if (els.hint) els.hint.textContent = 'Choose “Load a demo session”, mix, and keep the patio moving. End the set when you’re done.' } })
}

const marisol = (text, duration) => bus.emit('dialogue', { text, label: 'MARISOL', accent: '#FFC27A', duration })

function venue() {
  return (data.world.interiors || []).find((room) => room.id === VENUE)
}

/** At the booth inside Casa Estrella: spin, or wait for the next slot. */
export function boothContext() {
  const room = state.interior
  if (room?.id !== VENUE || state.mode !== 'foot' || set) return null
  const booth = room.booth || { x: 0, z: -3.6 }
  const x = booth.x, z = booth.z + 1.25
  if (Math.hypot(x - state.player.x, z - state.player.z) > 1.8) return null
  if (!boothReady(lastSetAt, state.time)) {
    const wait = Math.ceil((GIG.cooldown - (state.time - lastSetAt)) / 60)
    return { x, z, radius: 1.8, kind: 'dj-wait', key: 'E', label: 'WAIT', prompt: `NEXT SET IN ${wait} MIN · GET A TACO`, target: VENUE }
  }
  return { x, z, radius: 1.8, kind: 'dj-set', key: 'E', label: 'SPIN', prompt: 'SPIN YOUR SET · GHOST DECK', target: VENUE }
}

/** Opens the deck. The caller pauses the city underneath. */
export function startSet() {
  if (set || !els.root) return false
  set = { startedAt: performance.now(), played: 0, lastTick: performance.now(), loaded: false }
  requestMusicFocus()
  if (els.hint) els.hint.textContent = 'Opening Ghost Deck…'
  els.deck.src = GHOST_DECK_URL
  els.root.classList.remove('hidden')
  els.end?.focus({ preventScroll: true })
  clearInterval(ticker)
  ticker = setInterval(tick, 250)
  tick()
  setObjective('DJ GIG · CASA ESTRELLA · PLAY YOUR SET')
  bus.emit('dj', { event: 'start' })
  // If the deck never loads (offline, blocked), the set still counts.
  setTimeout(() => { if (set && !set.loaded && els.hint) els.hint.textContent = 'Ghost Deck is slow to load. The set clock is running; play it here or in its own tab, and end the set when you’re done.' }, 12000)
  return true
}

function tick() {
  if (!set) return
  const now = performance.now()
  // Only time with the set in front of you counts.
  if (!document.hidden) set.played += Math.min(1, (now - set.lastTick) / 1000)
  set.lastTick = now
  energy = crowdEnergy(set.played, crateLevel())
  if (els.clock) els.clock.textContent = clock(set.played)
  if (els.meter) els.meter.style.setProperty('--bars', String(crowdBars(energy)))
  els.meter?.setAttribute('aria-label', `Crowd ${crowdBars(energy)} of 5`)
}

/** Ends the set: the room's reaction, the pay, the text. */
export function endSet() {
  if (!set) return null
  tick()
  clearInterval(ticker)
  const played = set.played
  set = null
  els.deck.src = 'about:blank'
  els.root.classList.add('hidden')
  const fresh = (state.freshUntil || 0) > state.time
  const depth = crateLevel()
  const result = setPay(played, { depth, fresh })
  earn(result.pay + result.tip, { quiet: true })
  lastSetAt = state.time
  setObjective('')
  if (result.soundcheck) {
    toast(`SOUNDCHECK · ${clock(played)} · +$${result.pay} · a full set is a minute or more`, 4.5)
    energy = GIG.idleEnergy
  } else {
    record.sets++
    record.best = Math.max(record.best, Math.round(played))
    try { storage()?.setItem(DJ_KEY, writeRecord(record)) } catch {}
    const extras = [result.tip ? `+$${result.tip} fresh-cut tips` : '', depth > 0.05 ? `crate +${Math.round(depth * GIG.crateBonus * 100)}%` : ''].filter(Boolean).join(' · ')
    toast(`SET DONE · ${clock(played)} · +$${result.pay}${extras ? ' · ' + extras : ''}`, 5)
    energy = 1
    bus.emit('sfx', 'compliance-clear')
    bus.emit('dialogue', { text: CHEERS[record.sets % CHEERS.length], label: 'THE PATIO', accent: '#FFC27A', duration: 2.4 })
    lifeEvent({ type: 'dj-set', count: record.sets })
  }
  bus.emit('dj', { event: 'end', seconds: played, ...result })
  deps?.close?.()
  return result
}

export function isSetOpen() {
  return !!set
}

/** One frame: the invite, and the crowd in the room. */
export function updateDjGig(dt) {
  // Marisol catches you at her door the first time you pass, and texts the booking.
  if (!invited && !state.interior && state.mode === 'foot' && state.frame % 15 === 0) {
    const door = venue()?.exit
    if (door && Math.hypot(door.x - state.player.x, door.z - state.player.z) < 10) {
      invited = true
      marisol('You’re Raf, right? Our DJ cancelled. The booth’s yours tonight. Bring your Ghost Deck.', 4)
      lifeEvent({ type: 'casa-invite' })
    }
  }
  if (state.interior?.id !== VENUE) return
  if (!crowd && !crowdLoading) void buildCrowd()
  if (!crowd) return
  // After a set the room comes down slowly.
  if (!set) energy += (GIG.idleEnergy - energy) * Math.min(1, dt * 0.08)
  const rate = 0.65 + energy * 0.7
  for (const dancer of crowd) {
    dancer.mixer.update(dt * rate * dancer.speed)
    // At full tilt people bounce; without a dance clip they sway and bob to it.
    const beat = state.time * 7.5 * dancer.speed + dancer.phase
    dancer.model.position.y = Math.max(0, Math.sin(beat)) * (dancer.sway ? 0.03 + energy * 0.05 : Math.max(0, energy - 0.6) * 0.18)
    if (dancer.sway) { dancer.model.rotation.z = Math.sin(beat / 2) * (0.04 + energy * 0.06); dancer.model.rotation.y = dancer.yaw + Math.sin(beat / 4) * 0.25 }
  }
}

async function buildCrowd() {
  crowdLoading = true
  try {
    const room = interiorById(VENUE)
    const catalog = await loadPopulation()
    const spec = venue()
    const booth = spec.booth || { x: 0, z: -3.6 }
    // The dance clip lives on the detailed models; the low tier sways the light ones instead.
    const low = ['low', 'performance'].includes(getQuality().tier)
    const spots = low ? DANCERS : DANCERS.slice(0, 6)
    const group = new THREE.Group()
    group.name = 'venue-crowd'
    const dancers = []
    for (let i = 0; i < spots.length && i < catalog.identities.length; i++) {
      const identity = catalog.identities[(i * 5 + 3) % catalog.identities.length]
      const template = await loadPopulationTemplate(identity.id, low ? 'far' : 'near')
      const model = clone(template.scene)
      const [x, z] = spots[i]
      model.position.set(x, 0, z)
      model.rotation.y = Math.atan2(booth.x - x, booth.z - z) + (i % 2 ? 0.25 : -0.25)
      model.traverse((object) => { if (object.isMesh) { object.frustumCulled = false; object.castShadow = false } })
      const mixer = new THREE.AnimationMixer(model)
      const clip = template.animations.find((entry) => entry.name === 'dance') || template.animations.find((entry) => entry.name === 'idle')
      const action = mixer.clipAction(clip)
      action.play()
      action.time = (i * 0.37) % clip.duration
      group.add(model)
      dancers.push({ model, mixer, speed: 0.9 + (i % 3) * 0.08, phase: i * 1.3, sway: clip.name !== 'dance', yaw: model.rotation.y })
      room?.collision?.add({ type: 'circle', x, z, r: 0.32, tag: 'dancer' })
    }
    room?.group.add(group)
    crowd = dancers
  } catch (error) {
    console.warn('[raffi-world] the crowd could not come in:', error)
    crowd = []
  } finally {
    crowdLoading = false
  }
}

/** The credit on Mae’s poster only counts full sets, never soundchecks. */
export const patioSets = () => record?.sets || 0

/** Read-only, for smokes. */
export function djSnapshot() {
  return { open: !!set, played: set?.played || 0, energy, bars: crowdBars(energy), sets: patioSets(), best: record?.best || 0, lastSetAt, crowd: crowd?.length || 0, deck: els.deck?.src || '' }
}
