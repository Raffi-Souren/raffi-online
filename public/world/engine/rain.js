/** World-space drizzle and spray. The city draws into a linear target.
 * The final grade and bloom are shared with the street behind each drop. */
import * as THREE from 'three'
import { makeRng, state } from './state.js'
import { MAX_DROPS, MAX_QUADS, rainLevel, tirePlume, wetCars, wiperAngle } from './rain-core.js'

function shower() {
  const rng = makeRng('harbour:showers')
  const geometry = new THREE.BufferGeometry()
  const seed = new Float32Array(MAX_DROPS * 6)
  const gust = new Float32Array(seed.length)
  for (let i = 0; i < seed.length; i += 6) {
    // Each pair of vertices identifies one streak. Both ends wrap together.
    // Use an independent fall speed so the field never converges to a sheet.
    for (let axis = 0; axis < 3; axis++) {
      seed[i + axis] = seed[i + axis + 3] = rng.next()
      gust[i + axis] = gust[i + axis + 3] = rng.next()
    }
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(seed, 3))
  geometry.setAttribute('gust', new THREE.BufferAttribute(gust, 3))
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false,
    uniforms: {
      uTime: { value: 0 }, uRain: { value: 0 },
      uCentre: { value: new THREE.Vector3() }, uSpan: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 gust;
      uniform float uTime, uRain, uSpan;
      uniform vec3 uCentre;
      varying float opacity;
      void main() {
        float tail = float(gl_VertexID % 2);
        vec3 size = vec3(uSpan, 15.0, uSpan);
        vec3 velocity = vec3(1.5 + gust.x, -7.5 - gust.y * 3.0, 0.7);
        vec3 head = position * size + velocity * uTime;
        // Wrap an infinite field around the viewer. Moving the camera changes
        // which drops are drawn, without dragging the field along with it.
        vec3 cell = fract((head - uCentre) / size + 0.5) - 0.5;
        vec3 world = uCentre + cell * size - velocity * tail * (0.012 + 0.014 * gust.z);
        vec3 edge = smoothstep(vec3(0.34), vec3(0.5), abs(cell));
        float fade = 1.0 - max(max(edge.x, edge.y), edge.z);
        vec4 eye = viewMatrix * vec4(world, 1.0);
        fade *= smoothstep(1.3, 3.8, -eye.z) * smoothstep(0.0, 0.4, world.y);
        opacity = uRain * fade * (0.07 + 0.14 * gust.z) * (1.0 - tail * 0.88);
        gl_Position = projectionMatrix * eye;
      }
    `,
    fragmentShader: /* glsl */ `
      varying float opacity;
      void main() {
        gl_FragColor = vec4(0.46, 0.65, 0.91, opacity);
      }
    `,
  })
  const lines = new THREE.LineSegments(geometry, material)
  lines.name = 'weather:rain'
  lines.frustumCulled = false
  lines.renderOrder = 4
  return lines
}

// Match the separate authored glass in tools/author-grove-gt.mjs. All other
// vehicle silhouettes supply the actual corners of their parametric panel.
const tourerGlass = [{ x: -.81, y: .89, z: .91 }, { x: .81, y: .89, z: .91 }, { x: .68, y: 1.39, z: .34 }]

/** A single dynamic batch for all nearby wipers and wheel spray. Neither
 * effect changes a vehicle's geometry, palette, shadow mesh or instance data. */
function carsInRain() {
  const geometry = new THREE.BufferGeometry()
  const attribute = (size) => new THREE.BufferAttribute(new Float32Array(MAX_QUADS * 4 * size), size)
    .setUsage(THREE.DynamicDrawUsage)
  const position = attribute(3), ink = attribute(4), uv = attribute(2)
  geometry.setAttribute('position', position)
  geometry.setAttribute('ink', ink)
  geometry.setAttribute('uv', uv)
  const indices = []
  for (let i = 0; i < MAX_QUADS * 4; i += 4) indices.push(i, i + 1, i + 2, i, i + 2, i + 3)
  geometry.setIndex(indices)
  const material = new THREE.ShaderMaterial({
    transparent: true, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false, toneMapped: false,
    vertexShader: /* glsl */ `
      attribute vec4 ink;
      varying vec4 paint;
      varying vec2 offset;
      void main() {
        paint = ink;
        offset = uv;
        gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec4 paint;
      varying vec2 offset;
      void main() {
        float mist = max(0.0, 1.0 - dot(offset, offset));
        gl_FragColor = vec4(paint.rgb, paint.a * mist * mist);
      }
    `,
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'weather:road'
  mesh.frustumCulled = false
  mesh.renderOrder = 3
  const centre = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3()
  const right = new THREE.Vector3(), up = new THREE.Vector3(), travel = new THREE.Vector3()
  const plume = {}
  let count = 0

  // Draw a parallelogram centred at 'centre' with half-axes a and b. UVs
  // taper spray to zero at the edges and leave the solid blades unfiltered.
  function quad(r, g, blue, alpha, soft) {
    for (let i = 0; i < 4; i++) {
      const x = i === 1 || i === 2 ? 1 : -1, y = i < 2 ? -1 : 1
      position.setXYZ(count, centre.x + a.x * x + b.x * y, centre.y + a.y * x + b.y * y, centre.z + a.z * x + b.z * y)
      ink.setXYZW(count, r, g, blue, alpha)
      uv.setXY(count++, soft ? x : 0, soft ? y : 0)
    }
  }

  const cabinTilt = new THREE.Quaternion()
  function blades(car, angle, alpha) {
    const { windshield, heroVehicle } = car.userData
    const glass = heroVehicle ? tourerGlass : windshield
    if (!glass) return
    const [left, base, top] = glass
    const height = Math.hypot(top.y - base.y, top.z - base.z)
    const rise = (top.y - base.y) / height, rake = (top.z - base.z) / height
    const radius = Math.min((base.x - left.x) * .36, height * .78)
    const c = Math.cos(angle), s = Math.sin(angle)
    const body = heroVehicle?.bodies[0]
    body?.updateMatrix()
    const bodyMatrix = body?.matrix || car.userData.bodyMatrix
    if (bodyMatrix) cabinTilt.setFromRotationMatrix(bodyMatrix)
    for (const pivot of [-0.72, 0.08]) {
      for (const blade of [false, true]) {
        const d = radius * (blade ? .63 : .28)
        const w = blade ? .015 : .009
        const along = d * s + height * .09
        const lift = blade ? .021 : .027
        centre.set(pivot * base.x + c * d, base.y + rise * along - rake * lift, base.z + rake * along + rise * lift)
        a.set(c, s * rise, s * rake).multiplyScalar(radius * (blade ? .37 : .28))
        b.set(-s * w, c * w * rise, c * w * rake)
        if (bodyMatrix) {
          centre.applyMatrix4(bodyMatrix)
          a.applyQuaternion(cabinTilt)
          b.applyQuaternion(cabinTilt)
        }
        centre.applyQuaternion(car.quaternion).add(car.position)
        a.applyQuaternion(car.quaternion)
        b.applyQuaternion(car.quaternion)
        if (blade) quad(.006, .009, .014, alpha, false)
        else quad(.035, .045, .058, alpha, false)
      }
    }
  }

  function update(camera, cars, time, strength, mist) {
    count = 0
    right.setFromMatrixColumn(camera.matrixWorld, 0)
    up.setFromMatrixColumn(camera.matrixWorld, 1)
    for (const { ride, d2 } of cars) {
      const car = ride.mesh
      const fade = Math.min(1, (900 - d2) / 400)
      const phase = car.userData.width * 3.7
      blades(car, wiperAngle(time, phase), fade * Math.min(1, strength * 3))
      if (!(Math.abs(ride.speed) > 1.5)) continue
      travel.set(0, 0, 1).applyQuaternion(car.quaternion)
      // Keep a little width even when looking straight up the trail.
      if (travel.dot(right) < 0) travel.negate()
      for (const { pivot } of car.userData.wheels) {
        const opacity = fade * strength * (ride.speed * pivot.z > 0 ? .55 : 1)
        for (let i = 0; i < mist; i++) {
          const scatter = (phase + i * .618 + pivot.z * .13 + Math.sign(pivot.x) * .12) % 1
          const age = (i / mist + time * 3.125 + phase + pivot.x + pivot.z * .2) % 1
          tirePlume(ride.speed, age, scatter, plume)
          centre.set(pivot.x + Math.sign(pivot.x) * plume.side, plume.up, pivot.z + plume.trail)
            .applyQuaternion(car.quaternion).add(car.position)
          a.copy(travel).multiplyScalar(plume.streak).addScaledVector(right, plume.size * 1.45)
          b.copy(up).multiplyScalar(plume.size)
          quad(.40, .52, .69, opacity * plume.alpha, true)
        }
      }
    }
    mesh.visible = count > 0
    geometry.setDrawRange(0, count / 4 * 6)
    if (mesh.visible) position.needsUpdate = ink.needsUpdate = uv.needsUpdate = true
  }
  return { mesh, update }
}

/** The simulation clock freezes both effects when paused or in photo mode. */
export function createRain(scene) {
  let rain, road
  return {
    update(camera, options) {
      const level = rainLevel(options)
      if (!level) {
        if (rain) rain.visible = road.mesh.visible = false
        return
      }
      if (!rain) {
        rain = shower()
        road = carsInRain()
        scene.add(rain, road.mesh)
      }
      rain.visible = true
      const time = options.time ?? state.time
      const strength = Math.min(1, options.rain)
      const uniforms = rain.material.uniforms
      rain.geometry.setDrawRange(0, level.drops * 2)
      uniforms.uTime.value = time
      uniforms.uRain.value = strength
      uniforms.uSpan.value = camera.isOrthographicCamera ? 58 : 34
      const eye = camera.isOrthographicCamera ? state.player : camera.position
      uniforms.uCentre.value.copy(eye).y += 3
      road.update(camera, wetCars(options.vehicles || [], eye, level.cars), time, strength, level.mist)
    },
  }
}
