/** Car dynamics in metres and seconds. Positive steering turns the nose towards local +X. */
const clamp = (n, min, max) => Math.max(min, Math.min(max, n))
const gravity = 9.81
const ratios = [1.38, 1.15, .96, .8, .66]
const upshift = [.23, .42, .60, .78]

// Shift points are fractions of the car's own top speed. Leave a band
// below each one so drag during the power cut can't hunt between gears.
function gearAt(pace, gear = 1) {
  while (gear < 5 && pace >= upshift[gear - 1]) gear++
  while (gear > 1 && pace < upshift[gear - 2] - .045) gear--
  return gear
}

/** Bicycle geometry at the rack, before the pedals use up any cornering grip. */
export function carYawTarget(h, speed, wheel, handbrake = false) {
  const abs = Math.abs(speed)
  const fadeSpeed = h.steerFadeSpeed ?? (10 + (1 - (h.steerFalloff ?? .5)) * 22)
  const angle = wheel * (h.maxSteer ?? .55) / (1 + abs / fadeSpeed)
  const kinematic = speed * Math.tan(angle) / (h.wheelbase ?? 2.7)
  const wanted = handbrake && abs > 4 ? kinematic * 1.5 : kinematic
  const limit = (h.lateralGrip ?? h.grip * 1.3) * (handbrake ? 1.6 : 1) / Math.max(abs, .5)
  return {
    angle, limit,
    yaw: clamp(wanted, -limit, limit),
    push: Math.max(0, Math.abs(wanted) / limit - 1),
  }
}

// The event supplies gearing, brakes and tyres. Keep the garage tune intact.
// Even a modified car on nitro must stay below the timing beam's 75 m/s guard.
export function streetTop(speed) {
  return Math.min(57, speed * 1.17)
}

function raceSetup(h) {
  return { ...h, topSpeed: streetTop(h.topSpeed), accel: h.accel * 1.12,
    brake: h.brake * 1.36, lateralGrip: (h.lateralGrip ?? h.grip * 1.3) * 1.38,
    steerIn: (h.steerIn ?? (h.steerRate ?? 2.5) * 2) * 1.18, steerOut: (h.steerOut ?? 8) * 1.25 }
}

/**
 * Advance the free car before sweeping its hull. The city and the four
 * supports are still queried only once per simulation tick. Substeps keep
 * short steering inputs, tyre slip and braking repeatable at 30/60/120 Hz.
 */
