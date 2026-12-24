import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'

import {
  createMissionRun,
  activateMissionRun,
  stepMissionRun,
  nextMissionPoint,
  workInReach,
  openWork,
  missionSecondsRemaining,
  formatMissionClock,
  formatObjective,
  missionTimeLimit,
  buildSensorCells,
  shuffleSensorCells,
  createShootoutState,
  beginShootoutRound,
  resolveShootoutKick,
  allProgressComplete,
  missionPrerequisitesMet,
} from '../game/mission-core.js'
import { createSet, tapLane, stepSet, lengthBeats } from '../game/set-time-core.js'
import { scoreDrive, scoreHandoff, claimTip } from '../game/courier-core.js'

const missionData = JSON.parse(fs.readFileSync(new URL('../data/missions.json', import.meta.url), 'utf8'))
const dialogueData = JSON.parse(fs.readFileSync(new URL('../data/dialogue.json', import.meta.url), 'utf8'))
const dealClock = missionData.missions.find((mission) => mission.id === 'deal-clock')

function activeRun() {
  return activateMissionRun(createMissionRun(structuredClone(dealClock)))
}

test('DEAL CLOCK timer waits for the briefing to finish', () => {
  const run = createMissionRun(structuredClone(dealClock))
  assert.deepEqual(stepMissionRun(run, { mode: 'vehicle', x: -100, z: -250 }, 30), [])
  assert.equal(run.elapsed, 0)
  assert.equal(run.status, 'briefing')
})

test('DEAL CLOCK ignores lobby radius while on foot', () => {
  const run = activeRun()
  const events = stepMissionRun(run, { mode: 'foot', x: -100, z: -250 }, 1)
  assert.equal(events.some((event) => event.type === 'point'), false)
  assert.deepEqual(run.completedPointIndexes, [])
})

test('DEAL CLOCK uses the authored lobby radius boundary', () => {
  const point = dealClock.objectives.find((objective) => objective.kind === 'goto-vehicle').points[0]
  const radius = dealClock.objectives.find((objective) => objective.kind === 'goto-vehicle').radius

  const outside = activeRun()
  assert.equal(
    stepMissionRun(outside, { mode: 'vehicle', x: point.x + radius + 0.01, z: point.z }, 0)
      .some((event) => event.type === 'point'),
    false
  )

  const inside = activeRun()
  assert.equal(
    stepMissionRun(inside, { mode: 'vehicle', x: point.x + radius - 0.01, z: point.z }, 0)
      .some((event) => event.type === 'point'),
    true
  )
})

test('DEAL CLOCK counts each lobby only once', () => {
  const run = activeRun()
  const first = run.route.points[0]
  const actor = { mode: 'vehicle', x: first.x, z: first.z }
  assert.equal(stepMissionRun(run, actor, 1).filter((event) => event.type === 'point').length, 1)
  assert.equal(stepMissionRun(run, actor, 1).filter((event) => event.type === 'point').length, 0)
  assert.deepEqual(run.completedPointIndexes, [0])
})

test('DEAL CLOCK completes after four unique vehicle stops', () => {
  const run = activeRun()
  let compliance = 0
  let finalPoint = null
  for (const point of run.route.points) {
    const events = stepMissionRun(run, { mode: 'vehicle', x: point.x, z: point.z }, 1)
    compliance += events.reduce((sum, event) => sum + (event.complianceDelta || 0), 0)
    finalPoint = events.find((event) => event.type === 'point') || finalPoint
  }
  assert.equal(run.status, 'complete')
  assert.deepEqual(run.completedPointIndexes, [0, 1, 2, 3])
  assert.equal(compliance, 4)
  assert.equal(finalPoint.line, null)
})

