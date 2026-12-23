/** First Fitting is a side show, opened over the paused phone or shop.
 * A walk borrows the local synth and hands the station back on exit. */
import { state, data } from '../engine/state.js'
import { resetInput } from '../engine/input.js'
import { requestMusicFocus, resetAudioTransport, unlockAudio } from '../engine/audio.js'
import { ACTS, LOOKS, BPM, createRunway, stepRunway, runwayResult } from '../engine/runway-core.js'
import { own, owns, wear } from './wardrobe.js'

const jackets = ['escape-red', 'transfer-blue', 'petal-lilac']
const key = 'raffi-world:first-fitting:v1'
const target = 12
let show = null

function best(look) {
  try { return Number(localStorage.getItem(key + ':' + look)) || 0 } catch { return 0 }
}

export function runwayInvite() {
  const count = jackets.filter(id => owns('top', id)).length
  return 'Walk the beat · ' + count + '/3 jackets · ' + (count ? 'Best ' + Math.max(...jackets.map((_, i) => best(i))) : 'Choose a look')
}

export const runwayOpen = () => show !== null

// Five eight-beat phrases on the existing synth. Open the hi-hat and
// introduce a higher answer to the bass as the runway moves outdoors.
function score() {
  const { kick, hat, snare, bass } = data.radio.stations.find(s => s.id === 'KFLP').synth
  return { id: 'FITTING', key: 'D', scale: 'minor', synth: {
    kick: { ...kick, gain: .72 },
    snap: { ...snare, decay: .085, gain: .33 },
    hat: { ...hat, gain: .17, steps: '0010001000100010'.repeat(4) + '0010101000101010'.repeat(6) },
    bass: { ...bass, steps: '1001001010010010', notes: [0,0,2,4,5,4,2,0,0,0,2,4,6,5,4,2], gain: .31 },
    bells: { type: 'sine', octave: 4, decay: .26, gain: .19, notes: [7,9,11,14,12,11,9,7],
      steps: '0'.repeat(32) + '0010000100000010'.repeat(4) + '0010010000100010'.repeat(4) },
  } }
}

function endMusic() {
  state.storyPlayingMusic = false
  state.storyMusic = null
  resetAudioTransport()
}

function nextAction(s) {
  const c = s.next
  if (!c) return ''
  if (c.type === 'pose' || c.lane === s.lane) return 'pose'
  if (c.lane === null) return s.lane ? 'pose' : 'either'
  return c.lane < s.lane ? 'left' : 'right'
}

function node(tag, parent, label, text = '') {
  const e = document.createElement(tag)
  e.className = label
  e.textContent = text
  parent.append(e)
  return e
}

