/**
 * Lights the silos (rules in harbor-meter-core.js). One mesh, one draw: every
 * segment knows its bar and how high it sits, and the shader decides whether it
 * is lit. Nothing is rebuilt; ten numbers change.
 */
import * as THREE from 'three'
import { sceneryBeat } from './scenery-beat.js'
import { addStreetPower, powerAt } from '../engine/city-power.js'
import { state } from '../engine/state.js'
import { SILOS, siloAt } from '../gen/red-hook.js'
import { BARS, harborLevels } from './harbor-meter-core.js'

const COLORS = ['#4fd0b4', '#4fd0b4', '#4fd0b4', '#5fd89a', '#7fdc83', '#a5de6d', '#d3da5c', '#f1c94c', '#f7a63f', '#f4823a', '#ee5a3d', '#ea3f46']
/** Past this they are a smudge in the haze, and hold still. */
const FAR = 420

export function meterGeometry() {
  const { r, low, high, segments } = SILOS, position = [], color = [], bar = [], index = [], tone = new THREE.Color()
  const step = (high - low) / segments, tall = step * 0.72, strips = 5, half = 0.66
  for (let i = 0; i < BARS; i++) {
    const { x, z } = siloAt(i)
    for (let j = 0; j < segments; j++) {
      tone.set(COLORS[Math.min(COLORS.length - 1, Math.round(j * (COLORS.length - 1) / (segments - 1)))])
      const y = low + j * step, first = position.length / 3
      for (let s = 0; s <= strips; s++) for (const up of [0, 1]) {
        // Hugging the west side of the silo.
        const a = Math.PI + (s / strips - 0.5) * 2 * half
        position.push(x + Math.cos(a) * (r + 0.07), y + up * tall, z + Math.sin(a) * (r + 0.07))
        color.push(tone.r, tone.g, tone.b); bar.push(i, (j + 0.5) / segments)
      }
      for (let s = 0; s < strips; s++) { const v = first + s * 2; index.push(v, v + 1, v + 3, v, v + 3, v + 2) }
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
  geometry.setAttribute('bar', new THREE.Float32BufferAttribute(bar, 2))
  geometry.setIndex(index)
  geometry.computeBoundingSphere()
  return geometry
}

let meter = null
export function initHarborMeter({ root, glow, reducedMotion = () => false }) {
  const levels = { value: harborLevels(null, 0) }
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, name: 'world:harbor-meter' })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uLevels = levels
    shader.vertexShader = `attribute vec2 bar;\nuniform float uLevels[${BARS}];\nvarying float vLit;\n` + shader.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\nvLit = step(bar.y, uLevels[int(bar.x + 0.5)]);')
    // Unlit, a segment is dark glass with a little of its color left in it.
    shader.fragmentShader = 'varying float vLit;\n' + shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = vLit > 0.5 ? diffuseColor.rgb : vec3(0.035, 0.05, 0.055) + vColor.rgb * 0.05;')
  }
  material.customProgramCacheKey = () => 'harbor-meter-v1'
  addStreetPower(material)
  const mesh = new THREE.Mesh(meterGeometry(), material)
  mesh.name = 'harbor-meter'
  mesh.matrixAutoUpdate = false
  root.add(mesh)
  meter = { mesh, levels, glow, reducedMotion }
  return mesh
}

/** Drawing only: it reads the song, it never steers it. */
export function stepHarborMeter() {
  if (!meter) return
  const near = Math.hypot(state.player.x - SILOS.x, state.player.z - (SILOS.z + 45)) < FAR
  if (!near || state.interior) return
  const levels = harborLevels(sceneryBeat(), state.time, meter.levels.value, { calm: meter.reducedMotion() })
  // In a power cut they go out, and come back one at a time as the lights reach them.
  for (let i = 0; i < BARS; i++) if (!powerAt(SILOS.x - SILOS.r, siloAt(i).z)) levels[i] = 0
  // As bright as the street's own signs after dark, never washed out at noon.
  meter.mesh.material.color.setScalar(Math.min(1.9, Math.max(1, meter.glow?.color.r ?? 1)))
}

export const harborMeterSnapshot = () => meter && { levels: [...meter.levels.value].map(v => +v.toFixed(3)) }
