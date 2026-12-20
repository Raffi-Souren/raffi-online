/**
 * Small pooled street fleet. Claimed cars become ordinary parked/player rides
 * permanently, and so does a car shunted out of its lane that cannot rejoin it.
 */
import { state, data, device } from '../engine/state.js'
import { resolveCircle } from '../engine/physics.js'
import { spawnVehicle, player } from './player.js'
import { createTrafficCabins } from '../gen/traffic-cabins.js'
import { animateVehicle } from '../gen/vehicles.js'
import { createTrafficFleet, stepTraffic, claimTrafficCar, shoveTrafficCar, trafficSummary, trafficEnvelope, trafficSegmentClear, trafficBodiesOverlap } from './traffic-core.js'

let deps = null, fleet = null, cabins = null, recycle = 0
let envelope = { width: 1.9, length: 4.6 }
const rides = new Map()
const lastShove = new Map()
function clearPose(pose, car) {
  const radius = car.width / 2 + 0.08
  const length = Math.max(0, car.length / 2 - radius)
  for (const shift of [-length, 0, length]) {
    const x = pose.x + Math.sin(pose.yaw) * shift, z = pose.z + Math.cos(pose.yaw) * shift
    const resolved = resolveCircle(deps.collision, x, z, radius, 2)
    if (resolved.hit) return false
  }
  return true
}
function allowedSegment(segment) {
  return trafficSegmentClear(segment, data.traffic, envelope, clearPose)
}
export function initTraffic(options) {
  cabins?.dispose()
  cabins = fleet = null
  rides.clear()
  lastShove.clear()
  deps = options
  const cfg = data.traffic
  if (!cfg || !deps.graph || !deps.collision) return
  envelope = trafficEnvelope(data.vehicles.archetypes, cfg.archetypes)
  fleet = createTrafficFleet(deps.graph, cfg, state.seed + ':traffic', device.mobile ? cfg.count.mobile : cfg.count.desktop, allowedSegment)
  cabins = createTrafficCabins(deps.scene, deps.atlas, fleet.cars.length + 1)
  for (const [index, car] of fleet.cars.entries()) {
    const archetype = cfg.archetypes[index % cfg.archetypes.length]
    const ride = spawnVehicle(deps.scene, deps.materials, deps.atlas, archetype, car.x, car.z, car.yaw, state.seed + ':' + car.id)
    if (!ride) { car.active = false; continue }
    ride.id = car.id; ride.traffic = true
    ride.driverLook = index % 4
    ride.automatic = car.automatic = archetype === 'rideshare-sedan'
    car.width = ride.mesh.userData.width || car.width; car.length = ride.mesh.userData.length || car.length
    // Traffic must never spawn over the user, another ride, or a solid street fixture.
    if (!clearPose(car, car) || deps.vehicles.some((other) => trafficBodiesOverlap(car, other)) || Math.hypot(state.player.x - car.x, state.player.z - car.z) < 5) {
      ride.mesh.removeFromParent(); ride.mesh.geometry?.dispose(); car.active = false; continue
    }
    rides.set(car.id, ride); deps.vehicles.push(ride)
  }
}
const rideId = (ride) => ride.id || 'parked:' + ride.mesh.id
function obstacles() {
  const list = []
  const known = new Set()
  for (const ride of deps.vehicles) {
    known.add(ride.mesh)
    if (ride.traffic && !ride.occupied) continue
    if (!ride.mesh.visible) continue
    list.push({ id: rideId(ride), x: ride.x, z: ride.z, yaw: ride.yaw, speed: Math.max(0, ride.speed || 0), width: ride.mesh.userData.width || 1.8, length: ride.mesh.userData.length || 4.5 })
  }
  for (const object of deps.scene.children) {
    if (!object.visible) continue
    const info = object.userData || {}
    if (['biped', 'quadruped'].includes(info.rig)) {
      list.push({ id: 'walker:' + object.id, x: object.position.x, z: object.position.z, radius: info.rig === 'quadruped' ? 0.6 : 0.45, type: 'pedestrian' })
      continue
    }
    // Any other car on the street (pursuit units, mission rides) is in the way
    // too; the old list only knew parked and player cars, so traffic drove
    // through police cruisers.
    if (known.has(object) || info.replayGhost || !(info.width > 1.2 && info.length > 2) || Math.abs(object.position.y) > 2) continue
    list.push({ id: 'vehicle:' + object.id, x: object.position.x, z: object.position.z, yaw: object.rotation.y, speed: Math.max(0, info.speed || 0), width: info.width, length: info.length })
  }
  if (!player.vehicle) list.push({ id: 'player', x: state.player.x, z: state.player.z, radius: 0.5, type: 'pedestrian' })
  return list
}

/**
 * A ride driven into a traffic car shunts it: along the line between the two
 * cars, harder for a heavier rammer, with spin for an off-centre hit. The
 * collision itself already stopped the rammer; this is the other car's half.
 */
