/**
 * Render pooled simulation actors with shared geometry and independent GPU poses.
 * Existing meshes remain the simulation handles; instancing owns only rendering.
 */
import * as THREE from 'three'
import { hexToRgb } from './state.js'
import { glazeCabin } from '../gen/vehicle-kit.js'
import { applyFleetFinish } from './vehicle-finish.js'
import { CRUMPLE_FRAGMENT, CRUMPLE_VERTEX } from './crumple-shader.js'
import { bumperState, CRUMPLE } from '../game/crumple-core.js'

const DATA_WIDTH = 8
const HEADLAMP = -2, FRONT_BUMPER = -3, REAR_BUMPER = -4
const HIDDEN_LAYER = 31

function isVisible(object) {
  for (let current = object; current; current = current.parent) if (!current.visible) return false
  return true
}

function isCandidate(mesh) {
  if (!mesh.isMesh || mesh.isInstancedMesh || mesh.userData.actorBatch || !mesh.geometry || Array.isArray(mesh.material)) return false
  if (mesh.userData.heroVehicle) return false
  if (!mesh.userData.rig && !mesh.userData.archetype) return false
  if (!mesh.userData.basePositions) return false
  // The unique player keeps its own pose, accessories and first-person hiding.
  for (let parent = mesh.parent; parent; parent = parent.parent) if (parent.name === 'player') return false
  return mesh.material?.isMeshStandardMaterial || mesh.material?.isMeshBasicMaterial
}

function markRange(array, range, pivot, id) {
  if (!range) return
  for (let i = range.start; i < range.end; i++) array.set([pivot.x, pivot.y, pivot.z, id], i * 4)
}

function bindRig(geometry, source) {
  const ud = source.userData
  const rig = new Float32Array(geometry.attributes.position.count * 4)
  if (ud.rig === 'biped') {
    ud.parts.legs.forEach((part, i) => markRange(rig, part, part.pivot, i + 1))
    ud.parts.arms.forEach((part, i) => markRange(rig, part, part.pivot, i + 3))
    markRange(rig, ud.parts.torso, ud.parts.torso.pivot, 5)
    for (const part of ud.parts.head.ranges) markRange(rig, part, ud.parts.head.pivot, 6)
  } else if (ud.rig === 'quadruped') {
    ud.parts.legs.forEach((part, i) => markRange(rig, part, part.pivot, i + 1))
    markRange(rig, ud.parts.tail, ud.parts.tail.pivot, 5)
    markRange(rig, ud.parts.head, ud.parts.head.pivot, 6)
  } else {
    if (ud.suspension) markRange(rig, { start: 0, end: ud.wheels[0].start }, { x: 0, y: ud.wheelRadius, z: 0 }, 12)
    if (ud.passengerDoor) for (const range of ud.passengerDoor.ranges) markRange(rig, range, ud.passengerDoor.pivot, 14)
    if (ud.driverDoor) for (const range of ud.driverDoor.ranges) markRange(rig, range, ud.driverDoor.pivot, 13)
    for (const wheel of ud.wheels || []) markRange(rig, wheel, wheel.pivot, wheel.front ? 11 : 10)
  }
  geometry.setAttribute('actorRig', new THREE.Float32BufferAttribute(rig, 4))
}

