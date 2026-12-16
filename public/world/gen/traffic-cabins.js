/** Close traffic detail. One small shared driver mesh and one self-driving
 * roof pod. Both follow the interpolated vehicle transform, never a second
 * copy of its simulation coordinates. */
import * as THREE from 'three'
import { MeshBuilder } from './builder.js'

function cabinGeometry(atlas, automatic) {
  const b = new MeshBuilder({}, atlas)
  const rect = atlas.uv('white')
  const panels = ['west', 'east', 'south', 'up']
  const piece = (x, y, z, w, h, d, color, faces = panels) =>
    b.box({ x, y, z, w, h, d, rect, color, faces })
  if (automatic) {
    const shell = [...panels, 'north']
    piece(0, .055, 0, .72, .11, .4, '#1b313f', shell)
    piece(0, .123, 0, .68, .046, .37, '#67f4e1', shell)
    piece(0, .18, 0, .62, .073, .32, '#e6f3eb', shell)
    piece(0, .24, 0, .23, .075, .19, '#162d44', shell)
  } else {
    // Origin at the head, looking down local +Z. Front and side views
    // see the shoulders, sleeves, hands, eyes, hair and hands around the wheel.
    piece(0, -.255, 0, .415, .295, .26, '#477887')
    piece(0, -.014, .016, .192, .24, .193, '#dca075')
    piece(0, .092, 0, .215, .09, .226, '#292534')
    piece(0, .007, -.074, .208, .155, .083, '#292534')
    for (const side of [-1, 1]) {
      piece(side * .046, .007, .114, .026, .017, .005, '#30271f', ['south'])
      piece(side * .181, -.224, .2, .091, .111, .36, '#477887')
      piece(side * .161, -.215, .4, .083, .082, .09, '#dca075')
    }
  }
  return b.build()
}

export function createTrafficCabins(scene, atlas, capacity) {
  const transform = new THREE.Object3D()
  const paint = new THREE.Color()
  const tones = ['#ffffff', '#b7adaa', '#ecc5a4', '#928486']
  function group(automatic) {
    const material = new THREE.MeshLambertMaterial({ vertexColors: true })
    const batch = new THREE.InstancedMesh(cabinGeometry(atlas, automatic), material, capacity)
    batch.name = automatic ? 'fleet · electric pilot' : 'fleet · drivers'
    batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    batch.frustumCulled = false
    batch.count = 0
    scene.add(batch)
    return batch
  }
  const drivers = group(false), pilots = group(true)
  const batches = [drivers, pilots]
  return {
    update(rides, camera) {
      for (const batch of batches) batch.count = 0
      for (const ride of rides) {
        const car = ride.mesh, seat = car.userData.driverSeat
        if (!seat || !ride.traffic || ride.occupied || !car.visible || !car.parent) continue
        if (camera.position.distanceToSquared(car.position) > (ride.automatic ? 65 : 41) ** 2) continue
        if (ride.automatic) {
          transform.position.set(0, seat.roof + .016, (seat.roofRear + seat.roofFront) / 2)
        } else {
          if (car.userData.vehicleLodIndex === 1) continue
          transform.position.set(seat.x, seat.y, seat.z)
          drivers.setColorAt(drivers.count, paint.set(tones[ride.driverLook]))
        }
        transform.updateMatrix()
        if (car.userData.bodyMatrix) transform.matrix.premultiply(car.userData.bodyMatrix)
        const batch = ride.automatic ? pilots : drivers
        batch.setMatrixAt(batch.count++, transform.matrix.premultiply(car.matrixWorld))
      }
      for (const batch of batches) {
        batch.visible = batch.count > 0
        if (!batch.visible) continue
        batch.instanceMatrix.needsUpdate = true
        if (batch.instanceColor) batch.instanceColor.needsUpdate = true
      }
    },
    dispose() {
      for (const batch of batches) {
        batch.removeFromParent()
        batch.geometry.dispose()
        batch.material.dispose()
        batch.dispose()
      }
    },
  }
}
