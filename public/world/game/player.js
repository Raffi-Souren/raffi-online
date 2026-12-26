/**
 * RAFFI WORLD — the player: walking, driving, and the swap between them.
 *
 * Movement is screen-relative and resolved through the camera's basis so the
 * stick always means the same thing regardless of which 90° snap the camera
 * is on. That is the whole reason `movementBasis()` exists.
 */

import * as THREE from 'three'
import { state, data, clamp, bus } from '../engine/state.js'
import { cam, movementBasis, getCameraMode } from '../engine/camera.js'
import { resolveCircle, slideCircle, clampToBounds, stepVehicle } from '../engine/physics.js'
import { actorCollisionBodies } from '../engine/actor-collisions.js'
import { makePed, animatePed } from '../gen/peds.js'
import { quickFlip, resetBoard, stepSkating } from './skating.js'
import { makeVehicle, animateVehicle } from '../gen/vehicles.js'
import { stopKey } from './mission-core.js'
import { isDialogueBlocking } from './dialogue.js'
import { createLocomotion, movementTuning, stepLocomotion } from './locomotion-core.js'
import { LOFT } from './loft-layout-core.js'
import { coastControls, exitMomentum } from './ride-exit-core.js'
import { createTraversal, finishTraversal, footStairs, nearLoft, prepareTraversal, standingSurface, traversalCollision } from './traversal-core.js'
import { canBump, planBump } from './bump-core.js'
import { bumpReaction, startScrap, temperament } from './scrap-core.js'
import { KNOCKDOWN, shouldKnockDown, startKnockdown, knockdownEnds } from './knockdown-core.js'
import { feelBump, feelCarImpact, feelProp } from './feel.js'
import { CAR_HIT, carHitsPeople, canRunOver, sweptCarContact, planCarNudge, carSidestep, planCarHit, carHitLine } from './car-hit-core.js'
import { streetTop } from '../engine/handling-core.js'
import { damagedHandling as handlingWhenDamaged, damagedControls } from './car-damage-core.js'
import { startDrive, openNitro, stepDriveBonus } from './drive-bonus-core.js'

// crashes.js listens in here once the city is up.
let onContact = () => {}
let holds = () => true
/** `solid` says whether a body stops a car at all (light-rides.js). */
export function setCarContact(listener, solid = () => true) { onContact = listener; holds = solid }

const WALK_SPEED = 2.8
const PLAYER_RADIUS = 0.45
/** People the player bumped, and when, so each reacts once per cooldown. */
const bumpedAt = new WeakMap()
/** People a car has hit, and when (car-hit-core). */
const hitAt = new WeakMap()
let carHits = 0

export const player = {
  // Visual offsets only. Story and mission anchors never move.
  sidesteps: new Map(),
  group: null,
  ped: null,
  marker: null,
  vehicle: null,
  nearbyVehicle: null,
  handoff: null,
  animState: 'idle',
  blockedTime: 0,
  /** Active board trick, including the speed the rider can carry out of the pop. */
  trick: null,
  grind: null,
  skateLanding: null,
  skatePose: null,
  skate: null,
  trickScore: 0,
  trickChain: 0,
  /** Clean distance in metres, per rail for this visit. */
  railBests: new Map(),
  lastLanding: -10,
  /**
   * Last committed turn direction (-1 | 0 | 1). Gives U-turns a stable spin:
   * at ~180° the shortest-arc sign is arbitrary, so we keep turning the way
   * we already were instead of flip-flopping ("haywire" taps).
   */
  steerBias: 0,
  /** On-foot momentum, facing and posture (game/locomotion-core.js). */
  loco: createLocomotion(0),
  traversal: createTraversal(),
  /** Seconds left of a bump stagger (reduced stride). */
  stagger: 0,
  /** Whether the last step slid along a wall (a brush slows the stride a touch). */
  wallContact: false,
  /** When the board last left a rail; a pop shortly after still counts (coyote time). */
  grindLeftAt: -Infinity,
}

function resetTraversal(disarm = false) {
  const traversal = createTraversal()
  traversal.disarm = disarm
  state.player.traversal = player.traversal = traversal
}

// A line that waits for NEXT suspends walking, but the rig, footsteps and
// camera still read the last step. Plant once, before the next render.
export function plantFeet() {
  if (state.mode !== 'foot') return
  const p = state.player
  player.loco = { ...createLocomotion(p.yaw), stride: player.loco.stride }
  p.vx = p.vz = p.speed = p.lean = p.pitch = p.runBlend = 0
  player.blockedTime = 0
  player.wallContact = false
  player.animState = 'idle'
  animatePed(player.ped, data.npcs, 'idle', 0, 0)
}

function stopForDialogue(open) {
  if (open && isDialogueBlocking()) plantFeet()
}

