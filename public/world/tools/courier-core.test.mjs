import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import { claimTip, handoffTip, pickRequest, REQUEST_AFTER, REQUEST_GAP, REQUEST_TIP, REQUEST_WINDOW, scoreDrive, scoreHandoff } from '../game/courier-core.js'
import { activateMissionRun, createMissionRun, stepMissionRun } from '../game/mission-core.js'
import { createNight, relight, stepApproach } from '../game/blackout-core.js'

const { missions } = JSON.parse(fs.readFileSync(new URL('../data/missions.json', import.meta.url)))
const start = id => activateMissionRun(createMissionRun(missions.find(m => m.id === id)))
const car = { mesh: { id: 90 }, speed: 10, x: 0, z: 0 }
const tick = 1 / 60

test('Deal Clock accepts fast stops but only pays for slow approaches, once on winning', () => {
  const run = start('deal-clock')
  const speeds = [6.9, 7, -6.8, 16] // 15, 16, 15 and 36 on the speedometer
  for (const [index, point] of run.route.points.entries()) {
    const ride = { ...car, ...point, speed: speeds[index] }
    scoreDrive(run, ride, tick)
    assert.equal(claimTip(run), 0)
    const events = stepMissionRun(run, { ...ride, mode: 'vehicle' }, tick)
    for (const event of events) {
      scoreHandoff(run, event)
      scoreHandoff(run, event)
    }
  }
  assert.equal(run.status, 'complete')
  assert.equal(run.courier.clean, 2)
  assert.equal(claimTip(run), 8)
  assert.equal(claimTip(run), 0)
})

test('Deal Clock streak: each smooth handoff in a row tips a dollar more, a rushed one resets it', () => {
  const run = start('deal-clock')
  const handoff = (index, speed) => {
    const ride = { ...car, ...run.route.points[index], speed }
    scoreDrive(run, ride, tick)
    const events = stepMissionRun(run, { ...ride, mode: 'vehicle' }, tick)
    const point = events.find(event => event.type === 'point')
    const clean = scoreHandoff(run, point)
    // Counted once: the same stop again says nothing and pays nothing.
    assert.equal(scoreHandoff(run, point), undefined)
    return [clean, run.courier.cue]
  }
  assert.equal(handoffTip(null), 4)
  assert.deepEqual(handoff(0, 5), [true, 'Clean +$4'])
  assert.deepEqual(handoff(1, 5), [true, 'Clean +$5'])
  assert.equal(handoffTip(run.courier), 6)
  assert.deepEqual(handoff(2, 12), [false, 'Too fast'])
  assert.equal(handoffTip(run.courier), 4)
  assert.deepEqual(handoff(3, 5), [true, 'Clean +$4'])
  assert.equal(run.status, 'complete')
  assert.equal(run.courier.clean, 3)
  assert.equal(claimTip(run), 13)
  // Other jobs never report a handoff, so their Heat is untouched.
  const other = start('yard-run')
  assert.equal(scoreHandoff(other, { type: 'point', index: 0 }), undefined)
})

test('Deal Clock suggests braking earlier at high speed but never below the target', () => {
  const run = start('deal-clock')
  const first = run.route.points[0]
  const approach = { ...car, ...first, x: first.x - 36 }
  assert.equal(scoreDrive(run, approach, tick).brake, false)
  assert.equal(scoreDrive(run, { ...approach, speed: 22 }, tick).brake, true)
  assert.equal(scoreDrive(run, { ...approach, ...first, speed: 4 }, tick).brake, false)
})

test('Yard Run carries crane quality onto the road and charges a scrape only once', () => {
  const run = start('yard-run')
  run.loadQuality = 0
  assert.equal(scoreDrive(run, car, tick).quality, .7)
  const perfect = start('yard-run')
  perfect.loadQuality = 1
  assert.equal(scoreDrive(perfect, car, tick).quality, 1)
  const hit = { ...car, lastImpact: 14, lateralAccel: 20 }
  const dent = scoreDrive(perfect, hit, tick).quality
  assert.equal(dent, .75)
  for (let i = 0; i < 20; i++) assert.equal(scoreDrive(perfect, hit, tick).quality, dent)
  assert.equal(scoreDrive(perfect, car, tick).quality, dent)
  assert.equal(scoreDrive(perfect, hit, tick).quality, .5)
  perfect.status = 'complete'
  assert.equal(claimTip(perfect), 10)
})

