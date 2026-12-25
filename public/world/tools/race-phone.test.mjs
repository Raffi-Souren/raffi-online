import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as trial from '../game/hicks-core.js'
import * as activities from '../game/side-activities-core.js'

test('the phone race line fits place, gates, the running clock and the next turn into one cue', () => {
  assert.equal(trial.phoneRaceLine('1st · 2/10', 7.95, '↑ Straight 44 m'), '1st · 2/10 · 0:07 · Straight 44 m')
  assert.equal(trial.phoneRaceLine('2nd · 9/10', 64, 'Brake · Right → now'), '2nd · 9/10 · 1:04 · Brake right now')
  assert.equal(trial.phoneRaceLine('vs Mina', 0, 'Gas to go · Gold = NOS'), 'vs Mina · Gas to go · Gold = NOS')
  assert.equal(trial.phoneRaceLine('', 0, 'Gas starts clock · loop either way'), 'Gas to go · loop either way')
  assert.equal(trial.phoneRaceLine('', 65, 'Straighten at mint'), '1:05 · Straighten at mint')
})

test('the East River shortcut tells players where to find races and the boat', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
  const shortcut = html.match(/id="phone-river"[^]*?<\/button>/)?.[0]
  assert.match(shortcut, /East River.*Races.*Boat/i)
})

test('touch players have access to both race commands in Pause', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
  const actions = [...html.matchAll(/data-pause="(race-[^"]+)"/g)].map(match => match[1])
  assert.deepEqual(actions.sort(), ['race-free', 'race-retry'])
})

test('Crib Garage offers one gold action on foot, never a floating button on touch', () => {
  assert.deepEqual(activities.garageAccess(true, true, 'foot'), { shortcut: false, action: true })
  assert.deepEqual(activities.garageAccess(true, true, 'vehicle'), { shortcut: false, action: false })
  for (const mode of ['foot', 'vehicle']) {
    assert.deepEqual(activities.garageAccess(true, false, mode), { shortcut: true, action: false })
    for (const touch of [true, false]) {
      assert.deepEqual(activities.garageAccess(false, touch, mode), { shortcut: false, action: false })
    }
  }
})
