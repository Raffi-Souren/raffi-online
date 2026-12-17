/** A stopped traffic car can change hands. The ride is already claimed on
 * the first input frame. All other actors in this beat are presentational. */
import * as THREE from 'three'
import { actorCollisionBodies } from './actor-collisions.js'
import { moveCircle, resolveCircle, slideCircle } from './physics.js'
import { createKnockdownPose } from './knockdown-pose.js'
import { knockdownPose, KNOCKDOWN } from '../game/knockdown-core.js'
import { driverAppearance } from '../gen/traffic-cabins.js'
import { driverScale } from '../gen/vehicle-kit.js'
import { swingDriverDoor } from '../gen/vehicles.js'
import { ROAD_Y } from '../gen/roads.js'
import { loadPopulationTemplate } from './population.js'
import { createResidentRig, disposeResidentRig } from './near-characters.js'

const up = new THREE.Vector3(0, 1, 0)
const ease = THREE.MathUtils.smoothstep
const lerp = THREE.MathUtils.lerp
const swing = 1.46
const canLeave = ride => ride?.traffic && !ride.automatic && !ride.occupied && Math.abs(ride.speed) < .55 && ride.mesh?.userData.driverSeat
const templates = new Map()

// Warm the existing neighbourhood asset on approach. A slow or failed load
// must never stall E or attach a driver to a car the player already left.
export function prepareDriver(ride) {
  if (!ride?.traffic || ride.automatic || ride.occupied) return
  const { id } = driverAppearance(ride.driverLook)
  if (!templates.has(id)) {
    const entry = {}
    templates.set(id, entry)
    entry.ready = loadPopulationTemplate(id, 'near').then(template => { entry.template = template }).catch(() => {})
  }
  return templates.get(id).ready
}

function plan(ride, p, world) {
  const { width, length, driverSeat: seat } = ride.mesh.userData
  const c = Math.cos(ride.yaw), s = Math.sin(ride.yaw)
  const point = (x, z) => {
    const at = new THREE.Vector3(ride.x + c * x + s * z, 0, ride.z - s * x + c * z)
    at.y = Math.max(ROAD_Y, resolveCircle(world, at.x, at.z, .01).y)
    return at
  }
  const side = width / 2 + .39
  const bodies = actorCollisionBodies(ride.mesh.parent.children, ride.x, ride.z, ride.mesh, 12)
  const landing = point(side + .76, seat.z - .95)
  // Leave room for the shoulder, then the full length of the body as the
  // driver catches their balance. Never extract through a wall or parked car.
  const clear = (a, b, r) => !moveCircle(world, a.x, a.z, b.x - a.x, b.z - a.z, r, bodies).hit
  if (!clear(point(side, seat.z), landing, .43) || !clear(landing, point(side + 1.6, seat.z - 1.76), .44)) return
  const feet = new THREE.Vector3(p.x, Math.max(ROAD_Y, p.y || 0), p.z)
  // Stand beside the latch while the door swings past, then step forward.
  const door = point(side, seat.z - .58)
  const reach = point(side, seat.z + .18)
  const pull = point(side + .26, seat.z + Math.min(.3, seat.cabFront - seat.z - .74))
  // Check the swept panel as well as both people. A bollard by the
  // front fender can miss the landing entirely and still block the hinge.
  const panel = ride.mesh.userData.driverDoor
  if (panel) {
    const { pivot: hinge, span } = panel
    const post = point(hinge.x, hinge.z)
    for (let i = 1; i <= 4; i++) {
      const angle = swing * i / 4
      if (!clear(post, point(hinge.x + span * Math.sin(angle), hinge.z - span * Math.cos(angle)), .24)) return
    }
  }
  if (!clear(door, reach, .32) || !clear(reach, pull, .32)) return
  const route = [feet]
  // A passenger-side approach goes around the nearest bumper.
  const localX = c * (p.x - ride.x) - s * (p.z - ride.z)
  const localZ = s * (p.x - ride.x) + c * (p.z - ride.z)
  if (localX < side - .08) {
    const end = (length / 2 + .46) * (localZ >= 0 ? 1 : -1)
    if (localX < 0 && Math.abs(localZ) < length / 2 + .32) route.push(point(-side, end))
    route.push(point(side, end))
  }
  route.push(door)
  let distance = 0
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1], b = route[i]
    if (!clear(a, b, .32)) return
    distance += a.distanceTo(b)
  }
  const approach = distance / 4.7
  const path = new THREE.CurvePath()
  for (let i = 1; i < route.length; i++) path.add(new THREE.LineCurve3(route[i - 1], route[i]))
  return { door, path, approach, landing, reach, pull, outside: point(side + .15, seat.z - .46) }
}

