/** Independently animated people shared by park activities. Cached assets stay immutable. */
import * as THREE from 'three'
import { clone } from '../vendor/utils/SkeletonUtils.js'
import * as population from '../engine/population.js'
import { loadCharacterTemplate } from '../engine/player-character.js'
import { HUMAN_GAIT, gaitPhaseRate, gaitWeights } from './locomotion-core.js'

const PARK_IDENTITIES = { 'park:jules': 'june', 'park:nico': 'noah', 'park:imani': 'inez', 'park:mateo': 'malik', 'park:rosa': 'rosa' }

export async function createSportsActor({ id, appearanceId, detail = 'near' } = {}) {
  const identity = appearanceId || PARK_IDENTITIES[id] || 'ari'
  const template = id === 'player'
    ? await loadCharacterTemplate(false)
    : population.loadPopulationTemplate
      ? await population.loadPopulationTemplate(identity, detail)
      : await loadCharacterTemplate('crowd')
  const model = clone(template.scene), group = new THREE.Group(), materials = new Set(), skeletons = new Set()
  group.name = id || identity
  group.userData.appearanceId = identity
  group.add(model)
  model.traverse(object => {
    if (!object.isMesh) return
    if (object.skeleton) skeletons.add(object.skeleton)
    object.castShadow = true
    object.receiveShadow = true
    object.frustumCulled = false
    const own = material => { const copy = material.clone(); copy.envMapIntensity = .55; materials.add(copy); return copy }
    object.material = Array.isArray(object.material) ? object.material.map(own) : own(object.material)
  })
  const mixer = new THREE.AnimationMixer(model)
  const actions = new Map(template.animations.map(clip => [clip.name, mixer.clipAction(clip)]))
  const phase = [...String(id || identity)].reduce((value, char) => (value * 31 + char.charCodeAt(0)) >>> 0, 17) / 4294967296
  let current = null, disposed = false
  // Footwork: the gait clips blend on one shared phase that turns with ground
  // speed (forwards, or backwards when backing off), as for the player.
  const gait = HUMAN_GAIT.filter(clip => actions.has(clip.name))
  const gaitNames = ['idle', ...gait.map(clip => clip.name)].filter(name => actions.has(name))
  const durations = Object.fromEntries(gait.map(clip => [clip.name, actions.get(clip.name).getClip().duration]))
  let gaitPhase = phase, gaitIn = 1, lastX = null, lastZ = null, vx = 0, vz = 0
  function select(requested) {
    const name = actions.has(requested) ? requested : requested === 'jab' && actions.has('interact') ? 'interact' : 'idle'
    if (current === name) return
    const next = actions.get(name)
    if (!next) return
    if (current === 'gait') {
      for (const gaitName of gaitNames) { const action = actions.get(gaitName); if (action !== next) action.fadeOut(.16) }
      next.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).fadeIn(.16).play()
      current = name
      return
    }
    next.reset().play()
    next.time = phase * next.getClip().duration
    if (current) actions.get(current)?.crossFadeTo(next, .16, false)
    current = name
  }
  select('idle'); mixer.update(0)
  function footwork(dt, yaw, fallbackSpeed) {
    if (current !== 'gait') {
      const old = current && actions.get(current), carried = gaitNames.includes(current)
      if (old && !carried) old.fadeOut(.16)
      for (const name of gaitNames) { const action = actions.get(name); if (name !== current) action.reset(); action.play() }
      gaitIn = carried ? 1 : 0
      current = 'gait'
    }
    gaitIn = Math.min(1, gaitIn + Math.max(0, dt) / .16)
    const speed = Math.hypot(vx, vz) > .05 ? Math.hypot(vx, vz) : fallbackSpeed
    const forward = Math.hypot(vx, vz) > .05 ? (vx * Math.sin(yaw) + vz * Math.cos(yaw)) / Math.hypot(vx, vz) : 1
    // Backing off is a backwards walk, never a moonwalk on the forward clip.
    const backing = forward < -.35
    const steps = backing ? gait.slice(0, 1) : gait
    const ground = backing ? Math.min(speed, 2.6) : speed
    const weights = gaitWeights(ground, steps)
    // There is no strafe clip: stepping sideways lightens the stride over the
    // stance, which reads as a boxer's shuffle rather than a sideways jog.
    const lighten = 1 - .6 * (1 - Math.abs(forward))
    for (const clip of steps) { weights.idle += (weights[clip.name] || 0) * (1 - lighten); weights[clip.name] = (weights[clip.name] || 0) * lighten }
    const rate = gaitPhaseRate(ground, weights, steps, durations) * Math.max(0, dt)
    gaitPhase = (((gaitPhase + (backing ? -rate : rate)) % 1) + 1) % 1
    for (const name of gaitNames) {
      const action = actions.get(name)
      action.setEffectiveWeight((weights[name] || 0) * gaitIn)
      if (name === 'idle') action.setEffectiveTimeScale(1)
      else { action.setEffectiveTimeScale(0); action.time = gaitPhase * durations[name] }
    }
  }
  return {
    group,
    update(dt, { x = 0, y = 0, z = 0, yaw = 0, speed = 0, state = 'idle' } = {}) {
      if (disposed) return
      group.position.set(x, y, z)
      const delta = Math.atan2(Math.sin(yaw - group.rotation.y), Math.cos(yaw - group.rotation.y))
      group.rotation.y += delta * (1 - Math.exp(-15 * Math.max(0, dt)))
      // Ground velocity from where the activity put this person, smoothed.
      if (lastX !== null && dt > 0) {
        const k = 1 - Math.exp(-12 * dt)
        vx += ((x - lastX) / dt - vx) * k; vz += ((z - lastZ) / dt - vz) * k
      }
      lastX = x; lastZ = z
      if (gait.length && ['idle', 'walk', 'run', 'sprint'].includes(state)) footwork(dt, group.rotation.y, speed)
      else select(state)
      mixer.update(Math.max(0, dt))
    },
    dispose() {
      if (disposed) return
      disposed = true
      mixer.stopAllAction(); mixer.uncacheRoot(model)
      for (const skeleton of skeletons) skeleton.dispose()
      for (const material of materials) material.dispose()
      group.removeFromParent(); group.clear()
    },
  }
}
