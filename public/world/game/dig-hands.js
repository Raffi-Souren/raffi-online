/**
 * RAFFI WORLD — three parts of the record you have to play your way into:
 * Otis's drums (he plays a bar, you play it back), Tasha's scratch (your hand
 * on the platter, on her aunt's line) and Lonnie's horn (he asks, you answer).
 * The rules are in dig-core.js; time is the loop's own beat, sound or not.
 */
import { hitLoop, loopBeat, playSfx, setLoopPart } from '../engine/audio.js'
import { BEATS, createEcho, createReply, createTrace, cutAt, echoCue, FEEL, HOME, horn, PADS, partLoop, playReply, QUESTIONS, stepEcho, stepReply, stepTrace, tapEcho, TRACE, WINDOWS } from './dig-core.js'
import { panelButton, panelStick } from './panel.js'
import { digPanel, el, lines, pick } from './dig-kit.js'

let shown = null
export const closeHands = () => shown?.close()

/** Light on something for a moment: a pad that was hit, a window somebody opened. */
function flash(node, name, ms = 130) {
  node.classList.add(name)
  clearTimeout(node.flashing)
  node.flashing = setTimeout(() => node.classList.remove(name), ms)
}
const take = (panel, label, result) => panel.buttons([{ id: 'dig-take', label, primary: true, onPress: () => panel.answer(result) }])

// ------------------------------------------------------------------- Otis ---

const PAD_KEYS = { KeyF: 0, KeyJ: 1, ArrowLeft: 0, ArrowRight: 1, KeyA: 0, KeyD: 1 }
const PAD_PADS = { left: 0, right: 1, down: 0, action: 1 }

export function openEcho(stop, done) {
  const say = lines('echo')
  let echo = null
  let going = false
  const panel = shown = digPanel({
    id: 'dig-echo', place: 'THE YARD · OTIS', title: 'Play it back', done,
    onKey(event, down) {
      const pad = PAD_KEYS[event.code]
      if (pad === undefined) return false
      if (down && !event.repeat) hit(pad)
      return true
    },
    onPad(name, down) {
      if (PAD_PADS[name] === undefined || echo?.done) return false
      if (down) hit(PAD_PADS[name])
      return true
    },
    update, onClose: () => { shown = null },
  })
  const lane = el('div', 'lane', `<div class="lane-turn"><b>OTIS</b><b>YOU</b></div>
    ${[1, 0].map((pad) => `<div class="lane-row"><span>${PADS[pad]}</span><div data-pad="${pad}">${'<i></i>'.repeat(16)}</div></div>`).join('')}
    <div class="lane-head" hidden><i></i></div>`)
  const turn = lane.querySelector('.lane-turn b:last-child')
  let cue = 'wait'
  const pads = el('div', 'drum-pads')
  const buttons = PADS.map((name, pad) => panelButton({ html: `<b>${name}</b><small>${pad ? 'J' : 'F'}</small>`, label: name, onPress: () => hit(pad) }))
  pads.append(...buttons)
  panel.stage.append(lane, pads)
  const cells = [0, 1].map((pad) => [...lane.querySelectorAll(`[data-pad="${pad}"] i`)])
  const head = lane.querySelector('.lane-head i')
  // A hat to count by, so an empty bar still has a grid in it.
  setLoopPart('count', Array.from({ length: 16 }, (_, i) => ({ beat: i, part: i % 4 ? 'hat' : 'rim', gain: i % 4 ? 0.35 : 0.5, hz: [null] })))
  panel.say(say.open)
  panel.wait(1.6, () => { echo = createEcho(BEATS, loopBeat()) })

  function write() {
    const bar = echo.rounds[echo.round]
    cells.flat().forEach((cell) => { cell.className = '' })
    for (const [step, pad] of bar) cells[pad][step].className = 'asked-for'
  }
  function hit(pad) {
    if (echo?.done) return
    flash(buttons[pad], 'hit')
    hitLoop({ part: pad ? 'snare' : 'kick', gain: 1 })
    if (!echo) return
    const got = tapEcho(echo, pad, loopBeat())
    if (got) cells[pad][echo.rounds[echo.round][got.index][0]].className = got.tight ? 'tight' : 'close'
  }
  function update() {
    if (!echo) return
    const beat = loopBeat()
    const into = beat - echo.start
    if (!going && into >= -0.5) { going = true; write(); panel.say(say.rounds[0]) }
    head.style.transform = `translateX(${into < 0 || into >= 8 ? -100 : (into % 4) * 25}%)`
    head.parentNode.hidden = into < 0 || into >= 8
    const taps = echo.taps.map(([when, pad]) => offBy(when, pad))
    for (const event of stepEcho(echo, beat)) {
      if (event.type === 'call') { hitLoop({ part: event.pad ? 'snare' : 'kick', gain: 1 }); flash(cells[event.pad][event.step], 'called', 200) }
      else if (event.type === 'pass') { playSfx('ui-confirm'); if (!echo.done) { panel.say(pick(say.pass, echo.round - 1) + ' ' + say.rounds[echo.round]); going = true; panel.wait(0.9, write) } }
      else if (event.type === 'again') {
        const lean = taps.filter((off) => off !== null)
        const mean = lean.reduce((sum, off) => sum + off, 0) / (lean.length || 1)
        panel.say(lean.length > 2 && Math.abs(mean) > FEEL.tight ? (mean < 0 ? say.rush : say.drag) : say.again)
        panel.wait(0.9, write)
      } else if (event.type === 'done') {
        const clean = !echo.retries
        setLoopPart('count', null)
        setLoopPart('drums', partLoop(2))
        pads.classList.add('done')
        playSfx('pickup')
        panel.say(clean ? say.clean : say.won)
        take(panel, 'Take the drums', { part: 2, clean, tries: echo.retries + 1 })
      }
    }
    lane.classList.toggle('mine', echo.yours)
    const next = echoCue(echo, beat)
    if (next === cue) return
    cue = next
    lane.dataset.cue = cue
    if (typeof cue === 'number') turn.replaceChildren('YOU IN ', el('strong', '', String(cue)))
    else turn.textContent = cue === 'play' ? 'PLAY NOW' : 'YOU'
    if (cue === 'play') panel.say(say.yours)
  }
  /** Seconds from the nearest thing he asked for, for telling a rusher from somebody late. */
  function offBy(when, pad) {
    const offs = echo.rounds[echo.round].filter((note) => note[1] === pad).map(([step]) => (when - step / 4) * 60 / 112)
    const near = offs.sort((a, b) => Math.abs(a) - Math.abs(b))[0]
    return near === undefined || Math.abs(near) > 0.4 ? null : near
  }
}

