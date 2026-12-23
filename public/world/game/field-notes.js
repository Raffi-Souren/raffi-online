/**
 * RAFFI WORLD — the notebook at runtime. Finishing a job hands you a slip:
 * what you did, the stickers you won and what it opened. People and places
 * teach you things too, and those go in the phone's Notes. A few also earn a
 * Night School card on the desktop, which reads this same save as the receipt.
 * Rules are in field-notes-core.js.
 */

import { bus, data, device, state } from '../engine/state.js'
import { toast } from './hud.js'
import { earn } from './life.js'
import { stampHandoffs } from './courier.js'
import { NOTES_KEY, addNote, clockTime, creditJob, emptyBook, nextSticker, readBook, readNote, recordRun, unread } from './field-notes-core.js'

/** Long enough to read on the move, in seconds of play. */
const SLIP_SECONDS = 11

let book = emptyBook()
/** Learned in the middle of a job: told on its slip, not over its action. */
let held = []
let slip = null
let slipUntil = 0
let waiting = null
let onUnread = () => {}

const config = () => data['field-notes']
const noteById = (id) => config().notes.find((note) => note.id === id)

export function initFieldNotes({ unreadChanged } = {}) {
  onUnread = unreadChanged || onUnread
  let raw = null
  try { raw = localStorage.getItem(NOTES_KEY) } catch { /* A private window starts with an empty book. */ }
  book = readBook(raw, config())
  bus.on('field-note', learn)
  onUnread(unread(book))
}

function keep(next) {
  if (next === book) return
  book = next
  try { localStorage.setItem(NOTES_KEY, JSON.stringify(book)) } catch { /* The book still works for this visit. */ }
  onUnread(unread(book))
}

function learn(id) {
  const note = noteById(id)
  if (!note || book.notes.includes(id)) return
  keep(addNote(book, id, config()))
  // The desktop can always read the save. This tells it now, and is all it
  // gets when storage is blocked.
  if (note.card && window.parent !== window) window.parent.postMessage({ type: 'raffi-world:lecture', note: id }, location.origin)
  held.push(note.title)
  if (!state.mission.active) tellNotes()
}

/** Says what you learned, once a job is out of the way. */
export function tellNotes() {
  if (held.length) toast('FIELD NOTE · ' + held[0] + (held.length > 1 ? ' +' + (held.length - 1) : '') + ' · IN YOUR PHONE', 4)
  held = []
}

/** Jobs finished before the notebook existed keep what they earned. */
export function creditJobs(ids) {
  let next = book
  for (const id of ids) {
    const job = config().jobs[id]
    if (job) next = readNote(addNote(creditJob(next, id, job), job.note, config()), job.note)
  }
  keep(next)
}

/** Scores a finished run and makes out its slip, to hand over once the line has been read. */
export function finishJob(run, { tip = '', opened = [] } = {}) {
  const job = config().jobs[run.mission.id]
  if (!job) return
  const result = recordRun(book, run.mission.id, job, run)
  keep(result.book)
  learn(job.note)
  const skill = result.fresh.filter((id) => id !== job.stickers[0].id)
  if (skill.length) earn(skill.length * config().stickerPay)
  const { got, best } = book.jobs[run.mission.id]
  waiting = {
    title: run.mission.name, did: job.did, tip, opened, notes: held,
    stamps: run.courier?.stamps,
    time: clockTime(run.elapsed), best: result.quicker ? 'BEST YET' : 'BEST ' + clockTime(best),
    // A set is as long as its song, so its time says nothing.
    timed: !run.rhythm,
    stickers: job.stickers.map(({ id, name, how }) => ({ name, how, got: got.includes(id), pay: skill.includes(id) ? config().stickerPay : 0 })),
  }
  held = []
}

/** Hands over the slip, as soon as nothing else fills the screen. */
export function showSlip() { if (waiting) waiting.ready = true }

function element(tag, text, className) {
  const node = document.createElement(tag)
  if (text) node.textContent = text
  if (className) node.className = className
  return node
}

function paintSlip({ title, did, stamps, tip, opened, notes, time, best, timed, stickers }) {
  if (!slip) {
    slip = element('section')
    slip.id = 'job-slip'
    slip.setAttribute('role', 'status')
    slip.addEventListener('click', hideSlip)
    document.getElementById('toast')?.after(slip)
  }
  const head = element('header')
  head.append(element('strong', title), element('b', timed ? time + ' · ' + best : ''))
  const list = element('ul')
  for (const { name, how, got, pay } of stickers) {
    const item = element('li')
    if (got) item.dataset.got = ''
    item.append(element('strong', name), element('span', pay ? 'New · +$' + pay : got ? '' : how))
    list.append(item)
  }
  const recap = element('p', did)
  if (stamps) {
    const clean = stamps.filter(tip => tip > 0).length
    recap.textContent = clean + ' clean · ' + (stamps.length - clean) + ' rushed'
    const strip = element('b')
    stampHandoffs(strip, stamps)
    recap.append(strip)
  }
  slip.replaceChildren(head, recap, list)
  const facts = [
    tip && ['Tips', tip],
    opened.length && ['Opened', opened.join(' · ')],
    notes.length && ['Phone note', notes[0] + (notes.length > 1 ? ' and ' + (notes.length - 1) + ' more' : '')],
  ].filter(Boolean)
  if (facts.length) {
    const more = element('dl')
    for (const [label, text] of facts) more.append(element('dt', label), element('dd', text))
    slip.append(more)
  }
  requestAnimationFrame(() => slip.classList.add('show'))
}

function hideSlip() {
  slipUntil = 0
  slip?.classList.remove('show')
}

/** Every step of play. The slip waits for the finale's card, and leaves when a new job starts. */
export function updateFieldNotes() {
  if (waiting?.ready && !document.getElementById('end-card')?.classList.contains('show')) {
    paintSlip(waiting)
    waiting = null
    slipUntil = state.time + (device.touch ? 4 : SLIP_SECONDS)
  }
  if (slipUntil && (state.time > slipUntil || state.mission.active)) hideSlip()
}

/** The notes for the phone: learned ones newest first, then who to find for the rest. */
export function notebook() {
  const { notes } = config()
  return {
    learned: book.notes.map(noteById).reverse().map((note) => ({ ...note, fresh: !book.read.includes(note.id) })),
    missing: notes.filter((note) => !book.notes.includes(note.id)),
    total: notes.length,
  }
}

export function openNote(id) { keep(readNote(book, id)) }

/** Stickers on a job, for the phone: how many, the best time and the next one to go for. */
export function stickersOn(id) {
  const job = config().jobs[id]
  const { got = [], best = null } = book.jobs[id] || {}
  return { got: got.length, total: job.stickers.length, best: best && clockTime(best), next: nextSticker(book, id, job) }
}

export function fieldNotesSnapshot() {
  return { ...book, slip: slip?.classList.contains('show') ? slip.innerText : null }
}
