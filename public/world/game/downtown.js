/** Downtown, once the city is up: the paint, the film, the tape-deck spools and the station's hands. */
import * as THREE from 'three'
import { powerAt } from '../engine/city-power.js'
import { sceneryBeat } from './scenery-beat.js'
import { clockText, data, state } from '../engine/state.js'
import { DECKS, GARAGE, REELS } from '../gen/downtown.js'
import { buildDowntownPaint } from '../gen/downtown-paint.js'
import { CLOCK, frameOf } from '../gen/shop-houses.js'
import { mergeGeometries } from '../vendor/utils/BufferGeometryUtils.js'
import { initCinema, stepCinema } from './cinema.js'

export { cinemaSnapshot } from './cinema.js'

const FAR = 240
/** Radians a minute and an hour hand have gone round from twelve. */
export function handsAt(text) {
  const [hour, minute] = text.split(':').map(Number)
  return { hour: ((hour % 12) + minute / 60) / 12 * Math.PI * 2, minute: minute / 60 * Math.PI * 2 }
}
/** Tape pays out of one side into the other: the full spool is the slow one. */
export const SPIN = [0.55, 0.8]

function painted(geometry, color) {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry, tone = new THREE.Color(color), n = flat.attributes.position.count, colors = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) colors.set([tone.r, tone.g, tone.b], i * 3)
  flat.setAttribute('color', new THREE.BufferAttribute(colors, 3)); flat.deleteAttribute('uv')
  return flat
}
/** A spool: a white hub, six teeth, a hole. One geometry for all four. */
export function spoolGeometry() {
  const parts = [painted(new THREE.RingGeometry(0.72, 1.12, 24), '#f4ecd8'), painted(new THREE.CylinderGeometry(1.12, 1.12, 0.24, 24, 1, true).rotateX(Math.PI / 2).translate(0, 0, -0.12), '#cdbf9f')]
  for (let i = 0; i < 6; i++) parts.push(painted(new THREE.BoxGeometry(0.2, 0.42, 0.24).translate(0, 0.6, -0.1).rotateZ(i / 6 * Math.PI * 2), i ? '#f4ecd8' : '#d9583f'))
  return mergeGeometries(parts)
}

let street = null
export function initDowntown({ root, small, materials, reducedMotion = () => false }) {
  const paint = buildDowntownPaint(data.blocks.vertexLighting, data.world.storefronts || [], { small })
  root.add(paint.group)
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, name: 'world:downtown-moving' })
  const spools = new THREE.InstancedMesh(spoolGeometry(), material, DECKS.length * 2)
  spools.name = 'tape-spools'
  const centre = DECKS.flatMap(({ x, z, ry }) => [-1, 1].map(s => ({ x: x - Math.sin(ry) * 0.3 + s * REELS.u * Math.cos(ry), y: REELS.y, z: z + Math.cos(ry) * 0.3 + s * REELS.u * Math.sin(ry), ry: -ry })))
  root.add(spools)
  const station = (data.world.storefronts || []).find(({ id }) => id === 'atlantic-terminal')
  const hands = new THREE.InstancedMesh(painted(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.42, 0), '#1b2226'), material, 2)
  hands.name = 'station-hands'; hands.visible = !!station
  root.add(hands)
  street = { spools, hands, centre, reducedMotion, turn: 0, told: null, pin: station && { ...frameOf(station)(0, CLOCK.y, CLOCK.v), ry: -(station.ry || 0) } }
  initCinema({ root, small, glow: materials.emissive, reducedMotion })
  wind(0); tell(clockText())
  // Neither goes anywhere, so one look at where they are is enough to cull them by.
  for (const mesh of [spools, hands]) { mesh.matrixAutoUpdate = false; mesh.computeBoundingSphere() }
  return paint.group
}

const post = new THREE.Object3D(); post.rotation.order = 'YXZ'
function wind(turn) {
  for (const [i, { x, y, z, ry }] of street.centre.entries()) { post.position.set(x, y, z); post.rotation.set(0, ry, -turn * SPIN[i % 2]); post.scale.setScalar(1); post.updateMatrix(); street.spools.setMatrixAt(i, post.matrix) }
  street.spools.instanceMatrix.needsUpdate = true
}
function tell(text) {
  if (!street.pin || street.told === text) return
  street.told = text
  const { x, y, z, ry } = street.pin, { hour, minute } = handsAt(text)
  for (const [i, [turn, long, wide]] of [[hour, 0.78, 0.13], [minute, 1.12, 0.08]].entries()) { post.position.set(x, y, z + i * 0.03); post.rotation.set(0, ry, -turn); post.scale.set(wide, long, 0.03); post.updateMatrix(); street.hands.setMatrixAt(i, post.matrix) }
  street.hands.instanceMatrix.needsUpdate = true
}

/** Drawing only. The tape runs while your radio does, and stops when you turn it off or ask for less motion. */
export function stepDowntown(dt) {
  if (!street || state.interior) return
  tell(clockText()); stepCinema()
  if (Math.hypot(state.player.x - GARAGE.x, state.player.z - GARAGE.z) > FAR || street.reducedMotion() || !powerAt(GARAGE.x, GARAGE.z) || sceneryBeat() == null) return
  street.turn = (street.turn + dt) % (Math.PI * 200)
  wind(street.turn)
}
export const downtownSnapshot = () => street && { turn: +street.turn.toFixed(3), clock: street.told }
