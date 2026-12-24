/**
 * RAFFI WORLD — parametric vehicles.
 *
 * Each car is one merged, vertex-coloured mesh. Dimensions and paint still
 * come from vehicles.json, but bodywork, glass, lamps, wheels and blob shadow
 * share one atlas-backed material and therefore submit as one draw call.
 */

import * as THREE from 'three'
import { hexToRgb, makeRng } from '../engine/state.js'
import { attachHeroVehicle, updateHeroVehicle } from '../engine/hero-vehicle.js'
import { createSuspension, stepSuspension } from '../engine/suspension-core.js'
import { MeshBuilder } from './builder.js'
import { makeSkateboard } from './skateboard.js'
import { buildStreetVehicle } from './vehicle-kit.js'

function addBox(builder, options) {
  const start = builder.vertCount
  builder.box(options)
  return { start, end: builder.vertCount }
}

function rangeWithShade(builder, range, baseHex) {
  const rgb = hexToRgb(baseHex)
  const channels = [rgb.r, rgb.g, rgb.b]
  let channel = 0
  if (channels[1] > channels[channel]) channel = 1
  if (channels[2] > channels[channel]) channel = 2
  const denom = Math.max(channels[channel], 0.0001)
  const shade = new Float32Array(range.end - range.start)
  for (let i = range.start; i < range.end; i++) {
    shade[i - range.start] = builder.col[i * 3 + channel] / denom
  }
  return { ...range, shade }
}

function paintRange(attribute, range, hex, strength = 1) {
  if (!range) return
  if (Array.isArray(range)) { range.forEach(part => paintRange(attribute, part, hex, strength)); return }
  const rgb = hexToRgb(hex)
  for (let i = range.start; i < range.end; i++) {
    const shade = range.shade ? range.shade[i - range.start] : 1
    attribute.setXYZ(i, rgb.r * shade * strength, rgb.g * shade * strength, rgb.b * shade * strength)
  }
}

function deformWheel(attribute, base, wheel, spin, steer, normals, baseNormals, travel = 0) {
  const { x: px, y: py, z: pz } = wheel.pivot
  const cosX = Math.cos(spin)
  const sinX = Math.sin(spin)
  const cosY = Math.cos(steer)
  const sinY = Math.sin(steer)

  for (let i = wheel.start; i < wheel.end; i++) {
    const o = i * 3
    let x = base[o] - px
    let y = base[o + 1] - py
    let z = base[o + 2] - pz

    const spunY = y * cosX - z * sinX
    const spunZ = y * sinX + z * cosX
    y = spunY
    z = spunZ

    const steeredX = x * cosY + z * sinY
    const steeredZ = -x * sinY + z * cosY
    x = steeredX
    z = steeredZ

    attribute.setXYZ(i, px + x, py + y + travel, pz + z)
    if (normals && baseNormals) {
      const nx = baseNormals[o], ny = baseNormals[o + 1], nz = baseNormals[o + 2]
      const sy = ny * cosX - nz * sinX, sz = ny * sinX + nz * cosX
      normals.setXYZ(i, nx * cosY + sz * sinY, sy, -nx * sinY + sz * cosY)
    }
  }
}

