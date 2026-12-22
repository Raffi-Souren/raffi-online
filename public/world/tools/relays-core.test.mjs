import assert from 'node:assert/strict'
import test from 'node:test'
import {
  CABLE_SAMPLES, CLOSING_TICKS, HOLD_SECONDS, KICK, LOCK, aimKick, arc, ballAt, cableAt, carrierAt,
  catchOf, closeBreaker, createKick, createLift, createMast, createPatchbay, createSync, flightOf,
  handleAt, hears, holdLift, leanKick, liftPose, moveFader, pastTwelve, pushDish, relayQuality,
  running, seatPlug, shakeCable, stepKick, stepLift, stepMast, stepPatchbay, stepSync, strike, syncHolds,
} from '../game/relays-core.js'

function ticks(step, state, count) {
  for (let i = 0; i < count; i++) state = step(state)
  return state
}

test('patch bay is seeded and traceable at every difficulty, from the socket to its actual plug', () => {
  for (let level = 0; level < 5; level++) {
    let bay = createPatchbay(level, 1)
    assert.deepEqual(bay, createPatchbay(level, 1))
    assert.equal(bay.count, [3, 4, 4, 5, 5][level])
    assert.equal(bay.strain, 0)
    assert.ok(bay.crossings.length >= 3)
    assert.notEqual(bay.order[0], 0)
    for (const [i, cable] of bay.cables.entries()) {
      assert.equal(cable.length, CABLE_SAMPLES + 1)
      assert.deepEqual(cable[0], [(i + 0.5) / bay.count, 0])
      assert.deepEqual(cable.at(-1), [(bay.order[i] + 0.5) / bay.count, 1])
      assert.equal(cableAt(bay, bay.order[i]), i)
      bay = seatPlug(bay, bay.order[i])
      assert.equal(bay.next, i + 1)
      assert.equal(seatPlug(bay, bay.order[i]), bay)
    }
    assert.equal(bay.phase, 'done')
    assert.equal(relayQuality(bay), 'clean')
  }
})

test('a bad plug pops out, a trip clears progress without moving cables, help costs the clean sticker', () => {
  const bay = createPatchbay(0, 2)
  const wrong = seatPlug(bay, bay.order[2])
  assert.equal(wrong.phase, 'pop')
  assert.equal(seatPlug(wrong, bay.order[0]), wrong)
  const cooled = ticks(stepPatchbay, wrong, 34)
  assert.equal(cooled.phase, 'trace')
  const first = seatPlug(cooled, bay.order[0])
  assert.ok(first.heat < cooled.heat)
  const tripped = stepPatchbay({ ...first, heat: 0.9999 })
  assert.equal(tripped.phase, 'trip')
  assert.equal(tripped.next, 0)
  const ready = ticks(stepPatchbay, tripped, 66)
  assert.equal(ready.heat, 0)
  assert.equal(ready.phase, 'trace')
  assert.deepEqual(ready.order, bay.order)
  assert.equal(relayQuality(shakeCable(bay)), 'steady')
  assert.ok(stepPatchbay({ ...bay, gentle: true }).heat < stepPatchbay(bay).heat)
})

test('a clip winches back, a scrape still sets the piece, timing both swings earns a clean lift', () => {
  const rig = createLift(2, 1)
  assert.deepEqual(createLift(2, 1), rig)
  assert.equal(createLift(2, 1 + 2 ** 32).seed, rig.seed)
  const lower = state => {
    state = holdLift(state, true)
    for (let i = 0; i < 120 && state.phase === 'hang'; i++) state = stepLift(state)
    return state
  }
  const clip = lower(rig)
  assert.equal(clip.phase, 'clip')
  assert.equal(clip.tries, 1)
  const retry = ticks(stepLift, clip, 60)
  assert.equal(retry.phase, 'hang')
  assert.equal(retry.length, rig.length)
  assert.equal(retry.piece, 0)
  const scrape = lower(createLift(0, 1))
  assert.equal(scrape.phase, 'set')
  assert.ok(scrape.event.scraped)
  assert.equal(relayQuality(scrape), 'steady')
  let lift = rig
  for (const [piece, wait] of [139, 66].entries()) {
    lift = lower(ticks(stepLift, lift, wait))
    assert.equal(lift.phase, 'set')
    assert.equal(lift.event.piece, piece)
    assert.ok(liftPose(lift).base >= liftPose(lift).rest)
    lift = ticks(stepLift, lift, 40)
  }
  assert.equal(lift.phase, 'done')
  assert.equal(relayQuality(lift), 'clean')
})

