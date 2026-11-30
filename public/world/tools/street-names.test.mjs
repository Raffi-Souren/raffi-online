import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
const read = (name) => JSON.parse(fs.readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8'))
const world = read('world'), tapes = read('tapes'), life = read('life')

const names = () => {
  const rg = world.roadGraph
  return new Set([...rg.streetNames.xs, ...rg.streetNames.zs, ...(rg.localStreets || []).map((s) => s.name)])
}

test('every arterial has a Brooklyn street name, no repeats, Atlantic Ave among them', () => {
  const rg = world.roadGraph
  assert.equal(rg.streetNames.xs.length, rg.arterials.xs.length)
  assert.equal(rg.streetNames.zs.length, rg.arterials.zs.length)
  const all = [...rg.streetNames.xs, ...rg.streetNames.zs]
  assert.equal(new Set(all).size, all.length)
  for (const name of all) assert.match(name, /^[A-Z][A-Z .]+ (ST|AVE|PL|PLACE|STREET)$/)
  assert.ok(all.includes('ATLANTIC AVE'))
})

test('places that say which street they are on name a real one', () => {
  const known = new Set([...names()].map((name) => name.toUpperCase()))
  for (const tape of tapes.tapes) assert.ok(known.has(tape.street.toUpperCase()), `tape ${tape.id} on ${tape.street}`)
  for (const front of world.labFronts) assert.ok(known.has(front.street.toUpperCase()), `${front.slug} on ${front.street}`)
  // Gig stops labelled with a bare street name use a real one.
  for (const gig of life.gigs || []) for (const stop of gig.stops || []) {
    const bare = /^[A-Z .]+ (ST|AVE)$/.test(stop.label || '') ? stop.label : null
    if (bare) assert.ok(known.has(bare), `${gig.id}: ${bare}`)
  }
})
