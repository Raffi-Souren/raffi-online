/**
 * What the police shout, on the screen: a short line over the unit that said
 * it (police-core picks the words, pursuit.js decides when). It pops up,
 * holds a moment and floats off. A unit off screen (a car right behind you,
 * say) gets its line at the edge on the side it is on, pointing at it.
 */

import * as THREE from 'three'
import { CALLOUT } from './police-core.js'

const EDGE = 14
const point = new THREE.Vector3()
let root = null
let live = []

export function initPoliceCallouts(parent) {
  if (!parent || root) return
  root = document.createElement('div')
  root.id = 'police-callouts'
  // Flavour over the street; anything you have to read goes through the dialogue box.
  root.setAttribute('aria-hidden', 'true')
  parent.append(root)
}

/**
 * Puts `text` over `anchor` (anything with x, y, z, read every frame so the
 * line rides along with the car), `lift` metres up.
 */
export function sayCallout(text, anchor, lift = 2) {
  if (!root || !text || !anchor) return
  // One line per unit: a new one replaces what it said before.
  for (const item of live.filter((other) => other.anchor === anchor)) drop(item)
  const el = document.createElement('div')
  el.className = 'police-callout'
  const label = document.createElement('span')
  label.className = 'police-callout-text'
  label.textContent = text
  el.append(label)
  root.append(el)
  live.push({ el, anchor, lift, age: 0, text })
  while (live.length > 3) drop(live[0])
}

function drop(item) {
  item.el.remove()
  live = live.filter((other) => other !== item)
}

/** Every frame: follow the units, retire old lines. Hidden while something else owns the screen. */
export function updatePoliceCallouts(camera, dt, blocked = false) {
  if (!root) return
  root.classList.toggle('blocked', Boolean(blocked))
  if (!live.length) return
  const box = root.getBoundingClientRect()
  for (const item of [...live]) {
    item.age += dt
    if (item.age >= CALLOUT.life) { drop(item); continue }
    if (!camera || !box.width) continue
    point.set(item.anchor.x, (item.anchor.y || 0) + item.lift, item.anchor.z).project(camera)
    // Behind the camera the projection comes out mirrored.
    const behind = point.z > 1
    const nx = behind ? -point.x : point.x
    const ny = behind ? -point.y : point.y
    const inView = !behind && Math.abs(nx) <= 0.92 && Math.abs(ny) <= 0.9
    const right = nx >= 0
    item.el.classList.toggle('edge', !inView)
    item.el.classList.toggle('edge-left', !inView && !right)
    if (inView) place(item.el, ((nx + 1) / 2) * box.width, ((1 - ny) / 2) * box.height, '-50%, -100%')
    else {
      // Level with the unit, but between the top cards and the minimap (a quarter to just past half way down).
      const y = ((1 - Math.max(-0.1, Math.min(0.5, ny))) / 2) * box.height
      place(item.el, right ? box.width - EDGE : EDGE, y, right ? '-100%, -50%' : '0, -50%')
    }
  }
}

export function clearPoliceCallouts() {
  for (const item of [...live]) drop(item)
}

/** Smokes: the lines up now. */
export function policeCalloutSnapshot() {
  return live.map((item) => ({ text: item.text, age: item.age, edge: item.el.classList.contains('edge') }))
}

function place(el, x, y, anchor) {
  el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(${anchor})`
}
