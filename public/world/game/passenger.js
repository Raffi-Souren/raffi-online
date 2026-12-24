import * as THREE from 'three'
import { actorCollisionBodies } from '../engine/actor-collisions.js'
import { createKnockdownPose } from '../engine/knockdown-pose.js'
import { createResidentRig, disposeResidentRig } from '../engine/near-characters.js'
import { moveCircle, resolveCircle } from '../engine/physics.js'
import { loadPopulationTemplate } from '../engine/population.js'
import { residentStyle } from '../engine/resident-core.js'
import { data } from '../engine/state.js'
import { animatePed } from '../gen/peds.js'
import { ROAD_Y } from '../gen/roads.js'
import { swingPassengerDoor } from '../gen/vehicles.js'
import { driverScale } from '../gen/vehicle-kit.js'

const seated = new WeakMap()

// Preserve the waiting suit's face and clothes in a single draw. A separate
// mesh keeps street crowd batching and near-character replacement from
// putting a standing pedestrian back through the roof.
function takeSeat(person, seat) {
  const { legs, arms, head } = person.userData.parts
  const geometry = new THREE.BufferGeometry()
  // The optional bag and the ground shadow follow the last arm.
  const end = arms.at(-1).end
  for (const [name, attribute] of Object.entries(person.geometry.attributes)) {
    const n = attribute.itemSize
    geometry.setAttribute(name, new THREE.BufferAttribute(attribute.array.slice(0, end * n), n))
  }
  geometry.setIndex(new THREE.BufferAttribute(person.geometry.index.array.filter(i => i < end), 1))
  const { position } = geometry.attributes
  for (const leg of legs) {
    // Thigh forward, shin down into the footwell.
    const hip = leg.pivot.y, knee = hip * .5
    for (let i = leg.start; i < leg.end; i++) {
      const y = position.getY(i), z = position.getZ(i)
      position.setY(i, y > knee ? hip + z : hip + (y - knee) * .85)
      position.setZ(i, y > knee ? hip - y : hip - knee + z * .85)
    }
  }
  for (const arm of arms) {
    // Fold the forearms onto the lap.
    const elbow = arm.pivot.y - .32
    for (let i = arm.start; i < arm.end; i++) {
      const dy = position.getY(i) - elbow, z = position.getZ(i)
      if (dy >= 0) continue
      position.setY(i, elbow + dy * .6 + z * .8)
      position.setZ(i, z * .6 - dy * .8)
    }
  }
  geometry.translate(0, -head.pivot.y, 0)
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  const rider = new THREE.Mesh(geometry, person.material)
  rider.name = 'escort-passenger'
  rider.scale.setScalar(Math.min(driverScale(seat), (seat.y - .22) / -geometry.boundingBox.min.y))
  return rider
}

function leaveSeat(person) {
  const rider = seated.get(person)
  if (!rider) return
  rider.removeFromParent()
  rider.geometry.dispose()
  seated.delete(person)
}

export function updatePassenger(person, run, vehicle, deps) {
  if (!person) return
  if (!run.escortBoarded) {
    leaveSeat(person)
    if (!person.parent) deps.scene.add(person)
    person.position.set(run.escort.from.x, 0, run.escort.from.z)
    return
  }

  // The passenger stays with the pickup car if the player gets out.
  const id = run.escortCar.id
  const car = vehicle?.mesh.id === id ? vehicle.mesh : deps.vehicles.find(v => v.mesh.id === id)?.mesh
  const seat = car?.userData.driverSeat
  person.removeFromParent()
  if (!seat) return
  let rider = seated.get(person)
  if (!rider) {
    rider = takeSeat(person, seat)
    car.add(rider)
    seated.set(person, rider)
  }
  followCar(car, rider)
}

function followCar(car, rider) {
  const seat = car.userData.driverSeat
  // Car forward is local +Z. Mirror the driver's head across the console
  // and follow the same chassis heave, pitch and roll as the steering wheel.
  rider.position.set(-seat.x, seat.y, seat.z)
  const body = car.userData.bodyMatrix
  if (body) {
    rider.position.applyMatrix4(body)
    rider.quaternion.setFromRotationMatrix(body)
  }
}

