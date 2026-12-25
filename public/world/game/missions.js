/**
 * RAFFI WORLD — data-driven mission runtime.
 *
 * Interprets every authored objective kind in data/missions.json. Custom
 * handlers live here; the rest of the state machine is in mission-core.js.
 */

import * as THREE from 'three'
import { state, data, bus, clamp } from '../engine/state.js'
import { settleChassis, settleScooter, surfaceHeight } from '../engine/ground-support.js'
import { firstCrateDig } from './crate-quest-core.js'
import { powerSnapshot } from '../engine/city-power.js'
import { endNight, forgetNight, initBlackout, nightOn, nightSnapshot, relayDone, startNight, stepNight, tailedAt } from './blackout.js'
import { initParty, partySnapshot, resetParty } from './block-party.js'
import { setComplianceTier } from './compliance.js'
import { onComplianceCleared } from './pursuit.js'
import { currentObjective, setWaypoint, setObjective, setCompliance, setRadio, toast } from './hud.js'
import { queueDialogue, dismissDialogue, clearPassingDialogue } from './dialogue.js'
import { campaignUnlocks } from './save-core.js'
import { makePropObject } from '../gen/props.js'
import { makePed } from '../gen/peds.js'
import { enterInterior, exitInterior, interiorById } from './interiors.js'
import { teleportPlayer, player } from './player.js'
import { applyGrade } from '../engine/render.js'
import {
  createMissionRun,
  activateMissionRun,
  stepMissionRun,
  nextMissionPoint,
  formatObjective,
  missionPrerequisitesMet,
  openWork,
  stopKey,
  workInReach,
} from './mission-core.js'
import { resetInput } from '../engine/input.js'
import { missionStation } from './signal-core.js'
import { openStation, closeStations } from './stations.js'
import { postRegular, releaseRegulars } from './regulars.js'
import { openShootoutView, updateShootoutView, closeShootoutView } from './shootout-view.js'
import { stepCourier, courierStop, closeCourier, finishCourier } from './courier.js'
import { handOver } from './handoffs.js'
import { foundPressing, closePressing } from './pressing.js'
import { digCrate, digWorkDone, earnedSides, flippedSides } from './dig.js'
import { beginDropOff, preparePassenger, updatePassenger, clearPassenger as releasePassenger } from './passenger.js'
import { openSetTime, closeSetTime, isSetTimeOpen } from './set-time.js'
import { creditJobs, finishJob, showSlip, tellNotes } from './field-notes.js'

const SUPPORTED_KINDS = new Set([
  'timer', 'goto', 'goto-vehicle', 'collect', 'rhythm',
  'avoid', 'escort', 'evade', 'custom',
])
const SUPPORTED_HANDLERS = new Set(['penaltyShootout', 'blackoutCity'])

let deps = null
let marker = null
let beacon = null
let offered = null
/** A finished job the player chose to run back, for the stickers and the fun of it. */
let encore = null
let run = null
let loaners = new Map()
const unlocked = new Set()
const completed = new Set()
const pickups = []
let sensorTiles = null
let passenger = null
let departure = null
let practiceStation = null
let askedStop = null
let kickQueued = false
let aimLane = 0
/** How SET TIME went, handed over once by the set's screen when the player leaves it. */
let setOutcome = null

export function initMissions(options) {
  clearDeparture()
  deps = options
  initBlackout(options)
  initParty(options)
  loaners = new Map()
  unlocked.clear()
  completed.clear()
  for (const mission of data.missions.missions) {
    if (!mission.unlockedBy) unlocked.add(mission.id)
  }

  marker = makePropObject(
    options.atlas,
    data.props,
    'mission-marker',
    options.materials,
    data.blocks.vertexLighting
  )
  if (marker) {
    marker.name = 'active-mission-marker'
    options.scene.add(marker)
  }

  beacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.35, 0.55, 22, 8),
    new THREE.MeshBasicMaterial({
      color: '#FFE347',
      transparent: true,
      opacity: 0.42,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    })
  )
  beacon.name = 'mission-beacon-xray'
  beacon.visible = false
  beacon.frustumCulled = false
  beacon.renderOrder = 30
  options.scene.add(beacon)

  const tip = new THREE.Mesh(
    new THREE.ConeGeometry(1.1, 2.2, 6),
    new THREE.MeshBasicMaterial({
      color: '#FF3D8A',
      transparent: true,
      opacity: 0.85,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    })
  )
  tip.position.y = 12.2
  tip.rotation.x = Math.PI
  beacon.add(tip)

  offered = nextSupportedMission()
  setMarker(offered?.marker || null)
}

function isSupported(mission) {
  return mission.objectives.every((objective) => {
    if (!SUPPORTED_KINDS.has(objective.kind)) return false
    if (objective.kind === 'custom') return SUPPORTED_HANDLERS.has(objective.handler)
    return true
  })
}

/** Missions open right now, for the phone's contacts. */
export function openMissions() {
  return availableMissions().map((mission) => ({ id: mission.id, name: mission.name, district: mission.district, marker: mission.marker }))
}

