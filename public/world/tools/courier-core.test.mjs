import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import { claimTip, scoreDrive, scoreHandoff } from '../game/courier-core.js'
import { activateMissionRun, createMissionRun, stepMissionRun } from '../game/mission-core.js'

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
