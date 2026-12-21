import * as THREE from 'three'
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
