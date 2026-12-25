import { trafficBodiesOverlap } from './traffic-core.js'
import { sampleHook } from './hicks-tape-core.js'

// The shared time trial / head-to-head HUD already supplies each cue.
// Keep the useful words when dropping duplicate arrow glyphs on a phone.
export function phoneRaceLine(title, elapsed, hint, race) {
  const seconds = Math.floor(elapsed)
  const clock = elapsed > 0 ? Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0') : ''
  if (+race?.cars > 2) {
    const laps = +race.laps > 1
    if (race.stage === 'ready') return race.cars + ' cars · ' + (laps ? race.laps + ' laps' : 'Sprint') + ' · Gas to go'
    if (race.stage === 'racing') {
      const place = race.place + '/' + race.cars
      const progress = laps ? 'L' + race.lap + '/' + race.laps : race.gate + '/' + race.gates
      const turn = hint.replace('← Left', '←').replace('Right →', '→').replace('↑ Straight', '↑')
        .replace('Brake · ', 'Brake ').replace(' now', '').replace(' m', 'm').replace('Missed gate', 'Missed')
      return [place, progress, clock, turn].filter(Boolean).join(' · ')
    }
  }
  const cue = hint.replace('Gas starts clock', 'Gas to go').replace(/[←↑↶] | →/g, '').replace(/^Brake · (Left|Right)/, (_, turn) => 'Brake ' + turn.toLowerCase())
  return [title, clock, cue].filter(Boolean).join(' · ')
}

/** Hicks Hook. Metres in world space, seconds on the simulation clock.
 * Race along the public spur and around either side of its painted bulb. */
export function hicksCourse(stop, halfWidth) {
  return { ...stop, halfWidth, grid: stop.startZ + 12, exit: stop.z - 32, apex: 5 }
}

export function startHook(course, best = null) {
  return {
    course, best, stage: 'ready', side: 0, elapsed: 0, split: null, braking: false,
    x: course.x, z: course.grid, reason: '', personalBest: false,
    frames: [[0, 0, 0, 0, 0]],
  }
}

const validTime = (time, split) =>
  Number.isFinite(time) && Number.isFinite(split) && split > 0 && split < time && time <= 90

// Per chassis, outside the four campaign slots. Corrupt records and blocked
// storage must never interfere with a drive.
export function readHookBest(raw) {
  try {
    const { time, split } = JSON.parse(raw)
    if (validTime(time, split)) return { time, split }
  } catch { /* no local record */ }
  return null
}

/** The two sides of a single record, shared across cars. Facing south
 * from the grid (+Z), the driver's left is +X at the entry beam. */
export function hookProgress(saved, run) {
  const finish = run?.stage === 'finish' && validTime(run.elapsed, run.split)
  const left = saved === 'left' || saved === 'both' || (finish && run.side === 1)
  const right = saved === 'right' || saved === 'both' || (finish && run.side === -1)
  const unlocked = left && right
  const sides = unlocked ? 'both' : left ? 'left' : right ? 'right' : ''
  const missing = left === right ? '' : left ? 'right' : 'left'
  const detail = unlocked ? '2/2 · Gold record on the grid.' : missing
    ? '1/2 · Enter on the ' + missing + ' for gold.'
    : 'Finish both ways for a gold record on the grid.'
  return { sides, left, right, unlocked, missing, detail }
}

// Approach cues use local X, with the driver's left at positive X.
// Paint only. Both lines stay open and no timing or contact rule uses these marks.
export function hookGrooves(course, missing) {
  const grooves = []
  for (const side of [-1, 1]) {
    const gold = missing === (side === 1 ? 'left' : 'right')
    const width = gold ? .24 : .14
    for (let i = 0; i < 6; i++) {
      const a = i / 6, b = (i + (gold ? .69 : 1)) / 6
      for (const edge of [0, .39]) {
        const point = (t, offset) => [side * (1.29 + edge + 1.67 * t * t + offset), course.grid + 16 + 12 * t]
        grooves.push({ gold, corners: [point(a, 0), point(a, width), point(b, width), point(b, 0)] })
      }
    }
  }
  return grooves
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
  if (run.stage === 'approach' && car.handling) {
    // The predicted stopping distance shrinks as the driver brakes. Hold
    // the cue until the car really reaches the recommended turn speed.
    run.braking = run.braking ? car.speed > hookTurnSpeed(car.handling) + .2 : brakeForHook(c, car)
  }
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
    run.x = c.x + crossingX(c.grid)
    run.z = c.grid
    sampleHook(run, car)
    return
  }
  run.elapsed += dt
  if (run.elapsed > 90) miss(run, 'Time up')
  else sampleHook(run, car)
}