test('DEAL CLOCK folds a rushed final handoff into one win call and keeps the next booking', () => {
  for (const [speeds, win, tip] of [
    [[6.9, 6.9, 6.9, 6.9], 'm-deal-clock-win', 22],
    [[7, 6.9, 6.9, 6.9], 'm-deal-clock-win', 15],
    [[6.9, 6.9, 6.9, 7], 'm-deal-clock-win-rushed', 15],
    [[7, 7, 7, 7], 'm-deal-clock-win-rushed', 0],
  ]) {
    const run = activeRun()
    const calls = []
    for (const [index, point] of run.route.points.entries()) {
      // 6.9 and 7 m/s straddle the rounded 15 mph limit on the speedometer.
      const car = { ...point, mode: 'vehicle', speed: speeds[index] }
      scoreDrive(run, car, 1 / 60)
      const events = stepMissionRun(run, car, 1 / 60)
      const stop = events.find(e => e.type === 'point')
      assert.equal(scoreHandoff(run, stop), speeds[index] === 6.9)
      if (index === 3) assert.equal(stop.line, null, 'avoid a second call at the final lobby')
      for (const event of events) if (event.type === 'complete') calls.push(event.line)
    }
    assert.deepEqual(calls, [win])
    assert.equal(claimTip(run), tip)
    assert.deepEqual(run.mission.reward.unlocks, ['crate-dig'])
    assert.match(dialogueData.lines[win].text, /Bea/)
    if (win === 'm-deal-clock-win-rushed') assert.match(dialogueData.lines[win].text, /Heat/)
  }
})

test('DEAL CLOCK lobbies each have their own line, and every line a job names exists', () => {
  const run = activeRun()
  const lines = run.route.points.map((point) =>
    stepMissionRun(run, { mode: 'vehicle', x: point.x, z: point.z }, 1).find((event) => event.type === 'point').line)
  assert.deepEqual(lines, [...run.route.onEach.lines, null])
  assert.ok(run.route.onEach.rushedLine)

  const said = new Set(Object.keys(dialogueData.lines))
  for (const mission of missionData.missions) {
    const named = [mission.startLine, mission.reward?.line, mission.reward?.rushedLine]
    for (const objective of mission.objectives || []) {
      named.push(objective.failLine, objective.onEach?.line, objective.onEach?.rushedLine, ...(objective.onEach?.lines || []))
    }
    for (const id of named.filter(Boolean)) assert.ok(said.has(id), mission.id + ' names a missing line: ' + id)
  }
})

test('DEAL CLOCK times out at its authored limit and remains retryable', () => {
  const first = activeRun()
  const events = stepMissionRun(first, { mode: 'vehicle', x: 999, z: 999 }, 165)
  assert.equal(first.status, 'failed')
  assert.deepEqual(events.find((event) => event.type === 'failed'), {
    type: 'failed',
    reason: 'time',
    line: dealClock.objectives.find((objective) => objective.kind === 'timer').failLine,
  })

  const retry = activeRun()
  assert.equal(retry.status, 'active')
  assert.equal(retry.elapsed, 0)
  assert.deepEqual(retry.completedPointIndexes, [])
})

test('unordered routes choose the nearest incomplete stop', () => {
  // DEAL CLOCK's stops with the order taken off.
  const unordered = structuredClone(dealClock)
  const stops = unordered.objectives.find((objective) => objective.kind === 'goto-vehicle')
  delete stops.ordered
  const run = activateMissionRun(createMissionRun(unordered))
  const west = stops.points.findIndex((point) => point.x === -100 && point.z === -250)
  assert.equal(nextMissionPoint(run, { x: -80, z: -250 }).index, west)
  stepMissionRun(run, { mode: 'vehicle', x: -100, z: -250 }, 1)
  assert.notEqual(nextMissionPoint(run, { x: -80, z: -250 }).index, west)
})

test('DEAL CLOCK runs its stops in order, a lap of the block from where the loaner points', () => {
  const run = activeRun()
  const [first, second] = run.route.points
  // Driving past a later stop first does not count it.
  stepMissionRun(run, { mode: 'vehicle', x: second.x, z: second.z }, 1)
  assert.deepEqual(run.completedPointIndexes, [])
  assert.equal(nextMissionPoint(run, { x: second.x, z: second.z }).index, 0)
  stepMissionRun(run, { mode: 'vehicle', x: first.x, z: first.z }, 1)
  assert.equal(nextMissionPoint(run, { x: first.x, z: first.z }).index, 1)
})

test('mission clock formatting is stable at minute boundaries', () => {
  const run = activeRun()
  stepMissionRun(run, { mode: 'vehicle', x: 999, z: 999 }, 68.2)
  assert.ok(Math.abs(missionSecondsRemaining(run) - 96.8) < 1e-9)
  assert.equal(formatMissionClock(missionSecondsRemaining(run)), '01:37')
  assert.equal(formatMissionClock(0), '00:00')
})

