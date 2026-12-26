/**
 * RAFFI WORLD — camera rig with selectable modes.
 *
 * Modes (cycle with CAM / C / V) — first C jumps into real 3D:
 *   classic — optional fixed 3/4 orthographic iso
 *   chase   — third-person perspective behind the player (GTA / Spidey vibe)
 *   free    — free-look third person; Q/X orbit yaw
 *   birds   — high bird's-eye ortho
 *
 * Movement input stays screen-relative via movementBasis() using currentYaw.
 */

import * as THREE from 'three'
import { data, state, damp, clamp, lerp } from './state.js'
import { boomLookPoint, cameraBoomFraction, easedBoomFraction } from './camera-obstruction.js'
import { driveFrame, driveFov, CHASE_FOLLOW, CHASE_TURN } from './drive-camera-core.js'
import { footFollow } from './foot-follow-core.js'
import { traversalFrame } from './loft-poses-core.js'
import { LOFT } from '../game/loft-layout-core.js'
import { nearLoft } from '../game/traversal-core.js'

const DEG = Math.PI / 180

/** Ordered camera modes. Labels are for HUD / toast. First cycle step = 3D. */
export const CAMERA_MODES = [
  { id: 'classic', label: 'CLASSIC ISO', kind: 'ortho' },
  { id: 'chase', label: 'CHASE 3D', kind: 'persp' },
  { id: 'free', label: 'STREET 3D', kind: 'persp' },
  { id: 'birds', label: "BIRD'S EYE", kind: 'ortho' },
]

export const cam = {
  camera: null,
  ortho: null,
  persp: null,
  /** Damped follow target in world space. */
  target: new THREE.Vector3(),
  /** Yaw the rig is easing toward. */
  desiredYaw: 0,
  currentYaw: 0,
  /** Chase/free pitch (radians, look-down positive in our setup). */
  pitch: 0.42,
  bridgeView: 0,
  drive: null,
  driveFov: 0,
  desiredPitch: 0.42,
  pinch: 1,
  distance: 320,
  chaseDistance: 10,
  boomDistance: 10,
  orbitHold: 0,
  manualFootLook: false,
  shake: 0,
  modeIndex: 0,
  modeId: 'classic',
  drivingView: 'chase',
  reducedMotion: false,
  /** 0..1 game-feel intensity (game/feel.js); 0 turns bob off like reduced motion. */
  feelIntensity: 1,
  /** On-foot follow spring velocity, and the eased aim height under the bob. */
  followVelocityX: 0,
  followVelocityZ: 0,
  aimY: null,
  bob: 0,
  lastTargetX: 0,
  lastTargetZ: 0,
}

/** Exact critically damped spring step (no overshoot on a step, frame-rate independent). */
function springStep(value, velocity, target, omega, dt) {
  const offset = value - target
  const j1 = velocity + offset * omega
  const decay = Math.exp(-omega * dt)
  return [decay * (offset + j1 * dt) + target, decay * (velocity - j1 * omega * dt)]
}

// A shorter boom in tight aisles keeps pendant lights out of the shot.
// Read the same target both when selecting a view and while following the player.
function walkingDistance() {
  return state.interior?.footDistance ?? data.world.camera.footDistance ?? 6.2
}

export function initCamera(aspect) {
  cam.bridgeView = 0
  cam.drive = null
  cam.driveFov = 0
  const c = data.world.camera
  cam.ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, c.near, c.far)
  cam.persp = new THREE.PerspectiveCamera(58, aspect, 0.12, 1400)
  cam.modeIndex = 0
  cam.modeId = 'classic'
  cam.boomDistance = 10
  cam.orbitHold = 0
  cam.manualFootLook = false
  cam.follow = cam.heldBasis = null
  cam.pinch = 1
  cam.reducedMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  try {
    cam.drivingView = localStorage.getItem('raffi-world-driving-view') === 'hood' ? 'hood' : 'chase'
    const reduced = localStorage.getItem('raffi-world-reduced-motion')
    if (reduced !== null) cam.reducedMotion = reduced === '1'
  } catch {}
  cam.camera = cam.ortho
  cam.desiredYaw = c.yawDeg * DEG
  cam.currentYaw = cam.desiredYaw
  cam.pitch = (c.pitchDeg || 55) * DEG * 0.55
  cam.desiredPitch = cam.pitch
  cam.target.set(state.player.x, (state.player.y || 0) + (c.footFocusHeight ?? 1.45), state.player.z)
  state.camera.orthoHeight = c.orthoHeightFoot
  state.camera.mode = cam.modeId
  updateProjection(aspect)
  return cam.camera
}

