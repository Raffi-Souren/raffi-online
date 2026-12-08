import assert from 'node:assert/strict'
import test from 'node:test'
import { dailyEdition, dailyHeadlines, dailyScores } from '../game/daily-core.js'

const story = (lane, title, extra = {}) => ({ id: title, lane, title, summary: '', url: 'https://example.com/' + title, source: 'Wire', publishedAt: 1, ...extra })

test('the phone leads with one story per section, then fills in the paper’s order', () => {
  const paper = { stories: [story('music', 'm1'), story('music', 'm2'), story('world', 'w1'), story('world', 'w2'), story('nyc', 'n1')] }
  assert.deepEqual(dailyHeadlines(paper, 4).map((entry) => entry.title), ['m1', 'w1', 'n1', 'm2'])
  assert.equal(dailyHeadlines(paper, 4)[0].detail, 'MUSIC · Wire')
  assert.equal(dailyHeadlines(paper).length, 5)
})

test('stories without a title or an https link never reach the phone', () => {
  const paper = { stories: [story('music', ''), story('world', 'x', { url: 'javascript:alert(1)' }), story('nyc', 'ok'), null] }
  assert.deepEqual(dailyHeadlines(paper).map((entry) => entry.title), ['ok'])
  assert.deepEqual(dailyHeadlines(null), [])
  assert.deepEqual(dailyHeadlines({ stories: 'no' }), [])
})

test('the edition line reads like the masthead', () => {
  assert.equal(dailyEdition({ edition: { dateLabel: 'Saturday, December 5', slot: '8PM' } }), 'Saturday, December 5 · 8PM edition')
  assert.equal(dailyEdition(null), '')
})

test('a game on now comes first with its score; the rest show last and next', () => {
  const game = (extra) => ({ home: true, us: { name: 'Knicks', score: '103' }, them: { name: 'Bucks', score: '114' }, status: 'Final', result: 'L', ...extra })
  const sports = { teams: [
    { name: 'Knicks', live: null, last: game({ home: false }), next: game({ them: { name: 'Wizards', score: null }, us: { name: 'Knicks', score: null } }) },
    { name: 'Inter', live: game({ us: { name: 'Inter', score: '2' }, them: { name: 'Roma', score: '1' }, status: "67'" }), last: null, next: null },
    { name: 'Armenia', live: null, last: null, next: null },
    { name: '' },
  ] }
  assert.deepEqual(dailyScores(sports), [
    { label: 'Inter · LIVE', detail: "2–1 · vs Roma · 67'", live: true },
    { label: 'Knicks', detail: 'Lost 103–114 at Bucks · next vs Wizards', live: false },
    { label: 'Armenia', detail: 'Nothing scheduled yet', live: false },
  ])
  assert.deepEqual(dailyScores(undefined), [])
})