export function initPlayer(scene, materials, atlas) {
  resetTraversal()
  for (const ride of coasting) parkRide(ride)
  player.blockedTime = 0
  const ped = makePed(
    data.npcs,
    'commuter',
    'player',
    materials.actor,
    atlas,
    data.blocks.vertexLighting,
    {
      includeShadow: false,
      colors: {
        shirt: '#28d7d7',
        pants: '#5e67c8',
        cap: '#ff5ca8',
      },
    }
  )
  // Keep the player bright and readable in the open, while honoring scene
  // depth so walls and roofs correctly occlude the body.
  ped.scale.setScalar(1.18)
  ped.material = ped.material.clone()
  ped.material.depthTest = true
  ped.material.depthWrite = true
  ped.material.fog = true
  ped.renderOrder = 0
  const group = new THREE.Group()
  group.name = 'player'
  group.add(ped)

  group.position.set(state.player.x, 0, state.player.z)
  scene.add(group)

  // The ground locator follows the same depth rules: the minimap remains the
  // navigation aid while the player is legitimately behind a building.
  const marker = new THREE.Mesh(
    new THREE.RingGeometry(0.62, 0.82, 16),
    new THREE.MeshBasicMaterial({
      color: '#39E6FF',
      transparent: true,
      opacity: 0.72,
      depthTest: true,
      depthWrite: false,
      toneMapped: false,
    })
  )
  marker.name = 'player-locator'
  marker.rotation.x = -Math.PI / 2
  marker.renderOrder = 1
  marker.frustumCulled = false
  scene.add(marker)

  player.group = group
  player.ped = ped
  player.marker = marker
  bus.on('dialogue-state', stopForDialogue)
  syncPlayerVisual()
  return player
}

/** Spawns a drivable car near a position — used by the parking lots and missions. */
export function spawnVehicle(scene, materials, atlas, archetypeId, x, z, yaw, seed) {
  const archetype = data.vehicles.archetypes[archetypeId]
  if (!archetype) return null
  const mesh = makeVehicle(
    data.vehicles,
    archetypeId,
    seed,
    materials.actor,
    atlas,
    data.blocks.vertexLighting
  )
  if (!mesh) return null
  mesh.position.set(x, 0, z)
  mesh.rotation.y = yaw
  // A car with nobody in it can be shoved out of its spot.
  if ((archetype.kind || 'car') === 'car') mesh.userData.gives = true
  scene.add(mesh)
  return {
    mesh,
    archetypeId,
    label: archetype.label || archetypeId,
    x, z, yaw,
    y: 0,
    speed: 0,
    lateral: 0,
    angularVel: 0,
    slip: 0,
    damage: 0,
    handling: archetype.handling,
    kind: archetype.kind || 'car',
    collisionRadius: archetype.collisionRadius || archetype.handling?.collisionRadius || 1.7,
    riderVisible: !!archetype.riderVisible,
    riderHeight: archetype.riderHeight || 0,
    cameraHeight: archetype.cameraHeight || null,
    mapRadius: archetype.mapRadius || null,
    controls: archetype.controls || null,
    mountLine: archetype.mountLine || null,
    enterRadius: archetype.enterRadius || data.vehicles.player.enterRadius,
    exitOffset: archetype.exitOffset || data.vehicles.player.exitOffset,
    occupied: false,
  }
}

/** Nearest enterable car within the archetype's enter radius. */
export function findNearbyVehicle(vehicles, x, z) {
  const r = data.vehicles.player.enterRadius
  let best = null
  let bestD = Infinity
  for (const v of vehicles) {
    if (v.occupied) continue
    const d = (v.x - x) ** 2 + (v.z - z) ** 2
    const enterRadius = v.enterRadius || r
    if (d < enterRadius * enterRadius && d < bestD) { bestD = d; best = v }
  }
  return best
}

export function enterVehicle(v, handoff = null) {
  if (!v) return false
  player.handoff?.dispose()
  player.handoff = handoff
  if (v.coastingOut) parkRide(v)
  player.stagger = 0
  resetTraversal(true)
  player.blockedTime = 0
  v.occupied = true
  v.driven = true
  if (v.kind === 'car') Object.assign(v, startDrive(v.nitro))
  v.recoil = 0
  v.brakeHold = false
  v.brakePressure = 0
  player.vehicle = v
  if (v.kind === 'skateboard') resetBoard(player, v)
  state.mode = 'vehicle'
  state.player.vehicle = v.archetypeId
  state.player.mountCameraHeight = v.cameraHeight
  state.player.mountMapRadius = v.mapRadius
  player.group.visible = v.riderVisible
  syncRiderVisual(v)
  syncMarker(v.x, v.y, v.z, v.kind === 'car' || !v.kind ? 1.7 : 1.08)
  return true
}

export function tryKickflip() {
  return quickFlip(player)
}

export function isBoardTrickActive() {
  return !!(player.trick || player.grind || player.skateLanding)
}

/** How a car is moving over the ground, for whoever it runs into. */
export function setMotion(v) {
  const info = v.mesh?.userData
  if (!info) return
  const sin = Math.sin(v.yaw), cos = Math.cos(v.yaw), lateral = v.lateral || 0
  info.vx = sin * v.speed + cos * lateral
  info.vz = cos * v.speed - sin * lateral
}

