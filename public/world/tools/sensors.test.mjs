import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  activateMissionRun, createMissionRun, stepMissionRun,
} from '../game/mission-core.js'

const data = JSON.parse(readFileSync(new URL('../data/missions.json', import.meta.url), 'utf8'))
const mission = data.missions.find(m => m.id === 'cold-boot')
const start = { x: 0, z: 45, mode: 'foot' }

function startRun(actor = start) {
  const run = activateMissionRun(createMissionRun(mission))
  run.avoid = { ...run.avoid, origin: { x: 0, z: 20 } }
  stepMissionRun(run, actor, 1 / 60)
  return run
}

test('Cold Boot has a repeatable changing floor and a connected, two-bend path at walking pace', () => {
  const run = startRun()
  const replay = startRun()
  const { rows, cols, activeFraction, shufflePeriod } = run.avoid.sensorGrid
  const actor = { ...start }
  const boards = new Set()
  for (const [x, z] of [[0, 28], [-4, 28], [-4, 20], [4, 20], [4, 8], [0, 8], [0, 4]]) {
    const frames = Math.round(Math.hypot(x - actor.x, z - actor.z) / 3 * 60)
    const dx = (x - actor.x) / frames
    const dz = (z - actor.z) / frames
    for (let i = 0; i < frames; i++) {
      actor.x += dx
      actor.z += dz
      const events = stepMissionRun(run, actor, 1 / 60)
      stepMissionRun(replay, { ...actor }, 1 / 60)
      assert.ok(!events.some(e => e.type === 'sensor-trip'))
      if (actor.z >= 6 && actor.z <= 34) {
        assert.ok(run.activeCells.some(c => c.guide &&
          Math.abs(actor.x - c.x) <= c.size / 2 && Math.abs(actor.z - c.z) <= c.size / 2))
      }
      if (!boards.size || events.some(e => e.type === 'sensors-shuffle')) {
        assert.deepEqual(run.activeCells, replay.activeCells)
        const hot = run.activeCells.filter(c => c.active)
        assert.equal(hot.length, Math.round(rows * cols * activeFraction))
        assert.ok(hot.every(c => !c.guide))
        assert.ok(hot.some(c => c.x === 0 && c.z === 24))
        boards.add(hot.map(c => c.id).join(','))
      }
    }
  }
  assert.equal(boards.size, 1 + Math.floor(run.elapsed / shufflePeriod))
  assert.ok(boards.size >= 4)
})

test('Every safe shortcut stays connected to the cable through a shuffle', () => {
  for (const tile of startRun().activeCells.filter(c => !c.active && !c.guide)) {
    const run = startRun()
    const actor = { ...start, x: tile.x, z: tile.z }
    const events = stepMissionRun(run, actor, run.avoid.sensorGrid.shufflePeriod)
    assert.deepEqual(events.map(e => e.type), ['sensors-shuffle'])
    const row = run.activeCells.filter(c => c.row === tile.row)
    const guide = row.find(c => c.guide)
    const span = row.slice(Math.min(tile.col, guide.col), Math.max(tile.col, guide.col) + 1)
    assert.ok(span.every(c => !c.active))
  }
})

test('A sensor costs six seconds once and puts the player in the center of the safe tile', () => {
  const run = startRun()
  const actor = { ...start, z: 26.01 }
  stepMissionRun(run, actor, 1 / 60)
  const before = run.elapsed
  actor.z = 25.99
  const events = stepMissionRun(run, actor, 1 / 60)
  assert.deepEqual(events.map(e => e.type), ['sensor-trip'])
  assert.equal(events[0].penaltySeconds, 6)
  assert.deepEqual({ x: actor.x, z: actor.z }, { x: 0, z: 28 })
  assert.ok(Math.abs(run.elapsed - before - 6 - 1 / 60) < 1e-9)
  for (let i = 0; i < 700; i++) {
    const events = stepMissionRun(run, actor, 1 / 60)
    assert.ok(!events.some(e => e.type === 'sensor-trip'))
  }
})

test('Entering the simulation already on a live sensor respawns safely in the same row', () => {
  const actor = { ...start, z: 24 }
  const run = startRun(actor)
  assert.deepEqual({ x: actor.x, z: actor.z }, { x: -4, z: 24 })
  assert.deepEqual(stepMissionRun(run, actor, 1 / 60), [])
})
