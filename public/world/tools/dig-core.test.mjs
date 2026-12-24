import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import {
  B_SIDES, BEATS, CUT, HOLD, HOME, LOOP, MIX, PARTS, PART_NAMES, QUESTIONS, REEDS, TAKES, TRACE, cleanChain, createEcho, createMix, createReply,
  createTrace, createTuner, cutAt, dropMix, echoCue, emptyCrate, hearAnswer, instrumentsFor, isBreak, makeChain, makeCustomers, makeTakes, openJacket,
  partLoop, playReply, readCrate, stepEcho, stepMix, stepReply, stepTrace, stepTuner, takeFit, tapEcho, tipFor, toggleMix,
} from '../game/dig-core.js'
import { INSTRUMENTS, stepBeat } from '../game/set-time-song.js'

const here = new URL('../', import.meta.url)
const crate = JSON.parse(fs.readFileSync(new URL('data/crate.json', here)))
const ids = crate.records.map(({ id }) => id)

test('every part of the song loops inside its four bars, on instruments that exist', () => {
  assert.equal(PART_NAMES.length, PARTS.length)
  PARTS.forEach((_, part) => {
    const events = partLoop(part)
    assert.ok(events.length >= 4, PART_NAMES[part])
    for (const { beat, gain, hz } of events) {
      assert.ok(beat >= 0 && beat < LOOP.beats, `${PART_NAMES[part]} at ${beat}`)
      assert.ok(gain > 0)
      for (const note of [hz].flat()) assert.ok(note === null || note === undefined || (note > 20 && note < 8000))
    }
  })
  // The horn plays the answer you made up; without one it plays hers.
  assert.notDeepEqual(partLoop(5, [[0, 2], [4, 1], [8, 2]]), partLoop(5))
})

test('one of Ray’s three takes fits the hole, and the box never opens on it', () => {
  assert.equal(takeFit(TAKES.right.line), 1)
  assert.ok(takeFit(TAKES.late.line) < 0.35 && takeFit(TAKES.sour.line) < 0.35)
  for (let seed = 0; seed < 60; seed++) {
    const box = makeTakes(ids, seed)
    assert.deepEqual(box.map(({ take }) => take).filter(Boolean).sort(), ['late', 'right', 'sour'])
    assert.equal(box[0].take, undefined)
    assert.equal(new Set(box.map(({ art }) => art)).size, box.length)
    assert.deepEqual(makeTakes(ids, seed), box, 'the same day, the same box')
  }
})

test('Walt’s jackets always lead to the record in four openings, and every jacket leads somewhere', () => {
  const jackets = crate.jackets.map(({ id }) => id)
  for (let seed = 0; seed < 80; seed++) {
    const chain = makeChain(jackets, seed)
    assert.equal(chain.cards.length, 8)
    assert.equal(chain.cards[2].art, 'strut')
    assert.ok(chain.cards.every(({ art, inside }) => art !== inside && chain.cards.some((card) => card.art === inside)))
    let at = 'strut', opened = 0
    for (let look; !look?.found; opened++) { look = openJacket(chain, at); assert.equal(look.wasted, false); at = look.inside; assert.ok(opened < 9) }
    assert.equal(opened, 4)
    assert.equal(cleanChain(chain), true)
    const stranger = chain.cards.find(({ art }) => !chain.trail.includes(art))
    assert.equal(openJacket(chain, stranger.art).wasted, true)
    assert.equal(cleanChain(chain), false)
  }
})

/** Plays the exchange a sixtieth at a time. `play(round, turnBeat)` lists the [beat, pad] taps for a turn. */
function exchange(play) {
  const echo = createEcho(BEATS, 0)
  const events = []
  let taps = null
  for (let beat = 0; beat < 200 && !echo.done; beat += LOOP.bpm / 3600) {
    for (const event of stepEcho(echo, beat)) {
      events.push(event)
      if (event.type === 'yours') taps = play(echo, events).map(([at, pad]) => [echo.start + 4 + at, pad]).sort((a, b) => a[0] - b[0])
    }
    while (taps?.length && beat >= taps[0][0]) tapEcho(echo, taps.shift()[1], beat)
  }
  return { echo, events }
}
const played = (echo, late = 0) => echo.rounds[echo.round].map(([step, pad]) => [stepBeat(step) + late, pad])