// Unowned cars still rolling in the current scene. Fast travel, save
// restoration and scene changes must leave these parked where they were.
const coasting = new Set()

function parkRide(v) {
  coasting.delete(v)
  if (v.mesh?.userData) v.mesh.userData.vx = v.mesh.userData.vz = 0
  v.coastingOut = false
  v.coastSidesteps = null
  v.speed = v.lateral = v.angularVel = v.wheel = v.slip = 0
  v.steeringAngle = 0
  releasePedals(v)
}

// Carry velocity through the handoff, but let the next fixed tick compute
// fresh suspension loads from the unoccupied car's braking force.
function releasePedals(v) {
  v.pedal = v.longitudinalAccel = v.lateralAccel = 0
  v.brakePressure = 0
  v.brakeHold = false
}

export function exitVehicle(collisionWorld = null, deliberate = true) {
  const v = player.vehicle
  if (!v) return false
  if (isBoardTrickActive()) return false // finish the landing first
  player.handoff?.dispose()
  player.handoff = null
  const off = v.exitOffset || data.vehicles.player.exitOffset
  const sideX = Math.cos(v.yaw)
  const sideZ = -Math.sin(v.yaw)
  const candidates = [
    { x: v.x - sideX * off, z: v.z - sideZ * off },
    { x: v.x + sideX * off, z: v.z + sideZ * off },
  ]
  // The driver sits on local +X. Leave the other side for the engineer.
  if (v.mesh?.userData?.passengerDoor?.angle || v.mesh?.getObjectByName?.('escort-passenger')) candidates.reverse()
  let exit = { ...candidates[0], y: v.y || 0 }

  // Prefer the authored side, but use the opposite door when a wall or
  // another street actor crowds the exit.
  if (collisionWorld) {
    const bodies = actorCollisionBodies(player.group.parent?.children, v.x, v.z, player.group, 12, v.y)
    let bestCorrection = Infinity
    for (const candidate of candidates) {
      const resolved = resolveCircle(collisionWorld, candidate.x, candidate.z, PLAYER_RADIUS, 4, bodies)
      const bounded = clampToBounds(resolved.x, resolved.z, data.world.bounds, 6)
      const correction = (bounded.x - candidate.x) ** 2 + (bounded.z - candidate.z) ** 2
      if (correction < bestCorrection) {
        bestCorrection = correction
        exit = { x: bounded.x, z: bounded.z, y: resolved.y }
      }
    }
  }

  state.player.x = exit.x
  state.player.y = exit.y
  state.player.z = exit.z
  state.player.yaw = v.yaw
  const { coast, vx, vz, roll } = exitMomentum(v, deliberate)
  const velocity = { vx, vz, speed: Math.hypot(vx, vz) }
  Object.assign(state.player, velocity)
  player.loco = Object.assign(createLocomotion(v.yaw), velocity)
  v.occupied = false
  if (v.kind === 'car') Object.assign(v, startDrive(v.nitro))
  if (coast) {
    releasePedals(v)
    v.coastingOut = true
    coasting.add(v)
  } else parkRide(v)
  if (v.kind === 'scooter') {
    v.lean = v.mesh.rotation.z = 0
    animateVehicle(v.mesh, 0, 0, 0, false, v)
  }
  if (v.kind === 'skateboard') {
    // Warp or load during a flip must not strand a rotated deck midair.
    v.y = v.boardGround ?? v.y
    v.mesh?.position.set(v.x, v.y, v.z)
    v.mesh?.rotation.set(0, v.yaw, 0, 'YXZ')
    resetBoard(player, v)
  }
  if (v.mesh?.userData?.suspension) animateVehicle(v.mesh, 0, 0, 0, false, v)
  v.stuckFrames = 0
  v.recoil = 0
  player.vehicle = null
  player.sidesteps.clear()
  player.skatePose = null
  player.group.rotation.z = 0
  state.mode = 'foot'
  resetTraversal(true)
  player.stagger = player.traversal.roll = roll
  state.player.vehicle = null
  state.player.mountCameraHeight = null
  state.player.mountMapRadius = null
  player.group.visible = true
  syncPlayerVisual()
  return true
}

/** Moves the on-foot player safely between world-space interaction points. */
export function teleportPlayer(x, z, yaw = state.player.yaw) {
  // Reload/fast travel cancels transient air states before releasing ownership.
  player.trick = player.grind = player.skateLanding = player.skatePose = null
  if (player.vehicle) exitVehicle(null, false)
  for (const ride of coasting) parkRide(ride)
  player.stagger = 0
  resetTraversal(true)
  player.blockedTime = 0
  const p = state.player
  p.x = x
  p.z = z
  p.y = 0
  p.yaw = yaw
  p.vx = 0
  p.vz = 0
  p.speed = 0
  player.loco = createLocomotion(yaw)
  player.group.visible = true
  syncPlayerVisual()
}

