/**
 * RAFFI WORLD — BLACKOUT as it is played (rules in blackout-core.js, light in
 * engine/city-power.js, relays in relays.js). Five dark districts, five people
 * you already know, any order you like. missions.js starts the night, steps it
 * and tells it when a stop is done; the party at the end is block-party.js.
 */
import { state, data, bus } from '../engine/state.js'
import { cutPower, feedDistrict, restorePower } from '../engine/city-power.js'
import { loopBeat, loopParts, requestMusicFocus, setLoopPart, startLoop, stopLoop } from '../engine/audio.js'
import { makePed, animatePed } from '../gen/peds.js'
import { makePropObject } from '../gen/props.js'
import { allLit, approachCue, coolingIn, coverIn, createNight, expectedAt, freshCoat, isLit, isWatched, keepNight, LOOP_BARS, nightTally, relight, stepApproach, STRUT, strutLoop, TAILED, watchIn } from './blackout-core.js'
import { closePanel } from './panel.js'
import { makeRelayLamps, showWave, waveOpen } from './blackout-view.js'
import { BOOTH } from './block-party-core.js'
import { endParty, openParty, partyHeld, partyPeople } from './block-party.js'
import { setComplianceTier } from './compliance.js'
import { closeCourier, courierRow } from './courier.js'
import { queueDialogue } from './dialogue.js'
import { setRadio, toast } from './hud.js'
import { stopKey } from './mission-core.js'
import { onComplianceCleared, pursuerNear, setPursuitRules } from './pursuit.js'
import { INSTRUMENTS, SONG } from './set-time-song.js'
import { hideStories } from './street-stories.js'

let deps = null
let night = null
/** What a night that ended early left behind: the light, the work, the clock and the most Heat. */
let kept = null
let stops = []
let cast = []
let props = []
let lamps = null
let warned = 0
let told = false
let inWatched = null
let expecting = null
let warnedOf = null
let song = null
let later = []

export function initBlackout(options) { deps = options }

export const nightOn = () => !!night
const stopOf = (id) => stops.find(({ relay }) => relay === id)
const named = (id) => data.world.districts.find((district) => district.id === id)
const say = (id, key, options = {}) => {
  const { who } = stopOf(id)
  if (who[key]) queueDialogue(who[key].map((text) => ({ text, label: who.name, accent: who.accent })), { duration: 3.4, ...options })
}

// ------------------------------------------------------- the lights go out ---

export function startNight(run) {
  stops = run.route.points.map((point, index) => ({ ...point, index })).filter(({ relay }) => relay)
  night = createNight(stops.map(({ relay, x, z }) => ({ id: relay, x, z })), kept?.night)
  cutPower(deps.scene, deps.materials.emissive, stops.map(({ relay, x, z }) => ({ id: relay, x, z, bounds: named(relay).bounds })))
  setPursuitRules({ cooling, cover, post, posted })
  hideStories(stops.map(({ who }) => who.id))
  people()
  warned = 0
  told = false
  inWatched = expecting = warnedOf = null
  later = []
  song = { parts: [], dial: dial(), mine: false, joinAt: 0 }
  // Whatever an earlier try lit is still lit, and still counts.
  for (const id of night.lit) {
    const { index } = stopOf(id)
    feedDistrict(id, true)
    run.completedPointIndexes.push(index)
    run.work[stopKey('route', index)] = kept.work[stopKey('route', index)]
    song.parts.push(STRUT[song.parts.length].id)
  }
  if (kept) {
    run.elapsed = kept.elapsed
    run.peakHeat = Math.max(run.peakHeat, kept.peakHeat)
    toast(`${night.lit.length} OF ${stops.length} STILL LIT FROM LAST TIME`, 4)
  }
  // Leave the saved dial alone, even when the player saves in the dark.
  state.radio.blackout = true
  setRadio(null)
  lamps.update(state.time, night)
  if (allLit(night)) gather()
  playSong()
  mark()
}

/** The night is over, won or not. What was lit is remembered until it is won. */
export function endNight(run, won) {
  if (!night) return null
  const tally = nightTally(night, run.elapsed)
  const light = won ? null : keepNight(night)
  kept = light && { night: light, work: { ...run.work }, elapsed: run.elapsed, peakHeat: run.peakHeat }
  setPursuitRules(null)
  restorePower()
  if (ownsLoop()) stopLoop(0.6)
  state.radio.blackout = false
  setRadio(state.radio.on ? data.radio.stations[state.radio.stationIndex] : null)
  if (!partyHeld()) for (const { ped } of cast) {
    ped.removeFromParent()
    ped.geometry.dispose()
  }
  endParty(won)
  hideStories([])
  for (const prop of props) {
    prop.removeFromParent()
    prop.traverse(mesh => mesh.geometry?.dispose())
  }
  lamps?.dispose()
  lamps = song = night = null
  if (waveOpen()) closePanel()
  cast = []; props = []; stops = []; later = []
  state.relayMarkers = []
  closeCourier()
  return tally
}

/** A different save, or a new campaign: that night never happened. */
export function forgetNight() { kept = null }