function availableMissions() {
  return data.missions.missions.filter((mission) =>
    unlocked.has(mission.id) &&
    !completed.has(mission.id) &&
    missionPrerequisitesMet(mission, completed, data.missions.missions) &&
    isSupported(mission)
  )
}

function nextSupportedMission() {
  const open = availableMissions()
  if (!open.length) return null
  const px = state.player.x
  const pz = state.player.z
  return [...open].sort((a, b) =>
    Math.hypot(a.marker.x - px, a.marker.z - pz) -
    Math.hypot(b.marker.x - px, b.marker.z - pz)
  )[0]
}

/** Called after the player chooses a ride or asks the subway for mission service. */
export function focusFirstMission() {
  offered = nextSupportedMission()
  if (!offered) return null
  setMarker(offered.marker)
  setWaypoint(offered.marker, offered.name)
  setObjective('GO TO · ' + offered.name)
  return offered
}

/** Points at one job: open, finished, or still behind the job before it. */
export function pointToMission(id) {
  if (run || stationOpen()) return false
  if (completed.has(id)) return runItBack(id)
  const mission = availableMissions().find((item) => item.id === id)
  if (!mission) {
    const next = focusFirstMission()
    const name = data.missions.missions.find((item) => item.id === id)?.name
    if (next && name) toast(name + ' OPENS LATER · ' + next.name + ' IS NEXT', 5)
    return !!next
  }
  offered = mission
  setMarker(mission.marker)
  setWaypoint(mission.marker, mission.name)
  setObjective('GO TO · ' + mission.name)
  return true
}

/** Points the player back at a finished job. It pays no story credit, and starts at its own marker. */
export function runItBack(id) {
  const mission = data.missions.missions.find((item) => item.id === id)
  if (!mission || run || stationOpen() || !completed.has(id) || !isSupported(mission)) return false
  encore = offered = mission
  setMarker(mission.marker)
  setWaypoint(mission.marker, mission.name)
  setObjective('RUN IT BACK · ' + mission.name)
  return true
}

export function missionContext(door, embedded = false) {
  if (run || state.interior) return null
  const open = encore ? [...availableMissions(), encore] : availableMissions()
  const px = state.player.x
  const pz = state.player.z
  let best = null
  let bestD = Infinity
  for (const mission of open) {
    // Catch both the street lift and the marker six metres beyond it.
    if (door?.kind === 'interior-enter' && door.target === 'mainframe' && mission.interior === door.target) {
      return { ...door, label: 'START', prompt: startPrompt(mission), kind: 'mission', target: mission, atDoor: true }
    }
    const dist = Math.hypot(mission.marker.x - px, mission.marker.z - pz)
    if (dist <= 8 && dist < bestD) {
      bestD = dist
      best = mission
    }
  }
  if (!best) return null
  const intro = firstCrateDig(best.id, completed, embedded)
  return {
    x: best.marker.x,
    z: best.marker.z,
    radius: 8,
    label: 'START',
    prompt: intro ? 'START CRATE DIG · CRATE QUEST' : startPrompt(best),
    kind: intro ? 'crate-intro' : 'mission',
    target: best,
  }
}

const startPrompt = (mission) => (mission === encore ? 'RUN BACK ' : 'START ') + mission.name

export function missionWantsAction() {
  if (!run || run.status !== 'active') return false
  if (run.customs.some((item) => item.handler === 'penaltyShootout') &&
      !run.completedKinds.includes('custom:penaltyShootout')) return true
  return false
}

export function missionActionLabel() {
  if (!run || run.status !== 'active') return null
  if (run.customs.some((item) => item.handler === 'penaltyShootout')) return 'SHOOT'
  return null
}

export function noteMissionKick() {
  kickQueued = true
}

/** The lit spot on the pitch: five kicks whenever you like, with no job to lose. */
export function penaltyContext() {
  const spot = !run && state.interior?.spots?.find(item => item.kind === 'penalties')
  return spot ? { ...spot, kind: 'practice', target: 'shootout' } : null
}

// Contacts lets a new player try a job's skill without taking a shortcut
// through the campaign. Keep the street position for saves and the way back.
export function rehearse(id) {
  // Already in the room where it happens: start there, and stay there after.
  const stay = penaltyContext()?.target === id
  if (run || stationOpen() || (state.interior && !stay) || state.mode !== 'foot') return
  const mission = data.missions.missions.find(m => m.id === id)
  if (!mission || !['yard-run', 'cold-boot', 'shootout'].includes(id)) return
  // The drill is its own scene. Street chatter from the walk over, such as
  // the first garage line, gives way instead of captioning the vault.
  clearPassingDialogue()
  if (id === 'yard-run') {
    practiceStation = 'load'
    openStation('load', null, result => {
      practiceStation = null
      if (result) toast('PRACTICE · LOAD ' + Math.round(result.quality * 100) + '%')
    })
    return
  }
  const { x, z, yaw = 0 } = stay ? state.interior.exit : state.player
  startMission(mission, {
    stay, street: { x, z, yaw }, waypoint: state.navigation.waypoint,
    objective: currentObjective(), offered,
  })
}

