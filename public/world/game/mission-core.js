/** Pure mission-state helpers. Browser wiring lives in missions.js. */

import { makeSeededRng } from './replay-core.js'
import { crateShopGuide } from './crate-quest-core.js'

export const CONSTRAINT_KINDS = new Set(['timer', 'avoid'])
export const EFFECT_KINDS = new Set(['blackoutCity'])

/**
 * Normal campaign availability is stricter than receiving an unlock token:
 * authored parent missions must be complete, and the finale waits for every
 * non-finale job. Debug helpers may still start a mission directly for audits.
 */
export function missionPrerequisitesMet(mission, completedIds, allMissions = []) {
  const completed = completedIds instanceof Set ? completedIds : new Set(completedIds || [])
  const authored = Array.isArray(mission.unlockedBy)
    ? mission.unlockedBy
    : mission.unlockedBy
      ? [mission.unlockedBy]
      : []
  if (!authored.every((id) => completed.has(id))) return false
  if (!mission.finale) return true
  return allMissions.every((candidate) =>
    candidate.id === mission.id || candidate.finale || completed.has(candidate.id)
  )
}

export function isProgressKind(kind, handler = null) {
  if (CONSTRAINT_KINDS.has(kind)) return false
  if (kind === 'custom' && EFFECT_KINDS.has(handler)) return false
  return true
}

export function progressObjectives(mission) {
  return (mission.objectives || []).filter((objective) =>
    isProgressKind(objective.kind, objective.handler)
  )
}

function findObjective(mission, kind) {
  return mission.objectives.find((objective) => objective.kind === kind) || null
}

export function createMissionRun(mission) {
  const route = mission.objectives.find((objective) =>
    objective.kind === 'goto' || objective.kind === 'goto-vehicle'
  ) || null
  const timer = findObjective(mission, 'timer')
  const collect = findObjective(mission, 'collect')
  const rhythm = findObjective(mission, 'rhythm')
  const avoid = findObjective(mission, 'avoid')
  const escort = findObjective(mission, 'escort')
  const evade = findObjective(mission, 'evade')
  const customs = mission.objectives.filter((objective) => objective.kind === 'custom')
  return {
    mission,
    route,
    timer,
    collect,
    rhythm,
    avoid,
    escort,
    evade,
    customs,
    status: 'briefing',
    elapsed: 0,
    completedPointIndexes: [],
    collectedIndexes: [],
    setSummary: null,
    lastSafe: null,
    /** Kept for the stickers: X's stepped on, and the most Heat the run drew. */
    trips: 0,
    peakHeat: 0,
    avoidShuffleAt: 0,
    activeCells: [],
    escortBoarded: false,
    escortCar: null,
    escortWaiting: false,
    lastSpeedAt: -999,
    evadeArmed: false,
    customState: {},
    completedKinds: [],
    appliedEffects: [],
    station: null,
    steppedAway: null,
    work: {},
  }
}

export function activateMissionRun(run) {
  if (run.status === 'briefing') run.status = 'active'
  return run
}

function markKind(run, kind) {
  if (!run.completedKinds.includes(kind)) run.completedKinds.push(kind)
}

function kindDone(run, kind) {
  return run.completedKinds.includes(kind)
}

function routeReady(run) {
  if (!run.collect) return true
  return kindDone(run, 'collect')
}

export function allProgressComplete(run) {
  const needed = progressObjectives(run.mission)
  if (!needed.length) return false
  return needed.every((objective) => {
    const key = objective.kind === 'custom' ? 'custom:' + objective.handler : objective.kind
    if (objective.kind === 'goto' || objective.kind === 'goto-vehicle') {
      return kindDone(run, objective.kind)
    }
    return kindDone(run, key) || kindDone(run, objective.kind)
  })
}

function maybeComplete(run, events) {
  if (run.status !== 'active') return
  if (!allProgressComplete(run)) return
  run.status = 'complete'
  // The final point has no separate call. Use the same approach speed
  // verdict as the tip and Heat, even if earlier lobbies went differently.
  const reward = run.mission.reward
  const line = reward?.rushedLine && run.courier?.ready === false ? reward.rushedLine : reward?.line
  events.push({ type: 'complete', line })
}

