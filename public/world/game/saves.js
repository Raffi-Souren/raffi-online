/** Local autosave and three manual slots. Loading never trusts stored JSON. */
import { state, data, bus, districtAt, gradeForHour, currentHour } from '../engine/state.js'
import { sportsProgressSnapshot, restoreSportsProgress } from './sports.js'
import { boxingLadder, tennisLadder } from './sports-core.js'
import { printProgressSnapshot, restorePrintProgress } from './print-studio.js'
import { storySnapshot, restoreStory, focusStory } from './story.js'
import { resetInput } from '../engine/input.js'
import { cam, getCameraMode, updateCamera } from '../engine/camera.js'
import { applyGrade } from '../engine/render.js'
import { moveCircle, resolveCircle } from '../engine/physics.js'
import { waysOn } from './route.js'
import { trafficBodiesOverlap, trafficEnvelope } from './traffic-core.js'
import { player, teleportPlayer, restoreLoftSurface, spawnVehicle, enterVehicle } from './player.js'
import { missionSnapshot, restoreMissionProgress, focusFirstMission } from './missions.js'
import { dismissDialogue } from './dialogue.js'
import { setComplianceTier } from './compliance.js'
import { onComplianceCleared } from './pursuit.js'
import { stopCompare, beginRecordingRun } from './replay.js'
import { setRadio, toast } from './hud.js'
import { applyTapeUnlocks } from './tapes.js'
import { dressNightline } from './street-race.js'
import { resetFeel } from './feel.js'
import { fitGarageParts } from './garage-delivery.js'
import { resetLifeClock, lifeProfile } from './life.js'
import { dropGig } from './gigs.js'
import { SAVE_VERSION, SAVE_SLOTS, SAVE_PREFIX, validateSaveRecord, saveSummary } from './save-core.js'

let deps = null
let autoElapsed = 0
let knownAuto = null
let loadedRide = null
let offCheckpoint = null
let lastError = null

function storage() {
  try { return globalThis.localStorage } catch { return null }
}

export function initSaves(options = {}) {
  deps = options
  autoElapsed = 0
  try { knownAuto = storage()?.getItem(SAVE_PREFIX + 'auto') ?? null } catch {}
  offCheckpoint?.()
  const saveCheckpoint = () => saveGame('auto', { quiet: true })
  const offMission = bus.on('mission-checkpoint', saveCheckpoint)
  const offStory = bus.on('story-checkpoint', saveCheckpoint)
  const offSports = bus.on('sports-checkpoint', saveCheckpoint)
  const offPrint = bus.on('print-checkpoint', saveCheckpoint)
  offCheckpoint = () => { offMission(); offStory(); offSports(); offPrint() }
  return saveSlots()
}

export function captureSave() {
  const mission = missionSnapshot()
  const active = !mission.practiceStart && data.missions.missions.find((item) => item.id === mission.active)
  // Active missions reload their authored briefing; free-roam rooms reopen at
  // their exterior door. Never save room-local coordinates as city coordinates.
  const pose = mission.practiceStart || (active ? { ...active.marker, yaw: 0 }
    : state.interior?.exit ? { ...state.interior.exit, yaw: 0 }
      : state.player)
  const currentStation = data.radio.stations[state.radio.stationIndex] || data.radio.stations[0]
  const position = { x: pose.x, z: pose.z, yaw: pose.yaw || 0 }
  if (pose.traversal?.grounded && pose.traversal.phase === 'ground' && pose.traversal.surface) {
    position.loftSurface = pose.traversal.surface
    position.loftRoute = pose.traversal.route
  }
  return validateSaveRecord({
    version: SAVE_VERSION, seed: state.seed, savedAt: Date.now(), playSeconds: state.time,
    player: position,
    completed: mission.completed,
    story: storySnapshot(),
    sports: sportsProgressSnapshot(),
    printing: printProgressSnapshot(),
    activeMission: mission.practiceStart ? null : mission.active,
    radio: { on: state.radio.on, station: currentStation.id, unlocked: data.radio.stations.filter((station) => station.unlocked).map((station) => station.id) },
    grade: state.grade.forced,
    vehicle: !active && !state.interior && player.vehicle ? { archetype: player.vehicle.archetypeId, sourceId: player.vehicle.id || null } : null,
  }, data)
}

