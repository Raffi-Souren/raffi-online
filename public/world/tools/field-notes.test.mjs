import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { addNote, clockTime, creditJob, earned, emptyBook, measure, nextSticker, readBook, readNote, recordRun, unread } from '../game/field-notes-core.js'
import { activateMissionRun, createMissionRun, stepMissionRun, stopKey } from '../game/mission-core.js'

const read = (name) => JSON.parse(readFileSync(new URL('../data/' + name + '.json', import.meta.url)))
const config = read('field-notes')
const { missions } = read('missions')
const mission = (id) => missions.find((item) => item.id === id)

test('every job hands you a slip with three stickers, the first one just for finishing', () => {
  assert.deepEqual(Object.keys(config.jobs).sort(), missions.map((item) => item.id).sort())
  const names = []
  const measured = Object.keys(measure(createMissionRun(mission('deal-clock'))))
  for (const [id, job] of Object.entries(config.jobs)) {
    assert.ok(job.did && config.notes.some((note) => note.id === job.note), id + ' says what you did and what it taught you')
    assert.equal(job.stickers.length, 3)
    const [done, ...skill] = job.stickers
    assert.equal(done.id, 'done')
    assert.ok(!done.most && !done.least, 'finishing is enough for the first sticker')
    for (const sticker of skill) {
      const bounds = [...Object.keys(sticker.most || {}), ...Object.keys(sticker.least || {})]
      assert.ok(bounds.length, id + ' ' + sticker.id + ' asks for something')
      for (const key of bounds) assert.ok(measured.includes(key), key + ' is measured')
    }
    names.push(...job.stickers.map((sticker) => sticker.name))
    // A time sticker is tighter than the job's own clock, or it says nothing.
    const limit = mission(id).objectives.find((item) => item.kind === 'timer')?.seconds || mission(id).targetSeconds
    for (const { most } of skill) if (most?.seconds) assert.ok(most.seconds < limit * 0.8, id + ' asks for real speed')
  }
  assert.equal(new Set(names).size, names.length, 'no two stickers share a name')
})

test('every field note says what you did, why it matters and what to do next', () => {
  assert.equal(new Set(config.notes.map((note) => note.id)).size, config.notes.length)
  for (const note of config.notes) {
    assert.ok(note.title && note.who && note.did && note.why.length > 60, note.id)
    assert.ok(note.next.length, note.id + ' leads somewhere')
    for (const step of note.next) {
      if (step.at) assert.ok(Number.isFinite(step.at.x) && Number.isFinite(step.at.z) && step.to && step.label)
      else assert.ok(mission(step.run || step.practice), note.id + ' names a real job')
      if (step.practice) assert.ok(['cold-boot', 'yard-run', 'shootout'].includes(step.practice), 'practice has a drill for it')
    }
    if (note.read) {
      assert.equal(new URL(note.read.url).protocol, 'https:')
      assert.ok(note.read.label && note.read.from, note.id + ' says where its link goes')
    }
  }
  const cards = config.notes.filter((note) => note.card).map((note) => note.card)
  assert.equal(new Set(cards).size, cards.length)
})

test('stickers go to the run that earned them', () => {
  const job = config.jobs['deal-clock']
  const run = { mission: mission('deal-clock'), elapsed: 61.2, courier: { clean: 3 } }
  assert.deepEqual(earned(job, run), ['done', 'fast'])
  run.courier.clean = 4
  run.elapsed = 140
  assert.deepEqual(earned(job, run), ['done', 'clean'])

  const dig = config.jobs['crate-dig']
  const work = { 'collect:0': { clean: true }, 'collect:1': { clean: false }, 'route:0': { quality: 'clean' } }
  assert.equal(measure({ work }).clean, 2)
  assert.deepEqual(earned(dig, { elapsed: 300, work, peakHeat: 2 }), ['done'])

  assert.deepEqual(earned(config.jobs['set-time'], { elapsed: .1, setSummary: { bestCombo: 60, accuracy: .93 } }), ['done', 'clean'])
  assert.deepEqual(earned(config.jobs.escort, { elapsed: 80, courier: { quality: .96, requests: { played: 2 } } }), ['done', 'clean', 'requests'])
})

