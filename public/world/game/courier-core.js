/** Optional driving tips. Nothing here can block the next stop, change Heat
 * or cause a mission to fail. A retry gets a fresh score with its new run. */
const clamp01 = n => Math.min(1, Math.max(0, n))
export const HANDOFF_MPH = 15
const HANDOFF_TIP = 4

export function scoreDrive(run, car, dt) {
  const id = run.mission.id
  if (run.status !== 'active' || !car || dt <= 0) return null
  if (id !== 'deal-clock' && id !== 'yard-run' && id !== 'escort') return null
  // Scoring follows the passenger. Leaving the car or taking somebody
  // else's ride cannot restore comfort (or bring it down).
  if (id === 'escort' && (!run.escortBoarded || !run.escortCar ||
    car.mesh?.id !== run.escortCar.id)) return null

  const score = run.courier ??= {
    quality: id === 'yard-run' ? .7 + .3 * clamp01(run.loadQuality ?? 1) : 1,
    cue: '', hold: 0, contact: false, clean: 0, stops: [], claimed: false,
  }
  score.hold = Math.max(0, score.hold - dt)
  const speed = Math.abs(car.speed)
  if (id === 'deal-clock') {
    // Match the rounded HUD speed. Give the driver a braking cue before
    // crossing the lobby radius, earlier when approaching at speed.
    score.ready = Math.round(speed * 2.23694) <= HANDOFF_MPH
    const next = run.route.points[run.completedPointIndexes.length]
    const distance = next ? Math.hypot(next.x - car.x, next.z - car.z) - run.route.radius : Infinity
    score.brake = !score.ready && distance <= 12 + speed * speed / 16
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
  return score
}

export function scoreHandoff(run, event) {
  const score = run.courier
  if (!score || run.mission.id !== 'deal-clock' || event.type !== 'point' ||
      score.claimed || !run.route.points[event.index] || score.stops.includes(event.index)) return
  score.stops.push(event.index)
  if (score.ready) score.clean++
  score.cue = score.ready ? 'Clean +$' + HANDOFF_TIP : 'Too fast'
  score.hold = 1.6
}

export function claimTip(run) {
  const score = run.courier
  if (run.status !== 'complete' || !score || score.claimed) return 0
  score.claimed = true
  return run.mission.id === 'deal-clock' ? score.clean * HANDOFF_TIP : Math.round(score.quality * 20)
}
