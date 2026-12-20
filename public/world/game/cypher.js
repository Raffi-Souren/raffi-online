import { audioHeardTime, audioTime, playSfx, requestMusicFocus, startTrack, stopTrack } from '../engine/audio.js'
import { INSTRUMENTS } from './set-time-song.js'
import { ROUNDS, PARTS, flipPad, cypherBar, cypherStep } from './cypher-core.js'

const kit = {
  ...INSTRUMENTS,
  sub: { layers: [
    { type: 'sine', pitchEnv: 1.35, gain: 1.65, decay: .85 },
    // Upper harmonics keep the riff audible on phone speakers.
    { type: 'sawtooth', gain: .42, decay: .44, lpf: 650 },
  ] },
}
let jam = null

function startLoop() {
  const { round } = jam
  const now = audioTime()
  const spec = {
    bpm: round.bpm, firstBar: 0, lastBar: Infinity, instruments: kit,
    // The scheduler reads the latest edit on each new bar. Avoid restarting
    // the groove on every tap, especially when entering a run of notes.
    events: bar => cypherBar(round, jam.loop, bar),
  }
  jam.audio = now !== null && startTrack(spec, now + .09)
  jam.origin = (jam.audio ? now : performance.now() / 1000) + .09
  jam.frame.beat = 0
  jam.step = -1
}

function loadRound(index) {
  jam.index = index
  jam.round = ROUNDS[index]
  jam.loop = jam.round.loop
  jam.reply = false
  jam.title.textContent = 'Cypher  ' + (index + 1) + ' / ' + ROUNDS.length + '  ·  ' + jam.round.bpm + ' BPM'
  startLoop()
  refresh()
}

function refresh() {
  const { root, round, reply, loop } = jam
  root.dataset.mode = reply ? 'reply' : 'edit'
  const marks = round.judge(loop)
  const hits = marks.filter(Boolean).length
  jam.won = hits === marks.length
  jam.frame.energy = .28 + hits * .18
  jam.frame.cheer = reply && jam.won
  jam.speaker.textContent = reply ? (jam.won ? 'You  ·  Round won' : 'Dot  ·  Run it back') : 'Dot  ·  The call'
  if (!reply) {
    jam.verse.textContent = round.call
    jam.instructions.textContent = 'Flip Dot’s beat to match all three cues. Edits play next bar.'
  } else if (jam.won) {
    jam.verse.textContent = round.reply
    jam.instructions.textContent = jam.index + 1 === ROUNDS.length
      ? 'Three rounds in the bag. The floor is yours.' : 'Keep this beat or take the next call.'
  } else {
    jam.verse.textContent = 'I hear ' + hits + ' out of 3. Give the other pads a turn.'
    jam.instructions.textContent = 'Match all three cues to take the round.'
  }
  jam.checks.forEach((check, i) => {
    check.textContent = (marks[i] ? '✓ ' : '○ ') + round.cues[i]
    check.classList.toggle('met', marks[i])
  })
  jam.pads.forEach((pad, i) => {
    pad.setAttribute('aria-pressed', String(Boolean(loop[i >> 3] & (1 << (i % 8)))))
  })
  jam.reset.textContent = reply && jam.won ? 'Keep editing' : 'Reset'
  jam.drop.textContent = !reply ? 'Drop my beat' : !jam.won ? 'Try again' :
    jam.index + 1 === ROUNDS.length ? 'Play again' : 'Next round'
  jam.drop.disabled = !reply && loop.every((row, i) => row === round.loop[i])
}

function drop() {
  if (jam.reply && jam.won) return loadRound((jam.index + 1) % ROUNDS.length)
  jam.reply = !jam.reply
  if (jam.reply) {
    startLoop()
    if (jam.won) playSfx('crowd-cheer', { gain: .55 })
  }
  refresh()
}

function toggle(row, step) {
  jam.reply = false
  jam.loop = flipPad(jam.loop, row, step)
  refresh()
}

function leave() {
  const back = jam.back
  closeCypher()
  back()
}

