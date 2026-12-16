/** Hicks Hook. Metres in world space, seconds on the simulation clock.
 * Race along the public spur and around either side of its painted bulb. */
export function hicksCourse(stop, halfWidth) {
  return { ...stop, halfWidth, grid: stop.startZ + 12, exit: stop.z - 32, apex: 5 }
}

export function startHook(course, best = null) {
  return {
    course, best, stage: 'ready', side: 0, elapsed: 0, split: null,
    x: course.x, z: course.grid, reason: '', personalBest: false,
  }
}

// Per chassis, outside the four campaign slots. Corrupt records and blocked
// storage must never interfere with a drive.
export function readHookBest(raw) {
  try {
    const { time, split } = JSON.parse(raw)
    if (Number.isFinite(time) && Number.isFinite(split) && split > 0 && split < time && time <= 90)
      return { time, split }
  } catch { /* no local record */ }
  return null
}

function miss(run, reason) {
  run.stage = 'miss'
  run.reason = reason
}

/** Sample after contact resolution. Interpolate both timing beams so a
 * finish between ticks counts equally on fast and slow displays. */
export function stepHook(run, car, dt) {
  if (run.stage === 'miss' || run.stage === 'finish' || dt <= 0) return
  const { course: c, x, z } = run
  const dx = car.x - x, dz = car.z - z
  const offset = car.x - c.x
  const distance = Math.hypot(offset, car.z - c.z)
  if (!Number.isFinite(distance) || Math.hypot(dx, dz) > dt * 75 + .5) return miss(run, 'Restart from the line')
  if (car.lastImpact > 1) return miss(run, 'Contact · brake earlier')
  if (car.speed < -.5 || car.z < c.grid - 1) return miss(run, 'Keep it in forward gear')
  // A centre over a kerb or outside the painted rim invalidates the line.
  if (distance > c.radius && (car.z >= c.z || Math.abs(offset) > c.halfWidth))
    return miss(run, 'Outside the paint')
  // A chord through the rim also counts, even if both samples sit outside it.
  const length2 = dx * dx + dz * dz
  const along = length2 ? Math.max(0, Math.min(1, ((c.x - x) * dx + (c.z - z) * dz) / length2)) : 0
  if (Math.hypot(x + dx * along - c.x, z + dz * along - c.z) < c.apex)
    return miss(run, 'Keep outside amber')
  if (run.stage === 'ready') {
    if (car.z <= c.grid && car.speed <= 0) return
    run.stage = 'approach'
  }
  run.x = car.x
  run.z = car.z
  const crossingX = beam => x + dx * (beam - z) / dz - c.x
  const crossingTime = beam => run.elapsed + dt * (beam - z) / dz
  if (run.stage === 'approach' && z < c.z && car.z >= c.z) {
    const line = crossingX(c.z)
    if (Math.abs(line) < c.apex) return miss(run, 'Pick a side of the island')
    run.side = Math.sign(line)
    run.stage = 'round'
  } else if (run.stage === 'round') {
    if (car.z < c.z) return miss(run, 'Round the far tip')
    if (car.z >= c.z + c.apex) run.stage = 'return'
  } else if (run.stage === 'return' && z > c.z && car.z <= c.z) {
    if (crossingX(c.z) * run.side > -c.apex) return miss(run, 'Use the opposite lane')
    run.stage = 'exit'
  } else if (run.stage === 'exit' && z > c.exit && car.z <= c.exit) {
    if (Math.cos(car.yaw) > -.9 || Math.abs(car.lateral) > 2 || car.speed <= 0)
      return miss(run, 'Straighten before the mint bars')
    run.split = crossingTime(c.exit)
    run.stage = 'straight'
  } else if (run.stage === 'straight' && z > c.grid && car.z <= c.grid) {
    if (Math.cos(car.yaw) >= 0 || car.speed <= 0) return miss(run, 'Cross nose first')
    const time = crossingTime(c.grid)
    if (time > 90) return miss(run, 'Time up')
    run.stage = 'finish'
    run.elapsed = time
    run.personalBest = !run.best || time < run.best.time
    return
  }
  run.elapsed += dt
  if (run.elapsed > 90) miss(run, 'Time up')
}

/** Early enough to bleed speed before steering. A slower car can go deeper. */
export function brakeForHook(course, car) {
  const speed = Math.max(0, car.speed)
  const brake = Math.max(4, Math.min(car.handling.brake, car.handling.grip))
  const distance = speed * .32 + Math.max(0, speed ** 2 - 81) / (2 * brake)
  return speed > 10 && car.z + distance >= course.z - 20
}