export function getCameraMode() {
  return CAMERA_MODES[cam.modeIndex] || CAMERA_MODES[0]
}

export function getDrivingView() { return cam.drivingView }
export function setDrivingView(view) {
  cam.drivingView = view === 'hood' ? 'hood' : 'chase'
  try { localStorage.setItem('raffi-world-driving-view', cam.drivingView) } catch {}
  return cam.drivingView
}
export function setReducedMotion(reduced) {
  cam.reducedMotion = !!reduced
  if (cam.reducedMotion) cam.shake = 0
  try { localStorage.setItem('raffi-world-reduced-motion', cam.reducedMotion ? '1' : '0') } catch {}
  return cam.reducedMotion
}

/** Cycle classic → chase 3D → free 3D → birds → classic. Returns mode descriptor. */
export function cycleCameraMode(dir = 1) {
  const n = CAMERA_MODES.length
  cam.modeIndex = (cam.modeIndex + (dir >= 0 ? 1 : n - 1)) % n
  const mode = CAMERA_MODES[cam.modeIndex]
  cam.modeId = mode.id
  cam.drive = null
  cam.manualFootLook = false
  cam.follow = cam.heldBasis = null
  state.camera.mode = mode.id

  if (mode.kind === 'ortho') {
    cam.camera = cam.ortho
    // Restore classic snap yaw when returning to iso.
    if (mode.id === 'classic') {
      const snap = (data.world.camera.yawSnapDeg || 90) * DEG
      const baseYaw = data.world.camera.yawDeg * DEG
      cam.desiredYaw = baseYaw + Math.round((cam.currentYaw - baseYaw) / snap) * snap
      cam.desiredPitch = (data.world.camera.pitchDeg || 55) * DEG
    } else if (mode.id === 'birds') {
      cam.desiredPitch = (data.world.camera.birdsPitchDeg || 72) * DEG
    }
  } else {
    cam.camera = cam.persp
    // Snap behind the actor so the first frame of 3D is readable.
    cam.desiredYaw = (state.player.yaw || 0) + Math.PI
    cam.currentYaw = cam.desiredYaw
    const mounted = state.mode === 'vehicle'
    cam.desiredPitch = mounted
      ? (mode.id === 'free' ? 0.34 : 0.38)
      : (mode.id === 'free' ? 0.24 : data.world.camera.footPitch ?? 0.24)
    cam.pitch = cam.desiredPitch
    // Street-level chase pullback; rides need more room than foot.
    cam.chaseDistance = mounted ? (['skateboard', 'scooter'].includes(state.player.vehicle) ? 7.2 : 13) : walkingDistance()
    cam.boomDistance = cam.chaseDistance
  }
  return mode
}

export function setCameraMode(id) {
  const idx = CAMERA_MODES.findIndex((m) => m.id === id)
  if (idx < 0) return getCameraMode()
  cam.modeIndex = (idx + CAMERA_MODES.length - 1) % CAMERA_MODES.length
  return cycleCameraMode(1)
}

// On a street-to-shop cut the first held key must use the new aisle, even
// if the camera was still easing around the player outside.
export function alignShopView() {
  setCameraMode(cam.modeId)
  cam.orbitHold = 0
  const { x, y, z } = state.player
  cam.target.set(x, y + (data.world.camera.footFocusHeight ?? 1.45), z)
  if (state.interior?.id === 'b-side') cam.desiredPitch = cam.pitch = 0.2
}

