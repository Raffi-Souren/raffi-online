/**
 * RAFFI WORLD — the car you are driving takes a beating (car-damage-core).
 *
 * Hard crashes (feel.js's 'impact' events) dent it; past half it smokes from
 * the hood, past four fifths it pours dark smoke and loses its legs, and at
 * the end the engine quits. A thin bar under the speedometer shows what is
 * left. Stop in a Reply All Repaint bay and they fix it for free. Damage
 * belongs to the car, so the next car you take is fresh.
 */

import { state, data, bus } from '../engine/state.js'
import { toast } from './hud.js'
import { player } from './player.js'
import { drawSmoke, emitSmoke, smokePuffs } from '../engine/car-smoke.js'
import { DAMAGE, addImpactDamage, damageStage, smokeFor } from './car-damage-core.js'
import { listRepaintShops, repaintTuning, isInsideRepaintBay } from './compliance-core.js'

const SMOKE_REACH = 90 // metres: past that nobody sees it

let scene = null
let beatenCars = () => []
const owed = new WeakMap()
let healthEl = null
let healthFill = null
let shownHealth = -1
const impacts = new WeakMap()
let lastStage = 'ok'
let sputterAt = 0
let repairLatch = null

/** A car a crash can dent: not a board or a scooter. */
function damageable(vehicle) {
  return !!vehicle && vehicle.kind !== 'skateboard' && vehicle.kind !== 'scooter'
}

export function initCarDamage(options = {}) {
  scene = options.scene || null
  beatenCars = options.beatenCars || beatenCars
  healthEl = document.getElementById('car-health')
  healthFill = healthEl?.querySelector('b') || null
  bus.on('impact', ({ kind, speed, struck } = {}) => {
    // Hit by someone else: crashes.js has already worked out the blow.
    if (kind !== 'car' || struck) return
    hit(player.vehicle, speed)
  })
}

/** A crash at `speed` m/s into something. Debug hits are separate frontal wall impacts. */
function hit(vehicle, speed, debug = false) {
  if (!damageable(vehicle) || state.mode !== 'vehicle') return
  const previous = impacts.get(vehicle)
  const face = debug ? 1 : vehicle.impactFace ?? 1
  const struckMass = debug ? 0 : vehicle.struckMass || 0
  if (!debug && previous) {
    if (state.time - previous.time < DAMAGE.cooldown) return
    // A sustained rub is one hit even when it lasts longer than the sound
    // cooldown. A fresh blow to a different face can still count in a corner.
    if (previous.touching && vehicle.stuckFrames > 1 && Math.abs(previous.face - face) < .5) return
  }
  const before = vehicle.damage || 0
  const impact = addImpactDamage(before, speed, vehicle, face, struckMass)
  const damage = protectedDamage(vehicle, impact.damage)
  const added = damage - before
  if (!(added > 0)) return
  impacts.set(vehicle, { time: state.time, touching: !debug, speed, face, struckMass, added })
  vehicle.damage = damage
  announce(damage)
}

// Street race roll cage. Absorb three quarters of each hit and keep a
// running engine even in the last lap. The collision still costs time,
// bends the body and knocks the car off line.
export function protectedDamage(vehicle, next) {
  if (!vehicle.raceProtection) return next
  const before = vehicle.damage || 0
  return Math.max(before, Math.min(.45, before + (next - before) * .25))
}

/** Another car did this to the one you are in. */
export function takeBlow(vehicle) {
  if (vehicle === player.vehicle && damageable(vehicle)) announce(vehicle.damage)
}

function announce(damage) {
  const stage = damageStage(damage)
  if (stage !== lastStage) {
    if (stage === 'smoking') toast('ENGINE’S SMOKING · A REPAINT SHOP FIXES IT', 3)
    else if (stage === 'burning') toast('SHE’S NOT GOING TO LAST · GET IT FIXED OR GET OUT', 3)
    else if (stage === 'wrecked') {
      toast('ENGINE’S DONE · GET OUT AND FIND ANOTHER RIDE', 3.6)
      bus.emit('sfx', 'engine-sputter')
    }
  }
  lastStage = stage
}

