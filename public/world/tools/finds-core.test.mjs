import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
const { createCrate, readCrate, writeCrate, rollFind, crateDepth } = await import('../game/finds-core.js')
const finds = JSON.parse(fs.readFileSync(new URL('../data/finds.json', import.meta.url), 'utf8'))
const pieces = [{ slot: 'top', id: 'leather', name: 'Railroad leather jacket' }, { slot: 'cap', id: 'conductor', name: 'Old conductor’s cap' }]

test('a dozen invented records and a fair fare', () => {
  assert.ok(finds.records.length >= 10)
  assert.equal(new Set(finds.records.map((r) => r.id)).size, finds.records.length)
  for (const r of finds.records) assert.ok(r.title && r.artist && r.year >= 1950 && r.year <= 2000)
  assert.ok(finds.fare > 0 && finds.fare <= 20)
})

test('digging turns up records, pieces and cash, never the same thing twice', () => {
  const crate = createCrate()
  const owned = new Set()
  const seen = { record: 0, piece: 0, cash: 0 }
  for (let trip = 1; trip <= 12; trip++) {
    for (const spot of ['a', 'b', 'c', 'd', 'rail']) {
      const found = rollFind({ spot, trip, crate, finds, findPieces: pieces, ownedPieces: owned, prefer: spot === 'rail' ? 'piece' : null })
      seen[found.type]++
      if (found.type === 'record') { assert.ok(!crate.records.includes(found.id), 'no duplicate record'); crate.records.push(found.id) }
      if (found.type === 'piece') { assert.ok(!owned.has(`${found.slot}:${found.id}`), 'no duplicate piece'); owned.add(`${found.slot}:${found.id}`) }
      if (found.type === 'cash') assert.ok(found.amount >= finds.cash[0] && found.amount <= finds.cash[1])
    }
  }
  assert.ok(seen.record >= 8 && seen.piece === pieces.length && seen.cash > 0, JSON.stringify(seen))
  assert.equal(crateDepth(crate, finds), crate.records.length / finds.records.length)
  assert.equal(rollFind({ spot: 'x', trip: 3, crate, finds }).type, rollFind({ spot: 'x', trip: 3, crate, finds }).type, 'deterministic')
})

test('the rail prefers clothes while there are any', () => {
  const rail = Array.from({ length: 20 }, (_, trip) => rollFind({ spot: 'rail', trip, crate: createCrate(), finds, findPieces: pieces, prefer: 'piece' }).type)
  assert.ok(rail.filter((type) => type === 'piece').length >= 14)
})

test('the saved crate keeps only known records', () => {
  const crate = readCrate(writeCrate({ records: ['night-ferry', 'made-up'], trips: 3 }), finds)
  assert.deepEqual(crate.records, ['night-ferry']); assert.equal(crate.trips, 3)
  assert.deepEqual(readCrate('{bad', finds), createCrate())
})
