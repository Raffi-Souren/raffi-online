/** Authored original vehicle presentation over the existing arcade simulation. */
import * as THREE from 'three'
import { GLTFLoader } from '../vendor/loaders/GLTFLoader.js'
import { mergeGeometries } from '../vendor/utils/BufferGeometryUtils.js'
import { MeshBuilder } from '../gen/builder.js'
import { appendSteeringWheel } from '../gen/vehicle-kit.js'

// The original Grove mesh batches the four panes, mirror faces and lamp
// lenses together. Tint just the panes in the existing draw at both LODs.
function tintCabin(model) {
  model.traverse(part => {
    if (!part.isMesh || part.material.name !== 'grove-glass') return
    const positions = part.geometry.getAttribute('position')
    const colors = new Float32Array(positions.count * 4).fill(1)
    for (let i = 0; i < positions.count; i++) {
      if (positions.getY(i) > .85 && Math.abs(positions.getX(i)) < .9) colors[i * 4 + 3] = .34
    }
    part.geometry.setAttribute('color', new THREE.BufferAttribute(colors, 4))
    Object.assign(part.material, { vertexColors: true, transparent: true, depthWrite: false, forceSinglePass: true })
  })
}

export async function prepareHeroVehicle(atlas) {
  const gltf = await new GLTFLoader().loadAsync(new URL('../assets/vehicles/grove-gt.glb', import.meta.url).href)
  const high = gltf.scene.getObjectByName('grove-gt-lod0')
  const low = gltf.scene.getObjectByName('grove-gt-lod1')
  if (!high || !low) throw new Error('Grove GT is missing its detail levels')
  tintCabin(high)
  tintCabin(low)
  atlas.heroVehicle = { high, low }
}

export function attachHeroVehicle(proxy, atlas) {
  if (proxy.userData.archetype !== 'grand-tourer' || !atlas.heroVehicle) return
  // The near model replaces the generated shell. Bake its wheel into
  // the existing dark trim once, before clones share that geometry.
  const trim = atlas.heroVehicle.high.getObjectByName('grove-trim')
  if (!trim.userData.hasSteeringWheel) {
    const builder = new MeshBuilder({}, atlas)
    appendSteeringWheel(builder, proxy.userData.driverSeat)
    const wheel = builder.build()
    wheel.deleteAttribute('uv')
    wheel.deleteAttribute('color')
    trim.geometry = mergeGeometries([trim.geometry, wheel])
    trim.userData.hasSteeringWheel = true
    wheel.dispose()
  }
  const lod = new THREE.LOD()
  const materials = new Map(), wheels = [], bodies = []
  for (const [source, distance] of [[atlas.heroVehicle.high, 0], [atlas.heroVehicle.low, 48]]) {
    const model = source.clone(true)
    for (const part of model.children) {
      if (part.name.startsWith('wheel-')) { part.rotation.order = 'YXZ'; wheels.push(part) }
      if (part.name === 'body') bodies.push(part)
    }
    model.traverse((object) => {
      if (!object.isMesh) return
      object.castShadow = object.material.name !== 'grove-glass'
      object.receiveShadow = true
      if (!materials.has(object.material.name)) materials.set(object.material.name, object.material.clone())
      object.material = materials.get(object.material.name)
    })
    lod.addLevel(model, distance)
  }
  proxy.add(lod)
  proxy.geometry.setDrawRange(0, 0)
  proxy.userData.heroVehicle = { lod, wheels, bodies, materials, pitch: 0, roll: 0, lastSpeed: 0 }
  materials.get('grove-paint')?.color.set(proxy.userData.paint[0])
  // A save load disposes its old simulation proxy. Release only per-car
  // materials; authored geometry stays shared with all other cars.
  proxy.geometry.addEventListener('dispose', () => { for (const material of materials.values()) material.dispose() })
}

export function updateHeroVehicle(proxy, dt, speed, steer, braking) {
  const hero = proxy.userData.heroVehicle
  if (!hero) return false
  const acceleration = dt > 0 ? (speed - hero.lastSpeed) / dt : 0
  hero.lastSpeed = speed
  const blend = 1 - Math.exp(-8 * Math.max(0, dt))
  hero.pitch += (THREE.MathUtils.clamp(acceleration * .0018, -.018, .018) - hero.pitch) * blend
  hero.roll += (THREE.MathUtils.clamp(-steer * Math.abs(speed) * .0008, -.024, .024) - hero.roll) * blend
  for (const body of hero.bodies) { body.rotation.x = hero.pitch; body.rotation.z = hero.roll }
  for (const wheel of hero.wheels) {
    wheel.rotation.x = proxy.userData.wheelSpin
    wheel.rotation.y = wheel.name.includes('front') ? steer * .5 : 0
  }
  hero.materials.get('grove-paint')?.color.set(proxy.userData.paint[0])
  const tail = hero.materials.get('grove-taillight')
  if (tail) tail.emissiveIntensity = braking ? 3 : .65
  return true
}
