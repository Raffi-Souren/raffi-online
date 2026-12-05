/**
 * RAFFI WORLD — SET TIME on screen: the decks at THE CLUB, records sliding
 * down three lanes, the room above them. The club's station plays (FLIP SIDE),
 * and the set keeps time on the music's own clock, so a record lands on the
 * kick. Rules in set-time-core.js; the mission hears how it went through
 * `onEnd`.
 */
import { state, data, bus } from '../engine/state.js'
import { audioBeat, audioOutputLatency, audioAudible, requestMusicFocus, playSfx } from '../engine/audio.js'
import { resetInput } from '../engine/input.js'
import { setRadio } from './hud.js'
import {
  LANES, SET, createSet, tapLane, stepSet, visibleNotes, setSummary,
  crowdBars, resumeShift, secondsPerBeat, lengthBeats, sectionAt,
} from './set-time-core.js'

const LANE_COLORS = ['#39E6FF', '#FFC94A', '#FF3D8A']
const LANE_NAMES = ['Deck A', 'FX', 'Deck B']
const KEYS = new Map([
  ['KeyA', 0], ['KeyJ', 0], ['ArrowLeft', 0], ['Digit1', 0],
  ['KeyS', 1], ['KeyK', 1], ['ArrowDown', 1], ['ArrowUp', 1], ['Space', 1], ['Digit2', 1],
  ['KeyD', 2], ['KeyL', 2], ['ArrowRight', 2], ['Digit3', 2],
])
// Xbox layout: X left, A middle, B right; the d-pad works too.
const PAD_BUTTONS = [[2, 14], [0, 13, 12], [1, 15]]
const GRADE_WORDS = { perfect: 'CLEAN', good: 'OK', miss: 'MISS' }
const SHOUTS = { 16: 'Okay DJ!', 32: 'Who IS this?!', 48: 'Run it back!', 64: 'This is my song!' }

let els = null
let ctx2d = null
let open = null          // { set, phase, clock, onEnd, ... } while the overlay is up
let reduced = false

function $(id) { return document.getElementById(id) }

export function initSetTime() {
  els = {
    root: $('set-time'), canvas: $('st-view'), bar: $('st-bar-count'), meter: $('st-meter'),
    station: $('st-station'), pause: $('st-pause'), call: $('st-call'), pads: $('st-pads'),
    ready: $('st-ready'), start: $('st-start'), readyLine: $('st-ready-line'),
    paused: $('st-paused'), resume: $('st-resume'), leave: $('st-leave'),
    result: $('st-result'), resultTitle: $('st-result-title'), grade: $('st-grade'),
    stats: $('st-stats'), resultLine: $('st-result-line'), cont: $('st-continue'),
  }
  if (!els.root) return
  ctx2d = els.canvas?.getContext('2d') || null
  reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  for (const pad of els.pads?.querySelectorAll('[data-lane]') || []) {
    const lane = Number(pad.dataset.lane)
    pad.addEventListener('pointerdown', (event) => { event.preventDefault(); press(lane) })
    // Enter or Space on a focused pad (a click with no pointer behind it).
    pad.addEventListener('click', (event) => { if (event.detail === 0) press(lane) })
  }
  els.start?.addEventListener('click', () => begin())
  els.pause?.addEventListener('click', () => pause())
  els.resume?.addEventListener('click', () => resume())
  els.leave?.addEventListener('click', () => walkOff())
  els.cont?.addEventListener('click', () => finish())
  window.addEventListener('keydown', onKey, true)
  window.addEventListener('keyup', onKeyUp, true)
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause() })
  window.addEventListener('blur', () => pause())
}

export function isSetTimeOpen() {
  return !!open
}

/**
 * Opens the set. `onEnd(summary)` runs once when the player leaves the result
 * card (summary.status 'cleared' or 'emptied', or 'walked' for walking off).
 */
