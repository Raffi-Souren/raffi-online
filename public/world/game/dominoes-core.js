/**
 * Otis plays block dominoes. Seven each from a double-six set, no drawing.
 * A pass is public information. The other fourteen tiles stay face down.
 * Only a player's decision advances the game. The table never reads a clock.
 */
import { shuffled } from './dig-core.js'
import { makeSeededRng } from './replay-core.js'

const tiles = []
for (let a = 0; a <= 6; a++) for (let b = a; b <= 6; b++) tiles.push([a, b])

export function dealDominoes(seed, games = 0) {
  const deck = shuffled(tiles, makeSeededRng(seed)).slice(0, 14).map(tile => [...tile])
  return {
    you: deck.slice(0, 7), otis: deck.slice(7), line: [],
    turn: games % 2 ? 'otis' : 'you', last: null, winner: null, missing: [],
  }
}

export const pips = (hand) => hand.reduce((sum, [a, b]) => sum + a + b, 0)

/** Return each legal placement with its faces already oriented along the line. */
export function placements(hand, line) {
  const moves = []
  hand.forEach(([a, b], index) => {
    if (!line.length) {
      moves.push({ index, end: 'lead', tile: [a, b] })
      return
    }
    const left = line[0][0], right = line.at(-1)[1]
    if (a === left || b === left) moves.push({ index, end: 'left', tile: a === left ? [b, a] : [a, b] })
    if (a === right || b === right) moves.push({ index, end: 'right', tile: b === right ? [b, a] : [a, b] })
  })
  return moves
}

/** A null move knocks on the table. An invalid move leaves the turn intact. */
export function playDomino(game, who, move) {
  if (game.winner || game.turn !== who) return game
  const hand = game[who], moves = placements(hand, game.line)
  const turn = who === 'you' ? 'otis' : 'you'
  if (move === null) {
    if (moves.length) return game
    const next = { ...game, turn, last: { who, end: 'pass' } }
    if (game.last?.end === 'pass') {
      const diff = pips(game.you) - pips(game.otis)
      next.winner = diff === 0 ? 'tie' : diff < 0 ? 'you' : 'otis'
    } else if (who === 'you') {
      // Without a draw pile a suit that was missing stays missing.
      next.missing = [...new Set([...game.missing, game.line[0][0], game.line.at(-1)[1]])]
    }
    return next
  }
  const chosen = moves.find(({ index, end }) => index === move?.index && end === move?.end)
  if (!chosen) return game
  const { end, tile, index } = chosen
  const line = end === 'left' ? [tile, ...game.line] : [...game.line, tile]
  return {
    ...game, line, turn, [who]: hand.filter((_, i) => i !== index),
    last: { who, end, tile }, winner: hand.length === 1 ? who : null,
  }
}

/** Otis spends heavy tiles, keeps a reply in his hand, and remembers a knock.
 * He sees only his rack, the line, and the suits you've passed on. */
export function otisMove({ otis, line, missing }) {
  let best = null, score = -Infinity
  for (const move of placements(otis, line)) {
    const [a, b] = move.tile
    const left = move.end === 'right' ? line[0][0] : a
    const right = move.end === 'left' ? line.at(-1)[1] : b
    const replies = otis.filter((tile, i) => i !== move.index && (tile.includes(left) || tile.includes(right))).length
    const knocks = missing.includes(left) && missing.includes(right)
    const value = a + b + (a === b ? 3 : 0) + replies * 2 + (knocks && replies ? 20 : 0)
    if (value > score) { best = move; score = value }
  }
  return best
}
