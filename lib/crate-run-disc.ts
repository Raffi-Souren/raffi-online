/** One reusable pressing. Positions are centres in level pixels. */
export interface Disc {
  x: number
  y: number
  vx: number
  vy: number
  returning: boolean
  age: number
}

const RADIUS = 4
const RANGE = 64
const SPEED = 240
const RETURN_SPEED = 320

type Target = { x: number; y: number; alive: boolean; active?: boolean; squash: number }

export function throwDisc(x: number, y: number, facing: 1 | -1): Disc {
  return { x, y, vx: facing * SPEED, vy: 0, returning: false, age: 0 }
}

/** True when caught. The return can cross a ledge if the runner jumped behind it. */
export function stepDisc(
  disc: Disc,
  dt: number,
  handX: number,
  handY: number,
  solidAt: (x: number, y: number) => boolean,
  enemies: Target[],
  viewLeft = -Infinity,
  viewRight = Infinity,
): boolean {
  // Keep each sweep short enough to see the face of a wall or a moving CD.
  const steps = Math.ceil(dt * RETURN_SPEED / RADIUS)
  for (let i = 0; i < steps; i++) {
    const step = dt / steps
    if (!disc.returning) {
      const direction = Math.sign(disc.vx)
      const travel = Math.min(SPEED * step, RANGE - disc.age * SPEED)
      const front = disc.x + direction * (travel + RADIUS)
      if (solidAt(front, disc.y - RADIUS) || solidAt(front, disc.y + RADIUS)) disc.returning = true
      else disc.x += direction * travel
    }
    if (disc.returning) {
      const dx = handX - disc.x
      const dy = handY - disc.y
      const distance = Math.hypot(dx, dy)
      if (distance <= RADIUS + RETURN_SPEED * step) return true
      disc.vx = RETURN_SPEED * dx / distance
      disc.vy = RETURN_SPEED * dy / distance
      disc.x += disc.vx * step
      disc.y += disc.vy * step
    }
    disc.age += step
    if (disc.age * SPEED >= RANGE) disc.returning = true

    for (const enemy of enemies) {
      if (!enemy.alive || enemy.active === false || enemy.x + 12 <= viewLeft || enemy.x >= viewRight) continue
      if (Math.abs(disc.x - enemy.x - 6) < 6 + RADIUS && Math.abs(disc.y - enemy.y - 6) < 6 + RADIUS) {
        enemy.alive = false
        enemy.squash = 0.45
      }
    }
  }
  return false
}