function shuntFromImpact() {
  const v = player.vehicle
  if (!v || v.kind === 'skateboard' || v.kind === 'scooter' || !(v.lastImpact > 1.2)) return
  const body = { x: v.x, z: v.z, yaw: v.yaw, width: v.mesh.userData.width || 1.8, length: v.mesh.userData.length || 4.5 }
  let target = null, best = Infinity
  for (const car of fleet.cars) {
    if (!car.active || car.shove || Math.abs(car.x - v.x) > 9 || Math.abs(car.z - v.z) > 9) continue
    if (!trafficBodiesOverlap(body, car, 0.5)) continue
    const d = Math.hypot(car.x - v.x, car.z - v.z)
    if (d < best) { best = d; target = car }
  }
  if (!target || state.time - (lastShove.get(target.id) ?? -Infinity) < 0.4) return
  lastShove.set(target.id, state.time)
  const nx = (target.x - v.x) / (best || 1), nz = (target.z - v.z) / (best || 1)
  const rammer = v.handling?.mass || 1400
  const struck = data.vehicles.archetypes[rides.get(target.id)?.archetypeId]?.handling?.mass || 1400
  const speed = Math.min(14, v.lastImpact * (2 * rammer / (rammer + struck)) * 0.65)
  // Off-centre hits turn the struck car about its middle.
  const fx = Math.sin(target.yaw), fz = Math.cos(target.yaw)
  const lever = ((v.x - target.x) * fx + (v.z - target.z) * fz) / Math.max(1, target.length / 2)
  const sideways = nx * Math.cos(target.yaw) - nz * Math.sin(target.yaw)
  const spin = Math.max(-2.2, Math.min(2.2, -lever * sideways * speed * 0.35))
  shoveTrafficCar(fleet, target.id, nx * speed, nz * speed, spin, rideId(v))
}
export function updateTraffic(dt) {
  if (!fleet || state.paused || state.interior || !Number.isFinite(dt) || dt <= 0) return
  for (const car of fleet.cars) {
    const ride = rides.get(car.id)
    if (ride?.occupied && !car.claimed) { claimTrafficCar(fleet, car.id); ride.traffic = false }
  }
  shuntFromImpact()
  stepTraffic(fleet, data.traffic, dt, obstacles(), (pose, car) => !clearPose(pose, car))
  for (const car of fleet.cars) {
    const ride = rides.get(car.id)
    if (!ride || car.claimed) continue
    const oldYaw = ride.yaw
    // Brake lights whenever the car is slowing, not only once it has stopped.
    const slowing = (ride.speed || 0) - car.speed > 0.6 * dt
    ride.x = car.x; ride.z = car.z; ride.yaw = car.yaw; ride.speed = car.speed; ride.traffic = car.active
    ride.mesh.position.set(car.x, 0, car.z); ride.mesh.rotation.y = car.yaw
    const yawDelta = Math.atan2(Math.sin(car.yaw - oldYaw), Math.cos(car.yaw - oldYaw))
    animateVehicle(ride.mesh, dt, car.speed, Math.max(-1, Math.min(1, yawDelta * 10)), slowing || car.speed < 0.5)
    if (car.active && car.waiting > data.traffic.stuckSeconds && Math.hypot(car.x - state.player.x, car.z - state.player.z) > data.traffic.despawnDistance) recycleCar(car)
  }
}
function recycleCar(car) {
  const fresh = createTrafficFleet(deps.graph, { ...data.traffic, opening: null }, state.seed + ':traffic-recycle:' + recycle++, 1, allowedSegment).cars[0]
  if (!fresh || !clearPose(fresh, car) || Math.hypot(fresh.x - state.player.x, fresh.z - state.player.z) < data.traffic.despawnDistance || deps.vehicles.some((ride) => Math.hypot(ride.x - fresh.x, ride.z - fresh.z) < 12)) return
  fleet.reservations.delete(car.id)
  const id = car.id, width = car.width, length = car.length, junctions = car.junctions
  Object.assign(car, fresh, { id, width, length, junctions, drive: car.drive, offset: 0, offsetTarget: 0, yawOffset: 0, shove: null })
}
// The race car shares the driver's batch but keeps its own lane planner.
export function setRaceRival(ride) {
  if (ride) rides.set('street-rival', ride)
  else rides.delete('street-rival')
}
export function updateTrafficCabins(camera) {
  cabins?.update(rides.values(), camera)
}
export function trafficSnapshot() {
  if (!fleet) return { active: 0, moving: 0, cars: [] }
  return { ...trafficSummary(fleet), networkEdges: fleet.network.edges.size, cars: fleet.cars.filter((car) => rides.has(car.id)).map((car) => ({ id: car.id, x: car.x, z: car.z, yaw: car.yaw, speed: car.speed, width: car.width, length: car.length, active: car.active, automatic: !!car.automatic, claimed: car.claimed, waiting: car.waiting, reason: car.reason, progress: car.progress, junctionEntry: car.path?.entry, local: Boolean(car.path?.edge.local), junctions: car.junctions, from: car.path?.from, to: car.path?.to, next: car.path?.next, turn: car.path?.turn, shunted: Boolean(car.shove), abandoned: Boolean(car.abandoned), granted: fleet.reservations.get(car.id) === car.path?.to })) }
}
