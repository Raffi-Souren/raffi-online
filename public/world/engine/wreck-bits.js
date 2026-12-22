/**
 * What comes off a car stays in the street a while: hubcaps that roll away
 * and spin down, bumpers, lamp glass. One shape stretched to fit, one draw.
 * Presentation only: nothing here is solid, and nothing reads it back.
 */
import * as THREE from 'three'
import { bus, state } from './state.js'
import { emitParticle } from './impact-particles.js'
import { ROAD_Y } from '../gen/roads.js'

const CAPACITY = 40
const STAY = 45 // seconds
const GRAVITY = 14
const SIZE = { hubcap: [.21, .03, .21], bumper: [.14, 1.5, .05], glass: [.075, .014, .055] }
const bits = []
let cursor = 0
let mesh = null
let scene = null
let made = 0

// Spread without Math.random: the same crash throws the same pieces.
const spread = (n) => { const x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x) - .5 }

function throwBit(kind, x, y, z, vx, vy, vz, tint) {
  const bit = bits[cursor] ||= {}
  cursor = (cursor + 1) % CAPACITY
  const n = ++made
  Object.assign(bit, { kind, x, y, z, vx, vy, vz, tint, age: 0, resting: false, rings: 0, rolling: kind === 'hubcap',
    yaw: Math.atan2(vx, vz), roll: spread(n) * 6, spin: spread(n + 3) * 14, tilt: 0, tumble: spread(n + 7) * 9, pitch: spread(n + 9) * 3 })
}

export function initWreckBits(target) {
  scene = target
  bits.length = 0
  cursor = 0
  bus.on('wreck-part', dropPart)
}

function dropPart({ mesh: car, part, at, x, z, speed, rolling }) {
  const ud = car.userData, yaw = car.rotation.y
  const sin = Math.sin(yaw), cos = Math.cos(yaw)
  const end = at.startsWith('front') || at === 'front' ? 1 : -1, side = at.endsWith('Left') ? 1 : -1
  const w = ud.width / 2, l = ud.length / 2
  const place = (across, along) => ({ x: car.position.x + cos * across + sin * along, z: car.position.z - sin * across + cos * along })
  const vx = ud.vx || 0, vz = ud.vz || 0
  const kick = Math.min(5, 1.2 + (speed || 0) * .22)
  const y = car.position.y
  if (part === 'hubcap') {
    const from = place(side * (w + .08), end * l * .6)
    throwBit('hubcap', from.x, y + .32, from.z, vx * .6 + cos * side * kick * .7, 1.3, vz * .6 - sin * side * kick * .7, 0xd6dbe2)
    bus.emit('street-sfx', { id: 'hubcap', x: from.x, z: from.z, reach: 60 })
  } else if (part === 'bumper') {
    // The detailed car's bumpers are part of its shell, so they only bend.
    if (ud.heroVehicle) return
    const from = place(0, end * (l + .15))
    // It goes out from under the two of them, to one side.
    const out = (spread(made + 1) > 0 ? 1 : -1) * (2.6 + kick * .3)
    throwBit('bumper', from.x + cos * Math.sign(out) * w * .8, y + .5, from.z - sin * Math.sign(out) * w * .8, vx * .25 + cos * out, 2.2, vz * .25 - sin * out, 0x4d535c)
  } else {
    const from = place(side * w * .75, end * l)
    for (let i = 0; i < 4; i++) {
      const n = made + i * 5
      throwBit('glass', from.x, y + .62, from.z, vx * .4 + sin * end * kick * .4 + spread(n) * 4.6, 1.6 + spread(n + 1) * 1.8, vz * .4 + cos * end * kick * .4 + spread(n + 2) * 4.6, end > 0 ? 0xe9f0f5 : 0xb5352c)
    }
    bus.emit('street-sfx', { id: 'glass', x, z, reach: 46, gain: .55 })
  }
  if (!rolling) spray(x, y + .5, z, vx, vz, speed)
}

/** Sparks and flecks where metal met metal (the finer tiers only). */
export function spray(x, y, z, vx, vz, speed) {
  const count = Math.min(14, Math.round(speed || 0))
  for (let i = 0; i < count; i++) {
    emitParticle(x, y, z, vx * .35 + spread(made + i) * 7, 1 + (i % 5) * .7, vz * .35 + spread(made + i * 3 + 1) * 7,
      i % 3 ? 0xffb45a : 0xfff1c4, .09, .22 + (i % 4) * .07, 12)
  }
}

