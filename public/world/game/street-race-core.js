/** Street races stay in the city. All drivers use the same timing beams.
 * Distances are metres along connected traffic lanes, times are simulation seconds. */
import { trafficBodiesOverlap, trafficNetwork, trafficPath, trafficPose } from './traffic-core.js'

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n))
const GRID = 26
const PASS = 3.6
// The front row has an eight-metre head start. Feather first gear there,
// then open the throttle as the cars fan out.
const LAUNCH = 8.25
const SURGE = 14
// Half a car and a coat of paint, kept between the rival and the kerb.
const SKIRT = 1
/**
 * How each of them races when you are close. `cover`: moves across to sit in
 * front of you. `lean`: comes over on you when you are door to door, at that
 * many m/s. `hold`: how quickly a shove is gathered up again.
 */
export const TEMPER = {
  clean: { cover: false, lean: 0, hold: 3.4 },
  cover: { cover: true, lean: 0, hold: 3 },
  rough: { cover: false, lean: 3.6, hold: 4.6 },
}

/** Trim the last straight for runoff. A circuit finishes back on the grid. */
export function streetCourse(graph, traffic, route) {
  if (!Array.isArray(route.nodes) || route.nodes.length < 2) return null
  const network = trafficNetwork(graph)
  const legs = [], gates = []
  let distance = 0
  for (let i = 1; i < route.nodes.length; i++) {
    const path = trafficPath(network, route.nodes[i - 1], route.nodes[i], route.nodes[i + 1], traffic)
    if (!path) return null
    const last = i === route.nodes.length - 1
    const at = last ? (route.loop ? GRID : path.entry - 25) : path.entry
    if (at <= (i === 1 ? GRID : 0) || at > path.entry) return null
    const point = trafficPose(path, at)
    const fx = Math.sin(point.yaw), fz = Math.cos(point.yaw)
    const offset = Math.min(traffic.laneOffset, path.edge.halfWidth - 1.25)
    // Centre each beam across the road. Drivers can choose either lane.
    gates.push({ x: point.x + fz * offset, z: point.z - fx * offset, fx, fz,
      distance: distance + at, halfWidth: path.edge.halfWidth, turn: last ? 'finish' : path.turn })
    // The optional lane is measured from the same beam the player sees.
    const side = route.goldLanes?.[i]
    if (side && !last) gates.at(-1).gold = { center: side * offset, radius: 1.3, length: 22 }
    legs.push({ path, start: distance, end: distance + path.length })
    distance += path.length
  }
  const finish = gates.at(-1).distance
  return { ...route, legs, gates, goldTotal: gates.filter(g => g.gold).length, grid: GRID, finish, length: finish - GRID, limit: 30 + Math.ceil(finish / 8) }
}

// Keep the original duels and their times intact. The same streets host
// larger fields with separate timing sheets at the red smoke.
const EVENTS = {
  heights: { cars: 3, laps: 1, prize: 36 },
  waterfront: { cars: 5, laps: 2, prize: 96 },
  expressway: { cars: 5, laps: 1, prize: 84 },
}

export function streetEvent(graph, traffic, route) {
  const lap = streetCourse(graph, traffic, route)
  const format = EVENTS[route.id]
  if (!lap || !format || (format.laps > 1 && !route.loop)) return null
  const legs = [], gates = []
  for (let i = 0; i < format.laps; i++) {
    const shift = i * lap.length, last = i === format.laps - 1
    for (const leg of lap.legs) {
      // The finish is partway down the first straight. Keep the runoff
      // only on the last lap so there is a single path at the seam.
      legs.push({ ...leg, start: leg.start + shift, end: (last ? leg.end : Math.min(leg.end, lap.finish)) + shift })
    }
    for (const gate of lap.gates) {
      gates.push({ ...gate, distance: gate.distance + shift, turn: !last && gate.turn === 'finish' ? 'straight' : gate.turn })
    }
  }
  const finish = gates.at(-1).distance
  return { ...lap, ...format, legs, gates, finish, length: finish - GRID,
    goldTotal: lap.goldTotal * format.laps, limit: 30 + Math.ceil(finish / 8) }
}

