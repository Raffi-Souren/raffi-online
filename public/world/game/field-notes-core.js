/**
 * RAFFI WORLD — the notebook, pure rules: which stickers a finished job
 * earned, the best time on it, and the field notes picked up on the way.
 * Jobs, stickers and notes are in data/field-notes.json.
 */
import { stopKey } from './mission-core.js'

export const NOTES_KEY = 'raffi-world:notes:v1'

const object = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
const known = (value, ids) => (Array.isArray(value) ? [...new Set(value.filter((id) => ids.includes(id)))] : [])

export function emptyBook() { return { version: 1, notes: [], read: [], jobs: {} } }

/** A saved notebook, keeping only notes and stickers the data still has. */
export function readBook(raw, config) {
  let value = raw
  if (typeof raw === 'string') { try { value = raw.length < 16_384 ? JSON.parse(raw) : null } catch { value = null } }
  const book = emptyBook()
  if (!object(value) || value.version !== 1) return book
  book.notes = known(value.notes, config.notes.map((note) => note.id))
  book.read = known(value.read, book.notes)
  for (const [id, job] of Object.entries(config.jobs)) {
    const saved = object(value.jobs) ? value.jobs[id] : null
    if (!object(saved)) continue
    // Keep credit for retired stickers without paying out again on replay.
    const renamed = new Map(job.stickers.filter(s => s.replaces).map(s => [s.replaces, s.id]))
    const got = Array.isArray(saved.got) ? saved.got.map(key => renamed.get(key) || key) : []
    book.jobs[id] = {
      got: known(got, job.stickers.map((sticker) => sticker.id)),
      best: Number.isFinite(saved.best) && saved.best > 0 ? Math.round(saved.best * 10) / 10 : null,
    }
  }
  return book
}

/** What a run is judged on. Work done at a stop counts as clean when its panel said so. */
export function measure(run) {
  const shots = run.customState?.shootout
  // A perfect party set can't stand in for a relay that only graded steady.
  const relays = run.route?.points.flatMap((point, index) => point.relay ? [run.work?.[stopKey('route', index)]] : [])
  const panels = relays?.length ? relays : Object.values(run.work || {})
  return {
    seconds: run.elapsed || 0,
    handoffs: run.courier?.clean || 0,
    quality: run.courier?.quality ?? 0,
    requests: run.courier?.requests?.played || 0,
    clean: panels.filter((work) => work?.clean === true || work?.quality === 'clean').length,
    trips: run.trips || 0,
    heat: run.peakHeat || 0,
    misses: shots?.missed || 0,
    bluffs: shots?.bluffs || 0,
    combo: run.setSummary?.bestCombo || 0,
    accuracy: run.setSummary?.accuracy || 0,
  }
}

/** The stickers one finished run earns, whatever was won before. */
export function earned(job, run) {
  const got = measure(run)
  return job.stickers.filter(({ most = {}, least = {} }) =>
    Object.entries(most).every(([key, bound]) => got[key] <= bound) &&
    Object.entries(least).every(([key, bound]) => got[key] >= bound)
  ).map((sticker) => sticker.id)
}

/** Writes a finished run into the book. Returns the new book, what was new, and whether it was the quickest yet. */
export function recordRun(book, id, job, run) {
  const before = book.jobs[id] || { got: [], best: null }
  const won = earned(job, run)
  const fresh = won.filter((sticker) => !before.got.includes(sticker))
  const seconds = Math.round((run.elapsed || 0) * 10) / 10
  const quicker = seconds > 0 && (before.best === null || seconds < before.best)
  return {
    book: { ...book, jobs: { ...book.jobs, [id]: { got: [...before.got, ...fresh], best: quicker ? seconds : before.best } } },
    fresh, quicker,
  }
}

/** A job finished before there were stickers still has its first one. */
export function creditJob(book, id, job) {
  const before = book.jobs[id] || { got: [], best: null }
  const first = job.stickers[0].id
  return before.got.includes(first) ? book : { ...book, jobs: { ...book.jobs, [id]: { ...before, got: [first, ...before.got] } } }
}

export function addNote(book, id, config) {
  return book.notes.includes(id) || !config.notes.some((note) => note.id === id) ? book : { ...book, notes: [...book.notes, id] }
}

export function readNote(book, id) {
  return book.read.includes(id) || !book.notes.includes(id) ? book : { ...book, read: [...book.read, id] }
}

export const unread = (book) => book.notes.filter((id) => !book.read.includes(id)).length

/** 62.7 seconds as 1:02, the way the job clock counts. */
export function clockTime(seconds) {
  const whole = Math.floor(seconds)
  return Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2, '0')
}

/** The next sticker worth running a job back for, or null once it has them all. */
export function nextSticker(book, id, job) {
  const got = book.jobs[id]?.got || []
  return job.stickers.find((sticker) => !got.includes(sticker.id)) || null
}