export function restoreLoftSurface(surfaceId, x, z, yaw, route) {
  const surface = standingSurface(LOFT, surfaceId, x, z)
  if (!surface || !Number.isFinite(yaw)) return false
  teleportPlayer(x, z, yaw)
  state.player.y = surface.y
  const s = player.traversal
  s.surface = surfaceId
  s.groundY = surface.y
  s.route = surface.route || (['stairs', 'escape', 'pipe'].includes(route) ? route : null)
  syncPlayerVisual()
  return true
}

/**
 * One player step.
 * @param input  the shared input struct
 * @param world  CollisionWorld
 */
export function updatePlayer(dt, input, world, beatPhase, traffic = []) {
  if (state.mode === 'vehicle' && player.vehicle) {
    updateDriving(dt, input, world, beatPhase, traffic)
    return
  }
  updateWalking(dt, input, world, beatPhase)
}

/** Keeps the visible actor aligned after a debug/audit teleport. */
export function syncPlayerVisual() {
  if (!player.group) return
  const p = state.player
  player.group.position.set(p.x, p.y, p.z)
  player.group.rotation.y = p.yaw
  syncMarker(p.x, p.y, p.z, 1)
}

function syncMarker(x, y, z, scale) {
  if (!player.marker) return
  // The close camera and real contact shadows identify the actor. Preserve the
  // locator for distant optional views without a neon ring under every car.
  player.marker.visible = ['classic', 'birds'].includes(getCameraMode().id)
  player.marker.position.set(x, y + 0.045, z)
  player.marker.scale.setScalar(scale)
}

function updateWalking(dt, input, world, beatPhase) {
  const p = state.player
  // Walking uses camera screen axes in every view.
  const basis = movementBasis()

  const wantX = basis.rx * input.move.x + basis.fx * input.move.y
  const wantZ = basis.rz * input.move.x + basis.fz * input.move.y
  const mag = Math.hypot(wantX, wantZ)
  const tuning = movementTuning(data.movement)

  // Momentum and facing come from the locomotion core. Anything that moved the
  // player since the last step (teleport, dismount, a shove) is picked up here.
  const loco = player.loco
  loco.vx = p.vx
  loco.vz = p.vz
  loco.yaw = p.yaw
  player.stagger = Math.max(0, player.stagger - dt)
  // Throwing a jab plants the feet (game/street-combat.js): the stick only
  // shuffles, there is no sprint, and the body squares up to the target.
  const tumbling = player.traversal.roll > 0
  if (tumbling) player.traversal.roll = player.traversal.roll <= dt + 1e-9 ? 0 : player.traversal.roll - dt
  const rooted = (p.rootedUntil ?? -Infinity) > state.time
  const yawBefore = loco.yaw
  const stair = player.traversal.stair
  const run = !!input.run && !p.sprintLocked && !rooted
  // Take shorter steps on a flight. Keep full lateral motion across the
  // landing and preserve the momentum of a deliberate jump.
  const launch = input.jumpPressed || (input.jump && !player.traversal.jumpHeld)
  const climb = stair && !launch ? wantX * stair.sin - wantZ * stair.cos : 0
  let pace = 1 - Math.min(1, Math.abs(climb)) * (climb > 0 ? .32 : .22)
  if (run && climb) {
    // Limit full strides by treads per second, including diagonal runs.
    // The short Blue Loft steps would otherwise demand 13 footfalls/s.
    const cadence = climb > 0 ? 6.75 : 7.5
    pace = Math.min(pace, cadence * stair.run / (Math.abs(climb) * tuning.runSpeed))
  }
  stepLocomotion(loco, {
    x: mag > 0.001 ? wantX / mag : 0,
    z: mag > 0.001 ? wantZ / mag : 0,
    magnitude: tumbling ? 0 : mag * pace,
    run,
    scale: (player.stagger > 0 ? 0.5 : 1) * (player.wallContact ? tuning.wallBrush : 1) * (rooted ? 0.12 : 1),
  }, dt, tuning)
  if (rooted && Number.isFinite(p.faceYaw)) {
    // The target, not the stick, sets the facing while the jab is out.
    loco.yaw = yawBefore + Math.atan2(Math.sin(p.faceYaw - yawBefore), Math.cos(p.faceYaw - yawBefore)) * (1 - Math.exp(-22 * dt))
    loco.yawRate = 0
  }
  p.vx = loco.vx
  p.vz = loco.vz

  const startX = p.x, startZ = p.z
  const traversal = player.traversal
  if (!input.jump || input.jumpPressed) traversal.disarm = false
  const enabled = !state.interior && !tumbling && !rooted && !traversal.disarm
  const layout = nearLoft(LOFT, p) ? LOFT : null
  const command = {
    x: wantX, z: wantZ, jump: enabled && input.jump,
    jumpPressed: enabled && input.jumpPressed, slide: enabled && (input.slide || input.slidePressed),
  }
  p.yaw = loco.yaw
  const bodies = actorCollisionBodies(player.group.parent?.children, p.x, p.z, player.group, 12, p.y)
  prepareTraversal(traversal, p, command, dt, layout, world, bodies, data.world.bounds)
  loco.yaw = p.yaw
  const approachX = p.vx, approachZ = p.vz
  const solids = traversalCollision(world, layout, p, traversal, bodies)
  const res = slideCircle(solids, p.x, p.z, p.vx * dt, p.vz * dt, PLAYER_RADIUS, bodies)
  let wall = false
  for (const contact of res.touched) {
    // Keep only the velocity that runs along each surface.
    const into = p.vx * contact.x + p.vz * contact.z
    if (into < 0) { p.vx -= contact.x * into; p.vz -= contact.z * into }
    const closing = -(approachX * contact.x + approachZ * contact.z)
    const collider = contact.collider
    if (collider.tag === 'pedestrian') bumpPedestrian(collider.source, contact, closing)
    else if (collider.tag !== 'vehicle') {
      wall = true
      feelProp(collider, contact.x, contact.z, closing)
    }
  }
  player.wallContact = wall
  const bounded = clampToBounds(res.x, res.z, data.world.bounds, 6)
  p.x = bounded.x
  p.z = bounded.z
  finishTraversal(traversal, p, command, dt, layout, res.y, tuning, startX, startZ)
  footStairs(traversal, p, world, layout)

  p.speed = dt > 0 ? Math.hypot(p.x - startX, p.z - startZ) / dt : 0
  player.blockedTime = mag > 0.1 && res.hit && p.speed < 0.25
    ? player.blockedTime + dt
    : 0
  // Facing turns on the core's spring; it never snaps to a new heading.
  p.lean = loco.lean
  p.pitch = loco.pitch
  p.stride = loco.stride
  p.runBlend = loco.runBlend

  syncPlayerVisual()

  const st = p.speed < 0.25 ? 'idle' : p.speed > WALK_SPEED + 0.5 ? 'run' : 'walk'
  player.animState = st
  animatePed(player.ped, data.npcs, st, dt, p.speed, beatPhase)
}