const crateDig = missionData.missions.find((mission) => mission.id === 'crate-dig')
const setTime = missionData.missions.find((mission) => mission.id === 'set-time')
const coldBoot = missionData.missions.find((mission) => mission.id === 'cold-boot')
const escort = missionData.missions.find((mission) => mission.id === 'escort')
const shootout = missionData.missions.find((mission) => mission.id === 'shootout')
const blackout = missionData.missions.find((mission) => mission.id === 'blackout')
const yardRun = missionData.missions.find((mission) => mission.id === 'yard-run')

function of(mission) {
  return activateMissionRun(createMissionRun(structuredClone(mission)))
}

test('CRATE DIG ignores the store until every record is collected', () => {
  const run = of(crateDig)
  const store = crateDig.objectives.find((item) => item.kind === 'goto').points[0]
  stepMissionRun(run, { mode: 'foot', x: store.x, z: store.z }, 1)
  // Asking Bea at the counter gets you her father's part, never the mix.
  const asked = { mode: 'foot', ...store.room, room: 'b-side', ask: 'route:0' }
  assert.deepEqual(stepMissionRun(run, asked, 1), [])
  assert.equal(run.status, 'active')
  assert.deepEqual(run.completedPointIndexes, [])
})

test('CRATE DIG collects each record once and then requires the store return', () => {
  const run = of(crateDig)
  const collect = crateDig.objectives.find((item) => item.kind === 'collect')
  const store = crateDig.objectives.find((item) => item.kind === 'goto').points[0]
  // Each part belongs to somebody: you ask, you do the work, and then it is yours.
  const visit = (stage, index, point) => {
    const here = { mode: 'foot', ...(point.room ? { ...point.room, room: point.room.id } : { x: point.x, z: point.z }) }
    assert.deepEqual(stepMissionRun(run, here, 0.2), [], 'nothing is handed over for turning up')
    assert.equal(stepMissionRun(run, { ...here, ask: `${stage}:${index}` }, 0.2)[0].station.type, point.station)
    run.station.open = false
    run.station.cleared = true
    return stepMissionRun(run, here, 0.2)
  }
  collect.points.forEach((point, index) => {
    const events = visit('collect', index, point)
    assert.equal(events.filter((event) => event.type === 'collect').length, 1)
    assert.equal(events.find((event) => event.type === 'collect').index, index)
  })
  assert.equal(run.collectedIndexes.length, 6)
  assert.equal(run.status, 'active')
  assert.equal(nextMissionPoint(run, store).kind, 'goto')
  const finish = visit('route', 0, store)
  assert.equal(run.status, 'complete')
  assert.equal(finish.some((event) => event.type === 'complete'), true)
})

test('CRATE DIG: the clock on screen is the deadline, and it runs out at zero, not a second before', () => {
  const run = of(crateDig)
  const far = { mode: 'foot', x: 9999, z: 9999 }
  stepMissionRun(run, far, crateDig.targetSeconds - 0.5)
  assert.equal(run.status, 'active')
  assert.ok(Math.abs(missionSecondsRemaining(run) - 0.5) < 1e-9)
  assert.match(formatObjective(run, missionData.templates), /00:00|00:01/)
  const events = stepMissionRun(run, far, 0.5)
  assert.equal(run.status, 'failed')
  assert.deepEqual(events, [{ type: 'failed', reason: 'time', line: 'm-out-of-time' }])
})

test('SET TIME and BLACKOUT have no deadline, every other job fails when the clock hits zero', () => {
  const far = { mode: 'foot', x: 9999, z: 9999, compliance: 3 }
  for (const mission of missionData.missions) {
    const run = of(mission)
    const limit = missionTimeLimit(run)
    const line = formatObjective(run, missionData.templates)
    if (mission.id === 'set-time' || mission.id === 'blackout') {
      assert.equal(limit, null)
      assert.doesNotMatch(line, /\d\d:\d\d/, mission.id + ' has no countdown')
      stepMissionRun(run, far, (mission.targetSeconds || 420) * 10)
      assert.equal(run.status, 'active', mission.id + ' never times out')
      continue
    }
    assert.ok(limit > 0, mission.id + ' has a clock')
    assert.match(line, /\d\d:\d\d/, mission.id + ' shows its clock')
    stepMissionRun(run, far, limit - 0.25)
    assert.equal(run.status, 'active', mission.id + ' is still on with a quarter second left')
    const events = stepMissionRun(run, far, 0.25)
    assert.equal(run.status, 'failed', mission.id + ' ran out of time')
    const failed = events.find((event) => event.type === 'failed')
    assert.equal(failed.reason, 'time')
    assert.ok(failed.line, mission.id + ' says something when it runs out')
  }
})

