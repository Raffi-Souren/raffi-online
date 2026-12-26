import { cupDrive, type CupDrive } from "./borough-cup-engine"

export const CIRCUIT_LENGTH = 1350
export const RACE_LAPS = 3
export const CIRCUIT_RUNOFF = CIRCUIT_LENGTH * RACE_LAPS + 110
export const ROAD_HALF_WIDTH = 8
export const TOP_SPEED = 46
export const DRIFT_READY = 0.65
export const DRAFT_TIME = 1.05
const DRAFT_COOLDOWN = 4.5

export type RaceStatus = "ready" | "countdown" | "racing" | "paused" | "finished"
export type BoostSource = "drift" | "record" | "slingshot"

export interface KartInput {
  steer: number
  throttle: boolean
  brake: boolean
  drift: boolean
  bend: number
}

export interface Rival {
  name: string
  color: number
  distance: number
  lane: number
  pace: number
  speed: number
  boost: number
  pickups: number
}

interface KartPose {
  distance: number
  lane: number
}

interface KartImpact {
  time: number
  strength: number
  /** Rival on the left or right, zero for bumper contact. */
  side: -1 | 0 | 1
  rear: boolean
  rivalIndex: number
}

export interface RaceState {
  cup?: CupDrive
  status: RaceStatus
  countdown: number
  distance: number
  lane: number
  lateralSpeed: number
  speed: number
  elapsed: number
  boost: number
  boostDuration: number
  boostSource: BoostSource | null
  draftTarget: number
  draftCharge: number
  draftCooldown: number
  slingshots: number
  driftCharge: number
  wasDrifting: boolean
  lapTimes: number[]
  lapStarted: number
  pickups: number
  collected: Set<string>
  contact: number
  lastImpact: KartImpact | null
  rivals: Rival[]
}

export const PICKUPS = Array.from({ length: 12 }, (_, index) => ({
  distance: 130 + Math.floor(index / 3) * 310,
  lane: ((index % 3) - 1) * 4.5,
}))

export function createRace(round?: number): RaceState {
  return {
    cup: round === undefined ? undefined : cupDrive(round),
    status: "ready",
    countdown: 3,
    distance: 0,
    lane: 0,
    lateralSpeed: 0,
    speed: 0,
    elapsed: 0,
    boost: 0,
    boostDuration: 0,
    boostSource: null,
    draftTarget: -1,
    draftCharge: 0,
    draftCooldown: 0,
    slingshots: 0,
    driftCharge: 0,
    wasDrifting: false,
    lapTimes: [],
    lapStarted: 0,
    pickups: 0,
    collected: new Set(),
    contact: 0,
    lastImpact: null,
    rivals: [
      { name: "Disco", color: 0xffbc44, distance: 8, lane: -4.5, pace: 44.4 },
      { name: "Juno", color: 0xba86eb, distance: 15, lane: 4.5, pace: 44.9 },
      { name: "Bodega", color: 0xf36d57, distance: 22, lane: -4.5, pace: 45.3 },
      { name: "Metro", color: 0x49ba8f, distance: 29, lane: 4.5, pace: 45.7 },
      { name: "Frankie", color: 0xf18bb8, distance: 36, lane: 0, pace: TOP_SPEED },
    ].map((rival) => ({ ...rival, speed: 0, boost: 0, pickups: 0 })),
  }
}

export function racePosition(race: RaceState): number {
  return 1 + race.rivals.filter((rival) => rival.distance > race.distance).length
}

export function currentLap(race: RaceState): number {
  return Math.min(RACE_LAPS, Math.floor(race.distance / CIRCUIT_LENGTH) + 1)
}

export function formatRaceTime(seconds: number): string {
  const minutes = Math.floor(seconds / 60)
  return `${minutes}:${(seconds % 60).toFixed(2).padStart(5, "0")}`
}

// Sample the actual crossing, including when the kart steers past the edge
// of the pickup in the remainder of the frame.
function crossedPickup(before: number, lane: number, kart: RaceState | Rival, distance: number, target: number) {
  if (before >= distance || kart.distance < distance) return false
  const fraction = (distance - before) / (kart.distance - before)
  return Math.abs(lane + (kart.lane - lane) * fraction - target) < 2
}

function boost(race: RaceState, source: BoostSource, seconds: number) {
  if (race.boost >= seconds) return
  race.boost = race.boostDuration = seconds
  race.boostSource = source
}

// Both the track arrows and the simulation use this window. Bumping a kart
// or following a rival a lap ahead cannot charge a slingshot.
export function inDraftRange(race: RaceState, rival: Rival) {
  const gap = rival.distance - race.distance
  return gap >= 3.4 && gap <= 19 && rival.distance < CIRCUIT_LENGTH * RACE_LAPS
}

function updateDraft(race: RaceState, driving: boolean, dt: number) {
  race.draftCooldown = Math.max(0, race.draftCooldown - dt)
  race.draftTarget = -1
  if (driving && race.speed >= 20 && !race.draftCooldown && !race.boost) {
    let nearest = Infinity
    race.rivals.forEach((rival, index) => {
      if (inDraftRange(race, rival) && Math.abs(rival.lane - race.lane) <= 1.2 && rival.distance < nearest) {
        race.draftTarget = index
        nearest = rival.distance
      }
    })
  }
  // Allow small steering corrections. Coasting, braking or charging a drift
  // breaks the tow, so boosts never accumulate just by riding a bumper.
  if (race.draftTarget === -1) {
    race.draftCharge = driving && !race.boost ? Math.max(0, race.draftCharge - dt * 1.8) : 0
    return
  }
  race.draftCharge += dt
  if (race.draftCharge + 1e-9 < DRAFT_TIME) return
  boost(race, "slingshot", 1.15)
  race.slingshots++
  race.draftCooldown = DRAFT_COOLDOWN
  race.draftCharge = 0
  race.draftTarget = -1
}

// Centre spacing for the actual kart (rear wing to nose, tire to tire).
export const KART_LENGTH = 2.95
export const KART_WIDTH = 2.4

function circuitGap(distance: number) {
  return distance - CIRCUIT_LENGTH * Math.round(distance / CIRCUIT_LENGTH)
}

type Kart = KartPose & { speed: number }

// Give each kart half a sideways shove. If the rail or the limit of a
// rival's steering travel is in the way, the other kart takes the rest.
function sideRoom(race: RaceState | SprintState, kart: Kart, before: KartPose, direction: number, dt: number) {
  const circuit = "rivals" in race
  const corner = circuit ? null : sprintCornerAt(before.distance, race.track)
  const edge = circuit
    ? (kart === race ? 10.5 : 7)
    : corner && Math.sign(corner.curvature) === direction ? corner.insideEdge : SPRINT_EDGE
  const room = edge - kart.lane * direction
  if (kart === race) return Math.max(0, room)
  return Math.max(0, Math.min(room, (circuit ? 5.2 : 7) * dt - (kart.lane - before.lane) * direction))
}

/**
 * Resolve on the track before awarding a pass, split or pickup. Use the face
 * crossed since the previous step: a boost into a bumper cannot flip the
 * order, while two karts rubbing tires can still race past each other.
 */
