/**
 * RAFFI WORLD — captioned conversations and calls.
 *
 * Dialogue stays in dialogue.json. This module only owns presentation:
 * speaker colour, typewriter timing, queueing, and the two-press "finish text
 * / advance" rhythm used by handheld RPGs.
 *
 * Two weights. A line the player must read (a briefing, or a mission result
 * on foot) is the full text box and waits for NEXT; it goes to the front of
 * the line, so it never surfaces late in the middle of a drive. Everything
 * else passes through as a subtitle: the speaker inline, a line or two, gone
 * in a few seconds. Chatter (pursuit barks) only plays into silence, tips play
 * once a session, and no more than a few passing lines ever wait.
 */

import { bus, data, device, state } from '../engine/state.js'

let els = {}
let queue = []
let current = null
let visibleCharacters = 0
let holdTimer = 0
/** Lines (or groups) queued with `once`, so a tip is never repeated in a session. */
const shownOnce = new Set()
/** Passing lines that may wait behind the one showing. */
const MAX_WAITING = 3
/**
 * The box keeps its look and its words until it has faded out. The browser says
 * when that is (style.css, 0.14 s): on a machine that falls behind, the game's
 * clock gets there first. This is only for a browser that never says.
 */
const FADE = 1
let fading = 0

export function initDialogue(elements) {
  els = elements
  els.root?.addEventListener?.('transitionend', (event) => {
    if (event.target === els.root && event.propertyName === 'opacity' && fading > 0) clearBox()
  })
  els.replies?.querySelectorAll('button').forEach((button, i) => {
    button.addEventListener('click', event => {
      event.stopPropagation()
      chooseReply(i)
    })
  })
  els.next?.addEventListener('click', (event) => {
    event.stopPropagation()
    advanceDialogue()
  })
  bus.on('dialogue', (payload) => {
    if (typeof payload === 'string') queueDialogue([{ text: payload }])
    else if (payload?.id) queueDialogue(payload.id, payload)
    else if (payload?.text) queueDialogue([{ text: payload.text, ...payload }], payload)
  })
  bus.on('subtitle', (text) => queueDialogue([{ text }], { duration: 3.4 }))
}

/**
 * Queues lines (ids from dialogue.json or inline {text}). Options: blocking,
 * duration, onComplete, substitutions; `once` (true or a key) plays the lines
 * only the first time in a session; `ambient` drops them unless nothing else
 * is showing or waiting.
 */
export function queueDialogue(lineIds, options = {}) {
  const items = Array.isArray(lineIds) ? lineIds : [lineIds]
  if (options.once) {
    const key = options.once === true ? items.map((item) => typeof item === 'string' ? item : item?.text).join('|') : String(options.once)
    if (shownOnce.has(key)) return
    shownOnce.add(key)
  }
  if (options.ambient && (current || queue.length)) return
  const resolved = items
    .map((item) => resolveLine(item, options))
    .filter((item) => item?.text)
  const lines = resolved.map((line, i) => ({
    ...line,
    replies: options.replies,
    kicker: options.kicker,
    neighbor: options.neighbor,
    blocking: options.blocking ?? line.blocking ?? false,
    duration: options.duration ?? line.duration ?? null,
    onComplete: i === resolved.length - 1 ? options.onComplete || null : null,
  }))
  if (!lines.length) {
    options.onComplete?.()
    return
  }
  const followUps = []
  if (lines.some((line) => line.blocking)) {
    // A line to read goes first. Passing lines, on screen or waiting, give
    // way; any follow-up one carries runs once the line to read is up.
    for (const item of [current, ...queue]) {
      if (item && !item.blocking && item.onComplete) followUps.push(item.onComplete)
    }
    queue = queue.filter((item) => item.blocking)
    if (current && !current.blocking) current = null
    queue.push(...lines)
  } else {
    queue.push(...lines)
    // Never a backlog of stale passing lines: keep the newest few.
    let passing = queue.filter((item) => !item.blocking && !item.onComplete).length
    while (passing > MAX_WAITING) {
      const index = queue.findIndex((item) => !item.blocking && !item.onComplete)
      queue.splice(index, 1)
      passing--
    }
  }
  if (!current) showNext()
  for (const followUp of followUps) followUp()
}

function resolveLine(item, options) {
  if (typeof item === 'string') {
    const source = data.dialogue.lines[item]
    if (!source) return null
    return buildLine(source, options)
  }
  return buildLine(item || {}, options)
}

function buildLine(source, options) {
  const substitutions = options.substitutions || {}
  const raw = (device.touch && source.touch) || source.subtitle || source.text || ''
  const text = String(raw).replace(/\{(\w+)\}/g, (_, key) => substitutions[key] ?? '')
  const speaker = source.speaker || options.speaker || null
  const speakerData = data.dialogue?.speakers?.[speaker] || null
  return {
    text,
    speaker,
    label: source.label || speakerData?.label || options.label || 'RAFFI WORLD',
    accent: source.accent || speakerData?.accent || options.accent || '#39E6FF',
    delivery: source.delivery || options.delivery || 'caption',
    blocking: source.blocking,
    duration: source.duration,
  }
}