export function integrateCar(v, h, ctl, dt) {
  if (v.raceProtection) h = raceSetup(h)
  let { speed, yaw, angularVel, lateral } = v
  let wheel = v.wheel || 0, pressure = v.brakePressure || 0
  let rearLock = v.rearLock || 0
  // Take over a moving car in the right gear without a phantom shift.
  let gear = gearAt(speed / h.topSpeed, v.gear)
  let shiftTimer = gear === v.gear && gear > 1 ? v.shiftTimer || 0 : 0
  let dx = 0, dz = 0, slip = 0, steeringAngle = 0
  const brake = clamp(ctl.brake, 0, 1)
  const gas = brake ? 0 : clamp(ctl.throttle, 0, 1)
  const handbrake = !!ctl.handbrake
  // A nose pressed into a wall at a slight angle leaves a tiny forward
  // projection of the slide along it. Treat only that blocked crawl as
  // rest on a fresh press, never a roll on the open road or a sideswipe.
  if (ctl.serviceBrake && brake && !v.brakeHold && speed > 0 &&
      v.stuckFrames > 0 && v.impactFace > .9 && Math.hypot(speed, lateral) < .25) speed = 0
  // The player's first squeeze holds a stop. Release and press again for
  // reverse. Scripted drivers use a continuous signed pedal to back out.
  const brakeHold = !!(ctl.serviceBrake && brake && (v.brakeHold || speed > 0))
  const steering = clamp(ctl.steer, -1, 1)
  const target = steering * (.72 + .28 * steering * steering)
  const rackRate = h.steerIn ?? (h.steerRate ?? 2.5) * 2
  const inertia = clamp(Math.sqrt((h.mass ?? 1400) / 1400), .85, 1.8)
  const base = h.wheelbase ?? 2.7
  // Leave the original ratios, braking and reverse alone. A boost adds
  // engine headroom and pull, never raw velocity or extra cornering grip.
  const power = v.boosting ? 1.55 : v.surge > 0 ? 1.15 : 1
  const top = h.topSpeed * (v.boosting ? 1.24 : v.surge > 0 ? 1.15 : 1 + .12 * (v.draft || 0))
  const lockedGrip = h.handbrakeGrip ?? h.grip
  const cgHeight = .54 * inertia
  // Opposite corners of a flat or tilted plane have equal height sums.
  // A kerb across one diagonal can exceed the two hubs' .17 m extension.
  // Unload at most one tyre. Use terrain samples, never animated offsets.
  const tires = v.tireSupport
  const twist = tires ? Math.abs(tires[0] + tires[3] - tires[1] - tires[2]) : 0
  const contact = 1 - clamp((twist - .34) * .4, 0, .25)
  const grip = (h.lateralGrip ?? h.grip * 1.3) * contact
  const slope = gravity * Math.sin(v.groundPitch || 0)
  const steps = clamp(Math.ceil(dt * 120), 1, 6)
  const delta = dt / steps

  for (let i = 0; i < steps; i++) {
    const outward = Math.abs(target) > Math.abs(wheel) && target * wheel >= 0
    const rate = outward ? rackRate : (h.steerOut ?? 8)
    wheel += clamp(target - wheel, -rate * delta, rate * delta)
    // A short pull breaks rear traction. Keep the tail out while steering
    // through the apex. Straightening, braking or a lift plants it again.
    if (speed <= 8 || gas <= .25 || Math.abs(steering) < .1) rearLock = 0
    else rearLock = handbrake ? .72 : Math.max(0, rearLock - delta)
    const loose = handbrake || rearLock > 0
    const turn = carYawTarget(h, speed, wheel, loose)
    steeringAngle = turn.angle

    // Service brake pressure builds over a short pedal stroke. Never let
    // that stroke cross zero on a slope or while the throttle is also held.
    const stopping = brakeHold || (brake > 0 && speed > 0)
    const backing = brake > 0 && !stopping
    const changingGear = gas > 0 && speed < 0
    pressure = stopping ? Math.min(brake, pressure + delta * 10 / inertia) : 0
    let drive = gas * Math.min(h.accel * power, Math.max(0, top - speed) * 2.5)
    if (stopping) drive = -pressure * h.brake * .84
    else if (changingGear) drive = gas * h.brake * .84
    else if (backing) {
      const pull = Math.min(h.accel * (h.reversePower ?? .95), h.reverseAccel ?? 4.5)
      drive = -brake * pull * Math.sqrt(clamp(1 + speed / Math.max(.5, h.reverse), 0, 1))
    }
    if (rearLock && !handbrake) drive *= .65
    // Interrupt only forward power, never braking. A fractional last
    // substep keeps the total cut at 90 ms at every display rate.
    if (shiftTimer > 0 && delta > 0) {
      if (drive > 0 && !changingGear) drive *= Math.max(0, 1 - shiftTimer / delta)
      shiftTimer = Math.max(0, shiftTimer - delta)
    }
    if (handbrake && delta > 0) {
      // Locking the rear axle cuts drive. The parking brake also holds a
      // stopped car instead of adding and removing a tiny reverse speed.
      if (!stopping && !changingGear) drive *= .65
      const drag = h.handbrakeDecel ?? 2.8
      if (Math.abs(speed) < .05 && !stopping) drive = 0
      drive -= clamp(speed / delta + drive, -drag, drag)
    }

    // Share one tyre budget. On power the driven wheels give up some
    // thrust to hold the line. Under braking stopping distance wins.
    const corner = Math.abs(turn.yaw / turn.limit)
    const sliding = speed > 8 && gas > .25 && Math.abs(lateral) > 1.8
    const drift = sliding ? Math.min(1, Math.abs(lateral) / 3.5) : 0
    const reserve = stopping || changingGear ? .36 : sliding ? .32 : .68
    const maxDrive = grip * Math.sqrt(1 - reserve * corner * corner)
    drive = clamp(drive, -maxDrive, maxDrive)
    const cornerGrip = Math.sqrt(Math.max(0, 1 - (drive / grip) ** 2))
    const yawLimit = turn.limit * contact * cornerGrip
    const slideAngle = sliding ? Math.abs(Math.atan2(lateral, speed)) : 0
    const catchLimit = sliding && wheel * lateral < 0 ? clamp((.64 - slideAngle) / .14, 0, 1) : 1
    const desiredYaw = clamp(turn.yaw, -yawLimit, yawLimit) * catchLimit

    const downhill = !handbrake && (Math.abs(speed) > .12 || gas || brake) ? slope : 0
    const oldSpeed = speed
    speed += (drive + downhill - speed * h.drag * .12) * delta
    if (!gas && !brake) {
      const coast = (h.coastFriction ?? 3.4) * delta
      speed -= clamp(speed, -coast, coast)
    }
    // Hill hold keeps a weak motor from rolling into the opposite gear
    // when a grade would overcome its pull from a standing start.
    if (stopping && (speed <= 0 || oldSpeed === 0)) speed = 0
    if ((backing || changingGear) && speed > 0) speed = 0
    if (gas && oldSpeed >= 0 && speed < 0) speed = 0
    if (speed < -h.reverse) speed += (-h.reverse - speed) * Math.min(1, delta * 4)

    // Fraction of weight shifted from front to rear (a*h / g*wheelbase).
    // Braking loads the front tyres and lightens the tail. Throttle plants
    // the rear and softens turn-in. A long, heavy chassis responds slower.
    const transfer = clamp(drive * cgHeight / (gravity * base), -.3, .3)
    // Knocked sideways, the tyres have nothing to turn against for a moment.
    const shaken = v.loose > 0
    const response = (h.yawResponse ?? 10 / inertia) * (1 - transfer) * (shaken ? .16 : 1)
    angularVel += (desiredYaw - angularVel) * Math.min(1, delta * response)
    if (sliding && wheel * lateral > 0) {
      // A counter-steer catches the current rotation. Don't make a second
      // turn in the other direction before the rear wheels regain grip.
      angularVel *= Math.exp(-1.6 * response * delta)
    }
    const maxSpin = Math.max(shaken ? 2.6 : 0, Math.abs(speed) * Math.tan(h.maxSteer ?? .55) / base * (handbrake ? 1.5 : 1))
    angularVel = clamp(angularVel, -maxSpin, maxSpin)
    yaw += angularVel * delta

    const tireGrip = h.grip + (lockedGrip * 1.35 - h.grip) * drift
    const rearGrip = (shaken ? 1.7 : (loose ? lockedGrip * (rearLock ? .73 : 1) : tireGrip) * (1 + transfer)) * contact
    // Turn the velocity vector into the new body frame before damping.
    // A sliding tail spends forward momentum instead of creating energy.
    // Reverse couples less yaw into slip to keep parking controllable.
    const angle = angularVel * delta * (speed < 0 ? .4 : 1)
    const sin = Math.sin(angle), cos = Math.cos(angle)
    const forward = speed * cos + lateral * sin
    lateral = lateral * cos - speed * sin
    speed = forward
    const next = gearAt(speed / h.topSpeed, gear)
    if (next !== gear) {
      shiftTimer = next > gear && gas > 0 ? .09 : 0
      gear = next
    }
    lateral *= Math.exp(-rearGrip * delta)
    slip = Math.min(1, Math.max(Math.abs(lateral) / 6, turn.push * .5, corner - contact * cornerGrip))
    const fx = Math.sin(yaw), fz = Math.cos(yaw)
    dx += (fx * speed + fz * lateral) * delta
    dz += (fz * speed - fx * lateral) * delta
  }
  // The final drive puts fifth at redline at the authored top speed.
  const revs = Math.abs(speed) / h.topSpeed * ratios[gear - 1] / ratios[4]
  const rpm = .2 + .8 * clamp(revs, 0, 1)
  return { rearLock, dx, dz, speed, lateral, yaw, angularVel, wheel, steeringAngle, brakePressure: pressure, brakeHold, slip, gear, rpm, shiftTimer }
}

/** A scrape dissipates tangent speed and an off-centre strike turns the
 * contacted end away. The normal velocity is removed by the hull solver. */
export function bumperResponse(h, hit, closing, side, face, angularVel) {
  const other = hit.struckMass
  const share = other > 0 ? other / (other + (h.mass ?? 1400)) : 1
  // On a shallow approach the wide centre hull can touch first. Project
  // that contact along the car, fading torque to zero for a flat side hit.
  const lever = hit.bumper ?? clamp(face * 3, -1, 1)
  const kick = lever * side * closing * share / (h.wheelbase ?? 2.7)
  return {
    retained: 1 - Math.min(.22, closing * .012 * share),
    spin: angularVel + clamp(kick * .42, -.9, .9),
  }
}