function resolveContact(
  a: Kart, b: Kart, fromA: KartPose, fromB: KartPose, dt: number,
  race: RaceState | SprintState, rivalIndex: number, curvature: number,
) {
  const circuit = "rivals" in race
  const gap = circuit ? circuitGap(b.distance - a.distance) : b.distance - a.distance
  const across = b.lane - a.lane
  if (Math.abs(across) >= KART_WIDTH - 1e-8 || Math.abs(gap) > 4.5) return false
  // Distance follows the road centre. Two karts on the shorter inside arc
  // need a larger centre-line interval to leave the same space at the nose.
  if (!circuit && gap) {
    // Across a turn boundary, only part of the gap is curved.
    const lo = Math.min(a.distance, b.distance), hi = Math.max(a.distance, b.distance)
    const corner = race.track.corners.find(({ start, end }) => lo < end && hi > start)
    curvature = corner ? corner.curvature * (Math.min(hi, corner.end) - Math.max(lo, corner.start)) / Math.abs(gap) : 0
  }
  const arc = Math.max(0.66, Math.min(1.34, 1 - curvature * (a.lane + b.lane) / 2))
  const length = KART_LENGTH / arc
  if (Math.abs(gap) >= length - 1e-8) return false
  const oldGap = circuit ? circuitGap(fromB.distance - fromA.distance) : fromB.distance - fromA.distance
  const oldAcross = fromB.lane - fromA.lane
  const bumper = Math.abs(oldGap) >= length - 1e-7 ||
    (Math.abs(oldAcross) < KART_WIDTH - 1e-7 && Math.abs(oldGap) > Math.abs(oldAcross))
  let side: -1 | 0 | 1 = 0
  let closing: number
  if (bumper) {
    const behind = oldGap >= 0 ? a : b
    const ahead = oldGap >= 0 ? b : a
    // Use only the trailing kart's unused travel. Never rewind a lap or a
    // ghost sample, or warp the leading kart forward over a finish line.
    const overlap = length - gap * (oldGap >= 0 ? 1 : -1)
    behind.distance = Math.max((oldGap >= 0 ? fromA : fromB).distance, behind.distance - overlap)
    closing = Math.max(0, behind.speed - ahead.speed)
    behind.speed -= 0.85 * closing
    ahead.speed += 0.4 * closing
  } else {
    side = oldAcross < 0 ? -1 : 1
    closing = Math.max(0, (oldAcross - across) * side / dt)
    const overlap = KART_WIDTH - across * side
    const aRoom = sideRoom(race, a, fromA, -side, dt)
    const bRoom = sideRoom(race, b, fromB, side, dt)
    const push = Math.min(aRoom, Math.max(overlap / 2, overlap - bRoom))
    a.lane -= side * push
    b.lane += side * (overlap - push)
    if (a === race && !race.contact && race.lateralSpeed * side > 0) {
      race.lateralSpeed = -side * Math.min(1.6, closing * 0.25)
    }
  }

  if (a !== race) return true
  // Keep solving sustained pressure, but only one jolt per rub.
  if (!race.contact && closing > 0.1) {
    if (side) {
      race.speed = Math.max(0, race.speed - Math.min(3, closing * 0.45))
      b.speed = Math.max(0, b.speed - Math.min(1, closing * 0.15))
    }
    race.lastImpact = { time: race.elapsed, strength: Math.min(1, closing / (side ? 9 : 20)), side, rear: bumper && oldGap < 0, rivalIndex }
    if (!circuit) race.events.push("bump")
  }
  race.contact = 0.4
  return true
}

/** Bounded steps keep the same handling at different display refresh rates. */
export function stepRace(race: RaceState, input: KartInput, delta: number, bendAt?: (distance: number) => number): void {
  const dt = Math.max(0, Math.min(delta, 0.05))
  const cup = race.cup
  if (!cup) return driveTick(race, input, dt)
  if (race.status !== "countdown" && race.status !== "racing") return
  cup.remainder += dt
  const tick = 1 / 60
  while (cup.remainder + 1e-10 >= tick) {
    cup.remainder -= tick
    driveTick(race, bendAt ? { ...input, bend: bendAt(race.distance) } : input, tick)
  }
}

