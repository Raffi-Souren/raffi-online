/**
 * RAFFI WORLD — the car you are driving takes a beating (car-damage-core).
 *
 * Hard crashes (feel.js's 'impact' events) dent it; past half it smokes from
 * the hood, past four fifths it pours dark smoke and loses its legs, and at
 * the end the engine quits. A thin bar under the speedometer shows what is
 * left. Stop in a Reply All Repaint bay and they fix it for free. Damage
 * belongs to the car, so the next car you take is fresh.
 */

import * as THREE from 'three'
import { state, data, bus } from '../engine/state.js'
import { toast } from './hud.js'
import { player } from './player.js'
import { DAMAGE, addImpactDamage, damageStage, smokeFor } from './car-damage-core.js'
import { listRepaintShops, repaintTuning, isInsideRepaintBay } from './compliance-core.js'

const POOL = 14
const LIFE = 1.5

let scene = null
let puffs = []
let texture = null
let emitDebt = 0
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

function smokeTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const c = canvas.getContext('2d')
  const g = c.createRadialGradient(32, 32, 2, 32, 32, 31)
  g.addColorStop(0, 'rgba(255,255,255,0.95)')
  g.addColorStop(0.45, 'rgba(255,255,255,0.5)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  c.fillStyle = g
  c.fillRect(0, 0, 64, 64)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

export function initCarDamage(options = {}) {
  scene = options.scene || null
  healthEl = document.getElementById('car-health')
  healthFill = healthEl?.querySelector('b') || null
  if (scene) {
    texture = smokeTexture()
    puffs = []
    for (let i = 0; i < POOL; i++) {
      const material = new THREE.SpriteMaterial({ map: texture, color: '#9a9a9a', transparent: true, opacity: 0, depthWrite: false, fog: true })
      const sprite = new THREE.Sprite(material)
      sprite.name = 'car-smoke'
      sprite.visible = false
      sprite.renderOrder = 2
      scene.add(sprite)
      puffs.push({ sprite, age: LIFE, vx: 0, vz: 0, shade: 0.6 })
    }
  }
  bus.on('impact', ({ kind, speed } = {}) => {
    if (kind !== 'car') return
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
  const { damage, added } = addImpactDamage(vehicle.damage, speed, vehicle, face, struckMass)
  if (!added) return
  impacts.set(vehicle, { time: state.time, touching: !debug, speed, face, struckMass, added })
  vehicle.damage = damage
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

  if (!scene || !puffs.length) return
  const smoke = v ? smokeFor(damage) : { rate: 0, shade: 0.6 }
  if (smoke.rate > 0 && !state.paused) {
    emitDebt += smoke.rate * dt
    const ud = v.mesh?.userData || {}
    const reach = (ud.length || 4.4) * 0.36
    const hx = v.x + Math.sin(v.yaw) * reach
    const hz = v.z + Math.cos(v.yaw) * reach
    const hy = (v.y || 0) + 0.95
    while (emitDebt >= 1) {
      emitDebt -= 1
      const puff = puffs.find((item) => item.age >= LIFE)
      if (!puff) break
      puff.age = 0
      puff.shade = smoke.shade
      // The car's own motion carries it back a little; the breeze takes the rest.
      puff.vx = -Math.sin(v.yaw) * Math.min(6, v.speed || 0) * 0.35 + (Math.random() - 0.5) * 0.5
      puff.vz = -Math.cos(v.yaw) * Math.min(6, v.speed || 0) * 0.35 + (Math.random() - 0.5) * 0.5
      puff.sprite.position.set(hx + (Math.random() - 0.5) * 0.4, hy, hz + (Math.random() - 0.5) * 0.4)
      puff.sprite.material.color.setScalar(puff.shade)
      puff.sprite.visible = true
    }
  } else emitDebt = 0

  for (const puff of puffs) {
    if (puff.age >= LIFE) continue
    puff.age += dt
    const u = Math.min(1, puff.age / LIFE)
    const s = puff.sprite
    if (u >= 1) { s.visible = false; s.material.opacity = 0; continue }
    s.position.x += puff.vx * dt
    s.position.z += puff.vz * dt
    s.position.y += (1.4 - u * 0.6) * dt
    s.scale.setScalar(0.7 + u * 2.2)
    s.material.opacity = (u < 0.15 ? u / 0.15 : 1 - (u - 0.15) / 0.85) * 0.55
  }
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
    smoking: puffs.filter((puff) => puff.age < LIFE).length,
    health: shownHealth,
  }
}

/** Smokes: dent the car you are in as if it had hit something at `speed`. */
export function debugCrashCar(speed = 16) {
  hit(player.vehicle, speed, true)
  return carDamageSnapshot()
}
