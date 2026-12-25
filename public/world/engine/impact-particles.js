/** A shared pool of soft, camera-facing flecks. Presentation only. The
 * renderer owns the clock, so a dropped frame never changes a collision. */
import * as THREE from 'three'
import { cinematicQuality } from './quality-core.js'

const capacity = 64
const pool = Array.from({ length: capacity }, () => ({ age: 0, life: 0, ink: new THREE.Color() }))
let cursor = 0
let mesh

/** Sparks and water fall (`gravity`). Anything that does not is smoke, off the ground at `floor`. */
export function emitParticle(x, y, z, vx, vy, vz, color, size, duration, gravity, floor = y) {
  const p = pool[cursor]
  cursor = (cursor + 1) % capacity
  p.x = x; p.y = y; p.z = z
  p.vx = vx; p.vy = vy; p.vz = vz
  p.ink.setHex(color)
  p.size = size
  p.age = 0
  p.life = duration
  p.gravity = gravity
  p.floor = floor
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
  geometry.setAttribute('puff', new THREE.InstancedBufferAttribute(new Float32Array(capacity * 2), 2).setUsage(THREE.DynamicDrawUsage))
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false,
    vertexShader: `
      attribute vec4 centerSize, ink;
      attribute vec2 puff; // the ground under it, and a shape of its own: 0 for a spark
      varying vec2 corner, air;
      varying vec4 tint;
      void main() {
        vec4 p = viewMatrix * vec4(centerSize.xyz, 1.);
        vec2 offset = position.xy * centerSize.w;
        p.xy += offset;
        corner = position.xy * 2.;
        tint = ink;
        air = vec2(centerSize.y + dot(viewMatrix[1].xy, offset) - puff.x, puff.y);
        // A puff in the lens is a wall, not smoke.
        if (puff.y > 0.) tint.a *= smoothstep(1.5, 5., -p.z);
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      varying vec2 corner, air;
      varying vec4 tint;
      void main() {
        float edge = smoothstep(0., 1., 1. - dot(corner,corner));
        // Smoke is thin at the rim, uneven inside, and gone before the road can cut it.
        if (air.y > 0.) edge *= edge * (.7 + .3 * sin(corner.x * 4. + air.y) * sin(corner.y * 5. - air.y * 1.7)) * smoothstep(-.02, .32, air.x);
        gl_FragColor = vec4(tint.rgb, tint.a * edge);
      }`,
  })
  const batch = new THREE.InstancedMesh(geometry, material, capacity)
  batch.name = 'vehicle:road-dust'
  batch.frustumCulled = false
  batch.renderOrder = 3
  return batch
}

/** How much of the sky and the sun a puff of smoke gives back. The rest is the street's own light: lamps, windows, tail lights. */
const STREET = .1
const lit = new THREE.Color()
export function smokeLight({ sun, hemi }) {
  lit.copy(hemi.color).add(hemi.groundColor).multiplyScalar(hemi.intensity / 2)
  lit.r += sun.color.r * sun.intensity / 2; lit.g += sun.color.g * sun.intensity / 2; lit.b += sun.color.b * sun.intensity / 2
  return lit.multiplyScalar(1 / Math.PI).addScalar(STREET)
}

export function drawParticles(scene, dt, tier, motion, light = null) {
  const enabled = motion && cinematicQuality(tier).atmosphere
  let count = 0
  for (const [i, p] of pool.entries()) {
    if (p.life <= 0) continue
    if (!enabled || p.age >= p.life) { p.life = 0; continue }
    if (!mesh) mesh = makeBatch()
    const t = p.age, u = t / p.life
    const { centerSize, ink, puff } = mesh.geometry.attributes
    const smoke = p.gravity <= 0, glow = smoke && light
    const y = p.y + p.vy * t - .5 * p.gravity * t * t
    centerSize.setXYZW(count, p.x + p.vx * t, y, p.z + p.vz * t, p.size * (smoke ? 1 + 1.6 * u : 1 - u * .4))
    ink.setXYZW(count, p.ink.r * (glow ? light.r : 1), p.ink.g * (glow ? light.g : 1), p.ink.b * (glow ? light.b : 1), smoke ? .8 * Math.min(1, u * 10) * (1 - u) : 1 - u)
    puff.setXY(count, p.floor, smoke ? 1 + i * 2.4 : 0)
    count++
    p.age += dt
  }
  if (!mesh) return
  mesh.count = count
  mesh.visible = count > 0
  if (count) {
    if (mesh.parent !== scene) scene.add(mesh)
    for (const name of ['centerSize', 'ink', 'puff']) mesh.geometry.attributes[name].needsUpdate = true
  }
}
