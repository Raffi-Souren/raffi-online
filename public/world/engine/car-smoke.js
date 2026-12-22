/**
 * Smoke off a beaten engine: one pool and one draw, however many cars are
 * smoking. Presentation only (game/car-damage.js decides who smokes).
 */
import * as THREE from 'three'

const CAPACITY = 48
const LIFE = 1.5
const pool = Array.from({ length: CAPACITY }, () => ({ age: LIFE }))
let cursor = 0
let mesh = null

export function emitSmoke(x, y, z, vx, vz, shade) {
  const puff = pool[cursor]
  if (puff.age < LIFE) return false
  cursor = (cursor + 1) % CAPACITY
  Object.assign(puff, { x, y, z, vx, vz, shade, age: 0 })
  return true
}

function makeBatch() {
  const geometry = new THREE.PlaneGeometry()
  const stream = (size) => new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY * size), size).setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute('centerSize', stream(4))
  geometry.setAttribute('ink', stream(2))
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: `
      attribute vec4 centerSize;
      attribute vec2 ink;
      varying vec2 corner, tint;
      void main() {
        vec4 p = viewMatrix * vec4(centerSize.xyz, 1.);
        p.xy += position.xy * centerSize.w;
        corner = position.xy * 2.;
        tint = ink;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      varying vec2 corner, tint;
      void main() {
        float soft = 1. - smoothstep(0., 1., length(corner));
        gl_FragColor = vec4(vec3(tint.x), tint.y * soft);
        #include <colorspace_fragment>
      }`,
  })
  const batch = new THREE.InstancedMesh(geometry, material, CAPACITY)
  batch.name = 'car-smoke'
  batch.frustumCulled = false
  batch.renderOrder = 2
  return batch
}

export function drawSmoke(scene, dt) {
  let count = 0
  for (const puff of pool) {
    if (puff.age >= LIFE) continue
    puff.age += dt
    const u = puff.age / LIFE
    if (u >= 1) continue
    puff.x += puff.vx * dt
    puff.z += puff.vz * dt
    puff.y += (1.4 - u * .6) * dt
    if (!mesh) mesh = makeBatch()
    const { centerSize, ink } = mesh.geometry.attributes
    centerSize.setXYZW(count, puff.x, puff.y, puff.z, .7 + u * 2.2)
    // Shade is chosen as a screen grey; the shader works in linear light.
    ink.setXY(count, puff.shade ** 2.2, (u < .15 ? u / .15 : 1 - (u - .15) / .85) * .62)
    count++
  }
  if (!mesh) return
  mesh.count = count
  mesh.visible = count > 0
  if (!count) return
  if (mesh.parent !== scene) scene.add(mesh)
  mesh.geometry.attributes.centerSize.needsUpdate = mesh.geometry.attributes.ink.needsUpdate = true
}

export const smokePuffs = () => pool.reduce((n, puff) => n + (puff.age < LIFE), 0)