function finishPractice(won) {
  const previous = run.practice
  const time = Math.ceil(run.elapsed)
  const shots = run.customState.shootout
  const result = shots ? shots.scored + '/' + shots.taken + ' SCORED' : won ? 'TAPE LINKED · ' + time + 'S' : 'BACK OUTSIDE'
  teardownRun()
  offered = previous.offered
  setMarker(offered?.marker)
  setWaypoint(previous.waypoint, previous.waypoint?.label, previous.waypoint?.source)
  setObjective(previous.objective)
  toast('PRACTICE · ' + result, 4)
  tellNotes()
}

export function startMission(mission = offered, practice = null) {
  if (!mission || run || !isSupported(mission)) return false
  clearDeparture()
  offered = mission
  if (mission !== encore) encore = null
  ensureLoaner(mission)
  run = createMissionRun(mission)
  run.station = missionStation(mission.id)
  run.practice = practice
  state.mission.active = mission.id
  state.mission.objectiveIndex = 0
  state.mission.elapsed = 0
  state.mission.data = mission
  state.mission.collectedIndexes = run.collectedIndexes
  setObjective(mission.name + ' · BRIEFING')
  if (practice) {
    confirmMissionBriefing()
    return true
  }
  deps?.onStart?.(mission)

  const heardSet = mission.id === 'crate-dig' && window.parent !== window && completed.has('crate-quest')
  queueDialogue(heardSet ? 'm-crate-dig-after-mara' : mission.startLine, {
    blocking: true,
    onComplete: () => {
      if (!run || run.mission.id !== mission.id) return
      confirmMissionBriefing()
    },
  })
  return true
}

export function startMissionById(id) {
  const mission = data.missions.missions.find((item) => item.id === id)
  if (!mission) return false
  unlocked.add(id)
  if (run) return false
  return startMission(mission)
}

/** Arm the run once, after the briefing or its audit equivalent. */
export function confirmMissionBriefing() {
  if (!run || run.status !== 'briefing') return false
  const mission = run.mission
  activateMissionRun(run)
  if (mission.interior) enterInterior(mission.interior)
  if (mission.forceNight) forceNight(true)
  // Restore completed relays before the very first route query, including a retry
  // that starts with the player still in range of a working cabinet.
  if (run.customs.some(spec => spec.handler === 'blackoutCity')) startNight(run)
  // Whoever has the work is at their stop, whatever the hour.
  for (const spec of [run.collect, run.route]) {
    for (const point of spec?.points || []) if (point.who && !point.relay) postRegular(point.who.id, point.who)
  }
  spawnCollectibles(run)
  spawnEscortPassenger(run)
  spawnShootoutActors(run)
  pointToNextStop()
  beginSet(mission)
  return true
}

/**
 * SET TIME: step behind the decks and the set's own screen takes over (the
 * band, the records, the room). The mission hears the verdict when
 * the player leaves the result card.
 */
function beginSet(mission) {
  if (!run?.rhythm) return
  const room = mission.interior ? interiorById(mission.interior) : null
  const booth = room?.spec.booth || { x: 0, z: -22 }
  teleportPlayer(booth.x, booth.z - 2.2, 0)
  setOutcome = null
  openSetTime({
    bars: run.rhythm.bars || 32,
    venue: room?.spec.name || 'THE CLUB',
    sides: flippedSides(),
    onEnd: (summary) => { if (run?.mission.id === mission.id) setOutcome = summary },
  })
}

function ensureLoaner(mission) {
  const spec = mission.startVehicle || defaultLoaner(mission)
  if (!spec || loaners.has(mission.id)) return
  const vehicle = deps.spawnVehicle(
    deps.scene,
    deps.materials,
    deps.atlas,
    spec.archetype,
    spec.at.x,
    spec.at.z,
    spec.yaw || 0,
    'mission:' + mission.id
  )
  if (!vehicle) return
  vehicle.missionId = mission.id
  // Arrive already parked. At Slow Jam only the rear axle is on the curb.
  if (deps.collision && (vehicle.kind === 'scooter' || vehicle.kind === 'car')) {
    if (vehicle.kind === 'scooter') settleScooter(vehicle, deps.collision)
    else settleChassis(vehicle, deps.collision, 0)
    vehicle.mesh.position.y = vehicle.y
    vehicle.mesh.rotation.set(vehicle.groundPitch, vehicle.yaw, vehicle.groundRoll || 0, 'YXZ')
  }
  // A job's own car stays where the job left it.
  vehicle.mesh.userData.gives = false
  deps.vehicles.push(vehicle)
  loaners.set(mission.id, vehicle)
}

function defaultLoaner(mission) {
  const needsCar = mission.objectives.some((item) =>
    item.kind === 'goto-vehicle' || item.kind === 'escort'
  )
  if (!needsCar || mission.interior) return null
  return {
    archetype: 'compact',
    at: { x: mission.marker.x + 8, z: mission.marker.z + 4 },
    yaw: 0,
  }
}

export function patchContext() {
  if (run || state.interior?.id !== 'mainframe') return null
  const point = data.missions.missions.find(m => m.id === 'cold-boot').objectives.find(o => o.kind === 'goto').points[0]
  return { ...point, kind: 'patch', label: 'PATCH', prompt: 'REMIX THE TAPE', radius: 4 }
}