// Arc 22. The two annular motors have open centres. A split fork lands at
// each rim bearing and the pressure bars stay fixed while the front ring
// steers. Keep the rider targets and visible grips in the same coordinates.
function makeScooter(arch, seed, material, atlas, lighting) {
  const s = arch.silhouette
  const [shell, accent] = makeRng('veh:scooter:' + seed).pick(arch.colors)
  const b = new MeshBuilder(lighting, atlas)
  const white = atlas.uv('white')
  const carbon = '#15202b', rubber = '#0b111b', chrome = '#b9d0d4'
  const hull = [], cabin = [], wheels = []
  const axle = s.wheelbase / 2, radius = s.wheelRadius
  const bar = { y: s.deckHeight + s.stemHeight, z: axle - .19, grip: s.handleWidth / 2 - .068 }

  // A strut follows its two endpoints in side view. Transform its normals
  // too so the polished shoulders catch light as the whole ride banks.
  function strut(x, y0, z0, y1, z1, w, d, color) {
    const h = Math.hypot(z1 - z0, y1 - y0)
    const c = (y1 - y0) / h, sn = (z1 - z0) / h
    const range = addBox(b, { x, y: 0, z: 0, w, h, d, color, rect: white, emissive: color === accent })
    for (let i = range.start; i < range.end; i++) {
      const k = i * 3 + 1, y = b.pos[k], z = b.pos[k + 1]
      b.pos[k] = (y0 + y1) / 2 + c * y - sn * z
      b.pos[k + 1] = (z0 + z1) / 2 + sn * y + c * z
      const ny = b.normals[k], nz = b.normals[k + 1]
      b.normals[k] = c * ny - sn * nz
      b.normals[k + 1] = sn * ny + c * nz
    }
    if (color === shell) hull.push(rangeWithShade(b, range, shell))
    if (color === accent) cabin.push(rangeWithShade(b, range, accent))
  }

  // Recessed battery tray, inset tread and a thin lit seam along both sills.
  const y = s.deckHeight, edge = s.width / 2
  strut(0, y - .022, -.31, y - .022, .31, s.width - .052, .085, carbon)
  strut(0, y + .039, -.33, y + .039, .33, s.width - .04, .042, rubber)
  for (const side of [-1, 1]) {
    const x = (edge - .026) * side
    strut(x, y, -.323, y, .323, .054, .096, shell)
    strut(x + side * .028, y + .012, -.26, y + .012, .26, .005, .015, accent)
    for (const end of [-1, 1]) {
      // Forks run outboard of the tyre, leaving clearance at full lock.
      strut(side * .136, y, end * .297, radius + .072, end * .461, .063, .082, shell)
      strut(side * .122, radius + .063, end * .447, radius + .219, end * .577, .042, .043, chrome)
      strut(side * .095, radius + .119, end * .48, radius + .166, end * .521, .094, .045, carbon)
    }
    strut(side * .122, radius + .205, -.565, radius + .26, -.69, .047, .044, carbon)
    strut(side * .122, radius + .204, .566, radius + .277, .532, .046, .046, carbon)
    // The split mast leaves daylight between the blades.
    strut(side * .055, .496, .532, bar.y, bar.z, .046, .075, shell)
    strut(side * .055, .583, .555, bar.y - .064, bar.z + .049, .022, .009, accent)
    strut(side * .055, .604, .473, bar.y - .087, bar.z - .026, .022, .009, accent)
    strut(side * bar.grip, bar.y, bar.z - .025, bar.y, bar.z + .025, .137, .05, rubber)
  }
  strut(0, .512, .489, .512, .567, .292, .039, carbon)
  strut(0, .517, .567, .517, .574, .211, .014, accent)
  strut(0, bar.y, bar.z - .02, bar.y, bar.z + .02, s.handleWidth - .15, .039, chrome)
  strut(0, bar.y - .011, bar.z - .053, bar.y + .012, bar.z + .072, .184, .05, carbon)
  strut(0, bar.y + .017, bar.z - .047, bar.y + .021, bar.z - .02, .11, .006, accent)
  const head = addBox(b, { y: bar.y + .01, z: bar.z + .074, w: .158, h: .022, d: .009, color: '#d9fbff', rect: white, emissive: true })
  strut(0, radius + .255, -.716, radius + .255, -.651, .29, .055, carbon)
  const tail = addBox(b, { y: radius + .255, z: -.717, w: .26, h: .029, d: .009, color: '#ff3a2e', rect: white, emissive: true })

  for (const z of [-axle, axle]) {
    const start = b.vertCount
    // Sweep a closed, bevelled cross-section around the axle. Offset
    // registration marks on the luminous rim show the direction of spin.
    const profile = [
      [-.034, 1, rubber], [.034, 1, carbon], [.058, .91, rubber],
      [.058, .78, chrome], [.058, .73, accent], [.058, .65, carbon],
      [.046, .59, carbon], [-.046, .59, carbon], [-.058, .65, accent],
      [-.058, .73, chrome], [-.058, .78, rubber], [-.058, .91, carbon],
    ]
    const point = (i, angle) => {
      const [x, r] = profile[i]
      return { x, y: radius * (1 + r * Math.cos(angle)), z: z + radius * r * Math.sin(angle) }
    }
    const segments = 24, step = 2 * Math.PI / segments
    for (let i = 0; i < profile.length; i++) {
      const j = (i + 1) % profile.length
      for (let k = 0; k < segments; k++) {
        const u = k * step, v = u + step
        const color = profile[i][2] === accent && k % 8 < 2 ? '#ebfcff' : profile[i][2]
        const first = b.vertCount
        b.quad([point(i, u), point(i, v), point(j, v), point(j, u)], color, white, 1, 1, { emissive: color === accent })
        if (color === accent) {
          const band = cabin.at(-1)
          if (band?.end === first) band.end = b.vertCount
          else cabin.push({ start: first, end: b.vertCount })
        }
      }
    }
    wheels.push({ start, end: b.vertCount, front: z > 0, pivot: { x: 0, y: radius, z } })
  }

  const geometry = b.build()
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'vehicle:scooter'
  mesh.castShadow = mesh.receiveShadow = true
  mesh.userData = {
    archetype: 'scooter', kind: 'scooter', handling: arch.handling,
    length: s.length, width: s.width, bar,
    paint: [shell, accent], paintRanges: { hull, cabin },
    wheels, wheelRadius: radius, wheelSpin: 0,
    lights: { head: [head], tail: [tail] },
    basePositions: new Float32Array(geometry.attributes.position.array),
    baseNormals: new Float32Array(geometry.attributes.normal.array),
  }
  return mesh
}

