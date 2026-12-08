/**
 * RAFFI WORLD — the police (pursuit runtime).
 *
 * Compiles patrol rosters from data/npcs.json by HEAT tier, pools generated
 * meshes (a drone overhead, an officer on foot, white patrol cars with a
 * red-and-blue bar), chases the player with sirens, and makes the arrest
 * (police-core): the cuffs only go on once you have stopped or are on foot.
 * The arrest itself (a fine, out of the car, the job called off) is main.js's
 * answer to the 'arrested' event. Reply All Repaint still clears it all.
 *
 * Nobody pops in or out where you can see it: when the tier changes, units
 * already out stay on you, new ones come in from out of sight (behind the
 * camera, round a corner), and the ones no longer needed drive or walk off,
 * siren down, and are only put away once you can't see them. The nearest
 * unit shouts at you now and then (PULL OVER!), over itself on the screen.
 */

import * as THREE from 'three'
import { state, data, bus } from '../engine/state.js'
import { setCompliance } from './hud.js'
import { queueDialogue } from './dialogue.js'
import { player } from './player.js'
import { makePed, animatePed } from '../gen/peds.js'
import { makeVehicle, animateVehicle } from '../gen/vehicles.js'
import { nearestRoad } from '../gen/roads.js'
import { resolveCircle, clampToBounds } from '../engine/physics.js'
import { actorCollisionBodies } from '../engine/actor-collisions.js'
import { createPursuitNav, pursuitSpawn, stepPursuitCar } from './pursuit-drive.js'
import { canBeArrested, arrestReach, cooledHeat, CALLOUT, calloutSituation, pickCallout, calloutGap, pickSpeaker } from './police-core.js'
import { sayCallout, clearPoliceCallouts } from './police-callouts.js'
import {
  compilePursuitRoster,
  reconcileRoster,
  spawnScore,
  pickSpawn,
  goneFromView,
  complianceTuning,
  createContactTracker,
  stepContactTracker,
  stepNoContactDecay,
  approachAngles,
  spawnPointOnRing,
  distance2d,
  rosterSummary,
  nearestPoliceThreat,
} from './pursuit-core.js'

const MAX_POOL = {
  drone: 4,
  foot: 2,
  vehicle: 6,
}

let deps = null
let tuning = null
let pool = { drone: [], foot: [], vehicle: [] }
let active = []
let contact = createContactTracker()
let decayState = { noContactSeconds: 0, decaySeconds: 0 }
let phase = 'idle' // idle | hunting | catching | fade-out | fade-in
let phaseT = 0
let currentTier = 0
let catchLineIndex = 0
let barkT = 0
let sirenT = 0
let sirenHigh = false
let nav = null
let calloutT = 0
let calloutSalt = 0
let lastCallout = null
// Past this a car is a few pixels in the fog; a unit heading off is put away there even in view.
const SIGHT_FAR = 190
const LEAVE_SPEED = { vehicle: 12, foot: 1.5, drone: 6 }
const LIFT = { vehicle: 2.1, foot: 2.15, drone: 0.7 }
const viewDir = new THREE.Vector3()

export function initPursuit(options) {
  deps = options
  nav = createPursuitNav(options.graph, data.traffic)
  tuning = complianceTuning(data.npcs)
  contact = createContactTracker()
  decayState = { noContactSeconds: 0, decaySeconds: 0 }
  phase = 'idle'
  phaseT = 0
  currentTier = 0
  active = []
  buildPools()
  hideAll()
}

function buildPools() {
  pool = { drone: [], foot: [], vehicle: [] }
  const { scene, materials, atlas } = deps

  for (let i = 0; i < MAX_POOL.drone; i++) {
    const mesh = makeDroneMesh(materials)
    mesh.visible = false
    scene.add(mesh)
    pool.drone.push({ id: 'drone-' + i, mesh, kind: 'drone', active: false, slot: null, x: 0, z: 0, y: 5.5, yaw: 0 })
  }
  for (let i = 0; i < MAX_POOL.foot; i++) {
    const mesh = makePed(data.npcs, 'suit', 'pursuer-foot-' + i, materials.actor, atlas, data.blocks.vertexLighting, {
      includeShadow: false,
      // A patrol officer's navy, with the cap.
      colors: { shirt: '#22304F', pants: '#151B2C', cap: '#121826' },
    })
    mesh.visible = false
    scene.add(mesh)
    pool.foot.push({
      id: 'foot-' + i, mesh, kind: 'foot', active: false, slot: null,
      x: 0, z: 0, y: 0, yaw: 0, speed: 0, anim: 'walk',
    })
  }
  for (let i = 0; i < MAX_POOL.vehicle; i++) {
    const mesh = makeVehicle(
      data.vehicles,
      'compliance-sedan',
      'pursuer-car-' + i,
      materials.actor,
      atlas,
      data.blocks.vertexLighting
    )
    mesh.visible = false
    scene.add(mesh)
    pool.vehicle.push({
      id: 'vehicle-' + i, mesh, kind: 'vehicle', active: false, slot: null,
      x: 0, z: 0, y: 0, yaw: 0, speed: 0, lateral: 0, angularVel: 0,
    })
  }
}