test('Otis counts down the last three beats of every call and cues play on the first kick', () => {
  const echo = createEcho(BEATS, 3.7)
  for (let round = 0; round < BEATS.length; round++) {
    const start = echo.start
    for (const [offset, cue] of [[-0.1, 'wait'], [0, 'listen'], [0.99, 'listen'], [1, 3], [2, 2], [3, 1], [3.81, 1], [4, 'play'], [7.99, 'play'], [8, 'wait']]) {
      const beat = start + offset
      stepEcho(echo, beat)
      assert.equal(echoCue(echo, beat), cue, `round ${round}, beat ${offset}`)
      if (offset === 3.81) assert.equal(tapEcho(echo, 0, beat)?.index, 0, 'early kick is still playable during 1')
      if (offset === 4) for (const [step, pad] of BEATS[round].slice(1)) {
        const at = beat + stepBeat(step)
        stepEcho(echo, at)
        assert.ok(tapEcho(echo, pad, at)?.tight)
      }
    }
    stepEcho(echo, start + 8.25)
  }
  assert.ok(echo.done)
  assert.equal(echoCue(echo, echo.start + 2), 'wait', 'no countdown after taking the drums')
})

test('Otis counts in retries from the loop clock even when a frame misses a beat', () => {
  const echo = createEcho(BEATS, 0)
  const start = echo.start
  stepEcho(echo, start + 8.25)
  assert.equal(echo.retries, 1)
  assert.equal(echoCue(echo, start + 9), 'wait')
  for (const [offset, cue] of [[13.2, 3], [15.4, 1], [16.05, 'play']]) {
    stepEcho(echo, start + offset)
    assert.equal(echoCue(echo, start + offset), cue)
  }
})

test('Otis passes a bar played back in time, a little early or late, and asks again for a wrong one', () => {
  for (const late of [-0.15, 0, 0.2]) {
    const { echo, events } = exchange((echo) => played(echo, late))
    assert.equal(echo.done, true, `${late} beats off`)
    assert.equal(echo.retries, 0)
    assert.equal(events.filter(({ type }) => type === 'call').length, BEATS.flat().length)
  }
  let first = true
  const { echo, events } = exchange((echo) => { if (first) { first = false; return [[0, 1]] } return played(echo) })
  assert.equal(echo.retries, 1)
  assert.equal(events.find(({ type }) => type === 'again').hits, 0)
  // Hammering both pads is not playing his beat.
  const mash = createEcho(BEATS, 0)
  let passed = false
  for (let beat = 0; beat < 40; beat += 0.05) {
    if (stepEcho(mash, beat).some(({ type }) => type === 'pass')) passed = true
    tapEcho(mash, 0, beat); tapEcho(mash, 1, beat)
  }
  assert.equal(passed, false)
})

test('Tasha’s line loops smoothly, and following it passes where holding still does not', () => {
  assert.deepEqual([CUT[0][1], CUT[0][0], CUT.at(-1)[0]], [CUT.at(-1)[1], 0, TRACE.beats])
  for (let beat = 0; beat < 16; beat += 0.01) assert.ok(Math.abs(cutAt(beat) - cutAt(beat + 0.01)) < 0.08)
  const run = (hand) => {
    const trace = createTrace(0)
    for (let beat = 0; beat < 60 && !trace.done; beat += 0.03) stepTrace(trace, beat, hand(beat - trace.start), 0.016)
    return trace
  }
  const good = run(cutAt), lazy = run(() => 0)
  assert.equal(good.done, true)
  assert.ok(good.passes === 1 && good.best >= TRACE.clean)
  assert.equal(lazy.done, false)
  // A hand a tenth of a second behind is still a hand.
  assert.equal(run((into) => cutAt(into - 0.1 * LOOP.bpm / 60)).done, true)
})

test('Winston’s reeds can each be reached and held true, and letting go of one costs it', () => {
  const tuner = createTuner()
  let locked = 0, seconds = 0
  for (; !tuner.done && seconds < 60; seconds += 1 / 60) {
    const reed = REEDS[tuner.reed]
    // Listen, then slide against what is left: the way an ear does it.
    const sag = stepTuner(tuner, tuner.slide ?? 0, 1 / 60)
    locked += sag.events.filter(({ type }) => type === 'locked').length
    if (sag.events.length) { tuner.slide = 0; continue }
    tuner.slide = Math.max(-1, Math.min(1, (tuner.slide ?? 0) - sag.cents / reed.span * 0.2))
  }
  assert.equal(locked, REEDS.length)
  assert.ok(seconds < 25, `${seconds.toFixed(1)} s`)
  const slip = createTuner()
  const home = -REEDS[0].from / REEDS[0].span
  for (let i = 0; i < HOLD * 30; i++) stepTuner(slip, home, 1 / 60)
  assert.deepEqual(stepTuner(slip, 1, 1 / 60).events.map(({ type }) => type), ['slipped'])
})

