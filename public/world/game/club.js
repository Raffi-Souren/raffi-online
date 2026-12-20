import * as THREE from 'three'
import { data, state, bus } from '../engine/state.js'
import { cam } from '../engine/camera.js'
import { makePed } from '../gen/peds.js'
import { clubGuests, clubAction, BOOKINGS, settleBooking, readClubRecord } from './club-core.js'
import { openSetTime } from './set-time.js'
import { toast } from './hud.js'
import { earn } from './life.js'

const KEY = 'raffi-world:club:v1'
let best = {}
let unlocked = false
let danceUntil = 0, cheerUntil = 0, beat = 0
let previousView = null

// The shell is shared. Only the first visit pays to build the dancers.
function fillRoom(room, materials, atlas) {
  const guests = clubGuests().map((guest, i) => {
    const arch = ['raver', 'tailgater', 'raver', 'commuter'][i % 4]
    const mesh = makePed(data.npcs, arch, 'club-' + i, materials.actor, atlas, data.blocks.vertexLighting, { jacket: true })
    // These are indoor guests, not part of the outdoor pedestrian pool.
    mesh.name = 'club:' + guest.role
    mesh.userData.clubGuest = true
    mesh.position.set(guest.x, .05, guest.z)
    mesh.rotation.y = guest.yaw
    room.group.add(mesh)
    return { ...guest, mesh }
  })
  // One draw for six translucent shafts of light, fading toward the floor.
  const cone = new THREE.ConeGeometry(1.85, 6.6, 10, 1, true)
  cone.translate(0, -3.3, 0)
  const rgba = []
  for (let i = 0; i < cone.attributes.position.count; i++) {
    rgba.push(1, 1, 1, cone.attributes.position.getY(i) < -1 ? .005 : .16)
  }
  cone.setAttribute('color', new THREE.Float32BufferAttribute(rgba, 4))
  const shafts = new THREE.InstancedMesh(cone, new THREE.MeshBasicMaterial({
    transparent: true, vertexColors: true, blending: THREE.AdditiveBlending, depthWrite: false,
  }), 6)
  for (let i = 0; i < 6; i++) shafts.setColorAt(i, new THREE.Color(i % 2 ? '#fe668e' : '#4ae8fb'))
  shafts.frustumCulled = false
  room.group.add(shafts)
  room.club = { guests, shafts, pivot: new THREE.Object3D() }
}

export function enterClub(room, materials, atlas, cleared) {
  if (!room.club) fillRoom(room, materials, atlas)
  unlocked = cleared
  danceUntil = cheerUntil = beat = 0
  try { best = readClubRecord(localStorage.getItem(KEY)) } catch { /* session scores only */ }
  previousView = [cam.desiredYaw, cam.currentYaw, cam.manualFootLook, cam.desiredPitch, cam.pitch]
  cam.target.set(state.player.x, state.player.y, state.player.z)
  if (cam.modeId === 'chase' || cam.modeId === 'free') {
    cam.desiredYaw = cam.currentYaw = 0
    cam.desiredPitch = cam.pitch = .2
    cam.manualFootLook = false
  }
  if (!state.mission.active) toast(cleared ? 'THE CLUB · Dance on the floor or head straight to the booth' : 'THE CLUB · The dance floor is open', 4)
  updateClub(room)
}

export function leaveClub() {
  if (previousView) [cam.desiredYaw, cam.currentYaw, cam.manualFootLook, cam.desiredPitch, cam.pitch] = previousView
  previousView = null
  danceUntil = cheerUntil = 0
}

export function clubContext() {
  if (state.interior?.id !== 'club-floor') return null
  const action = clubAction(state.player, unlocked, state.mission.active || state.mode !== 'foot')
  if (!action) return null
  if (action.kind === 'club-dance' && danceUntil > state.time) {
    action.label = 'STOP'
    action.prompt = 'MOVE TO STOP'
  }
  return { ...action, key: 'E', x: state.player.x, z: state.player.z, radius: 1 }
}

export function playClub() {
  const action = clubContext()
  if (!action) return
  if (action.kind === 'club-dance') {
    if (danceUntil > state.time) danceUntil = 0
    else {
      danceUntil = state.time + 8
      cheerUntil = state.time + 3
      bus.emit('sfx', 'crowd-cheer')
    }
    return
  }
  if (!unlocked) return toast('Finish SET TIME to book your own sets.', 3)
  openSetTime({
    bookings: BOOKINGS, best, venue: 'THE CLUB',
    onEnd(summary, slot) {
      if (state.interior?.id !== 'club-floor' || !slot) return
      const result = settleBooking(slot, summary, best)
      if (!result) return toast('The booth is still yours. Try another cut.', 3)
      best = result.best
      try { localStorage.setItem(KEY, JSON.stringify(best)) } catch { /* keep the session score */ }
      const paid = earn(result.cash)
      cheerUntil = state.time + 6
      toast(slot.title + ' · +$' + paid + (result.record ? ' · NEW BEST' : '') + ' · SPIN AGAIN', 3)
    },
  })
}

/** Visual pose only. The player's feet and collision centre stay put. */
export function danceBeat() {
  return danceUntil > state.time && state.interior?.id === 'club-floor' ? beat * Math.PI : null
}

export function updateClub(room) {
  if (!room?.club) return
  const { guests, shafts, pivot } = room.club
  if (state.player.speed > .2) danceUntil = 0
  beat = state.radio.beat + state.radio.beatPhase
  const phase = cam.reducedMotion ? 0 : beat * Math.PI
  const cheer = state.time < cheerUntil
  for (const [i, guest] of guests.entries()) {
    const { mesh, x, z, yaw, role } = guest
    const near = Math.max(0, 1.4 - Math.hypot(state.player.x - x, state.player.z - z))
    const step = phase + i * .43
    const sway = Math.sin(step), bounce = Math.cos(step * 2)
    const moving = role === 'dance'
    // Step toward the outside of the aisle to give the player space.
    mesh.position.x = x + (moving ? .14 * sway : 0) + (x && moving ? Math.sign(x) * near * .68 : 0)
    mesh.rotation.y = yaw + .18 * sway
    const { instancePose: pose, instanceBody: body } = mesh.userData
    pose[0] = moving ? .18 * sway : 0
    pose[1] = -pose[0]
    const lift = moving && cheer ? 1.7 : .14 + (moving && i % 4 === 0 ? 1.6 * Math.max(0, sway) : 0)
    pose[2] = role === 'dj' ? -1.26 + .18 * sway : -lift - .32 * sway
    pose[3] = role === 'dj' ? -.95 - .2 * bounce : (cheer && moving ? -1.85 : -.42) + .22 * sway
    body[0] = moving ? .021 * bounce : 0
    body[1] = .13 * bounce
  }
  for (let i = 0; i < 6; i++) {
    const side = i % 2 ? 1 : -1
    pivot.position.set(5 * side, 7.22, -17 + Math.floor(i / 2) * 14)
    pivot.rotation.set(.22 * Math.cos(phase * .5 + i), 0, -side * (.36 + .33 * Math.sin(phase * .5 + i)))
    pivot.updateMatrix()
    shafts.setMatrixAt(i, pivot.matrix)
  }
  shafts.instanceMatrix.needsUpdate = true
}