function makeDroneMesh(_materials) {
  const g = new THREE.Group()
  g.name = 'pursuer-drone'
  // Simple generated geometry — no atlas dependency, one draw per drone.
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.9, 0.28, 0.9),
    new THREE.MeshBasicMaterial({ color: '#2A303C', toneMapped: false, fog: true })
  )
  // A police drone's light: red, then blue.
  const blink = new THREE.Mesh(
    new THREE.BoxGeometry(0.25, 0.12, 0.25),
    new THREE.MeshBasicMaterial({ color: '#FF2B3A', toneMapped: false, fog: false })
  )
  blink.position.y = 0.22
  g.add(body)
  g.add(blink)
  g.userData.blink = blink
  return g
}

function hideAll() {
  for (const list of Object.values(pool)) {
    for (const actor of list) {
      actor.active = false
      actor.leaving = false
      actor.slot = null
      if (actor.mesh) actor.mesh.visible = false
    }
  }
  active = []
  clearPoliceCallouts()
}

/**
 * Calls the chase off. `leave`: the units head off and go once out of sight
 * (a repaint, a cheat); otherwise they are put away at once (a save loaded,
 * where the player has just been moved anyway).
 */
export function cancelPursuit(reason = 'cancel', { leave = false } = {}) {
  if (leave) {
    sendAllAway()
  } else hideAll()
  contact = createContactTracker()
  decayState = { noContactSeconds: 0, decaySeconds: 0 }
  phase = 'idle'
  phaseT = 0
  currentTier = 0
  bus.emit('pursuit', { type: 'cancel', reason })
}

export function onComplianceCleared(options = {}) {
  // Repaint / clear must cancel pursuit and any partial catch timer.
  cancelPursuit('repaint', options)
}

function sendAllAway() {
  const leavers = active.filter((actor) => actor.active && !actor.leaving)
  for (const actor of leavers) sendAway(actor)
  sayLost(leavers)
}

export function onComplianceTierChange(next) {
  if (phase === 'catching' || phase === 'fade-out' || phase === 'fade-in') return
  syncRosterToTier(next)
}

function syncRosterToTier(tier) {
  const t = Math.max(0, Math.floor(Number(tier) || 0))
  const before = currentTier
  currentTier = t
  const roster = t > 0 ? compilePursuitRoster(data.npcs, t) : []
  // Units already out keep chasing under the new slots; the rest head off;
  // only the slots nobody fills bring someone new, from out of sight.
  const plan = reconcileRoster(active.map((actor) => ({ id: actor.id, kind: actor.kind, leaving: Boolean(actor.leaving) })), roster)
  const byId = new Map(active.map((actor) => [actor.id, actor]))
  for (const { id, slot } of plan.keep) {
    const actor = byId.get(id)
    actor.slot = slot
    if (actor.leaving) { actor.leaving = false; actor.drive = null }
  }
  const leavers = plan.leave.map((id) => byId.get(id)).filter(Boolean)
  for (const actor of leavers) sendAway(actor)
  if (t === 0) sayLost(leavers)
  const placed = active.filter((actor) => !actor.leaving).map((actor) => ({ x: actor.x, z: actor.z }))
  for (const slot of plan.spawn) {
    const actor = spawnUnit(slot, placed)
    if (actor) placed.push({ x: actor.x, z: actor.z })
  }

  contact = createContactTracker()
  // A caption as the chase steps up; after that the units speak for themselves.
  barkT = t > before ? 1.2 : Infinity
  if (t > 0 && before === 0) calloutT = 0.8
}

/** Someone new for `slot`, arriving from out of sight, moving. `placed`: units already out. */
function spawnUnit(slot, placed = []) {
  const actor = takeFromPool(slot.kind)
  if (!actor) return null
  const at = arrivalPoint(slot.kind, placed)
  actor.active = true
  actor.leaving = false
  actor.slot = slot
  actor.x = at.x
  actor.z = at.z
  actor.y = slot.kind === 'drone' ? (slot.hoverY || 5.5) : 0
  actor.yaw = at.yaw
  // A fresh driver: no route, wheels straight, already rolling as if round the corner at speed.
  Object.assign(actor, { lateral: 0, angularVel: 0, wheel: 0, slip: 0, drive: null, stuckFrames: 0 })
  actor.speed = slot.kind === 'vehicle' ? Math.min(10, (slot.speed || 18) * 0.5) : 0
  actor.mesh.visible = true
  syncActorMesh(actor)
  active.push(actor)
  return actor
}

