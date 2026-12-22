/** Block dominoes at Otis's table, through the back door of B-Side Records. */
import { hashSeed, state } from '../engine/state.js'
import { hitLoop } from '../engine/audio.js'
import { neighborsFree } from './bedford-neighbors-core.js'
import { dealDominoes, otisMove, pips, placements, playDomino } from './dominoes-core.js'
import { gigSnapshot } from './gigs.js'
import { openPanel, panelButton, panelOpen } from './panel.js'
import { registerActivity, regularMemory, scoreRegular, talkToRegular } from './regulars.js'

const ready = () => !panelOpen() && neighborsFree(state, gigSnapshot())

export function initDominoes() {
  registerActivity('dominoes', openTable, ready)
}

// The edge hits the wood just before the face. Use the player's existing mix.
const wood = {
  tile: { layers: [
    { type: 'noise', bpf: 3100, q: 1.8, gain: .16, decay: .024 },
    { type: 'triangle', hz: 890, pitchEnv: 1.3, gain: .14, decay: .038 },
    { type: 'sine', hz: 194, gain: .23, decay: .075, delay: .011 },
  ] },
  knock: { layers: [0, .13].map(delay => ({ type: 'triangle', hz: 123, pitchEnv: 1.6, gain: .28, decay: .07, delay })) },
}

const patterns = ['', '4', '08', '048', '0268', '02468', '023568']
function half(value, offset) {
  return [...patterns[value]].map(p => `<circle cx="${offset + 9 + p % 3 * 10}" cy="${9 + Math.floor(p / 3) * 10}" r="3.7" fill="${value === 6 ? '#ae3928' : '#202832'}"/>`).join('')
}

function tile([a, b], fresh = false) {
  return `<rect x="0" y="3" width="78" height="38" rx="5" fill="#927751"/>
    <rect width="78" height="38" rx="5" fill="${fresh ? '#ffcb68' : '#fff2d5'}"/>
    <path d="M39 3V35" stroke="#b9a37d"/><circle cx="39" cy="19" r="2.3" fill="#946535"/>
    ${half(a, 0)}${half(b, 40)}`
}

const face = (pair) => `<svg viewBox="0 0 78 42" aria-hidden="true">${tile(pair)}</svg>`
const numbers = (pair) => pair.join('–')

// Up to thirteen tiles in play. Bend the line twice to keep both open ends
// facing out, even in portrait. No scrolling or shrinking the player's hand.
function board({ line, last }) {
  if (!line.length) return `<div class="bones-rules"><strong>Seven tiles each</strong>
    <span>Match either end. First one out wins.</span>
    <span>Both pass? Fewest dots left wins.</span></div>`
  const folded = line.length > 6
  const cols = folded ? Math.ceil(line.length / 3) : line.length
  const first = folded ? line.length - 2 * cols : cols
  const x0 = 350 - (cols - 1) * 43
  const x1 = 700 - x0
  const label = (x, y, value) => `<circle cx="${x}" cy="${y}" r="21" fill="#112926" stroke="#eec983" stroke-width="2"/>
    <text x="${x}" y="${y + 11}" fill="#fff1ca" font-size="32" font-weight="800" text-anchor="middle">${value}</text>`
  const pieces = line.map((pair, i) => {
    const middle = i >= first && i < first + cols
    const x = i < first ? x1 - (first - 1 - i) * 86 : middle ? x1 - (i - first) * 86 : x0 + (i - first - cols) * 86
    const y = !folded || middle ? 96 : i < first ? 36 : 156
    const fresh = last.tile === pair
    return `<g transform="translate(${x - 39} ${y - 19})"><g class="${fresh ? 'bones-slap' : ''}">${tile(middle ? [pair[1], pair[0]] : pair, fresh)}</g></g>`
  }).join('')
  const bends = folded ? `<path d="M${x1 + 39} 36a30 30 0 0 1 0 60M${x0 - 39} 96a30 30 0 0 0 0 60" fill="none" stroke="#e2c489" stroke-width="5"/>` : ''
  return `<svg class="bones-line" viewBox="0 0 700 192" role="img" aria-label="Table, left to right: ${line.map(numbers).join(', ')}">
    ${bends}${pieces}${label(x1 - (first - 1) * 86 - 69, folded ? 36 : 96, line[0][0])}
    ${label(x1 + 69, folded ? 156 : 96, line.at(-1)[1])}</svg>`
}

