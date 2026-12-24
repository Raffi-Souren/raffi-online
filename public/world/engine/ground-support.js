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

/** The highest reachable tread stays walkable. Only the part above it
 * presents a solid face to the feet, including on a sideways approach. */
export function stairFace(c, p, clearance, radius) {
  const base = c.baseHeight || 0
  if (!c.steps || !(c.h > 0) || clearance >= base + c.h) return null
  const count = Math.max(0, Math.floor((clearance - base) * c.steps / c.h))
  const start = c.d * count / c.steps
  const hx = c.w / 2, hz = (c.d - start) / 2
  const cos = Math.cos(c.ry || 0), sin = Math.sin(c.ry || 0)
  const lx = (p.x - c.x) * cos + (p.z - c.z) * sin
  const lz = (p.z - c.z) * cos - (p.x - c.x) * sin + start / 2
  const side = Math.abs(lx) - hx, end = Math.abs(lz) - hz
  const gap = Math.max(side, end)
  // Allow a restored player already on a tread to settle on it.
  if (gap <= 0 || gap > 1) return null
  // Feet can approach within 5 cm. Inset the facing plane further if a
  // falling heel is already closer, so leaving the lip never adds a shove.
  const inset = radius - Math.min(.05, gap)
  const x = side > end ? -Math.sign(lx) * inset : 0
  const z = -start / 2 - (side > end ? 0 : Math.sign(lz) * inset)
  return {
    type: 'box', tag: c.tag, ry: c.ry, hx, hz,
    x: c.x + x * cos - z * sin, z: c.z + x * sin + z * cos,
  }
}

const scratch = []
// Limit the attitude at a sheer drop (e.g. one axle past a skate ramp).
// The vehicle model stays upright and has no rollover state.
const tilt = (rise, span) => Math.asin(Math.max(-.5, Math.min(.5, rise / span)))

function supportAt(near, x, z, radius, ride, bumperIndex) {
  let top = 0, lip = 0, paving = false
  for (const c of near) {
    if (c.type !== 'ramp') continue
    const height = surfaceHeight(c, x, z, radius)
    if (height > top) {
      top = height
      paving = c.tag === 'pavement'
    }
    if (c.steps) lip = Math.max(lip, height)
  }
  // Only the tire contact changes the rolling sound. Half a lip keeps a
  // wheel just grazing the edge from repeatedly sounding the curb.
  if (bumperIndex === undefined) {
    if (ride && paving && top >= .1) ride.pavement += .25
    return top
  }
  // The painted body must clear paving too. Only a stair can lift an axle.
  ride.bumperSupport[bumperIndex] = top
  return lip
}

/** Skateboards ride on two trucks, not the deck centre. Don't infer a
 * descending pitch at a lip where one truck has already left the ramp. */
export function boardSupport(v, world) {
  const dx = .24 * Math.sin(v.yaw), dz = .24 * Math.cos(v.yaw)
  const near = world.query(v.x, v.z, .28, scratch)
  const front = supportAt(near, v.x + dx, v.z + dz, .03)
  const rear = supportAt(near, v.x - dx, v.z - dz, .03)
  let ramp = false, quarter = false, transition = false, uphill = 0
  for (const c of near) {
    if (c.type !== 'ramp' || !c.h || c.steps || !c.tag?.startsWith('skate-')) continue
    // The narrow quarterpipe lip can fall between ticks. Sweep the
    // front truck to the lip, including a fast step past its final edge.
    if (c.quarterLip && Math.abs(v.x - c.x) <= c.w / 2 && Math.cos(v.yaw) < 0 &&
        v.z + dz <= c.z + c.d / 2 && v.z >= c.z - c.d / 2) quarter = true
    if (surfaceHeight(c, v.x, v.z) <= 0) continue
    ramp = true
    transition ||= c.tag.startsWith('skate-quarter-') || !!c.quarterLip
    quarter ||= !!c.quarterLip
    uphill = Math.max(uphill, -Math.atan(c.h / c.d) * Math.cos(v.yaw + (c.ry || 0)))
  }
  const pitch = Math.abs(front - rear) > .48 && !transition ? -uphill : -Math.atan2(front - rear, .48)
  return { height: Math.max(v.y, (front + rear) / 2), ramp, quarter, transition: transition || quarter, uphill, pitch }
}

/** Two contacts set the deck pitch. Sample the tire before its centre
 * rolls over each lip and bound the pitch at the end of a ramp. */
export function settleScooter(v, world) {
  const { wheels, wheelRadius } = v.mesh.userData
  const half = wheels[1].pivot.z
  const dx = half * Math.sin(v.yaw), dz = half * Math.cos(v.yaw)
  const near = world.query(v.x, v.z, half + wheelRadius, scratch)
  const front = supportAt(near, v.x + dx, v.z + dz, wheelRadius)
  const rear = supportAt(near, v.x - dx, v.z - dz, wheelRadius)
  v.groundPitch = -Math.atan2(Math.max(-half, Math.min(half, front - rear)), 2 * half)
  v.y = (front + rear) / 2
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
  // Vehicle-kit pivot order. Keep contact heights separate from bumper lift
  // so the suspension can extend when an overhang carries the chassis.
  const contacts = v.tireSupport ||= [0, 0, 0, 0]
  v.bumperSupport ||= [0, 0, 0, 0]
  v.pavement = 0
  const axle = index => {
    const { x, z } = wheels[index].pivot
    const wx = v.x + cos * x + sin * z, wz = v.z - sin * x + cos * z
    const tire = supportAt(near, wx, wz, radius, v)
    contacts[index] = tire
    const overhang = Math.sign(z) * (length * .5 - .12 - halfBase)
    const lip = supportAt(near, wx + sin * overhang, wz + cos * overhang, radius, v, index)
    // The bumper can support a chassis before its front tire reaches a
    // tall step. Project that lift back from the bumper onto its axle.
    return Math.max(tire, (lip - .17) * (2 * halfBase) / (2 * halfBase + Math.abs(overhang)))
  }
  const rr = axle(0), fr = axle(1), rl = axle(2), fl = axle(3)
  // The wheelbase stays fixed as the axle rises. In YXZ order pitch
  // also shortens the vertical component of the roll and tire offsets.
  const pitch = -tilt(fl + fr - rl - rr, 4 * halfBase)
  const vertical = Math.cos(pitch)
  const roll = tilt(fl + rl - fr - rr, 4 * halfTrack * vertical)
  // A diagonal contact can lift the opposite corner. Allow a little
  // suspension compression before raising the whole body.
  const y = Math.max((fl + fr + rl + rr) * .25, Math.max(fl + rr, fr + rl) * .5 - .06)
    + radius * (1 - vertical * Math.cos(roll))
  // As with the suspension, a zero step plants a parked car immediately.
  const response = dt === 0 ? 1 : 1 - Math.exp(-32 * dt)
  const approach = (current, target) => {
    if (current == null || Math.abs(current - target) < .0001) return target
    return current + (target - current) * response
  }
  v.groundPitch = approach(v.groundPitch, pitch)
  v.groundRoll = approach(v.groundRoll, roll)
  v.y = approach(v.y, y)
}
