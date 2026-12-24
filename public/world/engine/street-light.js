// The Performance tier has no shadow map or point lights. A single small
// patch under the player carries sun cover, contact, warm and cool lamplight.
// The camera can turn without recomputing it, even during a grade change.
import * as THREE from 'three'

const SPAN = 128, RES = 384, STEP = SPAN / RES
const clamp = x => Math.max(0, Math.min(1, x))

function paintPatch(pixels, left, back, objects, lights, key) {
  pixels.fill(0)
  const sunX = key.x / -key.y, sunZ = key.z / -key.y
  // Sample texel centres so two neighbouring patches agree in the overlap.
  function stamp(x, z, rx, rz, write) {
    const u = x - left, v = z - back
    if (u < -rx || u > SPAN + rx || v < -rz || v > SPAN + rz) return
    const x0 = Math.max(0, Math.floor((u - rx) / STEP)), x1 = Math.min(RES, Math.ceil((u + rx) / STEP))
    const z0 = Math.max(0, Math.floor((v - rz) / STEP)), z1 = Math.min(RES, Math.ceil((v + rz) / STEP))
    for (let j = z0; j < z1; j++) {
      const dz = (j + .5) * STEP - v
      for (let i = x0; i < x1; i++) write((i + .5) * STEP - u, dz, (j * RES + i) * 4)
    }
  }
  for (const obj of objects) {
    const { x, z } = obj
    if (obj.type === 'circle') {
      if (!(obj.r > 0 && obj.r < 2)) continue
      if (Math.abs(x - left - SPAN / 2) > SPAN / 2 + 8 || Math.abs(z - back - SPAN / 2) > SPAN / 2 + 8) continue
      if (obj.tag === 'street-tree' || obj.tag?.startsWith('broadleaf') || obj.tag === 'planter-tree') {
        // Dapple in world coordinates, stable as the cache recentres.
        const canopy = obj.tag === 'planter-tree' ? 1.5 : 2.55
        stamp(x + sunX * 4.6, z + sunZ * 4.6, canopy, canopy, (dx, dz, k) => {
          const shade = clamp(1 - (dx * dx + dz * dz) / (canopy * canopy))
          const leaves = Math.cos(dx * 9 + x) * Math.cos(dz * 7 - z)
          pixels[k] = Math.max(pixels[k], (140 + leaves * 72) * shade)
        })
      }
      const size = obj.r + .52
      stamp(x, z, size, size, (dx, dz, k) => {
        const amount = clamp(1 - (dx * dx + dz * dz) / (size * size))
        pixels[k + 1] = Math.max(pixels[k + 1], 218 * amount * amount)
      })
      continue
    }
    if (obj.type !== 'box' || !(obj.hx > 0 && obj.hz > 0)) continue
    const { hx, hz, ry = 0 } = obj
    const height = Math.min(65, obj.height || 0)
    const tx = height * sunX, tz = height * sunZ
    const reach = hx + hz + 1
    if (Math.abs(x - left - SPAN / 2) > SPAN / 2 + reach + Math.abs(tx) ||
        Math.abs(z - back - SPAN / 2) > SPAN / 2 + reach + Math.abs(tz)) continue
    const c = Math.cos(ry), s = Math.sin(ry)
    const rx = Math.abs(c) * hx + Math.abs(s) * hz, rz = Math.abs(s) * hx + Math.abs(c) * hz
    const a = c * tx + s * tz, b = c * tz - s * tx
    // Sweep a rotated footprint to the roof's projection. Testing the third
    // axis (across the shadow) keeps the two sunlit corners out of the mask.
    const perp = hx * Math.abs(b) + hz * Math.abs(a)
    const blur = Math.max(.15, Math.hypot(a, b) * STEP)
    stamp(x, z, rx + Math.abs(tx) + 1, rz + Math.abs(tz) + 1, (dx, dz, k) => {
      const u = dx * c + dz * s, v = dz * c - dx * s
      const gap = Math.max(0, Math.abs(u) - hx, Math.abs(v) - hz)
      if (gap < 1) pixels[k + 1] = Math.max(pixels[k + 1], 230 * (1 - gap) ** 2)
      if (height < .4) return
      const edge = Math.max((Math.abs(u - .5 * a) - hx - .5 * Math.abs(a)) / STEP,
                            (Math.abs(v - .5 * b) - hz - .5 * Math.abs(b)) / STEP,
                            (Math.abs(u * b - v * a) - perp) / blur)
      pixels[k] = Math.max(pixels[k], 255 * clamp(.5 - edge))
    })
  }
  const color = new THREE.Color()
  for (const light of lights) {
    color.set(light.color)
    const channel = color.b > color.g && color.b > color.r * .5 ? 3 : 2
    const radius = Math.min(10, (light.distance || 20) * .39)
    const gain = Math.min(255, 90 + (light.power || 60) * 1.25)
    stamp(light.x, light.z, radius, radius, (dx, dz, k) => {
      const falloff = clamp(1 - (dx * dx + dz * dz) / (radius * radius))
      pixels[k + channel] = Math.max(pixels[k + channel], gain * falloff ** 3)
    })
  }
}