test('Lonnie takes any answer that comes home, except his own question back', () => {
  const question = QUESTIONS[1]
  assert.equal(hearAnswer(question, [[0, 1], [2, HOME]]), 'short')
  assert.equal(hearAnswer(question, [[0, 1], [2, HOME], [4, 0]]), 'open')
  assert.equal(hearAnswer(question, [[0, 3], [2, 0], [4, HOME]]), 'home')
  // Even one that ends at home is a copy when it is his line.
  const his = [[0, 1], [4, 3], [8, HOME]]
  assert.equal(hearAnswer(his, his), 'copy')
  const reply = createReply(0)
  let turn = null
  for (let beat = 0; beat < 80 && !reply.done; beat += 0.02) {
    for (const { type } of stepReply(reply, beat)) if (type === 'yours') turn = [[0.5, 1], [1.5, 3], [2.5, HOME]].map(([at, pad]) => [reply.start + 4 + at, pad])
    while (turn?.length && beat >= turn[0][0]) playReply(reply, turn.shift()[1], beat)
  }
  assert.equal(reply.done, true)
  assert.equal(reply.misses, 0)
  assert.equal(reply.answers.length, QUESTIONS.length)
  // What you played is a horn line the record can keep.
  assert.deepEqual(readCrate(JSON.stringify({ ...emptyCrate(), answer: reply.answers.at(-1) }), ids).answer, reply.answers.at(-1))
})

test('the mix: everybody in, down to the break, let it breathe, and drop it on the one', () => {
  const mix = createMix()
  assert.equal(dropMix(mix, 0), null, 'nothing to drop yet')
  for (let part = 0; part < 6; part++) toggleMix(mix, part, part)
  assert.equal(mix.step, 'strip')
  for (const part of [0, 1, 3, 4]) toggleMix(mix, part, 10)
  assert.equal(isBreak(mix.on), true)
  assert.equal(mix.step, 'hold')
  assert.equal(dropMix(mix, 11), null, 'the break needs its bars')
  let beat = 10
  while (stepMix(mix, beat) !== 'ready') { beat += 0.05; assert.ok(beat < 10 + MIX.breath * 4 + 4) }
  const one = Math.ceil(beat / 4) * 4
  assert.equal(dropMix(mix, one + 0.05).onTheOne, true)
  assert.ok(mix.on.every(Boolean))
  while (stepMix(mix, beat) !== 'done') { beat += 0.05; assert.ok(beat < one + MIX.party * 4 + 1) }
})

test('a crate that never saved, or saved nonsense, opens empty; a good one keeps what it says', () => {
  for (const bad of [undefined, null, '', '{', '[]', '7', '{"version":2,"sides":[1]}', 'x'.repeat(30_000)]) assert.deepEqual(readCrate(bad, ids), emptyCrate())
  const good = { version: 1, sides: [0, 4], flips: [4], answer: [[0, 1], [6, 2]], finds: [ids[3]], day: '2026-12-21', digs: 3 }
  assert.deepEqual(readCrate(JSON.stringify(good), ids), good)
  const odd = readCrate(JSON.stringify({ version: 1, sides: [4, 4, 9, -1, '2'], flips: [4, 1], answer: [[99, 1], [0, 9], 'x'], finds: ['nope', ids[0], ids[0]], day: 'soon', digs: -4 }), ids)
  assert.deepEqual(odd, { version: 1, sides: [4], flips: [4], answer: null, finds: [ids[0]], day: null, digs: 0 })
})

