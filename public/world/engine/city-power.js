/**
 * RAFFI WORLD — the city's electricity, for the night it goes out. Lit windows,
 * signs and street lamps share one merged material per district, so nothing can
 * be switched off by hand. Instead the material asks how much power reaches
 * each vertex: none in a dark district, then a front that runs out from its
 * relay, and every lamp it passes catches, stumbles and settles. No extra draw
 * calls, and the material is the ordinary one again when the night is over.
 *
 * The timing is blackout-core.js; this file only draws it.
 */
import * as THREE from 'three'
import { STRIKE_JITTER, STRIKE_SECONDS, WALK, RUN, WAVE_SECONDS, strike, waveArrival } from '../game/blackout-core.js'
import { addPropWobble } from './prop-wobble.js'

const MOST = 5
/** Lamps a blackout never touches: cars, sirens, drones and the job's own marker. */
const OWN_POWER = /headlight|strobe|mission-marker|beacon/i
const blocks = Array.from({ length: MOST }, () => new THREE.Vector4())
const feeds = Array.from({ length: MOST }, () => new THREE.Vector3(0, 0, -1))
const uniforms = { uBlocks: { value: blocks }, uFeeds: { value: feeds }, uPulse: { value: 1 }, uCut: { value: 0 } }

const GRID = /* glsl */ `
uniform vec4 uBlocks[${MOST}];
uniform vec3 uFeeds[${MOST}];
uniform float uPulse, uCut;
float waveAge(int i, vec2 p) {
  float far = distance(p, uFeeds[i].xy);
  return uFeeds[i].z - (sqrt(${(WALK * WALK).toFixed(1)} + ${(4 * RUN).toFixed(1)} * far) - ${WALK.toFixed(1)}) / ${(2 * RUN).toFixed(1)};
}
bool onFeed(int i, vec2 p) {
  vec4 b = uBlocks[i];
  return uFeeds[i].z >= 0.0 && p.x >= b.x && p.y >= b.y && p.x <= b.z && p.y <= b.w;
}
`

const LAMPS = GRID + /* glsl */ `
varying float vPower;
float lampStrike(float age) {
  if (age <= 0.0) return 0.0;
  if (age < 0.05) return 2.4;
  if (age < 0.13) return 0.1;
  if (age < 0.19) return 1.7;
  if (age < 0.29) return 0.3;
  float settle = max(0.0, 1.0 - (age - 0.29) / ${(STRIKE_SECONDS - 0.29).toFixed(3)});
  return 1.0 + 1.1 * settle * settle;
}
float cityPower(vec2 p) {
  float power = 0.0;
  for (int i = 0; i < ${MOST}; i++) {
    if (!onFeed(i, p)) continue;
    float own = fract(sin(dot(floor(p * 0.22), vec2(12.9898, 78.233))) * 43758.5453);
    power = max(power, lampStrike(waveAge(i, p) - ${STRIKE_JITTER.toFixed(2)} * own));
  }
  return power;
}
`

// The street itself: moonlight where the lamps are out, warm where they are on,
// and a crest of light where the wave is passing. Worked out per pixel, since a
// pavement is a few very large triangles.
const STREET = GRID + /* glsl */ `
varying vec2 vGrid;
vec3 streetLight(vec2 p) {
  float lit = 0.0, crest = 0.0;
  for (int i = 0; i < ${MOST}; i++) {
    if (!onFeed(i, p)) continue;
    float age = waveAge(i, p);
    lit = max(lit, smoothstep(0.0, 0.5, age));
    crest = max(crest, smoothstep(0.0, 0.12, age) * (1.0 - smoothstep(0.12, 1.1, age)));
  }
  return mix(vec3(0.27, 0.35, 0.57), vec3(1.16, 1.03, 0.86) * (1.0 + 0.4 * (uPulse - 1.0)), lit) + crest * vec3(0.62, 0.46, 0.24);
}
`

/** Lets a city material take its light from the grid while the power is cut. Any other night it costs one test. */
export function addStreetPower(material) {
  const original = material.onBeforeCompile
  material.onBeforeCompile = (shader, renderer) => {
    original?.call(material, shader, renderer)
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = 'varying vec2 vGrid;\n' + shader.vertexShader.replace('#include <fog_vertex>', `#include <fog_vertex>
      vec4 gridAt = vec4(position, 1.0);
      #ifdef USE_INSTANCING
        gridAt = instanceMatrix * gridAt;
      #endif
      vGrid = (modelMatrix * gridAt).xz;`)
    shader.fragmentShader = STREET + shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\nif (uCut > 0.5) diffuseColor.rgb *= streetLight(vGrid);')
  }
  const key = material.customProgramCacheKey.bind(material)
  material.customProgramCacheKey = () => key() + ':street-power-v1'
  material.needsUpdate = true
}

let grid = null
let litMaterial = null
const swapped = new Map()

