import assert from 'node:assert/strict'
import test from 'node:test'
const { GIG, crowdEnergy, crowdBars, setPay, boothReady, readRecord, writeRecord, createRecord, clock } = await import('../game/dj-gig-core.js')

test('the room builds while you play, and a deep crate takes it higher', () => {
  assert.equal(crowdEnergy(0), GIG.idleEnergy)
  let previous = 0
  for (const seconds of [10, 30, 60, 120]) {
    const e = crowdEnergy(seconds, 0)
    assert.ok(e > previous - 0.05, `${seconds}s builds`)
    previous = e
  }
  assert.ok(crowdEnergy(240, 1) > crowdEnergy(240, 0) + 0.1, 'records dug upstate lift the ceiling')
  for (let s = 0; s < 1200; s += 7) for (const depth of [0, 0.5, 1]) {
    const e = crowdEnergy(s, depth)
    assert.ok(e >= GIG.idleEnergy && e <= 1)
    assert.ok(crowdBars(e) >= 0 && crowdBars(e) <= 5)
  }
  assert.equal(crowdBars(1), 5)
})

test('what a set pays: a soundcheck, then by the minute up to a cap, more for a crate and a fresh cut', () => {
  assert.deepEqual(setPay(20), { pay: GIG.soundcheckPay, tip: 0, minutes: 20 / 60, soundcheck: true })
  const three = setPay(180), six = setPay(360), ten = setPay(600)
  assert.equal(three.pay, GIG.payBase + GIG.perMinute * 3)
  assert.equal(six.pay, ten.pay, 'pay stops climbing after the cap')
  assert.ok(setPay(180, { depth: 1 }).pay > three.pay)
  const fresh = setPay(180, { fresh: true })
  assert.equal(fresh.tip, Math.round(fresh.pay * GIG.freshTip))
  assert.equal(three.tip, 0)
})

test('the booth needs a break between sets', () => {
  assert.equal(boothReady(-Infinity, 0), true)
  assert.equal(boothReady(100, 100 + GIG.cooldown - 1), false)
  assert.equal(boothReady(100, 100 + GIG.cooldown), true)
  assert.equal(boothReady(500, 100), true, 'a stamp from the future (a loaded save) is stale')
})

test('the record of sets saves and reads back safely', () => {
  assert.deepEqual(readRecord(writeRecord({ sets: 4, best: 312.6 })), { version: 1, sets: 4, best: 313 })
  assert.deepEqual(readRecord('nope'), createRecord())
  assert.deepEqual(readRecord({ version: 1, sets: -3, best: 'x' }), createRecord())
  assert.equal(clock(247.9), '4:07')
})