test('YARD RUN is a supported ordered vehicle route with a hard timer', () => {
  const run = of(yardRun)
  const route = yardRun.objectives.find((item) => item.kind === 'goto-vehicle')
  for (const point of route.points) {
    stepMissionRun(run, { mode: 'vehicle', x: point.x, z: point.z }, 1)
  }
  assert.equal(run.status, 'complete')
  assert.deepEqual(run.completedPointIndexes, [0, 1, 2, 3, 4, 5])

  const late = of(yardRun)
  const fail = stepMissionRun(late, { mode: 'vehicle', x: 0, z: 0 }, 120)
  assert.equal(late.status, 'failed')
  assert.equal(fail[0].type, 'failed')
})

function playedSet(play) {
  const set = createSet({ bpm: 124, bars: setTime.objectives[0].bars })
  if (play) for (const note of set.notes) tapLane(set, note.lane, note.beat)
  stepSet(set, lengthBeats(set))
  return set
}

test('SET TIME waits on the decks: no clock, no failure, until the set itself ends', () => {
  const run = of(setTime)
  for (let i = 0; i < 20; i++) {
    assert.deepEqual(stepMissionRun(run, { mode: 'foot', x: 0, z: 0, bpm: 124, pulse: i % 2 === 0 }, 30), [])
  }
  assert.equal(run.status, 'active')
  assert.match(formatObjective(run, missionData.templates), /PLAY YOUR SET/)
})

test('SET TIME clears when the room was held, and keeps the set for the result', () => {
  const run = of(setTime)
  const set = playedSet(true)
  assert.equal(set.status, 'cleared')
  const events = stepMissionRun(run, { mode: 'foot', x: 0, z: 0, set }, 0.016)
  assert.equal(run.status, 'complete')
  assert.deepEqual(events.map((event) => event.type), ['rhythm-complete', 'complete'])
  assert.equal(run.setSummary, set)
})

test('SET TIME fails with the room\'s line when it empties, its own when you walk off, and retries fresh', () => {
  const spec = setTime.objectives[0]
  const emptied = of(setTime)
  const quiet = playedSet(false)
  assert.equal(quiet.status, 'emptied')
  const lost = stepMissionRun(emptied, { mode: 'foot', x: 0, z: 0, set: quiet }, 0.016)
  assert.equal(emptied.status, 'failed')
  assert.deepEqual(lost, [{ type: 'failed', reason: 'set', line: spec.failLine }])

  const walked = of(setTime)
  const left = stepMissionRun(walked, { mode: 'foot', x: 0, z: 0, set: { ...quiet, status: 'walked' } }, 0.016)
  assert.equal(walked.status, 'failed')
  assert.equal(left[0].line, spec.walkLine)

  const retry = of(setTime)
  assert.equal(retry.status, 'active')
  assert.equal(retry.setSummary, null)
})

test('COLD BOOT shuffles a data-driven sensor grid and respawns on a trip', () => {
  const spec = coldBoot.objectives.find((item) => item.kind === 'avoid')
  const cells = buildSensorCells(spec, { x: 0, z: 0 })
  assert.equal(cells.length, spec.sensorGrid.rows * spec.sensorGrid.cols)
  shuffleSensorCells(cells, spec, () => 0.1)
  const live = cells.filter((cell) => cell.active)
  assert.equal(live.length, Math.round(cells.length * spec.sensorGrid.activeFraction))

  const run = of(coldBoot)
  stepMissionRun(run, { mode: 'foot', x: 80, z: 80 }, 0.05)
  assert.ok(run.activeCells.length > 0)
  run.lastSafe = { x: 12, z: 12 }
  const hot = run.activeCells.find((cell) => cell.active)
  const actor = { mode: 'foot', x: hot.x, z: hot.z }
  const events = stepMissionRun(run, actor, 0.2)
  assert.equal(events.some((event) => event.type === 'sensor-trip'), true)
  assert.equal(actor.x, 12)
  assert.ok(run.elapsed >= spec.onTrip.penaltySeconds)
})

