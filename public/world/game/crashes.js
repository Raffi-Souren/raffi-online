/**
 * RAFFI WORLD — cars hitting cars (crumple-core for the rules).
 *
 * Anything on four wheels that runs into something else ends up here: your
 * car, a patrol car, a cab that was shoved into the one behind it. Both cars
 * are bent where they met, the one that was hit is shoved by weight, and what
 * comes off lands in the street. Each kind of driver decides what a blow does
 * to them: `mesh.userData.struck` is their answer, and a car with nobody in
 * it just slides.
 */
import { state, bus } from '../engine/state.js'
import { resolveCircle } from '../engine/physics.js'
import { player } from './player.js'
import { trafficBodiesOverlap } from './traffic-core.js'
import { damageStage } from './car-damage-core.js'
import { beaten, carCrash, carFrame, crumple, freshBody, throwHubcap } from './crumple-core.js'
import { feelCarImpact } from './feel.js'
import { protectedDamage, takeBlow } from './car-damage.js'

const REPEAT = .35 // seconds before the same two cars can crash again
let deps = null
const slides = new Map()
const alarms = new Map()
let count = 0
let queued = []

/** A sound a moment from now, on the game's clock. */
export function soon(delay, event) {
  queued.push({ at: state.time + delay, event })
}

export function initCrashes(options) {
  deps = options
  slides.clear()
  alarms.clear()
  count = 0
  queued = []
}

export const bodyOf = (mesh) => mesh.userData.crumple ||= freshBody()

export function repairBody(mesh) {
  if (mesh?.userData) mesh.userData.crumple = null
}

const sizeOf = (mesh) => ({ width: mesh.userData.width || 1.82, length: mesh.userData.length || 4.5 })

/** Points round the hull, clockwise from the nose, to find where it touched. */
const RIM = []
for (const s of [-1, -.5, 0, .5, 1]) RIM.push([s, 1], [s, -1])
for (const u of [-.5, 0, .5]) RIM.push([1, u], [-1, u])

function gapTo(collider, x, z) {
  if (collider.type !== 'box') return Math.hypot(x - collider.x, z - collider.z) - (collider.r || 0)
  const dx = x - collider.x, dz = z - collider.z
  const c = Math.cos(collider.ry || 0), s = Math.sin(collider.ry || 0)
  // Colliders turn the other way round from a car's yaw (actor-collisions).
  const lx = Math.abs(dx * c + dz * s) - collider.hx, lz = Math.abs(-dx * s + dz * c) - collider.hz
  return Math.hypot(Math.max(0, lx), Math.max(0, lz)) + Math.min(0, Math.max(lx, lz))
}

/** Where on `car`'s hull it met `collider`: the middle of the touching edge. */
export function touchPoint(car, collider, size) {
  const sin = Math.sin(car.yaw), cos = Math.cos(car.yaw)
  let best = Infinity
  const points = RIM.map(([s, u]) => {
    const lx = s * size.width / 2, lz = u * size.length / 2
    const x = car.x + lx * cos + lz * sin, z = car.z - lx * sin + lz * cos
    const gap = gapTo(collider, x, z)
    if (gap < best) best = gap
    return { x, z, gap }
  })
  let x = 0, z = 0, n = 0
  for (const point of points) if (point.gap < best + .14) { x += point.x; z += point.z; n++ }
  return { x: x / n, z: z / n }
}

/** Bends one car at a place in the street, and drops what that breaks. */
export function bendCar(mesh, car, point, closing) {
  const broke = crumple(bodyOf(mesh), carFrame(car, point.x, point.z), closing, sizeOf(mesh))
  for (const { part, at } of broke) bus.emit('wreck-part', { mesh, part, at, x: point.x, z: point.z, speed: closing })
  return broke
}

/** Every dented car on the street, with whoever keeps its damage. */
export function beatenCars() {
  const list = []
  for (const mesh of deps?.scene.children || []) {
    if (!mesh.visible || !mesh.userData.crumple) continue
    const owner = rideOf(mesh) || mesh.userData.driver
    if (owner) list.push({ mesh, owner })
  }
  return list
}

/** The ride record behind a mesh, if the street knows it. */
const rideOf = (mesh) => deps?.vehicles.find((ride) => ride.mesh === mesh) || null

/** A turn of the wheel nobody asked for: the push lands in the car's own frame. */
export function shoveDriven(car, push, spin) {
  const sin = Math.sin(car.yaw), cos = Math.cos(car.yaw)
  car.speed += push.x * sin + push.z * cos
  car.lateral = (car.lateral || 0) + push.x * cos - push.z * sin
  car.angularVel = (car.angularVel || 0) + spin
  // The tyres have let go for a moment (engine/physics): catch it if you can.
  car.loose = Math.max(car.loose || 0, Math.min(1.1, Math.abs(spin) * .38 + Math.hypot(push.x, push.z) * .025))
}

/**
 * One car has run into another at `closing` m/s. `hitter` is a car state with
 * its mesh; `normal` points from the struck car to the hitter. Returns the
 * blow, or null if these two have only just met.
 */
