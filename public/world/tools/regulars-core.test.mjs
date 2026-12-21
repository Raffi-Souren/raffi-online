import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { addFlag, addScore, emptyMemory, hasNews, holds, memoryOf, offerFrom, postAt, readMemory, talkTo, withinHours, writeMemory } from '../game/regulars-core.js'

const read = (name) => JSON.parse(readFileSync(new URL('../data/' + name + '.json', import.meta.url)))
const config = read('regulars')
const someone = {
  id: 'sam', posts: [{ from: 8, to: 12, x: 1, z: 1 }, { from: 20, to: 3, x: 2, z: 2 }],
  offers: [{ kind: 'cards', when: { noFlag: 'sore' } }],
  lines: [
    { id: 'chase', when: { heat: 3 }, say: ['Lie low.'] },
    { id: 'hello', when: { met: 0 }, say: ['Hi.'], flag: 'met-sam' },
    { id: 'found', when: { done: 'crate-dig' }, say: ['You found it.'], reward: 5 },
    { id: 'a', again: true, say: ['A.'] },
    { id: 'b', again: true, when: { newDay: false }, say: ['B.'] },
  ],
}
const table = { people: [someone] }
const today = { day: '2026-01-01', hour: 9, heat: 0, completed: [] }

test('people keep hours, some of them past midnight, and go home between', () => {
  assert.equal(withinHours(23, 20, 3), true)
  assert.equal(withinHours(2.9, 20, 3), true)
  assert.equal(withinHours(3, 20, 3), false)
  assert.equal(withinHours(8, 8, 12), true)
  assert.equal(withinHours(12, 8, 12), false)
  assert.equal(postAt(someone, 9).x, 1)
  assert.equal(postAt(someone, 1).x, 2)
  assert.equal(postAt(someone, 15), null)
})

test('what they say turns on what has happened, told once, then small talk that takes turns', () => {
  let memory = emptyMemory()
  const say = (facts = today) => { const said = talkTo(memory, someone, facts); memory = said.memory; return said.line?.id }
  assert.equal(hasNews(memory, someone, today), true)
  assert.equal(say(), 'hello')
  assert.deepEqual(memoryOf(memory, 'sam').flags, ['met-sam'])
  assert.equal(hasNews(memory, someone, today), false)
  const small = [say(), say(), say(), say()]
  assert.deepEqual([...new Set(small)].sort(), ['a', 'b'])
  for (let i = 1; i < small.length; i++) assert.notEqual(small[i], small[i - 1], 'never the same line twice running')
  // News comes first, and only once.
  assert.equal(hasNews(memory, someone, { ...today, completed: ['crate-dig'] }), true)
  assert.equal(say({ ...today, heat: 4, completed: ['crate-dig'] }), 'chase')
  assert.equal(say({ ...today, completed: ['crate-dig'] }), 'found')
  assert.notEqual(say({ ...today, completed: ['crate-dig'] }), 'found')
})

test('an offer comes after a word, on the day you had it', () => {
  let memory = emptyMemory()
  assert.equal(offerFrom(memory, someone, today), null)
  memory = talkTo(memory, someone, today).memory
  assert.equal(offerFrom(memory, someone, today).kind, 'cards')
  assert.equal(offerFrom(memory, someone, { ...today, day: '2026-01-02' }), null)
  assert.equal(offerFrom(addFlag(memory, 'sam', 'sore'), someone, today), null)
  // Nothing to do together today is nothing to offer.
  assert.equal(offerFrom(memory, someone, today, ({ kind }) => kind !== 'cards'), null)
  memory = addScore(addScore(memory, 'sam', 'won'), 'sam', 'won', 2)
  assert.equal(holds({ score: { won: 3 } }, memoryOf(memory, 'sam')), true)
  assert.equal(holds({ score: { won: 4 } }, memoryOf(memory, 'sam')), false)
})

test('a saved memory survives a round trip, and a broken or foreign one starts fresh', () => {
  let memory = talkTo(emptyMemory(), someone, today).memory
  memory = addScore(memory, 'sam', 'won', 7)
  assert.deepEqual(readMemory(writeMemory(memory), table), memory)
  for (const raw of [null, '', '{', '[]', '{"version":2,"people":{}}', '{"version":1,"people":[]}', 'x'.repeat(40_000)]) {
    assert.deepEqual(readMemory(raw, table), emptyMemory())
  }
  const odd = readMemory({ version: 1, people: { stranger: { met: 4 }, sam: { met: -3, day: 7, heard: ['hello', 'gone', 4], flags: ['ok', 9], score: { won: 'lots', lost: 2.7 } } } }, table)
  assert.deepEqual(odd.people, { sam: { met: 0, day: null, heard: ['hello'], flags: ['ok'], score: { won: 0, lost: 2 } } })
})

test('every regular has a body, somewhere to be, something new to say, and small talk that never runs dry', () => {
  const looks = new Set(read('population').identities.map(({ id }) => id))
  const missions = new Set(read('missions').missions.map(({ id }) => id))
  const { archetypes } = read('npcs')
  assert.equal(new Set(config.people.map(({ id }) => id)).size, config.people.length)
  for (const person of config.people) {
    assert.ok(looks.has(person.look), person.id + ' has a body')
    assert.ok(archetypes[person.archetype], person.id)
    assert.match(person.accent, /^#[0-9A-F]{6}$/i)
    assert.ok(person.posts.length)
    for (const post of person.posts) assert.ok([post.from, post.to, post.x, post.z].every(Number.isFinite), person.id)
    assert.equal(new Set(person.lines.map(({ id }) => id)).size, person.lines.length, person.id + ' repeats a line id')
    assert.ok(person.lines.some(({ when }) => when?.met === 0), person.id + ' says hello')
    // Every hour, day or night, there is a word for you, and a different one next time.
    for (const hour of [0, 5, 9, 13, 18, 22]) {
      const small = person.lines.filter((line) => line.again && holds(line.when, memoryOf(emptyMemory(), person.id), { hour, night: hour > 19 || hour < 5, day: 'x' }))
      assert.ok(small.length >= 2 || !postAt(person, hour), person.id + ' runs out of small talk at ' + hour)
    }
    for (const { say, when = {}, id } of person.lines) {
      assert.ok(say.length >= 1 && say.length <= 3, person.id + ':' + id)
      for (const text of say) assert.ok(text.length > 1 && text.length <= 132, person.id + ':' + id + ' is ' + text.length + ' letters')
      for (const mission of [when.done, when.notDone, when.during].flat().filter(Boolean)) assert.ok(missions.has(mission), mission)
    }
  }
})
