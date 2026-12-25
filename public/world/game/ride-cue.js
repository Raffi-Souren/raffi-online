/**
 * The first ride: a small "HOP IN" tag over the crib car while the start
 * objective still says to choose a ride. Out of view (a narrow phone screen,
 * or the camera turned away) it waits at the screen's edge, pointing the way.
 * It goes for good once you take any ride, the subway, a mission or a save
 * (they all move the waypoint on). Inside the enter radius the ordinary
 * interaction prompt takes over.
 */

import * as THREE from 'three'
import { state, data, device } from '../engine/state.js'

const RIDE_ID = 'crib-car'
const FAR = 45
const EDGE = 12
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
 * Where the arrow's tip goes when the tag above it would sit on something
 * already on the screen: just under that, which is lower down on the car.
 */
export function clearOf(x, y, tag, other) {
  if (!other?.width) return y
  const beside = x + tag.width / 2 <= other.left || x - tag.width / 2 >= other.right
  return beside || y <= other.top || y - tag.height >= other.bottom ? y : other.bottom + tag.height + 4
}

/**
 * How far down the side of the screen the tag waits: level with the car, or
 * just past the map when that is in the way.
 */
export function pastMap(y, height, map, view) {
  if (!map?.width || y + height / 2 <= map.top || y - height / 2 >= map.bottom) return y
  const above = map.top - height / 2 - 8, below = map.bottom + height / 2 + 8
  if (above - height < view.top) return below
  return below + height > view.bottom || y - above < below - y ? above : below
}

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
  const box = el.parentElement?.getBoundingClientRect()
  if (!box?.width) return hide()
  point.set(ride.x, (ride.y || 0) + 2.2, ride.z).project(camera)
  // Behind the camera the projection comes out mirrored.
  const behind = point.z > 1
  const nx = behind ? -point.x : point.x
  const ny = behind ? -point.y : point.y
  const inView = !behind && Math.abs(nx) <= 0.9 && Math.abs(ny) <= 0.9
  const right = nx >= 0
  el.classList.toggle('edge', !inView)
  el.classList.toggle('edge-left', !inView && !right)
  if (inView) {
    // Over the car, the arrow's tip on it. The Garage shortcut keeps its place.
    const x = ((nx + 1) / 2) * box.width, garage = document.getElementById('garage-open')?.getBoundingClientRect()
    place(x, clearOf(x + box.left, ((1 - ny) / 2) * box.height + box.top, { width: el.offsetWidth, height: el.offsetHeight }, garage) - box.top, '-50%, -100%')
  } else {
    // At the side the car is on, level with it but clear of the HUD's corners.
    const y = ((1 - Math.max(-0.45, Math.min(0.45, ny))) / 2) * box.height
    // On narrow screens the right edge is also the Garage action.
    const pad = device.touch && right && document.getElementById('buttons')
    const limit = pad ? pad.getBoundingClientRect().top - box.top - 18 : box.height
    const level = right ? y : pastMap(y + box.top, el.offsetHeight, document.getElementById('minimap')?.getBoundingClientRect(), box) - box.top
    place(right ? box.width - EDGE : EDGE, Math.min(level, limit), right ? '-100%, -50%' : '0, -50%')
  }
  el.classList.add('show')
}

function place(x, y, anchor) {
  el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(${anchor})`
}
