import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createPatch, rotateJack, jackLabel, patchHint, tracePatch, missionStation } from '../game/signal-core.js'
import { createMissionRun, activateMissionRun, stepMissionRun, PARKED_SPEED, stopKey, workInReach } from '../game/mission-core.js'

const { missions } = JSON.parse(readFileSync(new URL('../data/missions.json', import.meta.url)))

test('each tape board is dark at first and solvable with accessible hints from any orientation', () => {
  for (const finale of [false, true]) {
    for (let seed = 0; seed < 1024; seed++) {
      const p = createPatch(finale)
      if (!seed) assert.equal(tracePatch(p).connected, false)
      for (let i = 0; i < 9; i++) {
        for (let j = 0; j < ((seed >> i) & 3); j++) p.board[i] = rotateJack(p.board[i])
        assert.match(jackLabel(p.board[i]), / to /)
      }
      for (let turn = 0; turn < 27 && !tracePatch(p).connected; turn++) {
        const i = patchHint(p)
        p.board[i] = rotateJack(p.board[i])
      }
      assert.equal(tracePatch(p).connected, true)
      assert.equal(tracePatch(p).lit.has(5), true)
    }
  }
  const wrongSide = createPatch()
  wrongSide.board = [10, 10, 10, 10, 10, 9, 10, 10, 10]
  assert.equal(tracePatch(wrongSide).connected, false)
})

test('a stop opens once, freezes its clock, requires work, and advances exactly once', () => {
  for (const id of ['cold-boot','yard-run']) {
    const run = activateMissionRun(createMissionRun(missions.find(m => m.id === id)))
    run.station = missionStation(id)
    const visit = i => stepMissionRun(run, { mode: 'vehicle', compliance: 5, ...run.route.points[i] }, 1)
    const i = run.station.index
    for (let j = 0; j < i; j++) visit(j)
    assert.ok(visit(i).some(e => e.type === 'station'))
    assert.equal(run.status, 'active')
    const time = run.elapsed
    assert.deepEqual(visit(i), [])
    assert.equal(run.elapsed, time)
    assert.equal(run.completedPointIndexes.length, i)
    run.station.open = false
    run.station.cleared = true
    assert.ok(visit(i).some(e => e.type === 'point'))
    assert.equal(visit(i).some(e => e.type === 'point'), false)
  }
  assert.equal(missionStation('crate-dig'), null)
  assert.equal(missionStation('blackout'), null)
})

test('BLACKOUT holds each relay until solved, a fresh chase cancels early escape even at the last one', () => {
  const run = activateMissionRun(createMissionRun(missions.find(m => m.id === 'blackout')))
  const stations = ['relay-patch', 'relay-lift', 'relay-sync', 'relay-kick', 'relay-mast']
  for (const [index, type] of stations.entries()) {
    const { x, z } = run.route.points[index]
    const compliance = index === 4 ? 2 : 0
    const pass = speed => stepMissionRun(run, { mode: 'vehicle', x, z, speed, compliance }, 1)
    if (index === 4) assert.ok(run.completedKinds.includes('evade'))
    const tailed = stepMissionRun(run, { mode: 'vehicle', x, z, speed: 0, compliance, tailed: true, ask: stopKey('route', index) }, 1)
    assert.equal(tailed.some(event => event.type === 'station'), false, 'not with a patrol behind you, even if you ask')
    assert.ok(!run.station?.open)
    // Nor is there a button that would do nothing.
    assert.equal(workInReach(run, { mode: 'foot', x, z, tailed: true }), null)
    assert.equal(workInReach(run, { mode: 'foot', x, z })?.point.station, type)
    assert.equal(pass(PARKED_SPEED + .01).some(event => event.type === 'station'), false, 'no drive-by')
    assert.equal(pass(PARKED_SPEED)[0].station.type, type)
    const time = run.elapsed
    assert.deepEqual(pass(0), [])
    assert.equal(run.elapsed, time)
    assert.equal(run.completedPointIndexes.length, index)
    // Walk away from this panel. It must not pull you back in until a new approach.
    run.station.open = false
    run.steppedAway = stopKey('route', index)
    assert.deepEqual(pass(0), [])
    assert.deepEqual(stepMissionRun(run, { mode: 'vehicle', x: x + 13, z, compliance }, 1), [])
    assert.equal(pass(0)[0].station.type, type)
    run.station.open = false
    run.station.cleared = true
    assert.equal(pass(0)[0].type, 'point')
    assert.deepEqual(pass(0), [])
    assert.equal(run.status, 'active')
  }
  assert.ok(!run.completedKinds.includes('evade'))
  const { x, z } = run.route.points.at(-1)
  const here = { mode: 'foot', x, z, ask: 'route:5' }
  assert.equal(stepMissionRun(run, { ...here, compliance: 2 }, .01)[0].station.type, 'block-party')
  assert.deepEqual(stepMissionRun(run, { ...here, compliance: 0 }, 1), [])
  assert.equal(run.status, 'active')
  run.station.open = false
  run.station.cleared = true
  const finish = stepMissionRun(run, { ...here, compliance: 0 }, 0)
  assert.deepEqual(finish.map(event => event.type), ['point', 'route-complete', 'evade-complete', 'complete'])
  assert.equal(run.status, 'complete')
  assert.deepEqual(stepMissionRun(run, here, .01), [])
})
