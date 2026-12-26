// Measure the car the visitor actually sees, including slip, coasting and the
// interpolated arc between simulation ticks. No camera feedback into steering.
const limit = (x, min, max) => Math.max(min, Math.min(max, x))

export const CHASE_TURN = 9
export const CHASE_FOLLOW = 16

// A sampled exponential smoother trails a steady turn by this many seconds.
// Account for both yaw springs, including the shorter delay at low frame rates.
const lag = (rate, dt) => dt > 0 ? dt / Math.expm1(rate * dt) : 1 / rate

// Keep the speed lens independent of the chase angle. The hood and
// manual views still see the wider road, but a steady camera never pulses.
export function driveFov(previous, speed, boosting, dt, intensity, racing = false) {
  if (!intensity) return 0
  // The race cars can pass 44 m/s before firing nitro. Let the street keep
  // opening through top gear, reserving the last five degrees for the shot.
  const target = intensity * (racing
    ? 13 * limit(speed / 60, 0, 1) + (boosting ? 5 : 0)
    : 11 * limit(speed / 44, 0, 1) + (boosting ? 7 : 0))
  return target + (previous - target) * Math.exp(-6 * dt)
}

export function driveFrame(previous, pose, dt, aspect, intensity) {
  const { vehicle, x, z, yaw, speed } = pose
  const racing = !!pose.racing
  const continuous = previous && previous.vehicle === vehicle && previous.racing === racing
    && dt > 0 && Math.hypot(x - previous.x, z - previous.z) < 16
  const delta = continuous ? yaw - previous.yaw : 0
  const rate = continuous ? Math.atan2(Math.sin(delta), Math.cos(delta)) / dt : 0
  const turn = continuous ? previous.turn + (limit(rate, -2.6, 2.6) - previous.turn) * (1 - Math.exp(-10 * dt)) : 0
  const pace = continuous ? speed + (previous.pace - speed) * Math.exp(-5 * dt) : speed
  const fast = limit(pace / 36, 0, 1)
  // The smoothed speed runs a couple of m/s ahead of a car under hard braking.
  // Lift the lens to show the turn-in without echoing every suspension bump.
  const braking = limit((pace - speed) / 2.4, 0, 1)
  const bend = limit(turn / 1.6, -1, 1) * limit(pace / 4, 0, 1)
  const narrow = limit((1 - aspect) / .5, 0, 1)
  // Let the nose start the turn. A narrow phone needs the exit in frame sooner.
  const lead = lag(CHASE_TURN, dt) + lag(CHASE_FOLLOW, dt) - (.08 - .055 * narrow)
  // Blend the short arc across ±π without aiming behind a reversing car.
  // Preserve the measured body yaw so tail slip never feeds back as a turn.
  let trail = 0
  const forward = pose.vx * Math.sin(yaw) + pose.vz * Math.cos(yaw)
  if (speed > 6 && pose.slip > .25 && forward > 0) {
    const difference = Math.atan2(pose.vx, pose.vz) - yaw
    trail = (racing ? .16 : .35) * Math.atan2(Math.sin(difference), Math.cos(difference))
  }
  // Preview a committed turn a few degrees before the body rotates. Fade the
  // rack out in a slide: countersteer points away from the exit.
  const steer = racing && forward > 0
    ? (pose.wheel || 0) * limit(forward / 10, 0, 1) * limit(1 - (pose.slip || 0) * 2, 0, 1) : 0
  const preview = continuous && racing ? steer + (previous.preview - steer) * Math.exp(-10 * dt) : 0
  const side = bend * (1.05 - .3 * narrow) * intensity
  let distance = 10.6 + 1.4 * narrow + 1.9 * fast + 1.3 * Math.abs(bend) * intensity
  let pitch = .35 + (.13 * Math.abs(bend) + .05 * braking - .10 * fast) * intensity
  if (racing) {
    // Sit close to the spoiler on the grid. Settle lower under power, then
    // rise out of the traffic on the brakes and through the apex.
    const cruise = limit(pace / 60, 0, 1)
    const pull = limit((speed - pace) / 2.4, 0, 1)
    // A borrowed truck needs clearance for both its tail and its roof.
    const extra = Math.max(0, (pose.length || 0) - 5.3)
    const boom = 8 + extra + 2 * narrow + cruise + 1.7 * Math.abs(bend)
    distance += (boom + .5 * (pull + braking) - distance) * intensity
    pitch += (.26 - .07 * cruise - .025 * pull + .15 * Math.abs(bend) + .06 * braking - pitch) * intensity
  }
  return {
    vehicle, x, z, yaw, pace, turn, racing, preview, distance, pitch,
    // Keep the closer bumper at the same distance across render rates.
    lookAhead: racing ? lag(CHASE_FOLLOW, dt) + .008 : .07,
    yawLead: (limit(turn * lead + preview * (.05 + .04 * narrow), -.31, .31) + trail) * intensity,
    rumble: (Math.max(0, speed - 28) * .004 + (pose.boosting ? .03 : 0)) * intensity,
    offsetX: Math.cos(yaw) * side,
    offsetZ: -Math.sin(yaw) * side,
  }
}