function bindPalette(geometry, source) {
  const ud = source.userData
  const colors = geometry.attributes.color
  const regions = new Float32Array(colors.count * 2)
  for (let i = 0; i < colors.count; i++) regions.set([-1, 1], i * 2)
  const setRegion = (range, slot) => {
    if (!range) return
    if (Array.isArray(range)) { range.forEach(part => setRegion(part, slot)); return }
    for (let i = range.start; i < range.end; i++) regions.set([slot, range.shade?.[i - range.start] ?? regions[i * 2 + 1]], i * 2)
  }
  if (ud.rig) {
    const palette = (ud.instancePalette || []).map(hexToRgb)
    // Every part starts with an authored colour times a scalar contact factor.
    // Recover the semantic palette slot, retaining that scalar occlusion.
    for (let i = 0; i < colors.count; i++) {
      const color = [colors.getX(i), colors.getY(i), colors.getZ(i)]
      for (let slot = 0; slot < palette.length; slot++) {
        const p = palette[slot], rgb = [p.r, p.g, p.b]
        const denominator = rgb.reduce((sum, value) => sum + value * value, 0)
        const shade = color.reduce((sum, value, axis) => sum + value * rgb[axis], 0) / Math.max(denominator, 1e-9)
        if (shade < 0.7 || shade > 1.05) continue
        if (rgb.every((value, axis) => Math.abs(value * shade - color[axis]) < 1e-5)) {
          regions.set([slot, shade], i * 2)
          break
        }
      }
    }
    // Hair and a cap can have the same colour in one instance, while another
    // instance of the same archetype wears a high-visibility hardhat.
    if (ud.parts.cap) setRegion(ud.parts.cap, 4)
  } else {
    setRegion(ud.paintRanges?.hull, 0)
    setRegion(ud.paintRanges?.cabin, 1)
    for (const range of ud.lights?.tail || []) setRegion(range, 2)
    setRegion(ud.strobe, 3)
    setRegion(ud.strobeB, 4)
    // Below zero there is no palette colour, only a part that can break.
    for (const range of ud.lights?.head || []) if (ud.bumpers) setRegion(range, HEADLAMP)
    setRegion(ud.bumpers?.front, FRONT_BUMPER)
    setRegion(ud.bumpers?.rear, REAR_BUMPER)
    for (const start of ud.glazing || []) {
      for (let i = start; i < start + 4; i++) regions[i * 2 + 1] = -1
    }
  }
  geometry.setAttribute('actorRegion', new THREE.Float32BufferAttribute(regions, 2))
}

const SHADER_DECLARATIONS = `
attribute vec4 actorRig;
attribute vec2 actorRegion;
attribute float actorDataRow;
uniform sampler2D actorData;
uniform float actorDataHeight;
vec4 readActor(float slot) {
  return texture2D(actorData, vec2((slot + 0.5) / 8.0, (actorDataRow + 0.5) / actorDataHeight));
}
vec3 rotateActorX(vec3 p, float a) {
  float c = cos(a), s = sin(a);
  return vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c);
}
vec3 poseActor(vec3 p, bool isDirection) {
  float part = actorRig.w;
  if (part < 0.5) return p;
  vec4 body = readActor(7.0);
  vec3 local = isDirection ? p : p - actorRig.xyz;
  if (part > 11.5) {
    // Swing the door about its post, then apply the chassis tilt about
    // axle height. Normals turn with the panel in both render passes.
    if (part > 12.5) {
      float angle = part > 13.5 ? -readActor(1.0).a : readActor(0.0).a;
      float sn = sin(angle), cs = cos(angle);
      local.xz = vec2(local.x * cs - local.z * sn, local.x * sn + local.z * cs);
      if (!isDirection) local.xz += actorRig.xz;
    } else if (all(equal(body.xyz, vec3(0.0)))) return p;
    // Chassis rotates around the axle line. The same rig also feeds the
    // shadow pass, and normals receive only the rotational component.
    vec2 s = body.xy, c = sqrt(max(vec2(0.0), vec2(1.0) - s * s));
    local.xy = vec2(local.x * c.y - local.y * s.y, local.y * c.y + local.x * s.y);
    local.yz = vec2(local.y * c.x - local.z * s.x, local.z * c.x + local.y * s.x);
    return isDirection ? local : local + vec3(0.0, actorRig.y + body.z, 0.0);
  }
  vec4 pose = readActor(6.0);
  if (part > 9.5) {
    local = rotateActorX(local, pose.x);
    float steer = part > 10.5 ? pose.y + sign(actorRig.x) * body.w : 0.0;
    float c = cos(steer), s = sin(steer);
    local = vec3(local.x * c + local.z * s, local.y, -local.x * s + local.z * c);
    if (!isDirection) {
      vec4 travel = readActor(5.0);
      vec2 side = actorRig.x > 0.0 ? travel.zw : travel.xy;
      local.y += part > 10.5 ? side.y : side.x;
    }
  } else {
    float angle = part < 1.5 ? pose.x : part < 2.5 ? pose.y : part < 3.5 ? pose.z : part < 4.5 ? pose.w : part < 5.5 ? (body.z > 0.5 ? body.x : 0.0) : body.y;
    local = rotateActorX(local, angle);
    if (!isDirection && part > 4.5 && part < 5.5 && body.z < 0.5) local.y += body.x;
  }
  return isDirection ? local : local + actorRig.xyz;
}
`