export function updateProjection(aspect) {
  const mode = getCameraMode()
  if (mode.kind === 'persp') {
    cam.persp.aspect = Math.max(aspect, 0.01)
    cam.persp.fov = (aspect < 0.8 ? 68 : 58) + cam.driveFov
    cam.persp.updateProjectionMatrix()
    cam.camera = cam.persp
    return
  }

  const camera = cam.ortho
  const c = data.world.camera
  let h = state.camera.orthoHeight * cam.pinch
  if (mode.id === 'birds') {
    h *= c.birdsOrthoScale || 1.85
  }
  const w = h * aspect
  camera.left = -w / 2
  camera.right = w / 2
  camera.top = h / 2
  camera.bottom = -h / 2
  camera.near = c.near
  camera.far = c.far
  camera.updateProjectionMatrix()
  cam.camera = camera
}

/** Rotates the view. Iso: 90° snaps. Chase/free: continuous orbit. */
export function rotateView(dir = 1) {
  const mode = getCameraMode()
  if (mode.kind === 'ortho') {
    cam.desiredYaw += dir * (data.world.camera.yawSnapDeg || 90) * DEG
  } else {
    cam.desiredYaw += dir * 0.55
    cam.orbitHold = 2.5
    cam.manualFootLook = state.mode !== 'vehicle'
  }
}

/** Pinch zoom / chase distance. */
export function setPinch(v) {
  const c = data.world.camera
  cam.pinch = clamp(v, c.pinchMin, c.pinchMax)
  // The camera eases toward this zoom in updateCamera; it does not jump.
}

export function orbitView(dx, dy) {
  if (getCameraMode().kind !== 'persp') return
  cam.desiredYaw -= dx * 0.005
  cam.desiredPitch = clamp(cam.desiredPitch + dy * 0.0035, 0.06, 1.12)
  cam.orbitHold = 3
  cam.manualFootLook = state.mode !== 'vehicle'
}

export function addShake(amount) {
  if (cam.reducedMotion) return
  cam.shake = Math.min(cam.shake + amount, 1.2)
}

/**
 * @param dt        seconds
 * @param focus     {x, y?, z} world position to follow
 * @param velocity  {x, z} for look-ahead
 * @param aspect    viewport aspect
 */