/** A ride counts as pulled up below this speed, in metres a second. */
export const PARKED_SPEED = 2.5

/** How a stop is named across the rules, the prompts and the saved work. */
export const stopKey = (stage, index) => stage + ':' + index

/**
 * Whether the player is at a stop. `actor.room` is the room they walked into
 * during a street job. Its floor has its own coordinates, so a stop inside
 * one names it: `room: { id, x, z }`. The stop's own x and z are then the door.
 */
function atStop(run, stage, index, point, actor, radius) {
  if (point.onFoot && actor.mode !== 'foot') return false
  const spot = actor.room ? point.room?.id === actor.room && point.room : !point.room && point
  const near = !!spot && Math.hypot(spot.x - actor.x, spot.z - actor.z) <= (spot.radius || point.radius || radius)
  // Walking off a job you stepped away from lets the next visit start it.
  if (!near && run.steppedAway === stopKey(stage, index)) run.steppedAway = null
  return near
}

/**
 * Work waiting at a stop holds its checkpoint, and the clock, until it is
 * done. cold-boot and yard-run staff one checkpoint for the whole run, which
 * starts on touch (missionStation). Any other stop names its own `station`,
 * and `opens` says how it starts: `ask` when the player speaks to whoever is
 * there, or `park` (the default) once they pull up or walk in, so driving
 * past never does. Stepping away leaves the work waiting.
 */
function workWaiting(run, stage, index, point, actor, events) {
  const held = run.station
  const here = !!held && held.index === index && (held.stage || 'route') === stage
  if (here ? held.cleared : !point.station) return false
  // With a patrol right behind you the work waits: `tailed` is the job's own rule (BLACKOUT).
  if (actor.tailed) return true
  const key = stopKey(stage, index)
  const parked = actor.mode !== 'vehicle' || Math.abs(actor.speed || 0) <= PARKED_SPEED
  const pullsUp = (point.opens || 'park') === 'park' && parked && run.steppedAway !== key
  if (!point.station || actor.ask === key || pullsUp) {
    if (point.station) run.station = { type: point.station, stage, index, open: false, cleared: false }
    run.station.open = true
    run.steppedAway = null
    events.push({ type: 'station', station: run.station })
  }
  return true
}

/** The stops the job is on now, still to do: { stage, index, point, radius }. */
export function openWork(run) {
  if (run?.status !== 'active') return []
  const collecting = run.collect && !kindDone(run, 'collect')
  const spec = collecting ? run.collect : run.route
  if (!spec?.points || (!collecting && (kindDone(run, spec.kind) || !routeReady(run)))) return []
  const stage = collecting ? 'collect' : 'route'
  const open = openStops(spec.points, collecting ? run.collectedIndexes : run.completedPointIndexes)
  return (spec.ordered ? open.slice(0, 1) : open).map((stop) => ({ ...stop, stage, radius: spec.radius || (collecting ? 2.2 : 4) }))
}

/**
 * The staffed stop the player could start from here, or null: what the action
 * button offers. Nothing is offered while a patrol is too close to start it.
 */
export function workInReach(run, actor) {
  if (run?.station?.open || actor.tailed) return null
  const stop = openWork(run).find(({ stage, index, point, radius }) => point.station && atStop(run, stage, index, point, actor, radius))
  return stop ? { ...stop, key: stopKey(stop.stage, stop.index), spot: actor.room ? stop.point.room : stop.point } : null
}

/** A stop marked `last` waits for every other one. */
function openStops(points, done) {
  const waiting = points.map((point, index) => ({ point, index })).filter(({ index }) => !done.includes(index))
  const sooner = waiting.filter(({ point }) => !point.last)
  return sooner.length ? sooner : waiting
}

