/**
 * RAFFI WORLD — collision and vehicle dynamics.
 *
 * Static boxes, circles and ramps live in a uniform spatial hash, with nearby
 * actor bodies supplied separately. Resolution is iterative
 * push-out. Collisions push and slow, they never destroy — see WORLD-BIBLE §2.
 *
 * Note for the replay mechanic: the order colliders come out of the hash is
 * insertion order per cell, and actors are resolved in pool order, which is not
 * stable across runs. That is one of the two honest sources of path divergence
 * the rewind visualises. Do not "fix" it by sorting.
 */

import { settleChassis, settleScooter, surfaceHeight } from './ground-support.js'
import { stepBoardPush } from './board-ride-core.js'
import { clamp } from './state.js'
import { integrateCar, bumperResponse } from './handling-core.js'
export { carYawTarget } from './handling-core.js'

const CELL = 24

export class CollisionWorld {
  constructor() {
    this.cells = new Map()
    this.all = []
  }

  _key(cx, cz) { return cx * 73856093 ^ cz * 19349663 }

  add(collider) {
    if (!collider) return
    this.all.push(collider)
    this._index(collider, true)
  }

  /** Retire a temporary solid without rebuilding or reordering the street. */
  remove(collider) {
    const index = this.all.indexOf(collider)
    if (index < 0) return
    this.all.splice(index, 1)
    this._index(collider, false)
  }

  _index(collider, adding) {
    let minX, maxX, minZ, maxZ
    if (collider.type === 'circle') {
      minX = collider.x - collider.r; maxX = collider.x + collider.r
      minZ = collider.z - collider.r; maxZ = collider.z + collider.r
    } else {
      const cos = Math.abs(Math.cos(collider.ry || 0))
      const sin = Math.abs(Math.sin(collider.ry || 0))
      const hx = collider.type === 'ramp' ? collider.w / 2 : collider.hx
      const hz = collider.type === 'ramp' ? collider.d / 2 : collider.hz
      const ex = cos * hx + sin * hz
      const ez = sin * hx + cos * hz
      minX = collider.x - ex; maxX = collider.x + ex
      minZ = collider.z - ez; maxZ = collider.z + ez
    }
    const x0 = Math.floor(minX / CELL)
    const x1 = Math.floor(maxX / CELL)
    const z0 = Math.floor(minZ / CELL)
    const z1 = Math.floor(maxZ / CELL)
    for (let cx = x0; cx <= x1; cx++) {
      for (let cz = z0; cz <= z1; cz++) {
        const k = this._key(cx, cz)
        let list = this.cells.get(k)
        if (adding) {
          if (!list) { list = []; this.cells.set(k, list) }
          list.push(collider)
        } else if (list) {
          const index = list.indexOf(collider)
          if (index >= 0) list.splice(index, 1)
          if (!list.length) this.cells.delete(k)
        }
      }
    }
  }

  addAll(list) { for (const c of list) this.add(c) }

  /** Colliders in the cells overlapping a circle. May contain duplicates. */
  query(x, z, r, out = []) {
    out.length = 0
    const x0 = Math.floor((x - r) / CELL)
    const x1 = Math.floor((x + r) / CELL)
    const z0 = Math.floor((z - r) / CELL)
    const z1 = Math.floor((z + r) / CELL)
    for (let cx = x0; cx <= x1; cx++) {
      for (let cz = z0; cz <= z1; cz++) {
        const list = this.cells.get(this._key(cx, cz))
        if (!list) continue
        for (const c of list) if (!out.includes(c)) out.push(c)
      }
    }
    return out
  }

  clear() { this.cells.clear(); this.all.length = 0 }
}

const scratch = []

/**
 * Pushes a circle out of everything it overlaps.
 * @returns {{x, y, z, hit, normalX, normalZ, struckMass}} resolved position + surface info
 */