/** Geometry is shared with local traffic, including the eased turns. */
export function streetPose(course, distance, offset = 0) {
  const leg = course.legs.find(l => l.end >= distance) || course.legs.at(-1)
  const at = distance - leg.start
  const p = trafficPose(leg.path, at)
  // A lane offset amplifies every small jump in the sampled turn tangent.
  // Steer along a short chord through the bend instead.
  if (at > leg.path.entry - 1 && turning(leg.path)) {
    const a = trafficPose(leg.path, at - 1)
    const b = trafficPose(leg.path, at + 1)
    p.yaw = Math.atan2(b.x - a.x, b.z - a.z)
  }
  p.x += offset * Math.cos(p.yaw)
  p.z -= offset * Math.sin(p.yaw)
  return p
}

/** Don't move pedestrians or commandeer traffic for an empty starting grid.
 * Try both lanes and, if necessary, stagger the opponent behind the line. */
export function streetGrid(course, clear) {
  if (course.cars > 2) {
    // Stagger the grid ahead of and behind the player on the same straight.
    // Try the opposite lane before abandoning a grid occupied by traffic.
    for (const side of [PASS, 0]) {
      const player = streetPose(course, GRID, side)
      if (!clear(player, false)) continue
      const rivals = []
      const opposite = PASS - side
      // A rival on the driver's shoulder and space to launch up their own lane.
      const slots = [[8, opposite], [0, opposite], [-8, side], [-8, opposite],
        [16, opposite], [-16, side], [-16, opposite], [16, side], [8, side]]
      for (const [stagger, offset] of slots) {
        const distance = GRID + stagger
        const pose = streetPose(course, distance, offset)
        if (!clear(pose, true)) continue
        rivals.push({ ...pose, offset, distance, speed: 0 })
        if (rivals.length === course.cars - 1) return { player, rivals, rival: rivals[0] }
      }
    }
    return null
  }
  for (const behind of [0, 7, 14, 21]) {
    for (const offset of [0, PASS]) {
      const player = streetPose(course, GRID, PASS - offset)
      const rival = streetPose(course, GRID - behind, offset)
      if (clear(player, false) && clear(rival, true)) {
        return { player, rival: { ...rival, offset, distance: GRID - behind, speed: 0 } }
      }
    }
  }
  return null
}

export function startStreet(course, grid) {
  const rivals = (grid.rivals || [grid.rival]).map((start, i) => ({
    ...start, splits: [], slide: 0, twist: 0, pace: 1,
    // Keep the launch lane open before Mina can cover or Gus can lean.
    grudgeAt: course.cars > 2 ? 2 : 0,
    temper: [course.temper, 'clean', 'cover', 'clean'][i],
    launch: start.distance > GRID ? LAUNCH : 11.5,
    targetSpeed: (course.pace + 12) * [1, .92, 1.04, .97][i],
  }))
  return {
    gold: 0, lane: null, refillAt: -Infinity,
    course, stage: 'ready', elapsed: 0, splits: [], rivals, rival: rivals[0],
    rubs: 0, lastRubAt: -Infinity, hit: null,
    x: grid.player.x, z: grid.player.z, distance: GRID, place: 1 + rivals.filter(r => r.distance > GRID).length, settled: false,
  }
}

const ahead = (gate, p) => (gate.x - p.x) * gate.fx + (gate.z - p.z) * gate.fz
const turning = gate => gate.turn === 'left' || gate.turn === 'right'

/** Where the player is across the road, in the same terms as the rival's lane. */
function sideOf(course, distance, car) {
  const line = streetPose(course, distance)
  return (car.x - line.x) * Math.cos(line.yaw) - (car.z - line.z) * Math.sin(line.yaw)
}

/**
 * Someone has shoved the rival: `push` is a velocity in the street, `spin` how
 * hard it turned them. They lose the line and some pace, and gather it up.
 */
export function shoveRival(run, push, spin = 0, index = 0) {
  const r = run.rivals[index]
  const sin = Math.sin(r.yaw), cos = Math.cos(r.yaw)
  r.speed = clamp(r.speed + push.x * sin + push.z * cos, 0, 56)
  r.slide = clamp(r.slide + push.x * cos - push.z * sin, -7, 7)
  r.twist = clamp(r.twist + spin * .3, -.55, .55)
  r.lane = null
}

// Look at the face of the player's car the rival reached. Only motion
// towards that face can shove it. Passing speed along its door cannot.
function playerContact(r, pose, car, dt) {
  const sin = Math.sin(car.yaw), cos = Math.cos(car.yaw)
  const dx = r.x - car.x, dz = r.z - car.z
  const across = dx * cos - dz * sin, along = dx * sin + dz * cos
  const { width = 1.82, length = 4.5 } = car.mesh?.userData || {}
  const door = Math.abs(across) * length > Math.abs(along) * width
  const sign = Math.sign(door ? across : along)
  const normal = door ? { x: cos * sign, z: -sin * sign } : { x: sin * sign, z: cos * sign }
  const rivalSpeed = ((pose.x - r.x) * normal.x + (pose.z - r.z) * normal.z) / dt
  const playerSpeed = sign * (door ? car.lateral || 0 : car.speed)
  return { racer: true, normal, closing: Math.max(0, playerSpeed - rivalSpeed) }
}