function driveTick(race: RaceState, input: KartInput, dt: number) {
  const cup = race.cup
  if (race.status === "countdown") {
    if (cup) {
      if (!input.throttle || input.brake) cup.launch = false
      else if (!cup.gas && race.countdown <= 1) cup.launch = true
      cup.gas = input.throttle
    }
    race.countdown -= dt
    if (race.countdown <= 0) {
      race.status = "racing"
      if (cup?.launch) race.speed = 22
    }
    return
  }
  if (race.status !== "racing" || dt === 0) return

  race.elapsed += dt
  race.boost = Math.max(0, race.boost - dt)
  if (!race.boost) race.boostSource = null
  const drifting = input.drift && (Math.abs(input.steer) > 0.15 || (!!cup && race.wasDrifting)) && race.speed > 19
  if (cup) {
    cup.hop = Math.max(0, cup.hop - dt)
    cup.pulse = Math.max(0, cup.pulse - dt)
    if (cup.use && cup.held) {
      cup.held = false
      cup.pulse = .6
      cup.hits = 0
      for (const rival of race.rivals) {
        const gap = rival.distance - race.distance
        if (gap > 0 && gap <= 36 && rival.distance < CIRCUIT_LENGTH * RACE_LAPS) {
          rival.speed *= .65
          cup.hits++
        }
      }
      boost(race, "record", 1.75)
    }
    cup.use = false
    if (drifting && !race.wasDrifting) {
      cup.direction = Math.sign(input.steer)
      cup.hop = .24
      cup.cut = false
    }
    if (drifting && !cup.cut && race.driftCharge > .24 && input.steer * cup.direction < -.35) {
      cup.cut = true
      race.driftCharge += .44
    }
  }
  if (drifting) {
    race.driftCharge = Math.min(1.6, race.driftCharge + dt)
  } else if (race.wasDrifting) {
    if (race.driftCharge >= DRIFT_READY) boost(race, "drift", 0.8 + race.driftCharge * 0.8)
    race.driftCharge = 0
  }
  race.wasDrifting = drifting

  const offRoad = Math.abs(race.lane) > ROAD_HALF_WIDTH - 0.4
  const limit = offRoad ? 23 : race.boost > 0 ? 63 : TOP_SPEED
  const acceleration = input.brake ? -42 : input.throttle ? 24 : -12
  if (race.speed > limit) {
    race.speed = Math.max(limit, race.speed - dt * (input.brake ? 42 : offRoad ? 48 : 17))
  } else {
    race.speed = Math.max(0, Math.min(limit, race.speed + acceleration * dt))
  }

  const steering = Math.max(-1, Math.min(1, input.steer))
  const steeringGrip = Math.min(1, race.speed / 15)
  const previousLane = race.lane
  // A held slide keeps carving even when the stick crosses neutral. Opposite
  // lock opens the arc and charges the exit without snapping the kart around.
  const aim = cup && drifting ? cup.direction * .48 + steering * .52 : steering
  const target = aim * (drifting ? 6.4 : 5.2) * steeringGrip
    - input.bend * Math.pow(race.speed / TOP_SPEED, 2) * 1.4
  // Integrate the tire response over the step. Loose rear tires take longer
  // to change direction, while a clean line retains the same steering speed.
  const response = drifting ? 0.125 : 0.055
  const difference = race.lateralSpeed - target
  const change = difference * (1 - Math.exp(-dt / response))
  if (race.speed === 0) race.lateralSpeed = 0
  else {
    race.lane += target * dt + change * response
    race.lateralSpeed -= change
  }
  if (Math.abs(race.lane) > 10.5) {
    race.lane = Math.sign(race.lane) * 10.5
    race.lateralSpeed = 0
    race.speed = Math.min(race.speed, 16)
  }

  const previousDistance = race.distance
  const arc = cup && !offRoad ? Math.max(.86, Math.min(1.14, 1 - input.bend * previousLane / 56)) : 1
  race.distance = Math.min(CIRCUIT_LENGTH * RACE_LAPS, race.distance + race.speed * dt / arc)
  const beforeKarts = [{ distance: previousDistance, lane: previousLane }, ...race.rivals.map(({ distance, lane }) => ({ distance, lane }))]
  const lapIndex = Math.floor(previousDistance / CIRCUIT_LENGTH)
  const traffic = [race, ...race.rivals]
  for (let i = 0; i < race.rivals.length; i++) {
    const rival = race.rivals[i]
    const before = rival.distance
    const rivalLap = Math.floor(before / CIRCUIT_LENGTH)
    const lapDistance = before % CIRCUIT_LENGTH
    const nextRow =
      PICKUPS.find((pickup) => pickup.distance > lapDistance)?.distance ?? PICKUPS[0].distance + CIRCUIT_LENGTH
    const approach = nextRow - lapDistance
    const baseLane = i === 4 ? 0 : i % 2 === 0 ? -4.5 : 4.5
    // Hold a clean line through record rows. The less experienced drivers
    // occasionally run wide; every boost still requires crossing a pickup.
    const missedRow = i < 2 && (Math.floor(nextRow / 310) + rivalLap + i) % 4 === 0
    let targetLane = baseLane + Math.sin(before / 105 + i) * 0.35
    if (missedRow && approach < 70) targetLane = Math.sign(baseLane) * 7

    const ahead = traffic.find((other) => {
      const gap = circuitGap(other.distance - before)
      return other !== rival && other.distance < CIRCUIT_RUNOFF && gap > 0 &&
        gap < Math.max(15, (rival.speed - other.speed) * 0.65) && Math.abs(other.lane - targetLane) < KART_WIDTH
    })
    if (ahead && (approach > 32 || ahead.speed < 20)) {
      targetLane = ahead.lane > 0 ? ahead.lane - 2.8 : ahead.lane + 2.8
    }
    targetLane = Math.max(-7, Math.min(7, targetLane))
    rival.lane += Math.max(-5.2 * dt, Math.min(5.2 * dt, targetLane - rival.lane))

    rival.boost = Math.max(0, rival.boost - dt)
    const rivalLimit = rival.boost > 0 ? 63 : rival.pace - (cup ? (4 - cup.round) * .65 : 0)
    // Shared acceleration and boost ceiling make passes earnable. Pace never
    // depends on the gap to the player, and distance only advances by speed.
    rival.speed =
      rival.speed > rivalLimit
        ? Math.max(rivalLimit, rival.speed - 17 * dt)
        : Math.min(rivalLimit, rival.speed + 24 * dt)
    rival.distance += rival.speed * dt
  }

  race.contact = Math.max(0, race.contact - dt)
  // trackBend returns seven times the heading change over eight metres.
  const curvature = input.bend / (7 * 8)
  // A pack braking together can close a gap we already resolved. Propagate
  // that correction back through the queue, stopping as soon as it clears.
  for (let pass = 0; pass < traffic.length; pass++) {
    let touched = false
    for (let i = 0; i < traffic.length; i++) {
      if (traffic[i].distance >= CIRCUIT_RUNOFF) continue
      for (let j = i + 1; j < traffic.length; j++) {
        if (traffic[j].distance >= CIRCUIT_RUNOFF) continue
        if (resolveContact(traffic[i], traffic[j], beforeKarts[i], beforeKarts[j], dt, race, j - 1, i === 0 ? curvature : 0)) touched = true
      }
    }
    if (!touched) break
  }
  for (let i = 0; i < PICKUPS.length; i++) {
    const pickup = PICKUPS[i]
    const absoluteDistance = lapIndex * CIRCUIT_LENGTH + pickup.distance
    const key = `${lapIndex}-${i}`
    if (crossedPickup(previousDistance, previousLane, race, absoluteDistance, pickup.lane) && !race.collected.has(key)) {
      race.collected.add(key)
      race.pickups++
      if (cup && pickup.lane === 0 && !cup.held) cup.held = true
      else boost(race, "record", 1.65)
    }
  }

  for (let i = 0; i < race.rivals.length; i++) {
    const rival = race.rivals[i]
    const { distance: before, lane: laneBefore } = beforeKarts[i + 1]
    const rivalLap = Math.floor(before / CIRCUIT_LENGTH)
    for (const pickup of PICKUPS) {
      const absoluteDistance = rivalLap * CIRCUIT_LENGTH + pickup.distance
      if (crossedPickup(before, laneBefore, rival, absoluteDistance, pickup.lane)) {
        rival.boost = Math.max(rival.boost, 1.65)
        rival.pickups++
      }
    }
  }

  updateDraft(race, !race.contact && input.throttle && !input.brake && !drifting && Math.abs(race.lane) <= ROAD_HALF_WIDTH - 0.4, dt)
  if (Math.floor(race.distance / CIRCUIT_LENGTH) > lapIndex) {
    race.lapTimes.push(race.elapsed - race.lapStarted)
    race.lapStarted = race.elapsed
  }
  if (race.distance >= CIRCUIT_LENGTH * RACE_LAPS) race.status = "finished"
}

// ------------------------------------------------------------------ sprint
// Race for the Last Record: one point-to-point run along the waterfront
// against one rival. The step is fixed at 240 Hz, so 30, 60 and 120 Hz
// displays drive exactly the same race. Progress along the centre line
// depends on the lane through a bend: the inside of a corner is genuinely
// shorter than the outside, and the tighter the bend, the more it matters.

export const SPRINT_STEP = 1 / 240
export const SPRINT_COUNTDOWN = 1.2
export const SPRINT_EDGE = 7.6
export const SPRINT_RIVAL_TOP = 46.8
const SPRINT_BOOST_TOP = 63
const SPRINT_DRIFT_TOP = 43.5
const SPRINT_SLIDE = 0.05
const SPRINT_GRIP_RECOVERY = 0.3
const SPRINT_DRAFT_COOLDOWN = 4
const SPRINT_DRAFT_HOLD = 2.4
const GHOST_RATE = 15

export type SprintCornerId = "pier" | "bridge" | "fulton-in" | "fulton-out" | "shop"
export type SprintLine = "inside" | "middle" | "wide"

export interface SprintCorner {
  id: SprintCornerId
  start: number
  end: number
  apex: number
  /** Signed: above zero the road bends right, so the inside is at a positive lane. */
  curvature: number
  /** How far toward the inside you can go before the bollards or kerb. */
  insideEdge: number
}