export function resolveCircle(world, x, z, r, iterations = 2, bodies = []) {
  let px = x
  let pz = z
  let hit = false
  let nx = 0
  let nz = 0
  let near = null
  let struckMass = 0, collider = null

  for (let iter = 0; iter < iterations; iter++) {
    near = world.query(px, pz, r + 1, scratch)
    // Static geometry gets the final correction when an actor crowds a wall:
    // actor bodies resolve first, then the hash results, without copying either.
    const count = bodies.length + near.length
    for (let index = 0; index < count; index++) {
      const c = index < bodies.length ? bodies[index] : near[index - bodies.length]
      if (c.type === 'circle') {
        const dx = px - c.x
        const dz = pz - c.z
        const dist = Math.hypot(dx, dz)
        const min = r + c.r
        if (dist < min) {
          const directionX = dist > 0.0001 ? dx / dist : 1
          const directionZ = dist > 0.0001 ? dz / dist : 0
          px += directionX * (min - dist)
          pz += directionZ * (min - dist)
          nx += directionX
          nz += directionZ
          struckMass = 0
          collider = c
          hit = true
        }
      } else if (c.type !== 'ramp') {
        const angle = c.ry || 0
        const local = worldToLocal(px - c.x, pz - c.z, -angle)
        const closestX = clamp(local.x, -c.hx, c.hx)
        const closestZ = clamp(local.z, -c.hz, c.hz)
        const dx = local.x - closestX
        const dz = local.z - closestZ
        const distSq = dx * dx + dz * dz
        if (distSq < r * r) {
          let pushX = 0, pushZ = 0
          if (distSq > 0.000001) {
            const dist = Math.sqrt(distSq)
            pushX = dx * (r - dist) / dist
            pushZ = dz * (r - dist) / dist
          } else {
            const ox = c.hx + r - Math.abs(local.x)
            const oz = c.hz + r - Math.abs(local.z)
            if (ox < oz) pushX = (Math.sign(local.x) || 1) * ox
            else pushZ = (Math.sign(local.z) || 1) * oz
          }
          const push = worldToLocal(pushX, pushZ, angle)
          const length = Math.hypot(push.x, push.z)
          px += push.x
          pz += push.z
          if (length > 0) { nx += push.x / length; nz += push.z / length }
          // The final solid takes precedence if a car is pinned to a wall.
          struckMass = c.tag === 'vehicle' ? c.mass || 0 : 0
          collider = c
          hit = true
        }
      }
    }
  }

  // Only the final position can support the player. A push-out later in
  // the same pass may have moved them off a step.
  let groundY = 0
  if (near) {
    for (let i = 0; i < bodies.length + near.length; i++) {
      const c = i < bodies.length ? bodies[i] : near[i - bodies.length]
      if (c.type === 'ramp') groundY = Math.max(groundY, surfaceHeight(c, px, pz))
    }
  }
  const nl = Math.hypot(nx, nz)
  return {
    x: px,
    z: pz,
    y: groundY,
    hit,
    struckMass, collider,
    normalX: nl > 0 ? nx / nl : 0,
    normalZ: nl > 0 ? nz / nl : 0,
  }
}

/** Resolve the whole movement path so a sprint or long frame cannot skip a thin body. */
export function moveCircle(world, x, z, dx, dz, r, bodies = []) {
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / Math.max(0.1, r * 0.5)))
  let result = { x, z, y: 0, hit: false, normalX: 0, normalZ: 0 }
  let normalX = 0, normalZ = 0, hit = false, struckMass = 0, collider = null
  for (let step = 0; step < steps; step++) {
    result = resolveCircle(world, result.x + dx / steps, result.z + dz / steps, r, 4, bodies)
    if (result.hit) { struckMass = result.struckMass; collider = result.collider }
    hit ||= result.hit
    normalX += result.normalX
    normalZ += result.normalZ
  }
  const length = Math.hypot(normalX, normalZ)
  return { ...result, hit, struckMass, collider, normalX: length ? normalX / length : 0, normalZ: length ? normalZ / length : 0 }
}

// ------------------------------------------------------- collide-and-slide ---

/** Contacts closer than this count as touching, so a wall is felt before it is entered. */
export const SKIN = 0.02
/** Times a slide began embedded deeper than 5 cm and had to be pushed out first. */
export const slideStats = { stuckEvents: 0 }
const contactPool = Array.from({ length: 24 }, () => ({ x: 0, z: 0, depth: 0, collider: null }))
const slideNear = []
const touched = []

