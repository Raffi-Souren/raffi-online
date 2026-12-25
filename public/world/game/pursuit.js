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
import { player, setMotion } from './player.js'
import { carContact, corneringLoad, repairBody, settleContact, shoveDriven } from './crashes.js'
import { holdsCar, pushLight } from './light-rides.js'
import { damagedHandling } from './car-damage-core.js'
import { beaten } from './crumple-core.js'
import { cam } from '../engine/camera.js'
import { makeOfficer, animateOfficer, disposeOfficer } from '../engine/patrol-officer.js'
import { officerExits } from './officer-pose-core.js'
import { shoveFraction } from './bump-core.js'
import { knockdownEnds, knockdownPose } from './knockdown-core.js'
import { makeVehicle, animateVehicle } from '../gen/vehicles.js'
import { nearestRoad } from '../gen/roads.js'
import { moveCircle, resolveCircle, slideCircle, clampToBounds, stepVehicle } from '../engine/physics.js'
import { actorCollisionBodies } from '../engine/actor-collisions.js'
import { createPursuitNav, pursuitSpawn, stepPursuitCar } from './pursuit-drive.js'
import { POLICE, canBeArrested, arrestReach, carToWalkFrom, cooledHeat, CALLOUT, calloutSituation, pickCallout, calloutGap, pickSpeaker } from './police-core.js'
import { sayCallout, clearPoliceCallouts } from './police-callouts.js'
import {
  compilePursuitRoster,
  canReachForArrest,
  reconcileRoster,
  spawnScore,
  pickSpawn,
  goneFromView,
  complianceTuning,
  createContactTracker,
  stepContactTracker,
  stepNoContactDecay,
  approachAngles,
  leadCar,
  POST,
  postSpot,
  waitsAtPost,
  ramPoint,
  chasePace,
  wayAround,
  RAM,
  spawnPointOnRing,
  distance2d,
  rosterSummary,
  groundUnitNear,
} from './pursuit-core.js'

const MAX_POOL = {
  drone: 4,
  foot: 2,
  vehicle: 6,
}

const REFILL = 9 // seconds before someone else answers for a wreck

let deps = null
let tuning = null
let refills = []
let pool = { drone: [], foot: [], vehicle: [] }
let active = []
let arrestingOfficer = null
let unreached = 0 // seconds you have sat stopped in a car with nobody able to pull up to it
let contact = createContactTracker()
let decayState = { noContactSeconds: 0, decaySeconds: 0 }
let phase = 'idle' // idle | hunting | catching | fade-out | fade-in
let phaseT = 0
let currentTier = 0
let catchLineIndex = 0
let barkT = 0
let nav = null
let calloutT = 0
let calloutSalt = 0
let lastCallout = null
/**
 * What a job may change about the chase, or null: `cooling()` answers how Heat
 * falls where you are ({ wait, each } in seconds, or null for not at all), and
 * `cover()` is asked before an arrest and answers true when somebody stepped in.
 * `post()` is where they expect you next ({ id, x, z }) or null, and `posted(post)`
 * hears of it when the first car gets there.
 */