function openTable() {
  if (!ready()) return
  let game, selected, wait
  const panel = openPanel({
    id: 'dominoes', place: 'B-SIDE · THE YARD', title: 'Block dominoes',
    onKey(event, down) {
      if (!event.key.startsWith('Arrow')) return false
      if (down) focusNext(event.key === 'ArrowRight' || event.key === 'ArrowDown')
      return true
    },
    onPad(name, down) {
      if (!['left', 'right', 'up', 'down'].includes(name)) return false
      if (down) focusNext(name === 'right' || name === 'down')
      return true
    },
    update(dt) {
      // The delay is for reading the last play. It has no effect on the move.
      if (game.winner || game.turn !== 'otis') return
      wait -= Math.min(.1, dt)
      if (wait <= 0) takeTurn('otis', otisMove(game))
    },
  })
  const table = panel.stage
  const focus = button => button?.focus({ preventScroll: true })
  function focusNext(forward) {
    const buttons = [...panel.root.querySelectorAll('button:not(:disabled)')].filter(button => button.getClientRects().length)
    const from = buttons.indexOf(document.activeElement)
    focus(buttons[(from + (forward ? 1 : -1) + buttons.length) % buttons.length])
  }

  function deal() {
    const games = regularMemory('otis').score.games || 0
    game = dealDominoes(hashSeed(state.seed + ':otis:' + games), games)
    render()
  }

  function takeTurn(who, move) {
    const next = playDomino(game, who, move)
    if (next === game) return
    game = next
    hitLoop({ part: move ? 'tile' : 'knock', rate: who === 'otis' ? .89 : 1.08 }, wood)
    if (game.winner) {
      scoreRegular('otis', 'games')
      if (game.winner === 'you') scoreRegular('otis', 'wins')
      if (game.winner === 'tie') scoreRegular('otis', 'ties')
    }
    render()
  }

  function render() {
    const { you, otis, turn, winner, last, line } = game
    const playing = !winner && turn === 'you'
    const moves = playing ? placements(you, line) : []
    selected = moves[0]?.index
    wait = .78
    const { games = 0, wins = 0, ties = 0 } = regularMemory('otis').score
    const record = `You ${wins} · Otis ${games - wins - ties}${ties ? ' · Ties ' + ties : ''}`
    const blocked = winner && last.end === 'pass'
    const action = winner ? (winner === 'you' ? 'You win' : winner === 'otis' ? 'Otis wins' : 'Dead even')
      : playing ? 'Your turn' : 'Otis plays'
    const report = winner ? (blocked ? `Blocked · You ${pips(you)}, Otis ${pips(otis)}` : 'Last tile down')
      : last?.end === 'pass' ? (last.who === 'you' ? 'You passed' : 'Otis passed')
      : last ? (last.who === 'you' ? 'You' : 'Otis') + ' played ' + numbers(last.tile)
      : 'Opening tile'
    table.innerHTML = `<div class="bones-score"><span>${record}</span></div>
      <div class="bones-other"><b>Otis · ${winner ? pips(otis) + ' dots' : otis.length}</b>
        <div>${winner ? otis.map(face).join('') : '<i></i>'.repeat(otis.length)}</div>
      </div>
      <div class="bones-board">${board(game)}</div>
      <div class="bones-result" role="status" tabindex="-1"><strong>${action}</strong><span>${report}</span></div>
      <div class="bones-hand" role="group" aria-label="Your tiles"></div>
      <b class="bones-count">Your rack · ${pips(you)} dots</b>`
    const talk = panelButton({ id: 'dominoes-talk', label: 'Talk to Otis', onPress() { panel.close(); talkToRegular('otis') } })
    table.querySelector('.bones-score').append(talk)
    const rack = table.querySelector('.bones-hand')
    you.forEach((pair, i) => {
      const button = panelButton({
        id: 'dominoes-tile-' + i, label: 'Tile ' + numbers(pair), html: face(pair),
        disabled: !moves.some(m => m.index === i), pressed: false,
        onPress(event) {
          selected = i
          choose()
          if (event.type === 'click') focus(panel.root.querySelector('.panel-buttons .primary'))
        },
      })
      rack.append(button)
    })
    if (winner) {
      const words = winner === 'tie' ? 'That’s a split. Nobody tells Bea.'
        : winner === 'otis' ? 'I play drums. Counting’s half the job.'
        : wins === 1 ? 'First one’s yours. Leave those tiles where I can see them.'
        : `That’s ${wins} you’ve taken off me. You been practicing?`
      panel.say('Otis · “' + words + '”')
      const buttons = panel.buttons([{ id: 'dominoes-again', label: 'Deal again', primary: true, onPress: deal }])
      focus(buttons['dominoes-again'])
    } else if (!playing) {
      panel.buttons([])
      // A second controller press during the reply must not hit Step back.
      focus(table.querySelector('.bones-result'))
      const words = !last ? 'My lead this time.'
        : last.end === 'pass' ? 'I’ll remember that knock.'
        : you.length === 1 ? 'One left. What are you holding?'
        : last.tile[0] === last.tile[1] ? 'Double on the table. I hear you.'
        : line[0][0] === line.at(-1)[1] ? 'Same at both ends. Tricky.'
        : ['Let me count.', 'Hear that? Right on the snare.', 'Give me a second here.'][you.length % 3]
      panel.say('Otis · “' + words + '”')
    } else if (!moves.length) {
      panel.say(last?.end === 'pass' ? 'Both stuck. Knock to count the dots.' : 'No match. Knock to pass this turn.')
      const buttons = panel.buttons([{ id: 'dominoes-pass', label: 'Knock · pass', primary: true, onPress: () => takeTurn('you', null) }])
      focus(buttons['dominoes-pass'])
    } else {
      choose()
      focus(rack.children[selected])
    }

    function choose() {
      Array.from(rack.children).forEach((button, i) => button.setAttribute('aria-pressed', String(i === selected)))
      const allowed = moves.filter(m => m.index === selected)
      const pair = numbers(you[selected])
      const ends = line.length ? [['left', line[0][0]], ['right', line.at(-1)[1]]] : [['lead', pair]]
      const choice = allowed.length === 2 && ends[0][1] !== ends[1][1]
      panel.say(!line.length ? 'Choose any tile, then lead. Heavy tiles cost more if you get stuck.'
        : choice ? `${pair} fits both ends. Which number do you want to leave open?`
        : last?.end === 'pass' ? 'Otis passed. He has neither number. Keep him out.'
        : 'Choose a bright tile, then play it on a matching end.')
      panel.buttons(ends.map(([end, value]) => {
        const move = allowed.find(m => m.end === end)
        return {
          id: 'dominoes-' + end, label: `${end === 'lead' ? 'Lead' : end === 'left' ? 'Left' : 'Right'} · ${value}`,
          primary: !!move, disabled: !move, onPress() { if (game.line === line && move) takeTurn('you', move) },
        }
      }))
    }
  }
  deal()
}