export function updateCamera(dt, focus, velocity, aspect, collisionWorld = null, move = null) {
  // A first RAF timestamp can predate the end of a long shader/loading task.
  // Negative elapsed time makes exponential damping explode away from its target.
  dt = Number.isFinite(dt) ? Math.max(0, Math.min(0.1, dt)) : 0
  const c = data.world.camera
  const mode = getCameraMode()
  const mounted = state.mode === 'vehicle'
  const persp = mode.kind === 'persp'
  cam.orbitHold = Math.max(0, cam.orbitHold - dt)
  const traversing = !mounted && focus.traversal && focus.traversal.phase !== 'ground'
  const following = mode.id === 'chase' && !mounted && !state.interior && !traversing &&
    !cam.reducedMotion && !cam.orbitHold && !cam.manualFootLook && state.player.speed > .1
  cam.follow = following ? footFollow(cam.follow, move, state.player.yaw, cam.desiredYaw, dt, cam.feelIntensity) : null
  if (!cam.follow || cam.follow.held <= .4) cam.heldBasis = null
  else {
    // Save the stick frame before the lens moves. Recomputing the forward
    // axis from the new camera on each tick bends a straight walk into a circle.
    cam.heldBasis ??= movementBasis()
    cam.desiredYaw += cam.follow.turn
  }
  // Hold the window composition until the visitor takes control. Once
  // released it never recentres on the bridge, even when Raf stops walking.
  if (cam.bridgeView) {
    if (mounted || state.interior || mode.id !== 'chase') cam.bridgeView = 0
    else if (cam.bridgeView < 1 || traversing || cam.manualFootLook || cam.orbitHold || Math.hypot(velocity.x, velocity.z) > 0.1) {
      cam.bridgeView = cam.reducedMotion ? 0 : Math.max(0, cam.bridgeView - dt * 2.5)
    }
  }
  const frame = mode.id === 'chase' && !mounted && !state.interior && !cam.reducedMotion && !cam.manualFootLook && !cam.orbitHold
    ? traversalFrame(focus, velocity, cam.currentYaw, aspect) : null
  const footDistance = walkingDistance() + (frame?.pullback ?? 0)
  const ride = state.player.vehicle
  const speed = Math.abs(state.player.speed || 0)
  const car = mounted && ride && ride !== 'skateboard' && ride !== 'scooter'
  const chase = car && mode.id === 'chase' && cam.drivingView === 'chase' && !cam.orbitHold && !cam.reducedMotion && cam.feelIntensity > 0
  cam.driveFov = car && persp && !cam.reducedMotion
    ? driveFov(cam.driveFov, speed, velocity.boosting, dt, cam.feelIntensity, chase && velocity.racing) : 0
  const yaw = focus.yaw ?? state.player.yaw
  const drive = chase
    ? driveFrame(cam.drive, {
      vehicle: ride, x: focus.x, z: focus.z, yaw, speed,
      length: velocity.racing ? data.vehicles?.archetypes?.[ride]?.silhouette?.length : 0,
      vx: velocity.x + (velocity.lateral || 0) * Math.cos(yaw),
      vz: velocity.z - (velocity.lateral || 0) * Math.sin(yaw),
      slip: velocity.slip, boosting: velocity.boosting, racing: velocity.racing, wheel: velocity.wheel,
    }, dt, aspect, cam.feelIntensity) : null
  cam.drive = drive
  const distance = drive ? drive.distance : mounted
    ? (ride === 'skateboard' || ride === 'scooter' ? 7.2 + Math.min(1.6, speed * .08) : 13 + Math.min(4, speed * 0.12))
    : footDistance
  cam.chaseDistance = damp(cam.chaseDistance, distance * cam.pinch, frame && traversing ? 8 : 4, dt)

  // Ortho zoom target (foot vs vehicle).
  const wantHeight = mounted
    ? state.player.mountCameraHeight || c.orthoHeightVehicle
    : c.orthoHeightFoot
  state.camera.orthoHeight = damp(state.camera.orthoHeight, wantHeight, c.zoomLerp, dt)

  // Chase/free: almost no look-ahead — big look-ahead shoved the focus past the
  // car and parked the ride under the bottom of the frame ("behind the screen").
  let laScale = mounted ? c.lookAheadVehicle : c.lookAheadFoot
  if (persp) laScale = mounted ? (drive?.lookAhead ?? 0.07) : 0.12
  const ax = clamp(velocity.x * laScale + (frame?.x ?? drive?.offsetX ?? 0), -c.lookAheadMax, c.lookAheadMax)
  const az = clamp(velocity.z * laScale + (frame?.z ?? drive?.offsetZ ?? 0), -c.lookAheadMax, c.lookAheadMax)

  // Chase: stay behind the actor. Free: Q/X orbit on foot; while driving it
  // drifts back behind the car once you stop looking around.
  if (mode.id === 'chase' && cam.orbitHold === 0) {
    if (mounted) {
      // Driving: trail the car a touch through turns, so a corner reads as the
      // car turning rather than the whole street spinning. Steering belongs to
      // the car, so a lagging lens never changes what a key does.
      const board = ride === 'skateboard'
      const behind = (board ? yaw : drive?.yaw ?? state.player.yaw ?? 0) + Math.PI + (drive?.yawLead ?? 0)
      let dy = behind - cam.desiredYaw
      while (dy > Math.PI) dy -= Math.PI * 2
      while (dy < -Math.PI) dy += Math.PI * 2
      // Stay close to the displayed board's line through linked carves.
      // Bound the catch-up after a manual look or a quarterpipe reversal.
      if (board) {
        // Soften the onset for reduced motion without falling behind
        // the rider's sustained turn rate.
        const rate = cam.reducedMotion ? 13 : 14
        cam.desiredYaw += clamp(damp(0, dy, rate, dt), -3.2 * dt, 3.2 * dt)
      } else cam.desiredYaw += damp(0, dy, drive ? CHASE_TURN : 4.5, dt)
      cam.desiredPitch = drive?.pitch ?? 0.38
    } else {
      // Once stopped, ease the rest of the way behind the walker.
      const moving = (state.player.speed || 0) > 0.1
      if (!moving && !traversing && !cam.manualFootLook) {
        const behind = (state.player.yaw || 0) + Math.PI
        let dy = behind - cam.desiredYaw
        while (dy > Math.PI) dy -= Math.PI * 2
        while (dy < -Math.PI) dy += Math.PI * 2
        cam.desiredYaw += dy * (1 - Math.exp(-4 * dt))
      }
      if (!cam.manualFootLook) cam.desiredPitch = (c.footPitch ?? 0.24) + (frame?.pitch ?? 0)
    }
  } else if (mode.id === 'free') {
    // Keep free cam from going flat on the road when riding.
    const minP = 0.06
    cam.desiredPitch = clamp(cam.desiredPitch, minP, 1.15)
    // Driving: a few seconds after the last manual look, settle back behind
    // the car the way open-world cameras recentre, so the street ahead is on
    // screen and left on the stick is left on screen.
    if (mounted && cam.orbitHold === 0 && (state.player.speed || 0) > 2) {
      const behind = (state.player.yaw || 0) + Math.PI
      let dy = behind - cam.desiredYaw
      while (dy > Math.PI) dy -= Math.PI * 2
      while (dy < -Math.PI) dy += Math.PI * 2
      cam.desiredYaw += dy * (1 - Math.exp(-2.2 * dt))
    }
  } else if (mode.id === 'birds') {
    cam.desiredPitch = (c.birdsPitchDeg || 72) * DEG
  } else if (!persp) {
    cam.desiredPitch = (c.pitchDeg || 55) * DEG
  }

  const yawFollow = mode.id === 'chase' ? (mounted ? CHASE_FOLLOW : 14) : mode.kind === 'persp' ? 8 : 7.5
  cam.currentYaw = damp(cam.currentYaw, cam.desiredYaw, yawFollow, dt)
  cam.pitch = damp(cam.pitch, cam.desiredPitch, 9, dt)
  state.camera.yaw = cam.currentYaw
  state.camera.mode = mode.id

  const stair = !mounted && focus.traversal?.stair
  const focusY = stair?.height ?? focus.y ?? 0
  // Stick hard to the actor in 3D so the mount never races past the lens.
  const follow = mode.id === 'chase'
    ? Math.max(c.followLerp, mounted ? 16 : 12)
    : (persp ? Math.max(c.followLerp, 10) : c.followLerp)
  // Aim the follow point slightly *above* the deck/roof so look-at isn't floor-level.
  const aimLift = persp ? (mounted ? 1.4 : (c.footFocusHeight ?? 1.45) + (frame?.lift ?? 0)) : 0
  // Teleports, saves and fast travel snap the target directly; start fresh there.
  if (cam.target.x !== cam.lastTargetX || cam.target.z !== cam.lastTargetZ) {
    cam.followVelocityX = cam.followVelocityZ = 0
    cam.aimY = null
  }
  if (persp && !mounted) {
    // On foot the follow point rides a critically damped spring, so starts and
    // stops ease in instead of cutting. Cars keep the tight damp: a softer
    // spring would leave a fast car trailing out of frame.
    ;[cam.target.x, cam.followVelocityX] = springStep(cam.target.x, cam.followVelocityX, focus.x + ax, 18, dt)
    ;[cam.target.z, cam.followVelocityZ] = springStep(cam.target.z, cam.followVelocityZ, focus.z + az, 18, dt)
  } else {
    cam.target.x = damp(cam.target.x, focus.x + ax, follow, dt)
    cam.target.z = damp(cam.target.z, focus.z + az, follow, dt)
    cam.followVelocityX = cam.followVelocityZ = 0
  }
  cam.aimY = damp(cam.aimY ?? cam.target.y, focusY + aimLift, follow, dt)
  // A small head bob locked to footfalls: two dips per stride, scaled by gait.
  const bobAllowed = persp && !mounted && !traversing && !stair && !cam.reducedMotion && cam.feelIntensity > 0 && speed > 0.3
  const bob = data.movement?.headBob || { walk: 0.012, run: 0.025 }
  const amplitude = (bob.walk + (bob.run - bob.walk) * (state.player.runBlend || 0)) * cam.feelIntensity
  // Stopping eases the bob out; reduced motion or zero intensity removes it at once.
  const bobOff = cam.reducedMotion || cam.feelIntensity <= 0
  cam.bob = bobAllowed ? -amplitude * Math.abs(Math.sin((state.player.stride || 0) * Math.PI * 2)) : bobOff ? 0 : damp(cam.bob, 0, 12, dt)
  if (Math.abs(cam.bob) < 1e-5) cam.bob = 0
  cam.target.y = cam.aimY + cam.bob
  cam.lastTargetX = cam.target.x
  cam.lastTargetZ = cam.target.z

  let sx = 0
  let sy = 0
  if (cam.shake > 0.001) {
    const t = state.time * 47
    sx = Math.sin(t) * cam.shake * 0.55
    sy = Math.cos(t * 1.37) * cam.shake * 0.55
    cam.shake = damp(cam.shake, 0, 6, dt)
  }

  if (drive?.rumble) {
    sx += Math.sin(state.time * 58) * drive.rumble
    sy += Math.sin(state.time * 43) * drive.rumble
  }

  if (persp) {
    updatePerspRig(dt, sx, sy, focus, focusY, collisionWorld)
  } else {
    updateOrthoRig(mode, c, sx, sy)
  }

  state.camera.x = cam.target.x
  state.camera.z = cam.target.z
  updateProjection(aspect)
}