function showNext() {
  current = queue.shift() || null
  if (!current) {
    hideBox()
    return
  }

  fading = 0
  visibleCharacters = 0
  // Passing lines hold for a reading pace and go; lines to read wait for NEXT.
  holdTimer = current.duration || (current.blocking
    ? Math.max(3.2, Math.min(7.5, 1.8 + current.text.length / 18))
    : Math.max(2.2, Math.min(5.2, 1.2 + current.text.length / 24)))
  els.root?.classList.add('show')
  bus.emit('dialogue-state', true, !!current.blocking)
  els.root?.classList.toggle('call', current.delivery === 'call')
  els.root?.classList.toggle('caption', !current.blocking)
  els.root?.style.setProperty('--speaker-accent', current.accent)
  if (els.kicker) els.kicker.textContent = current.kicker || (current.delivery === 'call' ? 'INCOMING CALL' : 'DIALOGUE')
  if (els.replies) {
    els.replies.hidden = !current.replies
    if (current.replies) els.replies.querySelectorAll('span').forEach((el, i) => { el.textContent = current.replies[i] })
  }
  els.root?.classList.toggle('chatting', !!current.neighbor)
  if (els.speaker) els.speaker.textContent = current.label
  // Paint a stable line on phones. The timing below still owns every
  // callback and the first tap on a briefing still finishes its text.
  if (els.text) els.text.textContent = device.touch && !current.blocking ? current.text : ''
  if (els.next) els.next.classList.remove('ready')
  if (els.next) els.next.hidden = !current.blocking || !!current.replies
  if (current.replies) {
    visibleCharacters = current.text.length
    if (els.text) els.text.textContent = current.text
  }
}

// A blocking call must finish typing even on a slow renderer. Limit the
// jump after tab suspension. Passing lines still use the animation clock
// because their expiry can trigger an offer or another queued action.
export function updateDialogueFrame(realDt) {
  updateDialogue(Math.min(realDt, current?.blocking ? 0.25 : 0.05))
}

export function updateDialogue(dt) {
  if (!current) {
    if (fading > 0 && (fading -= dt) <= 0) clearBox()
    return
  }
  if (visibleCharacters < current.text.length) {
    // The box types like a handheld RPG; a subtitle is all but instant.
    visibleCharacters = Math.min(current.text.length, visibleCharacters + dt * (current.blocking ? 44 : 140))
    if (els.text && (!device.touch || current.blocking)) els.text.textContent = current.text.slice(0, Math.floor(visibleCharacters))
    if (visibleCharacters >= current.text.length) els.next?.classList.add('ready')
    return
  }

  if (!current.blocking) {
    holdTimer -= dt
    if (holdTimer <= 0) finishCurrent()
  }
}

/** First press completes typing; second press advances. */
export function advanceDialogue() {
  if (!current) return false
  if (visibleCharacters < current.text.length) {
    visibleCharacters = current.text.length
    if (els.text) els.text.textContent = current.text
    els.next?.classList.add('ready')
    return true
  }
  finishCurrent()
  return true
}

export function dialogueNeighbor() { return current?.neighbor || null }
export function choosingReply() { return !!current?.replies }
export function chooseReply(index) {
  if (state.paused || !Number.isInteger(index) || !current?.replies?.[index]) return false
  finishCurrent(index)
  return true
}

function finishCurrent(index) {
  const callback = current?.onComplete
  current = null
  if (callback) {
    if (index === undefined) callback()
    else callback(index)
  }
  if (!current) showNext()
}

function hideBox() {
  if (els.replies) els.replies.hidden = true
  els.root?.classList.remove('show')
  // Replies sit under a street conversation, so both leave together.
  if (els.root?.classList.contains?.('chatting')) clearBox()
  else fading = FADE
  bus.emit('dialogue-state', false, false)
}

function clearBox() {
  fading = 0
  els.root?.classList.remove('call', 'caption', 'chatting')
  if (els.text) els.text.textContent = ''
}

export function isDialogueBlocking() {
  return !!current?.blocking
}

export function isDialogueActive() {
  return !!current
}

/**
 * A drill starts clean: passing street lines, on screen or waiting, give way
 * at once instead of following the player into the room. A line to read
 * stays, and a follow-up a dropped line carries still runs. Pass a speaker
 * to retire only their lines when they leave.
 */
export function clearPassingDialogue(speaker) {
  const drop = item => item && !item.blocking && (!speaker || item.speaker === speaker)
  const followUps = []
  for (const item of [current, ...queue]) {
    if (drop(item) && item.onComplete) followUps.push(item.onComplete)
  }
  queue = queue.filter(item => !drop(item))
  if (drop(current)) {
    current = null
    showNext()
    // A drill stops the street clock, and the fade with it.
    if (!speaker && !current && els.text) els.text.textContent = ''
  }
  for (const followUp of followUps) followUp()
}

/** Debug/audit hook; production flow advances through the normal input path. */
export function dismissDialogue() {
  queue = []
  current = null
  hideBox()
}
