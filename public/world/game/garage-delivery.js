import { actorCollisionBodies } from '../engine/actor-collisions.js'
import { data, state } from '../engine/state.js'
import { animateVehicle, paintVehicle } from '../gen/vehicles.js'
import { garageHandling, garageId, garageOwns } from './garage-core.js'
import { hookClearance } from './hicks-core.js'
import { player, spawnVehicle } from './player.js'

export const repairPrice = damage => Math.ceil(20 * Math.min(1, Math.max(0, damage || 0)))

export function fitGarageParts(ride, profile) {
  const id = garageId(ride)
  const base = data.vehicles.archetypes[ride.archetypeId]?.handling
  const owned = id === ride.archetypeId && garageOwns(profile, id)
  if (!base || (!ride.streetTires && !owned)) return
  const tuned = owned ? garageHandling(profile, id, base) : base
  ride.handling = ride.streetTires
    ? { ...tuned, grip: base.grip * 1.12, steerFalloff: Math.min(base.steerFalloff, .45) }
    : tuned
  ride.damagedHandling = null
}

// Release from a row alongside the original GT, never over a walker or an
// occupied space. Check before moving a single vehicle or creating a mesh.
export function callCar({ scene, vehicles, materials, atlas, collision, profile }, id) {
  if (!garageOwns(profile, id)) return null
  let ride = vehicles.find(v => garageId(v) === id)
  if (ride && (ride.archetypeId !== id || ride.missionId || ride.traffic || (ride.occupied && ride !== player.vehicle))) return null
  const { at, yaw } = data.world.landmarks.find(l => l.id === 'crib-garage').rides.find(r => r.id === 'crib-car')
  const shape = data.vehicles.archetypes[id].silhouette
  const slot = { width: shape.width + .2, length: shape.length + .3, yaw }
  // Fitting tires or paint can deliver a car without mounting it.
  const onFoot = !player.vehicle && { x: state.player.x, z: state.player.z, r: .5 }
  const objects = scene.children.filter(o => o !== ride?.mesh)
  // Only the original spot faces the gap in the storefront. Additional
  // spaces sit inside the forecourt, set back from the subway entrance.
  for (const [dx, dz] of [[0,0], [-8,-7.5], [-8,-11], [-8,-4], [-15,-7.5], [-15,-11], [-15,-4]]) {
    // A reload recreates the starter here even if it was driven away.
    if (!dx && id !== 'grand-tourer') continue
    const x = at.x + dx, z = at.z + dz
    const pose = { ...slot, x, z }
    if (onFoot && !hookClearance(pose, [onFoot])) continue
    if (!hookClearance(pose, collision.query(x, z, 9)) ||
        !hookClearance(pose, actorCollisionBodies(objects, x, z, player.group, 10))) continue
    if (!ride) {
      const key = 'garage-' + id
      ride = spawnVehicle(scene, materials, atlas, id, x, z, yaw, key)
      if (!ride) return null
      ride.id = key
      paintVehicle(ride.mesh, ...data.vehicles.archetypes[id].colors[0])
      vehicles.push(ride)
    }
    Object.assign(ride, { x, z, yaw, y: 0, speed: 0, lateral: 0, angularVel: 0, wheel: 0, slip: 0,
      steeringAngle: 0, groundRoll: 0, groundPitch: 0, longitudinalAccel: 0, lateralAccel: 0 })
    ride.mesh.position.set(x, 0, z)
    ride.mesh.rotation.set(0, yaw, 0)
    fitGarageParts(ride, profile)
    animateVehicle(ride.mesh, 0, 0, 0, false, ride)
    return ride
  }
  return null
}
