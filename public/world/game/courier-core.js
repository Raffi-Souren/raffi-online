import { missionTimeLimit } from './mission-core.js'

/** Optional driving tips. Nothing here can block the next stop or cause a
 * mission to fail. A retry gets a fresh score with its new run. The one
 * thing a tip decides elsewhere: a smooth Deal Clock handoff draws no Heat. */
const clamp01 = n => Math.min(1, Math.max(0, n))
export const HANDOFF_MPH = 15
const HANDOFF_TIP = 4

// SLOW JAM: on the ride home the engineer asks for a station twice. Playing
// it settles them and adds to the tip. An ignored request lapses quietly.
export const REQUEST_AFTER = 8
export const REQUEST_WINDOW = 30
export const REQUEST_GAP = 22
export const REQUEST_LIMIT = 2
export const REQUEST_TIP = 3
export const REQUEST_LISTEN = 1
const REQUEST_LIFT = .12
const MIN_GAP = 5
const ASK_EARLY = 18
const MIN_RUNWAY = 10
const EPS = 1e-8

/** A different station from the one playing and the last one asked for. The
 * ride clock picks it, so two attempts rarely ask for the same thing. */
export function pickRequest(choices, playing, last, clock) {
  const fresh = choices.filter(id => id !== playing && id !== last)
  const pool = fresh.length ? fresh : choices.filter(id => id !== playing)
  if (!pool.length) return null
  return pool[Math.floor(Math.abs(clock) * 7) % pool.length]
}

// Straight-line time to the edge of the drop-off at the speed limit is
// conservative on a winding route. Don't ask someone busy parking to tune.
function secondsLeft(run, car) {
  const { to, radius, speedLimit } = run.escort
  const distance = Math.hypot(car.x - to.x, car.z - to.z) - (radius || 8)
  const limit = missionTimeLimit(run) ?? Infinity
  return Math.min(limit - run.elapsed, distance / Math.max(speedLimit || 22, Math.abs(car.speed)))
}

function stepRequest(run, car, score, radio, dt) {
  const ask = score.requests ??= { asked: 0, played: 0, want: null, last: null, timer: REQUEST_AFTER, listened: 0 }
  if (ask.want) {
    // Tuning is enough for muted players. Skipping over the station isn't.
    ask.listened = radio?.on && radio.station === ask.want
      ? ask.listened + Math.min(dt, ask.timer) : 0
    if (ask.listened >= REQUEST_LISTEN - EPS) {
      ask.played++
      ask.last = ask.want
      ask.want = null
      ask.listened = 0
      ask.timer = REQUEST_GAP
      score.quality = clamp01(score.quality + REQUEST_LIFT)
      score.cue = 'Request played'
      score.hold = 1.8
      score.event = { type: 'played', station: ask.last }
      return
    }
    ask.timer -= dt
    if (ask.timer <= EPS) {
      score.event = { type: 'lapsed', station: ask.want }
      ask.last = ask.want
      ask.want = null
      ask.listened = 0
      ask.timer = REQUEST_GAP
    }
    return
  }
  if (ask.asked >= REQUEST_LIMIT) return
  ask.timer -= dt
  if (ask.timer > EPS && (!ask.asked || ask.timer > REQUEST_GAP - MIN_GAP + EPS)) return
  const remaining = secondsLeft(run, car)
  if (remaining < MIN_RUNWAY || (ask.timer > EPS && remaining > ASK_EARLY)) return
  const station = pickRequest(radio?.choices || [], radio?.on ? radio.station : null, ask.last, run.elapsed)
  // On short playlists wait for a fresh choice, never repeat the last ask.
  if (!station || station === ask.last) { ask.timer = REQUEST_GAP; return }
  ask.asked++
  ask.want = station
  ask.timer = REQUEST_WINDOW
  score.event = { type: 'request', station, first: ask.asked === 1 }
}