export async function openRunway(onExit) {
  if (show || !state.paused || state.storyPlayingMusic) return
  const root = node('dialog', document.body, 'runway')
  root.setAttribute('aria-label', 'First Fitting · Atlantic Ave Thrift')
  const canvas = node('canvas', root, 'runway-stage')
  const header = node('header', root, 'runway-header')
  const heading = node('div', header, '')
  const eyebrow = node('small', heading, '', 'ATLANTIC AVE THRIFT')
  const title = node('strong', heading, '', 'First Fitting')
  const points = node('div', header, 'runway-score')
  const feedback = node('output', root, 'runway-feedback')
  const deck = node('section', root, 'runway-deck')
  const prompt = node('div', deck, 'runway-note', 'Setting the lights…')
  const buttons = node('div', deck, 'runway-keys')
  const bar = node('div', deck, 'runway-bar')
  const fill = node('div', bar, '')
  const view = { root, canvas, header, eyebrow, title, points, feedback, prompt, buttons, fill,
    clock: 0, idleTime: 0, input: {}, playing: false, game: createRunway(), scene: null }
  show = view
  function button(parent, text, action, label = '') {
    const b = node('button', parent, label, text)
    b.type = 'button'
    b.onclick = action
    return b
  }
  function close() {
    if (show !== view) return
    if (view.playing) endMusic()
    resize.disconnect()
    view.scene?.dispose()
    show = null
    root.close()
    root.remove()
    resetInput()
    onExit()
    document.querySelector('#phone:not(.hidden) #phone-panel, #shop-menu:not(.hidden) #shop-close')?.focus({ preventScroll: true })
  }
  button(header, 'Exit', close, 'runway-exit')
  root.oncancel = e => { e.preventDefault(); close() }

  function choose(index) {
    const i = (index + LOOKS.length) % LOOKS.length
    const look = LOOKS[i]
    view.game = createRunway(i)
    root.dataset.mode = 'select'
    eyebrow.textContent = 'ATLANTIC AVE THRIFT  /  0' + (i + 1)
    title.textContent = look.name
    points.textContent = best(i) ? 'Best ' + best(i) : ''
    feedback.textContent = ''
    prompt.textContent = look.description + ' Step or pose as the bar fills. Hit 12 of 24 to keep the jacket.'
    buttons.replaceChildren()
    button(buttons, '← Look', () => choose(i - 1))
    button(buttons, 'Walk the show', start, 'runway-primary').focus()
    button(buttons, 'Look →', () => choose(i + 1))
  }

  function start() {
    view.game = createRunway(view.game.look)
    view.clock = 0
    view.hud = null
    view.input = {}
    view.playing = true
    root.dataset.mode = 'walk'
    buttons.replaceChildren()
    for (const [action, label] of [['left', '← Left'], ['pose', 'Pose · Space'], ['right', 'Right →']]) {
      const b = button(buttons, label, e => { if (!e.detail) view.input[action] = true })
      b.dataset.action = action
      b.onpointerdown = e => {
        if (e.button === 0) { e.preventDefault(); view.input[action] = true }
      }
    }
    state.storyPlayingMusic = true
    state.storyMusic = { bpm: BPM, score: score() }
    resetAudioTransport()
    requestMusicFocus()
    void unlockAudio()
    root.focus()
  }

  view.finish = () => {
    view.playing = false
    endMusic()
    root.dataset.mode = 'result'
    const i = view.game.look
    const id = jackets[i]
    const r = runwayResult(view.game)
    const high = Math.max(r.score, best(i))
    try { localStorage.setItem(key + ':' + i, String(high)) } catch {}
    const earned = r.hits >= target
    if (earned && !owns('top', id)) own('top', id)
    eyebrow.textContent = 'FIRST FITTING  /  ' + r.grade + '  /  BEST ' + high
    title.textContent = LOOKS[i].name
    points.textContent = r.score + ' pts'
    feedback.textContent = ''
    prompt.textContent = r.hits + '/24 hits · ' + r.perfect + ' perfect · ' + r.bestCombo + ' streak. ' +
      (earned ? 'The jacket is yours.' : 'Hit 12 to take the jacket home.')
    buttons.replaceChildren()
    button(buttons, 'Looks', () => choose(i))
    button(buttons, 'Encore', start, 'runway-primary').focus()
    if (owns('top', id)) button(buttons, 'Wear jacket', () => { wear('top', id); close() })
    else button(buttons, 'Done', close)
  }
  root.onkeydown = e => {
    e.stopPropagation()
    if (e.key === 'Escape') { e.preventDefault(); close(); return }
    const k = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Space: 'pose' }[e.code]
    if (!k || !view.scene || (e.code === 'Space' && e.target.closest('.runway-exit'))) return
    if (view.playing) {
      e.preventDefault()
      if (!e.repeat) view.input[k] = true
    } else if (root.dataset.mode === 'select' && k !== 'pose') {
      e.preventDefault()
      if (!e.repeat) choose(view.game.look + (k === 'left' ? -1 : 1))
    }
  }
  root.onkeyup = e => e.stopPropagation()
  resetInput()
  const resize = new ResizeObserver(() => {
    const w = canvas.clientWidth, h = canvas.clientHeight
    const ratio = Math.min(devicePixelRatio || 1, 2, 1600 / w, 1000 / h)
    canvas.width = Math.round(w * ratio)
    canvas.height = Math.round(h * ratio)
  })
  root.showModal()
  resize.observe(canvas)
  try {
    const { createRunwayScene } = await import('../engine/runway-scene.js')
    if (view !== show) return
    view.scene = createRunwayScene(canvas)
    choose(0)
  } catch {
    prompt.textContent = 'The runway could not load. Exit and try again.'
  }
}

/** The city clock is stopped. Consume each tap once, including on 30 Hz displays. */
export function updateRunway(dt) {
  if (!show?.scene) return
  const v = show, s = v.game
  v.idleTime += dt
  if (v.playing) {
    v.clock += Math.min(dt, .5) * 60
    while (v.clock >= 1 && !s.done) {
      stepRunway(s, v.input)
      v.input = {}
      v.clock--
    }
    if (s.done) v.finish()
    else {
      const action = nextAction(s)
      const left = (s.next?.beat ?? s.beat) - s.beat
      const cue = { left: '←  Left', right: 'Right  →', pose: 'Pose', either: '←  Either side  →' }[action]
      const ready = left <= .2
      const hud = [s.act, action, ready, s.score, s.last?.rating, s.last?.frame, s.frame - s.last?.frame < 23].join()
      if (hud !== v.hud) {
        v.hud = hud
        v.eyebrow.textContent = 'FIRST FITTING  /  0' + (s.act + 1) + ' OF 05'
        v.title.textContent = ACTS[s.act].name
        v.points.textContent = s.score + ' pts'
        v.prompt.textContent = cue ? cue + (ready ? '  ·  NOW' : '') : 'Final bow'
        v.feedback.textContent = s.frame - s.last?.frame < 23 ? s.last.rating + (s.combo > 1 ? ' ×' + s.combo : '') : ''
        for (const b of v.buttons.children) {
          const lit = b.dataset.action === action || (action === 'either' && b.dataset.action !== 'pose')
          b.classList.toggle('runway-primary', lit)
        }
      }
      v.fill.style.transform = 'scaleX(' + Math.min(1, Math.max(0, 1 - left)) + ')'
    }
  }
  v.scene.render({ ...s, idleTime: v.idleTime })
}