export function openSetTime({ bars = SET.bars, seed = 'set-time', stationId = 'KFLP', venue = 'THE CLUB', onEnd = null } = {}) {
  if (!els?.root || open) return false
  const station = data.radio.stations.find((item) => item.id === stationId) || data.radio.stations[state.radio.stationIndex]
  const before = { index: state.radio.stationIndex, on: state.radio.on }
  // The club's sound: its station on, at its tempo, now.
  const index = data.radio.stations.indexOf(station)
  if (index >= 0 && (state.radio.stationIndex !== index || !state.radio.on)) {
    state.radio.stationIndex = index
    state.radio.on = true
    setRadio(station)
  }
  state.radio.bpm = station.bpm
  requestMusicFocus()
  open = {
    set: createSet({ bpm: station.bpm, bars, seed }),
    phase: 'ready',
    clock: null,
    onEnd,
    station,
    venue,
    before,
    flashes: Array.from({ length: LANES }, () => ({ at: -9, grade: null })),
    shouted: new Set(),
    shout: null,
    padPressed: [],
    lastBeat: -SET.countIn,
    endedAt: 0,
    summary: null,
  }
  if (els.station) els.station.textContent = `${venue} · ${station.name} · ${station.bpm} BPM`
  if (els.readyLine) els.readyLine.textContent = `${bars} bars on ${station.name}. Records slide down to the decks: hit each deck as its record lands on the line. Keep the room up.`
  els.root.classList.remove('hidden')
  show(els.ready, true)
  show(els.paused, false)
  show(els.result, false)
  setCall('')
  updateMeter()
  updateBarCount(-SET.countIn)
  resetInput()
  requestAnimationFrame(() => els.start?.focus({ preventScroll: true }))
  bus.emit('set-time', { event: 'open' })
  return true
}

/** Closes without a verdict (the mission was torn down underneath it). */
export function closeSetTime() {
  if (!open) return
  const was = open
  open = null
  els.root?.classList.add('hidden')
  restoreRadio(was.before)
  resetInput()
}

function restoreRadio(before) {
  if (!before) return
  const station = data.radio.stations[before.index]
  state.radio.stationIndex = before.index
  state.radio.on = before.on
  setRadio(before.on ? station : null)
  if (station) state.radio.bpm = station.bpm
}

function show(el, on) {
  if (!el) return
  el.classList.toggle('hidden', !on)
  el.setAttribute('aria-hidden', on ? 'false' : 'true')
}

// ------------------------------------------------------------- the clock ---

/** Raw beats on the chosen clock: the music's when it is playing, else our own. */
function rawBeat() {
  const clock = open.clock
  if (clock.source === 'audio') {
    const beat = audioBeat()
    if (beat !== null) return beat - audioOutputLatency() * open.set.bpm / 60
  }
  return (performance.now() / 1000 - clock.t0) * open.set.bpm / 60
}

/** Where the set is, in beats from its first downbeat (negative during the count-in). */
function setBeat() {
  return rawBeat() - open.clock.startBeat
}

function begin() {
  if (!open || open.phase !== 'ready') return
  const heard = audioAudible() && audioBeat() !== null
  open.clock = { source: heard ? 'audio' : 'own', t0: performance.now() / 1000, startBeat: 0 }
  const now = rawBeat()
  // The first downbeat at least a count-in away, on a bar line of the music.
  open.clock.startBeat = Math.ceil((now + SET.countIn) / 4) * 4
  open.phase = 'playing'
  show(els.ready, false)
  els.pause?.removeAttribute('disabled')
  bus.emit('set-time', { event: 'start', clock: open.clock.source })
}

function pause() {
  if (!open || open.phase !== 'playing') return
  open.phase = 'paused'
  open.pausedAt = setBeat()
  show(els.paused, true)
  requestAnimationFrame(() => els.resume?.focus({ preventScroll: true }))
}

