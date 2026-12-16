/** The map, the sign and the phone all use the same boarding point. */
export function riverLanding(world) {
  return world.activityPlaces?.find(place => place.id === 'east-river-landing')?.at
}

/** Like the room window, a direct visit leaves a save or invitation alone. */
export function riverArrival(world, query, slots) {
  if (!query.fromRiver || query.to || slots.some(slot => slot.valid)) return null
  const stop = riverLanding(world)
  // Stand to one side so the player does not cover the lettering.
  return stop && { x: stop.x - 1, z: stop.z + .75, yaw: Math.PI }
}

export function riverContext(state, stop) {
  if (!stop || state.mode !== 'foot' || state.interior || state.mission.active) return null
  const radius = 2.5
  const { x, z } = state.player
  if (!Number.isFinite(x) || !Number.isFinite(z)) return null
  if ((stop.x - x) ** 2 + (stop.z - z) ** 2 > radius ** 2) return null
  return { ...stop, radius, kind: 'river', key: 'E', label: 'BOARD', prompt: 'EAST RIVER · BOAT & FISHING' }
}