function stepRoute(run, actor, events) {
  const route = run.route
  if (!route?.points?.length || kindDone(run, route.kind)) return
  if (!routeReady(run)) return
  if (route.kind === 'goto-vehicle' && actor.mode !== 'vehicle') return

  const completed = new Set(run.completedPointIndexes)
  const candidates = route.ordered
    ? [completed.size]
    : openStops(route.points, run.completedPointIndexes).map(({ index }) => index)

  for (const index of candidates) {
    const point = route.points[index]
    if (!point) continue
    if (completed.has(index)) continue
    if (!atStop(run, 'route', index, point, actor, route.radius || 4)) continue
    if (workWaiting(run, 'route', index, point, actor, events)) {
      if (run.station?.open) return
      continue
    }
    run.completedPointIndexes.push(index)
    const finishesRoute = run.completedPointIndexes.length >= route.points.length
    events.push({
      type: 'point',
      index,
      line: finishesRoute ? null : route.onEach?.lines?.[completed.size] || route.onEach?.line || null,
      complianceDelta: route.onEach?.complianceDelta || 0,
    })
    if (finishesRoute) {
      markKind(run, route.kind)
      events.push({ type: 'route-complete', kind: route.kind })
    }
    break
  }
}

function stepCollect(run, actor, events) {
  const collect = run.collect
  if (!collect || kindDone(run, 'collect')) return
  const radius = collect.radius || 2.2
  const needed = collect.count || collect.points?.length || 0
  const taken = new Set(run.collectedIndexes)
  for (let index = 0; index < (collect.points || []).length; index++) {
    if (taken.has(index)) continue
    const point = collect.points[index]
    if (!atStop(run, 'collect', index, point, actor, radius)) continue
    if (workWaiting(run, 'collect', index, point, actor, events)) {
      if (run.station?.open) return
      continue
    }
    run.collectedIndexes.push(index)
    events.push({
      type: 'collect',
      index,
      tag: collect.tag || null,
      line: collect.onEach?.line || null,
      remaining: needed - run.collectedIndexes.length,
    })
    break
  }
  if (run.collectedIndexes.length >= needed) {
    markKind(run, 'collect')
    events.push({ type: 'collect-complete' })
  }
}

/**
 * SET TIME is played on its own screen (set-time.js, rules in set-time-core.js).
 * The mission only hears the verdict, as `actor.set`: a cleared set completes
 * the objective; an emptied room, or walking off the decks, fails the job.
 */
function stepRhythm(run, actor, _dt, events) {
  const spec = run.rhythm
  if (!spec || kindDone(run, 'rhythm')) return
  const set = actor.set
  if (!set) return
  run.setSummary = set
  if (set.status === 'cleared') {
    markKind(run, 'rhythm')
    events.push({ type: 'rhythm-complete', summary: set })
  } else if (set.status === 'emptied' || set.status === 'walked') {
    run.status = 'failed'
    events.push({ type: 'failed', reason: 'set', line: set.status === 'walked' ? (spec.walkLine || spec.failLine || 'm-set-time-fail') : (spec.failLine || 'm-set-time-fail') })
  }
}

export function buildSensorCells(spec, origin = { x: 0, z: 0 }) {
  const grid = spec.sensorGrid || {}
  const rows = grid.rows || 7
  const cols = grid.cols || 9
  const cellSize = grid.cellSize || 4
  const ox = origin.x - (cols * cellSize) / 2 + cellSize / 2
  const oz = origin.z - (rows * cellSize) / 2 + cellSize / 2
  // The illuminated cable is continuous, even at turns. Shortcuts around
  // its two bends change with the clock, but the cable itself never moves.
  const center = Math.floor(cols / 2)
  const middle = Math.floor(rows / 2)
  const cells = []
  let from = center
  for (let row = 0; row < rows; row++) {
    const to = row >= rows - 2 ? center
      : row < middle ? Math.min(cols - 1, center + 1) : Math.max(0, center - 1)
    for (let col = 0; col < cols; col++) {
      cells.push({
        id: row * cols + col,
        row,
        col,
        x: ox + col * cellSize,
        z: oz + row * cellSize,
        size: cellSize,
        guide: col >= Math.min(from, to) && col <= Math.max(from, to),
        active: false,
      })
    }
    from = to
  }
  return cells
}