/** Where the player can see from: the camera's ground position, its heading and half its width of view. */
function sightView() {
  const camera = deps.camera?.()
  if (camera?.isPerspectiveCamera) {
    camera.getWorldDirection(viewDir)
    const length = Math.hypot(viewDir.x, viewDir.z) || 1
    const halfFov = Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * (camera.aspect || 1.6))
    return { x: camera.position.x, z: camera.position.z, dirX: viewDir.x / length, dirZ: viewDir.z / length, halfFov, far: SIGHT_FAR }
  }
  const yaw = state.player.yaw || 0
  return { x: state.player.x - Math.sin(yaw) * 6, z: state.player.z - Math.cos(yaw) * 6, dirX: Math.sin(yaw), dirZ: Math.cos(yaw), halfFov: 0.8, far: SIGHT_FAR }
}

/**
 * A spawn for a new unit: a junction in the spawn band that the camera can't
 * see (a car takes a lane off it, facing its route in), or a point on the
 * ring for a drone. Units of the same call-out keep apart.
 */
function arrivalPoint(kind, placed) {
  const px = state.player.x, pz = state.player.z
  const span = tuning.spawnDistance
  const view = sightView()
  const options = { px, pz, min: span.min, max: span.max, view, avoid: placed }
  if (kind !== 'drone' && deps.graph?.nodes?.size) {
    const junctions = []
    for (const node of deps.graph.nodes.values()) {
      const d = Math.hypot(node.x - px, node.z - pz)
      if (d >= span.min * 0.8 && d <= span.max * 1.3) junctions.push({ x: node.x, z: node.z, yaw: Math.atan2(px - node.x, pz - node.z) })
    }
    junctions.sort((a, b) => spawnScore(a, options) - spawnScore(b, options))
    if (kind === 'vehicle') {
      const lanes = junctions.slice(0, 3).map((node) => pursuitSpawn(nav, node.x, node.z, px, pz)).filter(Boolean)
      const lane = pickSpawn(lanes, options)
      if (lane) return lane
    }
    if (junctions.length && Number.isFinite(spawnScore(junctions[0], options))) return settle(junctions[0])
  }
  // Open sky (or no streets near): a point on the ring, out of sight if any is.
  const ring = []
  for (let i = 0; i < 16; i++) ring.push(spawnPointOnRing(px, pz, (i / 16) * Math.PI * 2 + 0.2, (span.min + span.max) / 2))
  const best = pickSpawn(ring, options) || ring[0]
  return kind === 'drone' ? best : placeSpawnAwayFromPlayer(best.x, best.z, best.yaw, span.min * 0.85)
}

function settle(point) {
  if (!deps.collision) return point
  const res = resolveCircle(deps.collision, point.x, point.z, 0.6, 4)
  return { x: res.x, z: res.z, yaw: point.yaw }
}

/** No longer needed: siren off, head away from the player, put away once out of sight. */
function sendAway(actor) {
  if (!actor || actor.leaving) return
  actor.leaving = true
  actor.leftFor = 0
  actor.drive = null
  const px = state.player.x, pz = state.player.z
  let ax = actor.x - px, az = actor.z - pz
  const d = Math.hypot(ax, az)
  if (d < 1) { ax = Math.sin(actor.yaw || 0); az = Math.cos(actor.yaw || 0) } else { ax /= d; az /= d }
  actor.awayX = ax
  actor.awayZ = az
  if (actor.kind !== 'vehicle') return
  // A junction well off, on the far side of the car from the player.
  let exit = null, best = Infinity
  for (const node of deps.graph?.nodes?.values?.() || []) {
    const nx = node.x - px, nz = node.z - pz, nd = Math.hypot(nx, nz)
    if (nd < 170 || nd > 340) continue
    const score = -(nx * ax + nz * az) / nd + Math.abs(nd - 220) / 400
    if (score < best) { best = score; exit = node }
  }
  const fallback = clampToBounds(px + ax * 220, pz + az * 220, data.world.bounds, 12)
  actor.exit = exit ? { x: exit.x, z: exit.z, speed: LEAVE_SPEED.vehicle } : { ...onStreet(fallback.x, fallback.z), speed: LEAVE_SPEED.vehicle }
}

/** When the chase is off, the nearest unit still in earshot says so: lost you, or let you go. */
function sayLost(leavers) {
  const px = state.player.x, pz = state.player.z
  let speaker = null, nearest = CALLOUT.lostReach
  for (const actor of leavers) {
    const d = Math.hypot(actor.x - px, actor.z - pz)
    if (actor.kind !== 'drone' && d < nearest) { nearest = d; speaker = actor }
  }
  if (!speaker) return
  calloutSalt += 1
  sayCallout(pickCallout(nearest < CALLOUT.lostFrom ? 'off' : 'lost', calloutSalt), speaker, LIFT[speaker.kind])
}