/** The lit material with a power cut in it. Shares its colour, so dusk still drives how bright "on" is. */
function poweredMaterial(source) {
  if (litMaterial?.userData.source === source) return litMaterial
  litMaterial?.dispose()
  litMaterial = source.clone()
  litMaterial.name = 'world:emission-powered'
  litMaterial.color = source.color
  litMaterial.userData = { source }
  addPropWobble(litMaterial)
  const wobble = litMaterial.onBeforeCompile
  litMaterial.onBeforeCompile = (shader, renderer) => {
    wobble.call(litMaterial, shader, renderer)
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = LAMPS + shader.vertexShader.replace('#include <fog_vertex>', `#include <fog_vertex>
      vec4 lampAt = vec4(position, 1.0);
      #ifdef USE_INSTANCING
        lampAt = instanceMatrix * lampAt;
      #endif
      vPower = cityPower((modelMatrix * lampAt).xz) * uPulse;`)
    shader.fragmentShader = 'varying float vPower;\n' + shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vPower + 0.012;')
  }
  const key = litMaterial.customProgramCacheKey.bind(litMaterial)
  litMaterial.customProgramCacheKey = () => key() + ':city-power-v1'
  return litMaterial
}

/** Each district's half of the gap to its neighbours, and everything out to the horizon on its open sides. */
function reachOf({ minX, maxX, minZ, maxZ }, all) {
  const past = (mine, theirs, side) => {
    const next = theirs.filter((edge) => side * (edge - mine) > 0).map((edge) => side * (edge - mine))
    return next.length ? mine + side * Math.min(...next) / 2 : mine + side * 400
  }
  return [past(minX, all.map((b) => b.maxX), -1), past(minZ, all.map((b) => b.maxZ), -1), past(maxX, all.map((b) => b.minX), 1), past(maxZ, all.map((b) => b.minZ), 1)]
}

/** Every light in the city goes out. `districts` are [{ id, bounds, x, z }], x and z being the relay's. */
export function cutPower(root, source, districts) {
  restorePower()
  grid = { districts: districts.map((district) => ({ ...district, since: -1 })), stars: 1, shore: 0, dim: 1 }
  for (let i = 0; i < MOST; i++) {
    const district = districts[i]
    feeds[i].set(district?.x || 0, district?.z || 0, -1)
    if (district) blocks[i].set(...reachOf(district.bounds, districts.map((other) => other.bounds)))
  }
  uniforms.uCut.value = 1
  const powered = poweredMaterial(source)
  root.traverse((mesh) => {
    if (!mesh.isMesh || mesh.material !== source || OWN_POWER.test(mesh.name)) return
    swapped.set(mesh, source)
    mesh.material = powered
  })
}

/** Power leaves a relay. Skip, reduced motion and retry can all settle a wave immediately. */
export function feedDistrict(id, instant = false) {
  const index = grid?.districts.findIndex((district) => district.id === id) ?? -1
  if (index < 0) return false
  if (instant) grid.districts[index].since = WAVE_SECONDS
  else if (grid.districts[index].since < 0) grid.districts[index].since = 0
  feeds[index].z = grid.districts[index].since
  return true
}

/** The night is over: the ordinary lights again. */
export function restorePower() {
  for (const [mesh, material] of swapped) mesh.material = material
  swapped.clear()
  uniforms.uPulse.value = 1
  uniforms.uCut.value = 0
  grid = null
}

/** `pulse`: how hard the lights breathe with the band, 0 for steady. */
export function updateCityPower(dt, here, pulse = 0) {
  if (!grid) return
  let fed = 0
  for (const [index, district] of grid.districts.entries()) {
    if (district.since < 0) continue
    fed++
    district.since = Math.min(WAVE_SECONDS, district.since + dt)
    feeds[index].z = district.since
  }
  uniforms.uPulse.value = 1 + pulse
  const ease = 1 - Math.exp(-dt * 0.9)
  const share = fed / grid.districts.length
  grid.stars += ((1 - share) ** 0.7 - grid.stars) * ease
  // Manhattan is on the same grid. It waits for the last of you.
  grid.shore += ((share === 1 ? 1 : 0) - grid.shore) * ease
  grid.dim += (1 - Math.min(1, powerAt(here.x, here.z)) - grid.dim) * (1 - Math.exp(-dt * 3))
}

/** How much power reaches a spot, 0 dark, 1 steady, more as a lamp strikes. 1 everywhere on any other night. */
export function powerAt(x, z) {
  if (!grid) return 1
  let power = 0
  for (const [index, district] of grid.districts.entries()) {
    const b = blocks[index]
    if (district.since < 0 || x < b.x || z < b.y || x > b.z || z > b.w) continue
    power = Math.max(power, strike(district.since - waveArrival(Math.hypot(x - district.x, z - district.z))))
  }
  return power
}

/** What the sky and the street's own light do about it: { stars, shore, dim }, each 0 to 1, or null. */
export const nightSky = () => grid

/** Read-only, for smokes. */
export const powerSnapshot = () => grid && { fed: grid.districts.filter(({ since }) => since >= 0).map(({ id }) => id), stars: grid.stars, shore: grid.shore, dim: grid.dim, meshes: swapped.size }
