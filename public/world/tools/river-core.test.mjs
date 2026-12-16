import test from 'node:test'
import assert from 'node:assert/strict'
import { createBoat, stepBoat, channel, riverDrag, createFishing, stepFishing, strike, species, fishingSpot } from '../game/river-core.js'

const rates = [30, 60, 120]
test('a boat can coast, brake, turn at idle and cast without drifting', () => {
  const original = createBoat()
  const cruise = stepBoat(original, {}, 5)
  assert.equal(original.z, 320)
  assert.ok(cruise.z < 290)
  const turn = stepBoat(cruise, { throttle: 1, steer: 1 }, 1.3)
  assert.ok(turn.speed > cruise.speed && turn.x > 0)
  const coast = stepBoat(turn, {}, .3)
  assert.ok(coast.speed < turn.speed)
  const stop = stepBoat(turn, { throttle: -1 }, 3)
  assert.equal(stop.speed, 0)
  assert.ok(stepBoat(stop, { steer: -1 }, 1).yaw > stop.yaw)
  const anchored = stepBoat(turn, { steer: -1, throttle: 1, anchored: true }, 9)
  assert.equal(anchored.x, turn.x)
  assert.equal(anchored.z, turn.z)
  assert.equal(anchored.speed, 0)
})

test('all six gates are reachable with digital steering at every refresh rate, once each', () => {
  for (const hz of rates) {
    let b = createBoat()
    for (let i = 0; i < hz * 50 && b.gate < channel.length; i++) {
      const mark = channel[b.gate]
      const turn = Math.atan2(b.x - mark.x, b.z - mark.z) - b.yaw - .17 * b.yawRate
      const steer = Math.abs(turn) < .02 ? 0 : -Math.sign(turn)
      b = stepBoat(b, { steer, throttle: 1 }, 1 / hz)
    }
    assert.equal(b.gate, 6)
    assert.ok(b.elapsed > 29 && b.elapsed < 38)
    assert.equal(b.best, b.elapsed)
    const next = stepBoat(b, { throttle: 1 }, 10)
    assert.equal(next.best, b.best)
    assert.equal(next.elapsed, b.elapsed)
    assert.ok(next.z > -553)
  }
})

test('a missed gate stays open and all banks turn the bow back into the river', () => {
  const boat = stepBoat({ ...createBoat(), x: -23 }, { throttle: 1 }, 8)
  assert.equal(boat.gate, 0)
  for (const yaw of [0, Math.PI, Math.PI / 2, -Math.PI / 2]) {
    const b = stepBoat({ ...createBoat(), yaw, z: 0 }, { throttle: 1 }, 30)
    assert.ok(Math.abs(b.z) < 553 && Math.abs(b.x) < 118)
    assert.ok(Math.cos(b.yaw - yaw) < 0)
  }
})

const places = [{ x: 0, z: 320 }, { x: 12, z: 78 }, { x: 87, z: 100 }]
test('the two spans share bass, piers override shade and open water holds bluefish', () => {
  assert.equal(fishingSpot({ x: 50, z: -390 }), 1)
  assert.deepEqual(places.map(p => createFishing(p).species), species)
})

function cast(boat, time = .75) {
  return strike(stepFishing(createFishing(boat), false, time))
}

test('gold casts attract bigger fish faster and hooking requires a fresh press at the dip', () => {
  const gold = cast(places[0])
  const short = cast(places[0], .14)
  assert.ok(gold.length > short.length && gold.wait < short.wait)
  assert.equal(strike(gold), gold)
  const waiting = stepFishing(gold, true, .8)
  assert.equal(waiting.phase, 'wait')
  assert.equal(strike(waiting).phase, 'away')
  const bite = stepFishing(waiting, true, 1)
  assert.equal(bite.phase, 'bite')
  assert.equal(stepFishing(bite, true, 3).phase, 'away')
  const fight = strike(bite)
  assert.equal(fight.phase, 'fight')
  assert.match(stepFishing(fight, true, 5).reason, /snapped/)
  assert.match(stepFishing(fight, false, 26).reason, /loose/)
})

test('follow the pull and tension cues to land all three fish at 30, 60 and 120 Hz', () => {
  for (const place of places) {
    for (const hz of rates) {
      let f = cast(place)
      while (f.phase === 'cast' || f.phase === 'wait') f = stepFishing(f, false, 1 / hz)
      f = strike(f)
      for (let i = 0; i < hz * 12 && f.phase === 'fight'; i++) {
        f = stepFishing(f, !f.pull && f.tension < .72, 1 / hz)
      }
      assert.equal(f.phase, 'caught')
      assert.equal(f.progress, 1)
      assert.deepEqual(stepFishing(f, true, 10), f)
      assert.equal(strike(f), f)
    }
  }
})

test('drag has a dead zone and accepts proportional steering while accelerating', () => {
  assert.deepEqual(riverDrag(3, -4, 390), { steer: 0, throttle: 0 })
  assert.deepEqual(riverDrag(-500, 35, 1280), { steer: -1, throttle: -1 })
  assert.deepEqual(riverDrag(31, -33, 280), { steer: .5, throttle: 1 })
})

test('hands-free cruise banks into the return without hitting a boundary and yields to touch', () => {
  let b = createBoat()
  for (let i = 0; i < 110; i++) {
    b = stepBoat(b, {}, 1)
    assert.equal(b.turn, 0)
    assert.ok(Math.abs(b.z) < 545)
  }
  assert.ok(Math.cos(b.yaw) < 0)
  const pier = { ...createBoat(), x: 91, speed: 11 }
  assert.ok(stepBoat(pier, {}, .25).yaw > 0)
  assert.ok(stepBoat(pier, { steer: 1 }, .25).yaw < 0)
})