export function practicePatch() {
  if (!patchContext() || practiceStation) return
  resetInput()
  practiceStation = 'patch'
  openStation(completed.has('blackout') ? 'broadcast' : 'patch', null, linked => {
    practiceStation = null
    resetInput()
    toast(linked ? 'TAPE LINKED · LIFT BEHIND YOU' : 'LIFT BEHIND YOU')
  })
}

export function stationOpen() { return !!practiceStation || !!run?.station?.open }

/** Which room of the city the player is in during a street job; null outdoors or in the job's own room. */
function sideRoom() {
  return state.interior && state.interior.id !== run?.mission.interior ? state.interior.id : null
}

/** The work at this stop that starts by asking: the action button beside whoever has it. */
export function workContext() {
  if (!run || stationOpen() || state.mode !== 'foot') return null
  const actor = { x: state.player.x, z: state.player.z, mode: 'foot', room: sideRoom() }
  const work = workInReach(run, { ...actor, tailed: tailedAt(actor) })
  if (!work) return null
  const { point, spot, key, radius } = work
  return { x: spot.x, z: spot.z, radius: spot.radius || point.radius || radius, kind: 'work', key: 'E', label: point.label || 'START', prompt: point.prompt || 'START', target: key }
}

export function askForWork(key) { askedStop = key }

export function leaveMissionRoom(door) {
  if (run?.mission.interior && run.mission.interior === state.interior?.id) failMission('m-job-left')
  else exitInterior(door)
}

function workStation(station) {
  const job = run
  resetInput()
  if (player.vehicle) {
    player.vehicle.speed = player.vehicle.lateral = player.vehicle.angularVel = 0
  } else {
    teleportPlayer(state.player.x, state.player.z, state.player.yaw)
  }
  const point = (station.stage === 'collect' ? run.collect : run.route).points[station.index]
  const stop = { run, stage: station.stage || 'route', index: station.index, point }
  if (run.mission.id === 'crate-dig') {
    stop.answer = digCrate().answer
    stop.seed = run.digSeed ??= 'dig:' + state.time.toFixed(2)
  }
  openStation(station.type, stop, result => {
    if (job !== run || !station.open) return
    resetInput()
    station.open = false
    if (!result) {
      // A job built round one staffed stop ends when you quit it. Anywhere
      // else you are back on the street, and the work waits.
      if (!point.station) return failMission('m-job-left')
      run.steppedAway = stopKey(station.stage, station.index)
      return
    }
    station.cleared = true
    run.work[stopKey(station.stage || 'route', station.index)] = result
    if (station.type === 'block-party') {
      // Commit the escape and the set in the same step, even if a patrol followed us.
      setComplianceTier(0, 0)
      onComplianceCleared({ leave: true })
    }
    if (station.type === 'load' && run.mission.id === 'yard-run') {
      run.loadQuality = result.quality
      run.courier = null
      toast('ALL THREE LOADED · EASY ON THE CORNERS')
    }
    // Commit the stop at the held pose, before the first resumed input.
    updateMissions(0)
  })
}

export function updateMissions(dt) {
  if (departure && (state.interior || !departure.update(dt))) clearDeparture()
  showMarker()
  if (!run || run.status !== 'active' || stationOpen()) {
    kickQueued = false
    return
  }

  const actor = {
    x: state.player.x,
    z: state.player.z,
    mode: state.mode,
    vehicleKind: player.vehicle?.kind,
    vehicleId: player.vehicle?.mesh.id,
    speed: player.vehicle?.speed || state.player.speed || 0,
    compliance: state.compliance.tier,
    bpm: state.radio.bpm || 120,
    kick: kickQueued,
    aim: aimLane,
    set: setOutcome,
    room: sideRoom(),
    ask: askedStop,
  }
  if (run.escortCar && run.escortCar.id !== actor.vehicleId) {
    actor.escortCarRemoved = !deps.vehicles.some(ride => ride.mesh.id === run.escortCar.id)
  }
  kickQueued = false
  setOutcome = null
  askedStop = null

  if (run.avoid) run.pastSensors = actor.z < 6
  if (nightOn()) {
    stepNight(dt, run, actor)
    actor.compliance = state.compliance.tier
    actor.tailed = tailedAt(actor)
  } else if (run.station?.type !== 'load' || run.station.cleared) stepCourier(run, player.vehicle, dt)
  const events = stepMissionRun(run, actor, dt)
  state.mission.elapsed = run.elapsed
  if (actor.x !== state.player.x || actor.z !== state.player.z) {
    teleportPlayer(actor.x, actor.z, state.player.yaw)
  }

  for (const event of events) handleEvent(event)

  if (run?.status === 'active') {
    if (run.roomSeen !== sideRoom()) {
      run.roomSeen = sideRoom()
      pointToNextStop()
    } else if (passedByNearerStop()) pointToNextStop()
    updateObjectiveLine()
    updateCollectSpin(dt)
    if (passenger) updatePassenger(passenger, run, player.vehicle, deps)
    if (run.customState.shootout) updateShootoutView(run.customState.shootout, actor.aim, dt)
    updateSensorTiles()
  }
}