function losesSport(id, old, next) {
  // Two windows can finish the same number of matches with different results.
  // The ladder readers also understand wins from before ladders existed.
  if (old.played > next.played || old.wins > next.wins || old.best > next.best) return true
  if (id === 'boxing') return boxingLadder(old) > boxingLadder(next) ||
    old.combos?.some(combo => !next.combos?.includes(combo))
  if (id === 'tennis') return tennisLadder(old) > tennisLadder(next) ||
    old.sweeps?.some(rival => !next.sweeps?.includes(rival))
  return false
}

function losesPrint(old, next) {
  const added = next.printed - old.printed
  if (added < 0 || (added === 0 && old.last?.id !== next.last?.id)) return true
  // recordPrint keeps the latest 32 IDs. Only a new edition can push the
  // oldest one off that list, even if both windows printed different work.
  const retired = Math.max(0, old.recent.length + added - 32)
  return old.recent.slice(retired).some(id => !next.recent.includes(id))
}

// A different window may have advanced while this one was roaming.
// Only compare externally changed autosaves. A deliberate load or manual
// overwrite in this window can still move the player to an earlier point.
function losesProgress(old, next) {
  return old.seed !== next.seed ||
    old.completed.some(id => !next.completed.includes(id)) ||
    (old.activeMission && next.activeMission !== old.activeMission && !next.completed.includes(old.activeMission)) ||
    (old.story.branch && old.story.branch !== next.story.branch) ||
    old.story.rewarded.some(id => !next.story.rewarded.includes(id)) ||
    old.story.collected.some(id => !next.story.collected.includes(id)) ||
    losesPrint(old.printing, next.printing) ||
    Object.keys(old.sports).some(id => losesSport(id, old.sports[id], next.sports[id]))
}

export function saveGame(slot = 'slot-1', { quiet = false } = {}) {
  if (!SAVE_SLOTS.includes(slot)) return { ok: false, error: 'Choose a valid save slot.' }
  if (!state.ready || !deps) return { ok: false, error: 'The city is still loading.' }
  const record = captureSave()
  if (!record.ok) return record
  try {
    const target = storage()
    if (!target) throw new Error('unavailable')
    if (slot === 'auto' && quiet) {
      const raw = target.getItem(SAVE_PREFIX + slot)
      if (raw && raw !== knownAuto) {
        const latest = validateSaveRecord(raw, data)
        if (latest.ok && losesProgress(latest.save, record.save)) {
          lastError = 'Another window advanced the autosave. Save to a manual slot to keep this run.'
          return { ok: false, error: lastError }
        }
      }
    }
    const serialized = JSON.stringify(record.save)
    target.setItem(SAVE_PREFIX + slot, serialized)
    if (slot === 'auto') knownAuto = serialized
    lastError = null
    autoElapsed = 0
    bus.emit('saves-changed')
    if (!quiet) toast(slot === 'auto' ? 'CHECKPOINT SAVED' : 'GAME SAVED · ' + slot.slice(-1))
    return { ok: true, slot, summary: saveSummary(record.save, data) }
  } catch {
    lastError = 'Browser storage is unavailable or full. Your current game is still running.'
    if (!quiet) toast(lastError, 5)
    return { ok: false, error: lastError }
  }
}

export function saveSlots() {
  return SAVE_SLOTS.map((slot) => {
    try {
      const raw = storage()?.getItem(SAVE_PREFIX + slot)
      if (!raw) return { slot, empty: true, valid: false }
      const result = validateSaveRecord(raw, data)
      if (!result.ok) return { slot, empty: false, valid: false, error: result.error }
      if (result.save.seed !== state.seed) return { slot, empty: false, valid: false, error: 'This save belongs to another city seed.' }
      return { slot, empty: false, valid: true, ...saveSummary(result.save, data) }
    } catch {
      return { slot, empty: true, valid: false, error: 'Browser storage is unavailable.' }
    }
  })
}

/**
 * Is there a way to leave this spot on foot? A gap someone saved in can be
 * walled in by later building. Low things don't count: they can be vaulted.
 */