test('Sharp turns cost the same across time slices and cargo never drops below zero', () => {
  const results = [30, 60, 120].map(hz => {
    const run = start('yard-run')
    run.loadQuality = .5
    const corner = { ...car, lateralAccel: -12 }
    for (let i = 0; i < hz * 2; i++) scoreDrive(run, corner, 1 / hz)
    const quality = run.courier.quality
    for (let i = 0; i < hz * 20; i++) scoreDrive(run, corner, 1 / hz)
    assert.equal(run.courier.quality, 0)
    return Math.round(quality * 100)
  })
  assert.deepEqual(results, [74, 74, 74])
})

test('A real compact can take a slow corner cleanly while a fast right angle shifts the load', async () => {
  globalThis.location = { search: '' }
  globalThis.matchMedia = () => ({ matches: false })
  globalThis.window = { devicePixelRatio: 1 }
  globalThis.screen = { width: 390, height: 844 }
  const { CollisionWorld, stepVehicle } = await import('../engine/physics.js')
  const { archetypes } = JSON.parse(fs.readFileSync(new URL('../data/vehicles.json', import.meta.url)))
  const road = new CollisionWorld()
  function corner(speed) {
    const run = start('yard-run')
    const ride = { ...car, kind: 'car', yaw: 0, speed, lateral: 0, angularVel: 0 }
    for (let t = 0; ride.yaw < Math.PI / 2 && t < 300; t++) {
      const controls = { throttle: ride.speed < speed ? 1 : 0, steer: 1, brake: 0 }
      stepVehicle(ride, archetypes.compact.handling, controls, tick, road)
      scoreDrive(run, ride, tick)
    }
    assert.ok(ride.yaw >= Math.PI / 2)
    return run.courier.quality
  }
  assert.equal(corner(4), 1)
  const fast = corner(16)
  assert.ok(fast < .94 && fast > .85, 'one rushed corner should cost some, never all, of the bonus')
})

test('Escort only scores the boarded car and recovers on a smooth moving stretch', () => {
  const run = start('escort')
  assert.equal(scoreDrive(run, car, tick), null)
  stepMissionRun(run, { mode: 'vehicle', vehicleId: car.mesh.id, ...run.escort.from }, tick)
  assert.equal(scoreDrive(run, { ...car, speed: run.escort.speedLimit }, tick).quality, 1)
  assert.equal(scoreDrive(run, { ...car, speed: run.escort.speedLimit + 1 }, tick).cue, 'Slow down')
  const rough = scoreDrive(run, { ...car, longitudinalAccel: -12 }, 1).quality
  assert.ok(rough < .92)
  assert.equal(scoreDrive(run, null, 1), null)
  assert.equal(scoreDrive(run, { ...car, mesh: { id: 88 }, lastImpact: 10 }, 1), null)
  assert.equal(scoreDrive(run, { ...car, speed: 0 }, 1).quality, rough)
  assert.ok(scoreDrive(run, car, 1).quality > rough)
  assert.equal(scoreDrive(run, car, 20).quality, 1)
  stepMissionRun(run, { mode: 'vehicle', vehicleId: car.mesh.id, ...run.escort.to }, tick)
  assert.equal(claimTip(run), 20)
})

test('Failure, retries and other missions cannot inherit a pending tip', () => {
  const run = start('deal-clock')
  scoreDrive(run, { ...car, speed: 5 }, tick)
  scoreHandoff(run, { type: 'point', index: 0 })
  stepMissionRun(run, car, run.timer.seconds)
  assert.equal(run.status, 'failed')
  assert.equal(claimTip(run), 0)
  assert.equal(scoreDrive(start('deal-clock'), car, tick).clean, 0)
  assert.equal(scoreDrive(start('blackout'), car, tick), null)
})

test('BLACKOUT uses the same rounded 15 mph as Deal Clock, even in reverse, without paying a handoff tip', () => {
  for (const speed of [6.9, 7, -6.9, -7]) {
    const run = start('blackout')
    const { x, z, relay: id } = run.route.points[0]
    const night = createNight([{ x, z, id }])
    const approach = { ...car, x: x + 20, z, speed }
    const clean = scoreDrive(start('deal-clock'), approach, tick).ready
    assert.equal(scoreDrive(run, approach, tick), null)
    stepApproach(night, approach)
    stepApproach(night, { x, z, speed: 0 }) // braking at the cabinet can't undo a noisy approach
    assert.equal(relight(night, id).quiet, clean)
    const here = { mode: 'vehicle', x, z, speed: 0, compliance: 1 }
    stepMissionRun(run, here, tick)
    run.station.open = false
    run.station.cleared = true
    const point = stepMissionRun(run, here, 0).find(event => event.type === 'point')
    assert.equal(point.index, 0)
    assert.equal(scoreHandoff(run, point), undefined)
    assert.equal(run.courier, undefined)
  }
})