function retire(actor) {
  actor.active = false
  actor.leaving = false
  actor.slot = null
  actor.mesh.visible = false
  active = active.filter((other) => other !== actor)
}

/** Units heading off: drive, walk or fly away, and go once they are out of sight. */
function stepLeavers(dt) {
  const leavers = active.filter((actor) => actor.leaving)
  if (!leavers.length) return
  const px = state.player.x, pz = state.player.z
  const view = sightView()
  for (const actor of leavers) {
    actor.leftFor = (actor.leftFor || 0) + dt
    const clear = actor.kind === 'drone' ? 20 : 30
    if (goneFromView(actor.x, actor.z, { px, pz, view, clear, far: SIGHT_FAR }) || actor.leftFor > 60) { retire(actor); continue }
    if (actor.kind === 'drone') {
      actor.x += actor.awayX * LEAVE_SPEED.drone * dt
      actor.z += actor.awayZ * LEAVE_SPEED.drone * dt
      actor.y += 1.6 * dt
      actor.yaw = Math.atan2(actor.awayX, actor.awayZ)
      // Up and away past the rooftops counts as gone too.
      if (actor.y > 40) { retire(actor); continue }
    } else if (actor.kind === 'foot') {
      const tx = actor.x + actor.awayX * LEAVE_SPEED.foot * dt, tz = actor.z + actor.awayZ * LEAVE_SPEED.foot * dt
      const res = deps.collision ? resolveCircle(deps.collision, tx, tz, 0.45, 2) : { x: tx, z: tz }
      actor.x = res.x
      actor.z = res.z
      actor.yaw = Math.atan2(actor.awayX, actor.awayZ)
      animatePed(actor.mesh, data.npcs, 'walk', dt, LEAVE_SPEED.foot, state.radio.beatPhase)
    } else {
      const handling = data.vehicles.archetypes[actor.slot?.vehicle || 'compliance-sedan']?.handling || data.vehicles.archetypes['compliance-sedan'].handling
      const bodies = actorCollisionBodies(deps.scene.children, actor.x, actor.z, actor.mesh, 14, 0)
      const ctl = stepPursuitCar(actor, actor.exit, nav, handling, LEAVE_SPEED.vehicle, dt, deps.collision, bodies)
      const bounded = clampToBounds(actor.x, actor.z, data.world.bounds, 6)
      actor.x = bounded.x
      actor.z = bounded.z
      actor.mesh.userData.speed = Math.max(0, actor.speed)
      animateVehicle(actor.mesh, dt, actor.speed, actor.wheel || 0, ctl.brake > 0.05)
    }
    syncActorMesh(actor)
  }
}

/** Now and then the nearest unit in earshot shouts something that fits what you are doing. */
function stepCallouts(dt, chasing, px, pz) {
  calloutT -= dt
  if (calloutT > 0) return
  const speaker = pickSpeaker(chasing, px, pz)
  if (!speaker) { calloutT = 0.5; return }
  calloutSalt += 1
  const situation = calloutSituation({ speaker: speaker.kind, mode: state.mode, speed: player.vehicle ? player.vehicle.speed : state.player.speed })
  const line = pickCallout(situation, calloutSalt, lastCallout)
  lastCallout = line
  sayCallout(line, speaker, LIFT[speaker.kind])
  // A megaphone yelp first, from where the unit is.
  const d = Math.hypot(speaker.x - px, speaker.z - pz) || 1
  const yaw = state.player.yaw || 0
  const side = ((speaker.x - px) * Math.cos(yaw) - (speaker.z - pz) * Math.sin(yaw)) / d
  bus.emit('sfx', { id: 'bullhorn', gain: Math.max(0.25, 1 - d / 70), pan: -Math.max(-0.8, Math.min(0.8, side)) })
  calloutT = calloutGap(calloutSalt)
}

function takeFromPool(kind) {
  const list = pool[kind] || []
  return list.find((a) => !a.active) || null
}