/** Builds one data-driven vehicle as a single draw-call mesh. */
export function makeVehicle(vehData, archetypeId, seed, material, atlas, lighting) {
  const arch = vehData.archetypes[archetypeId]
  if (!arch) return null
  if (arch.kind === 'skateboard') return makeSkateboard(arch, material, atlas, lighting)
  if (arch.kind === 'scooter') return makeScooter(arch, seed, material, atlas, lighting)
  const rng = makeRng('veh:' + archetypeId + ':' + seed)
  const S = arch.silhouette
  const J = arch.jitter || {}
  // A model has one stable body shape so the pooled fleet can share geometry.
  // Paint still varies per spawn; consuming the old draws keeps that palette
  // selection and every later seeded choice stable.
  const shapeRng = makeRng('vehicle-shape:' + archetypeId)
  const jit = (v, amount) => {
    rng.next()
    return v * (1 + shapeRng.range(-(amount || 0), amount || 0))
  }
  const length = jit(S.length, J.length)
  const width = jit(S.width, J.width)
  const [paintA, paintB] = rng.pick(arch.colors)
  // Visual dimensions are modernized independently from the authored collision
  // footprint, handling and seeded paint choices.
  jit(S.cabin.height, J.cabinHeight)
  const args = { archetype: archetypeId, appearance: arch.appearance, silhouette: S, length, width, paint: [paintA, paintB], atlas, lighting }
  const near = buildStreetVehicle({ ...args, detail: true })
  const far = buildStreetVehicle({ ...args, detail: false })
  let farDisposed = false
  near.geometry.addEventListener('dispose', () => {
    if (!farDisposed) { farDisposed = true; far.geometry.dispose() }
  })
  const mesh = new THREE.Mesh(near.geometry, material)
  mesh.name = 'vehicle:' + archetypeId
  mesh.frustumCulled = true
  mesh.castShadow = true
  mesh.receiveShadow = true
  mesh.userData = {
    archetype: archetypeId, handling: arch.handling, length, width,
    paint: [paintA, paintB], wheelRadius: S.wheelRadius, wheelSpin: 0,
    suspension: createSuspension(archetypeId, S, length, near.apron), bodyMatrix: new THREE.Matrix4(),
    instanceBody: [0, 0, 0, 0],
    ...near, strobeOn: true,
    vehicleLods: [near, far], vehicleLodDistance: 36, vehicleLodHysteresis: 5,
  }
  delete mesh.userData.geometry
  attachHeroVehicle(mesh, atlas, S)
  return mesh
}

// One transform for the authored car, unbatched fallback, lights, occupants
// and wipers. The GPU reconstructs this same rotation about axle height.
const tilt = new THREE.Euler()
function poseBody(ud, s) {
  const m = ud.bodyMatrix.makeRotationFromEuler(tilt.set(s.pitch, 0, s.roll, 'YXZ'))
  const e = m.elements, r = s.radius
  m.setPosition(-r * e[4], s.heave + r * (1 - e[5]), -r * e[6])
  ud.instanceBody[0] = Math.sin(s.pitch)
  ud.instanceBody[1] = Math.sin(s.roll)
  ud.instanceBody[2] = s.heave
  ud.instanceBody[3] = s.split
}

