/**
 * RAFFI WORLD — the player: walking, driving, and the swap between them.
 *
 * Movement is screen-relative and resolved through the camera's basis so the
 * stick always means the same thing regardless of which 90° snap the camera
 * is on. That is the whole reason `movementBasis()` exists.
 */

import * as THREE from 'three'
import { state, data, clamp, bus, device } from '../engine/state.js'
import { cam, movementBasis, getCameraMode } from '../engine/camera.js'
import { resolveCircle, slideCircle, clampToBounds, stepVehicle } from '../engine/physics.js'
import { actorCollisionBodies } from '../engine/actor-collisions.js'
import { makePed, animatePed } from '../gen/peds.js'
import { stepKickflip, recoverBoard, catchGrind, stepGrind, grindPoints } from './skate-core.js'
import { bankTrick } from './life.js'
import { makeVehicle, animateVehicle } from '../gen/vehicles.js'
import { createLocomotion, movementTuning, stepLocomotion, withinCoyote } from './locomotion-core.js'
import { LOFT } from './loft-layout-core.js'
import { createTraversal, finishTraversal, footStairs, nearLoft, prepareTraversal, standingSurface, traversalCollision } from './traversal-core.js'
import { canBump, planBump } from './bump-core.js'
import { bumpReaction, startScrap, temperament } from './scrap-core.js'
import { KNOCKDOWN, shouldKnockDown, startKnockdown, knockdownEnds } from './knockdown-core.js'
import { feelBump, feelCarImpact, feelProp } from './feel.js'
import { CAR_HIT, carHitsPeople, canRunOver, sweptCarContact, planCarNudge, carSidestep, planCarHit, carHitLine } from './car-hit-core.js'
import { damagedHandling as handlingWhenDamaged, damagedControls } from './car-damage-core.js'
import { startDrive, openNitro, stepDriveBonus } from './drive-bonus-core.js'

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

const KICKFLIP = {
  name: 'kickflip',
  duration: 0.92,
  hop: 0.57,
  boost: 0.8,
  minSpeed: 1.2,
}

function resetTraversal(disarm = false) {
  const traversal = createTraversal()
  traversal.disarm = disarm
  state.player.traversal = player.traversal = traversal
}

export function initPlayer(scene, materials, atlas) {
  resetTraversal()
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
  resetTraversal(true)
  player.blockedTime = 0
  v.occupied = true
  v.driven = true
  if (v.kind === 'car') Object.assign(v, startDrive(v.nitro))
  v.recoil = 0
  v.brakeHold = false
  v.brakePressure = 0
  player.vehicle = v
  state.mode = 'vehicle'
  state.player.vehicle = v.archetypeId
  state.player.mountCameraHeight = v.cameraHeight
  state.player.mountMapRadius = v.mapRadius
  player.group.visible = v.riderVisible
  syncRiderVisual(v)
  syncMarker(v.x, v.y, v.z, v.kind === 'car' || !v.kind ? 1.7 : 1.08)
  return true
}

/**
 * Start a skateboard kickflip if moving and not already tricking.
 * @returns {boolean} whether the trick began
 */
export function tryKickflip() {
  const v = player.vehicle
  if (!v || v.kind !== 'skateboard') return false
  if (player.grind) { finishGrind(grindPoints(player.grind)); return true }
  // Coyote time: a pop just after rolling off the end of a rail still lands the
  // trick, even though the landing from the rail has begun.
  const offRail = player.skateLanding?.fromRail && withinCoyote(player.grindLeftAt, state.time, movementTuning(data.movement).coyoteMs)
  if (player.trick || (player.skateLanding && !offRail)) return false
  if (Math.abs(v.speed) < KICKFLIP.minSpeed) return false
  if (offRail) player.skateLanding = null

  player.trick = {
    name: KICKFLIP.name,
    t: 0,
    duration: KICKFLIP.duration,
    hop: KICKFLIP.hop,
    boost: KICKFLIP.boost,
    rollSpeed: Math.abs(v.speed),
  }
  // Pop forward a bit mid-trick energy.
  v.speed = Math.sign(v.speed || 1) * Math.min(
    Math.abs(v.speed) + KICKFLIP.boost * 0.35,
    (v.handling?.topSpeed || 12) * 1.15
  )
  bus.emit('toast', 'KICKFLIP…')
  return true
}

