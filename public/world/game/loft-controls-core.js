import { LOFT } from './loft-layout-core.js'

/** A view back toward the bridge for a new visitor leaving via the room
 * window. A saved game, direct door or named invitation keeps its own opening. */
export function windowArrival(world, query, slots) {
  if (!query.fromWindow || query.to || slots.some(slot => slot.valid)) return null
  const walk = world.landmarks.find(place => place.id === 'promenade')
  const bridge = world.landmarks.find(place => place.id === 'bridge')
  if (!walk || !bridge) return null
  // Stand just east of the approach. Aim between the first pier and the
  // centre of the span so the near arches clear the phone's minimap.
  const x = bridge.keepout.maxX + 6, z = walk.at.z + 2
  return { x, z, yaw: Math.atan2(bridge.at.x - x, bridge.at.z + 17 - z) }
}

// Street interactions are two-dimensional. Never board a car, open a shop
// or talk to a person through a roof, or while rolling off a moving ride.
export function onUpperLevel({ mode, interior, player }) {
  const motion = player.traversal
  return mode === 'foot' && !interior && !!motion &&
    (motion.roll > 0 || !motion.grounded || (!!motion.surface && player.y > 0.45))
}

/** Only a hosted World has the desktop's Zoom Out room behind the stoop. */
export function apartmentContext(state, door) {
  if (!door || state.mode !== 'foot' || state.interior || onUpperLevel(state)) return null
  const radius = 2.4
  if (Math.hypot(state.player.x - door.x, state.player.z - door.z) > radius) return null
  return { ...door, radius, kind: 'apartment', key: 'E', label: 'ENTER', prompt: 'ENTER RAFFI’S APARTMENT' }
}

/** A nearby action always takes priority over these contextual hints. */
export function loftHint({ x, z, traversal: motion }, touch, pad) {
  if (!motion || Math.abs(x - LOFT.center.x) > 16 || Math.abs(z - LOFT.center.z) > 19) return null
  const hint = (key, prompt) => ({ kind: 'loft-hint', key, prompt })
  const jump = touch ? 'JUMP' : pad ? 'RB' : 'SPACE'
  if (motion.phase === 'grab') return hint(jump, 'HOLD TO PULL UP')
  if (motion.phase !== 'ground') return null
  if (motion.nearBarrier === 'slide') return hint(touch ? 'SLIDE' : pad ? 'LT' : 'Z', 'SLIDE UNDER THE RAIL')
  if (motion.nearClimb) return hint(touch ? 'CLIMB' : jump, 'HOLD TO CLIMB')
  if (motion.nearBarrier === 'vault') return hint(touch ? 'STICK' : pad ? 'LS' : 'MOVE', 'KEEP MOVING TO VAULT')
  if (motion.surface === 'awning') return hint(jump, 'HOLD TO CATCH THE LEDGE')
  if (motion.surface === 'garden' && z < LOFT.center.z + 3) return hint(jump, 'RUN AND JUMP THE GAP')
  if (motion.surface === 'loft' && z > LOFT.center.z - 4 && x > LOFT.starts.escape.x) {
    return hint(jump, 'HOLD ON THE WAY DOWN')
  }
  return null
}