test('BLACKOUT grades only the five relays for GOOD CONNECTION and peak Heat for STAY COOL', () => {
  const job = config.jobs.blackout
  const run = createMissionRun(mission('blackout'))
  assert.deepEqual(job.stickers.map(s => s.name), ['LIGHTS ON', 'GOOD CONNECTION', 'STAY COOL'])
  run.elapsed = 880
  run.peakHeat = 3
  for (const index of [3, 0, 4, 2, 1]) run.work[stopKey('route', index)] = { quality: 'clean' }
  run.work[stopKey('route', 5)] = { status: 'emptied', clean: false }
  assert.deepEqual(earned(job, run), ['done', 'clean', 'cool'], 'take as long as you like')
  run.peakHeat = 4
  assert.deepEqual(earned(job, run), ['done', 'clean'])
  run.work[stopKey('route', 5)] = { status: 'cleared', clean: true }
  run.work[stopKey('route', 0)].quality = 'steady'
  assert.deepEqual(earned(job, run), ['done'], 'a clean party cannot replace a clean patch')
  run.peakHeat = 1
  assert.deepEqual(earned(job, run), ['done', 'cool'])
})

test('BLACKOUT keeps old sticker credit and never pays again for a retired speed sticker', () => {
  const saved = { ...emptyBook(), jobs: { blackout: { got: ['done', 'fast', 'express', 'clean'], best: 280 } } }
  const book = readBook(saved, config)
  assert.deepEqual(book.jobs.blackout, { got: ['done', 'clean', 'cool'], best: 280 })
  assert.deepEqual(readBook(JSON.stringify(book), config), book)
  assert.deepEqual(recordRun(book, 'blackout', config.jobs.blackout, { elapsed: 620, peakHeat: 2 }).fresh, [])
})

test('each district has a friend, and the generator and dish teach their own field notes', () => {
  const night = mission('blackout')
  const relays = createMissionRun(night).route.points.filter(point => point.relay)
  const stories = read('street-stories').characters
  const looks = read('population').identities
  const archetypes = read('npcs').archetypes
  assert.deepEqual(relays.map(point => point.relay).sort(), read('world').districts.map(d => d.id).sort())
  assert.equal(new Set(relays.map(point => point.who.id)).size, 5)
  for (const { who, cabinet, x, z } of relays) {
    assert.ok(archetypes[who.archetype])
    if (who.story) {
      const friend = stories.find(s => s.id === who.id)
      for (const key of ['name', 'accent', 'archetype']) assert.equal(who[key], friend[key])
    } else assert.ok(looks.some(look => look.id === who.look))
    for (const key of ['hail', 'lit', 'cover', 'last']) assert.ok(who[key]?.[0]?.trim(), who.id + ' ' + key)
    assert.match(who.last.join(' '), /Bedford/, 'any friend can give directions to the party')
    for (const prop of [who, cabinet]) assert.ok(Math.hypot(prop.x - x, prop.z - z) >= 4)
  }
  const notes = relays.filter(point => point.note)
  assert.deepEqual(notes.map(point => [point.station, point.note]), [['relay-sync', 'sync'], ['relay-mast', 'carrier']])
  for (const { who, note } of notes) {
    const entry = config.notes.find(n => n.id === note)
    assert.ok(entry.who.toUpperCase().startsWith(who.name))
    assert.deepEqual(addNote(emptyBook(), note, config).notes, [note])
  }
  const reveal = read('dialogue').lines[night.reward.line]
  assert.equal(reveal.speaker, 'engineer')
  assert.match(reveal.text, /lost master/i)
})

