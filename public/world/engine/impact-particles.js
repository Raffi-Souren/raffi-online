/** A shared pool of soft, camera-facing flecks. Presentation only. The
 * renderer owns the clock, so a dropped frame never changes a collision. */
import * as THREE from 'three'
import { cinematicQuality } from './quality-core.js'

const capacity = 64
const pool = Array.from({ length: capacity }, () => ({ age: 0, life: 0, ink: new THREE.Color() }))
let cursor = 0
let mesh

export function emitParticle(x, y, z, vx, vy, vz, color, size, duration, gravity) {
  const p = pool[cursor]
  cursor = (cursor + 1) % capacity
  p.x = x; p.y = y; p.z = z
  p.vx = vx; p.vy = vy; p.vz = vz
  p.ink.setHex(color)
  p.size = size
  p.age = 0
  p.life = duration
  p.gravity = gravity
}

export function impactDust(v) {
  const c = v.lastCollider
  const water = c?.tag === 'hydrant' && v.lastImpact > 6
  const nx = v.lastNormalX, nz = v.lastNormalZ
  const distance = v.collisionRadius || 1.7
  const x = c?.type === 'circle' ? c.x : v.x - nx * distance
  const z = c?.type === 'circle' ? c.z : v.z - nz * distance
  const count = water ? 28 : Math.min(20, Math.round(v.lastImpact))
  for (let i = 0; i < count; i++) {
    const a = i * 2.4
    const burst = water ? 1.1 : 3.8
    emitParticle(x, (v.y || 0) + .46, z,
      nx + Math.sin(a) * burst, (water ? 5.2 : 1) + i % 5 * .6, nz + Math.cos(a) * burst,
      water ? 0x9bdfff : i % 2 ? 0xff9328 : 0xffedac, water ? .21 : .11,
      (water ? .84 : .23) + (i % 4) * .06, 12)
  }
}

function makeBatch() {
  const geometry = new THREE.PlaneGeometry()
  const stream = () => new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute('centerSize', stream())
  geometry.setAttribute('ink', stream())
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false,
    vertexShader: `
      attribute vec4 centerSize, ink;
      varying vec2 corner;
      varying vec4 tint;
      void main() {
        vec4 p = viewMatrix * vec4(centerSize.xyz, 1.);
        p.xy += position.xy * centerSize.w;
        corner = position.xy * 2.;
        tint = ink;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      varying vec2 corner;
      varying vec4 tint;
      void main() {
        float edge = smoothstep(0., 1., 1. - dot(corner,corner));
        gl_FragColor = vec4(tint.rgb, tint.a * edge);
      }`,
  })
  const batch = new THREE.InstancedMesh(geometry, material, capacity)
  batch.name = 'vehicle:road-dust'
  batch.frustumCulled = false
  batch.renderOrder = 3
  return batch
}

export function drawParticles(scene, dt, tier, motion) {
  const enabled = motion && cinematicQuality(tier).atmosphere
  let count = 0
  for (const p of pool) {
    if (p.life <= 0) continue
    if (!enabled || p.age >= p.life) { p.life = 0; continue }
    if (!mesh) mesh = makeBatch()
    const t = p.age, u = t / p.life
    const { centerSize, ink } = mesh.geometry.attributes
    const smoke = p.gravity <= 0
    const y = p.y + p.vy * t - .5 * p.gravity * t * t
    centerSize.setXYZW(count, p.x + p.vx * t, y, p.z + p.vz * t, p.size * (smoke ? 1 + u : 1 - u * .4))
    ink.setXYZW(count, p.ink.r, p.ink.g, p.ink.b, (smoke ? .42 : 1) * (1 - u))
    count++
    p.age += dt
  }
  if (!mesh) return
  mesh.count = count
  mesh.visible = count > 0
  if (count) {
    if (mesh.parent !== scene) scene.add(mesh)
    mesh.geometry.attributes.centerSize.needsUpdate = mesh.geometry.attributes.ink.needsUpdate = true
  }
}