export function scoreDrive(run, car, dt, radio = null) {
  const id = run.mission.id
  if (run.status !== 'active' || dt <= 0) return null
  if (id !== 'deal-clock' && id !== 'yard-run' && id !== 'escort') return null
  // Scoring follows the passenger. Leaving the car or taking somebody
  // else's ride cannot restore comfort (or bring it down).
  if (!car || (id === 'escort' && (!run.escortBoarded || !run.escortCar ||
    car.mesh?.id !== run.escortCar.id))) {
    if (run.courier?.requests) run.courier.requests.listened = 0
    return null
  }

  const score = run.courier ??= {
    quality: id === 'yard-run' ? .7 + .3 * clamp01(run.loadQuality ?? 1) : 1,
    cue: '', hold: 0, contact: false, clean: 0, streak: 0, tips: 0, stops: [], claimed: false,
  }
  score.hold = Math.max(0, score.hold - dt)
  score.event = null
  const speed = Math.abs(car.speed)
  if (id === 'deal-clock') {
    // Match the rounded HUD speed. Give the driver a braking cue before
    // crossing the lobby radius, earlier when approaching at speed.
    score.stamps ??= Array(run.route.points.length).fill(null)
    score.mph = Math.round(speed * 2.23694)
    score.ready = score.mph <= HANDOFF_MPH
    const next = run.route.points[run.completedPointIndexes.length]
    const distance = next ? Math.hypot(next.x - car.x, next.z - car.z) - run.route.radius : Infinity
    score.brake = !score.ready && distance <= 12 + speed * speed / 16
    score.approaching = distance <= 35 || score.brake
    return score
  }

  // Use the car's actual suspension accelerations (m/s²), so a gentle bend
  // in a heavy car has the same effect as one in the loaner.
  const passenger = id === 'escort'
  const turn = clamp01((Math.abs(car.lateralAccel || 0) - 5) / 7)
  const braking = passenger ? clamp01((-(car.longitudinalAccel || 0) - 6) / 6) : 0
  const fast = passenger && speed > run.escort.speedLimit
  const strain = Math.max(turn, braking, fast ? .9 : 0)
  // One jolt per contact, never sixty penalties from scraping a wall.
  const hit = car.lastImpact > 2.5
  if (hit && !score.contact) {
    score.quality -= Math.min(.25, car.lastImpact * .018)
    score.cue = passenger ? 'Easy!' : 'Cases hit'
    score.hold = 1.4
  } else if (!hit && strain > 0) {
    // One hard 90° turn at 36 mph costs about a tenth of a full load in
    // the compact. A passenger reacts more strongly but can recover.
    score.quality -= strain * dt * (passenger ? .085 : .055)
    if (score.hold < .6) {
      score.cue = fast ? 'Slow down' : braking > turn ? 'Ease brake' : 'Ease turn'
      score.hold = .6
    }
  } else if (!hit && passenger && speed > 3) {
    // A calm stretch can reassure a passenger. It can't mend a tape deck.
    score.quality += .009 * dt
  }
  score.contact = hit
  score.quality = clamp01(score.quality)
  if (passenger) stepRequest(run, car, score, radio, dt)
  return score
}

/** What the next smooth handoff pays. */
export function handoffTip(score) {
  return HANDOFF_TIP + (score?.streak || 0)
}

/** Each clean handoff in a row tips a dollar more: $4, $5, $6, $7. Rushing a
 * lobby resets the streak. Returns whether this stop was clean, or
 * undefined when it isn't a Deal Clock handoff (or was already scored). */
export function scoreHandoff(run, event) {
  const score = run.courier
  if (!score || run.mission.id !== 'deal-clock' || event.type !== 'point' ||
      score.claimed || !run.route.points[event.index] || score.stops.includes(event.index)) return undefined
  score.stops.push(event.index)
  // A blank envelope is still pending. A zero is delivered, but rushed.
  const tip = score.ready ? handoffTip(score) : 0
  score.stamps[event.index] = tip
  if (score.ready) {
    score.clean++
    score.streak++
    score.tips += tip
    score.cue = 'Clean +$' + tip
  } else {
    score.streak = 0
    score.cue = 'Too fast'
  }
  score.hold = 1.6
  return score.ready
}

export function claimTip(run) {
  const score = run.courier
  if (run.status !== 'complete' || !score || score.claimed) return 0
  score.claimed = true
  if (run.mission.id === 'deal-clock') return score.tips || 0
  return Math.round(score.quality * 20) + (score.requests?.played || 0) * REQUEST_TIP
}
