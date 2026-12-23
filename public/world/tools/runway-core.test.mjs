import assert from 'node:assert/strict'
import test from 'node:test'
import {
  ACTS, BEATS_PER_ACT, BPM, CUES, LOOKS, TOTAL_BEATS,
  createRunway, runwayResult, stepRunway,
} from '../engine/runway-core.js'

const frameAt = beat => Math.round(beat * 60 * 60 / BPM)
function tickTo(s, frame) {
  while (s.frame < frame && !s.done) stepRunway(s)
  assert.equal(s.frame, frame)
}

// Play by pressing once per cue, with the same inputs available on a phone.
function walk(look, side, delay = 0) {
  const s = createRunway(look)
  for (const cue of CUES) {
    tickTo(s, frameAt(cue.beat) + delay - 1)
    assert.deepEqual(s.next, cue)
    const lane = cue.lane ?? side
    if (cue.type === 'move') assert.equal(Math.abs(lane - s.lane), 1)
    const key = cue.type === 'pose' ? 'pose' : lane < s.lane ? 'left' : 'right'
    stepRunway(s, { [key]: true })
    assert.equal(s.last.beat, cue.beat)
    assert.equal(s.last.type, cue.type)
    if (cue.type === 'move') assert.equal(s.last.lane, lane)
  }
  tickTo(s, Math.ceil(TOTAL_BEATS * 3600 / BPM))
  return s
}

test('three original looks and five eight-beat acts, with room for one thumb to play every cue', () => {
  assert.equal(new Set(LOOKS.map(look => look.name)).size, 3)
  for (const look of LOOKS) {
    assert.ok(look.description)
    const colors = [look.primary, look.accent, look.trim]
    assert.equal(new Set(colors).size, 3)
    assert.ok(colors.every(n => Number.isInteger(n) && n >= 0 && n <= 0xffffff))
  }
  assert.equal(createRunway(-1).look, 0)
  assert.equal(createRunway(1.2).look, 0)
  assert.equal(createRunway(3).look, 0)
  assert.equal(BPM, 108)
  assert.equal(BEATS_PER_ACT, 8)
  assert.equal(TOTAL_BEATS, 40)
  assert.equal(new Set(ACTS.map(act => act.name)).size, 5)
  assert.deepEqual(CUES, ACTS.flatMap(act => act.cues))
  assert.ok(CUES[0].beat >= 2)
  for (const [i, act] of ACTS.entries()) {
    assert.ok(act.description)
    assert.ok(act.cues.every(cue => Math.floor(cue.beat / BEATS_PER_ACT) === i))
    assert.ok(act.cues.some(cue => cue.type === 'pose'))
    assert.ok(act.cues.some(cue => cue.type === 'move'))
  }
  assert.ok(CUES.every((cue, i) => !i || cue.beat - CUES[i - 1].beat >= 1))
  assert.ok(ACTS.at(-1).cues.some(cue => cue.type === 'move' && cue.lane === null))
})

test('an idle player sees all five acts and finishes at 40 beats, with no audio clock or fail gate', () => {
  const s = createRunway()
  assert.equal(s.lane, 0)
  for (let frame = 1; frame <= 1333; frame++) {
    assert.equal(stepRunway(s), s)
    assert.equal(s.done, false)
    assert.equal(s.beat, frame * 108 / 3600)
    assert.equal(s.act, Math.floor(s.beat / 8))
    assert.equal(s.actBeat, s.beat % 8)
  }
  stepRunway(s)
  assert.equal(s.beat, 40)
  assert.equal(s.act, 4)
  assert.equal(s.next, null)
  assert.equal(s.last.rating, 'miss')
  const result = runwayResult(s)
  assert.equal(result.done, true)
  assert.equal(result.score, 0)
  assert.equal(result.accuracy, 0)
  assert.equal(result.hits, 0)
  assert.equal(result.grade, 'C')
  const frozen = structuredClone(s)
  stepRunway(s, { right: true, pose: true })
  assert.deepEqual(s, frozen)
})