/**
 * Fills contactPool with the solids within `skin` of a circle: outward normals
 * and depth (positive = overlapping). Ramps are ground, not walls.
 */
function gatherContacts(world, px, pz, r, bodies, skin) {
  let count = 0
  const near = world.query(px, pz, r + 1, slideNear)
  const total = bodies.length + near.length
  for (let index = 0; index < total && count < contactPool.length; index++) {
    const c = index < bodies.length ? bodies[index] : near[index - bodies.length]
    let nx, nz, gap
    if (c.type === 'circle') {
      const dx = px - c.x
      const dz = pz - c.z
      const dist = Math.hypot(dx, dz)
      gap = dist - r - c.r
      if (gap >= skin) continue
      nx = dist > 0.0001 ? dx / dist : 1
      nz = dist > 0.0001 ? dz / dist : 0
    } else if (c.type === 'ramp') {
      continue
    } else {
      const angle = c.ry || 0
      const cos = Math.cos(-angle)
      const sin = Math.sin(-angle)
      const ox = px - c.x
      const oz = pz - c.z
      const lx = ox * cos - oz * sin
      const lz = ox * sin + oz * cos
      const dx = lx - clamp(lx, -c.hx, c.hx)
      const dz = lz - clamp(lz, -c.hz, c.hz)
      const distSq = dx * dx + dz * dz
      let localX, localZ
      if (distSq > 0.000001) {
        const dist = Math.sqrt(distSq)
        gap = dist - r
        if (gap >= skin) continue
        localX = dx / dist
        localZ = dz / dist
      } else {
        const outX = c.hx - Math.abs(lx)
        const outZ = c.hz - Math.abs(lz)
        if (outX < outZ) { localX = Math.sign(lx) || 1; localZ = 0; gap = -(outX + r) }
        else { localX = 0; localZ = Math.sign(lz) || 1; gap = -(outZ + r) }
      }
      const back = Math.cos(angle)
      const side = Math.sin(angle)
      nx = localX * back - localZ * side
      nz = localX * side + localZ * back
    }
    const contact = contactPool[count++]
    contact.x = nx
    contact.z = nz
    contact.depth = -gap
    contact.collider = c
  }
  return count
}

/**
 * Collide-and-slide for the walking player. Each sub-step's motion is projected
 * onto every surface it already touches: along one wall it keeps its tangential
 * speed, into a concave corner it stops instead of trading push-outs between
 * the two faces, and an actor that starts embedded is pushed out first. The
 * iterative push-out still finishes every sub-step, so the result never rests
 * inside a solid and lands exactly where resolveCircle would.
 *
 * `touched` in the result is a shared array of { collider, x, z } (outward
 * normal) for each solid contacted; read it before the next call.
 * @returns {{x, y, z, hit, normalX, normalZ, stuck, touched}}
 */
export function slideCircle(world, x, z, dx, dz, r, bodies = [], skin = SKIN) {
  let px = x
  let pz = z
  let stuck = false
  touched.length = 0
  let count = gatherContacts(world, px, pz, r, bodies, skin)
  for (let index = 0; index < count; index++) {
    if (contactPool[index].depth <= 0.05) continue
    const freed = resolveCircle(world, px, pz, r, 6, bodies)
    px = freed.x
    pz = freed.z
    stuck = true
    slideStats.stuckEvents++
    break
  }
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / Math.max(0.1, r * 0.5)))
  const stepX = dx / steps
  const stepZ = dz / steps
  let hit = false, normalX = 0, normalZ = 0, y = 0
  for (let step = 0; step < steps; step++) {
    count = gatherContacts(world, px, pz, r, bodies, skin)
    let mx = stepX
    let mz = stepZ
    // A surface within the skin still lets the body close its remaining gap, so
    // it comes to rest exactly in contact rather than hovering at the skin.
    for (let pass = 0; pass < 4; pass++) {
      let blocked = false
      for (let index = 0; index < count; index++) {
        const contact = contactPool[index]
        const allowed = Math.max(0, -contact.depth)
        const into = mx * contact.x + mz * contact.z
        if (into < -allowed - 1e-12) {
          const correction = into + allowed
          mx -= contact.x * correction
          mz -= contact.z * correction
          blocked = true
        }
      }
      if (!blocked) break
    }
    // Two faces that still disagree form a crease with no free direction: stop.
    for (let index = 0; index < count; index++) {
      const contact = contactPool[index]
      if (mx * contact.x + mz * contact.z < -Math.max(0, -contact.depth) - 1e-9) { mx = 0; mz = 0; break }
    }
    for (let index = 0; index < count; index++) {
      const contact = contactPool[index]
      hit = true
      normalX += contact.x
      normalZ += contact.z
      noteTouched(contact.collider, contact.x, contact.z)
    }
    const res = resolveCircle(world, px + mx, pz + mz, r, 4, bodies)
    px = res.x
    pz = res.z
    y = res.y
    if (res.hit) {
      hit = true
      normalX += res.normalX
      normalZ += res.normalZ
      const after = gatherContacts(world, px, pz, r, bodies, skin)
      for (let index = 0; index < after; index++) noteTouched(contactPool[index].collider, contactPool[index].x, contactPool[index].z)
    }
  }
  const length = Math.hypot(normalX, normalZ)
  return { x: px, y, z: pz, hit, normalX: length ? normalX / length : 0, normalZ: length ? normalZ / length : 0, stuck, touched }
}