/**
 * Walking into someone: they turn, step aside or stumble by how fast you were
 * going, and push back a little. A run, more often a sprint, can put them on
 * the ground for a beat (knockdown-core); still an accident, so never Heat.
 */
function bumpPedestrian(mesh, contact, closing) {
  if (!mesh?.userData || mesh.userData.patrolOfficer || mesh.userData.knockdown) return
  const now = state.time
  if (!canBump(bumpedAt.get(mesh), now)) return
  const plan = planBump(closing, contact, now)
  if (!plan) return
  bumpedAt.set(mesh, now)
  plan.fromX = state.player.x
  plan.fromZ = state.player.z
  mesh.userData.bump = plan
  // Bigger bumps reuse the street reaction: a spine flinch, and for a sprint a
  // short wary retreat. Neither touches Heat, unlike a deliberate jab.
  // Some people won't let it go (scrap-core): a tough one squares up instead
  // of backing off, a mouthy one has a word.
  const who = mesh.userData.npcId || mesh.uuid
  const temper = temperament(who)
  // Story characters keep their spot; a scrap needs the pedestrian sim behind it.
  const reaction = mesh.userData.scrap || mesh.userData.storyCharacter ? 'flinch' : bumpReaction(temper, { tier: plan.tier })
  if (reaction === 'square') {
    mesh.userData.scrap = startScrap(now, 'bump')
    mesh.userData.streetReaction = { start: now, until: now, x: plan.fromX, z: plan.fromZ, strength: plan.tier }
    bus.emit('scrap', { event: 'start', id: who, by: 'bump' })
  } else if (!mesh.userData.knockdown && shouldKnockDown({ by: 'bump', tier: plan.tier, temper, id: who, salt: Math.floor(now * 10), story: !!mesh.userData.storyCharacter || !!mesh.userData.scrap })) {
    // Shoved off their feet: down, a beat on the pavement, up, and wary after.
    mesh.userData.knockdown = startKnockdown(now, mesh.position.x, mesh.position.z, plan.fromX, plan.fromZ)
    // An accident: once they are back up they carry on (a jab leaves them wary instead).
    mesh.userData.streetReaction = { start: now, until: knockdownEnds(mesh.userData.knockdown), x: plan.fromX, z: plan.fromZ, strength: 3 }
    bus.emit('knockdown', { id: who, by: 'bump', heat: KNOCKDOWN.heat.shove })
  } else {
    if (plan.tier >= 2) mesh.userData.streetReaction = { start: now, until: plan.startleUntil, x: plan.fromX, z: plan.fromZ, strength: plan.tier }
    if (reaction === 'shout' && (plan.tier >= 2 || temper === 'tough')) bus.emit('scrap', { event: 'shout', id: who })
  }
  const p = state.player
  const keep = 1 - plan.playerSlow
  p.vx = p.vx * keep + contact.x * plan.playerKick
  p.vz = p.vz * keep + contact.z * plan.playerKick
  player.stagger = Math.max(player.stagger, plan.stagger)
  feelBump(plan, closing)
}

