import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'

import { compilePursuitRoster, reconcileRoster, outOfSight, spawnScore, pickSpawn, goneFromView, wayAround } from '../game/pursuit-core.js'
import { POLICE, CALLOUTS, CALLOUT, calloutSituation, pickCallout, calloutGap, pickSpeaker, arrestReach, carToWalkFrom } from '../game/police-core.js'

const npcs = JSON.parse(fs.readFileSync(new URL('../data/npcs.json', import.meta.url), 'utf8'))
const units = (roster) => roster.map((slot, i) => ({ id: slot.kind + i, kind: slot.kind, leaving: false }))

test('stepping up keeps the cars already on you and only brings the difference', () => {
  const three = units(compilePursuitRoster(npcs, 3))
  const plan = reconcileRoster(three, compilePursuitRoster(npcs, 4))
  assert.equal(plan.keep.length, 1, 'the one car stays on you')
  assert.equal(plan.keep[0].id, three[0].id)
  assert.equal(plan.spawn.length, 2, 'two more come in')
  assert.deepEqual(plan.leave, [])
})

test('stepping down sends the extras off instead of making them vanish', () => {
  const five = compilePursuitRoster(npcs, 5)
  const out = units(five)
  const plan = reconcileRoster(out, compilePursuitRoster(npcs, 4))
  assert.equal(plan.spawn.length, 0, 'nobody new on the way down')
  assert.equal(plan.keep.length, 3)
  assert.deepEqual(plan.leave.sort(), out.filter((unit) => !plan.keep.some((kept) => kept.id === unit.id)).map((unit) => unit.id).sort())
  assert.ok(plan.leave.some((id) => id.startsWith('drone')), 'the drone heads off too')
  const off = reconcileRoster(out, [])
  assert.equal(off.leave.length, out.length, 'heat gone: everyone heads off')
})

test('a unit already heading off turns back before anyone new is called', () => {
  const plan = reconcileRoster([{ id: 'a', kind: 'vehicle', leaving: true }, { id: 'b', kind: 'vehicle', leaving: false }], compilePursuitRoster(npcs, 4))
  assert.deepEqual(plan.keep.map((kept) => kept.id), ['b', 'a'], 'the one still chasing first, then the one turning back')
  assert.equal(plan.spawn.length, 1)
  assert.deepEqual(plan.leave, [], 'a leaver nobody needs just keeps leaving')
})

test('out of sight: behind or beside the camera, or far off', () => {
  const view = { x: 0, z: 0, dirX: 0, dirZ: 1, halfFov: 0.9, far: 190 }
  assert.equal(outOfSight(0, 60, view), false, 'straight ahead')
  assert.equal(outOfSight(0, -60, view), true, 'behind')
  assert.equal(outOfSight(60, 0, view), true, 'square to the side')
  assert.equal(outOfSight(20, 60, view), false, 'inside the field of view')
  assert.equal(outOfSight(0, 400, view), true, 'lost in the distance')
})

test('new units arrive out of sight, in the band, apart', () => {
  const view = { x: 0, z: -6, dirX: 0, dirZ: 1, halfFov: 0.9, far: 190 }
  const options = { px: 0, pz: 0, min: 55, max: 110, view }
  const ahead = { x: 0, z: 80 }, behind = { x: 0, z: -80 }, close = { x: 0, z: -20 }, side = { x: 80, z: -5 }
  assert.equal(pickSpawn([ahead, behind], options), behind, 'behind the camera beats in front of it')
  assert.equal(spawnScore(close, options), Infinity, 'never on top of the player')
  assert.equal(pickSpawn([ahead, close], options), ahead, 'in view is a last resort, not never')
  assert.equal(pickSpawn([behind, side], { ...options, avoid: [{ x: 2, z: -78 }] }), side, 'not on top of the car before it')
  assert.equal(pickSpawn([], options), null)
})

test('a unit heading off is put away only out of sight, or far off', () => {
  const view = { x: 0, z: -6, dirX: 0, dirZ: 1, halfFov: 0.9, far: 190 }
  assert.equal(goneFromView(0, 80, { px: 0, pz: 0, view }), false, 'still in view down the street')
  assert.equal(goneFromView(0, -80, { px: 0, pz: 0, view }), true, 'round behind you')
  assert.equal(goneFromView(0, -12, { px: 0, pz: 0, view }), false, 'right behind you is too close to vanish')
  assert.equal(goneFromView(0, 200, { px: 0, pz: 0, view, far: 190 }), true, 'into the fog')
})

