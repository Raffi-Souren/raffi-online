import assert from 'node:assert/strict'
import test from 'node:test'
import {
  SET, LANES, buildChart, createSet, tapLane, stepSet, visibleNotes,
  setSummary, crowdBars, resumeShift, sectionAt, secondsPerBeat, lengthBeats,
} from '../game/set-time-core.js'

const FRAME = 1 / 60

/** Plays a whole set at 60 fps. `play(note)` returns the offset in seconds to tap it at, or null to let it go. */
function playSet(set, play) {
  const spb = secondsPerBeat(set)
  const taps = set.notes.map((note) => {
    const offset = play(note)
    return offset === null ? null : { beat: note.beat + offset / spb, lane: note.lane }
  }).filter(Boolean).sort((a, b) => a.beat - b.beat)
  let t = 0
  let emptiedAt = null
  for (let beat = -SET.countIn; set.status === 'playing' && beat < lengthBeats(set) + 8; beat += FRAME / spb) {
    while (t < taps.length && taps[t].beat <= beat) { tapLane(set, taps[t].lane, taps[t].beat); t++ }
    stepSet(set, beat)
    if (set.status === 'emptied') emptiedAt = beat
  }
  return { emptiedAt }
}

test('the chart is the same every night, in order, on the decks, and never stacks a lane', () => {
  const chart = buildChart()
  assert.deepEqual(buildChart(), chart)
  assert.notDeepEqual(buildChart({ seed: 'another night' }), chart)
  assert.ok(chart.length > 100 && chart.length < 160, `a 32-bar set of ${chart.length} records`)
  const seen = new Set()
  for (let i = 0; i < chart.length; i++) {
    const note = chart[i]
    assert.ok(note.lane >= 0 && note.lane < LANES)
    assert.ok(note.beat >= 0 && note.beat < SET.bars * 4)
    if (i) assert.ok(note.beat >= chart[i - 1].beat, 'sorted by beat')
    const key = note.beat + ':' + note.lane
    assert.equal(seen.has(key), false, 'two records on one lane at once')
    seen.add(key)
    assert.equal(note.id, i)
  }
})

test('the set has a shape: a quiet intro, a busy drop that opens on both decks, a breakdown to breathe', () => {
  const chart = buildChart()
  const perBar = (bar) => chart.filter((note) => Math.floor(note.beat / 4) === bar)
  assert.equal(sectionAt(0), 'intro')
  assert.equal(sectionAt(16), 'drop')
  assert.equal(sectionAt(31), 'outro')
  for (let bar = 0; bar < 4; bar++) assert.ok(perBar(bar).length <= 2, 'intro is sparse')
  const dropOpen = perBar(16).filter((note) => note.beat === 64)
  assert.deepEqual(dropOpen.map((note) => note.lane).sort(), [0, 2], 'the drop lands on both decks')
  const drop = [16, 17, 18, 19].reduce((sum, bar) => sum + perBar(bar).length, 0)
  const breakdown = [24, 25, 26, 27].reduce((sum, bar) => sum + perBar(bar).length, 0)
  assert.ok(drop > breakdown * 2, 'the drop is busier than the breakdown')
  // Nothing faster than eighths, so a thumb can keep up.
  for (const note of chart) assert.equal((note.beat * 2) % 1, 0)
})

test('a clean set clears with an S, a full room and the whole chart as one combo', () => {
  const set = createSet({ bpm: 124 })
  playSet(set, () => 0.01)
  const summary = setSummary(set)
  assert.equal(summary.status, 'cleared')
  assert.equal(summary.perfect, set.notes.length)
  assert.equal(summary.miss, 0)
  assert.equal(summary.grade, 'S')
  assert.equal(summary.bestCombo, set.notes.length)
  assert.equal(crowdBars(summary.crowd), 5)
})