export interface SprintSector {
  id: "pier" | "bridge" | "fulton" | "shop"
  name: string
  end: number
}

export interface SprintPad {
  id: string
  distance: number
  lane: number
  /** Seconds of boost: a full crate at the pier, a few loose 45s at Old Fulton. */
  boost: number
}

export interface SprintTrack {
  id: string
  length: number
  segments: { start: number; length: number; curvature: number }[]
  corners: SprintCorner[]
  sectors: SprintSector[]
  pads: SprintPad[]
}

const PIECES: ({ length: number } | { corner: SprintCornerId; radius: number; degrees: number; turn: 1 | -1; insideEdge: number })[] = [
  { length: 190 },
  { corner: "pier", radius: 22, degrees: 165, turn: -1, insideEdge: 6.4 },
  { length: 140 },
  { corner: "bridge", radius: 95, degrees: 70, turn: 1, insideEdge: SPRINT_EDGE },
  { length: 480 },
  { corner: "fulton-in", radius: 30, degrees: 60, turn: -1, insideEdge: 6.6 },
  { length: 25 },
  { corner: "fulton-out", radius: 30, degrees: 60, turn: 1, insideEdge: 6.6 },
  { length: 190 },
  { corner: "shop", radius: 40, degrees: 90, turn: -1, insideEdge: 6.8 },
  { length: 140 },
]

function buildSprintTrack(): SprintTrack {
  const segments: SprintTrack["segments"] = []
  const corners: SprintCorner[] = []
  let start = 0
  for (const piece of PIECES) {
    if ("corner" in piece) {
      const length = piece.radius * piece.degrees * Math.PI / 180
      const curvature = piece.turn / piece.radius
      segments.push({ start, length, curvature })
      corners.push({ id: piece.corner, start, end: start + length, apex: start + length / 2, curvature, insideEdge: piece.insideEdge })
      start += length
    } else {
      segments.push({ start, length: piece.length, curvature: 0 })
      start += piece.length
    }
  }
  const corner = (id: SprintCornerId) => corners.find((entry) => entry.id === id)!
  const pier = corner("pier"), fultonOut = corner("fulton-out")
  return {
    id: "waterfront-1",
    length: start,
    segments,
    corners,
    sectors: [
      { id: "pier", name: "the pier", end: pier.end + 140 },
      { id: "bridge", name: "the bridge", end: corner("bridge").end + 480 },
      { id: "fulton", name: "Old Fulton", end: fultonOut.end + 80 },
      { id: "shop", name: "the shop corner", end: start },
    ],
    // Each stack sits on the outside of its bend: the long way round pays.
    pads: [
      { id: "pier-vinyl", distance: pier.apex, lane: -Math.sign(pier.curvature) * 5.6, boost: 2.2 },
      { id: "fulton-vinyl", distance: fultonOut.apex, lane: -Math.sign(fultonOut.curvature) * 5.6, boost: 1.2 },
    ],
  }
}

export const SPRINT_TRACK = buildSprintTrack()

export function sprintCurvature(distance: number, track = SPRINT_TRACK): number {
  for (const segment of track.segments) {
    if (distance < segment.start + segment.length) return distance < segment.start ? 0 : segment.curvature
  }
  return 0
}

export function sprintCornerAt(distance: number, track = SPRINT_TRACK): SprintCorner | null {
  return track.corners.find((corner) => distance >= corner.start && distance < corner.end) ?? null
}

export function sprintSectorAt(distance: number, track = SPRINT_TRACK): number {
  const index = track.sectors.findIndex((sector) => distance < sector.end)
  return index === -1 ? track.sectors.length - 1 : index
}

/** Where the lane sits relative to this bend: toward its inside or swung wide. */
export function classifyLine(corner: SprintCorner, lane: number): SprintLine {
  const inside = Math.sign(corner.curvature) * lane
  return inside > 3 ? "inside" : inside < -3 ? "wide" : "middle"
}

export interface SprintRival {
  name: string
  color: number
  distance: number
  lane: number
  speed: number
  boost: number
  braking: boolean
  vinyl: string[]
  splits: (number | null)[]
  finishTime: number | null
}

export interface SprintSectorStats {
  scrapes: number
  vinyl: number
  driftBoosts: number
  /** Drifts let go before they were charged: no boost. */
  fizzles: number
  slingshots: number
  /** Tows that charged and then faded because you never swung out. */
  towsLost: number
  brakeTime: number
}

export interface SprintState {
  mode: "sprint"
  track: SprintTrack
  status: RaceStatus
  countdown: number
  accumulator: number
  distance: number
  lane: number
  lateralSpeed: number
  speed: number
  elapsed: number
  grip: number
  boost: number
  boostDuration: number
  boostSource: BoostSource | null
  driftCharge: number
  wasDrifting: boolean
  draftCharge: number
  draftReady: boolean
  draftHold: number
  draftCooldown: number
  inWake: boolean
  slingshots: number
  scrapes: number
  scrapeCooldown: number
  lastScrape: number
  contact: number
  lastImpact: KartImpact | null
  rivalAtFinish: KartPose | null
  vinyl: string[]
  splits: (number | null)[]
  lines: Partial<Record<SprintCornerId, SprintLine>>
  cornerScrapes: Partial<Record<SprintCornerId, number>>
  cleanExits: SprintCornerId[]
  lastCleanExit: number
  passes: number
  closePasses: number
  lastPass: number
  sectorStats: SprintSectorStats[]
  finishTime: number | null
  rival: SprintRival
  ghost: number[]
  ghostClock: number
  /** What happened during the last call to stepSprint, for sound and screen effects. */
  events: string[]
}

export function createSprint(track = SPRINT_TRACK): SprintState {
  return {
    mode: "sprint",
    track,
    status: "ready",
    countdown: SPRINT_COUNTDOWN,
    accumulator: 0,
    distance: 0,
    lane: -2.6,
    lateralSpeed: 0,
    speed: 0,
    elapsed: 0,
    grip: 1,
    boost: 0,
    boostDuration: 0,
    boostSource: null,
    driftCharge: 0,
    wasDrifting: false,
    draftCharge: 0,
    draftReady: false,
    draftHold: 0,
    draftCooldown: 0,
    inWake: false,
    slingshots: 0,
    scrapes: 0,
    scrapeCooldown: 0,
    lastScrape: -Infinity,
    contact: 0,
    lastImpact: null,
    rivalAtFinish: null,
    vinyl: [],
    splits: track.sectors.map(() => null),
    lines: {},
    cornerScrapes: {},
    cleanExits: [],
    lastCleanExit: -Infinity,
    passes: 0,
    closePasses: 0,
    lastPass: -Infinity,
    sectorStats: track.sectors.map(() => ({ scrapes: 0, vinyl: 0, driftBoosts: 0, fizzles: 0, slingshots: 0, towsLost: 0, brakeTime: 0 })),
    finishTime: null,
    rival: {
      name: "Tess",
      color: 0xe8692f,
      distance: 0,
      lane: 2.6,
      speed: 0,
      boost: 0,
      braking: false,
      vinyl: [],
      splits: track.sectors.map(() => null),
      finishTime: null,
    },
    ghost: [0, -2.6],
    ghostClock: 0,
    events: [],
  }
}