let rules = null
let postT = 0
export function setPursuitRules(next) { rules = next; postT = 0 }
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
  for (const actor of pool.foot) disposeOfficer(actor.mesh)
  pool = { drone: [], foot: [], vehicle: [] }
  const { scene, materials, atlas } = deps

  for (let i = 0; i < MAX_POOL.drone; i++) {
    const mesh = makeDroneMesh(materials)
    mesh.visible = false
    scene.add(mesh)
    pool.drone.push({ id: 'drone-' + i, mesh, kind: 'drone', active: false, slot: null, x: 0, z: 0, y: 5.5, yaw: 0 })
  }
  for (let i = 0; i < MAX_POOL.foot; i++) {
    const mesh = makeOfficer(i)
    mesh.visible = false
    scene.add(mesh)
    pool.foot.push({
      id: 'foot-' + i, mesh, kind: 'foot', active: false, slot: null,
      x: 0, z: 0, y: 0, yaw: 0,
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
    const actor = {
      id: 'vehicle-' + i, mesh, kind: 'vehicle', active: false, slot: null,
      x: 0, z: 0, y: 0, yaw: 0, speed: 0, lateral: 0, angularVel: 0, damage: 0,
    }
    pool.vehicle.push(actor)
    Object.assign(mesh.userData, { gives: true, driver: actor, struck: (blow) => takeHit(actor, blow) })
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
  arrestingOfficer = null
  unreached = 0
  for (const list of Object.values(pool)) {
    for (const actor of list) {
      actor.active = false
      actor.leaving = false
      actor.slot = null
      if (actor.kind === 'foot') resetOfficer(actor)
      if (actor.kind === 'vehicle') overhaul(actor)
      if (actor.mesh) actor.mesh.visible = false
    }
  }
  active = []
  refills = []
  clearPoliceCallouts()
}

/**
 * Calls the chase off. `leave`: the units head off and go once out of sight
 * (a repaint, a cheat); otherwise they are put away at once (a save loaded,
 * where the player has just been moved anyway).
 */
export function cancelPursuit(reason = 'cancel', { leave = false } = {}) {
  if (leave) {
    if (arrestingOfficer?.bodies) arrestingOfficer.mesh.visible = false
    arrestingOfficer = null
    sendAllAway()
  } else hideAll()
  refills = []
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
  const plan = reconcileRoster(active.filter(actor => !actor.wrecked), roster, refills)
  refills = plan.refills
  const byId = new Map(active.map((actor) => [actor.id, actor]))
  for (const { id, slot } of plan.keep) {
    const actor = byId.get(id)
    actor.slot = slot
    actor.from = null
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
  Object.assign(actor, { lateral: 0, angularVel: 0, wheel: 0, slip: 0, drive: null, stuckFrames: 0, post: null, ramAt: 0, loose: 0, recoil: 0, from: null })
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

/**
 * They radio ahead. A patrol car you have left well behind, out of sight, is
 * next seen waiting on a street by the place they expect you, facing your way.
 * Only for a job whose rules name such a place.
 */
function stepPosts(cars, dt) {
  const post = rules?.post?.() || null
  for (const car of cars) if (car.post && car.post.id !== post?.id) car.post = null
  const px = state.player.x, pz = state.player.z
  postT -= dt
  if (postT > 0 || !post || distance2d(post.x, post.z, px, pz) < POST.behind) return
  postT = 0.5
  const waiting = cars.filter((car) => car.post)
  // One keeps after you, if there is more than one.
  if (waiting.length >= Math.min(POST.cars, Math.max(1, cars.length - 1))) return
  const view = sightView()
  const hidden = (at) => goneFromView(at.x, at.z, { px, pz, view, clear: 60, far: SIGHT_FAR })
  const car = cars.find((other) => !other.post && distance2d(other.x, other.z, px, pz) > POST.behind && hidden(other))
  if (!car) return
  const reach = POST.far + 30
  const spots = nav.nodes.filter((node) => distance2d(node.x, node.z, post.x, post.z) < reach)
    .map((node) => pursuitSpawn(nav, node.x, node.z, px, pz)).filter(Boolean)
  const taken = cars.filter((other) => other !== car)
  const spot = postSpot(spots, post, {
    taken,
    seen: (at) => !hidden(at) || actorCollisionBodies(deps.scene.children, at.x, at.z, car.mesh, 5, 0).length > 0,
  })
  if (!spot) return
  Object.assign(car, spot, { speed: 0, lateral: 0, angularVel: 0, wheel: 0, slip: 0, drive: null, stuckFrames: 0, post })
  syncActorMesh(car)
  if (!waiting.length) rules.posted?.(post)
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

/** Good as new for whoever is sent out in it next. */
function overhaul(actor) {
  actor.damage = 0
  actor.wrecked = false
  actor.loose = 0
  repairBody(actor.mesh)
  actor.mesh.userData.strobeDead = false
  actor.mesh.userData.vx = actor.mesh.userData.vz = 0
}

/** Somebody has run into a patrol car, or shoved something into it. */
function takeHit(actor, blow) {
  shoveDriven(actor, blow.push, blow.spin)
  actor.ramAt = Math.max(actor.ramAt || 0, state.time + 1.4)
  if (actor.damage >= 1 && !actor.wrecked) wreck(actor)
}

/** Out of the chase: it rolls to a stop, lights out, and waits for a tow. */
function wreck(actor) {
  if (!actor.active) return
  // One already on its way home leaves nobody to replace.
  const slot = actor.leaving ? null : actor.slot
  actor.wrecked = actor.leaving = true
  actor.leftFor = 0
  actor.mesh.userData.strobeDead = true
  calloutSalt += 1
  sayCallout(pickCallout('wrecked', calloutSalt), actor, LIFT.vehicle)
  bus.emit('sfx', 'engine-sputter')
  bus.emit('unit-down', { x: actor.x, z: actor.z })
  if (currentTier > 0 && slot) refills.push({ slot, at: state.time + REFILL })
}

/** Someone else answers the call, from out of sight, if there is still a chase to join. */
function stepRefills() {
  if (!refills.length || state.time < refills[0].at) return
  const { slot } = refills.shift()
  if (currentTier <= 0) return
  const placed = active.filter((actor) => !actor.leaving).map((actor) => ({ x: actor.x, z: actor.z }))
  if (!spawnUnit(slot, placed)) {
    refills.push({ slot, at: state.time + 3 })
    refills.sort((a, b) => a.at - b.at)
  }
}

/** One tick at the wheel of a patrol car: what it hits, it dents, and so is it. */
function driveUnit(actor, target, cruise, dt) {
  const base = data.vehicles.archetypes[actor.slot?.vehicle || 'compliance-sedan']?.handling || data.vehicles.archetypes['compliance-sedan'].handling
  const handling = damagedHandling(base, actor.damage || 0, actor.speed)
  const bodies = actorCollisionBodies(deps.scene.children, actor.x, actor.z, actor.mesh, 14, 0).filter(holdsCar)
  let ctl
  if (actor.wrecked || actor.loose > .25) {
    // Spinning, or finished: nothing the driver does helps.
    ctl = { throttle: 0, brake: 0, steer: 0, handbrake: true }
    stepVehicle(actor, handling, ctl, dt, deps.collision, bodies)
  } else ctl = stepPursuitCar(actor, target, nav, handling, cruise, dt, deps.collision, bodies)
  const before = actor.bentAt
  carContact(actor, 'police')
  settleContact(actor)
  pushLight(actor, dt)
  if (actor.bentAt !== before) {
    // Their own driving costs them too, though a wall forgives more than you do.
    actor.damage = beaten(actor.damage, actor.lastImpact, actor.struckMass ? .5 : .35)
    if (actor.damage >= 1 && !actor.wrecked) wreck(actor)
    if (actor.lastCollider?.source === player.vehicle?.mesh) actor.ramAt = state.time + RAM.wait
  }
  corneringLoad(actor, dt)
  const bounded = clampToBounds(actor.x, actor.z, data.world.bounds, 6)
  actor.x = bounded.x
  actor.z = bounded.z
  setMotion(actor)
  actor.mesh.userData.speed = Math.max(0, actor.speed)
  animateVehicle(actor.mesh, dt, actor.speed, actor.wheel || 0, ctl.brake > 0.05)
}

function retire(actor) {
  if (actor.kind === 'vehicle') overhaul(actor)
  actor.active = false
  actor.leaving = false
  actor.slot = null
  actor.mesh.visible = false
  if (actor.kind === 'foot') resetOfficer(actor)
  active = active.filter((other) => other !== actor)
}

function resetOfficer(actor) {
  const info = actor.mesh.userData
  delete info.knockdown
  delete info.bump
  delete info.streetReaction
  delete info.scrap
  delete info.lastJabAt
  animateOfficer(actor.mesh)
}

/** Foot patrols are outside npc-sim. Apply the same impact and recovery
 * here, including to an officer walking off after a change of Heat tier. */
function stepOfficerImpact(actor, dt) {
  const info = actor.mesh.userData
  const { knockdown, bump } = info
  if (!knockdown && !bump) return
  let dx = 0, dz = 0
  if (bump) {
    const done = shoveFraction(bump, state.time)
    const step = (done - (bump.applied || 0)) * bump.distance
    bump.applied = done
    dx += bump.dirX * step
    dz += bump.dirZ * step
    if (done >= 1) delete info.bump
  }
  const fall = knockdown && knockdownPose(knockdown, state.time)
  if (fall) {
    const step = fall.slide - (knockdown.carried || 0)
    knockdown.carried = fall.slide
    dx += knockdown.dirX * step
    dz += knockdown.dirZ * step
  }
  if (dx || dz) {
    const next = deps.collision
      ? slideCircle(deps.collision, actor.x, actor.z, dx, dz, .4)
      : { x: actor.x + dx, z: actor.z + dz }
    actor.x = next.x
    actor.z = next.z
  }
  if (!fall) return
  if (state.time >= knockdownEnds(knockdown)) {
    resetOfficer(actor)
    return
  }
  const turn = Math.atan2(-knockdown.dirX, -knockdown.dirZ) - actor.yaw
  actor.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 18)
  syncActorMesh(actor)
  animateOfficer(actor.mesh, { dt, fall, reducedMotion: cam.reducedMotion })
}

/** Units heading off: drive, walk or fly away, and go once they are out of sight. */
function stepLeavers(dt) {
  const leavers = active.filter((actor) => actor.leaving)
  if (!leavers.length) return
  const px = state.player.x, pz = state.player.z
  const view = sightView()
  for (const actor of leavers) {
    if (actor.mesh.userData.knockdown) continue
    actor.leftFor = (actor.leftFor || 0) + dt
    const clear = actor.kind === 'drone' ? 20 : 30
    if (goneFromView(actor.x, actor.z, { px, pz, view, clear, far: SIGHT_FAR }) || (actor.leftFor > 60 && !actor.wrecked)) { retire(actor); continue }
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
      const distance = Math.hypot(res.x - actor.x, res.z - actor.z)
      actor.x = res.x
      actor.z = res.z
      actor.yaw = Math.atan2(actor.awayX, actor.awayZ)
      animateOfficer(actor.mesh, { dt, distance, reducedMotion: cam.reducedMotion })
    } else {
      driveUnit(actor, actor.exit, LEAVE_SPEED.vehicle, dt)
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
  if (actor.kind === 'vehicle') setMotion(actor)
}

/** How long clear of them before Heat falls, and how fast. A job may have its own idea of where that happens. */
function coolingRate() {
  if (!rules) return { decayRequiresNoContact: tuning.decayRequiresNoContact, decaySecondsPerTier: tuning.decaySecondsPerTier }
  const rate = rules.cooling()
  return { decayRequiresNoContact: rate?.wait ?? Infinity, decaySecondsPerTier: rate?.each ?? Infinity }
}

function applyCooling(tier) {
  if (!decayState.decayed || decayState.tier === tier) return
  state.compliance.tier = decayState.tier
  // Cooling off a tier lets the Heat fall to where that tier starts.
  state.compliance.heat = cooledHeat(state.compliance.heat, decayState.tier)
  setCompliance(decayState.tier)
  syncRosterToTier(decayState.tier)
}

export function updatePursuit(dt) {
  if (!deps || !tuning) return
  const tier = state.compliance.tier
  for (const actor of active) if (actor.kind === 'foot') stepOfficerImpact(actor, dt)

  if (phase === 'fade-out' || phase === 'fade-in' || phase === 'catching') {
    stepCatchSequence(dt)
    return
  }

  if (tier !== currentTier) {
    syncRosterToTier(tier)
  }
  stepLeavers(dt)
  stepRefills()
  const chasing = active.filter((actor) => actor.active && !actor.leaving && !actor.mesh.userData.knockdown)

  if (tier <= 0 || chasing.length === 0) {
    contact = createContactTracker()
    decayState = stepNoContactDecay(decayState, {
      inContactWithAny: false,
      dt,
      ...coolingRate(),
      tier,
    })
    if (rules) applyCooling(tier)
    return
  }

  const px = state.player.x
  const pz = state.player.z
  let anyContact = false
  let catchCandidate = null
  let minCatchDist = Infinity
  let catchReach = 0
  let bestGap = Infinity

  stepPosts(chasing.filter((actor) => actor.kind === 'vehicle'), dt)
  for (const actor of chasing) {
    if (!actor.slot) continue
    stepActor(actor, px, pz, dt)

    if (canReachForArrest(actor.slot, actor.y, state.player.y)) {
      const dist = distance2d(actor.x, actor.z, px, pz)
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
    const cuffable = playerCanBeArrested()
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
    ...coolingRate(),
    tier,
  })
  applyCooling(tier)

  stepCallouts(dt, chasing, px, pz)

  barkT -= dt
  if (barkT <= 0 && chasing[0]?.slot?.lines?.length) {
    const lines = chasing[0].slot.lines
    // Once as the chase steps up: only into silence, never queued behind a call or a mission line.
    queueDialogue(lines[Math.floor(Math.random() * lines.length)], { duration: 2.4, ambient: true })
    barkT = Infinity
  }

  if (contact.caught) {
    if (rules?.cover()) return
    beginCatch(catchCandidate)
    return
  }
  stepWalkUp(chasing, anyContact, dt)
}

/**
 * Boxed in by traffic, you sit where no patrol car can pull up beside you.
 * Rather than shout from there for ever, an officer gets out of the nearest
 * one and walks over. Drive off and they are called back.
 */
function stepWalkUp(chasing, inContact, dt) {
  const px = state.player.x, pz = state.player.z
  const stopped = !!player.vehicle && playerCanBeArrested()
  const walking = chasing.find((actor) => actor.from)
  unreached = stopped && !inContact && !walking ? unreached + dt : 0
  if (walking) {
    walking.outFor += dt
    walking.lostFor = stopped ? 0 : walking.lostFor + dt
    const { near, after, lost } = POLICE.walkUp
    if (walking.lostFor > lost || walking.outFor > after || distance2d(walking.x, walking.z, px, pz) > near + 8) sendAway(walking)
    return
  }
  const car = carToWalkFrom(chasing.filter((actor) => actor.kind === 'vehicle'), px, pz, unreached)
  const out = car && dismount(car)
  if (!out) return
  unreached = 0
  const officer = pool.foot.find((actor) => actor.mesh === out.mesh)
  Object.assign(officer, {
    active: true, leaving: false, x: out.x, z: out.z, y: 0, yaw: out.yaw, speed: 0,
    from: car, side: 0, outFor: 0, lostFor: 0,
    slot: { ...car.slot, key: car.slot.key + ':on-foot', kind: 'foot', behaviour: 'walk-up', speed: POLICE.walkUp.speed, canCatch: true },
  })
  active.push(officer)
  bus.emit('street-sfx', { id: 'door', x: car.x, z: car.z, reach: 60 })
}

/** An officer from a blocked patrol car, on the way to your door between the cars. */
function stepWalker(actor, px, pz, dt) {
  const bodies = actorCollisionBodies(deps.scene.children, actor.x, actor.z, actor.mesh, 8, actor.y)
  const open = (x, z) => !resolveCircle(deps.collision, x, z, .34, 2, bodies).hit
  const ride = player.vehicle?.mesh
  const doors = ride ? officerExits(player.vehicle, ride.userData.width * ride.scale.x, actor) : []
  const door = doors.find(({ x, z }) => open(x, z))
  const toX = (door ? door.x : px) - actor.x, toZ = (door ? door.z : pz) - actor.z
  const gap = Math.hypot(toX, toZ), far = gap - (door ? .02 : .86)
  const step = Math.min(actor.slot.speed * dt, Math.max(0, far))
  let distance = 0
  if (step > 0) {
    const clear = (dx, dz, reach) => !moveCircle(deps.collision, actor.x, actor.z, dx * reach, dz * reach, .34, bodies).hit
    const way = wayAround(toX / gap, toZ / gap, gap, clear, actor.side)
    actor.side = way.side
    const next = slideCircle(deps.collision, actor.x, actor.z, way.dx * step, way.dz * step, .34, bodies)
    distance = Math.hypot(next.x - actor.x, next.z - actor.z)
    // Face the way they are going, and you once they are there.
    const facing = distance > step * .3 ? Math.atan2(way.dx, way.dz) : Math.atan2(px - actor.x, pz - actor.z)
    const turn = facing - actor.yaw
    actor.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 11)
    actor.x = next.x
    actor.z = next.z
  } else {
    const turn = Math.atan2(px - actor.x, pz - actor.z) - actor.yaw
    actor.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 11)
  }
  const reach = playerCanBeArrested() ? 1 - THREE.MathUtils.smoothstep(gap, .85, 1.65) : 0
  animateOfficer(actor.mesh, { dt, distance, reach, reducedMotion: cam.reducedMotion })
  syncActorMesh(actor)
}

/**
 * What the chase sounds like from here (engine/street-audio.js): a siren for
 * every car still after you, yelping once it is on your bumper, and the
 * engines and tyres of all of them. A wreck has neither.
 */
export function chaseNoise() {
  const cars = phase === 'fade-out' || phase === 'fade-in' ? [] : active.filter((actor) => actor.active && actor.kind === 'vehicle' && actor.mesh?.visible)
  return {
    sirens: cars.filter((actor) => !actor.leaving).map((actor) => ({ id: actor.id, x: actor.x, z: actor.z,
      yelp: distance2d(actor.x, actor.z, state.player.x, state.player.z) < 26 })),
    cars: cars.filter((actor) => !actor.wrecked || Math.abs(actor.speed) > 1).map((actor) => ({ id: actor.id, x: actor.x, z: actor.z, speed: actor.speed, slip: actor.slip || 0,
      pedal: actor.wrecked ? 0 : .8, archetypeId: actor.slot?.vehicle || 'compliance-sedan' })),
  }
}

// A sideways slide still has speed, even if the drive wheels have stopped.
function playerCanBeArrested() {
  const v = player.vehicle
  return canBeArrested({ mode: state.mode, speed: v ? Math.hypot(v.speed, v.lateral || 0) : state.player.speed })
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

  if (actor.from) {
    stepWalker(actor, px, pz, dt)
    return
  }

  if (slot.kind === 'foot') {
    const x = actor.x, z = actor.z
    const canReach = canReachForArrest(slot, actor.y, state.player.y) &&
      playerCanBeArrested()
    // Come round the bonnet to the nearer door. Resolving against a fast
    // car here would push officers clear before player.js can test a hit.
    const ride = canReach && dist < 7 && player.vehicle?.mesh
    const door = ride && officerExits(player.vehicle, ride.userData.width * ride.scale.x, actor)[0]
    const toX = door ? door.x - x : dx, toZ = door ? door.z - z : dz
    const gap = Math.hypot(toX, toZ)
    const step = Math.min(slot.speed * dt, Math.max(0, gap - (door ? 0 : .86))) / (gap || 1)
    actor.x += toX * step
    actor.z += toZ * step
    if (deps.collision) {
      const bodies = ride ? actorCollisionBodies([ride], x, z, null, 8) :
        !player.vehicle && canReach ? [{ type: 'circle', x: px, z: pz, r: .41 }] : []
      const res = resolveCircle(deps.collision, actor.x, actor.z, .42, 3, bodies)
      actor.x = res.x
      actor.z = res.z
    }
    actor.yaw = Math.atan2(px - actor.x, pz - actor.z)
    const distance = Math.hypot(actor.x - x, actor.z - z)
    const reach = canReach ? 1 - THREE.MathUtils.smoothstep(gap, .85, 1.65) : 0
    animateOfficer(actor.mesh, { dt, distance, reach, reducedMotion: cam.reducedMotion })
    syncActorMesh(actor)
    return
  }

  if (waitsAtPost(actor, px, pz)) {
    actor.speed = actor.mesh.userData.speed = 0
    animateVehicle(actor.mesh, dt, 0, 0, true)
    syncActorMesh(actor)
    return
  }

  // Its officer is out on foot: it stays where they left it.
  if (active.some((other) => other.from === actor && !other.leaving)) {
    actor.speed = actor.lateral = actor.mesh.userData.speed = 0
    actor.drive = null
    animateVehicle(actor.mesh, dt, 0, 0, true)
    syncActorMesh(actor)
    return
  }

  // Vehicle: drive toward an approach offset (alongside / box angles).
  let targetX = px
  let targetZ = pz
  const cars = active.filter((a) => a.kind === 'vehicle' && !a.leaving)
  const ring = slot.behaviour === 'box-in' || slot.behaviour === 'block-intersections'
  const closing = ring && leadCar(cars.filter((a) => a.active && !a.mesh.userData.knockdown), px, pz, playerCanBeArrested()) === actor
  if (slot.behaviour === 'pull-alongside' || closing) {
    // Leave room between the doors when pulling alongside a stopped car.
    const stopped = playerCanBeArrested()
    const side = stopped ? slot.interceptRadius - (player.vehicle ? .05 : .3) : 4.2
    targetX = px + Math.cos(state.player.yaw || 0) * side
    targetZ = pz - Math.sin(state.player.yaw || 0) * side
  } else if (ring) {
    // Honest multi-unit surround: each sedan holds a ring point around the player
    // and drives toward it — not fake intersection-blocking pathfinding.
    const angles = approachAngles(Math.max(1, cars.length))
    const ang = angles[Math.max(0, cars.indexOf(actor))] || 0
    const hold = slot.behaviour === 'block-intersections' ? 14 : 11
    targetX = px + Math.sin(ang) * hold
    targetZ = pz + Math.cos(ang) * hold
  }

  if (slot.behaviour === 'pull-alongside' || ring) {
    const street = onStreet(targetX, targetZ)
    targetX = street.x
    targetZ = street.z
  }
  // Drive there on the streets with real car physics: routes, corners,
  // three-point turns, and solid contact with walls, cars and people. The old
  // beeline cut through blocks and was only pushed back out of walls.
  // Close enough behind a car that is not stopping, one of them leans on it.
  const speed = Math.abs(state.player.speed || 0)
  const ram = player.vehicle?.kind === 'car' && actor.drive?.direct
    ? ramPoint(actor, { x: px, z: pz, yaw: player.vehicle.yaw, speed: player.vehicle.speed }, { tier: currentTier, time: state.time }) : null
  actor.ramming = !!ram
  driveUnit(actor, ram || { x: targetX, z: targetZ, speed }, chasePace(slot.speed || 18, dist, speed), dt)
  syncActorMesh(actor)
}

// When the gap between cars is too narrow to step out, go around the
// bonnet or boot from the far door. The patrol is stationary for the hold.
function aroundPatrol(car, exit, bodies) {
  const sin = Math.sin(car.yaw), cos = Math.cos(car.yaw)
  const side = (exit.x - car.x) * cos - (exit.z - car.z) * sin
  const end = car.mesh.userData.length / 2 + .42
  const routes = [end, -end].map(along => {
    const corners = [side, -side].map(across => ({
      x: car.x + sin * along + cos * across,
      z: car.z + cos * along - sin * across,
    }))
    const last = corners[1]
    return { corners, cost: Math.abs(along - .3) + distance2d(last.x, last.z, state.player.x, state.player.z) }
  })
  const clear = (a, b) => !deps.collision ||
    !moveCircle(deps.collision, a.x, a.z, b.x - a.x, b.z - a.z, .34, bodies).hit
  for (const { corners: [a, b] } of routes.sort((a, b) => a.cost - b.cost)) {
    if (clear(exit, a) && clear(a, b)) return [a, b]
  }
  return []
}

/** The intercept has already succeeded. During the hold only, walk one
 * officer from a clear door. This adds no new catch radius or chase unit. */
function dismount(car) {
  const officer = takeFromPool('foot')
  if (!officer || active.some(a => a.kind === 'foot' && distance2d(a.x, a.z, car.x, car.z) < 5)) return null
  const bodies = actorCollisionBodies(deps.scene.children, car.x, car.z, null, 10)
  const exits = officerExits(car, car.mesh.userData.width, state.player)
  for (const [index, exit] of exits.entries()) {
    const { x, z } = exit
    if (distance2d(x, z, state.player.x, state.player.z) < .75) continue
    if (deps.collision && resolveCircle(deps.collision, x, z, .34, 2, bodies).hit) continue
    resetOfficer(officer)
    // A temporary presentation handle keeps the pooled unit out of the
    // roster. hideAll puts its mesh away at the same fade as the car.
    const route = index ? aroundPatrol(car, exit, bodies) : []
    const target = route[0] || state.player
    const actor = { mesh: officer.mesh, active: true, x, z, bodies, route, yaw: Math.atan2(target.x - x, target.z - z) }
    syncActorMesh(actor)
    return actor
  }
  return null
}

function showArrest(actor, dt) {
  if (actor.mesh.userData.knockdown) return
  const corner = actor.route?.[0]
  const target = corner || state.player
  const dx = target.x - actor.x, dz = target.z - actor.z
  const dist = Math.hypot(dx, dz)
  let distance = 0
  const stop = corner ? 0 : .86
  if (actor.bodies && dist > stop) {
    const step = Math.min(dt * (corner ? 4.1 : 2.3), dist - stop) / dist
    const next = deps.collision
      ? slideCircle(deps.collision, actor.x, actor.z, dx * step, dz * step, .34, actor.bodies)
      : { x: actor.x + dx * step, z: actor.z + dz * step }
    distance = Math.hypot(next.x - actor.x, next.z - actor.z)
    actor.x = next.x
    actor.z = next.z
    if (corner && dist - distance < .05) actor.route.shift()
    const facing = actor.route[0] || state.player
    const turn = Math.atan2(facing.x - actor.x, facing.z - actor.z) - actor.yaw
    actor.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 18)
    syncActorMesh(actor)
  }
  // A blocked approach still ends with a visible palm-up stop signal.
  const close = corner ? 0 : 1 - THREE.MathUtils.smoothstep(dist, 1.5, 2.25)
  const reach = Math.max(close, THREE.MathUtils.smoothstep(phaseT, 1, 1.25))
  animateOfficer(actor.mesh, { dt, distance, reach, reducedMotion: cam.reducedMotion })
}

function beginCatch(unit) {
  arrestingOfficer = unit.kind === 'foot' ? unit : dismount(unit)
  phase = 'catching'
  // The cars hold where they are from here: nothing they touch is being hit.
  for (const actor of active) if (actor.kind === 'vehicle') actor.mesh.userData.vx = actor.mesh.userData.vz = 0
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
  if (arrestingOfficer) showArrest(arrestingOfficer, dt)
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

/** Is a pursuing officer or patrol car close to this spot? Cheap enough to ask for every pedestrian, every frame. */
export function pursuerNear(x, z, r) {
  return groundUnitNear(active, x, z, r)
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
      canCatch: !!a.slot?.canCatch && !a.mesh.userData.knockdown,
      interceptRadius: a.slot?.interceptRadius ?? 0,
      post: a.post?.id || null,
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

/** True while catch freeze/fade owns the player. */
export function pursuitBlocksControl() {
  return phase === 'catching' || phase === 'fade-out' || phase === 'fade-in'
}

/** Debug/browser-smoke: pull active actors onto the player for contact tests. */
export function debugPullPursuersToPlayer() {
  for (const actor of active) {
    if (!actor.active || actor.leaving || actor.mesh.userData.knockdown) continue
    if (actor.slot?.canCatch && actor.kind === 'vehicle') {
      // Parked alongside, inside the intercept radius: on top of your car the
      // two bodies push apart end to end, out of reach.
      const yaw = state.player.yaw || 0, side = Math.min(2.5, (actor.slot.interceptRadius || 3) - 0.4)
      actor.x = state.player.x + Math.cos(yaw) * side
      actor.z = state.player.z - Math.sin(yaw) * side
      actor.yaw = yaw
    } else if (actor.slot?.canCatch) {
      const vehicle = player.vehicle?.mesh
      const yaw = state.player.yaw || 0
      const side = vehicle ? vehicle.userData.width * vehicle.scale.x / 2 + .42 : .86
      actor.x = state.player.x + Math.cos(yaw) * side
      actor.z = state.player.z - Math.sin(yaw) * side
      actor.yaw = yaw - Math.PI / 2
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
    damage: actor.damage || 0, ramming: !!actor.ramming, loose: actor.loose || 0,
  }))
}
