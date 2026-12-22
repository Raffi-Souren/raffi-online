/** BLACKOUT — a battery lamp at each cabinet and a brief look up the avenue as the power returns. */
import * as THREE from 'three'
import { cam } from '../engine/camera.js'
import { feedDistrict, updateCityPower } from '../engine/city-power.js'
import { isLit, isWatched } from './blackout-core.js'
import { lensAt, openPanel } from './panel.js'

/** One camera-facing glow per cabinet, batched together. No lights or textures to load. */
export function makeRelayLamps(stops) {
  const geometry = new THREE.PlaneGeometry(1.8, 1.8)
  const material = new THREE.ShaderMaterial({
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    vertexShader: `
      varying vec2 vOffset;
      varying vec3 vGlow;
      void main() {
        vec4 bulb = modelViewMatrix * instanceMatrix * vec4(0., 0., 0., 1.);
        bulb.xy += position.xy;
        vOffset = uv * 2. - 1.;
        vGlow = instanceColor;
        gl_Position = projectionMatrix * bulb;
      }`,
    fragmentShader: `
      varying vec2 vOffset;
      varying vec3 vGlow;
      void main() {
        float d = length(vOffset);
        float glass = 1. - smoothstep(.12, .19, d);
        float glow = pow(max(0., 1. - d), 3.);
        gl_FragColor = vec4(vGlow * (glass + .6 * glow) + vec3(.42 * glass), 1.);
        #include <colorspace_fragment>
      }`,
  })
  const group = new THREE.InstancedMesh(geometry, material, stops.length)
  group.name = 'relay-beacons'
  const amber = new THREE.Color('#ff9d25')
  const online = new THREE.Color('#71ffbf')
  const watched = new THREE.Color('#ff4a3d')
  const light = new THREE.Color()
  stops.forEach(({ cabinet }, index) => {
    group.setMatrixAt(index, new THREE.Matrix4().makeTranslation(cabinet.x, 1.96, cabinet.z))
    group.setColorAt(index, amber)
  })
  return {
    group,
    update(time, night) {
      stops.forEach(({ relay }, index) => {
        const pulse = cam.reducedMotion ? 1 : 0.86 + 0.24 * Math.sin(time * 3 + index)
        group.setColorAt(index, isWatched(night, relay) ? light.copy(watched).multiplyScalar(pulse) : isLit(night, relay) ? online : light.copy(amber).multiplyScalar(pulse))
      })
      if (group.instanceColor) group.instanceColor.needsUpdate = true
    },
    dispose() {
      group.removeFromParent()
      group.dispose()
      geometry.dispose()
      material.dispose()
    },
  }
}

const LENGTH = 3.4
let playing = false
export const waveOpen = () => playing

/** Look along the road, into the district. Keep the switch in the foreground as we rise. */
export function waveFrame({ x, z, cabinet }, district, elapsed, still) {
  const northSouth = Math.abs(cabinet.x - x) >= Math.abs(cabinet.z - z)
  const dx = northSouth ? 0 : Math.sign(district.minX + district.maxX - 2 * x) || 1
  const dz = northSouth ? Math.sign(district.minZ + district.maxZ - 2 * z) || 1 : 0
  const u = still ? 0.56 : Math.min(1, Math.max(0, elapsed / LENGTH))
  const rise = u * u * (3 - 2 * u)
  const height = 26 + 42 * rise
  const back = 15 + 29 * rise
  const ahead = 4 + 15 * rise
  // Frame both the roadway and the sidewalk even with a narrow phone lens.
  const across = 0.55 * (1 - rise)
  return [x - dx * back, height, z - dz * back,
    x + dx * ahead + (northSouth ? (cabinet.x - x) * across : 0),
    1, z + dz * ahead + (northSouth ? 0 : (cabinet.z - z) * across)]
}

/** The panel owns the real-time light and music only. No simulation ticks run during the shot. */
export function showWave({ stop, name, part, count, district, song, onDone }) {
  const still = cam.reducedMotion
  let elapsed = 0
  if (still) feedDistrict(stop.relay, true)
  const panel = openPanel({
    id: 'blackout-wave', place: `${count} districts lit`, title: name, exit: 'Skip',
    view: (aspect) => lensAt(waveFrame(stop, district, elapsed, still), aspect),
    update(dt) {
      elapsed += dt
      updateCityPower(dt, stop)
      song()
      if (elapsed >= LENGTH) panel.close()
    },
    onClose() {
      playing = false
      // A skip still brings every lamp back. Do not carry a half-lit street into the next shot.
      feedDistrict(stop.relay, true)
      onDone()
    },
  })
  playing = true
  panel.say(`Union St Strut  +  ${part}`)
}