/** Tess's habits, by where she is on the road. The same every race, so they can be learned. */
export function rivalPlan(distance: number, track = SPRINT_TRACK): { lane: number; speed: number } {
  const corner = (id: SprintCornerId) => track.corners.find((entry) => entry.id === id)!
  const pier = corner("pier"), bridge = corner("bridge"), fultonIn = corner("fulton-in")
  const fultonOut = corner("fulton-out"), shop = corner("shop")
  // She cannot pass up a stack of vinyl: wide at the pier and the second half of Old Fulton.
  if (distance < pier.start - 70) return { lane: 2.6, speed: SPRINT_RIVAL_TOP }
  if (distance < pier.apex + 6) return { lane: 5.6, speed: SPRINT_RIVAL_TOP }
  if (distance < pier.end + 40) return { lane: 0.5, speed: SPRINT_RIVAL_TOP }
  if (distance < bridge.end) return { lane: 2, speed: SPRINT_RIVAL_TOP }
  if (distance < fultonIn.start - 45) return { lane: 0.4 * Math.sin(distance / 60), speed: SPRINT_RIVAL_TOP }
  // Hugs the left through Old Fulton so she can sweep the second stack.
  if (distance < fultonOut.apex + 6) return { lane: -5.6, speed: SPRINT_RIVAL_TOP }
  if (distance < shop.start - 78) return { lane: 0, speed: SPRINT_RIVAL_TOP }
  // Her tell: brake lights well before the shop corner, every time.
  if (distance < shop.apex) return { lane: 1.2, speed: 40 }
  return { lane: 0, speed: SPRINT_RIVAL_TOP }
}

function sprintBoost(s: SprintState, source: BoostSource, seconds: number) {
  if (s.boost >= seconds) return
  s.boost = s.boostDuration = seconds
  s.boostSource = source
}

function crossing(before: number, after: number, mark: number) {
  return before < mark && after >= mark ? (mark - before) / (after - before) : null
}

function laneAt(beforeLane: number, afterLane: number, fraction: number) {
  return beforeLane + (afterLane - beforeLane) * fraction
}

function sprintScrape(s: SprintState, side: 1 | -1, edge: number) {
  s.lane = side * (edge - 0.2)
  s.lateralSpeed = -side * 1.6
  s.grip = 0
  // Brushing the rail breaks a drift: no boost comes from a slide that hit something.
  s.driftCharge = 0
  s.wasDrifting = false
  if (s.scrapeCooldown > 0) return
  s.speed *= 0.86
  s.scrapes++
  s.scrapeCooldown = 0.3
  s.lastScrape = s.elapsed
  const corner = sprintCornerAt(s.distance, s.track)
  if (corner) s.cornerScrapes[corner.id] = (s.cornerScrapes[corner.id] ?? 0) + 1
  s.sectorStats[sprintSectorAt(s.distance, s.track)].scrapes++
  s.events.push("scrape")
}

function stepRival(s: SprintState, h: number, playerBefore?: KartPose) {
  const rival = s.rival, track = s.track
  if (rival.finishTime !== null) return
  const plan = rivalPlan(rival.distance, track)
  let target = plan.lane
  // Tess pulls out to pass a slower kart, but holds her lane alongside it.
  const before = rival.distance, laneBefore = rival.lane
  const gap = (playerBefore?.distance ?? s.distance) - rival.distance
  const across = (s.lane - rival.lane) * (target - s.lane) > 0
  if (gap > 0 && gap < 15 && Math.abs(s.lane - rival.lane) < KART_WIDTH + 0.2 && rival.speed > s.speed + 3) {
    target = s.lane + (s.lane > 0 ? -2.8 : 2.8)
  } else if (Math.abs(gap) < 3.4 && (across || Math.abs(s.lane - target) < KART_WIDTH + 0.1) && Math.abs(s.lane - rival.lane) >= 1.6) {
    target = rival.lane
  }
  rival.lane += Math.max(-4.6 * h, Math.min(4.6 * h, target - rival.lane))
  rival.boost = Math.max(0, rival.boost - h)
  const limit = rival.boost > 0 ? SPRINT_BOOST_TOP : plan.speed
  // Brake lights stay on through her whole slow zone: the tell is meant to be read.
  rival.braking = plan.speed < SPRINT_RIVAL_TOP && rival.boost <= 0
  rival.speed = rival.speed > limit ? Math.max(limit, rival.speed - (rival.boost > 0 ? 17 : 30) * h) : Math.min(limit, rival.speed + 24 * h)
  const curvature = sprintCurvature(rival.distance, track)
  rival.distance += rival.speed * h / (1 - curvature * rival.lane)
  if (playerBefore) resolveContact(s, rival, playerBefore, { distance: before, lane: laneBefore }, h, s, 0, curvature)
  for (const pad of track.pads) {
    const fraction = crossing(before, rival.distance, pad.distance)
    if (fraction === null || rival.vinyl.includes(pad.id)) continue
    if (Math.abs(laneAt(laneBefore, rival.lane, fraction) - pad.lane) < 1.6) {
      rival.vinyl.push(pad.id)
      rival.boost = Math.max(rival.boost, pad.boost)
    }
  }
  const elapsed = s.elapsed - h
  track.sectors.forEach((sector, index) => {
    const fraction = crossing(before, rival.distance, sector.end)
    if (fraction !== null && rival.splits[index] === null) rival.splits[index] = elapsed + h * fraction
  })
  if (rival.distance >= track.length) {
    rival.finishTime = rival.splits[rival.splits.length - 1]
    rival.distance = track.length
    rival.speed = Math.min(rival.speed, 30)
  }
}