function handleEvent(event) {
  // DEAL CLOCK: a smooth handoff draws no attention. A rushed lobby still
  // adds Heat, and the manager calls it out.
  const handoff = event.type === 'point' ? courierStop(run, event) : undefined
  if (handoff !== undefined) handOver(run.route.points[event.index].receiver, handoff, player.vehicle)
  if (event.complianceDelta && handoff !== true) {
    state.compliance.tier = clamp(state.compliance.tier + event.complianceDelta, 0, 5)
    setCompliance(state.compliance.tier)
  }
  switch (event.type) {
    case 'station':
      workStation(event.station)
      break
    case 'point': {
      if (nightOn()) relayDone(run, event.index)
      const line = event.line && ((handoff === false && run.route?.onEach?.rushedLine) || event.line)
      if (line && run.mission.id !== 'yard-run') queueDialogue(line, { duration: 2.5 })
      pointToNextStop()
      break
    }
    case 'collect':
      // A preview or a canceled pull earns nothing. Dress the board only
      // after the rules have actually credited this pressing.
      if (run.mission.id === 'crate-dig') digWorkDone(run.work[stopKey('collect', event.index)])
      hidePickup(event.index)
      // The part itself starts going round as you leave, so no preview over it.
      foundPressing(event.index, run.collectedIndexes.length, { quiet: true })
      pointToNextStop()
      break
    case 'collect-complete':
      pointToNextStop()
      break
    case 'sensor-trip':
      if (event.line) queueDialogue(event.line, { duration: 2.0 })
      break
    case 'sensors-shuffle':
      updateSensorTiles()
      break
    case 'escort-board':
      pointToNextStop()
      toast('PASSENGER ABOARD')
      break
    case 'escort-return':
    case 'escort-resume':
    case 'escort-pickup':
      pointToNextStop()
      break
    case 'escort-complete':
      // The car and the engineer outlive the job's receipt.
      if (passenger && player.vehicle) {
        departure = beginDropOff(passenger, player.vehicle, deps)
        passenger = null
      }
      break
    case 'escort-speed':
      if (event.line) queueDialogue(event.line, { duration: 2.0 })
      break
    case 'evade-start':
      if (event.compliance != null) {
        setComplianceTier(event.compliance, 0)
      }
      pointToNextStop()
      break
    case 'shootout-round':
      aimLane = 0
      break
    case 'failed':
      failMission(event.line)
      break
    case 'complete':
      completeMission(event.line)
      break
    default:
      break
  }
}

/** Stops in any order: ride toward a different one and the arrow comes with you, once there is no doubt which. */
function passedByNearerStop() {
  if (!run.aimedAt || run.roomSeen) return false
  const next = nextMissionPoint(run, state.player)
  const far = (point) => Math.hypot(point.x - state.player.x, point.z - state.player.z)
  return !!next && next.point !== run.aimedAt && far(next.point) < far(run.aimedAt) - 20
}

function pointToNextStop() {
  if (!run) return
  const next = nextMissionPoint(run, state.player)
  run.aimedAt = next?.point || null
  if (run.customState.shootout || run.customs.some(item => item.handler === 'penaltyShootout')) {
    setMarker(null)
    setWaypoint(null)
    return
  }
  // Inside a shop, mark its own work and leave the street's for outside.
  const room = sideRoom()
  if (room) {
    const inside = openWork(run).find(({ point }) => point.room?.id === room)
    setMarker(inside?.point.room, room)
    updateObjectiveLine()
    return
  }
  if (!next) {
    if (run.evade && !run.completedKinds.includes('evade')) {
      setMarker(null)
      setWaypoint(null)
      setObjective(formatObjective(run, data.missions.templates))
    }
    return
  }
  setMarker(run.avoid ? null : next.point)
  const label = next.kind === 'collect'
    ? (run.mission.name + ' · RECORD ' + (run.collectedIndexes.length + 1))
    : next.kind === 'escort'
      ? (run.escortWaiting ? 'YOUR CAR' : run.escortBoarded ? 'DROP OFF' : 'PICK UP')
      : (run.mission.name + ' · STOP ' + (run.completedPointIndexes.length + 1))
  const destination = run.mission.id === 'blackout' ? next.point.prompt
    : run.mission.id === 'crate-dig' ? (next.point.room
      ? (next.kind === 'collect' ? 'BEA · B-SIDE' : 'MIX · B-SIDE')
      : next.point.prompt?.split(' · ').at(-1))
    : run.mission.id === 'deal-clock' ? 'STOP ' + (run.completedPointIndexes.length + 1) + ' · ' + next.point.label : null
  setWaypoint(next.point, run.avoid ? 'TAPE ROOM' : destination || label)
  updateObjectiveLine()
}

function updateObjectiveLine() {
  if (!run) return
  setObjective(formatObjective(run, data.missions.templates))
}

/**
 * A result that lands mid-drive is a call to drive through: a box that waits
 * for NEXT would stop the car dead in the street. On foot it waits to be read.
 * Either way the HUD already shows the next step.
 */
function resultMustBeRead() {
  return state.mode !== 'vehicle'
}