test('what they shout fits what you are doing', () => {
  assert.equal(calloutSituation({ speaker: 'vehicle', mode: 'vehicle', speed: 14 }), 'drive')
  assert.equal(calloutSituation({ speaker: 'vehicle', mode: 'vehicle', speed: 0.5 }), 'stopped')
  assert.equal(calloutSituation({ speaker: 'foot', mode: 'foot', speed: 3 }), 'foot')
  assert.equal(calloutSituation({ speaker: 'drone', mode: 'vehicle', speed: 14 }), 'drone')
  assert.ok(CALLOUTS.drive.includes('PULL OVER!'))
  for (const [situation, lines] of Object.entries(CALLOUTS)) {
    assert.ok(lines.length >= 3, situation)
    for (const line of lines) assert.ok(line.length <= 28 && line === line.toUpperCase(), `${line} is a short shout`)
  }
  let last = null
  for (let salt = 0; salt < 40; salt++) {
    const line = pickCallout('drive', salt, last)
    assert.ok(CALLOUTS.drive.includes(line))
    assert.notEqual(line, last, 'never the same line twice running')
    last = line
  }
  assert.equal(pickCallout('drive', 7), pickCallout('drive', 7), 'deterministic')
  assert.ok(CALLOUT.lostFrom < CALLOUT.lostReach && CALLOUTS.off.length && CALLOUTS.lost.length, 'lost you far off, let you go up close')
  for (let salt = 0; salt < 40; salt++) {
    const gap = calloutGap(salt)
    assert.ok(gap >= CALLOUT.gap[0] && gap <= CALLOUT.gap[1])
  }
})

test('the nearest unit in earshot speaks, a car before a drone, never one leaving', () => {
  const car = { kind: 'vehicle', x: 0, z: 30 }, drone = { kind: 'drone', x: 0, z: 10 }, far = { kind: 'vehicle', x: 0, z: CALLOUT.reach + 5 }
  assert.equal(pickSpeaker([drone, car], 0, 0), car)
  assert.equal(pickSpeaker([drone], 0, 0), drone)
  assert.equal(pickSpeaker([far], 0, 0), null, 'out of earshot')
  assert.equal(pickSpeaker([{ ...car, leaving: true }], 0, 0), null)
})

test('a patrol car that has pulled up beside you can make the arrest', () => {
  assert.equal(arrestReach({ kind: 'vehicle', interceptRadius: 3, unitSpeed: 9 }), 3, 'still rolling: its intercept radius')
  const parked = arrestReach({ kind: 'vehicle', interceptRadius: 3, unitSpeed: 0.4 })
  assert.equal(parked, 3 + POLICE.pulledUpReach, 'stopped: a car length more, the officers get out')
  assert.ok(parked >= 5.3, 'nose to tail with your car is within reach')
  assert.equal(arrestReach({ kind: 'foot', interceptRadius: 2.2, unitSpeed: 0 }), 2.2, 'an officer on foot reaches as far as they reach')
  assert.equal(arrestReach({ kind: 'drone', interceptRadius: 0 }), 0, 'a drone never arrests')
})

test('an officer gets out of the nearest stopped car only after you have been out of reach for a while', () => {
  const cars = [{ id: 'far', x: 60, z: 0, speed: 0 }, { id: 'rolling', x: 8, z: 0, speed: 6 }, { id: 'stuck', x: 15, z: 0, speed: 0 }, { id: 'behind it', x: 22, z: 0, speed: .3 }]
  const { wait, near } = POLICE.walkUp
  assert.equal(carToWalkFrom(cars, 0, 0, wait - .1), null, 'give them a moment to drive up')
  assert.equal(carToWalkFrom(cars, 0, 0, wait).id, 'stuck')
  assert.equal(carToWalkFrom(cars.slice(0, 2), 0, 0, 60), null, 'not across the borough, nor out of a moving car')
  assert.equal(carToWalkFrom([{ x: 5, z: 0, speed: 0, wrecked: true }], 0, 0, 60), null)
  assert.ok(near > 12 && near < CALLOUT.reach, 'close enough that you saw them coming')
})

test('the way round a stopped car keeps to one side until the road ahead is open', () => {
  // A wall across the way, open only past z = 3.
  const at = { x: 0, z: 0 }
  const clear = (dx, dz, far) => { const x = at.x + dx * far; return x < 2 || Math.abs(at.z + dz * far) > 3 }
  let side = 0, turns = 0
  for (let i = 0; i < 400 && at.x < 6; i++) {
    const gap = Math.hypot(8 - at.x, -at.z), way = wayAround((8 - at.x) / gap, -at.z / gap, gap, clear, side)
    if (side && way.side && way.side !== side) turns++
    side = way.side
    at.x += way.dx * .05
    at.z += way.dz * .05
  }
  assert.ok(at.x >= 6, `stopped at ${at.x.toFixed(1)}, ${at.z.toFixed(1)}`)
  assert.equal(turns, 0, 'no pacing up and down')
})
