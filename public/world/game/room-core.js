/**
 * A room's front door, in the room's own coordinates: at the +Z end, straight
 * behind where you arrive. It is in reach from there, so nobody walks into a
 * room and has to hunt for the way out. Leaving ends a job held in the room,
 * so during one you step up to the door first.
 */
export function frontDoor(room, job = null) {
  const { spawn, bounds, doorRadius } = room
  const radius = doorRadius ? Math.min(6, doorRadius + 1) : job?.interior === room.id ? 4 : 6
  return { x: spawn.x, z: bounds.maxZ - 4, radius, sign: room.train ? 'TRAIN' : 'EXIT' }
}

// The camera follows a few metres behind. In a small room the entrance wall
// pushes it into the back of your head, so step in until it has its space.
const CAMERA_ROOM = 5.6
export function roomArrival(room, spawn, perspective) {
  const step = CAMERA_ROOM - (room.bounds.maxZ - spawn.z)
  return perspective && spawn === room.spawn && step > 0 ? { ...spawn, z: spawn.z - step } : spawn
}
