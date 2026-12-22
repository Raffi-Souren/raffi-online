/**
 * RAFFI WORLD — SET TIME on screen: the decks at THE CLUB, records sliding
 * down three lanes, the room above them. The band plays UNION ST STRUT
 * (set-time-song.js) and every record is one of its hits: Deck A the bass,
 * FX the snare, Deck B the keys and horns. The set keeps time on the sound
 * as you hear it, so a record crosses the line as its hit comes out of the
 * speaker. Miss one and that deck's part drops out until your next hit.
 * Rules in set-time-core.js; the mission hears how it went through `onEnd`.
 */
import { bus, clamp } from '../engine/state.js'
import {
  audioTime, audioHeardTime, startTrack, holdTrack, resumeTrack, stopTrack, setTrackLane,
  requestMusicFocus, playSfx,
} from '../engine/audio.js'
import { resetInput } from '../engine/input.js'
import {
  LANES, SET, createSet, tapLane, stepSet, visibleNotes, setSummary,
  crowdBars, resumeShift, secondsPerBeat, lengthBeats, sectionAt,
} from './set-time-core.js'
import { openCypher, updateCypher, cypherFrame, closeCypher } from './cypher.js'
import { floorResponse, clubChart, clubBar } from './club-core.js'
import { SONG, barEvents } from './set-time-song.js'
import { B_SIDES, instrumentsFor } from './dig-core.js'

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
// Sound sync: how much later than the browser thinks the sound reaches you
// (Bluetooth speakers and headphones add a lot). Kept per device.
const SYNC_KEY = 'raffi-world-set-sync'
const SYNC_RANGE = [-150, 300]
let syncMs = 0

let els = null
let ctx2d = null
let open = null          // { set, phase, clock, onEnd, ... } while the overlay is up
let reduced = false

function $(id) { return document.getElementById(id) }