export function isBoardTrickActive() {
  return !!(player.trick || player.grind || player.skateLanding)
}

export function exitVehicle(collisionWorld = null) {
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
  state.player.vx = 0
  state.player.vz = 0
  state.player.speed = 0
  v.occupied = false
  if (v.kind === 'car') Object.assign(v, startDrive(v.nitro))
  v.speed = 0
  v.lateral = 0
  v.angularVel = 0
  v.wheel = 0
  v.brakeHold = false
  v.brakePressure = 0
  v.steeringAngle = 0
  v.longitudinalAccel = 0
  v.lateralAccel = 0
  if (v.kind === 'scooter') {
    v.lean = v.mesh.rotation.z = 0
    animateVehicle(v.mesh, 0, 0, 0, false, v)
  }
  if (v.kind === 'skateboard') {
    // Warp or load during a flip must not strand a rotated deck midair.
    v.y = v.boardGround ?? v.y
    v.mesh?.position.set(v.x, v.y, v.z)
    v.mesh?.rotation.set(0, v.yaw, 0, 'YXZ')
    player.trickChain = 0
    player.lastLanding = -Infinity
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
  if (player.vehicle) exitVehicle()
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
    magnitude: mag * pace,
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
  const enabled = !state.interior && !rooted && !traversal.disarm
  const layout = nearLoft(LOFT, p) ? LOFT : null
  const command = {
    x: wantX, z: wantZ, jump: enabled && input.jump,
    jumpPressed: enabled && input.jumpPressed, slide: enabled && (input.slide || input.slidePressed),
  }
  p.yaw = loco.yaw
  prepareTraversal(traversal, p, command, dt, layout)
  loco.yaw = p.yaw
  const approachX = p.vx, approachZ = p.vz
  const bodies = actorCollisionBodies(player.group.parent?.children, p.x, p.z, player.group, 12, p.y)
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
  if (player.grind) {
    const ride=stepGrind(player.grind,dt,input.move.x,input.brake)
    v.x=ride.x;v.z=ride.z;v.y=ride.height;v.yaw=ride.yaw;v.speed=player.grind.speed
    player.skatePose={crouch:.16,balance:player.grind.balance,riderHop:0,boardHop:0}
    v.mesh.position.set(v.x,v.y,v.z);v.mesh.rotation.set(0,v.yaw,0,'YXZ')
    Object.assign(state.player,{x:v.x,y:v.y,z:v.z,yaw:v.yaw,speed:v.speed,vx:Math.sin(v.yaw)*v.speed,vz:Math.cos(v.yaw)*v.speed})
    syncRiderVisual(v);syncMarker(v.x,v.y,v.z,1)
    if (ride.done) finishGrind(ride.points)
    else cueGrind(player.grind, input.padActive)
    return
  }
  const inputMag = Math.hypot(input.move.x, input.move.y)
  const microRide = v.kind === 'skateboard' || v.kind === 'scooter'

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

  // Only a board kicks off on a sideways push. A scooter can steer at
  // rest without a sideways stick or a held A/D key also opening the motor.
  const tricking = !!player.trick
  const recovering = player.skateLanding && !player.skateLanding.fromRail
  const flying = !!player.trick?.air && !player.trick.contact
  const aimThrottle = v.kind === 'skateboard' && input.brake < 0.05 && inputMag > 0.15 ? inputMag : 0
  const ctl = {
    throttle: Math.max(input.throttle, aimThrottle),
    brake: input.brake,
    serviceBrake: !microRide,
    steer,
    handbrake: input.handbrake,
    boardAirborne: flying,
  }
  if (tricking || recovering) {
    // The pop helps clear the rail, but only a real push before takeoff
    // can add speed to the rollout. Chaining FLIP alone must not accelerate.
    const pushing = tricking && !player.trick.air && v.speed > 0
    if (pushing) player.trick.rollSpeed += input.throttle * v.handling.accel * dt
    ctl.throttle = pushing ? Math.max(input.throttle, clamp((v.speed - 2) * .3, 0, .55)) : 0
    ctl.brake = 0
    ctl.handbrake = false
    ctl.steer = pushing ? steer * .35 : 0
  }

  // A held pedal starts taking up drive during the final 120 ms of the
  // slide into the seat, once the other driver is clear. E always cancels.
  if (player.handoff && state.time < player.handoff.controlsAt - (ctl.throttle > 0 ? .12 : 0)) {
    ctl.throttle = ctl.steer = ctl.brake = 0
    ctl.handbrake = true
  }
  // The gas pedal, for anything that listens to the car (a wrecked engine coughing).
  v.pedal = ctl.throttle
  const nearby = actorCollisionBodies(player.group.parent?.children, v.x, v.z, v.mesh, 18, v.y || 0)
  // A person is a swept contact at every speed. Feeding even a slow
  // pedestrian into either the chassis circle or the bumper solver makes
  // it impossible to accelerate away from a standing start.
  const car = v.kind !== 'skateboard' && v.kind !== 'scooter'
  const people = []
  const bodies = car ? nearby.filter(body => {
    if (body.tag !== 'pedestrian') return true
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
  const ridingAir = v.kind === 'skateboard' && ((tricking && !player.trick.contact) || player.skateLanding?.fromRail)
  const contactWorld=ridingAir?{query:(x,z,r,out)=>world.query(x,z,r,out).filter(c=>c.tag!=='skate-rail')}:world
  const handling = car ? damagedHandling(v) : v.handling
  const pedals = car ? damagedControls(ctl, handling) : ctl
  if (car) v.boosting = openNitro(v, pedals, input.boost)
  stepVehicle(v, handling, pedals, dt, contactWorld, bodies)
  if (incoming) resolvePedestrians(v, incoming, people, dt)
  else player.sidesteps.clear()
  if (car && v.lastCollider && v.lastImpact > .8) {
    feelProp(v.lastCollider, v.lastNormalX, v.lastNormalZ, v.lastImpact * 1.6, true)
  }
  if (v.kind !== 'skateboard') feelCarImpact(v.lastImpact || 0, v)
  const groundHeight = v.y || 0
  if (v.kind === 'skateboard') v.boardGround = groundHeight

  const bounded = clampToBounds(v.x, v.z, data.world.bounds, 6)
  if (tricking && dt > 0 && (bounded.x !== v.x || bounded.z !== v.z)) {
    // The map edge has no collider. Count the blocked speed as an impact
    // so a board pressed against it can't collect points without moving.
    v.lastImpact = Math.max(v.lastImpact, Math.hypot(v.x - bounded.x, v.z - bounded.z) / dt)
  }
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

  // Base pose, then trick overlay (kickflip = full spin about the long axis).
  let hop = 0
  let flip = 0
  if (player.trick) {
    const pose = stepKickflip(player.trick, v, steer, groundHeight, dt)
    player.skatePose = pose
    hop = pose.boardHop
    flip = pose.flip
    const grind=catchGrind(v,player.trick,data.world.skatePark?.rails)
    if (grind) {
      player.grind = grind
      v.angularVel = v.lateral = 0
      player.trick = null
      const best = player.railBests.get(grind.rail.id)
      bus.emit('toast', `50–50 · ${best ? `BEAT ${best.toFixed(1)} M` : '2 M TO SCORE'} · STEER TO BALANCE`)
      return
    }
    if (pose.rollSpeed != null) v.speed = pose.rollSpeed
    if (pose.result) {
      if (pose.result.grade === 'clean') {
        player.trickChain = state.time - player.lastLanding < 3 ? Math.min(5, player.trickChain + 1) : 1
        player.lastLanding = state.time
        const points = 100 * player.trickChain
        scoreLanding(points, `KICKFLIP LANDED · +${points} · CHAIN ${player.trickChain}`)
      } else {
        const bail = pose.result.grade === 'bail'
        player.trickChain = 0
        player.skateLanding = { time: 0, bail, angle: pose.yaw, sign: Math.sign(pose.yaw || steer || 1) }
        v.speed *= bail ? .08 : .65
        v.angularVel = v.lateral = 0
        bus.emit('toast', `ROUGH LANDING · ${pose.result.reason}`)
      }
      player.trick = null
      player.skatePose = null
      hop = 0
      flip = 0
    }
  }

  if (player.skateLanding?.fromRail) {
    player.skateLanding.time+=dt
    const f=Math.min(1,player.skateLanding.time/.38)
    hop=Math.max(0,player.skateLanding.height-groundHeight)*(1-f)+Math.sin(f*Math.PI)*.09
    player.skatePose={crouch:.13*Math.sin(f*Math.PI),boardHop:hop,riderHop:hop}
    if(f===1){player.skateLanding=null;player.skatePose=null}
  } else if (player.skateLanding) {
    player.skateLanding.time += dt
    player.skatePose = recoverBoard(player.skateLanding)
    if (player.skatePose.done) player.skateLanding = player.skatePose = null
  }
  v.y = groundHeight + hop
  const board = v.kind === 'skateboard' ? player.skatePose : null
  const slide = board?.slide || 0
  v.mesh.position.set(v.x + slide * Math.cos(v.yaw), v.y, v.z - slide * Math.sin(v.yaw))
  v.mesh.rotation.order = 'YXZ'
  v.mesh.rotation.y = v.yaw + (board?.yaw || 0)
  v.mesh.rotation.x = v.kind === 'skateboard' ? player.skatePose?.pitch || 0 : v.groundPitch || 0
  // Kickflip: rotate around the board's forward axis (local Z after yaw).
  v.mesh.rotation.z = flip
  if (!player.trick) {
    // The wheels on screen follow the steering rack, not the raw key.
    animateVehicle(v.mesh, dt, v.speed, Number.isFinite(v.wheel) ? v.wheel : steer, ctl.brake > 0.05, v)
    v.mesh.rotation.z = car ? v.groundRoll || 0 : v.kind === 'scooter' ? v.lean || 0 : board?.roll || 0
  }

  const p = state.player
  p.x = v.x
  p.z = v.z
  p.y = v.y
  p.yaw = v.yaw
  p.speed = Math.abs(v.speed)
  p.vx = Math.sin(v.yaw) * v.speed
  p.vz = Math.cos(v.yaw) * v.speed

  if (v.riderVisible) {
    syncRiderVisual(v, hop, flip)
    animatePed(
      player.ped,
      data.npcs,
      player.trick ? 'idle' : 'idle',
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
  const handling = handlingWhenDamaged(v.handling, damage, v.speed)
  const cache = v.damagedHandling?.damage === damage ? v.damagedHandling : (v.damagedHandling = { damage })
  const key = handling.accel === 0 ? 'coasting' : 'pulling'
  return cache[key] || (cache[key] = handling)
}

function resolvePedestrians(v, car, people, dt) {
  const now = state.time
  const fast = carHitsPeople(car.speed, car.lateral)
  for (const mesh of player.sidesteps.keys()) {
    if (!people.some(body => body.source === mesh)) player.sidesteps.delete(mesh)
  }
  for (const body of people) {
    const mesh = body.source
    if (!canRunOver(mesh.userData)) {
      const step = carSidestep(car, body, player.sidesteps.get(mesh), dt)
      if (step) player.sidesteps.set(mesh, step)
      else player.sidesteps.delete(mesh)
      continue
    }
    player.sidesteps.delete(mesh)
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

// Give the rider time to read the catch. Warn once and bring the bank
// prompt back after a correction, without announcing every metre.
function cueGrind(grind, padActive) {
  const flip = padActive ? 'B' : device.touch ? 'FLIP' : 'F'
  const lean = Math.abs(grind.balance)
  if (!grind.warned && lean >= .5) {
    grind.warned = true
    grind.bankShown = false
    bus.emit('toast', `STEER ${grind.balance > 0 ? 'LEFT' : 'RIGHT'} · ${flip} TO HOP OFF`)
  } else if (!grind.bankShown && grind.time >= .55 && lean < .3) {
    const points = grindPoints(grind)
    if (!points) return
    grind.bankShown = true
    bus.emit('toast', `${points}+ PTS · ${flip} TO BANK`)
  }
}

function scoreLanding(points, caption) {
  player.trickScore += points
  const cash = bankTrick(points)
  bus.emit('kickflip', { points })
  bus.emit('toast', `${caption} · ${player.trickScore} PTS${cash ? ' · +$' + cash : ''}`)
}

function finishGrind(points) {
  const v = player.vehicle
  const grind = player.grind
  if (!grind || !v) return
  // A flip into a rail replaces the flat landing. Confirm its XP and gig
  // bonus only once the rider exits the slide under control.
  if (points) {
    // Compare at display precision so a tie never reads as a new record.
    const metres = Math.floor(grind.distance * 10) / 10
    const record = metres > (player.railBests.get(grind.rail.id) || 0)
    if (record) player.railBests.set(grind.rail.id, metres)
    scoreLanding(points, `CLEAN GRIND · ${metres.toFixed(1)} M${record ? ' BEST' : ''} · +${points}`)
  } else {
    player.trickChain = 0
    bus.emit('toast', Math.abs(grind.balance) > 1 ? 'LOST BALANCE · STEER BACK SOONER'
      : grind.speed < 1.2 ? 'STALLED · CARRY MORE SPEED' : 'SHORT GRIND · HOLD FOR 2 M')
  }
  player.skateLanding = { height: v.y, time: 0, fromRail: true }
  player.grind = null
  player.grindLeftAt = points ? state.time : -Infinity
  v.speed = clamp(v.speed, -grind.rollSpeed, grind.rollSpeed)
  v.x += Math.sin(v.yaw) * 0.7
  v.z += Math.cos(v.yaw) * 0.7
}

function syncRiderVisual(v, hop = 0, flip = 0) {
  if (!v?.riderVisible || !player.group) return
  // Board rotates independently; the rider keeps a balanced upright frame.
  player.group.position.set(v.x, (v.y || 0) + (v.riderHeight || 0), v.z)
  player.group.rotation.order = 'YXZ'
  player.group.rotation.y = v.yaw + (player.skatePose?.yaw || 0) * (1 - (player.skatePose?.spill || 0))
  // Lean the rider, keeping the board flat on the rail.
  player.group.rotation.z = v.kind === 'scooter' ? v.lean || 0 : (player.skatePose?.balance || 0) * .15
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
    const microRide = player.vehicle?.kind === 'skateboard' || player.vehicle?.kind === 'scooter'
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

  for (const action of extraActions.filter(Boolean)) {
    const dx = action.x - px
    const dz = action.z - pz
    const d = dx * dx + dz * dz
    if (d <= action.radius * action.radius && d < bestD) {
      bestD = d
      best = action
    }
  }

  player.nearbyVehicle = best?.kind === 'enter' ? best.target : null
  if (best) return best
  return { label: '—', kind: 'none' }
}