function step(bit, dt) {
  bit.age += dt
  if (bit.resting) return
  const half = bit.kind === 'hubcap' ? (bit.rolling ? SIZE.hubcap[0] : .03) : .06
  bit.vy -= GRAVITY * dt
  bit.x += bit.vx * dt
  bit.y += bit.vy * dt
  bit.z += bit.vz * dt
  const speed = Math.hypot(bit.vx, bit.vz)
  const ground = ROAD_Y + half
  if (bit.y <= ground) {
    bit.y = ground
    if (bit.vy < -1.4) {
      bit.vy *= -.38
      if (bit.kind !== 'glass' && bit.rings++ < 3) bus.emit('street-sfx', { id: bit.kind === 'hubcap' ? 'hubcap' : 'bumper-drop', x: bit.x, z: bit.z, reach: 50, gain: .8 / bit.rings, rate: 1 + bit.rings * .06 })
    } else bit.vy = 0
    const drag = bit.rolling ? 2.6 : 7
    const left = Math.max(0, speed - drag * dt)
    if (speed > 1e-4) { bit.vx *= left / speed; bit.vz *= left / speed }
    bit.tumble *= Math.exp(-6 * dt)
    bit.pitch += (Math.round(bit.pitch / Math.PI) * Math.PI - bit.pitch) * Math.min(1, 9 * dt)
  }
  if (bit.rolling) {
    // It rolls on its rim in a lazy curve, then wobbles flat.
    bit.yaw += bit.spin * .06 * dt
    const pace = Math.hypot(bit.vx, bit.vz)
    bit.vx = Math.sin(bit.yaw) * pace
    bit.vz = Math.cos(bit.yaw) * pace
    bit.roll += pace / SIZE.hubcap[0] * dt
    if (pace < 1.1 && bit.vy === 0) {
      bit.tilt += dt * 1.9
      if (bit.tilt >= 1) {
        bit.rolling = false
        bit.vx = bit.vz = bit.tumble = bit.pitch = 0
        bus.emit('street-sfx', { id: 'hubcap-settle', x: bit.x, z: bit.z, reach: 40 })
      }
    }
  } else if (bit.vy === 0 && Math.hypot(bit.vx, bit.vz) < .05) bit.resting = true
  else { bit.pitch += bit.tumble * dt; bit.yaw += bit.spin * .4 * dt * (bit.vy === 0 ? .2 : 1) }
}

const matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), part = new THREE.Quaternion()
const at = new THREE.Vector3(), size = new THREE.Vector3(), ink = new THREE.Color()
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1)

function pose(bit) {
  turn.setFromAxisAngle(Y, bit.yaw)
  if (bit.kind === 'hubcap') {
    // Upright on its rim while it rolls, face up once it has fallen over.
    const upright = bit.rolling ? 1 - Math.min(1, bit.tilt) ** 2 : 0
    const wobble = bit.rolling && bit.tilt > 0 ? Math.sin(bit.tilt * 26) * .16 * (1 - bit.tilt) : 0
    turn.multiply(part.setFromAxisAngle(Z, Math.PI / 2 * upright + wobble)).multiply(part.setFromAxisAngle(Y, bit.roll))
  } else if (bit.kind === 'bumper') {
    turn.multiply(part.setFromAxisAngle(X, bit.pitch)).multiply(part.setFromAxisAngle(Z, Math.PI / 2))
  } else turn.multiply(part.setFromAxisAngle(X, bit.pitch))
  const fade = Math.min(1, (STAY - bit.age) / 1.2)
  return matrix.compose(at.set(bit.x, bit.y, bit.z), turn, size.set(...SIZE[bit.kind]).multiplyScalar(Math.max(.001, fade)))
}

export function updateWreckBits(dt) {
  if (!scene || (!bits.length && !mesh)) return
  let count = 0
  for (const bit of bits) {
    if (!bit.kind || bit.age >= STAY) continue
    if (dt > 0) step(bit, dt)
    if (Math.abs(bit.x - state.player.x) > 120 || Math.abs(bit.z - state.player.z) > 120) continue
    if (!mesh) {
      mesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 10), new THREE.MeshLambertMaterial(), CAPACITY)
      mesh.name = 'wreck-bits'
      mesh.frustumCulled = false
    }
    mesh.setMatrixAt(count, pose(bit))
    mesh.setColorAt(count++, ink.setHex(bit.tint))
  }
  if (!mesh) return
  mesh.count = count
  mesh.visible = count > 0
  if (!count) return
  if (mesh.parent !== scene) scene.add(mesh)
  mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true
}

export const wreckBitCount = () => bits.filter((bit) => bit.kind && bit.age < STAY).length
