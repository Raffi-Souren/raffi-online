import * as THREE from 'three'
import { data, state, bus } from '../engine/state.js'
import { cam } from '../engine/camera.js'
import { makePed } from '../gen/peds.js'
import { clubGuests, clubAction, BOOKINGS, settleBooking, readClubRecord } from './club-core.js'
import { flippedSides } from './dig.js'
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
    const appearanceId = ['ari', 'inez', 'kai', 'malik', 'noah', 'owen', 'rosa', 'sam'][i % 8]
    Object.assign(mesh.userData, {
      clubGuest: true, appearanceId, appearanceSeed: 'club-' + i, animationSpeed: 0,
      animationState: guest.role === 'talk' || guest.role === 'bar' ? 'talk' : 'idle',
      clubPose: { index: i, role: guest.role, step: 0, energy: 0, cheer: false },
    })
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
  // Each moving fan is a single segment batch. Avoid extra shadow passes.
  const lines = [], colors = []
  for (const s of [-1, 1]) {
    for (let i = 0; i < 13; i++) {
      lines.push(s * 8, 0, 0, s * (i - 10), 1.6 + .13 * i, 42)
      const color = new THREE.Color(i % 3 ? '#6fffcf' : '#f885a2')
      colors.push(...color.toArray(), ...color.multiplyScalar(.28).toArray())
    }
  }
  const fans = new THREE.BufferGeometry()
  fans.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3))
  fans.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  const beams = new THREE.LineSegments(fans, new THREE.LineBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }))
  beams.position.set(0, 3.6, -20.9)
  room.group.add(beams)
  // A soft contact patch per pair of shoes, all in a single draw.
  const disc = new THREE.CircleGeometry(1, 12)
  disc.rotateX(-Math.PI / 2)
  const shade = []
  for (let i = 0; i < disc.attributes.position.count; i++) shade.push(0, 0, 0, i ? 0 : .72)
  disc.setAttribute('color', new THREE.Float32BufferAttribute(shade, 4))
  const patches = new THREE.InstancedMesh(disc, new THREE.MeshBasicMaterial({
    transparent: true, vertexColors: true, depthWrite: false,
  }), guests.length)
  patches.frustumCulled = false
  room.group.add(patches)
  const booth = new THREE.PerspectiveCamera(50, 1, .1, 600)
  room.club = { guests, shafts, beams, patches, booth, pivot: new THREE.Object3D() }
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
    bookings: BOOKINGS, best, venue: 'THE CLUB', sides: flippedSides(),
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

// Cut to the other side of the decks. The band plays against the song
// clock while the street, quests, radio and player stay frozen.
export function boothView(room, frame, aspect) {
  updateClub(room, frame)
  const { booth } = room.club
  booth.aspect = aspect
  booth.fov = aspect < 1 ? 64 : 46
  booth.updateProjectionMatrix()
  booth.position.set(0, 2.35, -22.85)
  booth.lookAt(0, aspect < 1 ? -1 : -.34, -14)
  return booth
}

export function updateClub(room, frame = null) {
  if (!room?.club) return
  const { guests, shafts, beams, patches, pivot } = room.club
  if (state.player.speed > .2) danceUntil = 0
  beat = frame?.beat ?? (state.radio.beat + state.radio.beatPhase)
  const phase = cam.reducedMotion ? 0 : beat * Math.PI
  const cheer = frame?.cheer ?? (state.time < cheerUntil)
  const energy = cam.reducedMotion ? .28 : frame?.energy ?? (cheer ? 1 : .44)
  const tide = (1 + Math.cos(phase)) * .5
  beams.rotation.x = .035 + .05 * Math.sin(phase * .25)
  beams.material.opacity = .17 + energy * (.19 + .25 * tide)
  shafts.material.opacity = .52 + energy * (.56 + .66 * tide)
  pivot.rotation.set(0, -.35, 0)
  pivot.scale.set(.54, 1, .81)
  for (const [i, guest] of guests.entries()) {
    const { mesh, x, z, yaw, role } = guest
    const near = Math.max(0, 1.4 - Math.hypot(state.player.x - x, state.player.z - z))
    const step = phase * (i % 5 ? 1 : .5) + (i % 2) * Math.PI + .52 * Math.sin(i * 11)
    const sway = Math.sin(step), bounce = Math.cos(step * 2)
    const moving = role === 'dance'
    // Step toward the outside of the aisle to give the player space.
    mesh.position.x = x + (moving ? .14 * sway : 0) + (x && moving ? Math.sign(x) * near * .68 : 0)
    mesh.position.z = z
    mesh.rotation.y = yaw + .18 * sway
    if (frame && (moving || role === 'talk')) {
      // Bring friends up to the decks for a set. Rows are staggered so
      // shorter audience members have a sightline from the second row.
      const seat = i - 2, col = seat % 5, row = Math.floor(seat / 5)
      mesh.position.x = (col - 2) * (.84 + row * .072) + .19 * Math.cos(i * 7) + .32 * (row % 2) - .18 + .1 * sway
      mesh.position.z = -19.08 + row * .95 + Math.sin(i * 5) * .19
      mesh.rotation.y = Math.PI + Math.atan2(mesh.position.x, mesh.position.z + 23) + .16 * sway
    }
    pivot.position.set(mesh.position.x + .1, .069, mesh.position.z + .13)
    pivot.updateMatrix()
    patches.setMatrixAt(i, pivot.matrix)
    const dance = mesh.userData.clubPose
    dance.role = frame && role === 'talk' ? 'dance' : role
    dance.step = step
    dance.energy = energy
    dance.cheer = cheer && !cam.reducedMotion
    const { instancePose: pose, instanceBody: body } = mesh.userData
    pose[0] = moving ? .18 * sway : 0
    pose[1] = -pose[0]
    const lift = moving && dance.cheer ? 1.7 : .14 + (moving && i % 4 === 0 ? 1.6 * Math.max(0, sway) : 0)
    pose[2] = role === 'dj' ? -1.26 + .18 * sway : -lift - .32 * sway
    pose[3] = role === 'dj' ? -.95 - .2 * bounce : (dance.cheer && moving ? -1.85 : -.42) + .22 * sway
    body[0] = moving ? .021 * bounce : 0
    body[1] = .13 * bounce
  }
  patches.instanceMatrix.needsUpdate = true
  pivot.scale.setScalar(1)
  for (let i = 0; i < 6; i++) {
    const side = i % 2 ? 1 : -1
    pivot.position.set(5 * side, 7.22, -17 + Math.floor(i / 2) * 14)
    pivot.rotation.set(.22 * Math.cos(phase * .5 + i), 0, -side * (.36 + .33 * Math.sin(phase * .5 + i)))
    pivot.updateMatrix()
    shafts.setMatrixAt(i, pivot.matrix)
  }
  shafts.instanceMatrix.needsUpdate = true
}