// The driver already has a suspension-aware shadow. Give the nearest four
// other cars soft contact in that same street pass. Rank by interpolated
// mesh position so the tires and shade never straddle a simulation tick.
const LIMIT = 4
const vectors = () => Array.from({ length: LIMIT }, () => new THREE.Vector4())
function carContacts() {
  const xAxis = new THREE.Vector3(), zAxis = new THREE.Vector3()
  const selected = new Array(LIMIT), d2 = new Float32Array(LIMIT)
  const position = vectors(), shape = vectors(), axle = vectors(), count = { value: 0 }
  function update(player, fleet, low) {
    count.value = 0
    if (!fleet) return
    for (const { mesh, kind, occupied } of fleet) {
      if (occupied || kind !== 'car' || !mesh?.visible || !mesh.userData.wheels?.length) continue
      const d = (mesh.position.x - player.x) ** 2 + (mesh.position.z - player.z) ** 2
      if (d >= 24 ** 2) continue
      let i = count.value
      while (i > 0 && d < d2[i - 1]) {
        if (i < LIMIT) { selected[i] = selected[i - 1]; d2[i] = d2[i - 1] }
        i--
      }
      if (i === LIMIT) continue
      selected[i] = mesh
      d2[i] = d
      if (count.value < LIMIT) count.value++
    }
    for (let i = 0; i < count.value; i++) {
      const { position: p, quaternion, userData: { width, length, wheels } } = selected[i]
      const { pivot } = wheels[0]
      xAxis.set(1, 0, 0).applyQuaternion(quaternion)
      zAxis.set(0, 0, 1).applyQuaternion(quaternion)
      const fade = 1 - THREE.MathUtils.smoothstep(d2[i], 14 ** 2, 24 ** 2)
      position[i].set(p.x, p.y, p.z, fade * (low ? 1 : .65))
      shape[i].set(xAxis.x, -xAxis.z, width * .5, length * .5)
      axle[i].set(Math.abs(pivot.x), Math.abs(pivot.z), xAxis.y, zAxis.y)
      selected[i] = null
    }
  }
  return { update, uniforms: {
    uCarCount: count, uCarPosition: { value: position }, uCarShape: { value: shape }, uCarAxle: { value: axle },
  } }
}

export function createStreetLight() {
  const cars = carContacts()
  const pixels = new Uint8Array(RES * RES * 4)
  const map = new THREE.DataTexture(pixels, RES, RES)
  map.minFilter = map.magFilter = THREE.LinearFilter
  const uv = new THREE.Vector4(0, 0, 1 / SPAN, 0), foot = new THREE.Vector4(), amounts = new THREE.Vector2()
  const uniforms = {
    ...cars.uniforms,
    uBlockLight: { value: map }, uBlockUV: { value: uv },
    uStreetMix: { value: amounts }, uFootContact: { value: foot },
  }
  let lastWorld = null
  function update(world, lights, key, player, outside, low, sun, lamps, onFoot, vehicles) {
    cars.update(player, outside && vehicles, low)
    foot.set(player.x, player.y, player.z, outside && onFoot ? 1 : 0)
    amounts.set(sun, lamps)
    uv.w = outside && low && world?.all && key ? 1 : 0
    if (!uv.w) return
    if (world === lastWorld && Math.abs(player.x - uv.x - SPAN / 2) < 12 && Math.abs(player.z - uv.y - SPAN / 2) < 12) return
    const left = 16 * Math.round(player.x / 16) - SPAN / 2
    const back = 16 * Math.round(player.z / 16) - SPAN / 2
    lastWorld = world
    paintPatch(pixels, left, back, world.all, lights, key)
    uv.x = left
    uv.y = back
    map.needsUpdate = true
  }
  return { uniforms, update }
}

