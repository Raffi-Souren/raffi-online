/**
 * BLACKOUT — Bedford Street, outside B-Side. The street uses the fixed clock.
 * At the decks only the poses and the lights follow the music. Neither the
 * camera nor the sound clock ever moves a collision body.
 */
import * as THREE from 'three'
import { data, state } from '../engine/state.js'
import { loopBeat, loopParts, stopLoop } from '../engine/audio.js'
import { cam } from '../engine/camera.js'
import { makePed } from '../gen/peds.js'
import { makeVehicle } from '../gen/vehicles.js'
import { BOOTH, PARTY_BARS, afterPartyNear, floorSpot, partyResult } from './block-party-core.js'
import { partyScene } from './block-party-scene.js'
import { flippedSides } from './dig.js'
import { postRegular, regularSpot } from './regulars.js'
import { closeSetTime, openSetTime } from './set-time.js'
import { SONG } from './set-time-song.js'

let deps
let party = null
let recurring = false
let playing = false

export function initParty(options) { deps = options }
export const partyHeld = () => !!party?.full
export const isPartySet = () => playing
export const partySnapshot = () => ({
  held: partyHeld(), open: playing, recurring,
  dancers: party?.dancers || 0, friends: party?.friends.length || 0,
  regulars: party?.regulars.length || 0, rides: party?.rides.length || 0,
})

function invite(ped, index) {
  const spot = floorSpot(index, !party.full)
  ped.position.set(spot.x, spot.y, spot.z)
  ped.rotation.y = spot.yaw
  ped.userData.animationState = 'idle'
  ped.userData.carriedItem = null
  ped.userData.clubPose = { index, role: 'dance', step: 0, energy: 0, cheer: false }
  // Some guests only nod along. Others move on every beat.
  party.guests.push({ ped, yaw: spot.yaw, strength: [.6, .95, .76, .88, .65, 1][index % 6] })
}

// The bus and truck are street actors. The traffic and player collision systems
// see both as parked vehicles, but neither can be driven away during the set.
function closeStreet() {
  for (const [id, side] of [['bus', -1], ['delivery-truck', 1]]) {
    const mesh = makeVehicle(data.vehicles, id, 'bedford-' + id, deps.materials.actor, deps.atlas, data.blocks.vertexLighting)
    mesh.name = side < 0 ? 'Mr. Okafor’s bus' : 'Luis’s truck'
    mesh.position.set(BOOTH.x + side * 9, .02, 102)
    mesh.rotation.y = side < 0 ? .18 : Math.PI + .23
    mesh.castShadow = false
    deps.scene.add(mesh)
    party.rides.push(mesh)
  }
}

function gather(full) {
  const lighting = data.blocks.vertexLighting
  const dancers = full ? 14 : 6
  party = {
    full, dancers, friends: [], regulars: [], rides: [], guests: [],
    scene: partyScene(deps, lighting, full),
    camera: new THREE.PerspectiveCamera(50, 1, .1, 360),
  }
  // These neighbours fill the sidewalk on return visits too. No extra models.
  for (let i = 0; i < dancers; i++) {
    const arch = ['raver', 'commuter', 'tailgater', 'jogger'][i % 4]
    const id = 'bedford-' + i
    const ped = makePed(data.npcs, arch, id, deps.materials.actor, deps.atlas, lighting)
    ped.castShadow = false
    // Like the regulars, step clear of cars and flinch on contact. The street
    // simulation does not own these people and cannot run a fight for them.
    Object.assign(ped.userData, {
      npcId: id, storyCharacter: id, appearanceSeed: id, animationSpeed: 0, activityRole: 'regular',
    })
    deps.scene.add(ped)
    invite(ped, full ? i + 10 : i)
  }
  if (full) {
    closeStreet()
    // Take the actual five regulars off their posts. They can still talk to you.
    for (const id of ['otis', 'bea', 'lorna', 'winston', 'lonnie']) {
      const index = party.regulars.length + 5
      postRegular(id, { ...floorSpot(index), fixed: true })
      const spot = regularSpot(id)
      if (!spot) continue
      party.regulars.push(id)
      invite(spot.ped, index)
    }
  }
}

export function openParty() {
  if (partyHeld()) return
  dismiss()
  gather(true)
}

/** The five relay operators themselves, with the same clothes and faces. */
export function partyPeople(cast) {
  if (!partyHeld() || party.friends.length) return
  for (const { ped } of cast) {
    invite(ped, party.friends.length)
    party.friends.push(ped)
  }
}