function noteTouched(collider, x, z) {
  for (const entry of touched) if (entry.collider === collider) return
  touched.push({ collider, x, z })
}

/** Deepest overlap between a circle and any solid (0 when clear). For tests and diagnostics. */
export function penetrationDepth(world, x, z, r, bodies = []) {
  const count = gatherContacts(world, x, z, r, bodies, 0)
  let deepest = 0
  for (let index = 0; index < count; index++) deepest = Math.max(deepest, contactPool[index].depth)
  return deepest
}

function worldToLocal(dx, dz, ry) {
  const c = Math.cos(ry)
  const s = Math.sin(ry)
  return { x: dx * c - dz * s, z: dx * s + dz * c }
}

/** Keeps an actor inside the playable rectangle. */
export function clampToBounds(x, z, bounds, margin = 4) {
  return {
    x: clamp(x, bounds.minX + margin, bounds.maxX - margin),
    z: clamp(z, bounds.minZ + margin, bounds.maxZ - margin),
  }
}

// ------------------------------------------------------------- vehicle ---

/** Boards and scooters keep the nimble turn-rate model; everything else steers like a car. */
const isMicroRide = (v) => v.kind === 'skateboard' || v.kind === 'scooter'

const probeBoxes = []
const probeWorld = { query: () => probeBoxes }

/** Sweep the bumper centers from the old pose, including the swing of the
 * tail while turning. Keep the wide center circle for poles and small props.
 * Restrict the extra sweeps to nearby walls, fences and rails. */
function sweepBumpers(v, oldYaw, radius, res, world, bodies) {
  const size = v.mesh?.userData
  const r = Math.max(.2, (size?.width || radius * 2) / 2)
  const extent = (size?.length || radius * 2) / 2 - r
  if (extent <= .05) return

  probeBoxes.length = 0
  if (!isMicroRide(v)) {
    const reach = extent + r + Math.hypot(res.x - v.x, res.z - v.z)
    for (const c of world.query(v.x, v.z, reach, scratch)) {
      if (c.type !== 'box' || Math.max(c.hx, c.hz) < 1) continue
      const hx = c.ry ? c.hx + c.hz : c.hx
      const hz = c.ry ? c.hx + c.hz : c.hz
      if (Math.abs(c.x - v.x) <= reach + hx && Math.abs(c.z - v.z) <= reach + hz) probeBoxes.push(c)
    }
  }
  if (!probeBoxes.length && !bodies.length) return

  const oldX = Math.sin(oldYaw) * extent, oldZ = Math.cos(oldYaw) * extent
  const newX = Math.sin(v.yaw) * extent, newZ = Math.cos(v.yaw) * extent
  let corrected = false
  for (let end = -1; end <= 1; end += 2) {
    const x = v.x + end * oldX, z = v.z + end * oldZ
    const dx = res.x + end * newX - x, dz = res.z + end * newZ - z
    const contact = moveCircle(probeWorld, x, z, dx, dz, r, bodies)
    if (!contact.hit) continue
    res.x = contact.x - end * newX
    res.z = contact.z - end * newZ
    res.hit = corrected = true
    res.bumper = (res.bumper || 0) + end
    res.struckMass = contact.struckMass
    res.collider = contact.collider
    res.normalX += contact.normalX
    res.normalZ += contact.normalZ
  }
  if (!corrected) return
  // A bumper pushed by an actor must not drive the center through a wall.
  const solid = resolveCircle(world, res.x, res.z, radius, 3)
  res.x = solid.x; res.z = solid.z; res.y = solid.y
  if (solid.hit) { res.struckMass = 0; res.collider = solid.collider }
  res.normalX += solid.normalX; res.normalZ += solid.normalZ
  const normalLength = Math.hypot(res.normalX, res.normalZ)
  if (normalLength) { res.normalX /= normalLength; res.normalZ /= normalLength }
}

