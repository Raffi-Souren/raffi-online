import assert from 'node:assert/strict'
import test from 'node:test'
const { SCRAP, temperament, bumpReaction, startScrap, stepScrap, landJab, scrapPose, scrapLine } = await import('../game/scrap-core.js')

/** Steps a scrap at 60 Hz for `seconds`, with you at `distance`, collecting events. */
function run(scrap, from, seconds, moment = { distance: 1, facing: 1 }) {
  const events = []
  for (let t = from; t <= from + seconds + 1e-9; t += 1 / 60) events.push(...stepScrap(scrap, t, typeof moment === 'function' ? moment(t) : moment))
  return events
}

test('only some people square up; most flinch or have words', () => {
  const tempers = Array.from({ length: 2000 }, (_, i) => temperament('npc-' + i))
  const share = (kind) => tempers.filter((t) => t === kind).length / tempers.length
  assert.ok(Math.abs(share('tough') - SCRAP.tough) < 0.04, `tough ${share('tough')}`)
  assert.ok(Math.abs(share('mouthy') - SCRAP.mouthy) < 0.04, `mouthy ${share('mouthy')}`)
  assert.equal(temperament('npc-7'), temperament('npc-7'), 'the same person, the same temper')
  assert.notEqual(temperament('npc-1', { fights: false }), 'tough', 'an archetype can rule fighting out')
})

test('a tough one squares up to a jog or a jab, not to a brush', () => {
  assert.equal(bumpReaction('tough', { tier: 1 }), 'shout')
  assert.equal(bumpReaction('tough', { tier: 2 }), 'square')
  assert.equal(bumpReaction('tough', { jabbed: true }), 'square')
  assert.equal(bumpReaction('mouthy', { tier: 3 }), 'shout')
  assert.equal(bumpReaction('timid', { tier: 3 }), 'flinch')
})

test('they square up, then wind up a jab you can read, and it lands only in reach', () => {
  const scrap = startScrap(0)
  const first = run(scrap, 0, SCRAP.squareSeconds + SCRAP.gaps[0] + 0.05)
  assert.ok(first.includes('guard'))
  assert.ok(first.includes('swing'), 'the first swing comes after squaring up')
  const telegraph = run(scrap, 2, SCRAP.windup + 0.05)
  assert.ok(telegraph.includes('hit'), 'standing square in reach, it lands')
  assert.equal(scrap.taken, 1)
  // Next swing: step back during the wind-up and it misses.
  const later = run(scrap, 3, 3, (t) => ({ distance: scrap.phase === 'windup' ? 2 : 1, facing: 1 }))
  assert.ok(later.includes('miss'))
})

test('three clean hits end it either way; walking off ends it too', () => {
  const beaten = startScrap(0)
  for (let i = 0; i < SCRAP.wins; i++) landJab(beaten, 1 + i * 0.5)
  assert.deepEqual(run(beaten, 3, 0.1), [{ end: 'beaten' }])
  const won = startScrap(0)
  const events = run(won, 0, 12)
  assert.ok(events.some((e) => e.end === 'won'), 'they win if you just stand there')
  assert.equal(won.taken, SCRAP.wins)
  const walked = startScrap(0)
  assert.ok(run(walked, 0, 3, { distance: 9, facing: 1 }).some((e) => e.end === 'walked'))
})

test('a jab on the chin breaks their wind-up', () => {
  const scrap = startScrap(0)
  run(scrap, 0, SCRAP.squareSeconds + SCRAP.gaps[0] + 0.05)
  assert.equal(scrap.phase, 'windup')
  landJab(scrap, 1.7)
  assert.equal(scrap.phase, 'recover')
  assert.ok(!run(scrap, 1.71, 0.2).includes('hit'))
})

test('the pose raises the guard, pulls back on the wind-up and throws on the strike', () => {
  const scrap = startScrap(0)
  assert.ok(scrapPose(scrap, 0.05).guard < 0.5 && scrapPose(scrap, 0.35).guard === 1)
  run(scrap, 0, SCRAP.squareSeconds + SCRAP.gaps[0] + SCRAP.windup * 0.6)
  assert.ok(scrapPose(scrap, scrap.since + SCRAP.windup * 0.6).punch < 0, 'pulled back')
  run(scrap, scrap.since, SCRAP.windup + 0.02)
  assert.equal(scrap.phase, 'strike')
  assert.ok(scrapPose(scrap, scrap.since + SCRAP.strike).punch > 0.9, 'thrown')
  assert.equal(scrapPose(null, 0).guard, 0)
})

test('lines are fixed per person and never empty', () => {
  for (const kind of ['square', 'mouthy', 'beaten', 'won', 'walked']) {
    assert.ok(scrapLine(kind, 'npc-3').length > 3)
    assert.equal(scrapLine(kind, 'npc-3'), scrapLine(kind, 'npc-3'))
  }
})