function updateOrthoRig(mode, c, sx, sy) {
  const pitch = mode.id === 'birds'
    ? (c.birdsPitchDeg || 72) * DEG
    : (c.pitchDeg || 55) * DEG
  const horiz = Math.cos(pitch)
  const dirX = horiz * Math.sin(cam.currentYaw)
  const dirY = Math.sin(pitch)
  const dirZ = horiz * Math.cos(cam.currentYaw)
  const dist = mode.id === 'birds' ? cam.distance * 1.15 : cam.distance
  cam.ortho.userData.fogOffset = dist

  cam.ortho.position.set(
    cam.target.x + dirX * dist + sx,
    cam.target.y + dirY * dist + sy,
    cam.target.z + dirZ * dist
  )
  cam.ortho.lookAt(cam.target)
  cam.camera = cam.ortho
}

const boomOrigin = new THREE.Vector3()
const boomEnd = new THREE.Vector3()
const raisedLens = new THREE.Vector3()
const boomCandidates = []

// The open-backed stairs are absent from the street collision hash. Keep
// the lens above the exposed tread edges even with a low manual pitch.
const loftStairs = LOFT.surfaces.find(s => s.kind === 'stairs')
const awning = LOFT.surfaces.find(s => s.kind === 'awning')
const loftAwning = { ...awning, type: 'box', y: awning.y - .24, height: .24 }
function stairBoomFraction(origin, end) {
  const { x, z, hx, hz, y, steps } = loftStairs
  const clearance = point => point.y - (z + hz - point.z) * y / (2 * hz) - y / steps - .24
  const start = clearance(origin), finish = clearance(end)
  if (start <= 0 || finish >= 0) return 1
  const t = start / (start - finish)
  return Math.abs(lerp(origin.x, end.x, t) - x) < hx + .24 &&
    Math.abs(lerp(origin.z, end.z, t) - z) < hz + .24 ? t : 1
}

