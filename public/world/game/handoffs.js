/**
 * The other end of a Deal Clock run (rules in handoffs-core.js). Somebody with
 * a name is out on the sidewalk at each address. They put a hand up when they
 * see you coming, the envelope really goes from the car to them, and slow
 * enough it ends in their hand; too fast and it ends on the pavement. They
 * remember which. courier-core.js scores the stop. This only shows it.
 */
import { bus, data, state } from '../engine/state.js'
import { createCharacterAccessory } from '../engine/character-accessories.js'
import { buildLobbySigns } from '../gen/lobby-paint.js'
import { aimFor, answer, ANSWER, hail, letGo, toss, tossAt, wave, windowOf } from './handoffs-core.js'
import { noteRegular, regularSpot } from './regulars.js'

/** An envelope nobody caught lies there until you are this far off. */
const LEFT_BEHIND = 60

let deps, envelope
let pass = null, greeting = null

/** `next()` names whoever is waiting for the next envelope, or null. */
export function initHandoffs(options) {
  deps = options
  const lobbies = data.world.landmarks.filter(({ type }) => type === 'lobby-row')
  deps.root.add(buildLobbySigns(lobbies, data.blocks.vertexLighting, { small: deps.small }).group)
  envelope = createCharacterAccessory('envelope')
  envelope.visible = false
  envelope.rotation.order = 'YXZ'
  deps.scene.add(envelope)
  for (const event of ['start', 'save-loaded']) bus.on(event, () => { finish(); envelope.visible = false })
}

function finish() {
  if (pass) pass.ped.userData.reach = null
  if (pass?.smooth) envelope.visible = false
  pass = null
}

/** The stop has been scored. Now somebody gets their envelope. */
export function handOver(id, smooth, ride) {
  if (!id || !envelope) return
  const spot = regularSpot(id)
  noteRegular(id, smooth ? 'handoff-smooth' : 'handoff-rushed')
  if (!spot || !ride) return
  finish()
  envelope.visible = false
  pass = { ped: spot.ped, palm: spot.palm, smooth, ride, held: 0, before: Infinity, throw: null, since: 0 }
}

function carWindow({ mesh }) {
  const { x, y, z } = mesh.position, { width, driverSeat: seat } = mesh.userData
  return windowOf({ x, y, z, yaw: mesh.rotation.y, width, seat }, pass.ped.position)
}

function stepPass(dt) {
  const { ped, palm, smooth, ride } = pass, at = ped.position
  if (!pass.throw) {
    const from = carWindow(ride), distance = Math.hypot(from.x - at.x, from.z - at.z)
    if (!letGo({ held: pass.held, distance, before: pass.before })) {
      pass.held += dt
      pass.before = distance
      return
    }
    pass.throw = toss(from, aimFor({ ...at, palm }, from, smooth, ride.mesh.rotation.y), smooth)
    envelope.visible = true
    bus.emit('street-sfx', { id: 'envelope-throw', x: from.x, z: from.z, reach: 30 })
  }
  const was = pass.since
  pass.since += dt
  const { x, y, z, turn, flat, landed } = tossAt(pass.throw, pass.since)
  envelope.position.set(x, y, z)
  envelope.rotation.set(flat * -Math.PI / 2, turn, 0)
  if (landed && was < pass.throw.time) bus.emit('street-sfx', { id: smooth ? 'envelope-catch' : 'envelope-drop', x, z, reach: 30 })
  const reach = answer(pass.throw, pass.since)
  // From here it hangs from their hand, where the rig puts it.
  if (smooth && landed) envelope.visible = false
  ped.userData.reach = reach
  if (pass.since > pass.throw.time + ANSWER) finish()
}

/** They are looking out for you: an arm up from the moment you turn into the street. */
function stepGreeting(dt) {
  const id = state.mode === 'vehicle' && !state.interior ? deps.next() : null
  const ped = id ? regularSpot(id)?.ped : null
  if (greeting && greeting.ped !== ped) {
    if (greeting.ped !== pass?.ped) greeting.ped.userData.reach = null
    greeting = null
  }
  if (!ped || ped === pass?.ped) return
  greeting ??= { ped, raise: 0 }
  greeting.raise = hail(greeting.raise, Math.hypot(ped.position.x - state.player.x, ped.position.z - state.player.z), dt)
  ped.userData.reach = greeting.raise ? wave(greeting.raise, state.time) : null
}

/** On the fixed step, with the traffic: a throw in the air lands even while somebody is talking. */
export function stepHandoffs(dt) {
  if (!envelope) return
  stepGreeting(dt)
  if (pass) stepPass(dt)
  else if (envelope.visible && Math.hypot(envelope.position.x - state.player.x, envelope.position.z - state.player.z) > LEFT_BEHIND) envelope.visible = false
}

/** Read-only, for smokes. */
export const handoffsSnapshot = () => envelope && {
  waving: greeting?.raise > 0.5, thrown: !!pass?.throw, landed: !!pass?.throw && pass.since >= pass.throw.time,
  onTheGround: envelope.visible && !pass, at: { x: envelope.position.x, y: envelope.position.y, z: envelope.position.z },
}
