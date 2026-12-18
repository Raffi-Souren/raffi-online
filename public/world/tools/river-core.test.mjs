import test from 'node:test'
import assert from 'node:assert/strict'
import {
  createBoat, createCruise, stepBoat, channel, riverDrag, riverBearing,
  createFishing, stepFishing, strike, species, fishingSpot, riverDestination,
} from '../game/river-core.js'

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

test('sightseeing stays untimed through the first gate and manual throttle', () => {
  assert.equal(createBoat().racing, true)
  for (const hz of rates) {
    let boat = createCruise()
    for (let i = 0; i < hz * 10; i++) boat = stepBoat(boat, {}, 1 / hz)
    assert.ok(boat.z < channel[0].z)
    assert.equal(boat.cruise, true)
    boat = stepBoat(boat, { throttle: 1 }, 1)
    assert.equal(boat.cruise, false)
    assert.equal(boat.racing, false)
    assert.equal(boat.gate, 0)
    assert.equal(boat.flash, 0)
    assert.equal(boat.elapsed, 0)
    assert.equal(boat.best, null)
  }
})

test('gate arrows distinguish missed gates behind either shoulder across a full turn', () => {
  const boat = createBoat()
  assert.equal(riverBearing(boat, channel[0]), '↑')
  assert.equal(riverBearing(boat, channel[1]), '↗')
  assert.equal(riverBearing(boat, channel[2]), '↖')
  const missed = stepBoat(boat, {}, 40)
  assert.equal(missed.gate, 1)
  assert.equal(riverBearing(missed, channel[0]), '↓')
  assert.equal(riverBearing(missed, channel[1]), '↘')
  assert.equal(riverBearing({ ...missed, yaw: 2 * Math.PI }, channel[2]), '↙')
  assert.equal(riverBearing({ ...missed, yaw: Math.PI }, channel[1]), '↖')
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

test('the first hint points downriver to the bridge, then toward an uncaught species', () => {
  const boat = createCruise()
  const book = new Map()
  const bridge = riverDestination(boat, book)
  assert.deepEqual(bridge, { x: 0, z: 100, spot: 1 })
  assert.equal(riverBearing(boat, bridge), '↑')
  assert.equal(riverBearing(stepBoat(boat, { steer: -1 }, .5), bridge), '↗')
  book.set(species[0], 50)
  const pier = riverDestination(bridge, book)
  assert.equal(pier.spot, 2)
  assert.equal(fishingSpot(pier), 2)
  book.set(species[1], 65)
  assert.equal(riverDestination(pier, book), null)
  book.set(species[2], 37)
  assert.equal(riverDestination(boat, book), null)
})

test('fishing hints pick the nearby span or bank and lead back to open water', () => {
  const book = new Map([[species[0], 40]])
  assert.deepEqual(riverDestination({ x: 0, z: -310 }, book), { x: 0, z: -390, spot: 1 })
  book.set(species[1], 62)
  for (const x of [-65, 65]) {
    const pier = riverDestination({ x, z: -100 }, book)
    assert.equal(Math.sign(pier.x), Math.sign(x))
    assert.equal(fishingSpot(pier), 2)
  }
  book.delete(species[0])
  const water = riverDestination({ x: -91, z: -205 }, book)
  assert.equal(fishingSpot(water), 0)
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

test('the release cue stays on until both the pull and excess tension have eased', () => {
  const fight = strike(stepFishing(cast(places[0]), false, 1.8))
  assert.equal(fight.ease, false)
  const taut = stepFishing(fight, true, 1.35)
  assert.equal(taut.pull, 0)
  assert.equal(taut.ease, true)
  const relaxing = stepFishing(taut, false, .08)
  assert.ok(relaxing.tension < .72)
  assert.equal(relaxing.ease, true)
  const pulling = stepFishing(relaxing, false, .1)
  assert.equal(pulling.pull, 1)
  assert.equal(pulling.ease, true)
  const slack = stepFishing(pulling, false, 1.2)
  assert.ok(slack.tension < .4)
  assert.equal(slack.ease, false)
  assert.equal(stepFishing(fight, false, 1.5).ease, true)
})

test('following a few clear release cues lands each species with a delayed thumb', () => {
  for (const place of places) {
    for (const hz of rates) {
      for (const delay of [.1, .25, .35]) {
        let f = strike(stepFishing(cast(place), false, 2.1))
        const inputs = Array(Math.round(hz * delay)).fill(true)
        let releases = 0
        while (f.phase === 'fight') {
          inputs.push(!f.ease)
          const next = stepFishing(f, inputs.shift(), 1 / hz)
          if (next.ease && !f.ease) releases++
          f = next
        }
        assert.equal(f.phase, 'caught')
        assert.ok(releases > 0 && releases <= 4)
      }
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
