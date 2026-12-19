/** Metres, facing +Z. Each shin is the same length as its thigh. */
export const HIP = .95
export const ANKLE = .09
const LEG = HIP - ANKLE

/** Contact is with the ground, so stride advances by travel after sliding. */
export function officerStride(speed) {
  const run = Math.min(1, Math.max(0, (speed - 1.6) / 1.9))
  return { run, length: 1.34 + .9 * run, stance: .52 - .17 * run }
}

/** A straight, planted step back, then a lifted return. Stagger the stance
 * at rest so the reaching shoulder sits over the forward boot. */
function step(phase, side, stride, weight) {
  const { run, length, stance } = stride
  const half = length * stance / 2
  const swing = Math.max(0, (phase - stance) / (1 - stance))
  const z = swing ? -half * Math.cos(Math.PI * swing) : half - phase * length
  return {
    z: z * weight - side * .075 * (1 - weight),
    lift: weight * (.088 + .16 * run) * Math.sin(Math.PI * swing),
  }
}

/** Solve both legs against one pelvis. The planted foot stays put even when
 * a long step requires the pelvis to drop to keep that foot within reach. */
export function officerStance(phase, stride, weight) {
  const steps = [step(phase, -1, stride, weight), step((phase + .5) % 1, 1, stride, weight)]
  let hip = HIP - .012
  for (const { z, lift } of steps) hip = Math.min(hip, ANKLE + lift + Math.sqrt(LEG * LEG - z * z) - .005)
  const legs = steps.map(({ z, lift }) => {
    const down = hip - ANKLE - lift
    const bend = Math.acos(Math.min(1, Math.hypot(z, down) / LEG))
    const thigh = -Math.atan2(z, down) - bend
    const knee = 2 * bend
    return { thigh, knee, ankle: -thigh - knee + lift * 1.35 }
  })
  return { hip, legs }
}

/** Front doors, nearest first. The runtime rejects a blocked pavement or
 * a gap that cannot fit the officer between the two cars. */
export function officerExits(car, width, player) {
  const sin = Math.sin(car.yaw), cos = Math.cos(car.yaw)
  const near = (player.x - car.x) * cos - (player.z - car.z) * sin >= 0 ? 1 : -1
  return [near, -near].map(side => {
    const offset = side * (width / 2 + .42)
    return { x: car.x + cos * offset + sin * .3, z: car.z - sin * offset + cos * .3 }
  })
}