export function shuffleSensorCells(cells, spec, rng = makeSeededRng(1), occupied = null) {
  const fraction = spec.sensorGrid?.activeFraction ?? 0.34
  const count = Math.round(cells.length * fraction)
  const center = Math.floor((spec.sensorGrid?.cols || 9) / 2)
  // Leave a way back to the cable when the player took a shortcut.
  const refuge = occupied && cells.find(c => c.row === occupied.row && c.guide)
  const candidates = cells.filter(c => !c.guide && !(refuge && c.row === occupied.row &&
    c.col >= Math.min(occupied.col, refuge.col) && c.col <= Math.max(occupied.col, refuge.col)))
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const tmp = candidates[i]
    candidates[i] = candidates[j]
    candidates[j] = tmp
  }
  // A straight sprint down the middle always hits a live sensor.
  candidates.sort((a, b) => Number(b.col === center) - Number(a.col === center))
  for (const cell of cells) cell.active = false
  for (const cell of candidates.slice(0, count)) cell.active = true
  return cells
}

function cellAt(cells, x, z) {
  for (const cell of cells) {
    if (Math.abs(cell.x - x) <= cell.size / 2 && Math.abs(cell.z - z) <= cell.size / 2) {
      return cell
    }
  }
  return null
}

function stepAvoid(run, actor, events) {
  const spec = run.avoid
  if (!spec) return
  const first = !run.activeCells.length
  if (first) run.activeCells = buildSensorCells(spec, spec.origin)
  const cell = cellAt(run.activeCells, actor.x, actor.z)
  if (first || run.elapsed >= run.avoidShuffleAt) {
    run.sensorCycle = (run.sensorCycle || 0) + 1
    const safe = !first && cell && !cell.active ? cell : run.lastSafe
    const occupied = safe && cellAt(run.activeCells, safe.x, safe.z)
    shuffleSensorCells(run.activeCells, spec, makeSeededRng(run.sensorCycle), occupied)
    run.avoidShuffleAt = run.elapsed + (spec.sensorGrid?.shufflePeriod || 5.5)
    if (!first) events.push({ type: 'sensors-shuffle', cells: run.activeCells })
  }
  if (cell && !cell.active) {
    // The center gives the player time to stop even if they crossed at a run.
    if (run.lastSafe?.x !== cell.x || run.lastSafe?.z !== cell.z) {
      run.lastSafe = { x: cell.x, z: cell.z }
    }
  } else if (!cell && run.lastSafe === null) {
    run.lastSafe = { x: actor.x, z: actor.z }
  }
  if (!cell?.active) return
  if (!run.lastSafe) {
    const guide = run.activeCells.find(c => c.row === cell.row && c.guide)
    run.lastSafe = { x: guide.x, z: guide.z }
  }
  const respawn = spec.onTrip?.respawnAtLastSafe ? run.lastSafe : null
  const penaltySeconds = spec.onTrip?.penaltySeconds || 0
  events.push({ type: 'sensor-trip', line: spec.onTrip?.line || null, respawn, penaltySeconds })
  run.trips += 1
  // Lose mission time without also advancing the floor's independent clock.
  run.elapsed += penaltySeconds
  run.avoidShuffleAt += penaltySeconds
  if (respawn) {
    actor.x = respawn.x
    actor.z = respawn.z
  }
}