export function initSetTime() {
  els = {
    root: $('set-time'), canvas: $('st-view'), bar: $('st-bar-count'), meter: $('st-meter'),
    station: $('st-station'), pause: $('st-pause'), call: $('st-call'), pads: $('st-pads'),
    booking: $('st-booking'), back: $('st-back'), heading: $('st-ready-title'),
    ready: $('st-ready'), start: $('st-start'), readyLine: $('st-ready-line'),
    paused: $('st-paused'), resume: $('st-resume'), leave: $('st-leave'),
    result: $('st-result'), resultTitle: $('st-result-title'), grade: $('st-grade'),
    stats: $('st-stats'), resultLine: $('st-result-line'), cont: $('st-continue'),
    syncDown: $('st-sync-down'), syncUp: $('st-sync-up'), syncValue: $('st-sync-value'),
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
  els.cypher = $('st-cypher')
  els.cypher?.addEventListener('click', () => {
    if (!open?.bookings || open.phase !== 'ready') return
    els.root.classList.add('hidden')
    openCypher(() => {
      els.root.classList.remove('hidden')
      els.cypher.focus({ preventScroll: true })
    })
  })
  els.booking?.addEventListener('change', chooseBooking)
  els.back?.addEventListener('click', leaveReady)
  els.start?.addEventListener('click', () => begin())
  els.pause?.addEventListener('click', () => pause())
  els.resume?.addEventListener('click', () => resume())
  els.leave?.addEventListener('click', () => walkOff())
  els.cont?.addEventListener('click', () => finish())
  try { syncMs = clampSync(Number(localStorage.getItem(SYNC_KEY)) || 0) } catch {}
  els.syncDown?.addEventListener('click', () => setSync(syncMs - 10))
  els.syncUp?.addEventListener('click', () => setSync(syncMs + 10))
  showSync()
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
 * Street sets can also walk away before the count-in.
 */
export function openSetTime({ bars = SET.bars, venue = 'THE CLUB', onEnd = null, bookings = null, best = {}, sides = [], street = false } = {}) {
  if (!els?.root || open) return false
  // The band takes the room: the desktop's mix gives way, and the station
  // waits while the song plays (audio.js), then comes back as it was.
  requestMusicFocus()
  open = {
    bookings, best, street, slot: null, instruments: instrumentsFor(sides),
    set: createSet({ bpm: SONG.bpm, bars }),
    phase: 'ready',
    clock: null,
    onEnd,
    venue,
    timing: { sum: 0, count: 0 },
    flashes: Array.from({ length: LANES }, () => ({ at: -9, grade: null })),
    shouted: new Set(),
    shout: null,
    padPressed: [],
    lastBeat: -SET.countIn,
    endedAt: 0,
    summary: null,
  }
  if (els.station) els.station.textContent = `${venue} · ${SONG.title} · ${SONG.bpm} BPM`
  if (els.readyLine && !street) els.readyLine.textContent = `${bars} bars of ${titleCase(SONG.title)}. Every record is a hit in the band: Deck A the bass, FX the snare, Deck B the keys and horns. Hit each one as it lands and the part plays; miss and it drops out. Keep the room up.${sides.length ? ` B-sides in tonight: ${sides.map((side) => B_SIDES[side].name).join(', ')}.` : ''}`
  for (const label of els.root.querySelectorAll('.st-kicker')) label.textContent = 'SET TIME · ' + venue
  for (const label of els.root.querySelectorAll('.st-crowd span')) label.textContent = street ? 'BLOCK' : 'ROOM'
  for (const label of els.paused.querySelectorAll('p')) label.textContent = street
    ? 'The block’s still dancing. You’ll come back in a bar before where you stopped.'
    : 'The room’s still dancing. You’ll come back in a bar before where you stopped.'
  els.root.classList.toggle('live-booth', !!bookings || street)
  els.cypher.hidden = els.booking.hidden = !bookings
  els.back.hidden = !bookings && !street
  els.back.textContent = street ? 'Back to Bedford' : 'Back to the floor'
  els.heading.textContent = bookings ? 'Pick your set' : 'Your set.'
  if (street) {
    els.heading.textContent = 'The block is yours.'
    els.readyLine.textContent = `${bars} bars of ${titleCase(SONG.title)} on Bedford Street. Tap Deck A for bass, FX for the backbeat and Deck B for melody as each record lands. The Engineer is rolling tape.${sides.length ? ' B-sides on deck · ' + sides.map(side => B_SIDES[side].name).join(', ') + '.' : ''}`
  }
  if (bookings) {
    els.booking.replaceChildren(...bookings.map(s => new Option(titleCase(s.title) + ' · ' + s.bpm + ' BPM', s.id)))
    chooseBooking()
  }
  els.root.classList.remove('hidden')
  show(els.ready, true)
  show(els.paused, false)
  show(els.result, false)
  setCall('')
  updateMeter()
  updateBarCount(-SET.countIn)
  resetInput()
  els.ready.scrollTop = 0
  requestAnimationFrame(() => (bookings ? els.booking : els.start)?.focus({ preventScroll: true }))
  bus.emit('set-time', { event: 'open' })
  return true
}

function leaveReady() {
  if (open?.phase !== 'ready') return
  const { street, onEnd, bookings } = open
  if (street || bookings) closeSetTime()
  if (street) onEnd?.({ status: 'walked' })
}

function chooseBooking() {
  if (!open?.bookings || open.phase !== 'ready') return
  const slot = open.bookings.find(s => s.id === els.booking.value) || open.bookings[0]
  open.slot = slot
  open.set = createSet(slot)
  open.set.notes = clubChart(slot)
  const high = open.best[slot.id]
  els.station.textContent = open.venue + ' · ' + slot.title + ' · ' + slot.bpm + ' BPM'
  els.readyLine.textContent = slot.bars + ' bars · ' + Math.round(slot.bars * 240 / slot.bpm) + ' sec · $' + slot.fee +
    ' for holding the room' + (high ? ' · Best ' + high.toLocaleString('en-US') : '') +
    '. Play bass on A, the backbeat on FX and the melody on B.'
}

/** Closes without a verdict (the mission was torn down underneath it). */
export function closeSetTime() {
  if (!open) return
  closeCypher()
  els.root.classList.remove('live-booth')
  open = null
  els.root?.classList.add('hidden')
  stopTrack(0.3)
  resetInput()
}

function show(el, on) {
  if (!el) return
  el.classList.toggle('hidden', !on)
  el.setAttribute('aria-hidden', on ? 'false' : 'true')
}

// ------------------------------------------------------------- the clock ---

/**
 * Where the set is, in beats from its first downbeat (negative during the
 * count-in). With sound it reads the song's clock as you hear it, less your
 * sound sync; without, the frame clock.
 */
function setBeat() {
  const clock = open.clock
  let t = clock.source === 'audio' ? audioHeardTime() : performance.now() / 1000
  // The audio is suspended (the tab went away): hold where it was.
  if (t === null) t = clock.last ?? clock.origin
  clock.last = t
  const sync = clock.source === 'audio' ? syncMs / 1000 : 0
  return (t - sync - clock.origin) * open.set.bpm / 60
}

/** The song's description for the audio engine: a bar of stick clicks, then the set. */
function trackSpec() {
  const { slot, set: { bars } } = open
  return { bpm: open.set.bpm, firstBar: -1, lastBar: bars - 1, lanes: LANES, instruments: open.instruments, events: (bar) => slot ? clubBar(slot, bar) : barEvents(bar, bars) }
}

function begin() {
  if (!open || open.phase !== 'ready') return
  // The sticks count a bar in, starting a moment after the tap.
  const lead = 0.25 + SET.countIn * secondsPerBeat(open.set)
  const now = audioTime()
  if (now !== null && startTrack(trackSpec(), now + lead)) open.clock = { source: 'audio', origin: now + lead }
  else open.clock = { source: 'own', origin: performance.now() / 1000 + lead }
  open.phase = 'playing'
  show(els.ready, false)
  els.pause?.removeAttribute('disabled')
  bus.emit('set-time', { event: 'start', clock: open.clock.source })
}

function pause() {
  if (!open || open.phase !== 'playing') return
  open.phase = 'paused'
  open.pausedAt = setBeat()
  holdTrack()
  show(els.paused, true)
  requestAnimationFrame(() => els.resume?.focus({ preventScroll: true }))
}

function resume() {
  if (!open || open.phase !== 'paused') return
  // Pick up a count-in before where it stopped, on the music's bar lines.
  const shift = resumeShift(open.pausedAt, setBeat())
  open.clock.origin += shift * secondsPerBeat(open.set)
  if (open.clock.source === 'audio') {
    resumeTrack(open.clock.origin)
    // A fresh start after a break: the whole band is back in.
    for (let lane = 0; lane < LANES; lane++) setTrackLane(lane, true)
  }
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
    // No click of its own: the hit is the band's, already on the beat. A part
    // that dropped out comes back in on this record (on its beat, if the tap
    // beat the sound out of the speaker).
    if (open.clock.source === 'audio') setTrackLane(lane, true, open.clock.origin + result.note.beat * secondsPerBeat(open.set) - 0.004)
    open.timing.sum += result.offset
    open.timing.count++
    const combo = open.set.combo
    const shout = SHOUTS[combo]
    if (shout && !open.shouted.has(combo)) { open.shouted.add(combo); open.shout = { text: shout, at: flash.at } }
  }
  updateMeter()
}

function onKey(event) {
  if (!open || cypherFrame()) return
  const code = event.code
  if (code === 'Escape' || code === 'KeyP') {
    event.preventDefault(); event.stopImmediatePropagation()
    if (open.phase === 'ready' && code === 'Escape') return leaveReady()
    if (!event.repeat) { if (open.phase === 'paused') resume(); else if (open.phase === 'playing') pause() }
    return
  }
  if (open.phase === 'ready' || open.phase === 'paused' || open.phase === 'result') {
    if (event.target === els.booking) return void event.stopImmediatePropagation()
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
  if (cypherFrame()) return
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
export function liveFloor() {
  if (open?.street) return floorResponse(open.set, open.lastBeat)
  if (!open?.bookings) return null
  return cypherFrame() || (open.phase === 'playing' ? floorResponse(open.set, open.lastBeat) : null)
}

export function updateSetTime() {
  if (cypherFrame()) return updateCypher()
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
      // That deck's part drops out of the mix until the next hit on it.
      setTrackLane(note.lane, false)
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
  // A cleared set lets the last chord ring; anything else lifts the needle.
  stopTrack(cleared ? 0.8 : 0.12)
  const timing = open.timing.count >= 12 ? Math.round((open.timing.sum / open.timing.count) * 1000) : null
  if (els.resultTitle && !open.street) els.resultTitle.textContent = cleared ? (summary.grade === 'S' || summary.grade === 'A' ? 'THE ROOM WENT OFF' : 'YOU HELD THE ROOM') : summary.status === 'walked' ? 'YOU WALKED OFF' : 'THE ROOM EMPTIED'
  if (els.grade) { els.grade.textContent = summary.grade; els.grade.dataset.grade = summary.grade }
  if (els.stats) {
    els.stats.innerHTML = ''
    const rows = [['Clean', summary.perfect], ['OK', summary.good], ['Missed', summary.miss], ['Best run', summary.bestCombo], ['Score', summary.score.toLocaleString('en-US')]]
    if (timing !== null) rows.push(['Timing', Math.abs(timing) < 10 ? 'on the beat' : `${Math.abs(timing)} ms ${timing > 0 ? 'late' : 'early'}`])
    for (const [label, value] of rows) {
      const row = document.createElement('div')
      const dt = document.createElement('dt'); dt.textContent = label
      const dd = document.createElement('dd'); dd.textContent = String(value)
      row.append(dt, dd)
      els.stats.append(row)
    }
  }
  // Late (or early) by the same amount all set long is the sound, not the hands.
  const drift = open.clock?.source === 'audio' && timing !== null && Math.abs(timing) >= 30
    ? ` You hit ${Math.abs(timing)} ms ${timing > 0 ? 'late' : 'early'} on average: if that's the speaker, set Sound sync to ${formatSync(clampSync(syncMs + timing))} next time.`
    : ''
  if (els.resultLine && !open.street) els.resultLine.textContent = (cleared
    ? `${Math.round(summary.hit * 100)}% of the records on the beat.`
    : summary.status === 'walked' ? 'The decks are still warm. Try again from the club door.' : 'The floor thinned out. Take the booth again from the club door.') + drift
  if (open.slot && els.resultLine) {
    els.resultLine.textContent = (cleared ? open.slot.title + ' · +$' + open.slot.fee + ' · ' +
      Math.round(summary.hit * 100) + '% on the beat.' : 'The booth is yours for another try.') + drift
  }
  if (open.street) {
    const steppedAway = summary.status === 'walked'
    els.resultTitle.textContent = steppedAway ? 'YOU STEPPED AWAY' : cleared ? 'BEDFORD WENT OFF' : 'THE FLOOR THINNED OUT'
    els.resultLine.textContent = steppedAway ? 'The decks will be here when you come back.' :
      (cleared ? Math.round(summary.hit * 100) + '% on the beat. ' : '') + 'The Engineer caught it on tape.' + drift
  }
  if (els.cont) els.cont.textContent = open.street ? 'Back to Bedford' : open.slot ? 'Back to the floor' : 'Continue'
  show(els.result, true)
  playSfx(cleared ? 'crowd-cheer' : 'deck-miss')
  requestAnimationFrame(() => els.cont?.focus({ preventScroll: true }))
  bus.emit('set-time', { event: 'end', summary })
}

function finish() {
  if (!open || open.phase !== 'result') return
  const { onEnd, summary, slot } = open
  closeSetTime()
  onEnd?.(summary, slot)
}

// ----------------------------------------------------------------- HUD ---

function setCall(text) {
  if (els?.call && els.call.textContent !== text) els.call.textContent = text
}

function updateMeter() {
  if (!open || !els.meter) return
  const bars = crowdBars(open.set.crowd)
  els.meter.style.setProperty('--bars', String(bars))
  els.meter.setAttribute('aria-label', `${open.street ? 'Block' : 'Room'} ${bars} of 5`)
  els.meter.dataset.low = bars <= 1 ? '1' : '0'
}

function clampSync(ms) {
  return clamp(Math.round((Number(ms) || 0) / 10) * 10, SYNC_RANGE[0], SYNC_RANGE[1])
}

function formatSync(ms) {
  return `${ms > 0 ? '+' : ms < 0 ? '−' : ''}${Math.abs(ms)} ms`
}

function setSync(ms) {
  syncMs = clampSync(ms)
  try { localStorage.setItem(SYNC_KEY, String(syncMs)) } catch {}
  showSync()
}

function showSync() {
  if (els?.syncValue) els.syncValue.textContent = formatSync(syncMs)
  if (els?.syncDown) els.syncDown.disabled = syncMs <= SYNC_RANGE[0]
  if (els?.syncUp) els.syncUp.disabled = syncMs >= SYNC_RANGE[1]
}

function titleCase(text) {
  return text.toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase())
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
  const topY = Math.max(64, height * (open?.bookings || open?.street ? .37 : .16))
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

  if (open.bookings || open.street) {
    c.clearRect(0, 0, L.width, L.height)
  } else {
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
  }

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
  // The sticks count it in, one to four, and the band comes in on the one.
  if (open.phase === 'playing') setCall(beat < -SET.countIn ? 'GET READY' : beat < 0 ? String(Math.floor(beat) + SET.countIn + 1) : beat < 1 ? 'GO' : '')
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
    open: true, phase: open.phase, clock: open.clock?.source || null, song: open.slot?.id ?? SONG.id, sync: syncMs,
    beat: open.clock && open.phase === 'playing' ? setBeat() : open.lastBeat,
    bpm: s.bpm, notes: s.notes.length, next: s.next,
    perfect: s.perfect, good: s.good, miss: s.miss, combo: s.combo,
    crowd: s.crowd, status: s.status, summary: open.summary,
    length: lengthBeats(s),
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