/** NPCs and mission actors move after the player; settle their final contacts before rendering. */
export function settlePlayerContacts(world) {
  if (state.mode !== 'foot' || !player.group) return
  const p = state.player
  const bodies = actorCollisionBodies(player.group.parent?.children, p.x, p.z, player.group, 12, p.y)
  const solids = traversalCollision(world, nearLoft(LOFT, p) ? LOFT : null, p, player.traversal, bodies)
  const resolved = resolveCircle(solids, p.x, p.z, PLAYER_RADIUS, 4, bodies)
  const bounded = clampToBounds(resolved.x, resolved.z, data.world.bounds, 6)
  p.x = bounded.x
  p.z = bounded.z
  syncPlayerVisual()
}

function updateDriving(dt, input, world, beatPhase = 0, traffic) {
  const v = player.vehicle
  if (v.kind === 'skateboard') {
    const nearby = actorCollisionBodies(player.group.parent?.children, v.x, v.z, v.mesh, 18, v.y || 0)
    stepSkating(player, world, nearby, input, dt)
    const sin = Math.sin(v.yaw), cos = Math.cos(v.yaw)
    Object.assign(state.player, {
      x: v.x, y: v.y, z: v.z, yaw: v.yaw, speed: Math.abs(v.speed),
      vx: sin * v.speed + cos * v.lateral, vz: cos * v.speed - sin * v.lateral,
    })
    if (!v.boardAirborne && !v.grinding) animateVehicle(v.mesh, dt, v.speed, 0, false, v)
    syncRiderVisual(v)
    if (v.riderVisible && player.ped) animatePed(player.ped, data.npcs, 'skate', dt, Math.abs(v.speed), beatPhase, player.skatePose)
    syncMarker(v.x, v.y, v.z, 1.08)
    return
  }
  const microRide = v.kind === 'scooter'

  // Steering belongs to the ride in every view, as in a real car: D turns the
  // nose to the driver's right whichever way the car faces on screen, and
  // backing up with D swings the tail to the right. No camera changes what a
  // key means. (Classic, Street 3D and Bird's Eye used to aim at a screen
  // direction while W/S stayed gas and brake, so the same key steered
  // opposite ways as the car came about.) In this engine a rising yaw turns
  // the nose left, hence the sign.
  // No dead zone here: keys are 0 or full, and the touch stick has its own
  // (a second one swallowed the first quarter of thumb travel on a phone).
  const steer = clamp(-(input.drive?.x ?? input.move.x), -1, 1)

  const ctl = {
    throttle: input.throttle,
    brake: input.brake,
    serviceBrake: !microRide,
    steer,
    handbrake: input.handbrake,
  }

  // A held pedal starts taking up drive during the final 120 ms of the
  // slide into the seat, once the other driver is clear. E always cancels.
  if (player.handoff && state.time < player.handoff.controlsAt - (ctl.throttle > 0 ? .12 : 0)) {
    ctl.throttle = ctl.steer = ctl.brake = 0
    ctl.handbrake = true
  }
  // The gas pedal, for anything that listens to the car (a wrecked engine coughing).
  v.pedal = ctl.throttle
  // And which way it is being pressed, for a car leaning on another (crashes).
  v.push = ctl.throttle - ctl.brake
  const { car, people, bodies, incoming } = vehicleContacts(v)
  const handling = car ? damagedHandling(v) : v.handling
  const pedals = car ? damagedControls(ctl, handling) : ctl
  if (car) v.boosting = openNitro(v, pedals, input.boost)
  stepVehicle(v, handling, pedals, dt, world, bodies)
  if (incoming) resolvePedestrians(v, incoming, people, dt)
  else player.sidesteps.clear()
  if (car) strikeProp(v)
  feelCarImpact(v.lastImpact || 0, v)
  if (car) onContact(v, dt)
  const bounded = clampToBounds(v.x, v.z, data.world.bounds, 6)
  if (car) {
    const clipped = v.x !== bounded.x || v.z !== bounded.z
    Object.assign(v, stepDriveBonus(v, traffic, state.time, dt, clipped || v.lastPersonAt === state.time))
    if (v.nearMiss) {
      bus.emit('sfx', { id: 'close-pass', pan: -.8 * v.nearMiss })
      bus.emit('toast', 'NEAR MISS · +NOS')
    } else if (v.driftExit) bus.emit('toast', 'CLEAN DRIFT · +NOS')
  }
  v.x = bounded.x
  v.z = bounded.z
  v.mesh.position.set(v.x, v.y, v.z)
  v.mesh.rotation.set(v.groundPitch || 0, v.yaw, car ? v.groundRoll || 0 : v.lean || 0, 'YXZ')
  animateVehicle(v.mesh, dt, v.speed, Number.isFinite(v.wheel) ? v.wheel : steer, ctl.brake > 0.05, v)

  const p = state.player
  p.x = v.x
  p.z = v.z
  p.y = v.y
  p.yaw = v.yaw
  p.speed = Math.abs(v.speed)
  p.vx = Math.sin(v.yaw) * v.speed
  p.vz = Math.cos(v.yaw) * v.speed
  setMotion(v)

  if (v.riderVisible) {
    syncRiderVisual(v)
    animatePed(
      player.ped,
      data.npcs,
      'idle',
      dt,
      Math.abs(v.speed) * 0.22,
      beatPhase
    )
  }
  syncMarker(v.x, v.y, v.z, v.kind === 'car' || !v.kind ? 1.7 : 1.08)
}