function groundFrame(origin, yaw, hip) {
  return { origin, hip, up, forward: new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)), right: new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)) }
}

export function beginDriverHandoff(ride, p, world, now) {
  if (!canLeave(ride) || !ride.mesh.parent || !ride.mesh.visible) return null
  const identity = driverAppearance(ride.driverLook)
  const template = templates.get(identity.id)?.template
  if (!template) return null
  const route = plan(ride, p, world)
  if (!route) return null
  const rig = createResidentRig(template, identity, 'near')
  const { model, actions, mixer } = rig
  const scene = ride.mesh.parent
  model.name = 'leaving-driver:' + identity.id
  scene.add(model)
  const fallPose = createKnockdownPose(model)
  const knock = { start: 0, side: 1 }
  const { driverSeat: seat } = ride.mesh.userData
  const yaw = ride.yaw, towardDoor = yaw - Math.PI / 2, falling = yaw - .79
  const start = now + route.approach
  const corner = new THREE.Vector3(ride.x, ride.y || 0, ride.z)
  const scale = driverScale(seat)
  for (const name of ['drive', 'exit', 'idle', 'run']) actions.get(name).play()
  function sample(name, phase, weight) {
    const action = actions.get(name)
    action.time = phase * action.getClip().duration
    action.setEffectiveWeight(weight)
  }
  // Measure this particular resident in the two source clips. The driver's
  // seat anchor is the head, while the recovery solver turns about the hips.
  function measure(name, joint) {
    for (const [key, action] of actions) action.setEffectiveWeight(key === name ? 1 : 0)
    mixer.update(0)
    return model.getObjectByName(joint).getWorldPosition(new THREE.Vector3())
  }
  const hip = measure('idle', 'pelvis').y
  const head = measure('drive', 'head')
  const seated = new THREE.Vector3(seat.x, seat.y, seat.z).addScaledVector(head, -scale).applyAxisAngle(up, yaw).add(corner)
  const elbow = model.getObjectByName('lowerarm_l'), shoulder = model.getObjectByName('upperarm_l')
  const jog = route.landing.clone()
  let last = 0, rate = 0, stride = 0, playerPose = null, heroModel = null
  const initialYaw = p.yaw
  const jogYaw = yaw + 2.3
  const controlsAt = start + .8
  // The clips were authored on level ground. Bring each foot over the
  // raised sill in turn, keeping the torso tucked under the roof.
  function clearSill(pose, origin, angle, forward, left, right) {
    const frame = groundFrame(origin, angle, 1)
    const foot = lift => [forward, .04 + lift * Math.max(0, .41 - origin.y)]
    pose.update({ plant: Math.max(left, right), grip: 0, arch: 0, nod: 0,
      feet: [foot(left), foot(right)] }, frame)
  }

  function updateDriver(t) {
    swingDriverDoor(ride.mesh, swing * ease(t, -.08, .11) * (1 - ease(t, .71, .93)))
    fallPose.restore()
    const release = ease(t, .04, .22), out = ease(t, .1, .5)
    const stand = ease(t, .32, .56)
    const running = ease(t, 1.49, 1.75)
    model.scale.setScalar(lerp(scale, 1, out))
    model.position.lerpVectors(seated, route.outside, out).lerp(route.landing, ease(t, .49, .86))
    model.rotation.set(0, lerp(yaw, falling, out), 0)
    if (t > 1.49) {
      const dt = t - Math.max(1.49, last)
      const obstacles = actorCollisionBodies(scene.children, jog.x, jog.z, null, 8)
      const step = 3.2 * running * dt
      const safe = slideCircle(world, jog.x, jog.z, Math.sin(jogYaw) * step, Math.cos(jogYaw) * step, .36, obstacles)
      const moved = Math.hypot(safe.x - jog.x, safe.z - jog.z)
      if (dt > 0) rate = Math.min(1, moved / (dt * 2.7))
      stride += moved / 3
      jog.set(safe.x, Math.max(ROAD_Y, safe.y), safe.z)
      model.position.copy(jog)
      model.rotation.y = lerp(falling, jogYaw, ease(t, 1.49, 1.86))
      // Dissolve only after the run. Shared source materials are untouched.
      if (t > 4.1) for (const mat of rig.materials) {
        mat.transparent = true
        mat.opacity = 1 - ease(t, 4.1, 4.55)
      }
    }
    last = t
    sample('drive', 0, 1 - release)
    sample('exit', ease(t, .06, .52) * .98, release - stand)
    sample('idle', 0, stand - running * rate)
    sample('run', stride % 1, running * rate)
    mixer.update(0)
    if (t > .12 && t < .48) {
      const lift = phase => ease(phase, .12, .20) * (1 - ease(phase, .31, .425))
      clearSill(fallPose, model.position, model.rotation.y, .28 * (1 - out), lift(t), lift(t - .055))
    }
    if (t >= .5 && t < 1.55) {
      const { land, down, rise } = KNOCKDOWN
      const phase = t < .87 ? land * (t - .5) / .37 : t < .96
        ? land + down * (t - .87) / .09 : land + down + rise * (t - .96) / .59
      const pose = knockdownPose(knock, phase)
      const frame = groundFrame(model.position.clone(), falling, hip)
      const turn = new THREE.Quaternion().setFromAxisAngle(frame.right, -pose.tilt)
      model.quaternion.premultiply(turn)
      model.position.y += hip * pose.hip
      model.position.sub(up.clone().applyQuaternion(turn).multiplyScalar(hip))
      fallPose.update(pose, frame)
    }
  }

  // The exchange may begin on a frame with no elapsed simulation time.
  updateDriver(-route.approach)
  return {
    ride, controlsAt, model,
    update(time) {
      const t = time - start
      playerPose?.restore()
      if (t >= 4.55 || time < now || !ride.mesh.parent || !ride.mesh.visible) return false
      if (t < 1.49) {
        // A vehicle can enter a previously clear landing during the reach.
        // Release the presentation in that case. The player keeps the car.
        const { x, z } = route.landing
        const bodies = actorCollisionBodies(scene.children, x, z, ride.mesh, 6)
        if (resolveCircle(world, x, z, .43, 1, bodies).hit) return false
      }
      updateDriver(t)
      return true
    },
    // The reach and the driver's arm share a world-space target. Tuck the
    // knees with the authored entry clip before crossing the door sill.
    board(time, playerModel, target, rotation, select) {
      const t = time - start
      const enter = ease(t, .43, .8)
      const slide = ease(t, .54, .8)
      const approach = t < 0 ? route.path.getPoint((time - now) / route.approach) : route.door
      const standing = approach.clone().lerp(route.reach, ease(t, 0, .16)).lerp(route.pull, ease(t, .14, .44))
      standing.y += .04 * ease(t, -.08, .03)
      target.lerpVectors(standing, target, slide)
      const turn = new THREE.Quaternion().setFromAxisAngle(up, towardDoor)
      if (t < 0) {
        const line = route.path.getTangent((time - now) / route.approach)
        turn.setFromAxisAngle(up, Math.atan2(line.x, line.z)).slerp(new THREE.Quaternion().setFromAxisAngle(up, towardDoor), ease(t, -.15, 0))
        turn.slerp(new THREE.Quaternion().setFromAxisAngle(up, initialYaw), 1 - ease(time - now, 0, .12))
      }
      rotation.slerp(turn, 1 - enter)
      playerModel.scale.setScalar(lerp(1, scale, enter))
      const clip = t < -.06 ? 'run' : t < .43 ? 'interact' : 'enter'
      const action = select(clip, .07)
      action.time = action.getClip().duration * (clip === 'run' ? ((time - now) * 1.6) % 1 : clip === 'interact' ? .55 * ease(t, -.06, .31) : .98 * enter)
      action.setEffectiveTimeScale(0)
    },
    reach(time, playerModel, visual) {
      const t = time - start
      const grip = ease(t, -.03, .16) * (1 - ease(t, .36, .49))
      const stepping = t >= .5 && t < .8
      if (!grip && !stepping) return
      if (heroModel !== playerModel) { heroModel = playerModel; playerPose = createKnockdownPose(playerModel) }
      visual.updateMatrixWorld(true)
      if (stepping) {
        const lift = phase => ease(phase, .51, .60) * (1 - ease(phase, .69, .78))
        const angle = lerp(towardDoor, yaw, ease(t, .43, .8))
        clearSill(playerPose, visual.position, angle, .09 + .25 * ease(t, .5, .8), lift(t - .02), lift(t + .01))
        return
      }
      const contact = elbow.getWorldPosition(new THREE.Vector3()).lerp(shoulder.getWorldPosition(new THREE.Vector3()), .68)
      const frame = groundFrame(visual.position, towardDoor, 1)
      const delta = contact.sub(frame.origin)
      const hold = [delta.dot(frame.right), delta.y, delta.dot(frame.forward)]
      playerPose.update({ grip, plant: 0, arch: -.42 * grip, nod: -.14 * grip, feet: [[0, 0], [0, 0]],
        hands: [hold, [.25, 1, .16]] }, frame)
    },
    dispose() {
      swingDriverDoor(ride.mesh, 0)
      playerPose?.restore()
      disposeResidentRig(rig)
    },
  }
}