test('SLOW JAM: the engineer asks twice, a played request lifts comfort and adds to the tip', () => {
  const run = start('escort')
  stepMissionRun(run, { mode: 'vehicle', vehicleId: car.mesh.id, ...run.escort.from }, tick)
  const radio = { on: true, station: 'SUNS', choices: ['WGRD', 'SUNS', 'MNFR'] }
  let score
  for (let t = 1; t < REQUEST_AFTER; t++) score = scoreDrive(run, car, 1, radio)
  assert.equal(score.requests.want, null, 'asked before the ride settled in')
  score = scoreDrive(run, car, 1.5, radio)
  assert.deepEqual(score.event, { type: 'request', station: score.requests.want, first: true })
  const first = score.requests.want
  assert.ok(['WGRD', 'MNFR'].includes(first), 'asked for the station already playing')
  assert.equal(scoreDrive(run, car, tick, radio).event, null, 'one request, announced once')

  // A hard stop costs comfort. Playing the request wins some of it back.
  scoreDrive(run, { ...car, longitudinalAccel: -12 }, 3, radio)
  const shaken = run.courier.quality
  assert.ok(shaken < .8)
  for (let i = 0; i < 59; i++) {
    assert.equal(scoreDrive(run, car, tick, { ...radio, station: first }).event, null)
  }
  score = scoreDrive(run, car, tick, { ...radio, station: first })
  assert.deepEqual(score.event, { type: 'played', station: first })
  assert.ok(score.quality > shaken + .11, 'the request did not settle the passenger')
  assert.equal(score.cue, 'Request played')

  // The second request waits, never repeats the first, and lapses quietly.
  const playing = { ...radio, station: first }
  for (let t = 0; t < REQUEST_GAP - 1; t++) assert.equal(scoreDrive(run, car, 1, playing).requests.want, null)
  score = scoreDrive(run, car, 1.5, playing)
  assert.equal(score.event.type, 'request')
  assert.equal(score.event.first, false)
  const second = score.requests.want
  assert.notEqual(second, first)
  const steady = score.quality
  for (let t = 0; t < REQUEST_WINDOW - 1; t++) assert.equal(scoreDrive(run, car, 1, playing).event, null)
  score = scoreDrive(run, car, 1.5, playing)
  assert.deepEqual(score.event, { type: 'lapsed', station: second })
  assert.ok(score.quality >= steady, 'an ignored request cost comfort')
  for (let t = 0; t < 120; t++) assert.equal(scoreDrive(run, car, 1, playing).event, null, 'asked a third time')

  stepMissionRun(run, { mode: 'vehicle', vehicleId: car.mesh.id, ...run.escort.to }, tick)
  assert.equal(claimTip(run), Math.round(run.courier.quality * 20) + REQUEST_TIP)
})

test('SLOW JAM requests never ask for what is playing and vary with the ride clock', () => {
  assert.equal(pickRequest([], 'SUNS', null, 3), null)
  assert.equal(pickRequest(['SUNS'], 'SUNS', null, 3), null)
  for (let clock = 0; clock < 20; clock += .37) assert.equal(pickRequest(['WGRD', 'SUNS', 'MNFR'], 'SUNS', 'WGRD', clock), 'MNFR')
  assert.equal(pickRequest(['WGRD', 'SUNS'], 'SUNS', 'WGRD', 5), 'WGRD', 'gave up instead of asking again')
  assert.equal(pickRequest(['WGRD', 'SUNS'], null, null, 5), pickRequest(['WGRD', 'SUNS'], null, null, 5))
  const picks = new Set(Array.from({ length: 30 }, (_, i) => pickRequest(['A', 'B', 'C', 'D'], null, null, i * 1.3)))
  assert.ok(picks.size >= 3, 'every ride asks for the same station')
  // With nothing else to put on, the engineer waits instead of asking for the current station.
  const run = start('escort')
  stepMissionRun(run, { mode: 'vehicle', vehicleId: car.mesh.id, ...run.escort.from }, tick)
  for (let t = 0; t < 60; t++) assert.equal(scoreDrive(run, car, 1, { on: true, station: 'SUNS', choices: ['SUNS'] }).event, null)
  assert.equal(run.courier.requests.asked, 0)
})