test('all silhouettes and either choice of side can land every beat for an S', () => {
  const left = walk(0, -1)
  assert.equal(left.lane, -1)
  assert.equal(left.perfect, CUES.length)
  assert.equal(left.bestCombo, left.total)
  assert.equal(runwayResult(left).accuracy, 100)
  assert.equal(runwayResult(left).grade, 'S')
  for (const look of [0, 1, 2]) {
    const right = walk(look, 1)
    assert.equal(right.look, look)
    assert.equal(right.lane, 1)
    assert.equal(right.score, left.score)
    assert.equal(right.hits, right.total)
  }
  const encore = createRunway(left.look)
  assert.equal(encore.score, 0)
  assert.equal(encore.combo, 0)
  assert.equal(encore.last, null)
  assert.deepEqual(walk(0, -1), left)
})

test('a forgiving first step, a tighter finish and a reason to improve on an encore', () => {
  for (const offset of [-16, 16]) {
    const s = createRunway()
    tickTo(s, frameAt(2) + offset - 1)
    stepRunway(s, { left: true })
    assert.equal(s.last.rating, 'good')
    assert.equal(s.moveFrame, s.frame)
    assert.equal(s.fromLane, 0)
  }
  const early = walk(1, -1, -12)
  const late = walk(1, -1, 12)
  assert.equal(early.hits, CUES.length)
  assert.equal(late.hits, CUES.length)
  assert.equal(early.score, late.score)
  assert.equal(late.perfect, 0)
  assert.equal(runwayResult(late).grade, 'B')
  assert.ok(late.score < walk(1, -1).score)
})

test('a wrong step is recoverable, a cue scores once and a miss breaks the chain', () => {
  const s = createRunway()
  stepRunway(s, { left: true, right: true })
  assert.equal(s.lane, 0)
  tickTo(s, frameAt(2) - 3)
  stepRunway(s, { right: true })
  assert.equal(s.last, null)
  stepRunway(s, { left: true })
  stepRunway(s, { left: true })
  assert.equal(s.last.rating, 'perfect')
  const first = s.score
  for (let i = 0; i < 5; i++) stepRunway(s, { left: true, pose: true })
  assert.equal(s.lane, -1)
  assert.equal(s.score, first)
  tickTo(s, frameAt(4) - 1)
  stepRunway(s, { pose: true })
  assert.equal(s.poseFrame, s.frame)
  assert.equal(s.combo, 2)
  assert.ok(s.last.points > first)
  tickTo(s, frameAt(6) + 17)
  assert.equal(s.last.rating, 'miss')
  assert.equal(s.combo, 0)
  assert.equal(s.bestCombo, 2)
})

test('pose in place when a missed move already left you on the next mark', () => {
  const s = createRunway()
  tickTo(s, frameAt(4) - 1)
  stepRunway(s, { pose: true })
  assert.equal(s.hits, 1)
  tickTo(s, frameAt(6) - 1)
  stepRunway(s, { pose: true })
  assert.equal(s.last.type, 'move')
  assert.equal(s.last.lane, 0)
  assert.equal(s.last.rating, 'perfect')
  assert.equal(s.hits, 2)
})

test('judgments use inclusive tick boundaries and a late tap cannot spill into another cue', () => {
  for (const [offset, rating] of [[-13, 'good'], [-7, 'good'], [-6, 'perfect'], [6, 'perfect'], [7, 'good'], [13, 'good'], [14, 'miss']]) {
    const s = createRunway()
    tickTo(s, frameAt(38) + offset - 1)
    stepRunway(s, { pose: true })
    assert.equal(s.last.beat, 38)
    assert.equal(s.last.rating, rating)
    assert.equal(s.next.beat, 39)
    tickTo(s, frameAt(39) - 1)
    stepRunway(s, { pose: true })
    assert.equal(s.last.rating, 'perfect')
    assert.equal(s.next, null)
  }
})

test('a mid-walk snapshot replays on the same frame and follows changing sides through the finale', () => {
  const live = createRunway(1)
  tickTo(live, frameAt(16))
  const replay = JSON.parse(JSON.stringify(live))
  for (const cue of CUES.filter(cue => cue.beat > 16)) {
    const target = cue.lane ?? (cue.beat === 33 ? -1 : 1)
    const key = cue.type === 'pose' ? 'pose' : target < live.lane ? 'left' : 'right'
    for (const s of [live, replay]) {
      tickTo(s, frameAt(cue.beat) - 1)
      stepRunway(s, { [key]: true })
      assert.equal(s.last.rating, 'perfect')
    }
    assert.deepEqual(replay, live)
  }
  assert.equal(live.lane, 1)
  assert.equal(live.bestCombo, live.total - 7)
})