// Leave grip for the turn-in and the change of direction on exit. A
// ten-metre arc midway round the island has room for a truck on either side.
export function hookTurnSpeed(handling) {
  const grip = handling.lateralGrip ?? handling.grip * 1.3
  return Math.min(9, Math.sqrt(10 * grip * .68))
}

/** Early enough to bleed speed before steering. A slower car can go deeper. */
export function brakeForHook(course, car) {
  const speed = Math.max(0, car.speed)
  const brake = Math.max(4, Math.min(car.handling.brake, car.handling.grip))
  const goal = hookTurnSpeed(car.handling)
  const distance = speed * .32 + Math.max(0, speed ** 2 - goal ** 2) / (2 * brake)
  return speed > goal + 1 && car.z + distance >= course.z - 20
}

// Two rows on either side of the junction. Fill from the road outwards.
export function hookBays(c) {
  const bays = []
  for (let column = 0; column < 4; column++) {
    for (const dz of [8, 3.5]) for (const side of [-1, 1]) {
      bays.push({ x: c.x + side * (15.5 + column * 12), z: c.startZ + dz, yaw: -side * Math.PI / 2 })
    }
  }
  return bays
}

/** Plan the entire swap before moving anything. Only cars the player
 * left on the course can be parked. Keep residents and traffic in place. */
export function hookParking(c, ride, current, vehicles, clear) {
  const placements = []
  const grid = { ...ride, x: c.x, z: c.grid, yaw: 0 }
  if (!clear(grid)) return null
  const occupied = vehicles.filter(v => v !== ride)
  const bays = hookBays(c)
  for (const v of occupied) {
    const radius = Math.hypot(v.mesh?.userData?.length || 4.5, v.mesh?.userData?.width || 1.8) / 2
    const dz = v.z - Math.max(c.grid, Math.min(c.z, v.z))
    const blocks = Math.hypot(v.x - c.x, dz) <= c.halfWidth + radius ||
      Math.hypot(v.x - c.x, v.z - c.z) <= c.radius + radius
    if (!blocks) continue
    if (v !== current && (v.occupied || v.traffic || v.missionId || !v.driven)) {
      if (trafficBodiesOverlap(grid, v)) return null
      continue
    }
    const place = bays.find(bay => {
      const parked = { ...bay, mesh: v.mesh }
      return !occupied.some(o => o !== v && trafficBodiesOverlap(parked, o)) &&
        !placements.some(o => trafficBodiesOverlap(parked, o)) && clear(parked)
    })
    if (!place) return null
    placements.push({ ...place, vehicle: v, mesh: v.mesh })
  }
  return placements
}

/** One physical car per chassis. Prefer the driver's own ride (including
 * its paint and tyres), then previous drives and finally parked loaners.
 * Don't pull cars from moving traffic or interrupt a mission. */
export function hookFleet(vehicles, current) {
  const cars = new Map()
  for (const car of vehicles) {
    if (car.kind !== 'car' || car.damage >= 1 || car.missionId ||
        (car !== current && (car.occupied || car.traffic || Math.abs(car.speed) > .01))) continue
    const previous = cars.get(car.archetypeId)
    if (!previous || car === current ||
        (previous !== current && !previous.driven && car.driven)) cars.set(car.archetypeId, car)
  }
  return [...cars.values()].sort((a, b) => b.handling.topSpeed - a.handling.topSpeed)
}

/** The same footprint has to clear the start and every parking space. */
export function hookClearance(car, obstacles) {
  return obstacles.every(o => !trafficBodiesOverlap(car, {
    x: o.x, z: o.z, yaw: -(o.ry || 0),
    width: o.w || 2 * (o.hx || o.r), length: o.d || 2 * (o.hz || o.r),
  }))
}
