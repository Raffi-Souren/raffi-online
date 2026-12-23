import test from 'node:test'
import assert from 'node:assert/strict'
import { fleet, atlantic, probes } from './controlled-drive.mjs'

// Fast lane-only check for CI. The full CLI repeats this with the live
// seeded fleet and records nearby cars at 10 Hz and on contact.
const drive = (id, line) => atlantic(id, line, { traffic: false, target: -34, seconds: 13 })

test('an Atlantic Avenue stall depends on the parked coupe and chosen path', () => {
  for (const id of fleet) {
    const clean = drive(id, 'clear')
    const parked = drive(id, 'blocked')
    const avoid = drive(id, 'pass')
    assert.ok(clean.reached && !clean.recoveries && !clean.contacts, id)
    assert.ok(parked.contacts && parked.recoveries > 0 && parked.hitCoupe && parked.damage > 0 && parked.dent > 0, id)
    assert.ok(avoid.reached && !avoid.contacts && !avoid.recoveries, id)
  }
  // A second pass after ten different placements must not inherit a stopped ride.
  const cab = drive('yellow-cab', 'clear')
  drive('coupe-sport', 'blocked')
  assert.deepEqual(drive('yellow-cab', 'clear'), cab)
})

test('five production chassis can stop, reverse off a wall and roll onto paving', () => {
  for (const id of fleet) {
    const result = probes(id)
    assert.ok(result.reverseM > 1, id)
    assert.ok(result.wheelsUp === 4 && result.curbY > .1, id)
    for (const n of Object.values(result)) assert.ok(Number.isFinite(n) && n > 0, id)
  }
})