test('ESCORT boards in-vehicle, tickets speed, and fails at the compliance cap', () => {
  const run = of(escort)
  const spec = escort.objectives[0]
  stepMissionRun(run, { mode: 'foot', x: spec.from.x, z: spec.from.z, speed: 0, compliance: 0 }, 0.2)
  assert.equal(run.escortBoarded, false)
  stepMissionRun(run, { mode: 'vehicle', x: spec.from.x, z: spec.from.z, speed: 10, compliance: 0 }, 0.2)
  assert.equal(run.escortBoarded, true)

  const ticket = stepMissionRun(run, {
    mode: 'vehicle', x: spec.from.x, z: spec.from.z, speed: spec.speedLimit + 1, compliance: 0,
  }, 0.2)
  assert.equal(ticket.some((event) => event.type === 'escort-speed'), true)
  assert.equal(ticket[0].complianceDelta, 1)

  const doomed = of(escort)
  doomed.escortBoarded = true
  const fail = stepMissionRun(doomed, {
    mode: 'vehicle', x: spec.from.x, z: spec.from.z, speed: 10, compliance: 5,
  }, 0.2)
  assert.equal(doomed.status, 'failed')
  assert.equal(fail[0].line, 'm-escort-fail')

  const finish = of(escort)
  finish.escortBoarded = true
  stepMissionRun(finish, { mode: 'vehicle', x: spec.to.x, z: spec.to.z, speed: 10, compliance: 1 }, 0.2)
  assert.equal(finish.status, 'complete')
})

test('ESCORT keeps the passenger in their original car until that car reaches the drop-off', () => {
  const run = of(escort)
  const { from, to, speedLimit } = run.escort
  const car = { mode: 'vehicle', vehicleKind: 'car', vehicleId: 17 }
  const parked = { x: to.x + 12, z: to.z }
  stepMissionRun(run, { ...car, ...from }, 0.1)
  stepMissionRun(run, { ...car, ...parked }, 0.1)
  const walk = stepMissionRun(run, { mode: 'foot', ...to }, 1)
  assert.equal(run.status, 'active', 'walking home leaves the passenger in the parked car')
  assert.deepEqual(walk.map(event => event.type), ['escort-return'])
  assert.deepEqual(nextMissionPoint(run).point, parked)
  assert.match(formatObjective(run), /RETURN TO YOUR CAR/)
  const otherCar = { ...car, vehicleId: 18, ...to, speed: speedLimit + 1 }
  assert.deepEqual(stepMissionRun(run, otherCar, 1), [], 'no reward, repeated prompt or speeding ticket in a different car')
  assert.equal(run.status, 'active')
  assert.equal(run.escortBoarded, true)
  const resume = stepMissionRun(run, { ...car, ...parked }, 1)
  assert.deepEqual(resume.map(event => event.type), ['escort-resume'])
  assert.deepEqual(nextMissionPoint(run).point, to)
  assert.match(formatObjective(run), /DELIVER YOUR PASSENGER/)
  const arrival = stepMissionRun(run, { ...car, ...to }, 1)
  assert.deepEqual(arrival.map(event => event.type), ['escort-complete', 'complete'])
  assert.deepEqual(stepMissionRun(run, { ...car, ...to }, 1), [])
})

test('ESCORT requires a passenger seat and recovers a removed ride at the pickup', () => {
  const run = of(escort)
  const { from, to } = run.escort
  for (const vehicleKind of ['skateboard', 'scooter']) {
    stepMissionRun(run, { mode: 'vehicle', vehicleKind, vehicleId: 23, ...from }, 0.1)
    assert.equal(run.escortBoarded, false)
  }
  const car = { mode: 'vehicle', vehicleKind: 'car', vehicleId: 26 }
  stepMissionRun(run, { ...car, ...from }, 0.1)
  const replacement = { ...car, vehicleId: 27 }
  stepMissionRun(run, { ...replacement, ...to, escortCarRemoved: true }, 0.1)
  assert.equal(run.escortBoarded, false)
  assert.deepEqual(nextMissionPoint(run).point, from)
  stepMissionRun(run, { ...replacement, ...from }, 0.1)
  stepMissionRun(run, { ...replacement, ...to }, 0.1)
  assert.equal(run.status, 'complete')
})