/** The police made an arrest (pursuit.js): whatever job you were on is off. */
export function failMissionForArrest() {
  if (!run) return false
  failMission('m-arrested')
  return true
}

function failMission(line) {
  if (run?.practice) return finishPractice(false)
  const mission = run?.mission
  if (!mission) return
  teardownRun()
  setMarker(mission.marker)
  setWaypoint(mission.marker, mission.name)
  setObjective('TRY AGAIN · ' + mission.name)
  offered = mission
  queueDialogue(line || mission.objectives.find((item) => item.failLine)?.failLine, { blocking: resultMustBeRead() })
  tellNotes()
}

function completeMission(line) {
  if (run?.practice) return finishPractice(true)
  const mission = run?.mission
  if (!mission) return
  const before = new Set(availableMissions().map(m => m.id))
  const tip = finishCourier(run)
  completed.add(mission.id)
  for (const id of mission.reward?.unlocks || []) unlocked.add(id)
  const stations = unlockRadio(mission.reward?.radioUnlock || [])
  const endCard = !!mission.reward?.endCard
  const tally = endNight(run, true)
  finishJob(run, { tip, opened: [...earnedSides(run.work), ...availableMissions().filter(m => !before.has(m.id)).map(m => m.name), ...stations] })
  teardownRun()
  encore = null
  setMarker(null)
  setWaypoint(null)
  setObjective(mission.name + ' COMPLETE')
  if (mission.id === 'crate-dig') {
    // The pressing belongs to the visitor. The room can also read the
    // mission checkpoint for campaigns completed before this reward.
    try { localStorage.setItem('raffi:downtown-record', '1') } catch { /* Keep the job playable without storage. */ }
  }
  if (endCard) {
    // Shared with the desktop's Downtown Dig, even after a new campaign starts.
    try { localStorage.setItem('raffi:crate-pass', '1') } catch { /* The finale still plays when storage is full. */ }
    showEndCard(tally)
  }
  queueDialogue(line, {
    blocking: resultMustBeRead(),
    onComplete: () => {
      offered = nextSupportedMission()
      if (offered) focusFirstMission()
      else setObjective('FREE ROAM · NEW YORK IS YOURS')
      if (departure?.waiting) toast('PULL OVER · LEAVE ROOM ON THE RIGHT', 3)
      showSlip()
    },
  })
  bus.emit('mission-complete', { id: mission.id })
  bus.emit('mission-checkpoint', { id: mission.id })
}

function teardownRun() {
  const mission = run?.mission
  // Don't let a last-second station request follow the engineer out of the car.
  if (run?.escort) clearPassingDialogue('engineer')
  clearPickups()
  clearSensors()
  if (isSetTimeOpen()) closeSetTime()
  setOutcome = null
  practiceStation = askedStop = null
  closeStations()
  releaseRegulars()
  closePressing()
  closeCourier()
  closeShootoutView()
  aimLane = 0
  clearPassenger()
  endNight(run, false)
  if (mission?.forceNight) forceNight(false)
  // A street job that ends inside a shop leaves you there, and so do kicks taken from the spot.
  if (state.interior && !(run && (sideRoom() || run.practice?.stay))) exitInterior()
  run = null
  state.mission.active = null
  state.mission.data = null
  state.mission.collectedIndexes = null
  kickQueued = false
}

/** Opens a job's stations. Returns the names of the ones that were still shut. */
function unlockRadio(ids) {
  const opened = data.radio.stations.filter((station) => ids.includes(station.id) && !station.unlocked)
  for (const station of opened) station.unlocked = true
  const first = opened.find((station) => station.id === ids[0])
  if (first) setRadio(first)
  return opened.map((station) => station.name + ' radio')
}

function forceNight(on) {
  if (on) {
    state.grade.forced = 'night'
    state.grade.current = 'night'
    state.grade.target = 'night'
    state.grade.blend = 1
    applyGrade('night', 1)
  } else if (state.grade.forced === 'night') {
    state.grade.forced = null
  }
}

function spawnCollectibles(current) {
  clearPickups()
  const spec = current.collect
  if (!spec) return
  const visual = data.missions.pickups?.[spec.tag] || data.missions.pickups?.record
  for (let i = 0; i < spec.points.length; i++) {
    const point = spec.points[i]
    // Work at a stop hands the record over itself.
    if (point.station) continue
    const mesh = makePropObject(
      deps.atlas,
      data.props,
      visual?.prop || 'record-crate',
      deps.materials,
      data.blocks.vertexLighting,
    )
    if (!mesh) continue
    mesh.name = 'pickup:' + spec.tag + ':' + i
    mesh.position.set(point.x, 0.2, point.z)
    mesh.userData.spin = visual?.spin || 1.6
    mesh.userData.bob = visual?.bob || 0.25
    mesh.userData.index = i
    deps.scene.add(mesh)
    pickups.push(mesh)
  }
}

function hidePickup(index) {
  const mesh = pickups.find((item) => item.userData.index === index)
  if (mesh) mesh.visible = false
}

function updateCollectSpin(dt) {
  const t = state.time
  for (const mesh of pickups) {
    if (!mesh.visible) continue
    mesh.rotation.y += (mesh.userData.spin || 1.6) * dt
    mesh.position.y = 0.35 + Math.sin(t * 2.2 + mesh.userData.index) * (mesh.userData.bob || 0.25)
  }
}