// ------------------------------------------------- who is out there, and where ---

function people() {
  for (const { relay, who, cabinet } of stops) {
    const ped = makePed(data.npcs, who.archetype || 'commuter', (who.story ? 'story-' : 'relay-') + who.id, deps.materials.actor, deps.atlas, data.blocks.vertexLighting)
    Object.assign(ped.userData, {
      npcId: who.story ? 'story-' + who.id : 'relay:' + who.id, storyCharacter: who.id, activityRole: 'regular',
      ...(who.story ? { appearanceSeed: 'street-story:' + who.id } : { appearanceId: who.look, outfit: who.outfit || null }),
    })
    ped.position.set(who.x, 0, who.z)
    ped.rotation.y = who.yaw || 0
    deps.scene.add(ped)
    cast.push({ relay, who, ped, phase: 0, met: false })
    const box = makePropObject(deps.atlas, data.props, 'relay-cabinet', deps.materials, data.blocks.vertexLighting)
    box.position.set(cabinet.x, 0, cabinet.z)
    box.rotation.y = cabinet.yaw || 0
    box.updateMatrixWorld(true)
    // On the same grid as everything else: its own lamp comes on with the street.
    deps.scene.add(box)
    props.push(box)
  }
  lamps = makeRelayLamps(stops)
  deps.scene.add(lamps.group)
}

const mark = () => { state.relayMarkers = stops.filter(({ relay }) => !isLit(night, relay)).map(({ x, z, who }) => ({ x, z, accent: who.accent })) }

// ---------------------------------------------------------- light is safety ---

const cooling = () => coolingIn(night, state.district)

/** Too close to a patrol to work a relay. Once the city is lit, the block has your back. */
export const tailedAt = ({ x, z, room }) => !!night && !room && !allLit(night) && pursuerNear(x, z, TAILED)

/** Where they think you are going, once somebody has heard you. */
const post = () => (expecting = night && expectedAt(night, state.player, expecting))

/** Said once a relay: their first car is already there. */
function posted({ id }) {
  if (warnedOf === id) return
  warnedOf = id
  toast(`THEY’RE WAITING · ${named(id).name}`, 3.4)
}

/** Reply All Repaint: they were looking for the old car, on every block that heard it. */
export function repainted() {
  if (!night || allLit(night)) return
  freshCoat(night)
  inWatched = null
  warned = 0
  later.push({ left: 0.2, run: () => toast('NEW COLOR · THEY DON’T KNOW THIS CAR', 3.4) })
}

/** How far a block party looks after its own, in metres. */
const BLOCK = 90

/** Caught where the lights are on: somebody walks over. True when they talked the officers round. */
function cover() {
  if (allLit(night) && partyHeld() && Math.hypot(state.player.x - BOOTH.x, state.player.z - BOOTH.z) < BLOCK) {
    queueDialogue({ text: 'It’s a block party, officer. You want to arrest the block?', label: 'MR. OKAFOR', accent: '#7FD1AE' }, { duration: 3.4 })
  } else {
    const friend = coverIn(night, state.district)
    if (!friend) return false
    say(friend, 'cover')
  }
  setComplianceTier(0, 0)
  onComplianceCleared({ leave: true })
  toast('COVERED · HEAT GONE', 3)
  return true
}

// ------------------------------------------------------------ minute by minute ---

export function stepNight(dt, run, { x, z, speed, mode, room }) {
  if (!night) return
  // A skipped light wave may close before the next downbeat. Keep
  // listening for that bar even when the camera owns player input.
  playSong()
  // In a shop the song and the dial carry on. The street waits outside.
  if (room) return
  const here = { x, z, speed, onFoot: mode !== 'vehicle' }
  stepApproach(night, here)
  paintCue(approachCue(night, here), tailedAt({ x, z }))
  for (const line of later) line.left -= dt
  for (const line of later.filter(({ left }) => left <= 0)) line.run()
  later = later.filter(({ left }) => left > 0)

  // The dark is where they look for you, harder with every district you bring back.
  const watch = watchIn(night, state.district)
  if (state.compliance.tier < watch) {
    setComplianceTier(watch)
    if (watch > warned) {
      toast(watch === 1 ? 'DARK STREETS · THE HEAT WON’T COOL HERE' : 'THEY’RE LOOKING HARDER IN THE DARK', 3.4)
      warned = watch
    }
  }
  // Say it once each time you drive into a lit district that is no shelter.
  const watched = isWatched(night, state.district) ? state.district : null
  if (watched !== inWatched) {
    inWatched = watched
    if (watched && state.compliance.tier) toast('WATCHED BLOCK · HEAT WON’T COOL HERE', 3)
  }

  for (const entry of cast) {
    if (partyHeld()) break
    const dx = x - entry.ped.position.x, dz = z - entry.ped.position.z, distance = Math.hypot(dx, dz)
    if (distance > 90) continue
    const yaw = distance < 26 ? Math.atan2(dx, dz) : entry.who.yaw || 0, ped = entry.ped
    ped.rotation.y += Math.atan2(Math.sin(yaw - ped.rotation.y), Math.cos(yaw - ped.rotation.y)) * Math.min(1, dt * 4)
    entry.phase += dt * 0.4
    ped.userData.animationState = distance < 26 && !isLit(night, entry.relay) ? 'talk' : 'idle'
    animatePed(ped, data.npcs, ped.userData.animationState, dt, 0, entry.phase)
    if (distance < 48 && !entry.met && !isLit(night, entry.relay)) {
      entry.met = true
      say(entry.relay, 'hail', { ambient: true, duration: 4 })
    }
  }
  lamps?.update(state.time, night)
}