/**
 * A beaten car pulls less and gives out lower (car-damage-core); a wrecked one
 * goes nowhere. Past what the engine can manage it coasts, so it never stops
 * dead. Kept per damage level and per pulling-or-coasting, so a drive does not
 * build a fresh handling object every frame.
 */
function damagedHandling(v) {
  const damage = v.damage || 0
  if (!(damage > 0)) return v.handling
  // Compare the engine cut-off in the same gearing the race is using.
  const speed = v.raceProtection ? v.speed * v.handling.topSpeed / streetTop(v.handling.topSpeed) : v.speed
  const handling = handlingWhenDamaged(v.handling, damage, speed)
  const cache = v.damagedHandling?.damage === damage ? v.damagedHandling : (v.damagedHandling = { damage })
  const key = handling.accel === 0 ? 'coasting' : 'pulling'
  return cache[key] || (cache[key] = handling)
}

function strikeProp(v) {
  if (v.lastCollider && v.lastImpact > .8) {
    feelProp(v.lastCollider, v.lastNormalX, v.lastNormalZ, v.lastImpact * 1.6, true)
  }
}

function vehicleContacts(v) {
  const nearby = actorCollisionBodies(player.group.parent?.children, v.x, v.z, v.mesh, 18, v.y || 0)
  // A person is a swept contact at every speed. Feeding even a slow
  // pedestrian into either the chassis circle or the bumper solver makes
  // it impossible to accelerate away from a standing start.
  const car = v.kind !== 'skateboard' && v.kind !== 'scooter'
  const people = []
  const bodies = car ? nearby.filter(body => {
    if (body.tag !== 'pedestrian') return holds(body)
    const actor = body.source.userData
    // Only live human actors react. Leave animals and inert rig colliders
    // (no resident, mission or patrol controller) in the solid pass.
    if (actor.rig !== 'biped' || !(actor.npcId || actor.patrolOfficer)) return true
    people.push(body)
    return false
  }) : nearby
  // Keep the incoming momentum, but sweep only to the actual end of the
  // step. A car stopping at a wall can't hit someone behind it.
  const incoming = people.length ? {
    x: v.x, z: v.z, yaw: v.yaw, speed: v.speed, lateral: v.lateral,
    halfWidth: (v.mesh.userData.width || 1.9) * v.mesh.scale.x / 2,
    halfLength: (v.mesh.userData.length || 4.4) * v.mesh.scale.z / 2,
  } : null
  return { car, people, bodies, incoming }
}

/** Same hull, tyre, pedestrian and brake simulation as a driven car. Runs
 * only on fixed ticks. A warp, arrest or immediate re-entry parks instead. */
export function updateCoastingCars(dt, world) {
  for (const v of coasting) {
    if (v.occupied || !v.mesh.parent) { parkRide(v); continue }
    const before = v.speed
    const { people, bodies, incoming } = vehicleContacts(v)
    stepVehicle(v, v.handling, coastControls(before), dt, world, bodies)
    strikeProp(v)
    if (incoming) resolvePedestrians(v, incoming, people, dt, v.coastSidesteps ??= new Map())
    else v.coastSidesteps?.clear()
    const bounded = clampToBounds(v.x, v.z, data.world.bounds, 6)
    if (before * v.speed <= 0 || Math.abs(v.speed) < .05 || bounded.x !== v.x || bounded.z !== v.z) {
      parkRide(v)
      v.x = bounded.x
      v.z = bounded.z
    }
    if (v.kind === 'car') onContact(v, dt)
    setMotion(v)
    v.mesh.position.set(v.x, v.y, v.z)
    v.mesh.rotation.set(v.groundPitch || 0, v.yaw, v.groundRoll || 0, 'YXZ')
    animateVehicle(v.mesh, dt, v.speed, v.wheel, v.coastingOut, v)
  }
}