export function crash(hitter, mesh, { point, normal, closing, by = null }) {
  if (!(closing > 1.2) || !mesh?.userData) return null
  const ud = mesh.userData
  const last = ud.crashedWith
  if (last && last.mesh === hitter.mesh && state.time - last.time < REPEAT) return null
  ud.crashedWith = { mesh: hitter.mesh, time: state.time }
  const ride = rideOf(mesh)
  const owner = ride || ud.driver || null
  const struck = { x: mesh.position.x, z: mesh.position.z, yaw: mesh.rotation.y, mass: ud.handling?.mass, damage: owner?.damage || 0, ...sizeOf(mesh) }
  const blow = carCrash({ hitter: { mass: hitter.mesh.userData.handling?.mass }, struck, point, normal, closing })
  bendCar(mesh, struck, point, closing)
  const mine = ride && ride === player.vehicle
  if (owner) owner.damage = mine ? protectedDamage(owner, blow.struckDamage) : beaten(owner.damage, closing, by === 'shunt' ? .6 : 1)
  if (mine) {
    shoveDriven(ride, blow.push, blow.spin)
    feelCarImpact(closing, ride, true, normal)
    takeBlow(ride)
  } else if (ud.struck) ud.struck(blow, hitter, by)
  else if (ride && ud.gives) slide(ride, blow)
  const wrecked = damageStage(struck.damage) !== 'wrecked' && damageStage(owner?.damage) === 'wrecked'
  count++
  bus.emit('crash', { x: point.x, z: point.z, speed: closing, by, mesh, wrecked, yours: by === 'player' || !!mine })
  return blow
}

/**
 * Call after a car has taken its step (engine/physics stepVehicle): bends it
 * if it hit something and passes the blow on if that was another car.
 */
export function carContact(car, by) {
  const speed = car.lastImpact || 0
  const c = car.lastCollider
  if (!c || !(speed > 1.2) || c.tag === 'pedestrian') return null
  const normal = { x: car.lastNormalX, z: car.lastNormalZ }
  const point = touchPoint(car, c, sizeOf(car.mesh))
  const other = c.tag === 'vehicle' ? c.source : null
  // Held against a wall is one crash, not one per tick.
  const fresh = car.bentOn !== c && (!other || car.bentOn?.source !== other)
  if (fresh || state.time - (car.bentAt ?? -Infinity) > .4) {
    if (fresh || speed > 4) bendCar(car.mesh, car, point, other ? speed * .85 : speed)
    car.bentAt = state.time
  }
  car.bentOn = c
  if (other) return crash(car, other, { point, normal, closing: speed, by })
  if (fresh && speed > 3 && by !== 'player') bus.emit('crash', { x: point.x, z: point.z, speed, by, mesh: car.mesh })
  return null
}

/** Once clear of everything, the next touch counts as a new one. */
export function settleContact(car) {
  if (!car.lastCollider && car.bentOn && state.time - (car.bentAt ?? 0) > .25) car.bentOn = null
}

const PUSH = 1.2 // m/s, a walking pace; no alarm, no dent

/**
 * Two stopped cars can pin yours between them, each waiting for you to move.
 * Keep the pedal down against one for a moment and it rolls: walking pace, no
 * dent, and only while you push. Patrol cars hold, so a box-in is a box-in.
 */
export function leanOnCar(car, dt) {
  const body = car.lastCollider, drive = car.push || 0
  // Is the pedal pushing against a face that points this way?
  const into = (x, z) => -drive * (Math.sin(car.yaw) * x + Math.cos(car.yaw) * z) > .1
  const ride = body?.tag === 'vehicle' && body.gives && !body.source.userData.driver && into(car.lastNormalX, car.lastNormalZ) ? rideOf(body.source) : null
  // The bumpers part and meet again as it rolls: that is all one push.
  if (ride) car.leaningOn = { ride, x: car.lastNormalX, z: car.lastNormalZ, until: state.time + .6 }
  const on = car.leaningOn
  if (!on || state.time > on.until || on.ride.occupied || !into(on.x, on.z)) {
    car.leaningOn = null
    car.leaned = 0
    return
  }
  car.leaned = (car.leaned || 0) + dt
  if (!ride || car.leaned < .7 || Math.abs(car.speed) > 2) return
  const { vx = 0, vz = 0, struck } = on.ride.mesh.userData
  const more = PUSH + vx * on.x + vz * on.z
  if (more < .02) return
  const blow = { push: { x: -on.x * more, z: -on.z * more }, spin: 0 }
  if (struck) struck(blow, car, 'push')
  else slide(on.ride, blow, car.mesh)
}

/** Leaning hard on the tyres throws a hubcap now and then: once a wheel. */
export function corneringLoad(car, dt) {
  if (!(Math.abs(car.speed) > 11) || !((car.slip || 0) > .55)) { car.leaning = 0; return }
  car.leaning = (car.leaning || 0) + dt
  if (car.leaning < .5) return
  car.leaning = -4
  const side = Math.sign(car.lateral || 1)
  const off = throwHubcap(bodyOf(car.mesh), side)
  if (off) bus.emit('wreck-part', { mesh: car.mesh, ...off, x: car.x, z: car.z, speed: Math.abs(car.speed) * .5, rolling: true })
}