function canWalkOut(collision, from) {
  const walls = { query: (x, z, r) => collision.query(x, z, r).filter(c => (c.baseHeight || 0) + (c.vaultHeight ?? c.height ?? Infinity) > 1.25) }
  const seen = new Set(), todo = [from]
  while (todo.length) {
    const p = todo.pop()
    if (Math.hypot(p.x - from.x, p.z - from.z) > 20) return true
    for (let i = 0; i < 8; i++) {
      const next = moveCircle(walls, p.x, p.z, Math.cos(i * Math.PI / 4) * .4, Math.sin(i * Math.PI / 4) * .4, .45)
      const key = Math.round(next.x / .4) + ',' + Math.round(next.z / .4)
      if (seen.has(key)) continue
      seen.add(key)
      todo.push(next)
    }
  }
  return false
}

export function restoreSavedPose({ player: pose, vehicle }) {
  const radius = vehicle ? 2 : 0.45
  const collision = deps.collision || deps.world?.collision
  if (!collision) return pose
  const resolved = resolveCircle(collision, pose.x, pose.z, radius, 14)
  if (Math.hypot(resolved.x - pose.x, resolved.z - pose.z) <= 12 &&
      (vehicle ? !resolved.hit || !resolveCircle(collision, resolved.x, resolved.z, radius - .01, 1).hit : canWalkOut(collision, resolved))) {
    return { ...pose, x: resolved.x, z: resolved.z }
  }
  // A new building or a row of tables can trap an older save between
  // solids even after push-out. Try the nearest road facing along it.
  if (vehicle && deps.world?.graph?.segments) {
    const body = trafficEnvelope(data.vehicles.archetypes, [vehicle.archetype])
    const clearance = Math.max(radius, Math.hypot(body.length, body.width) / 2)
    const own = vehicle.sourceId && deps.vehicles?.find(ride => !ride.occupied && ride.id === vehicle.sourceId && ride.archetypeId === vehicle.archetype)
    for (const { x, z, s } of waysOn(deps.world.graph.segments, pose)) {
      const along = (x - s.ax) * s.dirX + (z - s.az) * s.dirZ
      for (const shift of [0, 7, -7, 14, -14]) {
        if (along + shift < 0 || along + shift > s.length) continue
        const spot = { x: x + shift * s.dirX, z: z + shift * s.dirZ, yaw: Math.atan2(s.dirX, s.dirZ) }
        if (resolveCircle(collision, spot.x, spot.z, clearance, 1).hit) continue
        if (deps.vehicles?.some(ride => ride !== own && trafficBodiesOverlap({ ...spot, ...body }, ride))) continue
        return spot
      }
    }
  }
  return data.world.spawn
}

/** Loading can change only the floor. Reset the old spring and head bob
 * before rendering the first frame, even when X and Z have not changed. */
export function restoreSavedView(aspect, collision) {
  const { x, y, z } = state.player
  const lift = state.mode === 'vehicle' ? 1.4 : data.world.camera.footFocusHeight ?? 1.45
  cam.aimY = null
  cam.followVelocityX = cam.followVelocityZ = cam.bob = 0
  cam.target.set(x, getCameraMode().kind === 'persp' ? y + lift : y, z)
  updateCamera(0, state.player, { x: 0, z: 0 }, aspect, collision)
}

