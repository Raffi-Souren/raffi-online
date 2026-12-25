/**
 * Small pooled street fleet. Claimed cars become ordinary parked/player rides
 * permanently, and so does a car shunted out of its lane that cannot rejoin it.
 */
import { state, data, device } from '../engine/state.js'
import { resolveCircle } from '../engine/physics.js'
import { spawnVehicle, player } from './player.js'
import { createTrafficCabins } from '../gen/traffic-cabins.js'
import { animateVehicle } from '../gen/vehicles.js'
import { bendCar, passOn, repairBody, soon } from './crashes.js'
import { limp } from './crumple-core.js'
import { createTrafficFleet, stepTraffic, claimTrafficCar, shoveTrafficCar, trafficSummary, trafficEnvelope, trafficSegmentClear, trafficBodiesOverlap } from './traffic-core.js'

let deps = null, fleet = null, cabins = null, recycle = 0
let envelope = { width: 1.9, length: 4.6 }
const rides = new Map()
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
  deps = options
  const cfg = data.traffic
  if (!cfg || !deps.graph || !deps.collision) return
  envelope = trafficEnvelope(data.vehicles.archetypes, cfg.archetypes)
  fleet = createTrafficFleet(deps.graph, cfg, state.seed + ':traffic', device.mobile ? cfg.count.mobile : cfg.count.desktop, allowedSegment)
  cabins = createTrafficCabins(deps.scene, deps.atlas, fleet.cars.length + 4)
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
    car.index = index
    hire(car, ride)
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
    list.push({ id: rideId(ride), mesh: ride.mesh, x: ride.x, z: ride.z, yaw: ride.yaw, speed: Math.max(0, ride.speed || 0), width: ride.mesh.userData.width || 1.8, length: ride.mesh.userData.length || 4.5 })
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
    list.push({ id: 'vehicle:' + object.id, mesh: object, x: object.position.x, z: object.position.z, yaw: object.rotation.y, speed: Math.max(0, info.speed || 0), width: info.width, length: info.length })
  }
  if (!player.vehicle) list.push({ id: 'player', x: state.player.x, z: state.player.z, radius: 0.5, type: 'pedestrian' })
  return list
}

/**
 * What a blow does to someone just driving along (crashes.js): the car is
 * shoved out of its lane, limps on if it still can, and leans on the horn.
 */
function hire(car, ride) {
  ride.mesh.userData.struck = (blow, hitter, by) => {
    // A long push is one complaint, not one per tick.
    const nagged = by === 'push' && car.shove
    car.limp = limp(ride.damage)
    shoveTrafficCar(fleet, car.id, blow.push.x, blow.push.z, blow.spin, rideId(hitter))
    ride.mesh.userData.vx = car.shove?.vx || 0
    ride.mesh.userData.vz = car.shove?.vz || 0
    if (car.limp && !car.automatic && !nagged) soon(.45 + car.index % 5 * .12, { id: 'car-horn', x: car.x, z: car.z, reach: 80 })
  }
}
function letGo(ride) {
  ride.traffic = false
  delete ride.mesh.userData.struck
  ride.mesh.userData.vx = ride.mesh.userData.vz = 0
}
/** A shoved car that slid into something hands on the speed it had left. */
function passKnocks() {
  const knocks = fleet.knocks
  if (!knocks?.length) return
  fleet.knocks = []
  for (const { car, other, vx, vz } of knocks) {
    const ride = rides.get(car.id), speed = Math.hypot(vx, vz)
    if (!ride) continue
    Object.assign(ride, { x: car.x, z: car.z, yaw: car.yaw })
    const mesh = other && (rides.get(other.id)?.mesh || other.mesh)
    if (mesh) passOn(ride, mesh, vx, vz, 'shunt')
    else if (!other) bendCar(ride.mesh, ride, { x: car.x + vx / speed * 1.6, z: car.z + vz / speed * 1.6 }, speed)
  }
}
export function updateTraffic(dt) {
  if (!fleet || state.paused || state.interior || !Number.isFinite(dt) || dt <= 0) return
  for (const car of fleet.cars) {
    const ride = rides.get(car.id)
    if (ride?.occupied && !car.claimed) { claimTrafficCar(fleet, car.id); letGo(ride) }
  }
  stepTraffic(fleet, data.traffic, dt, obstacles(), (pose, car) => !clearPose(pose, car))
  passKnocks()
  for (const car of fleet.cars) {
    const ride = rides.get(car.id)
    if (!ride || car.claimed) continue
    if (!car.active) {
      // Left where it stopped. From here it is a parked car like any other,
      // until you are far enough away for someone to have towed it.
      if (ride.traffic) { Object.assign(ride, { x: car.x, z: car.z, yaw: car.yaw, speed: 0 }); ride.mesh.position.set(car.x, 0, car.z); ride.mesh.rotation.y = car.yaw; letGo(ride) }
      if (car.abandoned && !ride.occupied && Math.hypot(ride.x - state.player.x, ride.z - state.player.z) > (data.traffic.towDistance ?? 240)) recycleCar(car)
      continue
    }
    const oldYaw = ride.yaw
    // Brake lights whenever the car is slowing, not only once it has stopped.
    const slowing = (ride.speed || 0) - car.speed > 0.6 * dt
    ride.x = car.x; ride.z = car.z; ride.yaw = car.yaw; ride.speed = car.speed; ride.traffic = car.active
    ride.mesh.position.set(car.x, 0, car.z); ride.mesh.rotation.y = car.yaw
    ride.mesh.userData.vx = car.shove ? car.shove.vx : Math.sin(car.yaw) * car.speed
    ride.mesh.userData.vz = car.shove ? car.shove.vz : Math.cos(car.yaw) * car.speed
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
  Object.assign(car, fresh, { id, width, length, junctions, drive: car.drive, offset: 0, offsetTarget: 0, yawOffset: 0, shove: null, limp: 1, abandoned: false, index: car.index })
  const ride = rides.get(id)
  ride.damage = 0
  ride.traffic = true
  repairBody(ride.mesh)
  hire(car, ride)
}
// The pack shares the existing driver batch, with its own lane planner.
export function setRaceRival(rivals) {
  for (const [id, ride] of rides) if (ride.mesh.userData.raceRival) rides.delete(id)
  if (rivals) for (const rival of Array.isArray(rivals) ? rivals : [rivals]) rides.set(rival.id, rival)
}
export function updateTrafficCabins(camera) {
  cabins?.update(rides.values(), camera)
}
export function trafficSnapshot() {
  if (!fleet) return { active: 0, moving: 0, cars: [] }
  return { ...trafficSummary(fleet), networkEdges: fleet.network.edges.size, cars: fleet.cars.filter((car) => rides.has(car.id)).map((car) => ({ id: car.id, x: car.x, z: car.z, yaw: car.yaw, speed: car.speed, width: car.width, length: car.length, active: car.active, automatic: !!car.automatic, claimed: car.claimed, waiting: car.waiting, reason: car.reason, progress: car.progress, junctionEntry: car.path?.entry, local: Boolean(car.path?.edge.local), junctions: car.junctions, from: car.path?.from, to: car.path?.to, next: car.path?.next, turn: car.path?.turn, shunted: Boolean(car.shove), damage: rides.get(car.id).damage || 0, abandoned: Boolean(car.abandoned), granted: fleet.reservations.get(car.id) === car.path?.to })) }
}