function sprintFrame(s: SprintState, input: KartInput, h: number) {
  const track = s.track
  s.elapsed += h
  s.boost = Math.max(0, s.boost - h)
  if (!s.boost) s.boostSource = null
  s.scrapeCooldown = Math.max(0, s.scrapeCooldown - h)
  s.draftCooldown = Math.max(0, s.draftCooldown - h)
  const steering = Math.max(-1, Math.min(1, input.steer))
  const sector = sprintSectorAt(s.distance, track)

  const drifting = input.drift && Math.abs(steering) > 0.15 && s.speed > 19
  if (drifting) {
    s.driftCharge = Math.min(1.6, s.driftCharge + h)
  } else if (s.wasDrifting) {
    if (s.driftCharge >= DRIFT_READY) {
      sprintBoost(s, "drift", 0.8 + s.driftCharge * 0.8)
      s.sectorStats[sector].driftBoosts++
      s.events.push("drift-boost")
    } else if (s.driftCharge >= 0.2) {
      s.sectorStats[sector].fizzles++
      s.events.push("drift-fizzle")
    }
    s.driftCharge = 0
  }
  s.wasDrifting = drifting
  s.grip = drifting ? 0 : Math.min(1, s.grip + h / SPRINT_GRIP_RECOVERY)

  const limit = s.boost > 0 ? SPRINT_BOOST_TOP : drifting ? SPRINT_DRIFT_TOP : TOP_SPEED
  if (input.brake) s.sectorStats[sector].brakeTime += h
  const acceleration = input.brake ? -40 : input.throttle ? 24 : -10
  if (s.speed > limit) s.speed = Math.max(limit, s.speed - h * (input.brake ? 40 : 17))
  else s.speed = Math.max(0, Math.min(limit, s.speed + acceleration * h))

  // Steering asks for a sideways speed; the bend pushes the kart toward its
  // outside, harder on a tighter line. A drift has more bite but answers more
  // loosely, and grip comes back over a third of a second after the release.
  const curvature = sprintCurvature(s.distance, track)
  const effective = curvature / (1 - curvature * s.lane)
  const authority = (drifting ? 7 : 5.6) * Math.min(1, s.speed / 15)
  const slide = -effective * s.speed * s.speed * SPRINT_SLIDE
  const target = steering * authority + slide
  const response = 0.13 - 0.07 * s.grip
  const difference = s.lateralSpeed - target
  const change = difference * (1 - Math.exp(-h / response))
  const laneBefore = s.lane
  if (s.speed === 0) s.lateralSpeed = 0
  else {
    s.lane += target * h + change * response
    s.lateralSpeed -= change
  }
  const corner = sprintCornerAt(s.distance, track)
  const insideSide = corner ? Math.sign(corner.curvature) : 0
  const rightEdge = insideSide > 0 ? corner!.insideEdge : SPRINT_EDGE
  const leftEdge = insideSide < 0 ? corner!.insideEdge : SPRINT_EDGE
  if (s.lane > rightEdge) sprintScrape(s, 1, rightEdge)
  else if (s.lane < -leftEdge) sprintScrape(s, -1, leftEdge)

  const before = s.distance
  const forward = Math.sqrt(Math.max(0, s.speed * s.speed - s.lateralSpeed * s.lateralSpeed))
  s.distance += forward * h / (1 - curvature * s.lane)
  const rival = s.rival
  const gapBefore = rival.distance - before
  s.contact = Math.max(0, s.contact - h)
  stepRival(s, h, { distance: before, lane: laneBefore })
  const after = s.distance

  for (const pad of track.pads) {
    const fraction = crossing(before, after, pad.distance)
    if (fraction === null || s.vinyl.includes(pad.id)) continue
    if (Math.abs(laneAt(laneBefore, s.lane, fraction) - pad.lane) < 1.6) {
      s.vinyl.push(pad.id)
      sprintBoost(s, "record", pad.boost)
      s.sectorStats[sector].vinyl++
      s.events.push("vinyl")
    }
  }
  for (const entry of track.corners) {
    const apex = crossing(before, after, entry.apex)
    if (apex !== null) s.lines[entry.id] = classifyLine(entry, laneAt(laneBefore, s.lane, apex))
    // A clean exit: a committed line through a deciding bend without touching
    // anything. Tight and fast, or wide over the vinyl; the middle earns nothing.
    // It is only a flash on screen; the time is in the line itself.
    if (entry.id !== "bridge" && entry.id !== "fulton-in" && crossing(before, after, entry.end + 12) !== null) {
      const touched = s.cornerScrapes[entry.id] || (entry.id === "fulton-out" && s.cornerScrapes["fulton-in"])
      const pad = track.pads.find((candidate) => candidate.distance >= entry.start && candidate.distance <= entry.end)
      const tight = s.lines[entry.id] === "inside" && (s.boostSource === "drift" || s.speed >= TOP_SPEED * 0.97)
      const vinyl = pad !== undefined && s.lines[entry.id] === "wide" && s.vinyl.includes(pad.id)
      if (!touched && (tight || vinyl)) {
        s.cleanExits.push(entry.id)
        s.lastCleanExit = s.elapsed
        s.events.push("clean-exit")
      }
    }
  }
  const elapsedBefore = s.elapsed - h
  track.sectors.forEach((entry, index) => {
    const fraction = crossing(before, after, entry.end)
    if (fraction !== null && s.splits[index] === null) {
      s.splits[index] = elapsedBefore + h * fraction
      s.events.push("split")
    }
  })

  const gap = rival.distance - s.distance
  if (gapBefore > 0 && gap <= 0 && rival.finishTime === null) {
    s.passes++
    if (Math.abs(rival.lane - s.lane) < 2.6) s.closePasses++
    s.lastPass = s.elapsed
    s.events.push("pass")
  } else if (gapBefore <= 0 && gap > 0) {
    s.events.push("passed")
  }

  // Slipstream: sit in Tess's wake to charge, then swing out to fire it.
  const throttling = input.throttle && !input.brake
  const inWake = throttling && !drifting && s.speed >= 20 && !s.boost && !s.draftCooldown && !s.contact &&
    gap >= 3 && gap <= 20 && Math.abs(rival.lane - s.lane) <= 1.4 && rival.finishTime === null
  s.inWake = inWake
  if (s.draftReady) {
    s.draftHold += h
    if (Math.abs(rival.lane - s.lane) >= 1.9 && gap > -1 && gap < 22 && throttling) {
      sprintBoost(s, "slingshot", 1.3)
      s.slingshots++
      s.sectorStats[sector].slingshots++
      s.draftReady = false
      s.draftCharge = 0
      s.draftCooldown = SPRINT_DRAFT_COOLDOWN
      s.events.push("slingshot")
    } else if (s.draftHold >= SPRINT_DRAFT_HOLD || gap > 24 || gap < -2 || input.brake || !input.throttle) {
      // Sitting in the wake does not pass anyone: the charge fades unless you swing out.
      s.draftReady = false
      s.draftCharge = 0
      s.sectorStats[sector].towsLost++
      s.events.push("draft-lost")
    }
  } else if (inWake) {
    s.draftCharge += h
    if (s.draftCharge + 1e-9 >= DRAFT_TIME) {
      s.draftReady = true
      s.draftHold = 0
      s.events.push("draft-ready")
    }
  } else {
    s.draftCharge = throttling && !s.boost ? Math.max(0, s.draftCharge - h * 1.8) : 0
  }

  s.ghostClock += h
  if (s.ghostClock + 1e-9 >= 1 / GHOST_RATE) {
    s.ghostClock -= 1 / GHOST_RATE
    s.ghost.push(Math.min(track.length, Math.round(s.distance * 10) / 10), Math.round(s.lane * 100) / 100)
  }

  if (s.distance >= track.length) {
    s.finishTime = s.splits[s.splits.length - 1]
    s.distance = track.length
    s.status = "finished"
    s.events.push("finish")
    s.rivalAtFinish = { distance: rival.distance, lane: rival.lane }
    // Tess keeps driving her own line to the shop door: her time is measured, not guessed.
    for (let i = 0; i < 30 / SPRINT_STEP && rival.finishTime === null; i++) {
      s.elapsed += SPRINT_STEP
      stepRival(s, SPRINT_STEP)
    }
    s.elapsed = s.finishTime ?? s.elapsed
  }
}