function resume() {
  if (!open || open.phase !== 'paused') return
  // Pick up a count-in before where it stopped, on the music's bar lines.
  const shift = resumeShift(open.pausedAt, setBeat())
  open.clock.startBeat += shift
  open.phase = 'playing'
  show(els.paused, false)
  els.root?.focus?.({ preventScroll: true })
}

function walkOff() {
  if (!open) return
  open.set.status = 'emptied'
  open.walked = true
  endSet()
}

// ------------------------------------------------------------- the hands ---

function press(lane) {
  if (!open) return
  if (open.phase === 'ready') return
  if (open.phase !== 'playing') return
  const beat = setBeat()
  const result = tapLane(open.set, lane, beat)
  const flash = open.flashes[lane]
  flash.at = performance.now() / 1000
  flash.grade = result?.grade || 'tap'
  if (result) {
    playSfx(result.grade === 'perfect' ? 'deck-clean' : 'deck-ok', { rate: [0.89, 1, 1.12][lane] })
    const combo = open.set.combo
    const shout = SHOUTS[combo]
    if (shout && !open.shouted.has(combo)) { open.shouted.add(combo); open.shout = { text: shout, at: flash.at } }
  }
  updateMeter()
}

function onKey(event) {
  if (!open) return
  const code = event.code
  if (code === 'Escape' || code === 'KeyP') {
    event.preventDefault(); event.stopImmediatePropagation()
    if (!event.repeat) { if (open.phase === 'paused') resume(); else if (open.phase === 'playing') pause() }
    return
  }
  if (open.phase === 'ready' || open.phase === 'paused' || open.phase === 'result') {
    // Buttons on the cards take Enter and Space themselves; keep the city out of it.
    if (code === 'Enter' || code === 'Space') return void event.stopImmediatePropagation()
    if (KEYS.has(code)) { event.preventDefault(); event.stopImmediatePropagation() }
    return
  }
  if (!KEYS.has(code)) return
  event.preventDefault()
  event.stopImmediatePropagation()
  if (!event.repeat) press(KEYS.get(code))
}

function onKeyUp(event) {
  if (open && (KEYS.has(event.code) || event.code === 'Escape')) event.stopImmediatePropagation()
}

function pollPad() {
  const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : []
  const pad = [...(pads || [])].find((item) => item && item.connected)
  if (!pad) return
  const down = (index) => !!pad.buttons[index]?.pressed
  const was = open.padPressed
  const now = []
  PAD_BUTTONS.forEach((buttons, lane) => buttons.forEach((index) => {
    now[index] = down(index)
    if (now[index] && !was[index]) {
      if (open.phase === 'playing') press(lane)
      else if (open.phase === 'ready' && index === 0) begin()
      else if (open.phase === 'paused' && index === 0) resume()
      else if (open.phase === 'result' && index === 0) finish()
    }
  }))
  now[9] = down(9)
  if (now[9] && !was[9]) { if (open.phase === 'playing') pause(); else if (open.phase === 'paused') resume() }
  open.padPressed = now
}

// ------------------------------------------------------------- the frame ---

/** One frame while the set is up: time, misses, the end, and the picture. */
export function updateSetTime() {
  if (!open) return
  pollPad()
  const beat = open.phase === 'ready' ? -SET.countIn - 4
    : open.phase === 'paused' ? open.pausedAt
      : open.phase === 'result' ? open.lastBeat
        : setBeat()
  if (open.phase === 'playing') {
    const missed = stepSet(open.set, beat)
    for (const note of missed) {
      const flash = open.flashes[note.lane]
      flash.at = performance.now() / 1000
      flash.grade = 'miss'
    }
    if (missed.length) { playSfx('deck-miss'); updateMeter() }
    updateBarCount(beat)
    open.lastBeat = beat
    if (open.set.status !== 'playing') endSet()
  }
  draw(beat)
}

