import assert from 'node:assert/strict'
import test from 'node:test'
import { activateMissionRun, createMissionRun, nextMissionPoint, openWork, stepMissionRun, workInReach } from '../game/mission-core.js'

const job = (objectives, more = {}) => activateMissionRun(createMissionRun({ id: 'job', targetSeconds: 200, reward: {}, ...more, objectives }))
const at = (point, more) => ({ mode: 'foot', x: point.x, z: point.z, ...more })
const opened = (events) => events.some(({ type }) => type === 'station')
const finish = (run) => { run.station.open = false; run.station.cleared = true }

const crate = { x: 10, z: 0, station: 'sleeves', opens: 'ask' }
const relay = { x: 50, z: 0, station: 'patch' }

test('driving past work never opens it; pulling up or walking in does', () => {
  const run = job([{ kind: 'goto', radius: 8, points: [relay, { x: 90, z: 0 }] }])
  assert.equal(opened(stepMissionRun(run, { mode: 'vehicle', speed: 14, ...relay }, 1)), false)
  assert.deepEqual(run.completedPointIndexes, [], 'the stop is not credited either')
  assert.equal(opened(stepMissionRun(run, { mode: 'vehicle', speed: 1.2, ...relay }, 1)), true)
  // The clock stands still while you work.
  const before = run.elapsed
  assert.deepEqual(stepMissionRun(run, { mode: 'vehicle', speed: 0, ...relay }, 5), [])
  assert.equal(run.elapsed, before)
  finish(run)
  assert.ok(stepMissionRun(run, at(relay), 0).some(({ type, index }) => type === 'point' && index === 0))
  assert.equal(opened(stepMissionRun(run, at(relay), 1)), false, 'done is done')
})

test('stepping away from work leaves it waiting, and coming back starts it again', () => {
  const run = job([{ kind: 'goto', radius: 8, points: [relay] }])
  stepMissionRun(run, at(relay), 1)
  run.station.open = false
  run.steppedAway = 'route:0'
  assert.equal(opened(stepMissionRun(run, at(relay), 1)), false, 'it does not spring open on the spot')
  assert.equal(workInReach(run, at(relay)).key, 'route:0', 'the action button still offers it')
  assert.equal(opened(stepMissionRun(run, at(relay, { ask: 'route:0' }), 1)), true)
  run.station.open = false
  run.steppedAway = 'route:0'
  stepMissionRun(run, at({ x: 0, z: 0 }), 1)
  assert.equal(opened(stepMissionRun(run, at(relay), 1)), true, 'walking back in starts it')
  assert.equal(run.status, 'active')
})

test('a person with work waits to be asked, and only the one you ask answers', () => {
  const next = { ...crate, x: 11 }
  const run = job([{ kind: 'collect', count: 2, radius: 3, points: [crate, next] }])
  assert.equal(opened(stepMissionRun(run, at(crate), 1)), false)
  assert.equal(stepMissionRun(run, at(crate), 1).length, 0)
  assert.equal(opened(stepMissionRun(run, at(crate, { ask: 'collect:1' }), 1)), true)
  assert.deepEqual([run.station.stage, run.station.index], ['collect', 1])
  finish(run)
  assert.deepEqual(stepMissionRun(run, at(crate), 0).filter(({ type }) => type === 'collect').map(({ index }) => index), [1])
  assert.deepEqual(openWork(run).map(({ index }) => index), [0])
})

test('work inside a shop needs you inside: the street and other rooms do not count', () => {
  const inside = { ...crate, room: { id: 'b-side', x: 2, z: -3, radius: 2 } }
  const run = job([{ kind: 'collect', count: 1, points: [inside] }, { kind: 'goto', points: [{ x: 10, z: 0 }] }])
  assert.equal(workInReach(run, at(inside)), null)
  assert.equal(workInReach(run, { mode: 'foot', x: 2, z: -3, room: 'barber' }), null)
  const here = { mode: 'foot', x: 2, z: -2, room: 'b-side' }
  assert.equal(workInReach(run, here).spot, inside.room)
  assert.equal(opened(stepMissionRun(run, { ...here, ask: 'collect:0' }, 1)), true)
  finish(run)
  assert.ok(stepMissionRun(run, here, 0).some(({ type }) => type === 'collect'))
  // A room's own floor can share a number with the street. That is not arriving.
  assert.equal(stepMissionRun(run, { mode: 'foot', x: 10, z: 0, room: 'b-side' }, 1).some(({ type }) => type === 'point'), false)
  assert.equal(run.status, 'active')
  stepMissionRun(run, at({ x: 10, z: 0 }), 1)
  assert.equal(run.status, 'complete')
})

test('a stop marked last waits for the others, in any order they are done', () => {
  const run = job([{ kind: 'goto', radius: 4, points: [{ x: 0, z: 0, last: true }, { x: 20, z: 0 }, { x: 40, z: 0 }] }])
  assert.equal(stepMissionRun(run, at({ x: 0, z: 0 }), 1).length, 0)
  assert.equal(nextMissionPoint(run, { x: 0, z: 0 }).index, 1)
  stepMissionRun(run, at({ x: 40, z: 0 }), 1)
  assert.equal(nextMissionPoint(run, { x: 0, z: 0 }).index, 1)
  stepMissionRun(run, at({ x: 20, z: 0 }), 1)
  assert.equal(nextMissionPoint(run, { x: 40, z: 0 }).index, 0)
  stepMissionRun(run, at({ x: 0, z: 0 }), 1)
  assert.equal(run.status, 'complete')
})