/** Fixes the car up (a repaint bay, a fresh spawn). */
export function repairCar(vehicle = player.vehicle) {
  if (!vehicle) return false
  const had = (vehicle.damage || 0) > 0
  vehicle.damage = 0
  vehicle.damagedHandling = null
  if (vehicle.mesh?.userData) vehicle.mesh.userData.crumple = null
  impacts.delete(vehicle)
  lastStage = 'ok'
  return had
}

export function updateCarDamage(dt) {
  const v = state.mode === 'vehicle' ? player.vehicle : null
  const impact = impacts.get(v)
  if (impact && !v.stuckFrames) impact.touching = false
  const damage = damageable(v) ? (v.damage || 0) : 0
  lastStage = damageStage(damage)
  updateHealth(v && damageable(v) ? damage : 0)
  stepRepair(v, damage)

  // A wrecked engine coughs when you ask it for anything.
  if (v && lastStage === 'wrecked' && (v.pedal || 0) > 0.2 && state.time - sputterAt > 1.4) {
    sputterAt = state.time
    bus.emit('sfx', 'engine-sputter')
  }

  if (!scene) return
  if (!state.paused) {
    if (v) stepSmoke(v, damage, dt)
    for (const { mesh, owner } of beatenCars()) {
      if (owner === v || !(owner.damage >= DAMAGE.stages.smoking)) continue
      if (Math.hypot(mesh.position.x - state.player.x, mesh.position.z - state.player.z) < SMOKE_REACH) stepSmoke({ mesh, x: mesh.position.x, y: mesh.position.y, z: mesh.position.z, yaw: mesh.rotation.y, speed: owner.speed }, owner.damage, dt)
    }
  }
  drawSmoke(scene, dt)
}

/** Puffs from under the hood of one car. */
function stepSmoke(car, damage, dt) {
  const smoke = smokeFor(damage)
  let due = smoke.rate > 0 ? (owed.get(car.mesh) || 0) + smoke.rate * dt : 0
  const reach = (car.mesh?.userData.length || 4.4) * .36
  for (; due >= 1; due--) {
    // The car's own motion carries it back a little; the breeze takes the rest.
    const back = -Math.min(6, car.speed || 0) * .35
    emitSmoke(car.x + Math.sin(car.yaw) * reach + (Math.random() - .5) * .4, (car.y || 0) + .95, car.z + Math.cos(car.yaw) * reach + (Math.random() - .5) * .4,
      Math.sin(car.yaw) * back + (Math.random() - .5) * .5, Math.cos(car.yaw) * back + (Math.random() - .5) * .5, smoke.shade)
  }
  if (car.mesh) owed.set(car.mesh, due)
}

function updateHealth(damage) {
  if (!healthEl) return
  const health = Math.round((1 - damage) * 100)
  if (health === shownHealth) return
  shownHealth = health
  healthEl.hidden = health >= 100
  if (healthFill) healthFill.style.width = health + '%'
  healthEl.dataset.stage = damageStage(damage)
  healthEl.setAttribute('aria-label', `Car ${health}% healthy`)
}

/** Stopped in a repaint bay: they knock the dents out, free. */
function stepRepair(v, damage) {
  if (!v || !(damage > 0) || !data.world?.repaint) { repairLatch = null; return }
  const tuning = repaintTuning(data.world)
  if (Math.abs(v.speed || 0) > tuning.maxClearSpeed) return
  const shop = listRepaintShops(data.world).find((item) => isInsideRepaintBay(item, state.player.x, state.player.z, tuning.bayRadius))
  if (!shop) { repairLatch = null; return }
  if (repairLatch === shop.id) return
  repairLatch = shop.id
  repairCar(v)
  toast('BODYWORK DONE · GOOD AS NEW', 2.6)
  bus.emit('sfx', 'ui-confirm')
}

export function carDamageSnapshot() {
  const v = player.vehicle
  const impact = impacts.get(v)
  return {
    damage: v?.damage || 0,
    lastImpact: impact ? { ...impact } : null,
    stage: damageStage(v?.damage || 0),
    smoking: smokePuffs(),
    health: shownHealth,
  }
}

/** Smokes: dent the car you are in as if it had hit something at `speed`. */
export function debugCrashCar(speed = 16) {
  hit(player.vehicle, speed, true)
  return carDamageSnapshot()
}
