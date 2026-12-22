import test from 'node:test'
import assert from 'node:assert/strict'
import {
  EARSHOT, GRUDGE, LIT_COOLING, LOOP_BARS, QUIET_MPH, STRIKE_JITTER, STRIKE_SECONDS, STRUT, WAVE_SECONDS,
  allLit, approachCue, coolingIn, coverIn, createNight, expectedAt, freshCoat, isLit, isWatched, keepNight, lightAt, nightTally,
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
  assert.equal(coverIn(first, 'bowl'), null, 'nobody vouches for you where they heard you')
  assert.equal(coverIn(first, 'yards'), 'yards')
  assert.equal(coverIn(first, 'yards'), null)
  const saved = keepNight(first)
  relight(first, 'heights')
  const retry = createNight(relays, saved)
  assert.deepEqual(retry.lit, ['yards', 'bowl'])
  assert.deepEqual(retry.quiet, ['yards'])
  assert.deepEqual(retry.watched, [], 'they have packed up by the next attempt')
  assert.deepEqual(coolingIn(retry, 'bowl'), LIT_COOLING)
  assert.equal(coverIn(retry, 'bowl'), 'bowl')
  assert.equal(coverIn(retry, 'yards'), 'yards')
  assert.equal(relight(retry, 'strip').part.id, 'keys')
  assert.deepEqual(nightTally(retry, 71.6), { relays: 3, quiet: 2, covers: 3, tries: 2, seconds: 72 })
  assert.deepEqual(createNight(relays.slice(2), saved).lit, ['bowl'])
  assert.deepEqual(saved.lit, ['yards', 'bowl'])
})

// Every loud run used to cool off within seconds and finish without a scare.
const loudly = (night, id) => {
  stepApproach(night, { ...night.relays.find((relay) => relay.id === id), speed: 11 })
  return relight(night, id)
}

test('a loud arrival lights a district and leaves it watched: no cooling, no cover, hotter dark', () => {
  const night = createNight(relays)
  assert.deepEqual(loudly(night, 'downtown'), { quiet: false, heat: 1, part: STRUT[0], eased: null })
  assert.ok(isLit(night, 'downtown') && isWatched(night, 'downtown'))
  assert.equal(watchIn(night, 'downtown'), 0, 'the lights are on, so no new Heat')
  assert.equal(coolingIn(night, 'downtown'), null)
  assert.equal(coverIn(night, 'downtown'), null)
  const heat = [watchIn(night, 'heights')]
  for (const id of ['yards', 'strip', 'bowl']) {
    loudly(night, id)
    heat.push(watchIn(night, 'heights'))
  }
  assert.deepEqual(heat, [2, 3, 4, 5], 'a patrol car from the second one, and a tier more each time')
  loudly(night, 'heights')
  assert.equal(isWatched(night, 'heights'), false, 'nowhere is watched once the city is lit')
  assert.deepEqual(coolingIn(night, 'heights'), { wait: LIT_COOLING.wait, each: LIT_COOLING.each + 5 * GRUDGE })
})

test('only once they have heard you do they guess where you go next, by distance and heading', () => {
  const night = createNight([{ id: 'a', x: 0, z: 0 }, { id: 'b', x: 0, z: 300 }, { id: 'c', x: 0, z: -300 }, { id: 'd', x: 400, z: 0 }])
  const at = (yaw, now) => expectedAt(night, { x: 0, z: 0, yaw }, now)?.id
  relight(night, 'd')
  assert.equal(at(0), undefined, 'a quiet night gives them nothing')
  loudly(night, 'a')
  assert.equal(at(0), 'b')
  assert.equal(at(Math.PI), 'c')
  assert.equal(at(Math.PI / 2 + .1, { id: 'b' }), 'b', 'a small swing does not change their mind')
  relight(night, 'b')
  assert.deepEqual(night.watched, [])
  assert.equal(at(Math.PI), undefined, 'a quiet arrival and they have lost the thread')
})

test('one quiet arrival calls off the oldest watch, and a repaint calls off all of them', () => {
  const night = createNight(relays)
  loudly(night, 'downtown')
  loudly(night, 'yards')
  assert.equal(relight(night, 'strip').eased, 'downtown')
  assert.deepEqual(night.watched, ['yards'])
  assert.deepEqual(coolingIn(night, 'downtown'), LIT_COOLING)
  assert.equal(coverIn(night, 'downtown'), 'downtown')
  assert.equal(watchIn(night, 'bowl'), 3, 'three lit, one of them watched')
  freshCoat(night)
  assert.deepEqual(night.watched, [])
  assert.equal(watchIn(night, 'bowl'), 0, 'they do not know this car')
  assert.equal(coverIn(night, 'yards'), 'yards')
  assert.equal(relight(night, 'bowl').eased, null)
  assert.equal(watchIn(night, 'heights'), 3, 'now they do, and the dark is the same as on a quiet night')
  assert.deepEqual(night.quiet, ['strip', 'bowl'], 'a repaint does not rewrite how you arrived')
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
