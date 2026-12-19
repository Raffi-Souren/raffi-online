/** A sustained forward diagonal asks the shoulder camera to catch up.
 * Keep a single fixed stick frame until the player changes direction. */
export function footFollow(previous, move, yaw, desiredYaw, dt, intensity) {
  if (!(move?.y > .2 && Math.abs(move.x) > .3 && intensity > 0)) return null
  const sign = Math.sign(move.x)
  const held = previous?.sign === sign ? previous.held : 0
  const delta = yaw + Math.PI - desiredYaw
  const distance = Math.atan2(Math.sin(delta), Math.cos(delta))
  const limit = .85 * intensity * Math.max(0, Math.min(dt, held + dt - .4))
  const turn = Math.max(-limit, Math.min(limit, distance))
  return { sign, held: held + dt, turn }
}