function onKey(event) {
  if (event.altKey || event.metaKey || event.ctrlKey) return
  event.stopImmediatePropagation()
  const { pads, root } = jam
  const i = pads.indexOf(event.target)
  if (event.key === 'Escape') {
    event.preventDefault()
    if (!event.repeat) leave()
  } else if (event.key === 'Tab') {
    const buttons = [...root.querySelectorAll('button:enabled')]
    const position = buttons.indexOf(event.target)
    if (event.shiftKey ? position <= 0 : position === buttons.length - 1) {
      event.preventDefault()
      buttons[event.shiftKey ? buttons.length - 1 : 0].focus()
    }
  } else if (i >= 0 && event.key.startsWith('Arrow')) {
    const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -8, ArrowDown: 8 }[event.key]
    event.preventDefault()
    pads[(i + delta + pads.length) % pads.length].focus()
  }
}

export function openCypher(onLeave) {
  if (jam) return false
  requestMusicFocus()
  const root = document.createElement('section')
  root.id = 'cypher'
  root.setAttribute('role', 'dialog')
  root.setAttribute('aria-modal', 'true')
  root.setAttribute('aria-label', 'Cypher beat battle')
  root.innerHTML = `
    <header><strong></strong><button id="cy-exit">Back to sets</button></header>
    <div class="cy-console">
      <div class="cy-line" aria-live="polite"><b></b><p></p></div>
      <p class="cy-help"></p>
      <div class="cy-cues" aria-live="polite"><span></span><span></span><span></span></div>
      <div id="cy-grid"><span></span></div>
      <footer><button id="cy-reset"></button><button id="cy-drop"></button></footer>
    </div>`
  const get = selector => root.querySelector(selector)
  const grid = get('#cy-grid')
  const steps = [], pads = []
  for (let i = 0; i < 8; i++) {
    const number = document.createElement('span')
    number.textContent = String(i + 1)
    steps.push(number)
    grid.append(number)
  }
  for (const [row, part] of PARTS.entries()) {
    const label = document.createElement('b')
    label.textContent = part
    grid.append(label)
    for (let step = 0; step < 8; step++) {
      const pad = document.createElement('button')
      pad.dataset.row = row
      pad.dataset.step = step
      pad.setAttribute('aria-label', part + ' ' + (step + 1))
      pad.addEventListener('click', () => toggle(row, step))
      pads.push(pad)
      grid.append(pad)
    }
  }
  jam = {
    root, pads, steps, back: onLeave, frame: {}, title: get('strong'), speaker: get('.cy-line b'),
    verse: get('.cy-line p'), instructions: get('.cy-help'), checks: [...root.querySelectorAll('.cy-cues span')],
    reset: get('#cy-reset'), drop: get('#cy-drop'),
  }
  get('#cy-exit').addEventListener('click', leave)
  jam.reset.addEventListener('click', () => {
    if (!jam.reply || !jam.won) return loadRound(jam.index)
    jam.reply = false
    refresh()
  })
  jam.drop.addEventListener('click', drop)
  document.body.append(root)
  window.addEventListener('keydown', onKey, true)
  document.addEventListener('visibilitychange', onVisibility)
  loadRound(0)
  pads[0].focus({ preventScroll: true })
  return true
}

function onVisibility() {
  if (document.hidden) stopTrack(.05)
  else startLoop()
}

export function cypherFrame() {
  return jam?.frame ?? null
}

export function updateCypher() {
  if (!jam || document.hidden) return
  // A phone may unlock the audio context only after the first pad press.
  if (!jam.audio && audioTime() !== null) startLoop()
  const time = jam.audio ? audioHeardTime() : performance.now() / 1000
  if (time === null) return
  const beat = (time - jam.origin) * jam.round.bpm / 60
  jam.frame.beat = Math.max(0, beat)
  jam.frame.cheer = jam.reply && jam.won && beat < 8
  const step = cypherStep(beat)
  if (jam.step === step) return
  jam.step = step
  jam.steps.forEach((el, i) => el.classList.toggle('lit', step === i))
  jam.pads.forEach((el, i) => el.classList.toggle('lit', step === i % 8))
}

export function closeCypher() {
  if (!jam) return
  window.removeEventListener('keydown', onKey, true)
  document.removeEventListener('visibilitychange', onVisibility)
  jam.root.remove()
  stopTrack(.15)
  jam = null
}