// Cars only. The same bend feeds the colour and the shadow pass.
const WRECK_DECLARATIONS = CRUMPLE_VERTEX + `
uniform sampler2D actorWreck;
uniform vec2 actorHalf;
vec4 readWreck(float slot) {
  return texture2D(actorWreck, vec2((slot + .5) / 2., (actorDataRow + .5) / actorDataHeight));
}
vec3 bendActor(vec3 p) {
  if (actorRig.w < 11.5) return p;
  vec4 ends = readWreck(0.), rest = readWreck(1.);
  if (actorRegion.x < -2.5) {
    bool front = actorRegion.x > -3.5;
    vec2 pair = front ? ends.xy : ends.zw;
    p = crumpleBumper(p, mod(front ? rest.z : rest.w, 4.), pair.x > pair.y ? 1. : -1., actorHalf);
  }
  return crumpleBody(p, ends, rest, actorHalf);
}
`

// A lamp in a folded corner is dead, brakes included. A wheel that has lost
// its cap is bare black steel.
const WRECK_COLOR = `
vCrumple = vec4(0.);
if (actorRig.w > 9.5 && actorRig.w < 11.5) {
  vec4 rest = readWreck(1.);
  float caps = floor((actorRig.z > 0. ? rest.z : rest.w) / 4.);
  if (actorRig.x > 0. ? mod(caps, 2.) > .5 : caps > 1.5) vColor.rgb = min(vColor.rgb, vec3(.035));
}
if (actorRig.w > 11.5) {
  vec4 ends = readWreck(0.), rest = readWreck(1.);
  float bent = crumpleEnd(position, ends, actorHalf) + crumpleFlank(position, rest, actorHalf);
  vCrumple = vec4(position, min(1., bent) * (1. - .8 * smoothstep(1.05, 1.45, position.y)));
  if ((actorRegion.x > 1.5 && actorRegion.x < 2.5) || (actorRegion.x < -1.5 && actorRegion.x > -2.5)) {
    vec2 pair = actorRegion.x > 0. ? ends.zw : ends.xy;
    if ((position.x > 0. ? pair.x : pair.y) >= ${CRUMPLE.lamp}) vColor.rgb *= .07;
  }
}
`

function patchMaterial(material, texture, capacity, depth = false, wreck = null) {
  const priorCompile = material.onBeforeCompile
  const priorKey = material.customProgramCacheKey?.bind(material)
  const cacheKey = priorKey ? priorKey() : ''
  material.onBeforeCompile = (shader, renderer) => {
    priorCompile?.call(material, shader, renderer)
    shader.uniforms.actorData = { value: texture }
    shader.uniforms.actorDataHeight = { value: capacity }
    if (wreck) {
      shader.uniforms.actorWreck = { value: wreck.texture }
      shader.uniforms.actorHalf = { value: wreck.half }
    }
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\n' + SHADER_DECLARATIONS + (wreck ? WRECK_DECLARATIONS + (depth ? '' : 'varying vec4 vCrumple;\n') : ''))
    shader.vertexShader = shader.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + (wreck
      ? 'if (actorRig.w > 11.5) objectNormal = crumpleNormal(objectNormal, position, readWreck(0.), readWreck(1.), actorHalf);\n' : '') + 'objectNormal = poseActor(objectNormal, true);')
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (wreck ? 'transformed = bendActor(transformed);\n' : '') + 'transformed = poseActor(transformed, false);')
    shader.vertexShader = shader.vertexShader.replace('vec3 lowNormal = normal;', 'vec3 lowNormal = poseActor(normal, true);')
    if (!depth) {
      shader.vertexShader = shader.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\nif (actorRegion.x > -0.5) vColor.rgb = readActor(actorRegion.x).rgb * actorRegion.y;' + (wreck ? WRECK_COLOR : ''))
      if (wreck) shader.fragmentShader = shader.fragmentShader?.replace('#include <common>', '#include <common>\nvarying vec4 vCrumple;')
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + CRUMPLE_FRAGMENT)
      if (wreck) applyFleetFinish(shader)
    }
  }
  material.customProgramCacheKey = () => `${cacheKey}:raffi-instanced-pose-v3:${depth ? 'depth' : 'colour'}${wreck ? ':bent-coat' : ''}`
  material.needsUpdate = true
}