/** A steering angle steers the front ring. Limit lateral acceleration at
 * speed so a full key press still makes a rideable arc. At walking pace
 * the same input can turn tightly to thread a gap. */
function stepScooter(v, h, throttle, brake, steer, dt) {
  const speed = v.speed
  if (brake < .05) v.brakeHold = false
  else if (speed > 0) v.brakeHold = true
  if (brake > .05) {
    // Hold a stop until the rider releases, then allow a slow reverse.
    v.speed = v.brakeHold ? Math.max(0, speed - brake * h.brake * dt)
      : Math.max(-h.reverse, speed - brake * h.accel * .45 * dt)
  } else if (throttle > .01) {
    const torque = clamp((h.topSpeed - speed) / (h.topSpeed * .28), 0, 1)
    v.speed = Math.min(h.topSpeed, speed + throttle * h.accel * torque * dt)
  } else {
    const drag = h.coastFriction + Math.abs(speed) * h.drag * .12
    v.speed = Math.sign(speed) * Math.max(0, Math.abs(speed) - drag * dt)
  }
  const axles = v.mesh?.userData?.wheels
  const base = axles ? axles[1].pivot.z - axles[0].pivot.z : 1.16
  const limit = Math.min(.5, Math.atan2(base * h.cornerAccel, v.speed ** 2))
  const angle = v.steeringAngle || 0
  v.steeringAngle = clamp(angle + (steer * limit - angle) * (1 - Math.exp(-h.steerRate * dt)), -limit, limit)
  v.wheel = v.steeringAngle * 2
  v.angularVel = v.speed * Math.tan(v.steeringAngle) / base
  v.yaw += v.angularVel * dt
  v.lateral *= Math.exp(-h.grip * dt)
  v.slip = Math.min(1, Math.abs(v.lateral) / 6)
  const bank = -.55 * Math.atan(v.speed * v.angularVel / 9.81)
  v.lean = (v.lean || 0) + (bank - (v.lean || 0)) * (1 - Math.exp(-9 * dt))
  v.brakePressure = brake
}

/** Boards pivot and can kick off in either direction. */
function stepRide(v, h, throttle, brake, steer, handbrake, dt) {
  stepBoardPush(v, h, throttle, brake, steer, handbrake, dt)
  const top = Math.max(h.topSpeed, 1)

  // Boards: a turn-rate model that can pivot from a standstill, as a rider
  // can, with authority falling off toward top speed.
  const speedFrac = Math.min(1, Math.abs(v.speed) / top)
  const authority = 1 - h.steerFalloff * speedFrac
  // Blend the steering sign across the zero-speed band rather than flipping
  // it, with a small forward-signed floor for the standing pivot.
  const dir = clamp(v.speed / 0.5, -1, 1)
  const dirSign = Math.abs(dir) < 0.15 ? 0.15 : dir
  const steerSpeed = h.steerSpeed || 3.2
  const minAuthority = h.minSteerAuthority ?? 0.55
  const speedFactor = Math.abs(steer) > 0.05
    ? Math.max(minAuthority, Math.min(1, Math.abs(v.speed) / steerSpeed))
    : Math.min(1, Math.abs(v.speed) / steerSpeed)
  const targetAngular = steer * h.steerRate * authority * speedFactor * dirSign
  const yawLerp = Math.abs(v.speed) < 6 ? 14 : 9
  v.angularVel += (targetAngular - v.angularVel) * Math.min(1, dt * yawLerp)
  v.yaw += v.angularVel * dt

  v.lean = clamp(-v.speed * v.angularVel * .08, -.32, .32)
  const grip = v.powerslide ? h.powerslideGrip : h.grip
  // The tail is thrown out by -angularVel*speed. In reverse that term made the
  // rear swing violently (a big lateral slide when backing up and turning),
  // which read as unpredictable. Damp lateral build-up while reversing so a
  // back-up-and-turn stays controllable.
  const latGain = v.speed < 0 ? 0.4 : 1
  v.lateral += -v.angularVel * v.speed * dt * latGain
  v.lateral -= v.lateral * Math.min(1, grip * dt)
  v.slip = Math.min(1, Math.abs(v.lateral) / 6)
}