function clearPickups() {
  for (const mesh of pickups) {
    mesh.parent?.remove(mesh)
    mesh.traverse((obj) => obj.geometry?.dispose?.())
  }
  pickups.length = 0
}

function spawnEscortPassenger(current) {
  clearPassenger()
  if (!current.escort) return
  const mesh = makePed(
    data.npcs,
    'suit',
    'escort-passenger',
    deps.materials.actor,
    deps.atlas,
    data.blocks.vertexLighting,
    // Match the engineer's dyed sweater, even in the low-detail seat.
    { colors: { skin: '#986548', hair: '#422b23', shirt: '#8a924c', pants: '#66735b' } },
  )
  mesh.userData.npcId = 'mission:' + current.mission.id + ':escort-passenger'
  preparePassenger(mesh)
  mesh.position.set(current.escort.from.x, 0, current.escort.from.z)
  deps.scene.add(mesh)
  passenger = mesh
}

function clearDeparture() {
  departure?.dispose()
  departure = null
}

function clearPassenger() {
  if (passenger) releasePassenger(passenger)
  passenger?.removeFromParent()
  passenger = null
}

function spawnShootoutActors(current) {
  if (!current.customs.some(item => item.handler === 'penaltyShootout')) return
  openShootoutView(deps.scene, lane => {
    if (!aimAt(lane)) return
    kickQueued = true
  }, aimAt)
}

// One instanced floor and one for the crossed hazard markings. The floor is
// legible without bloom and the X marks survive red/green colour blindness.
function updateSensorTiles() {
  if (!run?.activeCells?.length) return
  const cells = run.activeCells
  if (sensorTiles?.cycle === run.sensorCycle) return
  if (!sensorTiles) {
    const geometry = new THREE.PlaneGeometry(1, 1)
    geometry.rotateX(-Math.PI / 2)
    const tiles = new THREE.InstancedMesh(geometry, new THREE.MeshBasicMaterial({ toneMapped: false }), cells.length)
    const marks = new THREE.InstancedMesh(geometry, new THREE.MeshBasicMaterial({ color: '#ffb399', toneMapped: false }), 2 * cells.length)
    tiles.name = 'sensor-floor'
    marks.name = 'sensor-warnings'
    deps.scene.add(tiles, marks)
    sensorTiles = { tiles, marks }
  }
  const { tiles, marks } = sensorTiles
  const stamp = new THREE.Object3D()
  const ink = new THREE.Color()
  let cross = 0
  for (const cell of cells) {
    stamp.rotation.y = 0
    stamp.position.set(cell.x, .07, cell.z)
    stamp.scale.set(cell.size * .92, 1, cell.size * .92)
    stamp.updateMatrix()
    tiles.setMatrixAt(cell.id, stamp.matrix)
    tiles.setColorAt(cell.id, ink.set(cell.active ? '#a62554' : cell.guide ? '#e7ac4f' : '#255465'))
    if (!cell.active) continue
    stamp.position.y = .083
    stamp.scale.set(.24, 1, 2.7)
    for (const sign of [-1, 1]) {
      stamp.rotation.y = sign * Math.PI / 4
      stamp.updateMatrix()
      marks.setMatrixAt(cross++, stamp.matrix)
    }
  }
  marks.count = cross
  marks.instanceMatrix.needsUpdate = tiles.instanceMatrix.needsUpdate = true
  marks.computeBoundingSphere()
  tiles.instanceColor.needsUpdate = true
  sensorTiles.cycle = run.sensorCycle
}

function clearSensors() {
  if (!sensorTiles) return
  sensorTiles.tiles.geometry.dispose()
  for (const mesh of [sensorTiles.tiles, sensorTiles.marks]) {
    mesh.removeFromParent()
    mesh.material.dispose()
    mesh.dispose()
  }
  sensorTiles = null
}

/** The corner the next kick goes to: -1 left, 1 right, 0 for neither. False once the ball is away. */
function aimAt(lane) {
  if (!missionWantsAction() || kickQueued || run.customState.shootout?.phase === 'resolve') return false
  aimLane = Math.sign(lane)
  return true
}

/** Keys and the stick: letting go keeps the last side picked. */
export function noteAimLane(lane) {
  if (Math.abs(lane) >= .25) aimAt(lane)
}

let finale = null
export const finaleOpen = () => !!finale

export function dismissFinale() {
  if (!finale) return
  const card = finale
  finale = null
  card.classList.remove('show')
  card.removeEventListener('click', dismissFinale)
  setTimeout(() => { if (!finale) card.classList.add('hidden') }, 280)
  resetInput()
}

function showEndCard(tally) {
  const card = document.getElementById('end-card')
  if (!card) return
  if (tally) {
    const time = Math.floor(tally.seconds / 60) + ':' + String(tally.seconds % 60).padStart(2, '0')
    card.querySelector('.end-note').textContent = tally.quiet + '/' + tally.relays + ' quiet arrivals · ' + tally.covers + ' times covered · ' + time
  }
  finale = card
  card.classList.remove('hidden')
  requestAnimationFrame(() => {
    if (card !== finale) return
    card.classList.add('show')
    card.querySelector('button').focus({ preventScroll: true })
  })
  card.addEventListener('click', dismissFinale)
}

