import test from 'node:test'
import assert from 'node:assert/strict'
import {
  EARSHOT, LIT_COOLING, LOOP_BARS, QUIET_MPH, STRIKE_JITTER, STRIKE_SECONDS, STRUT, WAVE_SECONDS,
  allLit, approachCue, coolingIn, coverIn, createNight, isLit, keepNight, lightAt, nightTally,
  relight, stepApproach, strike, strutLoop, watchIn, waveArrival, waveReach,
} from '../game/blackout-core.js'

const relays = ['downtown', 'yards', 'strip', 'bowl', 'heights'].map((id, i) => ({ id, x: 220 * i, z: 0 }))

test('hear only a moving engine over 15 rounded mph, even in reverse, until it leaves the ring', () => {
  assert.equal(QUIET_MPH, 15)
  assert.equal(EARSHOT, 30)
  const night = createNight(relays)
  const arrive = (x, mph, onFoot = false) => {
    const actor = { x, z: 0, speed: mph / 2.23694, onFoot }
    stepApproach(night, actor)
    return approachCue(night, actor)?.kind
  }
  assert.equal(arrive(80, 40), undefined)
  assert.equal(arrive(50, 40), 'ease')
  assert.equal(arrive(50, 15), undefined)
  assert.equal(arrive(30, 15.49), 'quiet')
  assert.equal(arrive(29, -15.51), 'heard')
  assert.equal(arrive(0, 0, true), 'heard')
  assert.equal(arrive(31, 0), undefined)
  assert.equal(arrive(25, 17, true), 'quiet')
  assert.equal(relight(night, 'downtown').heat, 0)
  assert.equal(arrive(0, 40), undefined)
  assert.equal(arrive(220, 16), 'heard')
  assert.equal(relight(night, 'yards').heat, 1)
  assert.deepEqual(night.quiet, ['downtown'])
})

test('any order builds the same five parts once, with a rising watch only in dark districts', () => {
  const order = ['strip', 'yards', 'bowl', 'downtown', 'heights']
  const night = createNight(relays)
  assert.equal(relight(night, 'elsewhere'), null)
  assert.equal(watchIn(night, 'elsewhere'), 0)
  const parts = order.map((id, index) => {
    assert.equal(allLit(night), false)
    assert.equal(coverIn(night, id), null)
    assert.equal(coolingIn(night, id), null)
    assert.equal(watchIn(night, id), [1, 1, 2, 2, 3][index])
    const { part } = relight(night, id)
    assert.equal(relight(night, id), null)
    assert.ok(isLit(night, id))
    assert.equal(watchIn(night, id), 0)
    assert.deepEqual(coolingIn(night, id), LIT_COOLING)
    return part.id
  })
  assert.equal(allLit(night), true)
  assert.deepEqual(night.lit, order)
  assert.deepEqual(parts, ['drums', 'bass', 'keys', 'organ', 'horns'])
})

test('a retry keeps earned light and counts, with fresh cover once per friend', () => {
  const first = createNight(relays)
  assert.equal(keepNight(first), null)
  relight(first, 'yards')
  stepApproach(first, { ...relays[3], speed: 11 })
  relight(first, 'bowl')
  assert.equal(coverIn(first, 'bowl'), 'bowl')
  assert.equal(coverIn(first, 'bowl'), null)
  const saved = keepNight(first)
  relight(first, 'heights')
  const retry = createNight(relays, saved)
  assert.deepEqual(retry.lit, ['yards', 'bowl'])
  assert.deepEqual(retry.quiet, ['yards'])
  assert.equal(coverIn(retry, 'bowl'), 'bowl')
  assert.equal(coverIn(retry, 'yards'), 'yards')
  assert.equal(relight(retry, 'strip').part.id, 'keys')
  assert.deepEqual(nightTally(retry, 71.6), { relays: 3, quiet: 2, covers: 3, tries: 2, seconds: 72 })
  assert.deepEqual(createNight(relays.slice(2), saved).lit, ['bowl'])
  assert.deepEqual(saved.lit, ['yards', 'bowl'])
})

test('district light spills over edges and the full wave settles at the far corner', () => {
  const lit = [{ bounds: { minX: -10, maxX: 10, minZ: -8, maxZ: 8 }, level: 0.8 }]
  assert.equal(lightAt(0, 0, []), 0)
  assert.equal(lightAt(10, 8, lit), 0.8)
  assert.equal(lightAt(27, 8, lit), 0.4)
  assert.equal(lightAt(44, 0, lit), 0)
  assert.ok(lightAt(27, 25, lit) < 0.4)
  assert.equal(waveReach(-1), 0)
  for (const distance of [0, 2, 90, 320, 520]) {
    assert.ok(Math.abs(waveReach(waveArrival(distance)) - distance) < 1e-8)
  }
  assert.equal(strike(0), 0)
  assert.ok(strike(0.04) > 1 && strike(0.08) < 1 && strike(0.14) > 1)
  assert.equal(strike(STRIKE_SECONDS), 1)
  assert.equal(strike(WAVE_SECONDS - waveArrival(520) - STRIKE_JITTER), 1)
})

test('each stem is audible, sorted and loops at four bars without wrapping extra notes', () => {
  assert.equal(LOOP_BARS, 4)
  for (const { id, parts } of STRUT) {
    const events = strutLoop(id)
    assert.deepEqual(events, strutLoop(id))
    assert.deepEqual(new Set(events.map(hit => hit.part)), new Set(id === 'organ' ? [...parts, 'organ'] : parts))
    for (const [i, hit] of events.entries()) {
      assert.ok(hit.gain > 0 && hit.beat >= (events[i - 1]?.beat ?? 0) && hit.beat < 16)
      assert.ok(hit.hz.every(hz => hz === null || hz > 0))
    }
  }
  assert.deepEqual(strutLoop('silence'), [])
})