/**
 * Advance a vehicle and resolve contact once against the current city.
 * @param v   vehicle state {x,z,yaw,speed,lateral,angularVel,wheel}
 * @param h   handling block from vehicles.json
 * @param ctl {throttle, brake, steer, handbrake, serviceBrake}
 */
export function stepVehicle(v, h, ctl, dt, world, bodies = []) {
  const oldYaw = v.yaw, oldSpeed = v.speed, oldLateral = v.lateral
  const throttle = clamp(ctl.throttle, 0, 1)
  const brake = clamp(ctl.brake, 0, 1)
  const car = !isMicroRide(v)
  let nx, nz
  if (car) {
    // First compress the bumper against the wall. On the next fixed
    // step the stored normal impulse pushes the chassis away, through
    // the same tire and hull sweeps as a normal move.
    if (v.recoil && dt > 0) {
      const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw)
      v.speed += v.recoil * (v.lastNormalX * fx + v.lastNormalZ * fz)
      v.lateral += v.recoil * (v.lastNormalX * fz - v.lastNormalZ * fx)
      v.recoil = 0
    }
    const motion = integrateCar(v, h, ctl, dt)
    if (v.loose > 0) v.loose = Math.max(0, v.loose - dt)
    nx = v.x + motion.dx
    nz = v.z + motion.dz
    v.rearLock = motion.rearLock
    v.speed = motion.speed
    v.lateral = motion.lateral
    v.yaw = motion.yaw
    v.angularVel = motion.angularVel
    v.wheel = motion.wheel
    v.steeringAngle = motion.steeringAngle
    v.brakePressure = motion.brakePressure
    v.brakeHold = motion.brakeHold
    v.slip = motion.slip
    v.gear = motion.gear
    v.rpm = motion.rpm
    v.shiftTimer = motion.shiftTimer
  } else {
    const steer = clamp(ctl.steer, -1, 1)
    if (v.kind === 'scooter') stepScooter(v, h, throttle, brake, steer, dt)
    // A popped deck can turn under the rider, but has no traction to
    // redirect the rider's flight. Keep sweeping that path for collisions.
    else if (!ctl.boardAirborne) stepRide(v, h, throttle, brake, steer, ctl.handbrake, dt)
    const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw)
    nx = v.x + (fx * v.speed + fz * v.lateral) * dt
    nz = v.z + (fz * v.speed - fx * v.lateral) * dt
  }

  const radius = v.collisionRadius || h.collisionRadius || 1.7
  const res = bodies.length ? moveCircle(world, v.x, v.z, nx - v.x, nz - v.z, radius, bodies) : resolveCircle(world, nx, nz, radius, 3)
  sweepBumpers(v, oldYaw, radius, res, world, bodies)
  v.lastCollider = res.collider
  v.lastNormalX = res.normalX
  v.lastNormalZ = res.normalZ
  if (res.hit) {
    const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw)
    const rx = fz, rz = -fx
    // Only an approach transfers momentum. Separating must remain free.
    let vx = fx * v.speed + rx * v.lateral
    let vz = fz * v.speed + rz * v.lateral
    // Against another car on the move, only the difference counts: a nudge
    // from behind at speed is a nudge, and head on is the sum of the two.
    const other = res.struckMass > 0 ? res.collider : null
    const intoWall = -((vx - (other?.vx || 0)) * res.normalX + (vz - (other?.vz || 0)) * res.normalZ)
    v.impactFace = -(fx * res.normalX + fz * res.normalZ) // +1 nose, 0 flank, -1 tail
    if (intoWall > 0) {
      // A car that can be shoved goes with you, and takes its share of the
      // speed by weight. Anything else stops you dead.
      // Leaning on it from a standstill moves nothing: that takes a run-up.
      const carry = car && other?.gives && intoWall > 2 ? .8 * (h.mass ?? 1400) / ((h.mass ?? 1400) + res.struckMass) : 0
      vx += res.normalX * intoWall * (1 - carry)
      vz += res.normalZ * intoWall * (1 - carry)
      if (car) {
        const side = res.normalX * rx + res.normalZ * rz
        const impact = bumperResponse(h, res, intoWall, side, v.impactFace, v.angularVel)
        vx *= impact.retained
        vz *= impact.retained
        v.angularVel = impact.spin
        // Only the closing component springs back. A scrape keeps rolling
        // along the wall and parking pressure cannot build up a bounce.
        if (!res.struckMass && res.collider?.tag !== 'pedestrian') {
          v.recoil = clamp((intoWall - 5) * .19, 0, 5.5)
        }
        // A narrow lamp can pin the centre of the bumper. Under sustained
        // power feed a walking-speed slide along its tangent. The next tick
        // still sweeps the whole hull, so a wall beside the post stays solid.
        const drive = brake ? -brake : throttle
        if (v.driven && !ctl.handbrake && !v.brakeHold && drive * v.impactFace > .1 &&
            Math.hypot(oldSpeed, oldLateral) < 2 && !res.bumper &&
            gatherContacts(world, res.x, res.z, radius, bodies, SKIN) === 1) {
          const post = contactPool[0].collider
          if (post.type === 'circle' && post.r <= .3 && post.tag?.startsWith('streetlight-')) {
            // Default to the nearer edge. Steering breaks a central tie.
            const edge = Math.abs(side) < .25 && Math.abs(ctl.steer) > .1 ? ctl.steer : side
            const sign = Math.sign(drive) * (edge < -1e-5 ? -1 : 1)
            const tx = -res.normalZ * sign, tz = res.normalX * sign
            const push = clamp(1.6 * Math.abs(drive) - (vx * tx + vz * tz), 0, 20 * dt)
            vx += tx * push
            vz += tz * push
          }
        }
      }
    }
    v.speed = vx * fx + vz * fz
    v.lateral = vx * rx + vz * rz
    if (!v.brakeHold && brake > 0.2 && throttle < 0.05 && intoWall > -0.5 && v.impactFace > 0) {
      const escape = (h.escapeBoost ?? 3.2) * brake * dt
      res.x += res.normalX * escape
      res.z += res.normalZ * escape
      if (v.speed > -0.5) v.speed = Math.min(v.speed, -h.accel * 0.15 * brake)
    }
    v.lastImpact = Math.max(0, intoWall)
    v.struckMass = res.struckMass
    v.stuckFrames = (v.stuckFrames || 0) + 1
  } else {
    v.lastImpact = 0
    v.impactFace = 1
    v.struckMass = 0
    v.stuckFrames = 0
  }

  // Suspension receives actual acceleration in the rotating car frame,
  // including a bounded jolt on impact rather than an unbounded delta.
  if (car && dt > 0) {
    const spin = (v.yaw - oldYaw) / dt
    v.longitudinalAccel = clamp((v.speed - oldSpeed) / dt - spin * oldLateral, -24, 24)
    v.lateralAccel = clamp((v.lateral - oldLateral) / dt + spin * oldSpeed, -24, 24)
  }
  v.x = res.x
  v.z = res.z
  if (car && v.mesh?.userData?.wheels?.length === 4) settleChassis(v, world, dt)
  else if (v.kind === 'scooter' && v.mesh?.userData?.wheels?.length === 2) settleScooter(v, world)
  else v.y = res.y
  return v
}