/** Nobody at the wheel: it goes where it was pushed until the tyres stop it. */
function slide(ride, { push, spin }, pusher = null) {
  const was = slides.get(ride)
  slides.set(ride, { vx: (was?.vx || 0) + push.x, vz: (was?.vz || 0) + push.z, spin: spin + (was?.spin || 0), pusher })
  if (Math.hypot(push.x, push.z) > 1.4 && !alarms.has(ride)) alarms.set(ride, { until: state.time + 6, next: state.time + .5 })
}

/** Is there room for a car here? Walls first, then everything else on wheels. */
export function roomFor(pose, size, ignore = []) {
  const radius = size.width / 2 + .04
  const reach = Math.max(0, size.length / 2 - radius)
  for (const at of [-reach, 0, reach]) {
    if (resolveCircle(deps.collision, pose.x + Math.sin(pose.yaw) * at, pose.z + Math.cos(pose.yaw) * at, radius, 2).hit) return { wall: true }
  }
  const body = { ...pose, ...size }
  for (const object of deps.scene.children) {
    const info = object.userData
    if (!object.visible || info.replayGhost || !(info.width > 1.2 && info.length > 2) || ignore.includes(object)) continue
    if (Math.abs(object.position.x - pose.x) > 9 || Math.abs(object.position.z - pose.z) > 9) continue
    if (trafficBodiesOverlap(body, { x: object.position.x, z: object.position.z, yaw: object.rotation.y, width: info.width, length: info.length }, 0)) return { mesh: object }
  }
  return null
}

/** Passes a sliding car's leftover speed to whatever it slid into. */
export function passOn(car, mesh, vx, vz, by) {
  const speed = Math.hypot(vx, vz)
  const normal = { x: -vx / (speed || 1), z: -vz / (speed || 1) }
  const info = mesh.userData
  const collider = { type: 'box', x: mesh.position.x, z: mesh.position.z, hx: info.width / 2, hz: info.length / 2, ry: -mesh.rotation.y }
  const point = touchPoint(car, collider, sizeOf(car.mesh))
  bendCar(car.mesh, car, point, speed * .85)
  return crash(car, mesh, { point, normal, closing: speed, by })
}

const FRICTION = 5.5 // locked wheels, a car length or two for a hard one
export function updateCrashes(dt) {
  if (!deps || !(dt > 0)) return
  if (queued.length) {
    const due = queued.filter((item) => item.at <= state.time)
    if (due.length) queued = queued.filter((item) => item.at > state.time)
    for (const { event } of due) bus.emit('street-sfx', event)
  }
  for (const [ride, s] of slides) {
    if (ride.occupied || !ride.mesh.parent) { slides.delete(ride); continue }
    const speed = Math.hypot(s.vx, s.vz), left = Math.max(0, speed - FRICTION * dt)
    if (speed > 1e-6) { s.vx *= left / speed; s.vz *= left / speed }
    s.spin *= Math.exp(-4.5 * dt)
    const next = { x: ride.x + s.vx * dt, z: ride.z + s.vz * dt, yaw: ride.yaw + s.spin * dt }
    const hit = roomFor(next, sizeOf(ride.mesh), [ride.mesh, s.pusher])
    if (hit) {
      // The car that did it is still leaning on the back of this one.
      const pusher = hit.mesh && hit.mesh === ride.mesh.userData.crashedWith?.mesh
      if (hit.mesh && !pusher && left > 1.2) passOn(ride, hit.mesh, s.vx, s.vz, 'shunt')
      if (hit.wall && left > 2) bendCar(ride.mesh, ride, { x: ride.x + s.vx / speed * 1.6, z: ride.z + s.vz / speed * 1.6 }, left)
      if (!pusher) s.vx = s.vz = s.spin = 0
    }
    if (!hit) {
      Object.assign(ride, next)
      ride.mesh.position.set(ride.x, ride.y || 0, ride.z)
      ride.mesh.rotation.y = ride.yaw
    }
    ride.mesh.userData.vx = s.vx
    ride.mesh.userData.vz = s.vz
    if (Math.hypot(s.vx, s.vz) < .15 && Math.abs(s.spin) < .05) {
      slides.delete(ride)
      ride.mesh.userData.vx = ride.mesh.userData.vz = 0
    }
  }
  // A parked car minds being hit, and says so.
  for (const [ride, alarm] of alarms) {
    if (ride.occupied || state.time > alarm.until || !ride.mesh.parent) { alarms.delete(ride); continue }
    if (state.time < alarm.next) continue
    alarm.next = state.time + .42
    bus.emit('street-sfx', { id: 'car-alarm', x: ride.x, z: ride.z, reach: 70, rate: (alarm.high = !alarm.high) ? 1.26 : 1 })
  }
}

export function crashSnapshot() {
  return { crashes: count, sliding: slides.size, alarms: alarms.size, lost: player.vehicle?.mesh?.userData.crumple?.lost || 0,
    zones: player.vehicle?.mesh?.userData.crumple?.zones.map((zone) => +zone.toFixed(3)) || null }
}