function resolvePedestrians(v, car, people, dt, sidesteps = player.sidesteps) {
  const now = state.time
  const fast = carHitsPeople(car.speed, car.lateral)
  for (const mesh of sidesteps.keys()) {
    if (!people.some(body => body.source === mesh)) sidesteps.delete(mesh)
  }
  for (const body of people) {
    const mesh = body.source
    if (!canRunOver(mesh.userData)) {
      const step = carSidestep(car, body, sidesteps.get(mesh), dt)
      if (step) sidesteps.set(mesh, step)
      else sidesteps.delete(mesh)
      continue
    }
    sidesteps.delete(mesh)
    // Someone already on the pavement is driven past, not hit again.
    if (mesh.userData.knockdown && now < knockdownEnds(mesh.userData.knockdown)) continue
    if (!canBump(hitAt.get(mesh), now, CAR_HIT.cooldown)) continue
    if (!sweptCarContact(car, v, body)) continue
    // A gentle first contact owns this pass, even if the car crosses the
    // knockdown threshold while the resident is still stepping clear.
    v.lastPersonAt = now
    hitAt.set(mesh, now)
    bumpedAt.set(mesh, now)
    if (!fast) {
      const plan = planCarNudge(car, body, now)
      mesh.userData.bump = plan
      mesh.userData.streetReaction = { start: now, until: plan.startleUntil, x: car.x, z: car.z, strength: 2 }
      v.speed *= 1 - plan.playerSlow
      v.lateral *= 1 - plan.playerSlow
      feelBump(plan, Math.hypot(car.speed, car.lateral))
      continue
    }
    const hit = planCarHit(car, body, now)
    mesh.userData.bump = hit.bump
    mesh.userData.knockdown = {
      ...startKnockdown(now, body.x, body.z, hit.fromX, hit.fromZ),
      lift: cam.reducedMotion ? 0 : hit.lift, side: hit.side, vehicleId: v.mesh.uuid,
    }
    // Back up and they keep well clear of you.
    mesh.userData.streetReaction = { start: now, until: knockdownEnds(mesh.userData.knockdown) + 3, x: v.x, z: v.z, strength: 3 }
    v.speed *= 1 - hit.slow
    v.lateral *= 1 - hit.slow
    carHits++
    const who = mesh.userData.npcId || mesh.uuid
    bus.emit('sfx', 'car-hit')
    const officer = mesh.userData.patrolOfficer
    bus.emit('knockdown', {
      id: who, by: 'car', heat: hit.heat,
      label: officer ? 'PATROL' : 'PASSER-BY',
      line: officer ? 'Dispatch, I need another unit!' : carHitLine(who, carHits),
    })
  }
}

/** Smokes: how many people cars have knocked down this session. */
export function carHitCount() {
  return carHits
}

function syncRiderVisual(v) {
  if (!v?.riderVisible || !player.group) return
  // Board rotates independently; the rider keeps a balanced upright frame.
  player.group.position.set(v.x, (v.y || 0) + (v.riderHeight || 0), v.z)
  player.group.rotation.order = 'YXZ'
  player.group.rotation.y = v.yaw + (player.skatePose?.yaw || 0) * (1 - (player.skatePose?.spill || 0))
  // Lean the rider, keeping the board flat on the rail.
  const switched = v.kind === 'skateboard' && player.skate.switch
  const lean = v.grinding || v.boardAirborne || player.skateLanding ? 0 : (v.lean || 0) * (switched ? -1 : 1)
  player.group.rotation.z = lean + (player.skatePose?.balance || 0) * .15
  player.group.rotation.x = 0
}

/** A movement hint never changes the context button's action or hides an available interaction. */
export function movementPrompt(action) {
  if (action?.kind !== 'none' || state.mode !== 'foot' || player.blockedTime < 0.55) return action
  return { kind: 'movement-hint', key: 'WASD', prompt: 'PATH BLOCKED · MOVE AROUND' }
}

/** What the context button should say right now. */
export function contextAction(vehicles, extraActions = []) {
  if (state.mode === 'vehicle') {
    const microRide = player.vehicle?.kind === 'scooter'
    return {
      label: 'EXIT',
      prompt: 'EXIT ' + (player.vehicle?.label || 'RIDE').toUpperCase(),
      kind: 'exit',
      key: microRide ? 'SPACE / E' : 'E',
    }
  }
  const px = state.player.x
  const pz = state.player.z
  let best = null
  let bestD = Infinity

  for (const v of vehicles) {
    if (v.occupied) continue
    const d = (v.x - px) ** 2 + (v.z - pz) ** 2
    const radius = v.enterRadius || data.vehicles.player.enterRadius
    if (d <= radius * radius && d < bestD) {
      bestD = d
      best = {
        label: v.controls?.enter || (v.riderVisible ? 'RIDE' : 'ENTER'),
        prompt: (v.controls?.enter || (v.riderVisible ? 'RIDE' : 'ENTER')) + ' ' + v.label.toUpperCase(),
        kind: 'enter',
        target: v,
      }
    }
  }

  const ride = best
  const { active, data: job, collectedIndexes } = state.mission
  const horn = active === 'crate-dig' && extraActions.length
    ? job?.objectives.find(o => o.kind === 'collect')?.points.findIndex(p => p.who?.id === 'lonnie')
    : -1
  for (const action of extraActions.filter(Boolean)) {
    const dx = action.x - px
    const dz = action.z - pz
    const d = dx * dx + dz * dz
    if (!(d <= action.radius * action.radius)) continue
    // Lonnie stands behind the horn marker. Finish the reply before riding
    // off, then let a ride outrank his chat for the rest of this run.
    if (horn >= 0) {
      if (action.kind === 'work' && action.target === stopKey('collect', horn)) {
        best = action
        break
      }
      if (ride && action.kind === 'regular' && action.target === 'lonnie' && collectedIndexes?.includes(horn)) continue
    }
    if (d < bestD) {
      bestD = d
      best = action
    }
  }

  player.nearbyVehicle = best?.kind === 'enter' ? best.target : null
  if (best) return best
  return { label: '—', kind: 'none' }
}