function stepEscort(run, actor, events) {
  const spec = run.escort
  if (!spec || kindDone(run, 'escort')) return
  const radius = spec.radius || 8
  const inCar = actor.mode === 'vehicle' && (actor.vehicleKind ?? 'car') === 'car'
  if (!run.escortBoarded) {
    if (inCar && Math.hypot(spec.from.x - actor.x, spec.from.z - actor.z) <= radius) {
      run.escortBoarded = true
      run.escortCar = { id: actor.vehicleId, x: actor.x, z: actor.z }
      events.push({ type: 'escort-board', passenger: spec.passenger || null })
    }
    return
  }
  const compliance = actor.compliance ?? 0
  if (spec.failIfComplianceAtLeast != null && compliance >= spec.failIfComplianceAtLeast) {
    run.status = 'failed'
    events.push({ type: 'failed', line: spec.failLine || 'm-escort-fail' })
    return
  }
  // A delivered car can be retired by the valet. Keep the mission clock,
  // but make pickup available again instead of pointing to a vanished car.
  if (actor.escortCarRemoved) {
    run.escortBoarded = run.escortWaiting = false
    run.escortCar = null
    events.push({ type: 'escort-pickup' })
    return
  }
  const waiting = !inCar || actor.vehicleId !== run.escortCar?.id
  if (waiting !== run.escortWaiting) {
    run.escortWaiting = waiting
    events.push({ type: waiting ? 'escort-return' : 'escort-resume' })
  }
  if (waiting) return
  if (run.escortCar) {
    run.escortCar.x = actor.x
    run.escortCar.z = actor.z
  }
  const speed = actor.speed || 0
  if (speed > (spec.speedLimit || 22)) {
    const cool = spec.onSpeed?.cooldownSeconds || 6
    if (run.elapsed - run.lastSpeedAt >= cool) {
      run.lastSpeedAt = run.elapsed
      events.push({
        type: 'escort-speed',
        line: spec.onSpeed?.line || null,
        complianceDelta: spec.onSpeed?.complianceDelta || 0,
      })
    }
  }
  if (Math.hypot(spec.to.x - actor.x, spec.to.z - actor.z) <= radius) {
    markKind(run, 'escort')
    events.push({ type: 'escort-complete' })
  }
}

function stepEvade(run, actor, events) {
  const spec = run.evade
  if (!spec) return
  if (kindDone(run, 'evade')) {
    if (!(actor.compliance > 0)) return
    run.completedKinds.splice(run.completedKinds.indexOf('evade'), 1)
  }
  if (!run.evadeArmed) {
    run.evadeArmed = true
    events.push({ type: 'evade-start', compliance: spec.startCompliance || 0 })
    // The browser applies this escalation after the pure step returns. Do not
    // read the pre-escalation actor snapshot in the same frame or a stale zero
    // will complete BLACKOUT before the chase has even started.
    return
  }
  if ((actor.compliance ?? 0) <= 0) {
    markKind(run, 'evade')
    events.push({ type: 'evade-complete' })
  }
}

export function createShootoutState(spec) {
  return {
    rounds: spec.rounds || 5,
    winAt: spec.winAt || 3,
    scored: 0,
    missed: 0,
    taken: 0,
    /** Goals scored while the keeper leaned the wrong way on purpose. */
    bluffs: 0,
    phase: 'aim',
    keeperDive: 0,
    tell: 0,
    honest: true,
    tellTimer: 0,
    resolveTimer: 0,
  }
}

export function beginShootoutRound(state, spec, rng = Math.random) {
  const honest = rng() < (spec.keeperTell?.readableFraction ?? 0.75)
  const dive = rng() < 0.5 ? -1 : 1
  const tell = honest ? dive : -dive
  state.phase = 'aim'
  state.keeperDive = dive
  state.tell = tell
  state.honest = honest
  state.tellTimer = (spec.keeperTell?.leadFrames || 14) / 60
  state.resolveTimer = 0
  return state
}

export function resolveShootoutKick(state, aim) {
  const scored = aim !== 0 && aim !== state.keeperDive
  state.taken += 1
  if (scored) state.scored += 1
  else state.missed += 1
  if (scored && !state.honest) state.bluffs += 1
  state.phase = 'resolve'
  state.resolveTimer = 0.7
  return scored
}