/** Advances the sprint in fixed steps; the remainder waits for the next frame. */
export function stepSprint(s: SprintState, input: KartInput, delta: number): void {
  s.events = []
  if (!Number.isFinite(delta) || delta <= 0) return
  if (s.status !== "countdown" && s.status !== "racing") return
  s.accumulator = Math.min(s.accumulator + Math.min(delta, 0.1), 0.1)
  while (s.accumulator + 1e-9 >= SPRINT_STEP) {
    s.accumulator -= SPRINT_STEP
    if (s.status === "countdown") {
      s.countdown -= SPRINT_STEP
      if (s.countdown <= 1e-9) {
        s.countdown = 0
        s.status = "racing"
        s.events.push("go")
      }
      continue
    }
    if (s.status !== "racing") break
    sprintFrame(s, input, SPRINT_STEP)
  }
}

export function sprintPosition(s: SprintState): 1 | 2 {
  if (s.finishTime !== null) return s.rival.finishTime === null || s.finishTime <= s.rival.finishTime ? 1 : 2
  return s.rival.distance > s.distance ? 2 : 1
}

/** Seconds behind Tess (positive) or ahead of her (negative), from where she is now. */
export function sprintGap(s: SprintState): number {
  const gap = s.rival.distance - s.distance
  return gap / Math.max(20, gap > 0 ? s.speed : s.rival.speed)
}

export function sectorDurations(splits: (number | null)[]): number[] | null {
  if (splits.some((split) => split === null)) return null
  return (splits as number[]).map((split, index) => split - (index ? (splits[index - 1] as number) : 0))
}

export interface SprintBest {
  v: 1
  track: string
  time: number
  splits: number[]
}

export function validateSprintBest(raw: unknown, track = SPRINT_TRACK): SprintBest | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null
  const value = raw as Record<string, unknown>
  const splits = value.splits
  if (value.v !== 1 || value.track !== track.id || typeof value.time !== "number" || !Number.isFinite(value.time)) return null
  if (value.time < 15 || value.time > 600 || !Array.isArray(splits) || splits.length !== track.sectors.length) return null
  if (splits.some((split) => typeof split !== "number" || !Number.isFinite(split) || split <= 0)) return null
  const total = (splits as number[]).reduce((sum, split) => sum + split, 0)
  if (Math.abs(total - value.time) > 0.01) return null
  return { v: 1, track: track.id, time: value.time, splits: [...(splits as number[])] }
}

export interface SprintGhost {
  v: 1
  track: string
  time: number
  rate: number
  samples: number[]
}

export function sprintGhost(s: SprintState): SprintGhost | null {
  if (s.finishTime === null) return null
  return { v: 1, track: s.track.id, time: s.finishTime, rate: GHOST_RATE, samples: [...s.ghost, s.track.length, Math.round(s.lane * 100) / 100] }
}

/** Ghost samples are checked before they are drawn; a damaged one is ignored. */
export function validateSprintGhost(raw: unknown, track = SPRINT_TRACK): SprintGhost | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null
  const value = raw as Record<string, unknown>
  const samples = value.samples
  if (value.v !== 1 || value.track !== track.id || value.rate !== GHOST_RATE) return null
  if (typeof value.time !== "number" || !Number.isFinite(value.time) || value.time < 15 || value.time > 600) return null
  if (!Array.isArray(samples) || samples.length < 4 || samples.length % 2 || samples.length > 2 * (GHOST_RATE * 600 + 2)) return null
  let previous = -1
  for (let i = 0; i < samples.length; i += 2) {
    const distance = samples[i], lane = samples[i + 1]
    if (typeof distance !== "number" || typeof lane !== "number" || !Number.isFinite(distance) || !Number.isFinite(lane)) return null
    if (distance < previous - 1e-6 || distance > track.length + 1e-6 || Math.abs(lane) > 10) return null
    previous = distance
  }
  return { v: 1, track: track.id, time: value.time, rate: GHOST_RATE, samples: [...(samples as number[])] }
}

export function ghostAt(ghost: SprintGhost, elapsed: number): { distance: number; lane: number } | null {
  const count = ghost.samples.length / 2
  const position = Math.max(0, elapsed) * ghost.rate
  const index = Math.floor(position)
  if (index >= count - 1) return null
  const t = position - index
  const i = index * 2
  return {
    distance: ghost.samples[i] + (ghost.samples[i + 2] - ghost.samples[i]) * t,
    lane: ghost.samples[i + 1] + (ghost.samples[i + 3] - ghost.samples[i + 1]) * t,
  }
}

export interface SprintVerdict {
  /** One line built only from splits this race measured. */
  headline: string
  tip: string | null
  sector: number | null
  delta: number | null
  reference: "rival" | "best" | null
}

const seconds = (value: number) => `${Math.abs(value).toFixed(1)}s`

function sectorTip(s: SprintState, index: number): string | null {
  const stats = s.sectorStats[index]
  const id = s.track.sectors[index].id
  if (id === "pier") {
    if (s.cornerScrapes.pier) return "You clipped the bollards. Start the drift a beat later and hold it off the posts."
    if (s.lines.pier === "wide" && !s.vinyl.includes("pier-vinyl")) return "You went wide but missed the vinyl. Follow Tess’s line right over the stack."
    if (s.lines.pier === "inside" && stats.fizzles && !stats.driftBoosts) return "You let go of the drift too soon. Hold it until the pier opens up."
    if (s.lines.pier === "inside" && !stats.driftBoosts) return "Good inside line. Drift through it and release on the exit for a boost."
    if (s.lines.pier === "middle") return "Commit at the pier: drift inside past the bollards, or swing wide over the vinyl."
    if (s.lines.pier === "wide") return "You matched Tess on the vinyl. The inside drift is shorter, if you can hold it off the bollards."
    return "Release the drift a touch later, as the pier opens up."
  }
  if (id === "bridge") {
    if (stats.towsLost && !stats.slingshots) return "The tow faded. Swing out while Tess’s light is white."
    if (!stats.slingshots) return "Sit in Tess’s wake until the light goes white, then swing out to pass."
    return "Swing out sooner after the wake goes white."
  }
  if (id === "fulton") {
    if (s.cornerScrapes["fulton-in"] || s.cornerScrapes["fulton-out"]) return "You touched the kerb at Old Fulton. Straighten the chicane, don’t cut it."
    if (!s.vinyl.includes("fulton-vinyl")) return "The second vinyl stack sits wide on the left at Old Fulton."
    return null
  }
  if (stats.brakeTime > 0.4) return "Tess brakes early for the shop corner. You don’t have to: stay on the gas and go inside."
  return "Tess’s brake lights come on early at the shop corner. Dive inside when they do."
}

