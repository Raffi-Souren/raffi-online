/** Street surfaces use MeshBuilder's axes (+Z faces down the flight).
 * Feet land on individual treads. A rolling tire meets the lip before its
 * axle reaches it and bridges the transition instead of snapping upward.
 */
export function surfaceHeight(c, x, z, radius = 0) {
  const cos = Math.cos(c.ry || 0), sin = Math.sin(c.ry || 0)
  const across = Math.abs((x - c.x) * cos + (z - c.z) * sin) - c.w * .5
  const depth = c.d * .5 + (x - c.x) * sin - (z - c.z) * cos
  if (across > radius || depth < -radius || depth > c.d + radius) return 0
  const base = c.baseHeight || 0
  if (!c.steps && c.h) {
    if (across > 0 || depth < 0 || depth > c.d) return 0
    return base + c.h * depth / c.d
  }
  const count = c.steps || 1
  const run = c.d / count, rise = c.h / count
  if (!radius) return base + Math.min(count, Math.floor(depth / run) + 1) * rise
  const side = Math.max(across, 0)
  let support = 0
  // For the near corner of each reachable tread, solve the circle at
  // wheel radius. Include the tread beneath the wheel and the next lip.
  for (let i = Math.max(0, Math.floor((depth - radius) / run)); i < count && i * run <= depth + radius; i++) {
    const gap = Math.max(i * run - depth, depth - (i + 1) * run, 0)
    const chord = radius * radius - side * side - gap * gap
    if (chord >= 0) support = Math.max(support, base + (i + 1) * rise - radius + Math.sqrt(chord))
  }
  return support
}

const scratch = []
// Limit the attitude at a sheer drop (e.g. one axle past a skate ramp).
// The vehicle model stays upright and has no rollover state.
const tilt = (rise, span) => Math.asin(Math.max(-.5, Math.min(.5, rise / span)))

function supportAt(near, x, z, radius, reach) {
  let top = 0
  for (const c of near) {
    if (c.type !== 'ramp' || (reach && !c.steps)) continue
    top = Math.max(top, surfaceHeight(c, x, z, radius))
  }
  return top
}

/** Fit the chassis to the wheels, including the load from a step against
 * a long overhang. Wheel locations are the same pivots that animate the
 * rendered model. One spatial query per car, even on long sidewalks. */
export function settleChassis(v, world, dt) {
  const body = v.mesh?.userData, wheels = body?.wheels
  if (wheels?.length !== 4) return
  const length = body.length
  const halfTrack = Math.abs(wheels[0].pivot.x), halfBase = Math.abs(wheels[0].pivot.z)
  if (!(length > 0 && halfTrack > 0 && halfBase > 0)) return
  const radius = wheels[0].pivot.y
  const sin = Math.sin(v.yaw), cos = Math.cos(v.yaw)
  const near = world.query(v.x, v.z, length * .5 + radius + halfTrack, scratch)
  const axle = (x, z) => {
    const wx = v.x + cos * x + sin * z, wz = v.z - sin * x + cos * z
    const tire = supportAt(near, wx, wz, radius, false)
    const overhang = Math.sign(z) * (length * .5 - .12 - halfBase)
    const lip = supportAt(near, wx + sin * overhang, wz + cos * overhang, radius, true)
    // The bumper can support a chassis before its front tire reaches a
    // tall step. Project that lift back from the bumper onto its axle.
    return Math.max(tire, (lip - .17) * (2 * halfBase) / (2 * halfBase + Math.abs(overhang)))
  }
  const fl = axle(halfTrack, halfBase), fr = axle(-halfTrack, halfBase)
  const rl = axle(halfTrack, -halfBase), rr = axle(-halfTrack, -halfBase)
  // The wheelbase stays fixed as the axle rises. In YXZ order pitch
  // also shortens the vertical component of the roll and tire offsets.
  const pitch = -tilt(fl + fr - rl - rr, 4 * halfBase)
  const vertical = Math.cos(pitch)
  const roll = tilt(fl + rl - fr - rr, 4 * halfTrack * vertical)
  // A diagonal contact can lift the opposite corner. Allow a little
  // suspension compression before raising the whole body.
  const y = Math.max((fl + fr + rl + rr) * .25, Math.max(fl + rr, fr + rl) * .5 - .06)
    + radius * (1 - vertical * Math.cos(roll))
  const response = 1 - Math.exp(-32 * dt)
  const approach = (current, target) => {
    if (current == null || Math.abs(current - target) < .0001) return target
    return current + (target - current) * response
  }
  v.groundPitch = approach(v.groundPitch, pitch)
  v.groundRoll = approach(v.groundRoll, roll)
  v.y = approach(v.y, y)
}
