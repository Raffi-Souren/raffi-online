export const CIRCUIT_LENGTH = 1350
export const RACE_LAPS = 3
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

export interface RaceState {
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
  rivals: Rival[]
}

export const PICKUPS = Array.from({ length: 12 }, (_, index) => ({
  distance: 130 + Math.floor(index / 3) * 310,
  lane: ((index % 3) - 1) * 4.5,
}))

export function createRace(): RaceState {
  return {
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

/** Bounded steps keep the same handling at different display refresh rates. */
export function stepRace(race: RaceState, input: KartInput, delta: number): void {
  const dt = Math.max(0, Math.min(delta, 0.05))
  if (race.status === "countdown") {
    race.countdown -= dt
    if (race.countdown <= 0) race.status = "racing"
    return
  }
  if (race.status !== "racing" || dt === 0) return

  race.elapsed += dt
  race.boost = Math.max(0, race.boost - dt)
  if (!race.boost) race.boostSource = null
  const drifting = input.drift && Math.abs(input.steer) > 0.15 && race.speed > 19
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
  const target = steering * (drifting ? 6.4 : 5.2) * steeringGrip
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
  race.distance = Math.min(CIRCUIT_LENGTH * RACE_LAPS, race.distance + race.speed * dt)
  const lapIndex = Math.floor(previousDistance / CIRCUIT_LENGTH)
  for (let i = 0; i < PICKUPS.length; i++) {
    const pickup = PICKUPS[i]
    const absoluteDistance = lapIndex * CIRCUIT_LENGTH + pickup.distance
    const key = `${lapIndex}-${i}`
    if (crossedPickup(previousDistance, previousLane, race, absoluteDistance, pickup.lane) && !race.collected.has(key)) {
      race.collected.add(key)
      race.pickups++
      boost(race, "record", 1.65)
    }
  }

  const traffic = [race, ...race.rivals]
  for (let i = 0; i < race.rivals.length; i++) {
    const rival = race.rivals[i]
    const before = rival.distance
    const laneBefore = rival.lane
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

    const ahead = traffic.find(
      (other) =>
        other !== rival &&
        other.distance > before &&
        other.distance - before < 15 &&
        Math.abs(other.lane - targetLane) < 2.2,
    )
    if (ahead && approach > 32) {
      targetLane = ahead.lane > 0 ? ahead.lane - 2.8 : ahead.lane + 2.8
    }
    targetLane = Math.max(-7, Math.min(7, targetLane))
    rival.lane += Math.max(-5.2 * dt, Math.min(5.2 * dt, targetLane - rival.lane))

    rival.boost = Math.max(0, rival.boost - dt)
    const rivalLimit = rival.boost > 0 ? 63 : rival.pace
    // Shared acceleration and boost ceiling make passes earnable. Pace never
    // depends on the gap to the player, and distance only advances by speed.
    rival.speed =
      rival.speed > rivalLimit
        ? Math.max(rivalLimit, rival.speed - 17 * dt)
        : Math.min(rivalLimit, rival.speed + 24 * dt)
    rival.distance += rival.speed * dt
    for (const pickup of PICKUPS) {
      const absoluteDistance = rivalLap * CIRCUIT_LENGTH + pickup.distance
      if (crossedPickup(before, laneBefore, rival, absoluteDistance, pickup.lane)) {
        rival.boost = Math.max(rival.boost, 1.65)
        rival.pickups++
      }
    }
    if (Math.abs(rival.distance - race.distance) < 2.6 && Math.abs(rival.lane - race.lane) < 1.8) {
      race.speed = Math.max(0, race.speed - 14 * dt)
      rival.speed = Math.max(0, rival.speed - 14 * dt)
      race.lane += (race.lane > rival.lane ? 1 : -1) * dt * 2
    }
  }

  updateDraft(race, input.throttle && !input.brake && !drifting && Math.abs(race.lane) <= ROAD_HALF_WIDTH - 0.4, dt)
  if (Math.floor(race.distance / CIRCUIT_LENGTH) > lapIndex) {
    race.lapTimes.push(race.elapsed - race.lapStarted)
    race.lapStarted = race.elapsed
  }
  if (race.distance >= CIRCUIT_LENGTH * RACE_LAPS) race.status = "finished"
}
