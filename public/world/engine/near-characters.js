/** Stable, individually skinned neighborhood identities over unchanged simulation proxies. */
import * as THREE from 'three'
import { clone } from '../vendor/utils/SkeletonUtils.js'
import { loadPopulation, loadPopulationTemplate, appearanceForActor } from './population.js'
import { createCharacterAccessory, createHat } from './character-accessories.js'
import { castsShadow, detailResident } from './resident-material.js'
import { createResidentPose } from './resident-pose.js'
import { coversPlayer, residentDetails, residentStyle } from './resident-core.js'
import { createCarryPose } from './carry-pose.js'
import { createClubPose } from './club-pose.js'
import { createFightPose } from './fight-pose.js'
import { createKnockdownPose } from './knockdown-pose.js'
import { createReachPose } from './reach-pose.js'
import { scrapPose } from '../game/scrap-core.js'
import { knockdownPose } from '../game/knockdown-core.js'

const ALLOWED = new Set(['commuter', 'raver', 'tailgater', 'dockworker', 'jogger'])
function nearCapacity(tier) {
  return !residentDetails(tier) ? 0 : ['high', 'ultra', 'cinematic'].includes(tier) ? 6 : 4
}
const FAR_REQUESTS = 2
const fallAxis = new THREE.Vector3(), fallTurn = new THREE.Quaternion(), rollTurn = new THREE.Quaternion(), hipLift = new THREE.Vector3()
const UP = new THREE.Vector3(0, 1, 0)
/** The room someone belongs to, or null for the street. */
const roomOf = source => source.userData.clubGuest ? 'club-floor' : source.userData.room || null
const groundFrame = { origin: new THREE.Vector3(), right: new THREE.Vector3(), forward: new THREE.Vector3(), up: UP, hip: 0.95 }
/** Standing hip height of a rig, in metres, from its pelvis (measured once, upright). */
function hipHeight(rig) {
  if (rig.hipHeight) return rig.hipHeight
  const pelvis = rig.model.getObjectByName('pelvis')
  rig.model.updateMatrixWorld(true)
  const y = pelvis ? pelvis.getWorldPosition(hipLift).y - rig.model.position.y : 0
  rig.hipHeight = y > 0.5 && y < 1.4 ? y : 0.95 * rig.model.scale.y
  return rig.hipHeight
}
function visible(object) { for (let parent = object; parent; parent = parent.parent) if (!parent.visible) return false; return true }

/** A one-metre handoff bias prevents churn without reserving slots for distant peers. */
export function selectNearActors(candidates, assigned, position, capacity = 2, enter = 14, exit = 18) {
  const distance = object => Math.hypot(object.position.x - position.x, object.position.z - position.z)
  const priority = object => object.userData?.conversationCharacter && distance(object) < 5 ? 30 : 0
  return candidates.filter(object => visible(object) && distance(object) <= (assigned.includes(object) ? exit : enter))
    .sort((a, b) => distance(a) - priority(a) - (assigned.includes(a) ? 1 : 0) - distance(b) + priority(b) + (assigned.includes(b) ? 1 : 0)).slice(0, capacity)
}