function endSet() {
  if (!open || open.phase === 'result') return
  open.phase = 'result'
  open.endedAt = performance.now() / 1000
  const summary = setSummary(open.set)
  if (open.walked) summary.status = 'walked'
  open.summary = summary
  show(els.paused, false)
  setCall('')
  const cleared = summary.status === 'cleared'
  if (els.resultTitle) els.resultTitle.textContent = cleared ? (summary.grade === 'S' || summary.grade === 'A' ? 'THE ROOM WENT OFF' : 'YOU HELD THE ROOM') : summary.status === 'walked' ? 'YOU WALKED OFF' : 'THE ROOM EMPTIED'
  if (els.grade) { els.grade.textContent = summary.grade; els.grade.dataset.grade = summary.grade }
  if (els.stats) {
    els.stats.innerHTML = ''
    for (const [label, value] of [['Clean', summary.perfect], ['OK', summary.good], ['Missed', summary.miss], ['Best run', summary.bestCombo], ['Score', summary.score.toLocaleString('en-US')]]) {
      const row = document.createElement('div')
      const dt = document.createElement('dt'); dt.textContent = label
      const dd = document.createElement('dd'); dd.textContent = String(value)
      row.append(dt, dd)
      els.stats.append(row)
    }
  }
  if (els.resultLine) els.resultLine.textContent = cleared
    ? `${Math.round(summary.hit * 100)}% of the records on the beat.`
    : summary.status === 'walked' ? 'The decks are still warm. Try again from the club door.' : 'The floor thinned out. Take the booth again from the club door.'
  show(els.result, true)
  playSfx(cleared ? 'crowd-cheer' : 'deck-miss')
  requestAnimationFrame(() => els.cont?.focus({ preventScroll: true }))
  bus.emit('set-time', { event: 'end', summary })
}

function finish() {
  if (!open || open.phase !== 'result') return
  const { onEnd, summary } = open
  closeSetTime()
  onEnd?.(summary)
}

// ----------------------------------------------------------------- HUD ---

function setCall(text) {
  if (els?.call && els.call.textContent !== text) els.call.textContent = text
}

function updateMeter() {
  if (!open || !els.meter) return
  const bars = crowdBars(open.set.crowd)
  els.meter.style.setProperty('--bars', String(bars))
  els.meter.setAttribute('aria-label', `Room ${bars} of 5`)
  els.meter.dataset.low = bars <= 1 ? '1' : '0'
}

function updateBarCount(beat) {
  if (!els?.bar || !open) return
  const bar = Math.max(1, Math.min(open.set.bars, Math.floor(beat / 4) + 1))
  const text = beat < 0 ? 'COUNT-IN' : `BAR ${bar}/${open.set.bars}`
  if (els.bar.textContent !== text) els.bar.textContent = text
}

// ------------------------------------------------------------- picture ---

function lerp(a, b, t) { return a + (b - a) * t }

function layout(width, height) {
  const padH = Math.max(96, Math.min(150, height * 0.2))
  const hitY = height - padH
  const topY = Math.max(64, height * 0.16)
  const bottomW = Math.min(width * 0.94, 560)
  const topW = bottomW * 0.34
  return { width, height, padH, hitY, topY, bottomW, topW, cx: width / 2 }
}

/** Screen y and lane width for a record `ahead` seconds from the line. */
function project(L, ahead) {
  const p = 1 - ahead / SET.leadSeconds
  const eased = p <= 1 ? p * p * 0.55 + p * 0.45 : 1 + (p - 1) * 1.4
  const y = L.topY + (L.hitY - L.topY) * eased
  const t = Math.min(1.25, (y - L.topY) / (L.hitY - L.topY))
  const w = lerp(L.topW, L.bottomW, t)
  return { y, w, t }
}

function laneX(L, w, lane) {
  return L.cx - w / 2 + (w / LANES) * (lane + 0.5)
}