function placeSpawnAwayFromPlayer(x, z, yaw, minPlayerDist) {
  const graph = deps.graph
  const px = state.player.x
  const pz = state.player.z
  const minD = Number.isFinite(minPlayerDist) ? minPlayerDist : 40

  // Prefer arterial nodes in the spawn-distance band so pursuers never appear
  // on top of the player after a road snap.
  if (graph?.nodes?.size) {
    let best = null
    let bestScore = Infinity
    for (const node of graph.nodes.values()) {
      const toPlayer = Math.hypot(node.x - px, node.z - pz)
      if (toPlayer < minD) continue
      const toTarget = Math.hypot(node.x - x, node.z - z)
      const score = toTarget + Math.abs(toPlayer - minD) * 0.15
      if (score < bestScore) {
        bestScore = score
        best = node
      }
    }
    if (best) {
      x = best.x
      z = best.z
    } else {
      // Fallback: keep the ring point if every node is too close.
      const ring = spawnPointOnRing(px, pz, yaw, minD + 10)
      x = ring.x
      z = ring.z
    }
  }

  if (deps.collision) {
    const res = resolveCircle(deps.collision, x, z, 1.2, 4)
    x = res.x
    z = res.z
  }
  // Final push if still too close after collision resolve.
  let toPlayer = Math.hypot(x - px, z - pz)
  if (toPlayer < minD && toPlayer > 0.001) {
    const s = (minD + 5) / toPlayer
    x = px + (x - px) * s
    z = pz + (z - pz) * s
  }
  const bounded = clampToBounds(x, z, data.world.bounds, 8)
  return { x: bounded.x, z: bounded.z, yaw }
}

/**
 * The nearest point on a street to (x, z), kept a car's half-width inside the
 * kerb: approach points beside or around the player can fall on a pavement
 * or inside a building, and a pursuit car sent there drives into it.
 */
function onStreet(x, z) {
  const { segment } = nearestRoad(deps.graph, x, z)
  if (!segment) return { x, z }
  const inside = Math.max(0, segment.halfWidth - 1.3)
  if (segment.horizontal) {
    const cx = Math.max(Math.min(segment.ax, segment.bx), Math.min(x, Math.max(segment.ax, segment.bx)))
    return { x: cx, z: segment.az + Math.max(-inside, Math.min(inside, z - segment.az)) }
  }
  const cz = Math.max(Math.min(segment.az, segment.bz), Math.min(z, Math.max(segment.az, segment.bz)))
  return { x: segment.ax + Math.max(-inside, Math.min(inside, x - segment.ax)), z: cz }
}

function syncActorMesh(actor) {
  if (!actor.mesh) return
  actor.mesh.visible = actor.active
  actor.mesh.position.set(actor.x, actor.y || 0, actor.z)
  actor.mesh.rotation.y = actor.yaw || 0
}

export function updatePursuit(dt) {
  if (!deps || !tuning) return
  const tier = state.compliance.tier

  if (phase === 'fade-out' || phase === 'fade-in' || phase === 'catching') {
    stepCatchSequence(dt)
    return
  }

  if (tier !== currentTier) {
    syncRosterToTier(tier)
  }
  stepLeavers(dt)
  const chasing = active.filter((actor) => actor.active && !actor.leaving)

  if (tier <= 0 || chasing.length === 0) {
    decayState = stepNoContactDecay(decayState, {
      inContactWithAny: false,
      dt,
      decayRequiresNoContact: tuning.decayRequiresNoContact,
      decaySecondsPerTier: tuning.decaySecondsPerTier,
      tier,
    })
    return
  }

  const px = state.player.x
  const pz = state.player.z
  let anyContact = false
  let catchCandidate = null
  let minCatchDist = Infinity
  let catchReach = 0
  let bestGap = Infinity

  for (const actor of chasing) {
    if (!actor.slot) continue
    stepActor(actor, px, pz, dt)

    const dist = distance2d(actor.x, actor.z, px, pz)
    if (actor.slot.canCatch && actor.slot.interceptRadius > 0) {
      // A patrol car pulled up beside you reaches further: the officers get out.
      const reach = arrestReach({ kind: actor.kind, interceptRadius: actor.slot.interceptRadius, unitSpeed: actor.speed })
      if (dist - reach < bestGap) {
        bestGap = dist - reach
        minCatchDist = dist
        catchReach = reach
        catchCandidate = actor
      }
      if (dist <= reach) anyContact = true
    }
  }

  // Contact hold uses the nearest catch-capable actor, and only counts once
  // you have stopped or are on foot (police-core): flooring it loses them.
  if (catchCandidate) {
    const cuffable = canBeArrested({ mode: state.mode, speed: player.vehicle ? player.vehicle.speed : state.player.speed })
    contact = stepContactTracker(contact, {
      canCatch: cuffable,
      distance: minCatchDist,
      interceptRadius: catchReach,
      dt,
      holdSeconds: tuning.caughtHoldSeconds,
    })
    if (contact.inContact) anyContact = true
  } else {
    contact = createContactTracker()
  }

  decayState = stepNoContactDecay(decayState, {
    inContactWithAny: anyContact,
    dt,
    decayRequiresNoContact: tuning.decayRequiresNoContact,
    decaySecondsPerTier: tuning.decaySecondsPerTier,
    tier,
  })
  if (decayState.decayed && decayState.tier !== tier) {
    state.compliance.tier = decayState.tier
    // Cooling off a tier lets the Heat fall to where that tier starts.
    state.compliance.heat = cooledHeat(state.compliance.heat, decayState.tier)
    setCompliance(decayState.tier)
    syncRosterToTier(decayState.tier)
  }

  stepSiren(dt, px, pz)
  stepCallouts(dt, chasing, px, pz)

  barkT -= dt
  if (barkT <= 0 && chasing[0]?.slot?.lines?.length) {
    const lines = chasing[0].slot.lines
    // Once as the chase steps up: only into silence, never queued behind a call or a mission line.
    queueDialogue(lines[Math.floor(Math.random() * lines.length)], { duration: 2.4, ambient: true })
    barkT = Infinity
  }

  if (contact.caught) {
    beginCatch()
  }
}