test('SHOOTOUT is best-of-five to three with an honest-tell keeper', () => {
  const spec = shootout.objectives[0]
  const state = beginShootoutRound(createShootoutState(spec), spec, () => 0.1)
  assert.equal(state.honest, true)
  assert.equal(state.tell, state.keeperDive)
  assert.equal(resolveShootoutKick(state, -state.keeperDive), true)
  assert.equal(state.scored, 1)

  const run = of(shootout)
  stepMissionRun(run, { mode: 'foot', x: 0, z: 26, kick: false }, 0.05)
  for (let i = 0; i < 3; i++) {
    const aim = -run.customState.shootout.keeperDive
    stepMissionRun(run, { mode: 'foot', x: 0, z: 26, kick: true, aim }, 0.05)
    stepMissionRun(run, { mode: 'foot', x: 0, z: 26, kick: false, aim }, 0.8)
  }
  assert.equal(run.status, 'complete')
})

test('BLACKOUT lights five districts in any order, then needs a set on foot and the Heat cleared', () => {
  const run = of(blackout)
  assert.equal(run.mission.forceNight, true)
  assert.equal(missionTimeLimit(run), null)
  assert.equal(run.route.kind, 'goto')
  assert.equal(run.route.radius, 12)
  const decks = run.route.points.at(-1)
  assert.equal(decks.radius, 3)
  const party = { mode: 'foot', x: decks.x, z: decks.z, compliance: 3, ask: 'route:5' }
  const events = stepMissionRun(run, party, 0.2)
  assert.equal(events.some((event) => event.type === 'effect' && event.handler === 'blackoutCity'), true)
  assert.equal(events.some((event) => event.type === 'evade-start'), true)
  assert.equal(events.some((event) => event.type === 'station'), false)
  assert.equal(allProgressComplete(run), false)
  assert.deepEqual(stepMissionRun(run, party, 600), [], 'no deadline, no repeated power cut')
  assert.equal(missionSecondsRemaining(run), null)
  assert.deepEqual(openWork(run).map(stop => stop.index), [0, 1, 2, 3, 4])
  const order = [4, 1, 0, 3, 2]
  for (const [done, index] of order.entries()) {
    assert.equal(formatObjective(run), 'RELAYS ' + done + '/5')
    assert.equal(workInReach(run, party), null)
    assert.notEqual(nextMissionPoint(run, party).index, 5, 'decks hidden until all districts are lit')
    const point = run.route.points[index]
    const here = { mode: done % 2 ? 'vehicle' : 'foot', x: point.x, z: point.z, compliance: 3 }
    assert.equal(nextMissionPoint(run, here).index, index)
    const opened = stepMissionRun(run, here, 0.2)
    assert.equal(opened.find(event => event.type === 'station').station.type, point.station)
    assert.equal(run.completedPointIndexes.length, done)
    run.station.open = false
    run.station.cleared = true
    assert.equal(stepMissionRun(run, here, 0)[0].index, index)
    assert.deepEqual(stepMissionRun(run, here, 0.2), [])
  }
  assert.deepEqual(run.completedPointIndexes, order)
  assert.equal(nextMissionPoint(run, party).point, decks)
  assert.deepEqual(openWork(run).map(stop => stop.index), [5])
  assert.match(formatObjective(run), /BEDFORD.*DECKS/)
  const parked = { ...party, mode: 'vehicle' }
  assert.equal(workInReach(run, parked), null)
  assert.deepEqual(stepMissionRun(run, parked, 0.2), [])
  assert.deepEqual(stepMissionRun(run, { ...party, ask: null }, 0.2), [])
  assert.equal(workInReach(run, party).key, party.ask)
  assert.equal(stepMissionRun(run, party, 0.2)[0].station.type, 'block-party')
  run.station.open = false
  run.station.cleared = true
  assert.deepEqual(stepMissionRun(run, party, 0).map(event => event.type), ['point', 'route-complete'])
  assert.equal(run.status, 'active')
  assert.equal(nextMissionPoint(run, party), null)
  const finish = stepMissionRun(run, { ...party, compliance: 0 }, 0.2)
  assert.deepEqual(finish.map(event => event.type), ['evade-complete', 'complete'])
  assert.equal(run.status, 'complete')
  assert.equal(allProgressComplete(run), true)
})