function dismiss() {
  if (!party) return
  PARTY_STATION.close()
  for (const { ped } of party.guests) delete ped.userData.clubPose
  for (const id of party.regulars) postRegular(id)
  for (const { ped } of party.guests.slice(0, party.dancers)) remove(ped)
  for (const mesh of [...party.rides, ...party.friends]) remove(mesh)
  party.scene.dispose()
  party = null
}

function remove(mesh) {
  mesh.removeFromParent()
  mesh.geometry.dispose()
}

function liftNeedle() {
  if (loopParts()?.some(id => String(id).startsWith('night:'))) stopLoop(.3)
}

export function endParty(won) {
  if (partyHeld()) liftNeedle()
  dismiss()
  if (won) recurring = true
}

export function resetParty(completed) {
  endParty(false)
  recurring = completed
}

function dance(beat, energy, cheer) {
  if (cam.reducedMotion) { beat = 0; energy = .24; cheer = false }
  party.scene.pulse(energy * (.65 + .35 * Math.cos(beat * Math.PI * 2)))
  for (const { ped, yaw, strength } of party.guests) {
    const { clubPose, instancePose, instanceBody } = ped.userData
    const i = clubPose.index
    const step = beat * Math.PI * (i % 5 ? 1 : .5) + (i % 2) * Math.PI + .45 * Math.sin(i * 7)
    const sway = Math.sin(step) * energy * strength
    clubPose.step = step
    clubPose.energy = energy * strength
    clubPose.cheer = cheer
    ped.rotation.y = yaw + .1 * sway
    // The merged actor proxy also dances while a resident rig is loading.
    instancePose[0] = sway * .2
    instancePose[1] = -instancePose[0]
    instancePose[2] = cheer ? -2 : -.42 + .45 * sway
    instancePose[3] = cheer && i % 3 ? -2.1 : -.55 - .49 * sway
    instanceBody[0] = .028 * Math.cos(2 * step) * clubPose.energy
    instanceBody[1] = .13 * sway
  }
}

export function stepParty() {
  if (!deps || playing) return
  if (!partyHeld() && recurring) {
    const here = !state.interior && !state.mission.active && state.grade.current === 'night' && afterPartyNear(state.player, !!party)
    if (here && !party) gather(false)
    if (!here && party) dismiss()
  }
  if (!party || !afterPartyNear(state.player, true)) return
  // Half-time gestures last longer than one bar. Don't snap the hands
  // back to their starting pose when the radio counts around to beat one.
  const beat = party.full && state.radio.blackout ? loopBeat()
    : state.radio.on ? state.radio.bar * 4 + state.radio.beat + state.radio.beatPhase : state.time * SONG.bpm / 60
  dance(beat, .52, false)
}

/** Frame the faces above the lanes. Stay on this side of the storefront. */
export function partyView(frame, aspect) {
  if (!party) return null
  dance(frame.beat, frame.energy, frame.cheer)
  const camera = party.camera
  camera.aspect = aspect
  camera.fov = aspect < 1 ? 71 : 50
  camera.position.set(BOOTH.x, 3.02, BOOTH.z + (aspect < 1 ? 1.36 : .25))
  camera.lookAt(BOOTH.x, aspect < 1 ? -.86 : .16, 106)
  camera.updateProjectionMatrix()
  return camera
}

function play(done) {
  if (!party || playing) return done(null)
  if (party.full) liftNeedle()
  playing = openSetTime({
    street: true, venue: 'BEDFORD ST', bars: PARTY_BARS, sides: flippedSides(),
    onEnd(summary) {
      playing = false
      done(partyResult(summary))
    },
  })
  if (!playing) done(null)
}

// At closing time the door still takes you to the shop. Walk around to the
// street side of the table for a free set. No payout, checkpoint or job.
export function partyContext() {
  if (!party || party.full || playing || state.mode !== 'foot' || state.mission.active || state.interior) return null
  const x = BOOTH.x, z = BOOTH.z - 2.6, radius = 1.55
  if (Math.hypot(state.player.x - x, state.player.z - z) > radius) return null
  return { x, z, radius, kind: 'party-encore', key: 'E', label: 'DJ', prompt: 'DJ · BEDFORD ENCORE' }
}

export function playEncore() {
  if (partyContext()) play(() => {})
}

export const PARTY_STATION = {
  open(stop, done) { play(done) },
  close() {
    if (!playing) return
    playing = false
    closeSetTime()
  },
}