export function loadGame(slot = 'auto') {
  if (!SAVE_SLOTS.includes(slot) || !deps || !state.ready) return { ok: false, error: 'This save cannot be loaded yet.' }
  let parsed, auto
  try {
    const raw = storage()?.getItem(SAVE_PREFIX + slot)
    if (!raw) return { ok: false, error: 'This slot is empty.' }
    parsed = validateSaveRecord(raw, data)
    auto = slot === 'auto' ? raw : storage()?.getItem(SAVE_PREFIX + 'auto')
  } catch { return { ok: false, error: 'Browser storage is unavailable.' } }
  if (!parsed.ok) return parsed
  const save = parsed.save
  if (save.seed !== state.seed) return { ok: false, error: 'This save belongs to another city seed.' }

  knownAuto = auto
  resetInput()
  dismissDialogue()
  stopCompare()
  player.trick = null
  if (player.vehicle) teleportPlayer(state.player.x, state.player.z, state.player.yaw)
  if (loadedRide) {
    loadedRide.mesh.removeFromParent()
    loadedRide.mesh.geometry.dispose()
    const index = deps.vehicles?.indexOf(loadedRide) ?? -1
    if (index >= 0) deps.vehicles.splice(index, 1)
    loadedRide = null
  }
  restoreMissionProgress(save, { restart: false })
  restoreStory(save.story)
  restoreSportsProgress(save.sports)
  restorePrintProgress(save.printing)
  const { loftSurface, x, z, yaw, loftRoute } = save.player
  const landed = loftSurface && restoreLoftSurface(loftSurface, x, z, yaw, loftRoute)
  const pose = landed ? save.player : restoreSavedPose(save)
  if (!landed) teleportPlayer(pose.x, pose.z, pose.yaw)
  state.time = save.playSeconds
  // The clock just moved; drop feel cooldowns and sways from the session before.
  resetFeel()
  // A running gig belongs to the session that started it, not to the save.
  dropGig(null)
  resetLifeClock()
  state.district = districtAt(pose.x, pose.z)?.id || data.world.spawn.district
  state.radio.on = save.radio.on
  state.radio.stationIndex = data.radio.stations.findIndex((station) => station.id === save.radio.station)
  for (const station of data.radio.stations) station.unlocked = save.radio.unlocked.includes(station.id)
  // Found tapes belong to the visitor, not the save: BADCO FM stays open after any load.
  applyTapeUnlocks()
  const station = data.radio.stations[state.radio.stationIndex]
  state.radio.bpm = station.bpm
  state.radio.beat = 0
  state.radio.beatPhase = 0
  setRadio(state.radio.on ? station : null)
  state.grade.forced = save.grade
  const grade = save.grade || (state.radio.on && station.grade) || gradeForHour(currentHour())
  state.grade.current = grade
  state.grade.target = grade
  state.grade.blend = 1
  applyGrade(grade, 1)
  setComplianceTier(0, 0)
  onComplianceCleared()
  state.compliance.lastContact = -999
  if (save.vehicle && deps.scene && deps.materials && deps.atlas && deps.vehicles) {
    // Reuse a saved authored/claimed ride, or its same-position counterpart in
    // a fresh city. Spawning a second car on top of it would trap the player.
    let restoredRide = deps.vehicles.find((ride) => !ride.occupied && ride.archetypeId === save.vehicle.archetype && save.vehicle.sourceId && ride.id === save.vehicle.sourceId)
    if (!restoredRide && !save.vehicle.sourceId?.startsWith('garage-')) {
      restoredRide = deps.vehicles.find(ride => !ride.occupied && ride.archetypeId === save.vehicle.archetype &&
        !String(ride.id).startsWith('garage-') && Math.hypot(ride.x - pose.x, ride.z - pose.z) < 1.5)
    }
    if (!restoredRide) {
      loadedRide = spawnVehicle(deps.scene, deps.materials, deps.atlas, save.vehicle.archetype, pose.x, pose.z, pose.yaw, state.seed + ':saved-ride')
      restoredRide = loadedRide
      if (loadedRide) { if (save.vehicle.sourceId) loadedRide.id = save.vehicle.sourceId; deps.vehicles.push(loadedRide) }
    }
    if (restoredRide) {
      Object.assign(restoredRide, { x: pose.x, z: pose.z, y: 0, yaw: pose.yaw, speed: 0, lateral: 0, angularVel: 0 })
      restoredRide.mesh.position.set(pose.x, 0, pose.z); restoredRide.mesh.rotation.y = pose.yaw
      fitGarageParts(restoredRide, lifeProfile())
      dressNightline(restoredRide)
      enterVehicle(restoredRide)
    }
  }
  if (save.activeMission) restoreMissionProgress(save, { restart: true })
  else if (save.story.branch) focusStory()
  else focusFirstMission()
  beginRecordingRun()
  restoreSavedView(innerWidth / innerHeight, deps.collision || deps.world?.collision)
  autoElapsed = 0
  lastError = null
  deps.onLoad?.(save)
  bus.emit('save-loaded', { slot, checkpoint: Boolean(save.activeMission) })
  toast(save.activeMission ? 'MISSION CHECKPOINT LOADED · ACCEPT THE BRIEFING' : 'WELCOME BACK TO NEW YORK', 4)
  return { ok: true, slot, checkpoint: Boolean(save.activeMission), summary: saveSummary(save, data) }
}

export function updateSaves(dt) {
  if (!deps || state.paused || !state.ready || !Number.isFinite(dt) || dt <= 0) return
  autoElapsed += dt
  if (autoElapsed >= 60) {
    autoElapsed = 0
    saveGame('auto', { quiet: true })
  }
}

export function saveStatus() { return { slots: saveSlots(), lastError } }