test('breaker waits six ticks for contact, checks both meters and recharges after a miss', () => {
  const sync = createSync(3, 7)
  assert.notEqual(running(sync), 60)
  assert.equal(moveFader(sync, 2).fader, 1)
  assert.ok(syncHolds({ ...sync, gentle: true }).arc > syncHolds(sync).arc)
  const close = (slip, turn) => {
    const tuned = moveFader({ ...sync, slip, turn, gentle: true }, sync.match + slip / 4)
    const last = ticks(stepSync, closeBreaker(tuned), CLOSING_TICKS - 1)
    assert.equal(last.phase, 'closing')
    return stepSync(last)
  }
  assert.equal(CLOSING_TICKS, 6)
  for (const [slip, why] of [[0.8, 'fast'], [-0.8, 'slow'], [0, 'early-late']]) {
    const missed = close(slip, 0.25)
    assert.equal(missed.event.why, why)
    assert.equal(closeBreaker(missed).phase, 'charge')
    assert.equal(ticks(stepSync, missed, 72).phase, 'run')
  }
  const joined = close(0.1, 0.99)
  assert.equal(joined.phase, 'done')
  assert.equal(pastTwelve(joined), 0)
  assert.equal(running(joined), 60)
  assert.equal(relayQuality(joined), 'clean')
  const slow = close(-0.1, -0.99)
  assert.equal(slow.phase, 'done')
  assert.equal(relayQuality(slow), 'steady')
})

test('kick is ballistic, leans in flight and locks each handle only once', () => {
  let kick = createKick(0, 9)
  const left = leanKick(strike(kick), -1)
  const right = leanKick(strike(kick), 1)
  assert.ok(ballAt(ticks(stepKick, left, 20)).x < ballAt(ticks(stepKick, right, 20)).x)
  assert.ok(catchOf(kick) > catchOf(createKick(4, 1)))
  assert.ok(catchOf({ ...kick, gentle: true }) > catchOf(kick))
  for (const [i, handle] of kick.handles.entries()) {
    const { x, y } = handleAt(kick, handle)
    const aim = x / KICK.side, rise = (y - KICK.low) / (KICK.high - KICK.low)
    const end = arc(aim, rise, flightOf(rise))
    assert.ok(Math.hypot(end.x - x, end.y - y, end.z - KICK.far) < 1e-8)
    const ball = strike(aimKick(kick, aim, rise), 0.4)
    assert.equal(strike(ball), ball)
    kick = ticks(stepKick, ball, 90)
    assert.equal(kick.event.handle, i)
    assert.ok(kick.handles[i].thrown)
  }
  assert.equal(kick.phase, 'done')
  assert.equal(relayQuality(kick), 'clean')
})

test('a first range-finding miss is free, the second costs the grade and both return control', () => {
  let kick = createKick()
  for (const grade of ['clean', 'steady']) {
    kick = ticks(stepKick, strike(kick), 90)
    assert.equal(kick.phase, 'aim')
    assert.equal(kick.ball, null)
    assert.equal(kick.event.type, 'miss')
    assert.equal(relayQuality(kick), grade)
  }
})

test('mast ignores rival stations and locks on exactly the last 60 Hz tick of each hold', () => {
  for (const [level, seconds] of HOLD_SECONDS.entries()) {
    let mast = createMast(level, 7)
    for (const aim of mast.others) {
      const heard = hears({ ...mast, aim })
      assert.ok(heard.other > heard.song && heard.song < LOCK)
    }
    for (let i = 0; i < seconds * 60; i++) {
      assert.equal(mast.phase, 'seek')
      mast = stepMast({ ...mast, aim: carrierAt(mast) })
    }
    assert.equal(mast.phase, 'done')
    assert.equal(mast.event.type, 'locked')
    assert.equal(relayQuality(mast), 'clean')
  }
})

test('dropping after a 0.6 s lock gives half a second to correct, then costs one mistake', () => {
  let mast = createMast(0, 3)
  mast = ticks(stepMast, { ...mast, aim: carrierAt(mast) }, 36)
  const off = pushDish({ ...mast, aim: { x: 0, y: 0 } }, -Math.sign(mast.home.x), 0)
  const almost = ticks(stepMast, off, 29)
  assert.equal(almost.drops, 0)
  const dropped = stepMast(almost)
  assert.equal(dropped.event.type, 'dropped')
  assert.equal(dropped.drops, 1)
  assert.equal(ticks(stepMast, dropped, 60).mistakes, 1)
})