function createRig(template, identity, lod, style = null) {
  const model = clone(template.scene), materials = new Set(), skeletons = new Set()
  model.name = `population:${identity.id}:${lod}`
  let triangles = 0, draws = 0, bones = 0
  model.traverse(object => {
    if (object.isBone) bones++
    if (!object.isMesh) return
    if (object.isSkinnedMesh) skeletons.add(object.skeleton)
    triangles += (object.geometry.index?.count || object.geometry.attributes.position.count) / 3; draws++
    object.castShadow = lod === 'near' && castsShadow(object); object.receiveShadow = true; object.frustumCulled = false
    object.material = object.material.clone(); object.material.userData.authoredCharacter = true
    object.material.envMapIntensity = .5; materials.add(object.material)
    if (style) detailResident(object, style.dye, style.print, lod === 'near')
  })
  // Worn, not carried: it joins the head bone while the body is still in its bind pose.
  const hat = style?.hat ? createHat(style.hat) : null, crown = hat && model.getObjectByName('head')
  if (crown) {
    model.updateMatrixWorld(true)
    const lift = hat.position.y
    crown.getWorldPosition(hat.position).y += lift
    hat.children[0].castShadow = lod === 'near'
    model.add(hat)
    crown.attach(hat)
    triangles += hat.userData.triangles; draws++
  }
  const mixer = new THREE.AnimationMixer(model)
  const actions = new Map(template.animations.map(clip => [clip.name, mixer.clipAction(clip)]))
  const resident = lod === 'near' && style ? createResidentPose(model, style) : null
  if (style) { model.scale.x *= style.width; model.scale.z *= style.depth }
  return { model, mixer, actions, materials, skeletons, triangles, draws, bones, lod, resident, hat, current: null, elapsed: 0 }
}
function disposeRig(rig) {
  if (!rig) return
  rig.resident?.dispose()
  rig.hat?.dispose()
  rig.mixer.stopAllAction(); rig.mixer.uncacheRoot(rig.model); rig.model.removeFromParent()
  for (const material of rig.materials) material.dispose()
  for (const skeleton of rig.skeletons) skeleton.dispose()
}
// A single temporary driver shares the same clone and disposal paths.
export { createRig as createResidentRig, disposeRig as disposeResidentRig }

// Unwind the overlays in reverse order, including when retiring a detail rig.
// The dance layer captured a spine that already flinched. Restore that first,
// then the clip, since the mixer skips bones on constant animation tracks.
function restorePose(rig) {
  rig.club?.restore()
  rig.resident?.restore()
  rig.reach?.restore()
  rig.carry?.restore()
  rig.fightPose?.restore()
  rig.knockPose?.restore()
  if (rig.flinchRest) {
    rig.flinchBone.quaternion.copy(rig.flinchRest)
    rig.flinchRest = null
  }
}

function selectAction(rig, name, phase = null) {
  if (name === rig.current) return rig.actions.get(name)
  const action = rig.actions.get(name) || rig.actions.get('idle'), previous = rig.actions.get(rig.current)
  action.reset().setEffectiveWeight(1).play()
  if (phase !== null) action.time = phase * action.getClip().duration
  if (previous) previous.crossFadeTo(action, .2, false)
  rig.current = name
  return action
}