const POOLS = /* glsl */ `
  if (uBlockUV.w > 0.0 && vSurfaceWorld.y < 3.5 && vSurfaceWorld.y > -0.2) {
    vec2 d = vSurfaceWorld.xz - uFootContact.xz;
    float amount = 1.0 - smoothstep(1024.0, 2500.0, dot(d, d));
    vec4 field = texture2D(uBlockLight, (vSurfaceWorld.xz - uBlockUV.xy) * uBlockUV.z) * amount;
    if (vSurfaceUp > 0.8 && vSurfaceWorld.y < 0.6) {
      outgoingLight *= 1.0 - field.g * 0.36;
      outgoingLight *= 1.0 - vec3(0.52,0.44,0.33) * (field.r * uStreetMix.x);
    }
    // Multiply the surface already shaded by the Blackout grid. Faint light
    // spills onto the lower facade as well as across the pavement.
    vec3 lamps = field.b * vec3(0.88,0.52,0.20) + field.a * vec3(0.34,0.39,0.86);
    outgoingLight *= 1.0 + lamps * (uStreetMix.y * (1.0 - smoothstep(1.6,3.5,vSurfaceWorld.y)));
  }
`

export function applyStreetLight(shader, field, low) {
  const u = field.uniforms
  for (const name of ['uFootContact', 'uCarCount', 'uCarPosition', 'uCarShape', 'uCarAxle']) shader.uniforms[name] = u[name]
  if (low) Object.assign(shader.uniforms, u)
  shader.fragmentShader = `
    uniform vec4 uFootContact;
    uniform int uCarCount;
    uniform vec4 uCarPosition[${LIMIT}], uCarShape[${LIMIT}], uCarAxle[${LIMIT}];
  ` + (low ? `
    uniform sampler2D uBlockLight;
    uniform vec3 uLowSun;
    uniform vec4 uBlockUV;
    uniform vec2 uStreetMix;
  ` : '') + shader.fragmentShader.replace('#include <opaque_fragment>', /* glsl */ `
    ${low ? POOLS : ''}
    if (uCarCount > 0 && vSurfaceUp > .75) {
      float carShade = 0.;
      for (int i = 0; i < uCarCount; i++) {
        vec3 offset = vSurfaceWorld - uCarPosition[i].xyz;
        if (dot(offset, offset) > 64.) continue;
        vec4 box = uCarShape[i], axle = uCarAxle[i];
        vec2 local = vec2(dot(offset.xz, vec2(box.x, -box.y)), dot(offset.xz, box.yx));
        float clearance = abs(offset.y - dot(local, axle.zw));
        vec2 gap = max(abs(local) - box.zw + vec2(.31, .45), 0.);
        vec2 tire = (abs(local) - axle.xy) * vec2(1., .72);
        float body = .59 * (1. - smoothstep(0., .82, dot(gap, gap)));
        float rubber = .34 * (1. - smoothstep(.005, .15, dot(tire, tire)));
        float shade = (body + rubber) * (1. - smoothstep(.10, .42, clearance));
        carShade = max(carShade, shade * uCarPosition[i].w);
      }
      outgoingLight *= 1. - carShade;
    }
    if (uFootContact.w > 0.0 && vSurfaceUp > 0.75) {
      vec3 offset = uFootContact.xyz - vSurfaceWorld;
      float reach = dot(offset.xz, offset.xz);
      if (reach < 4.0 && offset.y >= -0.1) {
        float contact = (1.0 - smoothstep(0.0, 0.29, reach)) * (1.0 - smoothstep(0.05, 0.6, abs(offset.y)));
        float castShade = 0.0;
        ${low ? `
          vec2 castAxis = uLowSun.xz * (1.53 / max(0.5, uLowSun.y));
          vec2 residual = offset.xz - castAxis * clamp(dot(offset.xz, castAxis) / max(dot(castAxis, castAxis), .01), 0.0, 1.0);
          castShade = (1.0 - smoothstep(.02,.18,dot(residual,residual))) * uStreetMix.x * (1.0 - smoothstep(.21,1.25,offset.y));
        ` : ''}
        outgoingLight *= 1.0 - max(0.49 * contact, 0.34 * castShade);
      }
    }
    #include <opaque_fragment>
  `)
}