// ------------------------------------------------------------------ Tasha ---

/** Beats of her line you can see coming. */
const AHEAD = 4

export function openTrace(stop, done) {
  const say = lines('trace')
  const trace = { run: null }
  let hand = -0.8
  let held = false
  let keys = 0
  let last = hand
  let told = ''
  const panel = shown = digPanel({
    id: 'dig-trace', place: 'THE BOWL · TASHA', title: 'Hand on the record', done,
    onKey(event, down) {
      const way = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 }[event.code]
      if (!way) return false
      keys = down ? way : keys === way ? 0 : keys
      return true
    },
    onPad: (name) => name === 'left' || name === 'right',
    update, onClose: () => { shown = null },
  })
  const deck = el('div', 'platter', '<div class="platter-disc"><i></i></div><svg viewBox="-110 0 220 200" aria-hidden="true"><path class="path-wide"/><path class="path-line"/><circle class="path-her" r="7" cy="168"/><circle class="path-hand" r="15" cy="168"/></svg><b class="platter-score"></b>')
  panel.stage.append(deck)
  const [wide, line, her, mine] = ['.path-wide', '.path-line', '.path-her', '.path-hand'].map((name) => deck.querySelector(name))
  const disc = deck.querySelector('.platter-disc')
  const score = deck.querySelector('.platter-score')
  setLoopPart('drums', partLoop(2).map((event) => ({ ...event, gain: event.gain * 0.6 })))
  panel.say(say.open)
  panel.wait(2.4, () => { trace.run = createTrace(loopBeat()); panel.say(say.ready) })
  let box = null
  const follow = (event) => {
    box = deck.getBoundingClientRect()
    hand = Math.max(-1, Math.min(1, (event.clientX - box.left - box.width / 2) / (box.width * 0.36)))
  }
  deck.addEventListener('pointerdown', (event) => { event.preventDefault(); held = true; try { deck.setPointerCapture(event.pointerId) } catch {} follow(event) })
  deck.addEventListener('pointermove', (event) => { if (held || event.pointerType === 'mouse') follow(event) })
  for (const type of ['pointerup', 'pointercancel']) deck.addEventListener(type, () => { held = false })

  function update(dt) {
    // Keys and a stick lean on the record; a finger is simply where it is.
    const lean = keys || (Math.abs(panelStick.x) > 0.2 ? panelStick.x : 0)
    if (lean) hand = Math.max(-1, Math.min(1, hand + lean * dt * 4.4))
    const speed = (hand - last) / Math.max(dt, 0.001)
    disc.style.rotate = hand * 62 + 'deg'
    mine.setAttribute('cx', hand * 78)
    const { run } = trace
    if (!run || run.done) { last = hand; return }
    const beat = loopBeat()
    const into = beat - run.start
    let d = ''
    for (let ahead = -0.6; ahead <= AHEAD; ahead += 0.125) {
      const when = into + ahead
      if (when < 0 || when > TRACE.beats) continue
      d += (d ? 'L' : 'M') + (cutAt(Math.min(when, TRACE.beats - 0.001)) * 78).toFixed(1) + ' ' + (168 - ahead * 40).toFixed(1)
    }
    wide.setAttribute('d', d)
    line.setAttribute('d', d)
    her.setAttribute('cx', cutAt(Math.max(0, Math.min(into, TRACE.beats - 0.001))) * 78)
    // The record answers when the hand turns it round fast enough to hear.
    if (into >= 0 && Math.abs(speed) > 1.4 && Math.sign(speed) !== Math.sign(update.way || 0)) {
      update.way = speed
      hitLoop({ part: speed > 0 ? 'cutForward' : 'cutBack', gain: Math.min(1, 0.45 + Math.abs(speed) * 0.1) })
    }
    if (Math.abs(speed) < 0.6) update.way = 0
    last = hand
    const { near, events } = stepTrace(run, beat, hand, dt)
    deck.classList.toggle('near', near === true)
    if (into >= 0 && into < 1 && told !== 'go' + run.passes) { told = 'go' + run.passes; panel.say(say.go) }
    score.textContent = run.total > 0.2 ? Math.round(run.on / run.total * 100) + '%' : ''
    for (const event of events) {
      if (event.type === 'again') { score.textContent = Math.round(event.score * 100) + '%'; panel.say(say.again); playSfx('ui', { rate: 0.6 }); continue }
      const clean = run.passes === 1 && event.score >= TRACE.clean
      score.textContent = Math.round(event.score * 100) + '%'
      wide.setAttribute('d', ''); line.setAttribute('d', '')
      deck.classList.add('done')
      setLoopPart('scratch', partLoop(3))
      playSfx('pickup')
      panel.say(clean ? say.clean : say.won)
      take(panel, 'Take the scratch', { part: 3, clean, tries: run.passes })
    }
  }
}

