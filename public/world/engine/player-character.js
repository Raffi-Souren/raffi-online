/** Authored, skinned player presentation over the existing collision/controller. */
import * as THREE from 'three'
import { clone } from '../vendor/utils/SkeletonUtils.js'
import { createBoardPose } from './humanoid-pose.js'
import { driverScale } from '../gen/vehicle-kit.js'
import { createGaitPose } from './gait-pose.js'
import { createLoftPose } from '../game/loft-poses.js'
import { exitRollPose } from '../game/ride-exit-core.js'
import { createJumpFrame, stairPose, traversalPose } from './loft-poses-core.js'
import { loadPopulationTemplate } from './population.js'
import { HUMAN_GAIT, gaitPhaseRate, gaitWeights } from '../game/locomotion-core.js'
import { bus, data } from './state.js'
import { castsShadow, detailResident } from './resident-material.js'
import { residentDetails } from './resident-core.js'
import { applyPlayerLook } from './player-look.js'
import { lookKey, normalizeLook } from './player-look-core.js'

const ONE_SHOTS = new Set(['interact', 'enter', 'exit', 'jab'])

// Measured sole heights on both player rigs, in metres. Blending rotations
// straightens the supporting knee slightly between idle, walk and run.
function gaitSoleOffset({ idle, walk, run, sprint = 0 }) {
  const clip = .023 * idle + .025 * walk - .056 * run - .008 * sprint
  return clip + .065 * idle * walk + .16 * walk * run
}

/** Local wrist and shoe targets in metres relative to the tread. */
export function scooterPose(ride) {
  const { bar } = ride.mesh.userData
  const brace = Math.min(1, Math.abs(ride.speed) / 6) * (ride.brakePressure || 0)
  const hand = [bar.grip, bar.y - ride.riderHeight + .017, bar.z - .04]
  return {
    phase: 'scooter', plant: 1, grip: 1,
    drop: .085 + .075 * brace + .05 * Math.abs(ride.lean || 0),
    arch: -.19 + .10 * brace, nod: .12,
    feet: [[.115, .04], [-.158, .04]], hands: [hand, hand],
  }
}

export function loadCharacterTemplate(detail) {
  return loadPopulationTemplate('player', detail ? 'far' : 'near')
}

function createRig(template, low, look) {
  const model = clone(template.scene)
  model.name = 'Raffi · natural NYC streetwear'
  const ownedMaterials = new Set(), ownedSkeletons = new Set()
  let meshCount = 0, triangleCount = 0
  model.traverse(object => {
    if (!object.isMesh) return
    if (object.isSkinnedMesh) ownedSkeletons.add(object.skeleton)
    meshCount++
    triangleCount += object.geometry.index ? object.geometry.index.count / 3 : object.geometry.attributes.position.count / 3
    object.castShadow = castsShadow(object)
    object.receiveShadow = true
    // Animated hands/feet move beyond bind-pose geometry bounds. The one hero
    // stays visible through locomotion; static city and crowd retain culling.
    object.frustumCulled = false
    object.material = object.material.clone()
    object.material.userData.authoredCharacter = true
    object.material.envMapIntensity = 0.55
    if (low) { object.material.normalMap = null; object.material.metalnessMap = null }
    else detailResident(object)
    ownedMaterials.add(object.material)
  })
  // Raf's look: the baked outfit repainted and a cap fitted, before anything animates.
  const dressed = applyPlayerLook(model, look, data.looks)
  const mixer = new THREE.AnimationMixer(model)
  const actions = new Map(template.animations.map(clip => [clip.name, mixer.clipAction(clip)]))
  for (const required of ['idle', 'walk', 'run', 'drive', 'enter', 'exit']) {
    if (!actions.has(required)) throw new Error(`Player character is missing its ${required} animation`)
  }
  for (const name of ONE_SHOTS) {
    const action = actions.get(name)
    if (action) { action.setLoop(THREE.LoopOnce, 1); action.clampWhenFinished = true }
  }
  const gait = HUMAN_GAIT.filter(clip => actions.has(clip.name))
  const names = ['idle', ...gait.map(clip => clip.name)]
  const durations = Object.fromEntries(gait.map(clip => [clip.name, actions.get(clip.name).getClip().duration]))
  const gaitPose = createGaitPose(model)
  return { model, dressed, boardPose: createBoardPose(model), loftPose: createLoftPose(model), locomotion: { gait, names, durations, gaitPose },
    ownedMaterials, ownedSkeletons, meshCount, triangleCount, mixer, actions, spine: model.getObjectByName('spine_03') || model.getObjectByName('spine_02') }
}