export async function createNearCharacters(scene, { tier = 'medium', surfaceRoot = null, loadTemplate = loadPopulationTemplate } = {}) {
  // The simulation proxy can stand below a stoop or already be seated
  // while the visible rig is still lowering itself. A second, short test
  // uses the actual head after animation, without a triangle raycast.
  const hero = scene.getObjectByName('player-character')
  const eyeLine = new THREE.Line3(), skull = new THREE.Vector3(), closest = new THREE.Vector3()
  const root = new THREE.Group(); root.name = 'near-characters'; scene.add(root)
  const catalog = await loadPopulation(), entries = new Map(), farTemplates = new Map()
  const surfaces = [], ray = new THREE.Raycaster(), normal = new THREE.Vector3(), projection = new THREE.Matrix4(), frustum = new THREE.Frustum(), sphere = new THREE.Sphere()
  const stats = { ready: true, enabled: true, active: 0, near: 0, far: 0, proxies: 0, slots: 0, triangles: 0, draws: 0, bones: 0, mixerUpdates: 0, groundQueries: 0, groundCandidates: 0, sources: [], error: null }
  let disposed = false, capacity = nearCapacity(tier), farDistance = capacity ? 120 : 70
  surfaceRoot?.updateMatrixWorld(true)
  surfaceRoot?.traverse(object => {
    if (!object.isMesh || object.userData.urbanProp || object.material?.transparent) return
    if (!object.geometry.boundingBox) object.geometry.computeBoundingBox()
    surfaces.push({ object, bounds: object.geometry.boundingBox.clone().applyMatrix4(object.matrixWorld) })
  })
  // Until a rig is ready, the existing animated, batched pedestrian remains
  // the visible actor as well as the simulation and collision handle.
  const loading = new Set(), failedNear = new Set()
  function createEntry(source, seed) {
    const identity = appearanceForActor(source, seed, catalog)
    source.userData.populationIdentity = identity.id
    entries.set(source, {
      source, identity, style: residentStyle(source.userData), far: null, near: null, pending: null, rig: null, wantNear: false,
      accessory: null, carriedItem: null, last: source.position.clone(), speed: 0,
      floor: { x: Infinity, z: Infinity, y: 0, offset: 0 },
    })
  }
  function ensureFar(entry) {
    const { identity, source } = entry
    if (!farTemplates.has(identity.id)) {
      if (loading.has(identity.id) || loading.size >= FAR_REQUESTS) return
      loading.add(identity.id)
      loadTemplate(identity.id, 'far').then(template => {
        farTemplates.set(identity.id, template)
      }).catch(error => {
        // Remember an unavailable model so it isn't fetched every frame.
        farTemplates.set(identity.id, null)
        stats.error = `${identity.id}: ${error.message}`
      }).finally(() => loading.delete(identity.id))
      return
    }
    const template = farTemplates.get(identity.id)
    // Commit only on a frame where this source is still present and visible.
    entry.last.copy(source.position)
    entry.rig = entry.far = createRig(template, identity, 'far', entry.style)
    root.add(entry.far.model)
    // A batched source is already on layer 31. The batcher owns its original
    // mask and restores it on a quality change or when an actor leaves the pool.
    if (!source.userData.actorBatched) source.userData.presentationOriginalLayers = source.layers.mask
    source.userData.presentationReplaced = true
    source.layers.set(31)
  }
  function removeEntry(entry) {
    entries.delete(entry.source)
    delete entry.source.userData.populationIdentity
    delete entry.source.userData.behindPlayer
    if (!entry.far) return
    delete entry.source.userData.presentationReplaced
    if (!entry.source.userData.actorBatched && entry.source.userData.presentationOriginalLayers !== undefined) {
      entry.source.layers.mask = entry.source.userData.presentationOriginalLayers
    }
    delete entry.source.userData.presentationOriginalLayers
    disposeRig(entry.near); disposeRig(entry.far)
    entry.accessory?.dispose()
  }
  function swap(entry, rig) {
    if (entry.rig === rig) return
    const old = entry.rig, action = old.actions.get(old.current)
    restorePose(old)
    const phase = action ? action.time / action.getClip().duration % 1 : 0
    selectAction(rig, old.current || 'idle', phase)
    rig.model.position.copy(old.model.position); rig.model.quaternion.copy(old.model.quaternion)
    old.model.visible = false; entry.rig = rig
    rig.mixer.update(0)
  }
  function requestNear(entry) {
    if (entry.near) { swap(entry, entry.near); return }
    if (entry.pending || failedNear.has(entry.identity.id)) return
    entry.pending = loadTemplate(entry.identity.id, 'near').then(template => {
      if (disposed || !capacity || entries.get(entry.source) !== entry || !entry.wantNear) return
      entry.near = createRig(template, entry.identity, 'near', entry.style)
      entry.near.model.visible = false; root.add(entry.near.model)
      swap(entry, entry.near)
    }).catch(error => {
      failedNear.add(entry.identity.id)
      stats.error = `${entry.identity.id}: ${error.message}`
    }).finally(() => { entry.pending = null })
  }
  function floorOffset(entry) {
    if (roomOf(entry.source)) return 0
    const p = entry.source.position, cache = entry.floor
    if (Math.hypot(p.x - cache.x, p.z - cache.z) < .3 && Math.abs(p.y - cache.y) < .05) return cache.offset
    Object.assign(cache, { x: p.x, y: p.y, z: p.z, offset: 0 })
    const candidates = surfaces.filter(({ bounds }) => p.x >= bounds.min.x && p.x <= bounds.max.x && p.z >= bounds.min.z && p.z <= bounds.max.z).map(({ object }) => object)
    ray.set(new THREE.Vector3(p.x, p.y + .5, p.z), new THREE.Vector3(0, -1, 0)); ray.near = 0; ray.far = 1.5
    stats.groundQueries++; stats.groundCandidates = candidates.length
    for (const hit of ray.intersectObjects(candidates, false)) {
      if (!hit.face) continue
      normal.copy(hit.face.normal).transformDirection(hit.object.matrixWorld)
      const rise = hit.point.y - p.y
      if (normal.y > .6 && rise >= -.03 && rise <= .36001) { cache.offset = Math.max(0, rise); break }
    }
    return cache.offset
  }
  return {
    stats,
    async setQuality(nextTier) {
      capacity = nearCapacity(nextTier)
      farDistance = !capacity ? 70 : ['high', 'ultra', 'cinematic'].includes(nextTier) ? 160 : 120
    },
    update(dt, state, camera = null, reducedMotion = false, chaseLens = false) {
      dt = Number.isFinite(dt) ? Math.max(0, Math.min(.1, dt)) : 0
      stats.active = stats.near = stats.far = stats.proxies = stats.triangles = stats.draws = stats.bones = stats.mixerUpdates = 0; stats.sources = []
      const room = state.interior ? state.interior.id || 'inside' : null
      root.visible = !disposed
      if (disposed) return stats
      const sources = []
      scene.traverse(source => {
        if (roomOf(source) === room && source.userData.rig === 'biped' && source.parent?.name !== 'player' && (ALLOWED.has(source.userData.arch) || source.userData.npcId)) sources.push(source)
      })
      for (const entry of entries.values()) if (!sources.includes(entry.source)) removeEntry(entry)
      for (const source of sources) if (!entries.has(source)) createEntry(source, state.seed)
      stats.slots = entries.size
      if (camera) { camera.updateMatrixWorld(); projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(projection) }
      const cutaway = chaseLens && state.mode === 'foot' && camera?.isPerspectiveCamera
      if (cutaway) {
        eyeLine.start.copy(hero?.position || state.player)
        eyeLine.start.y += 1.5
        eyeLine.end.copy(camera.position)
      }
      const onScreen = source => {
        if (!root.visible || !visible(source) || Math.hypot(source.position.x - state.player.x, source.position.z - state.player.z) > farDistance) return false
        sphere.center.copy(source.position); sphere.center.y += .9; sphere.radius = 1.15
        return !camera || frustum.intersectsSphere(sphere)
      }
      const candidates = sources.filter(onScreen)
      const pending = candidates.filter(source => {
        const entry = entries.get(source)
        return !entry.far && !loading.has(entry.identity.id) && farTemplates.get(entry.identity.id) !== null
      })
      if (pending.length) {
        const distance = source => Math.hypot(source.position.x - state.player.x, source.position.z - state.player.z)
        pending.sort((a, b) => distance(a) - distance(b))
        for (const source of pending) ensureFar(entries.get(source))
      }
      const assigned = [...entries.values()].filter(entry => entry.wantNear).map(entry => entry.source)
      const ready = candidates.filter(source => entries.get(source).far && !failedNear.has(source.userData.populationIdentity))
      const selected = selectNearActors(ready, assigned, state.player, capacity, 18, 21)
      for (const entry of entries.values()) {
        // Never change source.visible. The original actor remains present
        // for AI, collision and replay while the camera looks through it.
        const source = entry.source
        const ud = source.userData
        ud.behindPlayer = !!cutaway && !ud.knockdown && ud.animationState !== 'sit' &&
          coversPlayer(camera.position, state.player, source.position, ud.behindPlayer)
        if (!entry.far) continue
        source.layers.set(31)
        entry.wantNear = selected.includes(source)
        if (entry.wantNear) requestNear(entry)
        else if (entry.rig !== entry.far) swap(entry, entry.far)
        const rig = entry.rig, shown = candidates.includes(source) && !ud.behindPlayer
        rig.model.visible = shown
        if (entry.carriedItem !== (source.userData.carriedItem || null)) {
          entry.accessory?.dispose(); entry.carriedItem = source.userData.carriedItem || null
          entry.accessory = createCharacterAccessory(entry.carriedItem)
          if (entry.accessory) root.add(entry.accessory)
        }
        if (entry.accessory) entry.accessory.visible = shown
        const moved = Math.hypot(source.position.x - entry.last.x, source.position.z - entry.last.z)
        entry.last.copy(source.position)
        if (!shown) continue
        const velocity = source.userData.animationSpeed ?? (dt > 0 ? moved / dt : entry.speed)
        entry.speed += (Math.min(velocity, 8) - entry.speed) * (1 - Math.exp(-14 * dt))
        const style = source.userData.locomotionStyle
        const animation = source.userData.animationState === 'sit' ? 'sit' : source.userData.animationState === 'talk' ? 'talk' : entry.speed < .16 ? 'idle' : entry.speed > 3.9 ? 'sprint' : entry.speed > 2.1 ? 'run' : style === 'purposeful' ? 'purposeful' : 'walk'
        const firstPose = rig.current === null
        const action = selectAction(rig, animation, firstPose ? (source.userData.phase || 0) / (Math.PI * 2) % 1 : null)
        action.setEffectiveTimeScale(['idle', 'talk', 'sit'].includes(animation) ? 1 : Math.max(.5, Math.min(1.6, entry.speed / (['walk', 'purposeful'].includes(animation) ? 1.5 : animation === 'run' ? 3.2 : 5.7))))
        rig.model.position.copy(source.position); rig.model.position.y += floorOffset(entry); rig.model.quaternion.copy(source.quaternion)
        // Knocked down (knockdown-core): the body turns about the hips, not the
        // feet, so they sit down before they go back; the simulation already
        // carried them along the hit and turned them to face it.
        const knockdown=source.userData.knockdown
        const knock=knockdown ? knockdown.pose || knockdownPose(knockdown,state.time) : null
        const floored=knock&&knock.phase!=='standing'&&knock.phase!=='done'
        if(floored){
          const hip=hipHeight(rig)
          rig.model.position.y += knock.lift || 0
          groundFrame.origin.copy(rig.model.position)
          groundFrame.forward.set(0,0,1).applyQuaternion(rig.model.quaternion).setY(0).normalize()
          groundFrame.right.set(1,0,0).applyQuaternion(rig.model.quaternion).setY(0).normalize()
          groundFrame.hip=hip
          fallAxis.crossVectors(groundFrame.forward,UP).normalize()
          fallTurn.setFromAxisAngle(fallAxis,knock.tilt)
          rollTurn.setFromAxisAngle(UP,knock.roll*knock.side)
          rig.model.quaternion.multiply(rollTurn).premultiply(fallTurn)
          // Keep the hips where the pose has them: up off the pavement by `hip`.
          hipLift.set(0,hip,0).applyQuaternion(fallTurn)
          rig.model.position.y+=hip*knock.hip
          rig.model.position.sub(hipLift)
        }
        restorePose(rig)
        rig.elapsed += dt
        // Apply the clip before its first draw. A streamed rig starts with arms out.
        if (firstPose || rig.lod === 'near' || rig.elapsed >= 1 / 12) {
          rig.mixer.update(rig.elapsed)
          rig.elapsed = 0
          stats.mixerUpdates++
        }
        const reaction=source.userData.streetReaction
        // A sprint bump (strength 3) buckles longer and deeper than a jab or stumble.
        const flinchSpan=reaction?.strength>=3?.9:.7, flinchDepth=reaction?.strength>=3?.32:.18
        if(reaction && !floored && state.time-reaction.start<flinchSpan){
          rig.flinchBone ||= rig.model.getObjectByName('spine_03')
          if(rig.flinchBone){rig.flinchRest=rig.flinchBone.quaternion.clone();rig.flinchBone.rotation.x-=Math.sin(Math.max(0,state.time-reaction.start)/flinchSpan*Math.PI)*flinchDepth}
        }
        // Squared up to the player: fists up, and the jab when it comes.
        const scrap=source.userData.scrap
        if(floored){rig.knockPose ||= createKnockdownPose(rig.model);rig.knockPose.update(knock,groundFrame)}
        else if(scrap){rig.fightPose ||= createFightPose(rig.model);rig.fightPose.update(scrapPose(scrap,state.time))}
        const bothHands = entry.accessory?.userData.bothHands
        if (bothHands) {
          entry.accessory.visible = !floored && !scrap
          if (entry.accessory.visible) { rig.carry ||= createCarryPose(rig.model); rig.carry.update() }
        } else if (ud.reach && !floored && !scrap) {
          rig.reach ||= createReachPose(rig.model)
          rig.reach.update(ud.reach)
        }
        if (ud.clubPose) {
          rig.club ||= createClubPose(rig.model)
          rig.club.update(ud.clubPose)
          for (const m of rig.materials) {
            if (m.emissive) {
              m.emissive.setHex(ud.clubPose.index % 3 ? 0xb0174b : 0x076b94)
              m.emissiveIntensity = .01 + .038 * ud.clubPose.energy
            }
          }
        } else if (rig.resident) {
          const extra = rig.resident.update(animation, entry.speed, state.time || 0, dt, reducedMotion, floored || scrap || rig.flinchRest)
          if (extra) { stats.triangles += extra; stats.draws++ }
        }
        if (cutaway && rig.model.position.distanceToSquared(eyeLine.start) < 121) {
          rig.head ||= rig.model.getObjectByName('head')
          if (rig.head) {
            rig.head.getWorldPosition(skull)
            const t = eyeLine.closestPointToPointParameter(skull, false)
            if (t > 0 && t < 1 && eyeLine.at(t, closest).distanceToSquared(skull) < .26 ** 2) {
              ud.behindPlayer = true
              rig.model.visible = false
              if (entry.accessory) entry.accessory.visible = false
              continue
            }
          }
        }
        if (entry.accessory) {
          rig.model.updateMatrixWorld(true)
          const hand = rig.model.getObjectByName('hand_l')
          if (hand) hand.getWorldPosition(entry.accessory.position)
          const other = bothHands && rig.model.getObjectByName('hand_r')
          if (other) entry.accessory.position.lerp(other.getWorldPosition(skull), .5)
          entry.accessory.quaternion.copy(source.quaternion)
          entry.accessory.traverse(object => { if (object.isMesh) object.castShadow = rig.lod === 'near' })
          stats.triangles += entry.accessory.userData.triangles; stats.draws++
        }
        stats.active++; stats[rig.lod]++; stats.triangles += rig.triangles; stats.draws += rig.draws; stats.bones += rig.bones
        stats.sources.push({ name: source.name, id: source.uuid, npcId: source.userData.npcId, identity: entry.identity.id, lod: rig.lod, animation, x: source.position.x, z: source.position.z, groundOffset: entry.floor.offset, renderedY: rig.model.position.y })
      }
      stats.proxies = candidates.length - stats.active
      return stats
    },
    dispose() { disposed = true; for (const entry of entries.values()) removeEntry(entry); root.removeFromParent() },
  }
}