/** The one actionable line on the result card. Nothing here is estimated. */
export function sprintVerdict(s: SprintState, best: SprintBest | null): SprintVerdict {
  const mine = sectorDurations(s.splits)
  const theirs = sectorDurations(s.rival.splits)
  if (!mine || s.finishTime === null) return { headline: "No time recorded.", tip: null, sector: null, delta: null, reference: null }
  const won = sprintPosition(s) === 1
  // Name the first place real time went, not just the biggest: falling behind
  // at the pier is what keeps you out of Tess's wake on the bridge.
  const worst = (reference: number[], meaningful: number) => {
    let index = 0
    for (let i = 1; i < mine.length; i++) if (mine[i] - reference[i] > mine[index] - reference[index]) index = i
    const first = mine.findIndex((value, i) => value - reference[i] >= meaningful)
    if (first !== -1) index = first
    return { index, delta: mine[index] - reference[index] }
  }
  const bestGain = (reference: number[]) => {
    let index = 0
    for (let i = 1; i < mine.length; i++) if (reference[i] - mine[i] > reference[index] - mine[index]) index = i
    return { index, delta: reference[index] - mine[index] }
  }
  if (!won && theirs) {
    const { index, delta } = worst(theirs, 0.25)
    if (delta >= 0.05) {
      return { headline: `Lost ${seconds(delta)} at ${s.track.sectors[index].name}.`, tip: sectorTip(s, index), sector: index, delta, reference: "rival" }
    }
    return { headline: `Tess by ${seconds((s.rival.finishTime ?? s.finishTime) - s.finishTime)}.`, tip: sectorTip(s, 3), sector: null, delta: null, reference: "rival" }
  }
  if (best && s.finishTime > best.time) {
    const { index, delta } = worst(best.splits, 0.15)
    if (delta >= 0.05) {
      return { headline: `Lost ${seconds(delta)} at ${s.track.sectors[index].name} to your best.`, tip: sectorTip(s, index), sector: index, delta, reference: "best" }
    }
  }
  if (best && s.finishTime < best.time) {
    const { index, delta } = bestGain(best.splits)
    if (delta >= 0.05) return { headline: `New best. Gained ${seconds(delta)} at ${s.track.sectors[index].name}.`, tip: null, sector: index, delta, reference: "best" }
  }
  if (theirs) {
    const { index, delta } = bestGain(theirs)
    if (delta >= 0.05) return { headline: `Gained ${seconds(delta)} on Tess at ${s.track.sectors[index].name}.`, tip: null, sector: index, delta, reference: "rival" }
  }
  return { headline: "Clean run.", tip: null, sector: null, delta: null, reference: null }
}

// ------------------------------------------------------------------ city handoff
// The World asks for a race with a challenge and hears back once per finished
// race. Both sides check every field; times travel as whole milliseconds, and
// the sector times always add up to the finish time exactly.

const HANDOFF_ID = /^[a-z0-9][a-z0-9-]{7,63}$/
const RECORD_ID = /^[a-z0-9][a-z0-9-]{0,79}$/

export interface SprintChallenge {
  /** A fresh id from the World each time you step up to the cabinet. */
  id: string
  /** Walked up and challenged Tess: the countdown starts at once. */
  start: boolean
  /** The record on the line, one of Tess's crate, or null once she has none left. */
  stake: string | null
  /** What Tess still has, in her order. */
  crate: string[]
}

// The arcade also asks for Tess’s crate, which can arrive before the game mounts.
// Only a direct phone or street challenge should open the sprint over the Cup.
export function initialKartMode(challenge: SprintChallenge | null, fromFloor: boolean) {
  return challenge && (challenge.start || !fromFloor) ? "sprint" : "cup"
}

export function validateSprintChallenge(raw: unknown): SprintChallenge | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null
  const value = raw as Record<string, unknown>
  if (Object.keys(value).length !== 4 || typeof value.id !== "string" || !HANDOFF_ID.test(value.id)) return null
  if (typeof value.start !== "boolean" || !Array.isArray(value.crate) || value.crate.length > 8) return null
  if (value.crate.some((id) => typeof id !== "string" || !RECORD_ID.test(id)) || new Set(value.crate).size !== value.crate.length) return null
  const crate = value.crate as string[]
  if (value.stake !== null && (typeof value.stake !== "string" || !crate.includes(value.stake))) return null
  return { id: value.id, start: value.start, stake: value.stake as string | null, crate: [...crate] }
}

export interface SprintResult {
  kind: "borough-sprint"
  v: 1
  challenge: string
  /** Unique per finished race, so the city can refuse a repeat. */
  race: string
  stake: string | null
  won: boolean
  /** Whole milliseconds. */
  time: number
  rival: number
  /** Sector times in milliseconds, summing exactly to time and rival. */
  splits: number[]
  rivalSplits: number[]
  verdict: string
  sector: number | null
  best: boolean
}

const RESULT_KEYS = ["kind", "v", "challenge", "race", "stake", "won", "time", "rival", "splits", "rivalSplits", "verdict", "sector", "best"]

/** Cumulative splits rounded once, then differenced: the parts add up to the whole. */
function millisecondSectors(splits: (number | null)[]): number[] | null {
  if (splits.some((split) => split === null || !Number.isFinite(split))) return null
  const totals = (splits as number[]).map((split) => Math.round(split * 1000))
  return totals.map((total, index) => total - (index ? totals[index - 1] : 0))
}

export function sprintResult(
  s: SprintState,
  challenge: SprintChallenge,
  race: string,
  stake: string | null,
  verdict: SprintVerdict,
  best: boolean,
): SprintResult | null {
  if (s.status !== "finished" || s.finishTime === null || s.rival.finishTime === null) return null
  const splits = millisecondSectors(s.splits)
  const rivalSplits = millisecondSectors(s.rival.splits)
  if (!splits || !rivalSplits) return null
  const result: SprintResult = {
    kind: "borough-sprint",
    v: 1,
    challenge: challenge.id,
    race,
    stake,
    won: sprintPosition(s) === 1,
    time: splits.reduce((sum, split) => sum + split, 0),
    rival: rivalSplits.reduce((sum, split) => sum + split, 0),
    splits,
    rivalSplits,
    verdict: verdict.headline,
    sector: verdict.sector,
    best,
  }
  return validateSprintResult(result, challenge) ? result : null
}

/** The same rules the city applies before it believes a result. */
export function validateSprintResult(raw: unknown, challenge: SprintChallenge, track = SPRINT_TRACK): raw is SprintResult {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return false
  const value = raw as Record<string, unknown>
  const keys = Object.keys(value)
  if (keys.length !== RESULT_KEYS.length || RESULT_KEYS.some((key) => !keys.includes(key))) return false
  if (value.kind !== "borough-sprint" || value.v !== 1 || value.challenge !== challenge.id) return false
  if (typeof value.race !== "string" || !HANDOFF_ID.test(value.race) || typeof value.won !== "boolean" || typeof value.best !== "boolean") return false
  if (value.stake !== null && (typeof value.stake !== "string" || !challenge.crate.includes(value.stake))) return false
  const times = (total: unknown, parts: unknown) =>
    Number.isSafeInteger(total) && (total as number) >= 15000 && (total as number) <= 600000 &&
    Array.isArray(parts) && parts.length === track.sectors.length &&
    parts.every((part) => Number.isSafeInteger(part) && part > 0) &&
    (parts as number[]).reduce((sum, part) => sum + part, 0) === total
  if (!times(value.time, value.splits) || !times(value.rival, value.rivalSplits)) return false
  if (value.won ? (value.time as number) > (value.rival as number) : (value.time as number) < (value.rival as number)) return false
  if (typeof value.verdict !== "string" || !value.verdict || value.verdict.length > 120 || /[\u0000-\u001f]/.test(value.verdict)) return false
  if (value.sector !== null && (!Number.isInteger(value.sector) || (value.sector as number) < 0 || (value.sector as number) >= track.sectors.length)) return false
  return true
}