function updatePerspRig(dt, sx, sy, focus, focusY, collisionWorld) {
  const mounted = state.mode === 'vehicle'
  // Hood is a deliberate preference for car chase mode, never a speed trigger.
  // Boards/scooters retain their readable third-person rider view.
  if (mounted && cam.modeId === 'chase' && cam.drivingView === 'hood' && !['skateboard', 'scooter'].includes(state.player.vehicle)) {
    const yaw = focus.yaw ?? state.player.yaw ?? 0
    const fx = Math.sin(yaw), fz = Math.cos(yaw)
    boomOrigin.set(focus.x, (focus.y || 0) + 1.65, focus.z)
    boomEnd.set(focus.x + fx * 1.05, (focus.y || 0) + 1.32, focus.z + fz * 1.05)
    let fraction = 1
    if (collisionWorld) {
      collisionWorld.query(focus.x, focus.z, 4, boomCandidates)
      fraction = cameraBoomFraction(boomOrigin, boomEnd, boomCandidates)
    }
    cam.persp.position.copy(boomOrigin).lerp(boomEnd, fraction)
    cam.persp.lookAt(cam.persp.position.x + fx * 30, cam.persp.position.y - 0.65, cam.persp.position.z + fz * 30)
    cam.camera = cam.persp
    return
  }
  const distance = cam.chaseDistance
  // Shoulder-height focus makes the street and horizon visible. The collision
  // sweep pulls the lens in before a wall can cover the player.
  boomOrigin.set(focus.x, focusY + (mounted ? 1.7 : 1.5), focus.z)
  const pitch = cam.pitch * (1 - cam.bridgeView) + 0.06 * cam.bridgeView
  const horizontal = Math.cos(pitch) * distance
  boomEnd.set(
    cam.target.x + Math.sin(cam.currentYaw) * horizontal + (mounted ? 0 : Math.cos(cam.currentYaw) * 0.5),
    cam.target.y + Math.sin(pitch) * distance,
    cam.target.z + Math.cos(cam.currentYaw) * horizontal - (mounted ? 0 : Math.sin(cam.currentYaw) * 0.5),
  )
  const span = boomOrigin.distanceTo(boomEnd)
  const driving = mounted && !['skateboard', 'scooter'].includes(state.player.vehicle)
  let fraction = 1
  if (collisionWorld) {
    // Include parents of projecting canopies at the hash cell boundary.
    collisionWorld.query((boomOrigin.x + boomEnd.x) / 2, (boomOrigin.z + boomEnd.z) / 2, span / 2 + 3, boomCandidates)
    // Rooftop solids do not occupy street lanes. Sweep the same shapes the
    // walker uses up here so the coop or tank can't swallow the lens.
    if (nearLoft(LOFT, focus)) {
      boomCandidates.push(loftAwning)
      for (const item of LOFT.obstacles) if (item.kind === 'solid') boomCandidates.push(item)
      fraction = stairBoomFraction(boomOrigin, boomEnd)
    }
    let limit = cameraBoomFraction(boomOrigin, boomEnd, boomCandidates, .32, driving)
    // A jump under the canvas can put the normal shoulder pivot inside it.
    // Locate the underside from below and resweep from the clear side.
    if (limit === 0 && focusY > .35) {
      raisedLens.set(focus.x, focusY + .1, focus.z)
      const ceiling = cameraBoomFraction(raisedLens, boomOrigin, boomCandidates, .32, driving)
      if (ceiling > 0 && ceiling < 1) {
        boomOrigin.y = lerp(raisedLens.y, boomOrigin.y, ceiling) - .02
        limit = cameraBoomFraction(boomOrigin, boomEnd, boomCandidates, .32, driving)
      }
    }
    fraction = Math.min(fraction, limit)
  }
  let reach = easedBoomFraction(cam.boomDistance / distance, fraction, span, dt)
  // At the yard door the wall leaves less than a metre. Use that safe space
  // instead of easing another 35 cm into Raf's head, and aim down the aisle.
  const shopChase = state.interior?.id === 'b-side' && cam.modeId === 'chase' && !mounted && !cam.manualFootLook
  if (shopChase) reach = Math.max(reach, Math.min(fraction, 1 / distance))
  cam.boomDistance = distance * reach
  cam.persp.position.copy(boomOrigin).lerp(boomEnd, reach)
  // When backed against a wall, rise above the driver's roof or the
  // walker's head instead of disappearing inside it. Sweep this compressed
  // view too. A shop canopy overhead can leave less than a metre of room.
  const close = driving ? 5 : 2
  if (collisionWorld && cam.boomDistance < close) {
    raisedLens.copy(cam.persp.position)
    raisedLens.y += (driving ? 4 : 1.6) * (1 - cam.boomDistance / close) ** 2
    // The normal sweep already bounded X/Z. In this steep recovery view
    // the near plane points down, so a narrower overhead margin clears the
    // walker's head. Keep full clearance if a jump lowered the pivot.
    const padding = !mounted && boomOrigin.y >= focusY + 1.5 ? .20 : .32
    const safe = cameraBoomFraction(boomOrigin, raisedLens, boomCandidates, padding, driving)
    cam.persp.position.copy(boomOrigin).lerp(raisedLens, safe)
    reach *= safe
  }
  // Aim along the rig's yaw from wherever the boom left the lens, so a wall
  // behind the player pulls the view in without turning it. Fade shake
  // in tight quarters and centre on the actor when space is limited.
  const room = Math.min(1, reach * distance / close)
  cam.persp.position.x += sx * 0.06 * room
  cam.persp.position.y += sy * 0.06 * room
  const aim = shopChase ? Math.max(reach, 1.6 / distance) : reach
  const look = boomLookPoint(cam.persp.position, cam.currentYaw, horizontal, aim)
  cam.persp.lookAt(look.x, lerp(boomOrigin.y, cam.target.y + 0.2 + 1.43 * cam.bridgeView, room), look.z)
  cam.camera = cam.persp
}