/** The opponent can change lanes to clear a stopped car, but can't pass
 * through a solid body. Try both a swerve and a straight stop if boxed in. */
function raceRival(run, r, dt, blocked, car) {
  const { course } = run
  const temper = TEMPER[r.temper] || TEMPER.clean
  const settle = Math.exp(-temper.hold * dt)
  r.twist *= settle
  r.slide *= settle
  if (Math.abs(r.slide) < .05) r.slide = 0
  const gate = course.gates[r.splits.length]
  if (!gate) {
    // Keep the timing line clear for a trailing player.
    const left = course.finish + 22 - r.distance
    if (left <= 0 || r.speed === 0) return
    const speed = Math.min(r.speed, Math.sqrt(36 * left))
    const distance = r.distance + Math.min(left, speed * dt)
    const pose = streetPose(course, distance, r.offset)
    if (blocked(pose)) r.speed = 0
    else Object.assign(r, pose, { distance, speed: distance >= course.finish + 22 ? 0 : speed })
    return
  }
  const gap = gate.distance - r.distance
  // Chase a breakaway on the straights. With clear air ahead take a
  // conservative line into a junction, leaving room for a late pass.
  const margin = run.distance - r.distance
  const pack = course.cars > 2
  const pressure = clamp((margin - 12) / 28, 0, 1)
  const attack = pack ? .72 + .28 * pressure : pressure
  const apex = 7 + 5 * attack
  const braking = 7 + 8 * attack
  const tow = clamp(margin / 115, -.12, .12)
  const cruise = course.pace + (pack ? 1 : -4)
  const chase = Math.max(cruise, (car.speed || 0) + (pack ? 1 : -2)) + 8 * pressure
  const peak = Math.min(r.targetSpeed * (1 + tow), chase) * r.pace
  const leg = course.legs[r.splits.length - 1]
  const corner = leg && leg.end > r.distance && turning(course.gates[r.splits.length - 1])
  let target = corner ? apex : turning(gate) ? Math.min(peak, Math.sqrt(apex ** 2 + 2 * braking * gap)) : peak
  if (r.pace <= 0) target = 0
  const near = (offset, apartFromYou = false) => {
    for (let a = 5; a <= Math.max(17, r.speed + 5); a += 4) {
      const met = blocked(streetPose(course, r.distance + a, offset))
      if (met && !(apartFromYou && met.racer)) return met
    }
  }
  // Shoved wide, they come back to whichever lane is nearer.
  const lane = r.lane ?? (r.offset > PASS / 2 ? PASS : 0)
  // The road runs out here, on both sides of their two lanes.
  const verge = corner ? .6 : Math.max(.6, course.gates[r.splits.length].halfWidth - PASS / 2 - SKIRT)
  // You are not in the way of someone who is coming over on you.
  const shut = near(lane, r.leaning)
  // A player pulling away in the same lane isn't a parked obstacle.
  // Compare forward speeds so oncoming cars still force evasive action.
  const following = shut?.racer ? (car.speed || 0) * Math.cos(car.yaw - r.yaw) : 0
  const catching = shut && (shut.pack ? shut.speed + .5 < target : following < target)
  r.lane = (!corner || r.speed < 2) && catching && !near(PASS - lane) &&
    !blocked(streetPose(course, r.distance, PASS - lane)) ? PASS - lane : lane
  // Keep the grid's eight-metre spacing until a passing lane opens.
  if (shut && r.lane === lane) {
    const pace = shut.pack
      ? shut.speed + clamp((shut.distance - r.distance - 8) * .75, -5, 3)
      : Math.max(6, following)
    target = Math.min(target, Math.max(0, pace))
  }
  // There is no steering out of a slide until it has scrubbed off.
  let rate = 4.6 * (1 - Math.min(1, Math.abs(r.slide)))
  if (!shut && !corner && run.stage === 'racing' && run.elapsed > r.grudgeAt) {
    const lead = r.distance - run.distance
    const side = sideOf(course, run.distance, car)
    const across = side > PASS / 2 ? PASS : 0
    if (temper.cover && lead > 5 && lead < 24 && across !== r.lane && !near(across)) {
      r.lane = across
      r.grudgeAt = run.elapsed + 2.2
    } else if (temper.lean && Math.abs(lead) < 3.4 && Math.abs(side - r.offset) < 3.4) {
      // Door to door: over they come until the two cars touch.
      const over = side > r.offset ? Math.min(PASS + verge, side) : Math.max(-verge, side)
      if (!near(over, true)) {
        r.lane = over
        rate = temper.lean
        r.leaning = true
      }
    }
  }
  if (r.leaning && (Math.abs(r.distance - run.distance) > 4 || run.elapsed <= r.grudgeAt)) { r.leaning = false; r.lane = r.offset > PASS / 2 ? PASS : 0 }
  const accel = run.elapsed < 2 ? r.launch : 8 + (SURGE - 8) * Math.max(attack, clamp(((car.speed || 0) - 19) / 13, 0, 1))
  const speed = r.speed + clamp(target - r.speed, -18 * dt, accel * dt)
  const distance = r.distance + speed * dt
  const offset = clamp(r.offset + r.slide * dt + clamp(r.lane - r.offset, -rate * dt, rate * dt), -verge, PASS + verge)
  const pose = streetPose(course, distance, offset)
  let met = blocked(pose)
  if (met?.racer) {
    // The safety margin can overlap a bumper even after the chassis have
    // separated. Let a leader pull away only if its actual hull clears
    // the player. Recheck traffic, pedestrians and the rest of the pack.
    const ahead = (r.x - car.x) * Math.sin(r.yaw) + (r.z - car.z) * Math.cos(r.yaw)
    if (ahead > 2 && Math.hypot(pose.x - car.x, pose.z - car.z) > Math.hypot(r.x - car.x, r.z - car.z)) {
      met = blocked(pose, 0)
    }
  }
  if (met?.racer) {
    // Touching you: they rub along at your pace, they don't park.
    r.hit = playerContact(r, pose, car, dt)
    r.slide = 0
    r.grudgeAt = run.elapsed + 1.6
    r.speed = Math.max(0, Math.min(speed, Math.max(met.speed, speed - 16 * dt)))
    const held = r.distance + r.speed * dt
    const along = streetPose(course, held, r.offset)
    if (blocked(along) || held >= gate.distance) return
    Object.assign(r, along, { distance: held })
    return
  }
  if (met) {
    if (r.speed > 3 && met.body?.tag === 'vehicle') r.hit = { closing: r.speed, body: met }
    // Don't deadlock behind a parked car just because a forward step is blocked.
    const slide = streetPose(course, r.distance, offset)
    if (offset !== r.offset && !blocked(slide)) Object.assign(r, slide, { offset })
    r.speed = 0
    return
  }
  if (distance >= gate.distance) r.splits.push(run.elapsed + dt * gap / (distance - r.distance))
  Object.assign(r, pose, { speed, distance, offset })
}