let marked = null
function setMarker(point, room = null) {
  marked = point ? { x: point.x, z: point.z, room } : null
  if (marked && marker) {
    // The record rests on its own pavement, even when Raf jumps or stands below the curb.
    let ground = 0
    if (!room && deps.collision) {
      for (const c of deps.collision.query(point.x, point.z, .1)) {
        if (c.type === 'ramp') ground = Math.max(ground, surfaceHeight(c, point.x, point.z))
      }
    }
    marker.position.set(point.x, ground + .04, point.z)
    marker.scale.setScalar(room ? .5 : 1)
  }
  showMarker()
}

/**
 * The ring stays on the spot. Its beam finds the spot from across the city,
 * so it thins out as you arrive, rather than standing in front of the door.
 */
function showMarker() {
  const here = !!marked && marked.room === (state.interior?.id || null)
  if (marker) marker.visible = here
  if (!beacon) return
  const away = here ? clamp((Math.hypot(marked.x - state.player.x, marked.z - state.player.z) - 12) / 34, 0, 1) : 0
  beacon.visible = away > 0
  if (!beacon.visible) return
  beacon.position.set(marked.x, 11, marked.z)
  beacon.material.opacity = 0.42 * away
  beacon.children[0].material.opacity = 0.85 * away
}

/** Whoever is out on the sidewalk for your next envelope. */
export const nextReceiver = () => run?.status === 'active' && run.mission.id === 'deal-clock'
  ? run.route.points[run.completedPointIndexes.length]?.receiver || null : null

export function missionSnapshot() {
  return {
    offered: offered?.id || null,
    active: run?.mission.id || null,
    status: run?.status || null,
    elapsed: run?.elapsed || 0,
    completedPoints: run ? [...run.completedPointIndexes] : [],
    collected: run ? [...run.collectedIndexes] : [],
    completedKinds: run ? [...run.completedKinds] : [],
    set: run?.setSummary || null,
    setOpen: isSetTimeOpen(),
    station: practiceStation || (run?.station?.open ? run.station.type : null),
    loaded: run?.loadQuality ?? null,
    darkWindows: powerSnapshot()?.meshes || 0,
    night: nightSnapshot(),
    party: partySnapshot(),
    practiceStart: run?.practice ? { ...run.practice.street } : null,
    escortBoarded: !!run?.escortBoarded,
    shootout: run?.customState.shootout
      ? { scored: run.customState.shootout.scored, dive: run.customState.shootout.keeperDive, phase: run.customState.shootout.phase }
      : null,
    interior: state.interior?.id || null,
    unlocked: [...unlocked],
    completed: [...completed],
    available: availableMissions().map((mission) => mission.id),
  }
}

/** Complete the pixel set, optionally handing off to the six-part campaign job. */
export function completeCrateQuest(mission = null) {
  if (completed.has('crate-quest')) return false
  completed.add('crate-quest')
  // Bea hears about the set before she speaks. One checkpoint saves both the set and her briefing.
  if (mission) startMission(mission)
  toast('CRATE QUEST COMPLETE · VINYL SET ASSEMBLED', 5)
  if (!run) setObjective('CRATE QUEST COMPLETE · KEEP EXPLORING')
  bus.emit('mission-checkpoint', { id: 'crate-quest' })
  return true
}

/**
 * Restore durable campaign progress. Mid-job saves resume the authored briefing
 * rather than resurrecting expired timers, hidden sensors, or stale actors.
 */
export function restoreMissionProgress(saved, { restart = true } = {}) {
  dismissDialogue()
  clearDeparture()
  teardownRun()
  forgetNight()
  for (const vehicle of loaners.values()) {
    if (player.vehicle === vehicle) teleportPlayer(state.player.x, state.player.z, state.player.yaw)
    vehicle.mesh.removeFromParent()
    vehicle.mesh.geometry.dispose()
    const index = deps.vehicles.indexOf(vehicle)
    if (index >= 0) deps.vehicles.splice(index, 1)
  }
  loaners.clear()
  encore = null
  completed.clear()
  unlocked.clear()
  const ids = new Set([...data.missions.missions.map((mission) => mission.id), 'crate-quest'])
  for (const id of saved.completed || []) if (ids.has(id)) completed.add(id)
  resetParty(completed.has('blackout'))
  creditJobs(completed)
  for (const id of campaignUnlocks([...completed], data.missions.missions)) unlocked.add(id)
  state.mission.elapsed = 0
  state.mission.objectiveIndex = 0
  dismissFinale()
  document.getElementById('end-card')?.classList.add('hidden')
  offered = nextSupportedMission()
  if (restart && saved.activeMission) {
    const mission = availableMissions().find((item) => item.id === saved.activeMission)
    if (mission) return startMission(mission)
  }
  if (offered) focusFirstMission()
  else {
    setMarker(null)
    setWaypoint(null)
    setObjective('FREE ROAM · NEW YORK IS YOURS')
  }
  return true
}