test('a B-side changes how a part sounds and nothing about how it is charted', () => {
  assert.equal(B_SIDES.length, PARTS.length)
  const all = instrumentsFor(B_SIDES.map((_, i) => i))
  assert.deepEqual(Object.keys(all), Object.keys(INSTRUMENTS))
  for (const [name, voice] of Object.entries(all)) {
    assert.equal(voice.lane, INSTRUMENTS[name].lane, name)
    assert.equal(voice.octave, INSTRUMENTS[name].octave, name)
  }
  B_SIDES.forEach((side, i) => assert.notDeepEqual(instrumentsFor([i]), INSTRUMENTS, side.name))
  assert.deepEqual(instrumentsFor([]), INSTRUMENTS)
})

test('closing time is the same three people all day, a new three tomorrow, and a quick clean find tips best', () => {
  const today = makeCustomers(ids, '2026-12-21')
  assert.deepEqual(makeCustomers(ids, '2026-12-21'), today)
  assert.notDeepEqual(makeCustomers(ids, '2026-12-22'), today)
  assert.equal(new Set(today.wants).size, 3)
  assert.ok(today.wants.every((id) => today.crate.includes(id)))
  // Everything there is to find turns up for somebody within a couple of months.
  const seen = new Set()
  for (let day = 0; day < 60; day++) makeCustomers(ids, 'day-' + day).wants.forEach((id) => seen.add(id))
  assert.deepEqual([...seen].sort(), [...ids].sort())
  assert.ok(tipFor(2, 0) > tipFor(20, 0) && tipFor(2, 0) > tipFor(2, 1))
  assert.equal(tipFor(500, 5), 1)
})

test('every rare record is real, sourced and hummable, and its front is a file the manifest accounts for', () => {
  const manifest = JSON.parse(fs.readFileSync(new URL('assets/manifests/record-fronts.json', here)))
  const files = Object.fromEntries(manifest.files.map((entry) => [entry.file, entry]))
  assert.ok(crate.records.length >= 24)
  assert.equal(new Set(ids).size, ids.length)
  for (const record of crate.records) {
    for (const key of ['title', 'by', 'label', 'rare', 'ask', 'copy']) assert.ok(record[key]?.trim(), `${record.id} ${key}`)
    assert.ok(record.year > 1950 && record.year < 2030, record.id)
    assert.equal(new URL(record.source).protocol, 'https:', record.id)
    // They can't remember what it is called, so they had better not say it.
    assert.ok(!record.ask.toLowerCase().includes(record.title.toLowerCase()), record.id)
    const file = `records/${record.id}.webp`
    assert.equal(fs.existsSync(new URL('assets/' + file, here)), !!record.front, file)
    if (record.front) assert.equal(files[file]?.bytes, fs.statSync(new URL('assets/' + file, here)).size, file)
  }
  assert.equal(Object.keys(files).length, crate.records.filter(({ front }) => front).length)
  assert.ok(crate.records.filter(({ own }) => own).length >= 10, 'Raffi’s shelf is Raffi’s')
})

test('silent digging distinguishes late notes from wrong pitches and counts every matching outline', async () => {
  const { takeGuide, HOLE } = await import('../game/dig-core.js')
  assert.deepEqual(takeGuide(TAKES.right.line), { matched: HOLE.length, total: HOLE.length, cue: 'locked' })
  assert.equal(takeGuide(TAKES.late.line).cue, 'timing')
  assert.equal(takeGuide(TAKES.sour.line).cue, 'pitch')
})

test('putting a decoy back keeps the last legitimate jacket clue, including after a repeat', async () => {
  const { jacketTarget } = await import('../game/dig-core.js')
  const chain = makeChain(crate.jackets.map(r => r.id), 'Bedford')
  assert.equal(jacketTarget(chain), 'strut')
  const wrong = chain.cards.find(c => !chain.trail.includes(c.art))
  for (const id of chain.trail) {
    assert.equal(jacketTarget(chain), id)
    openJacket(chain, wrong.art)
    assert.equal(jacketTarget(chain), id)
    openJacket(chain, id)
    openJacket(chain, 'strut')
  }
  assert.equal(jacketTarget(chain), null)
  assert.equal(cleanChain(chain), false)
})

test('Winston remembers a completed drum stop including a non-linear visit', async () => {
  const { tunerGreeting } = await import('../game/dig-core.js')
  const lines = crate.lines.tuner
  assert.equal(tunerGreeting(lines, { collectedIndexes: [1, 3, 5] }), lines.open)
  assert.equal(tunerGreeting(lines, { collectedIndexes: [2, 1] }), lines.otis)
  assert.equal(tunerGreeting(lines), lines.open)
})