function stepShootout(run, actor, dt, events) {
  const spec = run.customs.find((item) => item.handler === 'penaltyShootout')
  if (!spec || kindDone(run, 'custom:penaltyShootout')) return
  if (!run.customState.shootout) {
    run.customState.shootout = beginShootoutRound(createShootoutState(spec), spec, actor.rng || Math.random)
    events.push({ type: 'shootout-round', state: run.customState.shootout })
  }
  const shoot = run.customState.shootout
  if (shoot.phase === 'aim') {
    shoot.tellTimer = Math.max(0, shoot.tellTimer - dt)
    if (actor.kick) {
      const scored = resolveShootoutKick(shoot, actor.aim || 0)
      events.push({
        type: scored ? 'shootout-score' : 'shootout-miss',
        line: scored ? spec.scoreLine : spec.missLine,
        scored: shoot.scored,
        missed: shoot.missed,
        taken: shoot.taken,
      })
    }
  } else if (shoot.phase === 'resolve') {
    shoot.resolveTimer -= dt
    if (shoot.resolveTimer > 0) return
    if (shoot.scored >= shoot.winAt) {
      markKind(run, 'custom:penaltyShootout')
      events.push({ type: 'shootout-complete' })
      return
    }
    if (shoot.taken >= shoot.rounds || shoot.missed > shoot.rounds - shoot.winAt) {
      run.status = 'failed'
      events.push({ type: 'failed', line: spec.failLine || 'm-shootout-miss' })
      return
    }
    beginShootoutRound(shoot, spec, actor.rng || Math.random)
    events.push({ type: 'shootout-round', state: shoot })
  }
}

function applyEffects(run, events) {
  for (const spec of run.customs) {
    if (!EFFECT_KINDS.has(spec.handler)) continue
    if (run.appliedEffects.includes(spec.handler)) continue
    run.appliedEffects.push(spec.handler)
    markKind(run, 'custom:' + spec.handler)
    events.push({ type: 'effect', handler: spec.handler, spec })
  }
}

export function stepMissionRun(run, actor, dt) {
  const events = []
  if (run.status !== 'active') return events

  if (run.station?.open) return events
  run.elapsed += Math.max(0, dt)
  run.peakHeat = Math.max(run.peakHeat, actor.compliance || 0)
  const limit = missionTimeLimit(run)
  if (limit !== null && run.elapsed >= limit) {
    run.status = 'failed'
    events.push({ type: 'failed', reason: 'time', line: run.timer?.failLine || run.mission.timeoutLine || 'm-out-of-time' })
    return events
  }

  applyEffects(run, events)
  stepCollect(run, actor, events)
  if (run.status !== 'active') return events
  stepRoute(run, actor, events)
  if (run.status !== 'active') return events
  stepRhythm(run, actor, dt, events)
  if (run.status !== 'active') return events
  stepAvoid(run, actor, events)
  if (run.status !== 'active') return events
  stepEscort(run, actor, events)
  if (run.status !== 'active') return events
  stepEvade(run, actor, events)
  if (run.status !== 'active') return events
  stepShootout(run, actor, dt, events)
  if (run.status !== 'active') return events

  maybeComplete(run, events)
  return events
}

export function nextMissionPoint(run, actor) {
  if (!run) return null
  if (run.collect && !kindDone(run, 'collect')) {
    const remaining = run.collect.points
      .map((point, index) => ({ point, index, kind: 'collect' }))
      .filter(({ index }) => !run.collectedIndexes.includes(index))
    if (!remaining.length) return null
    remaining.sort((a, b) =>
      Math.hypot(a.point.x - actor.x, a.point.z - actor.z) -
      Math.hypot(b.point.x - actor.x, b.point.z - actor.z)
    )
    return remaining[0]
  }
  if (run.escort && !kindDone(run, 'escort')) {
    if (run.escortWaiting) {
      const { x, z } = run.escortCar
      return { point: { x, z }, index: 0, kind: 'escort' }
    }
    const point = run.escortBoarded ? run.escort.to : run.escort.from
    return { point, index: run.escortBoarded ? 1 : 0, kind: 'escort' }
  }
  const route = run.route
  if (!route?.points?.length || kindDone(run, route.kind) || !routeReady(run)) return null
  const remaining = openStops(route.points, run.completedPointIndexes).map((stop) => ({ ...stop, kind: route.kind }))
  if (!remaining.length) return null
  if (route.ordered) return remaining[0]
  remaining.sort((a, b) =>
    Math.hypot(a.point.x - actor.x, a.point.z - actor.z) -
    Math.hypot(b.point.x - actor.x, b.point.z - actor.z)
  )
  return remaining[0]
}

/**
 * The clock a mission shows is the clock it has: a timer objective, or else
 * its target time. When it runs out the job fails. A set has no clock; its
 * music is the clock.
 */
export function missionTimeLimit(run) {
  if (!run || run.rhythm) return null
  const limit = run.timer?.seconds || run.mission.targetSeconds || 0
  return limit > 0 ? limit : null
}

