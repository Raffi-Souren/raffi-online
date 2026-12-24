/**
 * The simulation owns the ground plane. Sprung mass moves relative to it,
 * while the four hubs follow actual tire supports. No clock or renderer.
 * [natural frequency Hz, damping ratio, pitch and roll travel in m at 1 g]
 * Everyday cars wallow: they heave over in a corner, squat, nod and rock once
 * more after. The quick ones stay flat, so you can feel which one you took.
 */
const tuning = {
  sedan: [1.44, .5, .066, .064],
  compact: [1.7, .56, .052, .052],
  wagon: [1.32, .48, .07, .068],
  'coupe-sport': [2.16, .79, .033, .029],
  'track-coupe': [2.55, .85, .026, .022],
  'grand-tourer': [1.97, .78, .036, .032],
  'compliance-sedan': [1.55, .5, .062, .06],
  'yellow-cab': [1.26, .44, .074, .074],
  'rideshare-sedan': [1.38, .5, .066, .066],
  'rideshare-suv': [1.3, .52, .068, .078],
  pickup: [1.4, .46, .074, .07],
  van: [1.24, .5, .068, .08],
  'delivery-truck': [1.18, .52, .068, .08],
  'box-truck': [1.22, .65, .061, .068],
  bus: [1.08, .73, .064, .071],
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))

// Stop the road impulse after 5 cm of travel without clamping away the
// driver's existing brake dive, cornering loads or bumper clearance.
function overLip(angle, previous, road, halfSpan) {
  if (previous === undefined || previous === road) return angle
  const stop = .05 / halfSpan
  return clamp(angle + .5 * (previous - road), Math.min(angle, -stop), Math.max(angle, stop))
}

export function createSuspension(id, silhouette, length = silhouette.length, apron = .23) {
  const [hz, damping, dive, lean] = tuning[id] || tuning.sedan
  return {
    omega: 2 * Math.PI * hz, damping, dive, lean,
    halfTrack: silhouette.trackWidth / 2, halfBase: silhouette.wheelbase / 2, radius: silhouette.wheelRadius,
    halfLength: length / 2, apron,
    pitch: 0, roll: 0, heave: 0, pitchRate: 0, rollRate: 0, heaveRate: 0,
    lastY: undefined, lastSpeed: undefined, lastPitch: undefined, lastRoll: undefined,
    travel: [0, 0, 0, 0], steer: 0, split: 0,
  }
}

/** One fixed step. A zero step plants the wheels after parking or a retry. */
export function stepSuspension(s, dt, speed, steer, ride) {
  const { halfTrack, halfBase, radius, halfLength } = s
  const y = ride?.y ?? 0
  const pitch = ride?.groundPitch ?? 0, roll = ride?.groundRoll ?? 0
  const rack = dt > 0 ? ride?.steeringAngle ?? steer * .5 : 0
  // Separate inner and outer road wheels aim at a common turning centre.
  // Positive steer points toward local +X, the left seat.
  const tangent = Math.tan(rack), offset = tangent * halfTrack / (2 * halfBase)
  const left = Math.atan(tangent / (1 - offset)), right = Math.atan(tangent / (1 + offset))
  s.steer = (left + right) / 2
  s.split = (left - right) / 2

  if (dt > 0) {
    // Traffic follows splines and has no force integrator. Use its change of
    // speed and turn radius, avoiding a false impulse when a pool car spawns.
    const forward = ride?.longitudinalAccel ?? (speed - (s.lastSpeed ?? speed)) / dt
    const across = ride?.lateralAccel ?? speed * speed * tangent / (2 * halfBase)
    // Closed-form underdamped spring for a constant load over this time step.
    const decay = s.damping * s.omega, freq = Math.sqrt(s.omega ** 2 - decay ** 2)
    const e = Math.exp(-decay * dt), cos = e * Math.cos(freq * dt), sin = e * Math.sin(freq * dt) / freq
    const spring = (angle, rate, goal) => {
      const x = s[angle] - goal, v = s[rate]
      s[angle] = goal + x * cos + (v + decay * x) * sin
      s[rate] = v * cos - (decay * v + s.omega ** 2 * x) * sin
    }
    // When just one axle or one side climbs the curb, the hubs follow the
    // road first. Let the driver feel the chassis catch up on its own springs.
    s.pitch = overLip(s.pitch, s.lastPitch, pitch, halfBase)
    s.roll = overLip(s.roll, s.lastRoll, roll, halfTrack)
    // +Z is forward. Positive pitch lowers the nose, positive roll lifts
    // the left sill. The body lags the upward motion of a rising road.
    // Taking torque off the driveline briefly loads the front springs.
    const shiftLoad = ride?.shiftTimer > 0 ? .28 : 0
    spring('pitch', 'pitchRate', clamp(shiftLoad - forward / 9.81, -1, 1) * s.dive / halfBase)
    spring('roll', 'rollRate', clamp(across / 9.81, -1, 1) * s.lean / halfTrack)
    s.heave = clamp(s.heave + (s.lastY ?? y) - y, -.05, .10)
    spring('heave', 'heaveRate', 0)
  } else {
    s.pitch = s.roll = s.heave = s.pitchRate = s.rollRate = s.heaveRate = 0
  }
  s.lastY = y
  s.lastSpeed = speed
  s.lastPitch = pitch
  s.lastRoll = roll

  // Solve hub height along the chassis up vector in YXZ order. A tire
  // drops out at full extension if a lip or the opposite axle holds it up.
  const vertical = Math.cos(pitch) * Math.cos(roll)
  const side = halfTrack * Math.sin(roll) * Math.cos(pitch), end = halfBase * Math.sin(pitch)
  const rest = y + radius * (vertical - 1)
  let clearance = -.06
  for (let i = 0; i < 4; i++) {
    const x = i < 2 ? -1 : 1, z = i % 2 ? 1 : -1
    const support = ride?.tireSupport?.[i]
    const travel = support == null ? 0 : clamp((support - rest - x * side + z * end) / vertical, -.17, .14)
    s.travel[i] = travel
    // Each arch has 7 cm of bump clearance. Hitting the stop lifts the
    // sprung mass rather than letting the tire disappear into the fender.
    clearance = Math.max(clearance, travel - .06 - x * halfTrack * s.roll + z * halfBase * s.pitch)
  }
  s.heave = Math.max(clearance, s.heave)

  // On a steep flight the downhill end can still meet a raised sidewalk
  // behind the tires. Pivot toward the high axle, using its bump travel.
  // Release through the same springs when the pavement falls away.
  if (ride?.bumperSupport && end !== 0) {
    const rear = end < 0, i = rear ? 0 : 1
    const corner = side + halfTrack * s.roll * vertical
    const lip = Math.max(ride.bumperSupport[i] + corner, ride.bumperSupport[i + 2] - corner)
    const height = y + (s.apron + s.heave) * vertical +
      (rear ? 1 : -1) * halfLength * (Math.sin(pitch) + s.pitch * vertical)
    const pivot = halfBase * .7
    const correction = clamp((lip - height) / vertical, 0, .3) / (halfLength + pivot)
    s.heave += pivot * correction
    s.pitch += (rear ? 1 : -1) * correction
  }
  return s
}
