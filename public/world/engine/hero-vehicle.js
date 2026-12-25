/** Authored original vehicle presentation over the existing arcade simulation. */
import * as THREE from 'three'
import { GLTFLoader } from '../vendor/loaders/GLTFLoader.js'
import { mergeGeometries } from '../vendor/utils/BufferGeometryUtils.js'
import { MeshBuilder } from '../gen/builder.js'
import { bodyEnds, CRUMPLE_FRAGMENT, CRUMPLE_VERTEX } from './crumple-shader.js'
import { CRUMPLE } from '../game/crumple-core.js'
import { appendSteeringWheel, appendWheelLiners } from '../gen/vehicle-kit.js'
import { PAINT_FINISH, GLASS_FINISH } from './vehicle-finish.js'

// The original Grove mesh batches the four panes, mirror faces and lamp
// lenses together. Tint just the panes in the existing draw at both LODs.
function tintCabin(model) {
  model.traverse(part => {
    if (!part.isMesh || part.material.name !== 'grove-glass') return
    const positions = part.geometry.getAttribute('position')
    const colors = new Float32Array(positions.count * 4).fill(1)
    for (let i = 0; i < positions.count; i++) {
      const y = positions.getY(i)
      if (y > .85 && Math.abs(positions.getX(i)) < .9) {
        const sky = THREE.MathUtils.smoothstep(y, .85, 1.36)
        colors[i * 4 + 1] = 1 + .12 * sky
        colors[i * 4 + 2] = 1.08 + .18 * sky
        colors[i * 4 + 3] = .32 + .24 * sky
      }
    }
    part.geometry.setAttribute('color', new THREE.BufferAttribute(colors, 4))
    Object.assign(part.material, { vertexColors: true, transparent: true, depthWrite: false, forceSinglePass: true,
      roughness: .095, metalness: .32 })
  })
}

/** Bends this car's own materials. Its wheels sit too near their own centres to be touched. */
function bendable(materials, { width, length }) {
  const bend = { ends: { value: new THREE.Vector4() }, rest: { value: new THREE.Vector4() }, half: { value: new THREE.Vector2(width / 2, length / 2) } }
  for (const [name, material] of materials) {
    const lamp = name === 'grove-headlight' || name === 'grove-taillight'
    const painted = name === 'grove-paint'
    const glass = name === 'grove-glass'
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { bendEnds: bend.ends, bendRest: bend.rest, bendHalf: bend.half })
      const varying = 'varying vec4 vCrumple;'
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
uniform vec4 bendEnds, bendRest;
uniform vec2 bendHalf;
${CRUMPLE_VERTEX}${varying}`)
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = crumpleNormal(objectNormal, position, bendEnds, bendRest, bendHalf);')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
float bentHere = crumpleEnd(position, bendEnds, bendHalf);
vCrumple = vec4(position, min(1., bentHere + crumpleFlank(position, bendRest, bendHalf)) * (1. - .8 * smoothstep(1.05, 1.45, position.y)));
transformed = crumpleBody(transformed, bendEnds, bendRest, bendHalf);`)
      // The near model's panels are far larger than the fleet's, so a fold needs its own light.
      if (painted) shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\n' + varying)
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + CRUMPLE_FRAGMENT)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + PAINT_FINISH)
      else if (glass) shader.fragmentShader = shader.fragmentShader
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (diffuseColor.a < 1.) {' + GLASS_FINISH + '}')
      else if (lamp) shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\n' + varying)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\nif (vCrumple.w >= ${CRUMPLE.lamp}) totalEmissiveRadiance *= .04;`)
    }
    material.customProgramCacheKey = () => 'grove:bent-coat:' + (painted ? 'paint' : glass ? 'glass' : lamp ? 'lamp' : 'trim')
  }
  return bend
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

// The shell and trim, and each tyre with the disc behind its spokes, make the whole
// outline. Lamps, plates, badges and alloys sit inside it: a shadow never shows them.
const castsOutline = ({ material: { name }, parent }) =>
  name === 'grove-trim' || name === (parent.name.startsWith('wheel-') ? 'grove-rubber' : 'grove-paint')

export function attachHeroVehicle(proxy, atlas, silhouette) {
  if (proxy.userData.archetype !== 'grand-tourer' || !atlas.heroVehicle) return
  // The near model replaces the generated shell. Bake its wheel into
  // the existing dark trim once, before clones share that geometry.
  const trim = atlas.heroVehicle.high.getObjectByName('grove-trim')
  if (!trim.userData.hasSteeringWheel) {
    const builder = new MeshBuilder({}, atlas)
    appendSteeringWheel(builder, proxy.userData.driverSeat)
    // The GT's sculpted arches have a 47 cm opening over 35 cm tyres.
    appendWheelLiners(builder, silhouette, .12)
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
      object.castShadow = castsOutline(object)
      object.receiveShadow = true
      if (!materials.has(object.material.name)) materials.set(object.material.name, object.material.clone())
      object.material = materials.get(object.material.name)
    })
    lod.addLevel(model, distance)
  }
  proxy.add(lod)
  proxy.geometry.setDrawRange(0, 0)
  proxy.userData.heroVehicle = { lod, wheels, bodies, materials, bend: bendable(materials, proxy.userData) }
  // Read on the way to the screen, so a parked one bends when it is hit too.
  const { bend } = proxy.userData.heroVehicle
  const caps = wheels.map((wheel) => ({ face: wheel.children.find((part) => part.material.name === 'grove-alloy'),
    bit: 1 << (wheel.position.z > 0 ? 0 : 2) + (wheel.position.x > 0 ? 0 : 1) })).filter((cap) => cap.face)
  const readDents = () => {
    const dents = proxy.userData.crumple
    bend.ends.value.fromArray(bodyEnds(dents))
    bend.rest.value.set(dents?.zones[4] || 0, dents?.zones[5] || 0, 0, 0)
    // Its caps are the alloy faces. Behind them is plain dark steel.
    const lost = dents?.lost || 0
    for (const { face, bit } of caps) face.visible = !(lost & bit)
  }
  lod.traverse((part) => { if (part.isMesh && part.parent.name === 'body') part.onBeforeRender = readDents })
  const paint = materials.get('grove-paint')
  if (paint) {
    paint.color.set(proxy.userData.paint[0])
    paint.roughness = .205
    paint.metalness = .64
  }
  // A save load disposes its old simulation proxy. Release only per-car
  // materials; authored geometry stays shared with all other cars.
  proxy.geometry.addEventListener('dispose', () => { for (const material of materials.values()) material.dispose() })
}

export function updateHeroVehicle(proxy, braking) {
  const { heroVehicle: hero, suspension, bodyMatrix, wheelSpin } = proxy.userData
  if (!hero) return false
  for (const body of hero.bodies) bodyMatrix.decompose(body.position, body.quaternion, body.scale)
  for (const wheel of hero.wheels) {
    const { x, z } = wheel.position
    const corner = (x > 0 ? 2 : 0) + (z > 0 ? 1 : 0)
    wheel.position.y = suspension.radius + suspension.travel[corner]
    wheel.rotation.x = wheelSpin
    wheel.rotation.y = z > 0 ? suspension.steer + Math.sign(x) * suspension.split : 0
  }
  hero.materials.get('grove-paint')?.color.set(proxy.userData.paint[0])
  const tail = hero.materials.get('grove-taillight')
  if (tail) tail.emissiveIntensity = braking ? 3 : .65
  return true
}
