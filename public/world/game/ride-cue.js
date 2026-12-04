/**
 * The first ride: a small "HOP IN" tag over the crib car while the start
 * objective still says to choose a ride. It goes for good once you take any
 * ride, the subway, a mission or a save (they all move the waypoint on).
 * Inside the enter radius the ordinary interaction prompt takes over.
 */

import * as THREE from 'three'
import { state, data } from '../engine/state.js'

const RIDE_ID = 'crib-car'
const FAR = 45
const point = new THREE.Vector3()
let el = null
let hubName = null
let retired = false

export function initRideCue(root) {
  if (!root || el) return
  hubName = data.world?.landmarks?.find((landmark) => landmark.type === 'mobility-hub')?.name || null
  el = document.createElement('div')
  el.id = 'ride-cue'
  // The objective line already says this in words; the tag only points.
  el.setAttribute('aria-hidden', 'true')
  el.innerHTML = '<span class="ride-cue-tag">HOP IN</span><span class="ride-cue-arrow"></span>'
  root.append(el)
}

const hide = () => el?.classList.remove('show')

/**
 * @param camera   the camera this frame was drawn with
 * @param vehicles every ride in the city
 * @param blocked  a dialogue, menu, photo or transit owns the screen
 */
export function updateRideCue(camera, vehicles, blocked) {
  if (!el || retired) return
  if (!hubName || state.navigation.waypoint?.label !== hubName) {
    // Past the first step: a ride, the subway, a mission, a map pin or a save.
    if (state.ready && state.navigation.waypoint) { retired = true; el.remove(); el = null }
    return hide()
  }
  const ride = vehicles?.find((vehicle) => vehicle.id === RIDE_ID)
  if (!camera || !ride || ride.occupied || blocked || state.paused || state.interior || state.mode !== 'foot') return hide()
  const distance = Math.hypot(ride.x - state.player.x, ride.z - state.player.z)
  const radius = ride.enterRadius || data.vehicles?.player?.enterRadius || 3
  if (distance <= radius || distance > FAR) return hide()
  point.set(ride.x, (ride.y || 0) + 2.2, ride.z).project(camera)
  if (point.z > 1 || Math.abs(point.x) > 0.95 || Math.abs(point.y) > 0.95) return hide()
  const box = el.parentElement?.getBoundingClientRect()
  if (!box?.width) return hide()
  const x = Math.round(((point.x + 1) / 2) * box.width)
  const y = Math.round(((1 - point.y) / 2) * box.height)
  el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`
  el.classList.add('show')
}
