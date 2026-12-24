/**
 * A room's front door, in the room's own coordinates: at the +Z end, straight
 * behind where you arrive. It is in reach from there, so nobody walks into a
 * room and has to hunt for the way out. Leaving ends a job held in the room,
 * so during one you step up to the door first.
 */
export function frontDoor(room, job = null) {
  const { spawn, bounds, doorRadius } = room
  const radius = doorRadius ? Math.min(6, doorRadius + 1) : job?.interior === room.id ? 4 : 6
  // B-Side's smaller reach ends short of the glass with the usual 4 m inset.
  // Centre it on the entry mat so it covers both the approach and the threshold.
  const z = room.id === 'b-side' ? spawn.z : bounds.maxZ - 4
  return { x: spawn.x, z, radius, sign: room.train ? 'TRAIN' : 'EXIT' }
}

// Both small shops open onto a clear centre aisle. A phone camera behind
// the threshold has less than a metre before it hits the entrance wall.
export function roomArrival(room, spawn, touchPerspective) {
  if (touchPerspective && spawn === room.spawn && (room.id === 'barber' || room.id === 'thrift')) {
    return { ...spawn, z: spawn.z - 4 }
  }
  return spawn
}