// Use the most recent pose of each car, so two passes in a single tick
// cannot reserve the same space. The traffic planner sees these cars too.
function stepField(run, car, dt, blocked) {
  for (const [index, r] of run.rivals.entries()) {
    r.hit = null
    raceRival(run, r, dt, (pose, playerClearance) => {
      const actor = blocked(pose, index, playerClearance)
      if (actor) return actor
      for (const other of run.rivals) {
        if (other === r || Math.abs(other.x - pose.x) > 7 || Math.abs(other.z - pose.z) > 7) continue
        if (trafficBodiesOverlap(pose, other, .35)) return { pack: true, speed: other.speed, distance: other.distance }
      }
    }, car)
  }
  run.hit = run.rival.hit
}

function miss(run, reason) {
  run.stage = 'miss'
  run.reason = reason
}

// Test the segment clipped to the illuminated stretch, including the
// first and last partial ticks. Leaving it and cutting back in can't score.
function followLane(run, gate, car, a, b, contact) {
  const { center, radius, length } = gate.gold
  if ((a > length && b > length) || run.lane === 'miss') return
  const forward = a - b
  if (a <= 0 || forward <= 0 || contact || car.lastImpact > 0 ||
      car.speed < (turning(gate) ? 6 : 12) || (run.lane === null && a < length)) {
    run.lane = 'miss'
    return
  }
  const side = p => (p.x - gate.x) * gate.fz - (p.z - gate.z) * gate.fx - center
  const x = side(run), dx = side(car) - x
  const enter = x + dx * Math.max(0, (a - length) / forward)
  const exit = x + dx * Math.min(1, a / forward)
  run.lane = Math.max(Math.abs(enter), Math.abs(exit)) <= radius ? 'clean' : 'miss'
}