function sizeCanvas() {
  const canvas = els.canvas
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  const w = Math.max(1, Math.round(canvas.clientWidth * dpr))
  const h = Math.max(1, Math.round(canvas.clientHeight * dpr))
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h }
  ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0)
  return layout(canvas.clientWidth, canvas.clientHeight)
}

function draw(beat) {
  if (!ctx2d || !els.canvas.clientWidth) return
  const L = sizeCanvas()
  const c = ctx2d
  const now = performance.now() / 1000
  const phase = ((beat % 1) + 1) % 1
  const pulse = open.phase === 'playing' && beat > -SET.countIn ? Math.pow(1 - phase, 3) : 0
  const crowd = open.set.crowd
  const section = beat >= 0 ? sectionAt(Math.floor(beat / 4), open.set.bars) : 'intro'
  const hot = section === 'drop' ? 1 : section === 'build' ? 0.6 : 0.35

  // The room: dark, purple, the lights going.
  const bg = c.createLinearGradient(0, 0, 0, L.height)
  bg.addColorStop(0, '#1d0b2b')
  bg.addColorStop(0.55, '#0e0718')
  bg.addColorStop(1, '#06040b')
  c.fillStyle = bg
  c.fillRect(0, 0, L.width, L.height)
  c.save()
  c.globalCompositeOperation = 'lighter'
  for (let i = 0; i < 4; i++) {
    const fromX = i % 2 ? L.width * 0.08 : L.width * 0.92
    const sway = reduced ? 0.25 : Math.sin(now * (0.5 + i * 0.13) + i * 1.7) * 0.55
    const angle = Math.PI / 2 + (i % 2 ? -0.45 : 0.45) + sway
    const reach = L.height * 1.1
    const spread = 0.12
    c.fillStyle = hexA(LANE_COLORS[i % LANES], (0.05 + 0.07 * pulse * hot) * (0.6 + crowd * 0.6))
    c.beginPath()
    c.moveTo(fromX, -10)
    c.lineTo(fromX + Math.cos(angle - spread) * reach, -10 + Math.sin(angle - spread) * reach)
    c.lineTo(fromX + Math.cos(angle + spread) * reach, -10 + Math.sin(angle + spread) * reach)
    c.closePath()
    c.fill()
  }
  c.restore()
  drawCrowd(c, L, beat, now, crowd, pulse)

  // The highway: three lanes from the crowd down to the decks.
  const top = project(L, SET.leadSeconds)
  const bottom = project(L, 0)
  c.fillStyle = 'rgba(8, 6, 16, 0.78)'
  c.beginPath()
  c.moveTo(L.cx - top.w / 2, top.y)
  c.lineTo(L.cx + top.w / 2, top.y)
  c.lineTo(L.cx + bottom.w / 2, bottom.y)
  c.lineTo(L.cx - bottom.w / 2, bottom.y)
  c.closePath()
  c.fill()
  c.lineWidth = 1
  for (let lane = 0; lane <= LANES; lane++) {
    c.strokeStyle = lane === 0 || lane === LANES ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.1)'
    c.beginPath()
    c.moveTo(L.cx - top.w / 2 + (top.w / LANES) * lane, top.y)
    c.lineTo(L.cx - bottom.w / 2 + (bottom.w / LANES) * lane, bottom.y)
    c.stroke()
  }
  // Bar lines slide down with the music, so the beat is something you can see.
  const spb = secondsPerBeat(open.set)
  for (let k = Math.ceil(beat); k < beat + SET.leadSeconds / spb + 1; k++) {
    const ahead = (k - beat) * spb
    if (ahead > SET.leadSeconds) break
    const { y, w } = project(L, ahead)
    c.strokeStyle = k % 4 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.07)'
    c.lineWidth = k % 4 === 0 ? 2 : 1
    c.beginPath(); c.moveTo(L.cx - w / 2, y); c.lineTo(L.cx + w / 2, y); c.stroke()
  }

  // The line: where a record meets the deck. It thumps on the beat.
  c.strokeStyle = `rgba(255, 244, 220, ${0.45 + 0.5 * pulse})`
  c.lineWidth = 3 + pulse * 2
  c.beginPath(); c.moveTo(L.cx - bottom.w / 2, bottom.y); c.lineTo(L.cx + bottom.w / 2, bottom.y); c.stroke()
  for (let lane = 0; lane < LANES; lane++) {
    const x = laneX(L, bottom.w, lane)
    const r = (bottom.w / LANES) * 0.3
    const flash = open.flashes[lane]
    const age = now - flash.at
    c.strokeStyle = hexA(LANE_COLORS[lane], 0.55 + 0.35 * pulse)
    c.lineWidth = 3
    c.beginPath(); c.arc(x, bottom.y, r, 0, Math.PI * 2); c.stroke()
    if (age < 0.3 && flash.grade !== 'tap') {
      const u = age / 0.3
      c.strokeStyle = flash.grade === 'miss' ? `rgba(255, 90, 90, ${1 - u})` : hexA(LANE_COLORS[lane], 1 - u)
      c.lineWidth = 4 * (1 - u) + 1
      c.beginPath(); c.arc(x, bottom.y, r * (1 + u * 0.9), 0, Math.PI * 2); c.stroke()
    } else if (age < 0.12) {
      c.fillStyle = 'rgba(255,255,255,0.18)'
      c.beginPath(); c.arc(x, bottom.y, r, 0, Math.PI * 2); c.fill()
    }
    if (age < 0.55 && flash.grade && flash.grade !== 'tap') {
      const u = age / 0.55
      c.globalAlpha = 1 - u
      c.fillStyle = flash.grade === 'miss' ? '#ff8a8a' : flash.grade === 'perfect' ? '#ffffff' : LANE_COLORS[lane]
      c.font = '700 15px "Avenir Next", Avenir, "Segoe UI", sans-serif'
      c.textAlign = 'center'
      c.fillText(GRADE_WORDS[flash.grade], x, bottom.y - r - 10 - u * 18)
      c.globalAlpha = 1
    }
  }

  // The records.
  for (const note of visibleNotes(open.set, beat)) {
    const { y, w } = project(L, note.ahead)
    const x = laneX(L, w, note.lane)
    const r = (w / LANES) * 0.3
    drawRecord(c, x, y, r, LANE_COLORS[note.lane], note.grade === 'miss', now)
  }

  // Count-in, the combo, a shout from the floor.
  // GO holds for the first beat of the set, then the deck is clear.
  if (open.phase === 'playing') setCall(beat < -SET.countIn ? 'GET READY' : beat < 0 ? String(Math.ceil(-beat)) : beat < 1 ? 'GO' : '')
  const combo = open.set.combo
  if (combo >= 5 && open.phase === 'playing') {
    c.fillStyle = '#fff3dd'
    c.font = '700 13px "Avenir Next", Avenir, "Segoe UI", sans-serif'
    c.textAlign = 'center'
    const mult = Math.min(SET.maxMultiplier, 1 + Math.floor(combo / SET.comboStep))
    c.fillText(`${combo} IN A ROW${mult > 1 ? ` · ×${mult}` : ''}`, L.cx, top.y - 8)
  }
  if (open.shout && now - open.shout.at < 1.6) {
    const u = (now - open.shout.at) / 1.6
    c.globalAlpha = Math.min(1, (1 - u) * 2)
    c.fillStyle = '#ffd27a'
    c.font = 'italic 700 16px "Avenir Next", Avenir, "Segoe UI", sans-serif'
    c.textAlign = 'center'
    c.fillText('“' + open.shout.text + '”', L.cx, L.topY * 0.5 + 10)
    c.globalAlpha = 1
  }
}