/** Await during the real loading screen; a failed asset load remains observable. */
export async function createPlayerCharacter(player, { tier = 'medium', surfaceRoot = null, look = null } = {}) {
  if (!player.group?.parent || !player.ped) throw new Error('Player simulation must be initialized before loading its character')
  let low = !residentDetails(tier)
  const template = await loadCharacterTemplate(low)
  let currentLook = look
  let { model, dressed, boardPose, loftPose, locomotion, ownedMaterials, ownedSkeletons, meshCount, triangleCount, mixer, actions, spine } = createRig(template, low, currentLook)
  const visual = new THREE.Group()
  visual.name = 'player-character'
  visual.userData.authoredCharacter = true
  visual.add(model)
  let qualityVersion = 0, disposed = false
  player.ped.visible = false
  player.ped.userData.presentationReplaced = true
  player.group.parent.add(visual)
  visual.position.copy(player.group.position)
  visual.quaternion.copy(player.group.quaternion)
  let current = null, previousMode = 'foot', inCabin = false, transition = null, interactionTime = 0
  const jump = createJumpFrame()
  // On foot the gait clips play together on one shared phase (see updateGait).
  let gaitPhase = 0, gaitIn = 0, gaitRig = null
  // The spine as the clip left it, before this frame's turn lean (see update).
  const spineRest = new THREE.Quaternion()
  let spineApplied = false
  let previousYaw = player.group.rotation.y
  const stance = { deck: null, facing: 0, switched: false, reduced: false }
  // Footfalls come from the animated feet themselves (see detectFootfalls).
  let feet = null
  const footAt = new THREE.Vector3()
  const target = new THREE.Vector3()
  const scaleTarget = new THREE.Vector3()
  const rotation = new THREE.Quaternion()
  const cabinTilt = new THREE.Quaternion()
  const turn = new THREE.Euler(0, 0, 0, 'YXZ')
  // Ground the rendered shoes on raised pavement without changing the proven
  // collision controller. Spatial filtering keeps this occasional ray local.
  const surfaces = [], ray = new THREE.Raycaster(), groundNormal = new THREE.Vector3()
  const groundCache = { x: Infinity, z: Infinity, y: 0, interior: null, offset: 0 }
  function refreshGroundSurfaces() {
    surfaces.length = 0; groundCache.x = Infinity
    surfaceRoot?.updateMatrixWorld(true)
    surfaceRoot?.traverse(object => {
      if (!object.isMesh || object.userData.urbanProp || object.material?.transparent) return
      if (!object.geometry.boundingBox) object.geometry.computeBoundingBox()
      surfaces.push({ object, bounds: object.geometry.boundingBox.clone().applyMatrix4(object.matrixWorld) })
    })
  }
  refreshGroundSurfaces()
  let groundOffset = 0
  const stats = { look: lookKey(normalizeLook(currentLook, data.looks)), ready: true, lod: low ? 'low' : 'standard', meshes: meshCount, triangles: triangleCount, animation: 'idle', clips: [...actions.keys()], groundQueries: 0, groundCandidates: 0, groundOffset: 0, lensHidden: false }

  // A wall can pull the chase lens inside the shirt or head. Test the actual
  // lens against a vertical capsule, with a wider release radius so a few
  // centimetres of camera movement cannot flicker the rig on and off.
  const lensAt = new THREE.Vector3()
  function updateLensVisibility(mode, camera) {
    let hidden = false
    if (mode === 'foot' && camera?.isPerspectiveCamera) {
      const lens = camera.parent ? camera.getWorldPosition(lensAt) : camera.position
      const root = visual.position
      const dx = lens.x - root.x, dz = lens.z - root.z
      const dy = Math.max(0, root.y + .22 - lens.y, lens.y - root.y - 1.75)
      const radius = stats.lensHidden ? .62 : .43
      hidden = dx * dx + dy * dy + dz * dz < radius * radius
    }
    stats.lensHidden = hidden
    visual.visible = !hidden
  }

  function surfaceOffset(p, interior) {
    if (interior) { groundCache.interior = interior; groundCache.offset = 0; return 0 }
    if (groundCache.interior !== interior || Math.hypot(p.x - groundCache.x, p.z - groundCache.z) >= 0.2 || Math.abs((p.y || 0) - groundCache.y) >= 0.05) {
      Object.assign(groundCache, { x: p.x, z: p.z, y: p.y || 0, interior, offset: 0 })
      const candidates = surfaces.filter(({ bounds }) => p.x >= bounds.min.x && p.x <= bounds.max.x && p.z >= bounds.min.z && p.z <= bounds.max.z).map(({ object }) => object)
      ray.set(new THREE.Vector3(p.x, (p.y || 0) + 0.5, p.z), new THREE.Vector3(0, -1, 0))
      ray.near = 0; ray.far = 1.5
      stats.groundQueries++; stats.groundCandidates = candidates.length
      for (const hit of ray.intersectObjects(candidates, false)) {
        if (!hit.face) continue
        groundNormal.copy(hit.face.normal).transformDirection(hit.object.matrixWorld)
        const rise = hit.point.y - (p.y || 0)
        if (groundNormal.y > 0.6 && rise >= -0.03 && rise <= 0.36001) { groundCache.offset = Math.max(0, rise); break }
      }
    }
    return groundCache.offset
  }

  function select(name, duration = 0.18) {
    if (current === name) return actions.get(name)
    const next = actions.get(name) || actions.get('idle')
    if (current === 'gait') {
      // Leaving the on-foot blend: every gait clip fades under the new one.
      for (const clipName of locomotion.names) {
        const action = actions.get(clipName)
        if (action !== next) action.fadeOut(duration)
      }
      next.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).fadeIn(duration).play()
      current = name
      stats.animation = name
      return next
    }
    const old = actions.get(current)
    const gait = new Set(['walk', 'run', 'sprint'])
    const phase = old && gait.has(current) && gait.has(name) ? old.time / old.getClip().duration : null
    next.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play()
    if (phase !== null) next.time = (phase % 1) * next.getClip().duration
    if (old) old.crossFadeTo(next, duration, false)
    current = name
    stats.animation = name
    return next
  }
  select('idle', 0)
  mixer.update(0)

  /**
   * Walking, running and sprinting as one blend: every gait clip plays on a
   * shared phase that turns with ground speed, so the feet keep pace with the
   * ground at any speed and a change of pace cross-fades between clips
   * instead of popping. A clip that was playing (a jab, stepping out of a
   * car) fades out under the blend as it fades in.
   */
  function updateGait(speed, dt, plant) {
    const { gait, names, durations } = locomotion
    if (current !== 'gait') {
      const old = actions.get(current)
      const carried = names.includes(current)
      if (old && gait.some((clip) => clip.name === current)) gaitPhase = (old.time / old.getClip().duration) % 1
      if (old && !carried) old.fadeOut(0.16)
      for (const name of names) {
        const action = actions.get(name)
        if (name !== current) action.reset()
        action.play()
      }
      gaitIn = carried ? 1 : 0
      current = 'gait'
      gaitRig = actions
    } else if (gaitRig !== actions) {
      // A quality swap rebuilt the rig; start its gait clips on the same phase.
      for (const name of names) actions.get(name).reset().play()
      gaitRig = actions
    }
    gaitIn = Math.min(1, gaitIn + dt / 0.16)
    const weights = gaitWeights(speed, gait)
    const rate = gaitPhaseRate(speed, weights, gait, durations)
    locomotion.distance = rate > 0 ? speed / rate : 0
    // Blend the current stride directly into the jump base. Scaling the
    // speed instead flashed through the walk and run clips on each landing.
    if (plant > 0) {
      for (const name of names) weights[name] *= 1 - plant
      weights.idle += plant
    }
    gaitPhase = (gaitPhase + rate * (1 - plant) * dt) % 1
    let top = 'idle'
    for (const name of names) {
      const action = actions.get(name)
      action.setEffectiveWeight((weights[name] || 0) * gaitIn)
      if (name === 'idle') action.setEffectiveTimeScale(1)
      else { action.setEffectiveTimeScale(0); action.time = gaitPhase * durations[name] }
      if ((weights[name] || 0) > (weights[top] || 0)) top = name
    }
    stats.animation = top
    return weights
  }

  /**
   * A step sounds when a foot lands on screen: each foot bone's height over
   * the character root bottoms out near its floor. That keeps the sound on the
   * animation at any pace and through the walk-run blend, whatever the clip.
   */
  function detectFootfalls(speed, dt, now) {
    if (!feet || feet.model !== model) {
      feet = { model, sides: ['l', 'r'].map((side) => ({ side, bone: model.getObjectByName('foot_' + side), y: null, dy: 0, floor: Infinity, at: -Infinity })) }
    }
    visual.updateMatrixWorld(true)
    for (const foot of feet.sides) {
      if (!foot.bone) continue
      foot.bone.getWorldPosition(footAt)
      const y = footAt.y - visual.position.y
      // The floor drops at once and creeps back up, so it follows the clip.
      foot.floor = Math.min(y, foot.floor + dt * 0.05)
      if (foot.y !== null) {
        const dy = y - foot.y
        if (foot.dy < 0 && dy >= 0 && y < foot.floor + 0.05 && speed > 0.3 && now - foot.at > 0.18) {
          foot.at = now
          bus.emit('footfall', { foot: foot.side, speed })
        }
        foot.dy = dy
      }
      foot.y = y
    }
  }

  return {
    model: visual,
    stats,
    refreshGroundSurfaces,
    // The visual rig lives outside the interpolated group. Keep a planted
    // rider with the deck when restoring the scene for a pause or remount.
    restoreBoardContact() {
      const board = player.vehicle
      if (!stats.boardMounted || board?.kind !== 'skateboard' || player.skateLanding) return
      visual.position.x = board.mesh.position.x
      visual.position.z = board.mesh.position.z
      if (player.skatePose?.carve != null) visual.quaternion.copy(player.group.quaternion)
    },
    async setQuality(nextTier) {
      const version = ++qualityVersion, nextLow = !residentDetails(nextTier)
      if (disposed || nextLow === low) return stats
      const template = await loadCharacterTemplate(nextLow)
      if (disposed || version !== qualityVersion) return stats
      const next = createRig(template, nextLow, currentLook)
      const previousAction = actions.get(current), action = next.actions.get(current) || next.actions.get('idle')
      const phase = previousAction ? previousAction.time / Math.max(.001, previousAction.getClip().duration) : 0
      action.reset().play(); action.time = phase * action.getClip().duration
      if (previousAction) action.setEffectiveTimeScale(previousAction.getEffectiveTimeScale())
      next.mixer.update(0)
      next.model.scale.copy(model.scale)
      visual.add(next.model); visual.remove(model)
      mixer.stopAllAction(); mixer.uncacheRoot(model)
      loftPose.dispose()
      dressed.dispose()
      for (const material of ownedMaterials) material.dispose()
      for (const skeleton of ownedSkeletons) skeleton.dispose()
      ;({ model, dressed, boardPose, loftPose, locomotion, ownedMaterials, ownedSkeletons, meshCount, triangleCount, mixer, actions, spine } = next)
      spineApplied = false
      low = nextLow
      Object.assign(stats, { lod: low ? 'low' : 'standard', meshes: meshCount, triangles: triangleCount })
      return stats
    },
    /** Changes what Raf is wearing (a look from data/looks.json); returns the pieces worn. */
    setLook(next) {
      currentLook = next
      dressed.dispose()
      dressed = applyPlayerLook(model, currentLook, data.looks)
      stats.look = lookKey(normalizeLook(currentLook, data.looks))
      return dressed.pieces
    },
    playPunch() { interactionTime = .58; select('jab', .07)?.setEffectiveTimeScale(1.2) },
    playInteraction() {
      interactionTime = 0.55
      select('interact', 0.12)?.setEffectiveTimeScale(1.8)
    },
    update(dt, state, reducedMotion = false, camera = null) {
      if (!Number.isFinite(dt) || dt < 0) return
      if (dt === 0) return updateLensVisibility(state.mode, camera)
      const p = state.player
      const vehicle = state.mode === 'vehicle' ? player.vehicle : null
      const move = state.mode === 'foot' && !state.interior ? p.traversal : null
      const car = vehicle && !vehicle.riderVisible
      const skating = vehicle?.kind === 'skateboard'
      const bar = vehicle?.kind === 'scooter' && vehicle.mesh.userData.bar
      const roll = move?.roll > 0 && exitRollPose(move.roll, reducedMotion)
      model.rotation.x = roll?.angle || 0
      model.position.set(0, roll?.lift || 0, roll?.shift || 0)
      model.rotation.y = skating ? Math.PI / 2 : 0
      const seat = car && vehicle.mesh.userData.driverSeat
      // Both drive clips put the head at (0, 1.209, -.245). Keep the shoes
      // above the chassis and leave clearance for Raf's cap in low coupes.
      if (player.handoff && (!seat || player.handoff.ride !== vehicle || state.interior || reducedMotion || !player.handoff.update(state.time))) {
        player.handoff.dispose()
        player.handoff = null
      }
      const boarding = player.handoff && state.time < player.handoff.controlsAt
      const seatedScale = seat ? driverScale(seat) : car ? .89 : 1
      if (seat) model.scale.setScalar(seatedScale)
      else model.scale.lerp(scaleTarget.setScalar(seatedScale), 1 - Math.exp(-18 * dt))
      if (state.mode !== previousMode) {
        // The controller mounts immediately. Start at the tucked part of
        // the entry clip so the standing figure never crosses a roof or bed.
        transition = { time: 0, duration: seat ? .2 : car ? .42 : .32, from: seat || inCabin ? null : visual.position.clone() }
        if (boarding || roll) {
          interactionTime = 0
          transition = null
        } else if (seat) {
          interactionTime = 0
          mixer.stopAllAction()
          current = null
          const enter = select('enter')
          const duration = enter.getClip().duration
          enter.time = duration * .8
          enter.setEffectiveTimeScale(duration * .2 / transition.duration)
        } else if (bar || skating) {
          // The car entry clip shifts the hips sideways into a seat.
          // Let the board pose plant both shoes over the trucks instead.
          select('idle', .08)
        } else select(vehicle ? 'enter' : 'exit', .08)?.setEffectiveTimeScale(2.8)
        previousMode = state.mode
      }
      inCabin = !!seat
      if (seat) {
        // The mesh already includes render interpolation. Use its complete
        // transform so the driver stays in the cab through turns and ramps.
        rotation.copy(vehicle.mesh.quaternion)
        target.set(seat.x, seat.y - 1.209 * seatedScale, seat.z + .245 * seatedScale)
        const body = vehicle.mesh.userData.bodyMatrix
        if (body) target.applyMatrix4(body)
        target.applyQuaternion(rotation).add(vehicle.mesh.position)
        if (body) rotation.multiply(cabinTilt.setFromRotationMatrix(body))
        if (boarding) player.handoff.board(state.time, model, target, rotation, select)
      } else if (car) {
        const width = vehicle.mesh.userData.width || 1.8
        const length = vehicle.mesh.userData.length || 4.1
        const x = width * 0.21, z = -length * 0.05
        const position = vehicle.mesh.position || vehicle
        const yaw = vehicle.mesh.rotation?.y ?? vehicle.yaw
        target.set(position.x + x * Math.cos(yaw) + z * Math.sin(yaw), (position.y || 0) + 0.02,
          position.z - x * Math.sin(yaw) + z * Math.cos(yaw))
        turn.set(0, yaw, 0)
        rotation.setFromEuler(turn)
      } else if (bar) {
        // The same interpolated frame carries the ring motors, shoes and
        // grips through a bank. The scooter pivots at the contact patch.
        rotation.copy(vehicle.mesh.quaternion)
        target.set(0, vehicle.riderHeight, 0).applyQuaternion(rotation).add(vehicle.mesh.position)
      } else if (vehicle) {
        target.copy(player.group.position)
        if (skating) {
          // Remounts can interpolate the rider from the dismount point
          // while the deck is already stationary. Only a spill should
          // slide the deck sideways from under the rider.
          if (!player.skateLanding) {
            target.x = vehicle.mesh.position.x
            target.z = vehicle.mesh.position.z
          }
          target.y += .022 + Math.max(0, (player.skatePose?.riderHop || 0) - (player.skatePose?.boardHop || 0))
        }
        rotation.copy(player.group.quaternion)
      } else {
        // Once above street level the controller already owns the floor. A
        // ray near a ledge must never lift the hanging actor onto the roof.
        const height = move && (!move.grounded || move.surface || move.stair) ? 0 : surfaceOffset(p, state.interior)
        groundOffset += (height - groundOffset) * (1 - Math.exp(-18 * dt))
        stats.groundOffset = groundOffset
        target.set(p.x, (move?.stair?.height ?? p.y ?? 0) + groundOffset, p.z)
        // Lean into turns and tip forward when accelerating (locomotion-core).
        if (move?.stair) turn.set(0, p.yaw, 0, 'YXZ')
        else turn.set(p.pitch || 0, p.yaw, -(p.lean || 0), 'YXZ')
        rotation.setFromEuler(turn)
      }
      if (transition) {
        transition.time += dt
        const fraction = Math.min(1, transition.time / transition.duration)
        const blend = fraction * fraction * (3 - 2 * fraction)
        if (transition.from) visual.position.lerpVectors(transition.from, target, blend)
        else visual.position.copy(target)
        if (fraction === 1) transition = null
      } else visual.position.copy(target)
      stats.boardMounted = skating && !transition
      // The deck and group already share the same interpolated heading.
      // A second turn lag here would slide both shoes across the trucks.
      const riding = stats.boardMounted && player.skatePose?.carve != null
      if (seat || bar || riding) visual.quaternion.copy(rotation)
      else visual.quaternion.slerp(rotation, 1 - Math.exp(-18 * dt))
      interactionTime = Math.max(0, interactionTime - dt)
      const dance = reducedMotion ? null : state.danceBeat
      const walking = !transition && interactionTime === 0 && !car && !vehicle
      jump.phase = gaitPhase
      jump.speed = Math.abs(p.speed || 0)
      jump.reduced = reducedMotion
      const pose = roll || traversalPose(walking ? move : null, p.y, jump)
      let support = 0
      if (!boarding && !transition && interactionTime === 0) {
        if (car) select('drive')
        else if (vehicle) select('idle')
        else {
          const weights = updateGait(dance != null ? .85 : jump.speed, dt, pose ? pose.plant ?? 1 : 0)
          if (!pose && !move?.stair) {
            support = gaitIn * (weights.run + (weights.sprint || 0))
            visual.position.y += gaitIn * gaitSoleOffset(weights)
          }
        }
      }
      updateLensVisibility(state.mode, camera)
      // Take last frame's layers off before the clip steps: three.js rewrites a
      // bone only when its animated value changes, and the board idle holds the
      // spine still, so a lean added every frame used to stack up while
      // carving until the skater folded over.
      if (spine && spineApplied) spine.quaternion.copy(spineRest)
      spineApplied = false
      boardPose.restore()
      loftPose.restore()
      locomotion.gaitPose.restore()
      mixer.update(dt)
      if (support > 0) locomotion.gaitPose.plant(gaitPhase, locomotion.distance, support, target.y)
      if (boarding) player.handoff.reach(state.time, model, visual)
      if (walking && !reducedMotion && (!move || move.phase === 'ground' || move.phase === 'air')) {
        const blend = gaitIn * (1 - (pose?.plant ?? 0))
        const idleTime = pose || move?.stair || dance != null ? null : state.time
        locomotion.gaitPose.update(gaitPhase, jump.speed, p.stride || 0, blend, idleTime)
      }
      // Aim the shoes with the rendered heading, which trails the controller
      // briefly through turns. Keep the stair contact during a landing bend.
      const step = walking && move?.stair && stairPose(move.stair, turn.setFromQuaternion(visual.quaternion, 'YXZ').y,
        jump.speed, reducedMotion, gaitPhase)
      if (step && !pose) loftPose.update(step, false)
      if (walking && !pose) detectFootfalls(Math.abs(p.speed || 0), dt, state.time || 0)
      else feet = null
      if (pose) {
        // The leg solver blends from a clip whose pelvis is already lowered.
        // Cancel that drop on the unplanted fraction during landing recovery
        // so the soles stay on the pavement while the knees absorb the weight.
        if (step && !roll) {
          pose.drop += step.drop * (1 - pose.drop / .24)
          pose.plant = 1
          for (let i = 0; i < 2; i++) {
            pose.feet[i][0] = step.feet[i][0]
            pose.feet[i][1] = step.feet[i][1]
          }
        } else if (!roll && move.phase === 'ground' && pose.plant > 0) {
          pose.feet[0][1] = pose.feet[1][1] = pose.drop * (1 - pose.plant) / pose.plant
        }
        loftPose.update(pose, move.phase === 'drift')
        stats.animation = roll ? 'roll' : move.phase === 'ground' ? 'land' : move.phase
      }
      if (skating) {
        // Ease the look over the leading shoulder in and out. A crouch
        // should never snap the head sideways in a single frame.
        stance.deck = riding ? vehicle.mesh : null
        stance.switched = player.skate?.switch
        stance.reduced = reducedMotion
        const facing = riding ? THREE.MathUtils.smoothstep(jump.speed, 0, 3.5) * (stance.switched ? -1 : 1) : 0
        stance.facing += THREE.MathUtils.clamp(facing - stance.facing, -7 * dt, 7 * dt)
        boardPose.update(player.skatePose || {}, jump.speed, stance)
      } else {
        stance.facing = 0
        stance.deck = null
      }
      if (bar) loftPose.update(scooterPose(vehicle), false)
      // Small upper-body anticipation makes stationary turns legible while
      // respecting the authored lower-body locomotion and collision heading.
      const yawDelta = Math.atan2(Math.sin(p.yaw - previousYaw), Math.cos(p.yaw - previousYaw))
      if (spine && !car && !bar && !riding) {
        spineRest.copy(spine.quaternion)
        spineApplied = true
        if (dance != null) {
          spine.rotation.x += .12 + .1 * Math.sin(2 * dance)
          spine.rotation.y += .28 * Math.sin(dance)
          spine.rotation.z += .14 * Math.cos(dance)
          stats.animation = 'dance'
        }
        spine.rotation.z += Math.max(-0.07, Math.min(0.07, -yawDelta * 0.16))
      }
      previousYaw = p.yaw
    },
    dispose() {
      disposed = true; qualityVersion++
      player.handoff?.dispose()
      player.handoff = null
      mixer.stopAllAction()
      mixer.uncacheRoot(model)
      visual.removeFromParent()
      loftPose.dispose()
      dressed.dispose()
      for (const material of ownedMaterials) material.dispose()
      for (const skeleton of ownedSkeletons) skeleton.dispose()
      player.ped.visible = true
      delete player.ped.userData.presentationReplaced
    },
  }
}
