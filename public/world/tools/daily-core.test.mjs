import assert from 'node:assert/strict'
import test from 'node:test'
import { dailyEdition, dailyHeadlines, dailyScores, standBoard, wrapLines } from '../game/daily-core.js'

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

const match = (at, opponent, us, them, result = 'W') => ({
  at, home: true, us: { score: us }, them: { name: opponent, score: them }, result,
})

test('the stand pairs the first readable headline with a live score, including a scoreless draw', () => {
  const paper = { stories: [story('music', ''), story('nyc', 'Late ferry added'), story('tech', 'Second lead')] }
  const sports = { teams: [
    { name: 'Knicks', last: match(30, 'Bucks', '95', '81') },
    { name: 'USA', live: match(20, 'Canada', null, null, null) },
    { name: 'Inter', live: match(20, 'Roma', '0', '0', null) },
  ] }
  assert.deepEqual(standBoard(paper, sports), { headline: 'Late ferry added', score: 'Inter 0–0 vs Roma · LIVE' })
})

test('the latest completed score wins across teams regardless of team order', () => {
  const sports = { teams: [
    { name: 'Mets', last: match(10, 'Braves', '4', '2') },
    { name: 'Knicks', last: match(30, 'Bucks', '95', '81') },
    { name: 'Jets', last: match(25, 'Bills', '10', '7') },
    { name: 'Inter', last: match(40, 'Roma', '0', '0', null) },
    { name: 'USA', next: match(50, 'Canada', null, null, null) },
    null,
  ] }
  assert.deepEqual(standBoard(null, sports), { headline: '', score: 'Knicks 95–81 vs Bucks · Final' })
})

test('the board can use either feed by itself and leaves an empty feed blank', () => {
  assert.deepEqual(standBoard({ stories: [story('music', 'An encore in Brooklyn')] }, { teams: 'offline' }),
    { headline: 'An encore in Brooklyn', score: '' })
  assert.deepEqual(standBoard(null, null), { headline: '', score: '' })
})

const width = (limit) => (line) => Array.from(line).length <= limit

test('board lines wrap at words and leave an exact fit alone', () => {
  assert.deepEqual(wrapLines('  News on\n Atlantic Avenue ', width(8), 3), ['News on', 'Atlantic', 'Avenue'])
  assert.deepEqual(wrapLines('Game day', width(8), 1), ['Game day'])
  assert.deepEqual(wrapLines('the docks buzz after dark', width(8), 2), ['the', 'docks…'])
})

test('an oversized word fills multiple lines and the last line reserves space for an ellipsis', () => {
  assert.deepEqual(wrapLines('🗽Brooklyn', width(3), 3), ['🗽Br', 'ook', 'lyn'])
  assert.deepEqual(wrapLines('🗽Brooklyn', width(3), 2), ['🗽Br', 'oo…'])
  assert.deepEqual(wrapLines('Knicks win', width(1), 1), ['…'])
})

test('empty text or a board too small to draw a line produces no lines', () => {
  assert.deepEqual(wrapLines(null, width(8), 2), [])
  assert.deepEqual(wrapLines(' \t ', width(8), 2), [])
  assert.deepEqual(wrapLines('news', width(8), 0), [])
  assert.deepEqual(wrapLines('news', width(0), 2), [])
})