/** Two texels per car: its corners, then its flanks and bumpers. */
function makeWreckData(ud, capacity) {
  const values = new Float32Array(2 * capacity * 4)
  const texture = new THREE.DataTexture(values, 2, capacity, THREE.RGBAFormat, THREE.FloatType)
  texture.minFilter = texture.magFilter = THREE.NearestFilter
  texture.generateMipmaps = false
  texture.needsUpdate = true
  return { values, texture, half: new THREE.Vector2(ud.width / 2, ud.length / 2), dirty: false }
}

function createBatch(source, capacity, key, lodIndex = 0) {
  const variant = source.userData.vehicleLods?.[lodIndex]
  const data = variant || source.userData
  const geometry = (variant?.geometry || source.geometry).clone()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(data.basePositions, 3))
  if (data.baseNormals) geometry.setAttribute('normal', new THREE.Float32BufferAttribute(data.baseNormals, 3))
  const rigSource = variant ? { userData: { ...source.userData, ...variant } } : source
  bindRig(geometry, rigSource)
  bindPalette(geometry, rigSource)
  if (variant?.panes?.length && source.material.isMeshStandardMaterial && source.material.transparent) {
    glazeCabin(geometry, variant.panes)
  }
  const rows = new Float32Array(capacity)
  for (let i = 0; i < capacity; i++) rows[i] = i
  geometry.setAttribute('actorDataRow', new THREE.InstancedBufferAttribute(rows, 1))
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  geometry.boundingSphere.radius += 0.5
  const values = new Float32Array(DATA_WIDTH * capacity * 4)
  const texture = new THREE.DataTexture(values, DATA_WIDTH, capacity, THREE.RGBAFormat, THREE.FloatType)
  texture.minFilter = texture.magFilter = THREE.NearestFilter
  texture.generateMipmaps = false
  const wreck = rigSource.userData.bumpers ? makeWreckData(rigSource.userData, capacity) : null
  const material = source.material.clone()
  // Three clones data fields, but custom renderer shader hooks must be retained.
  material.onBeforeCompile = source.material.userData.preCSMHook || source.material.onBeforeCompile
  material.customProgramCacheKey = source.material.customProgramCacheKey
  material.vertexColors = true
  material.userData = { ...material.userData, worldRole: null, actorBatchMaterial: true }
  patchMaterial(material, texture, capacity, false, wreck)
  const mesh = new THREE.InstancedMesh(geometry, material, capacity)
  mesh.name = `actors:${key}`
  mesh.count = 0
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  mesh.frustumCulled = true
  mesh.castShadow = true
  mesh.receiveShadow = true
  mesh.userData.actorBatch = true
  const depthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: material.map, alphaTest: material.alphaTest })
  patchMaterial(depthMaterial, texture, capacity, true, wreck)
  mesh.customDepthMaterial = depthMaterial
  return { mesh, source, lodIndex, originalMaterial: source.material, sourceVersion: source.material.version, sourceCSM: source.material.defines?.USE_CSM, capacity, values, texture, wreck, key, sources: [] }
}

// Almost every car on the street is whole, so upload only on a change.
function writeWreck(wreck, body, index) {
  for (let i = 0; i < 8; i++) {
    const value = !body ? 0 : i < 6 ? body.zones[i]
      : bumperState(body, i === 6 ? 'front' : 'rear') + 4 * ((body.lost >> (i === 6 ? 0 : 2)) & 3)
    if (wreck.values[index * 8 + i] === Math.fround(value)) continue
    wreck.values[index * 8 + i] = value
    wreck.dirty = true
  }
}

const fallen = new THREE.Matrix4()
const tip = new THREE.Matrix4()

