import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { NEIGHBOR_VOICES, neighborVoice } from '../game/neighbor-voices.js'

const data = name => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url)))
const { neighborhoodActivities, streetWalks } = data('npcs')
const activities = [...neighborhoodActivities, ...streetWalks]

test('every resident and extra desktop route has its own voice, separate from story characters', () => {
  assert.equal(Object.keys(NEIGHBOR_VOICES).length, activities.length)
  const named = [...data('regulars').people, ...data('street-stories').characters]
  const names = new Set(named.map(p => p.name.toLowerCase()))
  for (const { id } of activities) {
    const voice = neighborVoice(id)
    assert.equal(voice?.id, id)
    assert.ok(voice.name.trim() && voice.role.trim())
    const name = voice.name.toLowerCase()
    assert.ok(!names.has(name), `duplicate name for ${id}`)
    names.add(name)
  }
  for (const id of [null, undefined, 'constructor', 'bodega-cat', 'otis']) {
    assert.equal(neighborVoice(id), null)
  }
})

test('both answers have distinct replies and callbacks, and street reactions fit short captions', () => {
  const seen = new Set()
  function check(id, line, max = 94) {
    assert.ok(line && line.trim() === line && line.length <= max, `${id} / ${line}`)
    assert.ok(!seen.has(line), `repeated dialogue for ${id} / ${line}`)
    seen.add(line)
  }
  for (const { id } of activities) {
    const person = neighborVoice(id)
    for (const cue of ['day', 'night', 'heat', 'horn', 'bump']) check(id, person[cue])
    assert.equal(person.choices.length, 2)
    for (const choice of person.choices) {
      check(id, choice.label, 33)
      check(id, choice.reply)
      check(id, choice.again)
    }
  }
})