test('nobody fails just for walking up: the room only empties after the opening bars, and only if you stop playing', () => {
  const set = createSet({ bpm: 124 })
  const { emptiedAt } = playSet(set, () => null)
  assert.equal(set.status, 'emptied')
  assert.ok(emptiedAt >= SET.graceBars * 4, `emptied at beat ${emptiedAt}, inside the grace bars`)
  // Hands off, it takes well over ten seconds of silence.
  assert.ok(emptiedAt * secondsPerBeat(set) > 10)
  assert.equal(setSummary(set).grade, '—')
})

test('hitting about three records in five keeps the room; one in three loses it', () => {
  const keeps = createSet({ bpm: 124 })
  playSet(keeps, (note) => note.id % 5 < 3 ? 0.11 : null)
  assert.equal(keeps.status, 'cleared', 'three in five, all late but on the window')
  const loses = createSet({ bpm: 124 })
  playSet(loses, (note) => note.id % 3 === 0 ? 0.11 : null)
  assert.equal(loses.status, 'emptied')
})

test('the window: on the beat is clean, a little off is a hit, a stray tap costs nothing', () => {
  const set = createSet({ bpm: 120 })
  const [first, second, third] = set.notes
  const spb = secondsPerBeat(set)
  assert.equal(tapLane(set, first.lane, first.beat + 0.05 / spb).grade, 'perfect')
  assert.equal(tapLane(set, second.lane, second.beat - 0.12 / spb).grade, 'good')
  const crowd = set.crowd
  assert.equal(tapLane(set, third.lane, third.beat - 0.4 / spb), null, 'too early to count')
  assert.equal(tapLane(set, (third.lane + 1) % LANES, third.beat), null, 'the wrong deck')
  assert.equal(set.crowd, crowd, 'stray taps are free')
  assert.equal(set.combo, 2)
})

test('a record is only missed once it has gone past the line', () => {
  const set = createSet({ bpm: 120 })
  const first = set.notes[0]
  const spb = secondsPerBeat(set)
  assert.deepEqual(stepSet(set, first.beat + 0.1 / spb), [])
  assert.equal(set.miss, 0)
  assert.equal(stepSet(set, first.beat + 0.2 / spb).length, 1)
  assert.equal(set.miss, 1)
  assert.equal(set.combo, 0)
})

test('on screen: records ahead slide in, played ones vanish, missed ones slide past and are gone', () => {
  const set = createSet({ bpm: 120 })
  const spb = secondsPerBeat(set)
  const [first, second] = set.notes
  const before = visibleNotes(set, first.beat - 1)
  assert.ok(before.some((note) => note.id === first.id && Math.abs(note.ahead - spb) < 1e-9))
  assert.ok(visibleNotes(set, -100).length === 0)
  tapLane(set, first.lane, first.beat)
  assert.equal(visibleNotes(set, first.beat).some((note) => note.id === first.id), false)
  stepSet(set, second.beat + 0.2 / spb)
  const sliding = visibleNotes(set, second.beat + 0.2 / spb).find((note) => note.id === second.id)
  assert.equal(sliding?.grade, 'miss')
  assert.equal(visibleNotes(set, second.beat + 1).some((note) => note.id === second.id), false)
  // A pause rewinds the picture a bar: played and missed records stay gone.
  assert.equal(visibleNotes(set, first.beat - 2).some((note) => note.id === first.id || note.id === second.id), false)
})

test('a paused set resumes on a downbeat, a count-in before where it stopped', () => {
  for (const [paused, now] of [[10, 10], [10, 10.4], [10, 17], [33.5, 90.25]]) {
    const shift = resumeShift(paused, now)
    assert.equal(shift % 4, 0)
    const resumedAt = now - shift
    assert.ok(resumedAt <= paused - SET.countIn + 1e-9, `resumes ${paused - resumedAt} beats back`)
    assert.ok(resumedAt > paused - SET.countIn - 4, 'no more than a bar extra')
  }
})

test('tempo changes the seconds, not the chart', () => {
  const slow = createSet({ bpm: 88 })
  const fast = createSet({ bpm: 132 })
  assert.deepEqual(slow.notes, fast.notes)
  assert.ok(secondsPerBeat(slow) > secondsPerBeat(fast))
  assert.equal(createSet({ bpm: 20 }).bpm, 60, 'tempo is kept playable')
})
