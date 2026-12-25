/**
 * RAFFI WORLD — a board or a kick scooter left in the road.
 *
 * With nobody on it there is no weight to speak of, so it never holds a car.
 * A slow bumper walks it along and off to the nearer side. A quick one knocks
 * it clear, and a scooter lands on its side with a clatter. It bends nothing,
 * walls still stop it, and it is there to pick up and ride again.
 */
import { bus } from '../engine/state.js'
import { resolveCircle } from '../engine/physics.js'
import { actorCollisionBodies } from '../engine/actor-collisions.js'

/** Room each one needs, how far over it goes, and how far that lifts its middle, metres.
 * At this angle a scooter rests on the edge of its deck and the end of its bar. */
const LIGHT = {
  scooter: { room: .42, tip: 1.44, lift: .175 },
  skateboard: { room: .32, tip: 0, lift: 0 },
}
const FRICTION = 6.5 // m/s², metal on asphalt
const KNOCK = 2.4    // m/s: slower than this it is only walked along
const MOST = 9       // m/s it can be sent off at
const FALL = .3      // seconds to go over

let deps = null
const moving = new Map()

export function initLightRides(options) {
  deps = options
  moving.clear()
}

const loose = (ride) => (ride.occupied || !ride.mesh?.visible || !ride.mesh.parent ? null : LIGHT[ride.kind] || null)

/** False for a ride a car simply carries off. Somebody standing on one makes it solid again. */
export function holdsCar(body) {
  if (!(body.source?.userData.kind in LIGHT)) return true
  const ride = deps?.vehicles.find(({ mesh }) => mesh === body.source)
  return !ride || !loose(ride)
}

/** Walls, and everything on wheels that would stop it. */
function place(ride, light, x, z, pusher = null) {
  const near = actorCollisionBodies(deps.scene.children, x, z, ride.mesh, 4, ride.y || 0)
    .filter((body) => body.tag === 'vehicle' && body.source !== pusher && holdsCar(body))
  return resolveCircle(deps.collision, x, z, light.room, 4, near)
}

function pose(ride, light, over = Math.abs(ride.mesh.rotation.z) / (light.tip || 1), side = Math.sign(ride.mesh.rotation.z)) {
  ride.mesh.position.set(ride.x, (ride.y || 0) + light.lift * over ** 2, ride.z)
  ride.mesh.rotation.set(light.tip && over ? 0 : ride.mesh.rotation.x, ride.yaw, light.tip * over * side, 'YXZ')
}

/** Call after a car has taken its step: whatever light ride its hull has reached goes with it. */
export function pushLight(car, dt) {
  if (!deps || !(dt > 0)) return
  const { width = 1.82, length = 4.5 } = car.mesh.userData
  const sin = Math.sin(car.yaw), cos = Math.cos(car.yaw), lateral = car.lateral || 0
  const speed = Math.hypot(car.speed, lateral)
  for (const ride of deps.vehicles) {
    const light = loose(ride)
    if (!light || ride === car || Math.abs((ride.y || 0) - (car.y || 0)) > 1.2) continue
    const dx = ride.x - car.x, dz = ride.z - car.z
    // In the car's own frame: out from its flank, and along to its nose.
    const u = dx * cos - dz * sin, v = dx * sin + dz * cos
    const overU = width / 2 + light.room - Math.abs(u), overV = length / 2 + light.room - Math.abs(v)
    if (overU <= 0 || overV <= 0) continue
    const side = Math.sign(u) || 1, end = Math.sign(v) || 1, drift = 1.2 + speed * .35
    // Out the near way, no faster than it could be shoved, so a ride caught
    // against a wall is squeezed to one side instead of jumping there.
    const most = (speed + 2.2) * 1.2 * dt, flank = overU < overV
    const du = side * (flank ? Math.min(overU, most) : drift * dt), dv = flank ? 0 : end * Math.min(overV, most)
    const at = place(ride, light, ride.x + du * cos + dv * sin, ride.z - du * sin + dv * cos, car.mesh)
    ride.x = at.x; ride.z = at.z; ride.y = at.y
    const off = side * (flank ? Math.abs(lateral) + .5 : drift), on = flank ? 0 : car.speed
    const scale = Math.min(1, MOST / Math.hypot(off, on))
    const was = moving.get(ride)
    const now = was || { over: light.tip ? Math.abs(ride.mesh.rotation.z) / light.tip : 0, tipping: false, way: 0, hard: 0 }
    now.vx = (on * sin + off * cos) * scale
    now.vz = (on * cos - off * sin) * scale
    now.spin = -side * end * (.5 + speed * .3)
    if (speed > KNOCK && !now.tipping && now.over < 1) {
      now.tipping = true
      now.hard = speed
      // It goes over the way it was pushed, seen from the ride itself.
      now.way = -Math.sign(now.vx * Math.cos(ride.yaw) - now.vz * Math.sin(ride.yaw)) || 1
      if (!light.tip) { now.over = 1; clatter(ride, now) }
    }
    moving.set(ride, now)
    pose(ride, light, now.over, now.way || Math.sign(ride.mesh.rotation.z) || 1)
  }
}

function clatter(ride, { hard }) {
  const [id, rate] = ride.kind === 'scooter' ? ['bumper-drop', 1.22] : ['skate-land', 1]
  bus.emit('street-sfx', { id, x: ride.x, z: ride.z, reach: 46, rate, gain: Math.min(1, .45 + hard * .05) })
}

/** What was sent off goes on alone until the road stops it. */
export function updateLightRides(dt) {
  if (!deps || !(dt > 0)) return
  for (const [ride, now] of moving) {
    const light = loose(ride)
    if (!light) { moving.delete(ride); continue }
    const speed = Math.hypot(now.vx, now.vz), left = Math.max(0, speed - FRICTION * dt)
    if (speed > 0) { now.vx *= left / speed; now.vz *= left / speed }
    now.spin *= Math.exp(-3.4 * dt)
    const at = place(ride, light, ride.x + now.vx * dt, ride.z + now.vz * dt)
    if (at.hit) {
      const into = now.vx * at.normalX + now.vz * at.normalZ
      if (into < 0) { now.vx -= at.normalX * into; now.vz -= at.normalZ * into; now.spin *= .5 }
    }
    ride.x = at.x; ride.z = at.z; ride.y = at.y
    ride.yaw += now.spin * dt
    if (now.tipping && now.over < 1) {
      // Slowly at first, then all at once.
      now.fall = Math.min(1, (now.fall || 0) + dt / FALL)
      now.over = Math.max(now.over, now.fall ** 2)
      if (now.over === 1) clatter(ride, now)
    }
    pose(ride, light, now.over, now.way || Math.sign(ride.mesh.rotation.z) || 1)
    if (left < .05 && Math.abs(now.spin) < .08 && !(now.tipping && now.over < 1)) moving.delete(ride)
  }
}

export const lightSnapshot = () => ({ moving: moving.size })