export function clearPassenger(person) {
  if (!person) return
  leaveSeat(person)
  person.geometry.dispose()
}

// The engineer we meet again at Blackout's antenna. Warm their exit clip
// during the ride. The original pedestrian can still walk if it never loads.
let engineer
export async function preparePassenger(person) {
  person.userData.appearanceId = 'sam'
  person.userData.outfit = { dye: [.55, .88, 1.1] }
  try { engineer = await loadPopulationTemplate(person.userData.appearanceId, 'near') } catch {}
}

const ease = THREE.MathUtils.smoothstep
const swing = 1.46
const up = new THREE.Vector3(0, 1, 0)

// Sweep the panel and the first footfall. Never step into a parked car,
// an oncoming driver, or through the wall of the building beside the stop.
function landing(car, scene, world) {
  const { driverSeat: seat, passengerDoor: door, width } = car.userData
  const { x, y, z } = car.position
  const yaw = car.rotation.y
  const point = (across, along) => new THREE.Vector3(across, 0, along).applyAxisAngle(up, yaw).add(car.position)
  const bodies = actorCollisionBodies(scene.children, x, z, car, 6, y)
  const blocked = (a, b, r) => moveCircle(world, a.x, a.z, b.x - a.x, b.z - a.z, r, bodies).hit
  if (door) {
    const { pivot, span } = door
    const post = point(pivot.x, pivot.z)
    for (let i = 1; i <= 4; i++) {
      const angle = swing * i / 4
      if (blocked(post, point(pivot.x - span * Math.sin(angle), pivot.z - span * Math.cos(angle)), .24)) return
    }
  }
  // Stand behind the swing of the latch, clear of the closing panel.
  const foot = point(-width / 2 - 1.13, seat.z - .34)
  if (blocked(point(-width / 2, seat.z), foot, .36)) return
  foot.y = Math.max(ROAD_Y, resolveCircle(world, foot.x, foot.z, .36).y)
  if (Math.abs(foot.y - y) > .42) return
  return foot
}

// Use the existing drive, exit and walking clips on one resident. The seat
// is a head anchor. Keep it under the roof until the shoulders are outside.
function leavingRig(person, car) {
  const { driverSeat: seat } = car.userData
  const rig = createResidentRig(engineer, { id: person.userData.appearanceId }, 'near', residentStyle(person.userData))
  const { model, actions, mixer } = rig
  for (const name of ['drive', 'exit', 'idle', 'walk']) actions.get(name).play().setEffectiveWeight(name === 'drive' ? 1 : 0)
  mixer.update(0)
  const head = model.getObjectByName('head').getWorldPosition(new THREE.Vector3())
  const scale = driverScale(seat)
  const start = new THREE.Vector3(-seat.x, seat.y, seat.z).applyMatrix4(car.userData.bodyMatrix)
  start.addScaledVector(head, -scale)
  car.localToWorld(start)
  const pose = createKnockdownPose(model)
  const frame = { origin: model.position, forward: new THREE.Vector3(), right: new THREE.Vector3(), up, hip: 1 }
  function sample(name, phase, weight) {
    const action = actions.get(name)
    action.time = phase * action.getClip().duration
    action.setEffectiveWeight(weight)
  }
  return {
    model,
    animate(t, stride, walking) {
      pose.restore()
      const release = ease(t, .18, .43), stand = ease(t, .62, .93)
      const out = ease(t, .23, .79)
      model.position.lerp(start, 1 - out)
      model.scale.setScalar(THREE.MathUtils.lerp(scale, 1, out))
      sample('drive', 0, 1 - release)
      sample('exit', ease(t, .19, .87) * .98, release - stand)
      sample('idle', 0, stand - walking)
      sample('walk', stride % 1, walking)
      mixer.update(0)
      if (t > .24 && t < .8) {
        // Shoes come up over the raised sill, one leading the other.
        const lift = time => ease(time, .25, .41) * (1 - ease(time, .56, .72))
        const right = lift(t), left = lift(t - .07)
        const foot = height => [.23 * (1 - out), .04 + height * .4]
        frame.forward.set(0, 0, 1).applyQuaternion(model.quaternion)
        frame.right.set(1, 0, 0).applyQuaternion(model.quaternion)
        pose.update({ plant: Math.max(left, right), grip: 0, arch: 0, nod: 0, feet: [foot(left), foot(right)] }, frame)
      }
      if (t > 4.8) for (const mat of rig.materials) {
        mat.transparent = true
        mat.opacity = 1 - ease(t, 4.8, 5.4)
      }
    },
    dispose() { disposeResidentRig(rig) },
  }
}