function paintCue(cue, tailed = false) {
  if (!cue) { if (night.cued) closeCourier(); night.cued = false; return }
  night.cued = true
  const { who } = stopOf(cue.id)
  if (tailed && cue.kind !== 'ease') courierRow('Lose the patrol', 'Too close to work', { alert: true })
  else if (cue.kind === 'heard') courierRow('They heard you', 'Block watched', { alert: true })
  else if (cue.kind === 'ease') courierRow('Ease off ≤15 mph', 'They hear engines', { alert: true })
  else courierRow('Rolling in quiet', who.name.replace('THE ', ''))
}

// ------------------------------------------------------------- one comes back ---

/** A relay goes over. The street takes a breath while its light runs out through the district. */
export function relayDone(run, index) {
  const stop = stops.find((item) => item.index === index)
  if (!night || !stop) return
  const id = stop.relay, done = relight(night, id)
  if (!done) return
  feedDistrict(id)
  lamps.update(state.time, night)
  mark()
  paintCue(null)
  state.radio.blackout = true
  song.dial = dial()
  // Look slightly ahead of the downbeat. A slow frame crossing it must still add the part.
  song.joinAt = ownsLoop() ? Math.ceil(loopBeat() / 4) * 4 - 0.15 : 0
  playSong()
  const last = allLit(night)
  if (stop.note) bus.emit('field-note', stop.note)
  if (last) gather()
  showWave({
    stop, name: named(id).name, part: done.part?.name, count: `${night.lit.length} of ${stops.length}`,
    district: named(id).bounds, song: playSong,
    onDone() {
      if (!night) return
      if (done.heat) setComplianceTier(state.compliance.tier + done.heat)
      run.peakHeat = Math.max(run.peakHeat, state.compliance.tier)
      inWatched = done.quiet ? null : id
      toast(done.eased ? `QUIET · THEY’VE LEFT ${named(done.eased).name}`
        : done.quiet ? 'QUIET ARRIVAL · SAFE BLOCK' : 'THEY HEARD YOU · BLOCK WATCHED', 3.4)
      say(id, 'lit')
      if (!done.quiet && !told && !last) {
        told = true
        later.push({ left: 3.8, run: () => queueDialogue({ text: 'Lit, but they’re parked on it. Roll into the next one quietly and they’ll drop it. Or get the car repainted.', label: 'THE ENGINEER', accent: '#7CF29C' }, { duration: 5 }) })
      }
      if (last) later.push({ left: 4.2, run: () => say(id, 'last') })
    },
  })
}

// ------------------------------------------------------------------ the song ---

function gather() {
  openParty(night)
  partyPeople(cast)
}

const dial = () => `${state.radio.on}:${state.radio.stationIndex}:${state.radio.tape || ''}`
const partId = (part) => 'night:' + part

const ownsLoop = () => song?.mine && loopParts()?.includes(partId(STRUT[0].id))

/** A small breathing accent on lit streets. It never feeds the simulation. */
export const songPulse = () => song?.mine ? 0.09 * (1 - Math.max(0, loopBeat()) % 1) ** 3 : 0

/** The player can always take the dial back. The next relay cues the band again. */
export function playSong() {
  if (!song) return
  if (song.dial !== dial()) {
    song.dial = dial()
    if (ownsLoop()) stopLoop(0.4)
    song.mine = false
    state.radio.blackout = false
  }
  if (!state.radio.blackout || !night.lit.length) return
  if (!ownsLoop()) {
    requestMusicFocus()
    startLoop({ bpm: SONG.bpm, beats: LOOP_BARS * 4, instruments: INSTRUMENTS, gain: 0.55 })
    song.mine = true
    song.joinAt = -Infinity
    for (const part of song.parts) setLoopPart(partId(part), strutLoop(part))
    setRadio({ id: 'LIVE', name: 'UNION ST STRUT', bpm: SONG.bpm })
  }
  if (loopBeat() < song.joinAt) return
  while (song.parts.length < night.lit.length) {
    const part = STRUT[song.parts.length].id
    setLoopPart(partId(part), strutLoop(part))
    song.parts.push(part)
  }
}

/** Read-only, for smokes. */
export const nightSnapshot = () => night && {
  lit: [...night.lit], quiet: [...night.quiet], watched: [...night.watched], covers: night.covers, tries: night.tries,
  heard: !!night.approach?.heard, song: [...song.parts], kept: !!kept,
  people: cast.map(({ who, ped }) => ({ id: who.id, x: ped.position.x, z: ped.position.z })),
}
