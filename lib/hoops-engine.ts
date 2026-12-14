// Metres in the hoop's local frame. Positive Z points into the apartment.
export const SHOTS = 10
const BALL = 0.116
const RIM = 0.227
const WIRE = 0.011
const HEIGHT = 2.08
const DEPTH = 0.39
const GRAVITY = 9.81
const STEP = 1 / 180

export function ballStart(shot: number) {
  const offset = Math.min(5, Math.ceil(shot / 2)) * 0.06
  return { x: shot % 2 ? -offset : offset, y: 1.13, z: 1.32 }
}

export function launch(shot: number, aimX: number, aimY: number) {
  const start = ballStart(shot)
  // A higher release on the screen carries the ball farther, as far as
  // a bank off the glass. A center aim reaches the rim on the way down.
  const seconds = 0.84
  const carry = Math.max(-0.65, Math.min(0.45, (aimY - HEIGHT) * 0.8))
  return {
    ...start,
    vx: (aimX - start.x) / seconds,
    vy: (HEIGHT - start.y) / seconds + 0.5 * GRAVITY * seconds,
    vz: (DEPTH - carry - start.z) / seconds,
    points: 0 as 0 | 2 | 3,
    rim: false,
    bank: false,
    time: 0,
    remainder: 0,
    done: false,
  }
}

export type Flight = ReturnType<typeof launch>

// Push out of contact, then reflect just the incoming normal velocity.
function bounce(f: Flight, dx: number, dy: number, dz: number, clearance: number, restitution: number) {
  const d = Math.hypot(dx, dy, dz)
  if (d >= clearance || d === 0) return false
  const push = (clearance - d) / d
  f.x += push * dx
  f.y += push * dy
  f.z += push * dz
  const impulse = (1 + restitution) * Math.min(0, f.vx * dx + f.vy * dy + f.vz * dz) / (d * d)
  f.vx -= impulse * dx
  f.vy -= impulse * dy
  f.vz -= impulse * dz
  return true
}

function step(f: Flight) {
  const { x, y, z } = f
  f.time += STEP
  f.x += f.vx * STEP
  f.z += f.vz * STEP
  f.y += (f.vy - 0.5 * GRAVITY * STEP) * STEP
  f.vy -= GRAVITY * STEP

  if (f.z < 0.08 + BALL) {
    const dx = f.x - Math.max(-0.5, Math.min(0.5, f.x))
    const dy = f.y - Math.max(1.93, Math.min(2.59, f.y))
    if (bounce(f, dx, dy, f.z - 0.08, BALL, 0.77)) f.bank = true
    if (f.z < BALL) {
      f.z = BALL
      f.vz = Math.abs(f.vz) * 0.65
    }
  }

  // The nearest point on the circular wire supplies the contact normal,
  // whether the ball hits the lip from above, below, inside or outside.
  const radius = Math.hypot(f.x, f.z - DEPTH)
  if (Math.abs(radius - RIM) < BALL + WIRE) {
    const scale = (radius - RIM) / radius
    if (bounce(f, f.x * scale, f.y - HEIGHT, (f.z - DEPTH) * scale, BALL + WIRE, 0.57)) f.rim = true
  }
  if (!f.points && y >= HEIGHT && f.y < HEIGHT) {
    const u = (y - HEIGHT) / (y - f.y)
    const crossing = Math.hypot(x + u * (f.x - x), z + u * (f.z - z) - DEPTH)
    if (crossing <= RIM - BALL - WIRE) f.points = f.rim || f.bank ? 2 : 3
  }
  if (f.points && f.y > HEIGHT - 0.39) {
    // The narrowing net damps lateral motion as the ball drops through.
    f.vx = (f.vx - 960 * STEP * f.x) * 0.72
    f.vz = (f.vz - 960 * STEP * (f.z - DEPTH)) * 0.72
  }
  // The sofa below the backboard absorbs misses. Near the wall the ball
  // lands on the back cushion, farther out it hits the lower seat.
  const ottoman = f.x > -1.94 && f.x < -0.88 && f.z < 2.12
  const upholstery = ottoman || (f.x > -1.94 && f.x < 1.24 && f.z < 1.1)
  const surface = upholstery ? (f.z < 0.47 ? 0.745 : 0.425) : 0
  if (f.y < surface + BALL && f.vy < 0) {
    f.y = surface + BALL
    f.vy = -f.vy * (upholstery ? 0.21 : 0.55)
    f.vx *= upholstery ? 0.41 : 0.77
    f.vz *= upholstery ? 0.41 : 0.77
  }
  // Allow a high rebound to finish its descent before resetting the shot.
  f.done = (f.time >= 1.5 - 1e-9 && f.y < 1.35) || f.time >= 2.5
}

export function advance(f: Flight, dt: number): void {
  if (f.done || !Number.isFinite(dt) || dt <= 0) return
  f.remainder += dt
  while (!f.done && f.remainder + 1e-10 >= STEP) {
    f.remainder -= STEP
    step(f)
  }
  if (f.done || f.remainder < 1e-10) f.remainder = 0
}