// Ownership moves here only on success. Crediting the job still happens at
// the marker. Neither a moving finish nor the exit takes control of the car.
export function beginDropOff(person, ride, { scene, collision }) {
  const car = ride.mesh, rider = seated.get(person)
  let foot, yaw, rig, walker, elapsed = 0, waiting = 0, stride = 0
  return {
    get waiting() { return !foot },
    update(dt) {
      if (!rider || !car.parent || !car.visible) return false
      // Keep the seat ready until the engineer's weight goes onto the
      // pavement. A driver pulling away early can still interrupt the exit.
      if (rider.parent) {
        followCar(car, rider)
        const stopped = Math.hypot(ride.speed || 0, ride.lateral || 0) <= .45
        foot = stopped ? landing(car, scene, collision) : null
        if (!foot) {
          rig?.dispose()
          rig = walker = null
          rider.visible = true
          swingPassengerDoor(car, 0)
          elapsed = 0
          waiting += dt
          return waiting < 12
        }
        yaw = car.rotation.y
      }
      elapsed += dt
      swingPassengerDoor(car, swing * ease(elapsed, 0, .23) * (1 - ease(elapsed, .83, 1.13)))
      if (!walker) {
        const animated = engineer && car.userData.passengerDoor && !car.userData.heroVehicle
        if (elapsed < (animated ? .18 : .42)) return true
        rider.visible = false
        if (animated) {
          rig = leavingRig(person, car)
          walker = rig.model
        } else {
          // Keep the lightweight stand-in out of the near-character pool.
          delete person.userData.npcId
          person.position.set(0, 0, 0)
          walker = new THREE.Group().add(person)
        }
        walker.name = 'leaving-engineer'
        scene.add(walker)
      }
      if (rider.parent && elapsed >= .42) leaveSeat(person)
      const heading = yaw - .62
      const speed = ease(elapsed, 1, 1.34) * 1.46
      let moved = 0
      if (speed > 0) {
        const bodies = actorCollisionBodies(scene.children, foot.x, foot.z, null, 5, foot.y)
        const step = moveCircle(collision, foot.x, foot.z, Math.sin(heading) * speed * dt, Math.cos(heading) * speed * dt, .35, bodies)
        const floor = Math.max(ROAD_Y, step.y)
        if (!step.hit && Math.abs(floor - foot.y) < .32) {
          moved = Math.hypot(step.x - foot.x, step.z - foot.z)
          foot.set(step.x, floor, step.z)
          stride += moved / 1.5
        }
      }
      walker.position.copy(foot)
      walker.rotation.y = yaw - 1.32 * ease(elapsed, .19, .68) + .7 * ease(elapsed, .83, 1.32)
      if (rig) rig.animate(elapsed, stride, moved ? speed / 1.46 : 0)
      else {
        walker.scale.y = .76 + .24 * ease(elapsed, .34, .88)
        animatePed(person, data.npcs, moved ? 'walk' : 'idle', dt, moved ? speed : 0)
      }
      return elapsed < 5.4
    },
    dispose() {
      swingPassengerDoor(car, 0)
      rig?.dispose()
      walker?.removeFromParent()
      person.removeFromParent()
      clearPassenger(person)
    },
  }
}
