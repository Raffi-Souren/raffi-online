import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createPatch, rotateJack, jackLabel, patchHint, tracePatch, missionStation } from '../game/signal-core.js'
import { createMissionRun, activateMissionRun, stepMissionRun } from '../game/mission-core.js'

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
  for (const id of ['cold-boot','yard-run','blackout']) {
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
})

test('a fresh chase cancels early escape even at the final relay', () => {
  const run = activateMissionRun(createMissionRun(missions.find(m => m.id === 'blackout')))
  const pass = (index, compliance) => stepMissionRun(run, { mode: 'vehicle', compliance, ...run.route.points[index] }, .01)
  for (let i = 0; i < 4; i++) pass(i, 0)
  assert.ok(run.completedKinds.includes('evade'))
  pass(4, 2)
  assert.equal(run.status, 'active')
  assert.ok(!run.completedKinds.includes('evade'))
  pass(4, 0)
  assert.equal(run.status, 'complete')
})