function writeInstance(batch, mesh, index) {
  const ud = mesh.userData
  const offset = index * DATA_WIDTH * 4
  const pose = ud.instancePose || [0, 0, 0, 0]
  let palette
  if (ud.rig) palette = (ud.instancePalette || []).map(hexToRgb)
  else {
    const tail = hexToRgb('#ff3a2e'), strobe = hexToRgb(ud.strobeColors?.[0] || '#39e6ff'), strobeB = hexToRgb(ud.strobeColors?.[1] || '#39e6ff')
    // A two-colour light bar alternates; a single strobe just blinks.
    const lit = pose[3] ?? 1
    const [litA, litB] = ud.strobeColors && lit ? (lit === 1 ? [1, 0.06] : [0.06, 1]) : [lit, lit]
    const scale = (rgb, k) => ({ r: rgb.r * k, g: rgb.g * k, b: rgb.b * k })
    palette = [hexToRgb(ud.paint?.[0] || '#ffffff'), hexToRgb(ud.paint?.[1] || '#ffffff'),
      scale(tail, pose[2] ?? 0.35), scale(strobe, litA), scale(strobeB, litB)]
  }
  for (let slot = 0; slot < (ud.rig ? 6 : 5); slot++) {
    const color = palette[slot] || { r: 1, g: 1, b: 1 }
    batch.values.set([color.r, color.g, color.b, 1], offset + slot * 4)
  }
  // Paint uses RGB. Body and roof alpha independently drive this car's hinges.
  if (ud.passengerDoor) batch.values[offset + 7] = ud.passengerDoor.angle
  if (ud.driverDoor) batch.values[offset + 3] = ud.driverDoor.angle
  // Cars use the spare sixth palette texel for four corner offsets.
  // Two-wheel rigs keep the texture's initial zeros.
  if (ud.suspension) batch.values.set(ud.suspension.travel, offset + 20)
  batch.values.set(pose, offset + 24)
  batch.values.set(ud.instanceBody || [0, 0, 0, 0], offset + 28)
  if (batch.wreck) writeWreck(batch.wreck, ud.crumple, index)
  const fall = ud.knockdown?.pose
  if (fall) {
    // The instanced stand-in stays visible while the full skeleton streams
    // in. Tip about its waist without tipping the collision or shadow source.
    const hip = ud.height * 0.51
    const clearance = Math.abs(Math.sin(fall.tilt)) * 0.16
    fallen.copy(mesh.matrixWorld)
      .multiply(tip.makeTranslation(0, hip * Math.cos(fall.tilt) + clearance + (fall.lift || 0), 0))
      .multiply(tip.makeRotationX(-fall.tilt))
      .multiply(tip.makeTranslation(0, -hip, 0))
    batch.mesh.setMatrixAt(index, fallen)
  } else batch.mesh.setMatrixAt(index, mesh.matrixWorld)
}