function drawCrowd(c, L, beat, now, crowd, pulse) {
  const count = Math.max(9, Math.round(L.width / 34))
  const baseY = L.topY + 6
  const bounce = reduced ? 0 : (0.25 + crowd) * 5
  c.fillStyle = '#2a1238'
  for (let i = 0; i < count; i++) {
    const x = (i + 0.5) * (L.width / count) + Math.sin(i * 7.3) * 6
    const lag = (i * 0.37) % 1
    const bob = Math.max(0, Math.sin((beat + lag) * Math.PI * 2)) * bounce
    const y = baseY - bob - (i % 3) * 3
    // Shoulders, a head, and when the room is up, hands.
    c.beginPath()
    c.ellipse(x, y + 12, 13, 10, 0, Math.PI, 0)
    c.fill()
    c.beginPath(); c.arc(x, y - 3, 6.5, 0, Math.PI * 2); c.fill()
    if (crowd > 0.7 && (i * 5) % 3 === 0) {
      c.strokeStyle = '#2a1238'
      c.lineWidth = 3.5
      c.lineCap = 'round'
      const lift = 10 + bob * 0.8 + pulse * 3
      c.beginPath(); c.moveTo(x - 9, y + 4); c.lineTo(x - 13, y - lift); c.moveTo(x + 9, y + 4); c.lineTo(x + 13, y - lift); c.stroke()
    }
  }
}