/** Seconds left on the clock, or null for a job without one. */
export function missionSecondsRemaining(run) {
  const limit = missionTimeLimit(run)
  return limit === null ? null : Math.max(0, limit - run.elapsed)
}

export function formatMissionClock(seconds) {
  const whole = Math.max(0, Math.ceil(seconds))
  return String(Math.floor(whole / 60)).padStart(2, '0') + ':' +
    String(whole % 60).padStart(2, '0')
}

export function formatObjective(run, templates = {}) {
  if (!run) return ''
  const remaining = missionSecondsRemaining(run)
  const clock = remaining === null ? '' : formatMissionClock(remaining)
  const withClock = (text) => (clock ? text + ' · ' + clock : text)
  if (run.mission.id === 'crate-dig' && run.collect) {
    const action = run.roomSeen === 'b-side' ? crateShopGuide(run.mission, run.collectedIndexes).action
      : run.roomSeen ? 'EXIT TO STREET'
      : run.aimedAt?.station === 'takes' ? 'ENTER B-SIDE'
      : run.aimedAt?.station === 'mix' ? 'MIX AT B-SIDE'
      : run.aimedAt?.prompt?.replace(' · ', ' ')
    if (action) return withClock(action + ' · ' + run.collectedIndexes.length + '/' + run.collect.count)
  }
  if (run.collect && !kindDone(run, 'collect')) {
    const done = run.collectedIndexes.length
    const total = run.collect.count || run.collect.points.length
    return withClock((templates.collect || 'RECOVER RECORDS ({done}/{total})')
      .replace('{done}', String(done))
      .replace('{total}', String(total)))
  }
  if (run.rhythm && !kindDone(run, 'rhythm')) {
    return withClock((templates.rhythm || 'PLAY YOUR SET · {bars} BARS')
      .replace('{bars}', String(run.rhythm.bars || 0)))
  }
  if (run.escort && !kindDone(run, 'escort')) {
    if (run.escortWaiting) return withClock('RETURN TO YOUR CAR')
    const verb = run.escortBoarded ? (templates.escort || 'DELIVER YOUR PASSENGER') : 'PICK UP YOUR PASSENGER'
    return withClock(verb)
  }
  if (run.customs.some((item) => item.handler === 'penaltyShootout') && !kindDone(run, 'custom:penaltyShootout')) {
    const shoot = run.customState.shootout
    const scored = shoot?.scored || 0
    const winAt = shoot?.winAt || 3
    return withClock(`PENALTY (${scored}/${winAt})`)
  }
  if (run.route && !kindDone(run, run.route.kind) && routeReady(run)) {
    const total = run.route.points.length
    const done = run.completedPointIndexes.length
    if (run.avoid) return withClock(run.pastSensors ? 'PATCH THE TAPE' : 'FOLLOW GOLD · AVOID X')
    if (run.mission.id === 'deal-clock') {
      return withClock('DRIVE TO ' + run.route.points[done].label + ' · ' + done + '/' + total + ' DROPS')
    }
    if (run.mission.id === 'yard-run') return withClock(done ? 'DELIVERY ' + done + '/' + (total - 1) : 'PICK UP THE GEAR')
    if (run.mission.id === 'blackout') {
      // The last stop is a set, not a sixth relay.
      const relays = total - 1
      return done < relays ? 'RELAYS ' + done + '/' + relays : 'BEDFORD · WALK TO THE DECKS'
    }
    if (run.collect) return withClock('RETURN TO BEA')
    const verb = run.route.kind === 'goto-vehicle'
      ? (templates['goto-vehicle'] || 'DRIVE TO THE MARKER ({done}/{total})')
      : (templates.goto || 'GET TO THE MARKER')
    return withClock(verb.replace('{done}', String(done)).replace('{total}', String(total)))
  }
  if (run.evade && !kindDone(run, 'evade')) {
    return withClock(templates.evade || 'LOSE THEM')
  }
  if (run.avoid) return withClock(templates.avoid || 'DO NOT TRIP A SENSOR')
  return clock
}