test('BLACKOUT arms compliance before accepting a zero-compliance evade', () => {
  const run = of(blackout)
  const stale = stepMissionRun(run, {
    mode: 'vehicle', x: 0, z: 0, compliance: 0,
  }, 0.2)
  assert.equal(stale.some((event) => event.type === 'evade-start' && event.compliance === 1), true)
  assert.equal(stale.some((event) => event.type === 'evade-complete'), false)
  assert.equal(run.completedKinds.includes('evade'), false)

  const escalated = stepMissionRun(run, {
    mode: 'vehicle', x: 0, z: 0, compliance: 1,
  }, 0.2)
  assert.equal(escalated.some((event) => event.type === 'evade-complete'), false)
  assert.equal(run.completedKinds.includes('evade'), false)

  const escaped = stepMissionRun(run, {
    mode: 'vehicle', x: 0, z: 0, compliance: 0,
  }, 0.2)
  assert.equal(escaped.some((event) => event.type === 'evade-complete'), true)
  assert.equal(run.completedKinds.includes('evade'), true)
})

test('campaign prerequisites block both branch shortcuts to the finale', () => {
  const all = missionData.missions
  const byId = (id) => all.find((mission) => mission.id === id)

  const yardFirst = new Set(['deal-clock', 'crate-dig', 'set-time', 'cold-boot', 'yard-run'])
  assert.equal(missionPrerequisitesMet(byId('escort'), yardFirst, all), false)
  assert.equal(missionPrerequisitesMet(byId('blackout'), yardFirst, all), false)

  const shootoutFirst = new Set(['deal-clock', 'crate-dig', 'set-time', 'cold-boot', 'shootout'])
  assert.equal(missionPrerequisitesMet(byId('escort'), shootoutFirst, all), true)
  shootoutFirst.add('escort')
  assert.equal(missionPrerequisitesMet(byId('blackout'), shootoutFirst, all), false)

  const everyPreFinale = new Set(
    all.filter((mission) => !mission.finale).map((mission) => mission.id)
  )
  assert.equal(missionPrerequisitesMet(byId('blackout'), everyPreFinale, all), true)

  everyPreFinale.delete('shootout')
  assert.equal(missionPrerequisitesMet(byId('blackout'), everyPreFinale, all), false)
  everyPreFinale.add('shootout')
  everyPreFinale.delete('yard-run')
  assert.equal(missionPrerequisitesMet(byId('blackout'), everyPreFinale, all), false)
})

test('objective copy uses authored templates', () => {
  const run = of(crateDig)
  const line = formatObjective(run, missionData.templates)
  assert.match(line, /RECOVER RECORDS \(0\/6\)/)
})

test('Crate Dig names the next action at B-Side and keeps the count and deadline', () => {
  const run = of(crateDig)
  const read = () => formatObjective(run, missionData.templates)
  run.aimedAt = run.collect.points[0]
  assert.equal(read(), 'ENTER B-SIDE · 0/6 · 06:00')
  run.roomSeen = 'b-side'
  assert.equal(read(), 'DIG AT COUNTER · 0/6 · 06:00')
  run.collectedIndexes.push(0)
  run.elapsed = 180
  assert.equal(read(), 'BACK DOOR TO OTIS · 1/6 · 03:00')
  run.roomSeen = null
  run.aimedAt = run.collect.points[2]
  assert.equal(read(), 'PLAY OTIS’S DRUMS · 1/6 · 03:00')
  run.roomSeen = 'b-side'
  run.collectedIndexes.push(2)
  assert.equal(read(), 'EXIT TO STREET · 2/6 · 03:00')
  run.collectedIndexes.push(3, 1, 5, 4)
  run.completedKinds.push('collect')
  assert.equal(read(), 'MIX AT COUNTER · 6/6 · 03:00')
})