/** Call update before rendering, after simulation and scene visibility changes. */
export function createActorBatcher(scene, { capacity = 128 } = {}) {
  const batches = new Map()
  const registered = new Map()
  const stats = { sources: 0, visible: 0, batches: 0, triangles: 0, nearVehicles: 0, farVehicles: 0 }
  const frustum = new THREE.Frustum()
  const projection = new THREE.Matrix4()
  const bounds = new THREE.Sphere()
  const cameraPosition = new THREE.Vector3()
  const actorPosition = new THREE.Vector3()
  const destroyBatch = (batch) => {
    scene.remove(batch.mesh)
    batch.texture.dispose()
    batch.wreck?.texture.dispose()
    batch.mesh.geometry.dispose()
    batch.mesh.material.dispose()
    batch.mesh.customDepthMaterial.dispose()
    batch.mesh.dispose()
    batches.delete(batch.key)
  }
  const attached = (source) => {
    for (let parent=source.parent;parent;parent=parent.parent) if (parent===scene) return true
    return false
  }
  const unregister = (source, entry) => {
    source.layers.mask = entry.layers
    delete source.userData.actorBatched
    registered.delete(source)
    for (const batch of entry.batches) {
      const index=batch.sources.indexOf(source)
      if (index>=0) batch.sources.splice(index,1)
      if (!batch.sources.length) destroyBatch(batch)
      else if (batch.source===source) batch.source=batch.sources[0]
    }
  }
  const release = () => {
    for (const [source, state] of registered) {
      source.layers.mask = state.layers
      delete source.userData.actorBatched
    }
    for (const batch of batches.values()) destroyBatch(batch)
    registered.clear()
  }
  return {
    stats,
    update(camera = null) {
      // Mission restarts, save loads and deliveries retire simulation handles.
      // Remove their strong references and reclaim empty near/far batches.
      for (const [source,entry] of registered) if (!attached(source)) unregister(source,entry)
      // Quality changes replace the simulation material with a cheaper or
      // physical variant. Rebind once so instances inherit the right shaders.
      if ([...registered].some(([source, entry]) => source.material !== entry.batch.originalMaterial || source.material.version !== entry.batch.sourceVersion || source.material.defines?.USE_CSM !== entry.batch.sourceCSM)) release()
      const candidates = []
      scene.traverse(object => { if (isCandidate(object) && !registered.has(object)) candidates.push(object) })
      for (const source of candidates) {
        const ud = source.userData
        const lodBatches = []
        for (let lodIndex = 0; lodIndex < (ud.vehicleLods?.length || 1); lodIndex++) {
          const geometry = ud.vehicleLods?.[lodIndex].geometry || source.geometry
          const baseKey = `${ud.rig ? 'ped:' + ud.arch : 'vehicle:' + ud.archetype}:${lodIndex}:${geometry.attributes.position.count}:${source.material.uuid}`
          let suffix = 0, key = baseKey, batch = batches.get(key)
          while (batch && batch.sources.length >= capacity) { key = `${baseKey}:${++suffix}`; batch = batches.get(key) }
          if (!batch) { batch = createBatch(source, capacity, key, lodIndex); batches.set(key, batch); scene.add(batch.mesh) }
          batch.sources.push(source)
          lodBatches.push(batch)
        }
        registered.set(source, { batch: lodBatches[0], batches: lodBatches, layers: source.userData.presentationOriginalLayers ?? source.layers.mask })
        source.layers.set(HIDDEN_LAYER)
        ud.actorBatched = true
      }
      scene.updateMatrixWorld(true)
      if (camera) {
        camera.updateMatrixWorld()
        camera.getWorldPosition(cameraPosition)
        projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
        frustum.setFromProjectionMatrix(projection)
      }
      stats.sources = registered.size
      stats.visible = 0
      stats.batches = 0
      stats.triangles = 0
      stats.nearVehicles = 0
      stats.farVehicles = 0
      for (const [source] of registered) {
        const ud = source.userData
        if (!ud.vehicleLods) continue
        const distance = camera ? cameraPosition.distanceTo(actorPosition.setFromMatrixPosition(source.matrixWorld)) : 0
        const threshold = ud.vehicleLodDistance || 36, hysteresis = ud.vehicleLodHysteresis || 5
        ud.vehicleLodIndex = ud.vehicleLodIndex === 1 ? (distance < threshold - hysteresis ? 0 : 1) : (distance > threshold + hysteresis ? 1 : 0)
      }
      for (const batch of batches.values()) {
        let count = 0
        const material = batch.mesh.material, original = batch.source.material
        for (const key of ['roughness', 'metalness', 'envMapIntensity', 'emissiveIntensity']) {
          if (original[key] !== undefined) material[key] = original[key]
        }
        if (original.emissive && material.emissive) material.emissive.copy(original.emissive)
        for (const source of batch.sources) {
          if (!source.parent || !isVisible(source) || source.userData.presentationReplaced || source.userData.behindPlayer) continue
          if (source.userData.vehicleLods && source.userData.vehicleLodIndex !== batch.lodIndex) continue
          if (camera && source.geometry.boundingSphere) {
            bounds.copy(source.geometry.boundingSphere).applyMatrix4(source.matrixWorld)
            bounds.radius += 3
            if (!frustum.intersectsSphere(bounds)) continue
          }
          writeInstance(batch, source, count++)
          if (source.userData.vehicleLods) stats[batch.lodIndex ? 'farVehicles' : 'nearVehicles']++
        }
        batch.mesh.count = count
        batch.mesh.visible = count > 0
        if (!count) continue
        batch.texture.needsUpdate = true
        if (batch.wreck?.dirty) {
          batch.wreck.texture.needsUpdate = true
          batch.wreck.dirty = false
        }
        batch.mesh.instanceMatrix.needsUpdate = true
        batch.mesh.computeBoundingSphere()
        stats.visible += count
        stats.batches++
        stats.triangles += count * batch.mesh.geometry.index.count / 3
      }
      return stats
    },
    dispose: release,
  }
}
