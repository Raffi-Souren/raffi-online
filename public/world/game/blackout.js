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
import { allLit, approachCue, coolingIn, coverIn, createNight, isLit, keepNight, LOOP_BARS, nightTally, relight, stepApproach, STRUT, strutLoop, watchIn } from './blackout-core.js'
import { makeRelayLamps, showWave } from './blackout-view.js'
import { openParty, partyHeld, partyPeople } from './block-party.js'
import { setComplianceTier } from './compliance.js'
import { closeCourier, courierRow } from './courier.js'
import { queueDialogue } from './dialogue.js'
import { toast } from './hud.js'
import { stopKey } from './mission-core.js'
import { onComplianceCleared, setPursuitRules } from './pursuit.js'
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
  setPursuitRules({ cooling, cover })
  hideStories(stops.map(({ who }) => who.id))
  people()
  warned = 0
  later = []
  song = { parts: [], next: null, dial: dial(), mine: false }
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
    run.peakHeat = kept.peakHeat
    toast(`${night.lit.length} OF ${stops.length} STILL LIT FROM LAST TIME`, 4)
  }
  // Nothing is on the air. The first relay brings back more than the lamps.
  if (state.radio.on) { state.radio.on = false; song.dial = dial() }
  if (allLit(night)) openParty(night)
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
  hideStories([])
  // The party keeps the song, and the people who are at it.
  if (song.mine && !partyHeld()) stopLoop(0.6)
  if (!partyHeld()) for (const { ped } of cast) ped.removeFromParent()
  for (const prop of props) prop.removeFromParent()
  lamps?.dispose()
  lamps = song = night = null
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
    const ped = makePed(data.npcs, who.archetype || 'commuter', 'relay-' + who.id, deps.materials.actor, deps.atlas, data.blocks.vertexLighting)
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

const cooling = () => coolingIn(night, allLit(night) ? night.lit[0] : state.district)

/** Caught where the lights are on: somebody walks over. True when they talked the officers round. */
function cover() {
  if (allLit(night) && partyHeld()) {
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

export function stepNight(dt, run, { x, z, speed, mode }) {
  if (!night) return
  const here = { x, z, speed, onFoot: mode !== 'vehicle' }
  stepApproach(night, here)
  paintCue(approachCue(night, here), here)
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

  for (const entry of cast) {
    if (partyHeld()) break
    const dx = x - entry.ped.position.x, dz = z - entry.ped.position.z, distance = Math.hypot(dx, dz)
    if (distance > 90) continue
    const yaw = distance < 26 ? Math.atan2(dx, dz) : entry.who.yaw || 0, ped = entry.ped
    ped.rotation.y += Math.atan2(Math.sin(yaw - ped.rotation.y), Math.cos(yaw - ped.rotation.y)) * Math.min(1, dt * 4)
    entry.phase += dt * 0.4
    animatePed(ped, data.npcs, distance < 26 && !isLit(night, entry.relay) ? 'talk' : 'idle', dt, 0, entry.phase)
    if (distance < 48 && !entry.met && !isLit(night, entry.relay)) {
      entry.met = true
      say(entry.relay, 'hail', { ambient: true, duration: 4 })
    }
  }
  lamps?.update(state.time, night)
}

function paintCue(cue) {
  if (!cue) { if (night.cued) closeCourier(); night.cued = false; return }
  night.cued = true
  const { who } = stopOf(cue.id)
  if (cue.kind === 'heard') courierRow('They heard you', '+1 Heat', { alert: true })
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
  mark()
  song.next = done.part?.id || null
  const last = allLit(night)
  if (stop.note) bus.emit('field-note', stop.note)
  if (last) openParty(night)
  showWave({
    stop, name: named(id).name, part: done.part?.name, count: `${night.lit.length} of ${stops.length}`,
    district: named(id).bounds, song: playSong,
    onDone() {
      if (!night) return
      if (done.heat) setComplianceTier(state.compliance.tier + done.heat)
      toast(done.heat ? 'THEY HEARD YOU ROLL IN · HEAT UP' : 'QUIET AS A CAT · NO HEAT', 3)
      say(id, 'lit')
      if (last) later.push({ left: 4.2, run: () => { say(id, 'last'); partyPeople(cast) } })
    },
  })
}

// ------------------------------------------------------------------ the song ---

const dial = () => `${state.radio.on}:${state.radio.stationIndex}`
const partId = (part) => 'night:' + part

/**
 * UNION ST STRUT, as much of it as the city has. The newest part waits for the
 * top of the bar. Touch the radio and it is the radio's turn, until the next relay.
 */
export function playSong() {
  if (!song) return
  if (song.dial !== dial()) { song.dial = dial(); if (song.mine) { stopLoop(0.4); song.mine = false; song.quiet = true } }
  if (song.next) song.quiet = false
  if (song.quiet || (!song.parts.length && !song.next)) return
  if (!song.mine || !loopParts()?.some((id) => String(id).startsWith('night:'))) {
    requestMusicFocus()
    startLoop({ bpm: SONG.bpm, beats: LOOP_BARS * 4, instruments: INSTRUMENTS, gain: 0.55 })
    song.mine = true
    for (const part of song.parts) setLoopPart(partId(part), strutLoop(part))
    if (!song.parts.length) addPart()
    return
  }
  if (song.next && loopBeat() % 4 > 3.8) addPart()
}

function addPart() {
  setLoopPart(partId(song.next), strutLoop(song.next))
  song.parts.push(song.next)
  song.next = null
}

/** Read-only, for smokes. */
export const nightSnapshot = () => night && {
  lit: [...night.lit], quiet: [...night.quiet], covers: night.covers, tries: night.tries,
  heard: !!night.approach?.heard, song: [...song.parts], kept: !!kept,
  people: cast.map(({ who, ped }) => ({ id: who.id, x: ped.position.x, z: ped.position.z })),
}
