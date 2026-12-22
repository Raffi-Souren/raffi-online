import assert from 'node:assert/strict'
import test from 'node:test'
import { BOOTH, PARTY_BARS, afterPartyNear, floorSpot, partyResult } from '../game/block-party-core.js'
import { createSet, lengthBeats, setSummary, stepSet, tapLane } from '../game/set-time-core.js'

test('Bedford leaves a two-metre aisle to the booth and room to dance', () => {
  const floor = Array.from({ length: 24 }, (_, i) => floorSpot(i))
  for (const [i, p] of floor.entries()) {
    assert.ok(Math.abs(p.x - BOOTH.x) > 1)
    assert.ok(p.z < BOOTH.z && Math.cos(p.yaw) > 0)
    if (i < 6) assert.ok(p.z > 106.2 && p.y === .22, 'the smaller party stays on the sidewalk')
    for (const other of floor.slice(i + 1)) assert.ok(Math.hypot(p.x - other.x, p.z - other.z) > .98)
  }
})

test('the sixteen-bar set keeps the take even if the floor empties, but not on walk-off', () => {
  for (const clean of [true, false]) {
    const set = createSet({ bars: PARTY_BARS })
    assert.equal(lengthBeats(set), 64)
    if (clean) for (const { lane, beat } of set.notes) tapLane(set, lane, beat)
    stepSet(set, 64)
    const result = partyResult(setSummary(set))
    assert.equal(result.clean, clean)
    assert.equal(result.status, clean ? 'cleared' : 'emptied')
    assert.equal(result.score, set.score)
  }
  assert.equal(partyResult({ status: 'walked' }), null)
  assert.equal(partyResult(null), null)
})

test('a return visit builds once in range and only unloads beyond the block', () => {
  const away = (m) => ({ x: BOOTH.x + m, z: BOOTH.z })
  assert.equal(afterPartyNear(away(65), false), true)
  assert.equal(afterPartyNear(away(75), false), false)
  assert.equal(afterPartyNear(away(75), true), true)
  assert.equal(afterPartyNear(away(88), true), false)
})
