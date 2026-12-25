/** Rear tires write a pair of ribbons into one ring. Smoke and the tailpipe
 * borrow the impact pool, so even a boosted slide into a pole uses two draws. */
import * as THREE from 'three'
import { emitParticle } from './impact-particles.js'
import { cinematicQuality } from './quality-core.js'

const QUADS = 240
const LIFE = 6
const edges = [-1, 1, 1, -1, 1, -1]
const current = [false, false, true, false, true, true]

function rearAxle(v, axle) {
  const wheel = v.mesh?.userData?.wheels?.[0]?.pivot
  const rear = wheel?.z ?? -1.35
  const sin = Math.sin(v.yaw), cos = Math.cos(v.yaw)
  axle.x = v.x + sin * rear
  axle.z = v.z + cos * rear
  axle.track = Math.abs(wheel?.x ?? .74)
  axle.right = v.tireSupport?.[0] ?? v.y ?? 0
  axle.left = v.tireSupport?.[2] ?? v.y ?? 0
  axle.sin = sin
  axle.cos = cos
}

export function createVehicleVfx(scene) {
  const positions = new THREE.BufferAttribute(new Float32Array(QUADS * 18), 3).setUsage(THREE.DynamicDrawUsage)
  const colors = new THREE.BufferAttribute(new Uint8Array(QUADS * 24).fill(255), 4, true).setUsage(THREE.DynamicDrawUsage)
  const ages = new Float32Array(QUADS / 2)
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', positions)
  geometry.setAttribute('color', colors)
  const material = new THREE.MeshBasicMaterial({
    color: '#121826', vertexColors: true, transparent: true, opacity: .42, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    side: THREE.DoubleSide, forceSinglePass: true,
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'vehicle:rubber'
  mesh.frustumCulled = mesh.visible = false
  scene.add(mesh)
  let previous = {}, next = {}, tracked = null, cursor = 0, used = 0, smoke = 0, plume = 0

  return function update(v, dt, tier, motion, handbrake) {
    if (!(dt > 0)) return
    const enhanced = motion && cinematicQuality(tier).atmosphere
    const capacity = enhanced ? QUADS / 2 : QUADS / 4
    if (used > capacity) { cursor = used = 0 }
    let live = false
    for (let i = 0; i < used; i++) {
      if (ages[i] >= LIFE) continue
      ages[i] += dt
      live ||= ages[i] < LIFE
      if (ages[i] < LIFE - 1.5) continue
      const opacity = Math.max(0, (LIFE - ages[i]) / 1.5)
      for (let j = 0; j < 12; j++) colors.setW(i * 12 + j, opacity)
      colors.needsUpdate = true
    }
    const moving = v?.kind === 'car' && Math.abs(v.speed) > 4
    const marking = moving && (enhanced ? v.slip > .42 : handbrake)
    if (marking) {
      rearAxle(v, next)
      const travel = Math.hypot(next.x - previous.x, next.z - previous.z)
      if (v === tracked && travel > .01 && travel < 3) {
        if (cursor >= capacity) cursor = 0
        const first = cursor * 12
        for (let j = 0; j < 12; j++) {
          const side = j < 6 ? -1 : 1
          const axle = current[j % 6] ? next : previous
          const x = side * axle.track + edges[j % 6] * .085
          const height = side < 0 ? axle.right : axle.left
          positions.setXYZ(first + j, axle.x + axle.cos * x, height + .045, axle.z - axle.sin * x)
          colors.setW(first + j, 1)
        }
        positions.needsUpdate = colors.needsUpdate = true
        ages[cursor++] = 0
        used = Math.max(used, cursor)
        live = true
      }
      if (enhanced && v.slip > .5) {
        smoke -= dt
        if (smoke <= 0) {
          smoke += THREE.MathUtils.clamp(.8 / Math.abs(v.speed), .03, .05) // as thick at speed
          for (let side = -1; side <= 1; side += 2) {
            const vx = next.cos * side, vz = -next.sin * side
            emitParticle(next.x + vx * next.track, (v.y || 0) + .16, next.z + vz * next.track,
              vx, .7, vz, 0xb7b6b8, .55 + v.slip * .5, .8, 0, v.y || 0)
          }
        }
      }
      tracked = v
      const swap = previous
      previous = next
      next = swap
    } else tracked = null
    geometry.setDrawRange(0, used * 12)
    mesh.visible = live
    if (!enhanced || !moving || v.speed <= 0 || !(v.boosting || v.shiftTimer > 0)) return
    plume -= dt
    if (plume > 0) return
    plume += .035
    const sin = Math.sin(v.yaw), cos = Math.cos(v.yaw)
    const tail = (v.mesh?.userData?.length || 4.5) * .5 + .08
    const dx = v.speed * .78 - 3
    emitParticle(v.x - sin * tail - cos * .48, (v.y || 0) + .31, v.z - cos * tail + sin * .48,
      sin * dx, .15, cos * dx, v.boosting ? 0x5ecaff : 0xffad46, v.boosting ? .48 : .39, .105, 1)
  }
}