// ----------------------------------------------------------------- Lonnie ---

const WINDOW_KEYS = { KeyD: 0, KeyF: 1, KeyJ: 2, KeyK: 3, Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3 }
const WINDOW_PADS = { left: 0, up: 1, action: 2, right: 3 }

export function openReply(stop, done) {
  const say = lines('reply')
  let reply = null
  const panel = shown = digPanel({
    id: 'dig-reply', place: 'BACK OF THE BLOCK · LONNIE', title: 'Don’t copy me', done,
    onKey(event, down) {
      const pad = WINDOW_KEYS[event.code]
      if (pad === undefined) return false
      if (down && !event.repeat) play(pad)
      return true
    },
    onPad(name, down) {
      if (WINDOW_PADS[name] === undefined || reply?.done) return false
      if (down) play(WINDOW_PADS[name])
      return true
    },
    update, onClose: () => { shown = null },
  })
  const alley = el('div', 'alley', '<div class="alley-windows"></div><div class="alley-bar"><i></i></div>')
  const panes = WINDOWS.map(({ note }, pad) => {
    const button = panelButton({ html: `<i></i><b>${note}</b><small>${'DFJK'[pad]}</small>`, label: note + (pad === HOME ? ', home' : ''), onPress: () => play(pad) })
    if (pad === HOME) button.classList.add('home')
    return button
  })
  alley.firstChild.append(...panes)
  panel.stage.append(alley)
  const bar = alley.querySelector('.alley-bar')
  const head = bar.querySelector('i')
  setLoopPart('drums', partLoop(2).map((event) => ({ ...event, gain: event.gain * 0.45 })))
  setLoopPart('bass', partLoop(0).map((event) => ({ ...event, gain: event.gain * 0.45 })))
  panel.say(say.open)
  panel.wait(4, () => { reply = createReply(loopBeat()) })

  const dot = (step, pad, who) => { const mark = el('u', who); mark.style.left = (who === 'his' ? 0 : 50) + step * 50 / 16 + '%'; mark.style.top = 78 - pad * 21 + '%'; bar.append(mark) }
  function play(pad) {
    if (reply?.done) return
    flash(panes[pad], 'lit', 260)
    hitLoop(horn(0, pad))
    if (reply && playReply(reply, pad, loopBeat())) dot(...reply.notes.at(-1), 'mine')
  }
  function update() {
    if (!reply) return
    const beat = loopBeat()
    const into = beat - reply.start
    head.hidden = into < 0 || into >= 8
    head.style.left = Math.max(0, into) * 12.5 + '%'
    alley.classList.toggle('mine', reply.yours)
    for (const event of stepReply(reply, beat)) {
      if (event.type === 'call') {
        if (reply.heard <= 1 || !bar.querySelector('.his')) { bar.querySelectorAll('u').forEach((mark) => mark.remove()); QUESTIONS[reply.round].forEach(([step, pad]) => dot(step, pad, 'his')) }
        hitLoop(horn(0, event.pad)); flash(panes[event.pad], 'lit', 260)
      } else if (event.type === 'yours') panel.say(say.yours)
      else if (event.type === 'verdict') {
        const home = event.verdict === 'home'
        playSfx(home ? 'ui-confirm' : 'ui', { rate: home ? 1 : 0.6 })
        if (home) alley.dataset.up = reply.round
        panel.say(home ? pick(say.home, reply.round - 1) : say[event.verdict === 'open' ? 'open_' : event.verdict])
      } else if (event.type === 'done') {
        const clean = !reply.misses
        const answer = reply.answers.at(-1)
        // Hold it back to the top of the loop, so it comes in as a band would play it.
        setLoopPart('brass', partLoop(5, answer))
        playSfx('pickup')
        panel.wait(1.6, () => panel.say(clean ? say.clean : say.won))
        take(panel, 'Take the horns', { part: 5, clean, tries: reply.misses + 1, answer })
      }
    }
  }
}