/** Called once per fixed tick after car contacts. Crossing times use the
 * fraction of this tick on the approach side of the timing beam. */
export function stepStreet(run, car, dt, blocked = () => false, contact = false) {
  if (run.stage === 'finish' || run.stage === 'miss' || !(dt > 0) || !Number.isFinite(dt)) return
  if (!car || car.damage >= 1) return miss(run, 'Car out of the race')
  const { course, splits, rivals } = run
  const delta = Math.hypot(car.x - run.x, car.z - run.z)
  if (!Number.isFinite(delta) || delta > dt * 75 + .5) return miss(run, 'Return to the start')
  if (run.stage === 'ready') {
    if (delta < .0001 && !car.pedal) return
    run.stage = 'racing'
  }
  const gate = course.gates[splits.length]
  const a = ahead(gate, run), b = ahead(gate, car)
  if (gate.gold) followLane(run, gate, car, a, b, contact)
  stepField(run, car, dt, blocked)
  run.distance = clamp(gate.distance - b, course.gates[splits.length - 1]?.distance ?? GRID, gate.distance)
  if (a > 0 && b <= 0 && car.speed > 0) {
    const t = a / (a - b)
    const dx = run.x + t * (car.x - run.x) - gate.x
    const dz = run.z + t * (car.z - run.z) - gate.z
    if (Math.abs(dx * gate.fz - dz * gate.fx) <= gate.halfWidth + .35) {
      splits.push(run.elapsed + dt * t)
      if (gate.gold && run.lane === 'clean') {
        run.gold++
        run.refillAt = splits.at(-1)
      }
      run.lane = null
    }
  }
  run.elapsed = splits.length === course.gates.length ? splits.at(-1) : run.elapsed + dt
  run.x = car.x
  run.z = car.z
  if (run.elapsed > course.limit) return miss(run, 'Time up')
  if (splits.length === course.gates.length) {
    run.stage = 'finish'
    run.place = 1 + rivals.filter(r => r.splits.length === splits.length && r.splits.at(-1) < run.elapsed).length
  } else {
    run.place = 1 + rivals.filter(r => r.splits.length === splits.length
      ? r.distance > run.distance : r.splits.length > splits.length).length
  }
}

/** Give a braking cue before a turn. After crossing, keep showing that
 * turn until the car has reached the junction instead of cueing the next one. */
export function streetCue(run, car) {
  const i = run.splits.length
  const gate = run.course.gates[i]
  if (!gate) return null
  const previous = run.course.gates[i - 1]
  const distance = Math.hypot(gate.x - car.x, gate.z - car.z)
  if (ahead(gate, car) <= 0) return { turn: 'missed', distance }
  if (previous && turning(previous) && Math.hypot(previous.x - car.x, previous.z - car.z) < 12) {
    return { turn: previous.turn, distance: 0 }
  }
  const grip = Math.max(6, car.handling?.grip || 9)
  const stopping = Math.max(0, car.speed ** 2 - 81) / (2 * grip * (car.raceProtection ? 1.38 : 1))
  const brake = turning(gate) && car.speed > 11 && distance < stopping + car.speed * .38
  return { turn: gate.turn, distance, brake }
}

export function readStreetRecord(raw, course) {
  try {
    const record = JSON.parse(raw)
    const s = record.splits
    if (Array.isArray(s) && s.length === course.gates.length &&
        s.every((t, i) => Number.isFinite(t) && t > (s[i - 1] || 0) && t <= course.limit)) {
      return { splits: s, won: record.won === true }
    }
  } catch { /* Private and unavailable storage start with a clean grid. */ }
  return null
}

/** Winning a second run still pays. Reporting the same finish twice cannot. */
export function settleStreet(run, record) {
  if (run.stage !== 'finish' || run.settled || run.splits.length !== run.course.gates.length) return null
  run.settled = true
  const win = run.place === 1
  const best = !record || run.elapsed < record.splits.at(-1)
  return {
    // They tip for a good scrap, not for a demolition: three rubs is the most it pays.
    cash: (win ? run.course.prize : Math.ceil(run.course.prize / 5)) + Math.min(3, run.rubs) * 3,
    best, record: { splits: best ? [...run.splits] : record.splits, won: win || !!record?.won },
  }
}
