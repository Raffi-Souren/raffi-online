/** Bea's counter and the listening booth share one sampler. Stay on the
 * panel's clock so a cut can never use up mission time or restart the band. */
import { hitLoop, loopBeat, setLoopPart } from '../engine/audio.js'
import { CUT_DRUMS, CUT_KEY, cutLoop, cutStep, LOOP, partLoop, readCut } from './dig-core.js'
import { panelButton } from './panel.js'
import { el } from './dig-kit.js'

const letters = 'ABCD'
const names = ['Kick', 'Snare', 'Hats']
const hint = 'Tap a bass letter to swap a slice. Pick a drum, then tap its beats.'

function savedCut() {
  try { return localStorage.getItem(CUT_KEY) } catch { return null }
}

// A miniature envelope for each of Ray's four slices, drawn from the actual attacks.
function shape(notes) {
  const bars = []
  for (let i = 0; i < 24; i++) {
    const gain = Math.max(0, ...notes.map(e => {
      const age = i / 24 - e.beat % 1
      return age < 0 ? 0 : e.gain * Math.exp(-age * 6)
    }))
    const half = 1 + Math.round(gain * 12)
    bars.push('M' + (i * 3 + 1) + ' ' + (14 - half) + 'v' + (half * 2))
  }
  return '<svg aria-hidden="true" viewBox="0 0 72 28" preserveAspectRatio="none"><path stroke="currentColor" stroke-width="2" d="' + bars.join('') + '"/></svg>'
}

export function beatDesk(panel, desk, instruments, finish) {
  const label = panel.root.getAttribute('aria-label')
  const title = panel.root.querySelector('h2').textContent
  let editor = null
  let tick = null
  let message = ''
  const entrance = () => panel.buttons([
    ...(finish ? [finish] : []),
    { id: 'cut-open', label: savedCut() ? 'Play my cut' : 'Cut a beat', onPress: open },
  ])

  function open() {
    const kit = instruments()
    const cut = readCut(savedCut())
    let drum = 'kick'
    let current = -1
    const bass = partLoop(0)
    const slices = [...letters].map((_, n) => bass.filter(e => Math.floor(e.beat) === n))
    const shapes = slices.map(shape)
    message = panel.root.querySelector('.panel-say').textContent
    desk.hidden = true
    panel.title('Cut a beat')
    panel.root.setAttribute('aria-label', 'B-Side Records · Cut a beat')
    panel.say(hint)
    editor = el('div', 'beat-desk')
    const caption = el('div', 'cut-label', '<b>RAY’S BASS</b><span>OTIS · ' + LOOP.bpm + ' BPM</span>')
    const row = el('div', 'cut-slices')
    const bank = el('div', 'cut-bank')
    const grid = el('div', 'cut-grid')
    editor.append(caption, row, bank, grid)
    panel.stage.append(editor)
    const play = part => setLoopPart(part, cutLoop(cut, part), { instruments: kit })
    const chops = cut.bass.map((_, i) => panelButton({
      id: 'cut-bass-' + i,
      onPress() {
        cut.bass[i] = (cut.bass[i] + 1) % 4
        hitLoop(slices[cut.bass[i]][0], kit)
        play(0)
        paintChop(i)
        changed()
      },
    }))
    function paintChop(i) {
      const source = cut.bass[i]
      chops[i].innerHTML = '<b>' + letters[source] + '</b>' + shapes[source]
      chops[i].setAttribute('aria-label', 'Bass beat ' + (i + 1) + ', slice ' + letters[source] + '. Change slice')
    }
    const tracks = CUT_DRUMS.map((key, i) => panelButton({
      id: 'cut-' + key, label: names[i], pressed: false,
      html: '<b>' + names[i] + '</b><span aria-hidden="true">' + '<i></i>'.repeat(8) + '</span>',
      onPress() { drum = key; paintGrid() },
    }))
    const pads = Array.from({ length: 8 }, (_, i) => panelButton({
      id: 'cut-step-' + i, html: '<b>' + (i % 2 ? '&amp;' : i / 2 + 1) + '</b><i></i>', pressed: false,
      onPress() {
        const on = cut[drum][i] === '0'
        cut[drum] = cut[drum].slice(0, i) + (on ? '1' : '0') + cut[drum].slice(i + 1)
        if (on) hitLoop({ part: drum, gain: 0.75 }, kit)
        play(2)
        paintGrid()
        changed()
      },
    }))
    function paintGrid() {
      grid.dataset.voice = drum
      tracks.forEach((button, i) => {
        const key = CUT_DRUMS[i]
        button.setAttribute('aria-pressed', String(key === drum))
        button.querySelectorAll('i').forEach((led, j) => led.classList.toggle('lit', cut[key][j] === '1'))
      })
      pads.forEach((pad, i) => {
        pad.setAttribute('aria-label', names[CUT_DRUMS.indexOf(drum)] + ' step ' + (i + 1))
        pad.setAttribute('aria-pressed', String(cut[drum][i] === '1'))
      })
    }
    row.append(...chops)
    bank.append(...tracks)
    grid.append(...pads)
    chops.forEach((_, i) => paintChop(i))
    paintGrid()
    play(0)
    play(2)
    tick = beat => {
      const step = cutStep(beat)
      if (step === current) return
      current = step
      chops.forEach((button, i) => button.classList.toggle('playing', i === Math.floor(step / 2)))
      pads.forEach((button, i) => button.classList.toggle('playing', i === step))
    }
    tick(loopBeat())
    function changed() {
      save.textContent = 'Save cut'
      panel.say(hint)
    }
    function press() {
      try { localStorage.setItem(CUT_KEY, JSON.stringify(cut)) } catch {
        panel.say('Storage is full or blocked. You can still play this cut here.')
        return
      }
      save.textContent = 'Saved ✓'
      panel.say('Saved on this device. Tap “Play my cut” in the booth to hear it again.')
    }
    const save = panel.buttons([
      { id: 'cut-back', label: finish ? 'Back to mix' : 'Back to booth', onPress: back },
      { id: 'cut-save', label: 'Save cut', primary: true, onPress: press },
    ])['cut-save']
    chops[0].focus({ preventScroll: true })
    function back() {
      tick = null
      editor.remove()
      editor = null
      for (const i of [0, 2]) setLoopPart(i, partLoop(i), { instruments: kit })
      desk.hidden = false
      panel.title(title)
      panel.root.setAttribute('aria-label', label)
      panel.say(message)
      const buttons = entrance()
      buttons[finish?.id || 'cut-open'].focus({ preventScroll: true })
    }
  }

  return {
    entrance,
    update(beat) { tick?.(beat) },
    key(event, down) {
      if (!editor) return false
      const step = /^Digit([1-8])$/.exec(event.code)
      if (!step) return false
      if (down && !event.repeat) editor.querySelector('#cut-step-' + (Number(step[1]) - 1)).click()
      return true
    },
    move(name, down) {
      if (!down || !['left', 'right', 'up', 'down'].includes(name)) return false
      const scope = editor ? '.beat-desk button, .panel-buttons button'
        : finish ? '.panel-buttons button' : '.mixer button, .panel-buttons button'
      const buttons = [...panel.root.querySelectorAll(scope)]
      const delta = name === 'left' || name === 'up' ? -1 : 1
      buttons[(buttons.indexOf(document.activeElement) + delta + buttons.length) % buttons.length]?.focus()
      return true
    },
  }
}