/** A patrol car's siren: a whoop, up and down, louder and nearer as it closes in. */
function stepSiren(dt, px, pz) {
  sirenT -= dt
  if (sirenT > 0) return
  let nearest = null, nearestD = Infinity
  for (const actor of active) {
    if (!actor.active || actor.leaving || actor.kind !== 'vehicle') continue
    const d = distance2d(actor.x, actor.z, px, pz)
    if (d < nearestD) { nearestD = d; nearest = actor }
  }
  if (!nearest || nearestD > 140) { sirenT = 0.5; return }
  sirenHigh = !sirenHigh
  sirenT = 0.62
  // Panned toward the car: right of the camera's forward is +x when facing +z.
  const yaw = state.player.yaw || 0
  const dx = nearest.x - px, dz = nearest.z - pz
  const side = (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / (nearestD || 1)
  bus.emit('sfx', { id: 'siren-whoop', rate: sirenHigh ? 1.18 : 1, gain: Math.max(0.15, 1 - nearestD / 140), pan: -Math.max(-0.8, Math.min(0.8, side)) })
}

function stepActor(actor, px, pz, dt) {
  const slot = actor.slot
  const dx = px - actor.x
  const dz = pz - actor.z
  const dist = Math.hypot(dx, dz) || 0.001
  const desiredYaw = Math.atan2(dx, dz)

  if (slot.kind === 'drone') {
    // Follow-only: keep authored interceptRadius (0) and orbit above.
    const followDist = 10
    const tx = px - Math.sin(desiredYaw) * followDist
    const tz = pz - Math.cos(desiredYaw) * followDist
    const speed = slot.speed
    const mx = tx - actor.x
    const mz = tz - actor.z
    const md = Math.hypot(mx, mz) || 1
    const step = Math.min(speed * dt, md)
    actor.x += (mx / md) * step
    actor.z += (mz / md) * step
    actor.y = slot.hoverY || 5.5
    actor.yaw = desiredYaw
    if (actor.mesh.userData.blink) {
      actor.mesh.userData.blink.material.color.set(Math.sin(state.time * 12) > 0 ? '#FF2B3A' : '#2E6BFF')
    }
    syncActorMesh(actor)
    return
  }

  if (slot.kind === 'foot') {
    const stopAt = Math.max(0.6, slot.interceptRadius * 0.35)
    if (dist > stopAt) {
      const step = Math.min(slot.speed * dt, dist - stopAt)
      // How fast they're going, for pedestrians getting out of their way (pursuitUnitNear).
      actor.speed = dt > 0 ? step / dt : 0
      actor.x += (dx / dist) * step
      actor.z += (dz / dist) * step
      if (deps.collision) {
        const res = resolveCircle(deps.collision, actor.x, actor.z, 0.45, 2)
        actor.x = res.x
        actor.z = res.z
      }
      actor.yaw = desiredYaw
      animatePed(actor.mesh, data.npcs, 'walk', dt, slot.speed, state.radio.beatPhase)
    } else {
      actor.speed = 0
      actor.yaw = desiredYaw
      animatePed(actor.mesh, data.npcs, 'idle', dt, 0, state.radio.beatPhase)
    }
    syncActorMesh(actor)
    return
  }

  // Vehicle: drive toward an approach offset (alongside / box angles).
  let targetX = px
  let targetZ = pz
  if (slot.behaviour === 'pull-alongside') {
    // Alongside at a car's width while you drive; once you stop it pulls in
    // close enough to make the arrest (inside its intercept radius).
    const stopped = canBeArrested({ mode: state.mode, speed: player.vehicle ? player.vehicle.speed : state.player.speed })
    const side = stopped ? Math.min(2.7, slot.interceptRadius - 0.3) : 4.2
    targetX = px + Math.cos(state.player.yaw || 0) * side
    targetZ = pz - Math.sin(state.player.yaw || 0) * side
  } else if (slot.behaviour === 'box-in' || slot.behaviour === 'block-intersections') {
    // Honest multi-unit surround: each sedan holds a ring point around the player
    // and drives toward it — not fake intersection-blocking pathfinding.
    const cars = active.filter((a) => a.kind === 'vehicle' && !a.leaving)
    const idx = cars.indexOf(actor)
    const ring = approachAngles(Math.max(1, cars.length))
    const ang = ring[Math.max(0, idx)] || 0
    const hold = slot.behaviour === 'block-intersections' ? 14 : 11
    targetX = px + Math.sin(ang) * hold
    targetZ = pz + Math.cos(ang) * hold
  }

  if (slot.behaviour === 'pull-alongside' || slot.behaviour === 'box-in' || slot.behaviour === 'block-intersections') {
    const street = onStreet(targetX, targetZ)
    targetX = street.x
    targetZ = street.z
  }
  // Drive there on the streets with real car physics: routes, corners,
  // three-point turns, and solid contact with walls, cars and people. The old
  // beeline cut through blocks and was only pushed back out of walls.
  const handling = data.vehicles.archetypes[slot.vehicle || 'compliance-sedan']?.handling || data.vehicles.archetypes['compliance-sedan'].handling
  const bodies = actorCollisionBodies(deps.scene.children, actor.x, actor.z, actor.mesh, 14, 0)
  const ctl = stepPursuitCar(actor, { x: targetX, z: targetZ, speed: Math.abs(state.player.speed || 0) }, nav, handling, slot.speed || 18, dt, deps.collision, bodies)
  const bounded = clampToBounds(actor.x, actor.z, data.world.bounds, 6)
  actor.x = bounded.x
  actor.z = bounded.z
  actor.mesh.userData.speed = Math.max(0, actor.speed)
  animateVehicle(actor.mesh, dt, actor.speed, actor.wheel || 0, ctl.brake > 0.05)
  syncActorMesh(actor)
}

function beginCatch() {
  phase = 'catching'
  phaseT = 0
  // Freeze player motion without destroying mission / vehicle ownership.
  if (player.vehicle) {
    player.vehicle.speed = 0
    player.vehicle.lateral = 0
  }
  state.player.vx = 0
  state.player.vz = 0
  state.player.speed = 0
  // The second line is for a driver ("out of the car"), the first for anyone on foot.
  const lines = tuning.catchLines
  const line = lines.length > 1 ? lines[player.vehicle ? 1 : 0] : lines[catchLineIndex % lines.length]
  catchLineIndex += 1
  // A caption read during the hold and fade, which already say CAUGHT; control
  // comes back on its own, so nothing waits for NEXT and no toast repeats it.
  queueDialogue(line, { duration: 2.8 })
  bus.emit('sfx', 'cuffs')
  bus.emit('pursuit', { type: 'caught', tier: currentTier })
}

function stepCatchSequence(dt) {
  phaseT += dt
  // Freeze motion while the invite plays.
  if (player.vehicle) {
    player.vehicle.speed = 0
    player.vehicle.lateral = 0
  }
  state.player.vx = 0
  state.player.vz = 0
  state.player.speed = 0

  if (phase === 'catching' && phaseT >= 1.6) {
    phase = 'fade-out'
    phaseT = 0
    showCatchFade(true, 'ARRESTED')
  } else if (phase === 'fade-out' && phaseT >= 0.55) {
    // Booked: main.js takes the fine, gets you out of the car and calls off
    // the job; then the Heat is gone and you are let go where you stand.
    bus.emit('pursuit', { type: 'arrested', tier: currentTier })
    state.compliance.tier = 0
    state.compliance.heat = 0
    setCompliance(0)
    hideAll()
    contact = createContactTracker()
    decayState = { noContactSeconds: 0, decaySeconds: 0 }
    currentTier = 0

    const resolved = deps.collision
      ? resolveCircle(deps.collision, state.player.x, state.player.z, 0.55, 4)
      : { x: state.player.x, z: state.player.z, y: 0 }
    const bounded = clampToBounds(resolved.x, resolved.z, data.world.bounds, 6)
    state.player.x = bounded.x
    state.player.z = bounded.z
    if (player.vehicle) {
      player.vehicle.x = bounded.x
      player.vehicle.z = bounded.z
      player.vehicle.speed = 0
      if (player.vehicle.mesh) {
        player.vehicle.mesh.position.set(bounded.x, 0, bounded.z)
      }
    } else if (player.group) {
      player.group.position.set(bounded.x, 0, bounded.z)
    }

    phase = 'fade-in'
    phaseT = 0
  } else if (phase === 'fade-in' && phaseT >= 0.55) {
    showCatchFade(false)
    phase = 'idle'
    phaseT = 0
    bus.emit('pursuit', { type: 'released' })
  }
}

function showCatchFade(on, label) {
  const el = deps.catchEl
  if (!el) return
  if (on) {
    if (deps.catchLabel && label) deps.catchLabel.textContent = label
    el.classList.remove('hidden')
    requestAnimationFrame(() => el.classList.add('show'))
  } else {
    el.classList.remove('show')
    setTimeout(() => el.classList.add('hidden'), 280)
  }
}

export function pursuitSnapshot() {
  const roster = compilePursuitRoster(data.npcs, state.compliance.tier)
  return {
    phase,
    phaseT,
    tier: state.compliance.tier,
    currentTier,
    roster: rosterSummary(roster),
    leaving: active.filter((a) => a.active && a.leaving).map((a) => ({ kind: a.kind, x: a.x, z: a.z, distance: distance2d(a.x, a.z, state.player.x, state.player.z), for: a.leftFor || 0 })),
    active: active.filter((a) => a.active && !a.leaving).map((a) => ({
      kind: a.kind,
      key: a.slot?.key || null,
      behaviour: a.slot?.behaviour || null,
      canCatch: !!a.slot?.canCatch,
      interceptRadius: a.slot?.interceptRadius ?? 0,
      distance: distance2d(a.x, a.z, state.player.x, state.player.z),
      x: a.x,
      z: a.z,
    })),
    contact: { ...contact },
    decay: { ...decayState },
    pool: {
      drone: pool.drone.filter((a) => a.active).length + '/' + pool.drone.length,
      foot: pool.foot.filter((a) => a.active).length + '/' + pool.foot.length,
      vehicle: pool.vehicle.filter((a) => a.active).length + '/' + pool.vehicle.length,
    },
    tuning: tuning ? {
      caughtHoldSeconds: tuning.caughtHoldSeconds,
      decaySecondsPerTier: tuning.decaySecondsPerTier,
      decayRequiresNoContact: tuning.decayRequiresNoContact,
      spawnDistance: { ...tuning.spawnDistance },
    } : null,
  }
}

/**
 * The police unit a pedestrian at (x, z) with flee radius `r` would make room
 * for, or null (npc-sim's threatNear): the nearest officer on foot or patrol
 * car still on the chase, a car driving past only up close, never a drone or
 * a unit heading off (pursuit-core's nearestPoliceThreat). Asked per
 * pedestrian per step, so it reads the live units directly: no roster, and
 * nothing is allocated unless one is near.
 */
export function pursuitUnitNear(x, z, r) {
  return nearestPoliceThreat(active, x, z, r)
}

/** True while catch freeze/fade owns the player. */
export function pursuitBlocksControl() {
  return phase === 'catching' || phase === 'fade-out' || phase === 'fade-in'
}

/** Debug/browser-smoke: pull active actors onto the player for contact tests. */
export function debugPullPursuersToPlayer() {
  for (const actor of active) {
    if (!actor.active || actor.leaving) continue
    if (actor.slot?.canCatch && actor.kind === 'vehicle') {
      // Parked alongside, inside the intercept radius: on top of your car the
      // two bodies push apart end to end, out of reach.
      const yaw = state.player.yaw || 0, side = Math.min(2.5, (actor.slot.interceptRadius || 3) - 0.4)
      actor.x = state.player.x + Math.cos(yaw) * side
      actor.z = state.player.z - Math.sin(yaw) * side
      actor.yaw = yaw
    } else if (actor.slot?.canCatch) {
      actor.x = state.player.x
      actor.z = state.player.z
    } else {
      actor.x = state.player.x + 1.5
      actor.z = state.player.z + 1.5
    }
    if (actor.kind === 'drone') actor.y = actor.slot?.hoverY || 5.5
    // Set down, not dropped in at speed: a patrol arrives rolling, and one moved onto you would ram you.
    actor.speed = 0
    actor.lateral = 0
    actor.angularVel = 0
    syncActorMesh(actor)
  }
}

/** Smokes and audits: each active pursuit car's pose and what its driver is doing. */
export function pursuitDriveSnapshot() {
  return active.filter((actor) => actor.active && !actor.leaving && actor.kind === 'vehicle').map((actor) => ({
    x: actor.x, z: actor.z, yaw: actor.yaw, speed: actor.speed,
    behaviour: actor.slot?.behaviour || null,
    routePoints: actor.drive?.route?.length || 0,
    target: actor.drive?.lastTarget || null,
    direct: Boolean(actor.drive?.direct),
    reversing: (actor.drive?.reverse || 0) > 0,
    blocker: actor.drive?.blocker || null,
    contact: actor.stuckFrames || 0,
  }))
}