/**
 * Movement axes for WASD / stick on foot.
 *
 * Walking in every view — camera axes:
 *   W = into the frame, D = toward the right edge of the screen.
 *   Uses the camera's world +X / -Z so signs stay stable in every yaw.
 *
 * Driving does not aim with these: every ride steers relative to its own body
 * in every view (W gas, S brake/reverse, A/D steer; see updateDriving). CHASE
 * 3D still answers body-relative axes while mounted for callers that ask.
 */
export function movementBasis() {
  const mode = getCameraMode()

  // Behind-the-back chase is body-relative ONLY when driving: the camera sits
  // hard behind the vehicle, so nose-relative already matches the screen.
  //
  // On FOOT it must NOT be body-relative. The walker's yaw follows its own
  // velocity, so a body-relative frame chases the heading every frame — hold a
  // diagonal and you spin in a full circle. Keep the original screen axes
  // during shoulder follow until the stick changes direction.
  if (mode.id === 'chase' && state.mode === 'vehicle') {
    return bodyRelativeBasis(state.player.yaw || 0)
  }
  if (mode.id === 'chase' && cam.heldBasis) return cam.heldBasis

  const camera = cam.camera
  if (camera?.matrixWorld) {
    camera.updateMatrixWorld(true)
    const e = camera.matrixWorld.elements
    // Three.js: local -Z = look into the scene (flatten to XZ).
    let fx = -e[8]
    let fz = -e[10]
    const fLen = Math.hypot(fx, fz)
    if (fLen > 1e-4) {
      fx /= fLen
      fz /= fLen
      // Screen-right = look × world-up on XZ (RH): looking -Z → +X.
      const rx = -fz
      const rz = fx
      return { fx, fz, rx, rz }
    }
  }

  // Fallbacks if the camera matrix is not ready yet.
  if (mode.kind === 'persp') return bodyRelativeBasis(state.player.yaw || 0)
  return bodyRelativeBasis(cam.currentYaw + Math.PI)
}

/** Forward / right on XZ from a facing yaw (atan2(vx,vz) convention). */
function bodyRelativeBasis(yaw) {
  const fx = Math.sin(yaw)
  const fz = Math.cos(yaw)
  // Character right when facing +Z (yaw=0): +X.
  const rx = Math.cos(yaw)
  const rz = -Math.sin(yaw)
  return { fx, fz, rx, rz }
}

export function viewExtents(aspect) {
  const mode = getCameraMode()
  if (mode.kind === 'persp') {
    const dist = cam.chaseDistance
    const halfH = Math.tan((cam.persp.fov * DEG) / 2) * dist
    return { halfH, halfW: halfH * aspect }
  }
  let h = state.camera.orthoHeight * cam.pinch
  if (mode.id === 'birds') h *= data.world.camera.birdsOrthoScale || 1.85
  return { halfH: h / 2, halfW: (h * aspect) / 2 }
}

export function setFlyPosition(x, y, z) {
  cam.target.set(x, y, z)
}

export function lerpOrthoHeight(h, t) {
  state.camera.orthoHeight = lerp(state.camera.orthoHeight, h, t)
}