function drawRecord(c, x, y, r, color, missed, now) {
  c.save()
  c.globalAlpha = missed ? 0.35 : 1
  c.fillStyle = '#0b0b0f'
  c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill()
  c.strokeStyle = 'rgba(255,255,255,0.12)'
  c.lineWidth = 1
  for (const k of [0.82, 0.66]) { c.beginPath(); c.arc(x, y, r * k, 0, Math.PI * 2); c.stroke() }
  c.fillStyle = missed ? '#5a4a4a' : color
  c.beginPath(); c.arc(x, y, r * 0.38, 0, Math.PI * 2); c.fill()
  c.fillStyle = '#0b0b0f'
  c.beginPath(); c.arc(x, y, Math.max(1.2, r * 0.07), 0, Math.PI * 2); c.fill()
  // A glint that turns with the record.
  const turn = now * 6
  c.strokeStyle = 'rgba(255,255,255,0.35)'
  c.lineWidth = Math.max(1, r * 0.08)
  c.beginPath(); c.arc(x, y, r * 0.74, turn, turn + 0.7); c.stroke()
  if (!missed) {
    c.strokeStyle = color
    c.lineWidth = 2
    c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.stroke()
  }
  c.restore()
}

function hexA(hex, alpha) {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`
}

// -------------------------------------------------------------- smokes ---

/** Read-only, for smokes and audits. */
export function setTimeSnapshot() {
  if (!open) return { open: false }
  const s = open.set
  return {
    open: true, phase: open.phase, clock: open.clock?.source || null,
    beat: open.clock && open.phase === 'playing' ? setBeat() : open.lastBeat,
    bpm: s.bpm, notes: s.notes.length, next: s.next,
    perfect: s.perfect, good: s.good, miss: s.miss, combo: s.combo,
    crowd: s.crowd, status: s.status, summary: open.summary,
    length: lengthBeats(s), station: open.station?.id || null,
  }
}

/** Smokes: press a lane now, exactly as a tap would. */
export function debugSetTimePress(lane) {
  press(lane)
  return setTimeSnapshot()
}

/** Smokes: start the set and play it to the end, clean or with hands off. */
export function debugPlaySetTime(how = 'clean') {
  if (!open) return null
  if (open.phase === 'ready') begin()
  const s = open.set
  if (how === 'clean') {
    for (const note of s.notes) tapLane(s, note.lane, note.beat)
    stepSet(s, lengthBeats(s))
  } else {
    stepSet(s, lengthBeats(s))
  }
  updateMeter()
  endSet()
  return setTimeSnapshot()
}

export const SET_TIME_LANES = LANE_NAMES