test('a run counts its missteps, its Heat and the bluffs it beat', () => {
  const vault = activateMissionRun(createMissionRun(mission('cold-boot')))
  const actor = { x: 0, z: 1000, mode: 'foot', speed: 0, compliance: 2 }
  stepMissionRun(vault, actor, 1 / 60)
  assert.equal(vault.peakHeat, 2)
  assert.equal(vault.trips, 0)
  const live = vault.activeCells.find((cell) => cell.active)
  Object.assign(actor, { x: live.x, z: live.z, compliance: 0 })
  stepMissionRun(vault, actor, 1 / 60)
  assert.equal(vault.trips, 1)
  assert.equal(vault.peakHeat, 2, 'the most it reached, not what is left')
  assert.deepEqual(earned(config.jobs['cold-boot'], vault), ['done', 'fast'])

  for (const [roll, bluffs] of [[.1, 0], [.9, 1]]) {
    const pitch = activateMissionRun(createMissionRun(mission('shootout')))
    const kicker = { x: 0, z: 0, mode: 'foot', compliance: 0, rng: () => roll }
    stepMissionRun(pitch, kicker, 1 / 60)
    Object.assign(kicker, { kick: true, aim: -pitch.customState.shootout.keeperDive })
    stepMissionRun(pitch, kicker, 1 / 60)
    assert.equal(pitch.customState.shootout.scored, 1)
    assert.equal(measure(pitch).bluffs, bluffs, 'only a goal past a false lean counts')
  }
})

test('the book keeps every sticker and the best time across runs', () => {
  const job = config.jobs['deal-clock']
  let book = emptyBook()
  assert.equal(nextSticker(book, 'deal-clock', job).id, 'done')
  let result = recordRun(book, 'deal-clock', job, { elapsed: 72.38, courier: { clean: 1 } })
  assert.deepEqual(result.fresh, ['done', 'fast'])
  assert.equal(result.quicker, true)
  book = result.book
  assert.equal(nextSticker(book, 'deal-clock', job).id, 'clean')
  result = recordRun(book, 'deal-clock', job, { elapsed: 101, courier: { clean: 4 } })
  assert.deepEqual(result.fresh, ['clean'], 'a sticker is only new once')
  assert.equal(result.quicker, false)
  book = result.book
  assert.deepEqual(book.jobs['deal-clock'], { got: ['done', 'fast', 'clean'], best: 72.4 })
  assert.equal(nextSticker(book, 'deal-clock', job), null)
  assert.equal(clockTime(book.jobs['deal-clock'].best), '1:12')
  // Finished before stickers existed: the first one is already yours.
  assert.deepEqual(creditJob(emptyBook(), 'escort', config.jobs.escort).jobs.escort, { got: ['done'], best: null })
  assert.equal(creditJob(book, 'deal-clock', job), book)
})

test('notes are learned once, counted until read, and survive a bad save', () => {
  let book = addNote(emptyBook(), 'break', config)
  assert.equal(addNote(book, 'break', config), book)
  assert.equal(addNote(book, 'nope', config), book)
  assert.equal(unread(book), 1)
  assert.equal(readNote(book, 'keeper'), book, 'a note you never learned cannot be read')
  book = readNote(addNote(book, 'keeper', config), 'break')
  assert.equal(unread(book), 1)
  book = recordRun(book, 'shootout', config.jobs.shootout, { elapsed: 9 }).book
  assert.deepEqual(readBook(JSON.stringify(book), config), book)
  const messy = { ...book, notes: ['break', 'break', 'gone', 7], read: ['keeper'], jobs: { shootout: { got: ['done', 'gone'], best: 'fast' }, gone: { got: ['done'] } } }
  assert.deepEqual(readBook(JSON.stringify(messy), config), { version: 1, notes: ['break'], read: [], jobs: { shootout: { got: ['done'], best: null } } })
  for (const bad of [null, '', '{', '[]', '{"version":2}', 'x'.repeat(20_000)]) assert.deepEqual(readBook(bad, config), emptyBook())
})
