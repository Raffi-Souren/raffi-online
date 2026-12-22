import assert from 'node:assert/strict'
import test from 'node:test'
import { dealDominoes, otisMove, pips, placements, playDomino } from '../game/dominoes-core.js'

const running = (you, otis, line = [[2, 4]]) => ({
  ...dealDominoes(1), you, otis, line, last: { who: 'otis', end: 'lead', tile: line[0] },
})

test('Otis deals seven unique double-six tiles each, alternates leads and repeats the same seed', () => {
  const game = dealDominoes(423)
  assert.deepEqual(game, dealDominoes(423))
  assert.notDeepEqual(game.you, dealDominoes(424).you)
  assert.equal(game.turn, 'you')
  assert.equal(dealDominoes(424, 1).turn, 'otis')
  assert.equal(dealDominoes(425, 2).turn, 'you')
  assert.equal(game.you.length, 7)
  assert.equal(game.otis.length, 7)
  assert.equal(placements(game.you, []).length, 7)
  const all = [...game.you, ...game.otis]
  assert.equal(new Set(all.map(String)).size, 14)
  assert.ok(all.every(([a, b]) => a >= 0 && a <= b && b <= 6))
  assert.equal(pips([[0, 0], [0, 4], [6, 6]]), 16)
})

test('a tile can fit either end. Choosing a side changes the numbers Otis can play', () => {
  const game = running([[2, 4], [4, 4], [5, 6]], [[0, 2]], [[2, 1], [1, 4]])
  const original = structuredClone(game)
  assert.deepEqual(placements(game.you, game.line), [
    { index: 0, end: 'left', tile: [4, 2] },
    { index: 0, end: 'right', tile: [4, 2] },
    { index: 1, end: 'right', tile: [4, 4] },
  ])
  const left = playDomino(game, 'you', { index: 0, end: 'left' })
  const right = playDomino(game, 'you', { index: 0, end: 'right' })
  assert.equal(otisMove(left), null, 'a pair of fours makes him knock')
  assert.deepEqual(otisMove(right).tile, [0, 2])
  assert.deepEqual(game, original)
  assert.equal(left.turn, 'otis')
  assert.equal(left.you.length, 2)
})

test('no out-of-turn play, invented tile, bad end, or passing with a legal match', () => {
  const game = running([[0, 2]], [[1, 3]])
  assert.equal(playDomino(game, 'you', null), game)
  assert.equal(playDomino(game, 'otis', null), game)
  for (const move of [undefined, {}, { index: 0, end: 'right' }, { index: 1, end: 'left' }]) {
    assert.equal(playDomino(game, 'you', move), game)
  }
  const won = playDomino(game, 'you', { index: 0, end: 'left', tile: [6, 6] })
  assert.equal(won.winner, 'you')
  assert.deepEqual(won.line[0], [0, 2], 'the rack decides the tile')
  assert.equal(playDomino(won, 'otis', null), won, 'no second result')
})

test('a block takes two consecutive knocks. Lowest remaining pips wins, including a blank', () => {
  for (const [yours, expected] of [[[0, 0], 'you'], [[1, 5], 'tie'], [[5, 6], 'otis']]) {
    const first = playDomino(running([yours], [[0, 6]]), 'you', null)
    assert.equal(first.winner, null)
    assert.deepEqual(first.missing, [2, 4])
    assert.equal(playDomino(first, 'otis', null).winner, expected)
  }
  const one = playDomino(running([[0, 0]], [[2, 3], [4, 5]]), 'you', null)
  const two = playDomino(one, 'otis', { index: 0, end: 'left' })
  assert.equal(playDomino(two, 'you', null).winner, null, 'a tile between knocks resets the block')
})

test('Otis remembers a public pass without looking in the other hand', () => {
  const game = playDomino(running([[1, 5]], [[2, 6], [2, 2], [1, 4]]), 'you', null)
  const choice = otisMove(game)
  assert.deepEqual(choice.tile, [2, 2], 'Otis can force another knock, then play again')
  assert.deepEqual(otisMove({ ...game, you: [[0, 6], [6, 6]] }), choice)
  assert.deepEqual(otisMove({ otis: game.otis, missing: game.missing, line: game.line }), choice)
})

test('full hands remain connected and conserve every dealt tile, with no stall or clock dependency', () => {
  const results = new Set()
  for (let seed = 1; seed <= 256; seed++) {
    let g = dealDominoes(seed, seed)
    const dealt = [...g.you, ...g.otis].map(String).sort()
    for (let n = 0; !g.winner && n < 28; n++) {
      const move = g.turn === 'otis' ? otisMove(g) : placements(g.you, g.line)[0] || null
      const next = playDomino(g, g.turn, move)
      assert.notEqual(next, g)
      assert.ok(next.line.every(([a], i) => !i || a === next.line[i - 1][1]))
      g = next
    }
    assert.ok(g.winner, 'finished seed ' + seed)
    const played = g.line.map(([a, b]) => a <= b ? [a, b] : [b, a])
    assert.deepEqual([...g.you, ...g.otis, ...played].map(String).sort(), dealt)
    results.add(g.winner)
  }
  assert.deepEqual(results, new Set(['you', 'otis', 'tie']))
})