const point = new THREE.Vector3()
const hinge = new THREE.Matrix4()
function deformShell(ud, position, normal) {
  function transform(start, end, matrix) {
    for (let i = start; i < end; i++) {
      point.fromArray(ud.basePositions, i * 3).applyMatrix4(matrix)
      position.setXYZ(i, point.x, point.y, point.z)
      if (normal) {
        point.fromArray(ud.baseNormals, i * 3).transformDirection(matrix)
        normal.setXYZ(i, point.x, point.y, point.z)
      }
    }
  }
  transform(0, ud.wheels[0].start, ud.bodyMatrix)
  function swing({ pivot, ranges }, angle) {
    hinge.makeRotationY(angle)
    point.copy(pivot).applyMatrix4(hinge).negate().add(pivot)
    hinge.setPosition(point).premultiply(ud.bodyMatrix)
    for (const range of ranges) transform(range.start, range.end, hinge)
  }
  if (ud.driverDoor?.angle) swing(ud.driverDoor, -ud.driverDoor.angle)
  if (ud.passengerDoor?.angle) swing(ud.passengerDoor, ud.passengerDoor.angle)
}

export function swingDriverDoor(mesh, angle) { swingDoor(mesh, mesh.userData.driverDoor, angle) }
export function swingPassengerDoor(mesh, angle) { swingDoor(mesh, mesh.userData.passengerDoor, angle) }

function swingDoor(mesh, door, angle) {
  const ud = mesh.userData
  if (!door || door.angle === angle) return
  door.angle = angle
  if (ud.actorBatched) return
  const { position, normal } = mesh.geometry.attributes
  deformShell(ud, position, normal)
  position.needsUpdate = normal.needsUpdate = true
}

/** Per-frame cosmetics without splitting the vehicle into extra draw calls. */
export function animateVehicle(veh, dt, speed, steer, braking, ride) {
  const ud = veh.userData
  const position = veh.geometry?.getAttribute('position')
  const color = veh.geometry?.getAttribute('color')
  const normal = veh.geometry?.getAttribute('normal')
  if (!position || !color) return

  ud.wheelSpin += (speed / (ud.wheelRadius || 0.34)) * dt
  const s = ud.suspension
  if (s) poseBody(ud, stepSuspension(s, dt, speed, steer, ride))
  ud.instancePose = [ud.wheelSpin, s?.steer ?? steer * 0.5, braking ? 1 : 0.35,
    ud.strobeDead ? 0 : ud.strobe && Math.sin(performance.now() * 0.001 * Math.PI * 2 * 5.5) <= 0 ? 0.02 : 1]
  if (updateHeroVehicle(veh, braking)) return
  if (ud.actorBatched) {
    ud.strobeOn = ud.instancePose[3] === 1
    return
  }
  if (s) deformShell(ud, position, normal)
  for (const [i, wheel] of ud.wheels.entries()) {
    const angle = ud.instancePose[1] + Math.sign(wheel.pivot.x) * (s?.split ?? 0)
    deformWheel(position, ud.basePositions, wheel, ud.wheelSpin, wheel.front ? angle : 0, normal, ud.baseNormals, s?.travel[i])
  }
  position.needsUpdate = true
  if (normal) normal.needsUpdate = true

  const tailStrength = braking ? 1 : 0.35
  for (const range of ud.lights.tail) paintRange(color, range, '#ff3a2e', tailStrength)

  if (ud.strobe) {
    const on = Math.sin(performance.now() * 0.001 * Math.PI * 2 * 5.5) > 0
    if (on !== ud.strobeOn) {
      if (ud.strobeColors) {
        // Red, then blue: the two halves of the bar take turns.
        paintRange(color, ud.strobe, ud.strobeColors[0], on ? 1 : 0.06)
        paintRange(color, ud.strobeB, ud.strobeColors[1], on ? 0.06 : 1)
      } else paintRange(color, ud.strobe, '#39e6ff', on ? 1 : 0.02)
      ud.strobeOn = on
    }
  }
  color.needsUpdate = true
}

/** Repaints the merged hull and cabin colour ranges in place. */
export function repaint(veh, vehData, seed) {
  const arch = vehData.archetypes[veh.userData.archetype]
  const rng = makeRng('repaint:' + seed)
  const [a, b] = rng.pick(arch.colors)
  const color = veh.geometry.getAttribute('color')
  paintRange(color, veh.userData.paintRanges.hull, a)
  paintRange(color, veh.userData.paintRanges.cabin, b)
  color.needsUpdate = true
  veh.userData.paint = [a, b]
  veh.userData.damage = 0
}

/** Garage finishes reuse the existing body ranges; glass and wheels keep their materials. */
export function paintVehicle(veh, body, roof) {
  const colors = veh.geometry.getAttribute('color')
  paintRange(colors, veh.userData.paintRanges.hull, body)
  paintRange(colors, veh.userData.paintRanges.cabin, roof)
  colors.needsUpdate = true
  veh.userData.paint = [body, roof]
}