function rideHome() {
  const run = start('escort')
  stepMissionRun(run, { mode: 'vehicle', vehicleId: car.mesh.id, ...run.escort.from }, tick)
  const radio = { on: true, station: 'SUNS', choices: ['WGRD', 'SUNS', 'MNFR'] }
  return { run, radio }
}

test('SLOW JAM credits one uninterrupted second in the right car, even with muted sound', () => {
  for (const hz of [30, 60, 120]) {
    const { run, radio } = rideHome()
    const score = scoreDrive(run, car, REQUEST_AFTER, radio)
    const tuned = { ...radio, station: score.requests.want, volume: 0 }
    assert.ok(tuned.station)
    for (const [ride, other] of [[car, radio], [car, { ...tuned, on: false }], [null, tuned], [{ ...car, mesh: { id: 45 } }, tuned]]) {
      scoreDrive(run, car, .85, tuned)
      scoreDrive(run, ride, tick, other)
      assert.equal(score.requests.played, 0, 'scrolling past the station counted')
    }
    for (let frame = 1; frame < hz; frame++) {
      scoreDrive(run, car, 1 / hz, tuned)
      assert.equal(score.requests.played, 0)
    }
    assert.equal(scoreDrive(run, car, 1 / hz, tuned).event.type, 'played')
    assert.equal(score.requests.played, 1)
    assert.equal(scoreDrive(run, car, 2, tuned).event, null)
    stepMissionRun(run, { mode: 'vehicle', vehicleId: car.mesh.id, ...run.escort.to }, tick)
    assert.equal(claimTip(run), 23)
    assert.equal(claimTip(run), 0)
  }
})

test('SLOW JAM times the second request to the remaining road after a missed cue', () => {
  const { run, radio } = rideHome()
  const score = scoreDrive(run, car, REQUEST_AFTER, radio)
  const first = score.requests.want
  scoreDrive(run, car, REQUEST_WINDOW, radio)
  assert.equal(score.event.type, 'lapsed')
  const approaching = { ...car, x: run.escort.to.x + 350, z: run.escort.to.z }
  assert.equal(scoreDrive(run, approaching, 1, radio).event, null, 'the engineer talked over the missed request')
  scoreDrive(run, approaching, 5, radio)
  assert.equal(score.event?.type, 'request')
  assert.notEqual(score.requests.want, first)
  assert.equal(score.requests.timer, REQUEST_WINDOW)
})

test('SLOW JAM does not start a request near home, on the arrival tick or at the deadline', () => {
  for (const stop of ['near', 'there', 'timeout']) {
    const { run, radio } = rideHome()
    const ride = { ...car, ...run.escort.to }
    if (stop === 'near') ride.x += 60
    if (stop === 'timeout') {
      Object.assign(ride, run.escort.from)
      run.elapsed = run.mission.targetSeconds - 3
    }
    const score = scoreDrive(run, ride, REQUEST_AFTER, radio)
    assert.equal(score.event, null, stop)
    assert.equal(score.requests.asked, 0)
  }
  const { run, radio } = rideHome()
  scoreDrive(run, car, REQUEST_AFTER, radio)
  scoreDrive(run, car, REQUEST_WINDOW, radio)
  assert.equal(scoreDrive(run, { ...car, ...run.escort.to }, REQUEST_GAP, radio).event, null)
})

test('SLOW JAM waits for a fresh choice after a missed request on a two-station radio', () => {
  const { run, radio } = rideHome()
  radio.choices = ['WGRD', 'SUNS']
  const score = scoreDrive(run, car, REQUEST_AFTER, radio)
  assert.equal(score.requests.want, 'WGRD')
  scoreDrive(run, car, REQUEST_WINDOW, radio)
  scoreDrive(run, car, REQUEST_GAP, radio)
  assert.equal(score.requests.want, null)
  assert.equal(score.requests.asked, 1)
  radio.station = 'WGRD'
  scoreDrive(run, car, REQUEST_GAP, radio)
  assert.equal(score.requests.want, 'SUNS')
})

test('SLOW JAM cannot bank a partial listen by staying tuned beyond the deadline', () => {
  const { run, radio } = rideHome()
  const score = scoreDrive(run, car, REQUEST_AFTER, radio)
  const tuned = { ...radio, station: score.requests.want }
  scoreDrive(run, car, REQUEST_WINDOW - .5, radio)
  scoreDrive(run, car, 1, tuned)
  assert.equal(score.event.type, 'lapsed')
  assert.equal(score.requests.played, 0)
})
