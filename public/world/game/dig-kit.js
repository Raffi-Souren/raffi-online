/** RAFFI WORLD — what every CRATE DIG panel shares: one answer, one voice, and the band's loop while it is open. */
import { data } from '../engine/state.js'
import { requestMusicFocus, startLoop, stopLoop } from '../engine/audio.js'
import { openPanel } from './panel.js'
import { DIG_INSTRUMENTS, LOOP } from './dig-core.js'

export const lines = (key) => data.crate.lines[key]
export const record = (id) => data.crate.records.find((item) => item.id === id) || data.crate.jackets.find((item) => item.id === id)
export const fill = (text, words) => text.replace(/\{(\w+)\}/g, (_, key) => words[key] ?? '')
/** The nth of a few things somebody says, and the last one from then on. */
export const pick = (list, n) => list[Math.min(n, list.length - 1)]

/** Names a kind of element, some classes and what is inside. */
export function el(name, className = '', html = '') {
  const node = document.createElement(name)
  if (className) node.className = className
  if (html) node.innerHTML = html
  return node
}

let sleeves = null
/** The drawn sleeves, fetched once, the first time anybody is near a crate. */
export const loadSleeves = () => (sleeves ||= import('./sleeve-art.js').then((art) => art.sleeveArt, (error) => { sleeves = null; throw error }))
/**
 * Puts a sleeve in an <img>: the record's real front if there is a picture of it, the drawn one if there isn't or it
 * won't load. Its name is on the panel already, so the picture is decoration.
 */
export function sleeve(img, art) {
  const drawn = () => loadSleeves().then((draw) => { img.src = draw(art) }, () => {})
  img.alt = ''
  img.draggable = false
  img.decoding = 'async'
  if (record(art)?.front) {
    img.onerror = () => { img.onerror = null; drawn() }
    img.src = frontOf(art)
  } else drawn()
  return img
}
const frontOf = (id) => new URL(`../assets/records/${id}.webp`, import.meta.url).href

/**
 * A panel that answers `done` once: a result, or null for stepping away.
 * `bpm: false` keeps the loop out of it.
 */
export function digPanel({ id, place, title, done, update, onKey, onPad, view, onClose, music = true, exit }) {
  let answered = false
  let waits = []
  const panel = openPanel({
    id, place, title, exit, onKey, onPad, view,
    update(dt) {
      const due = []
      waits = waits.filter((wait) => (wait.left -= dt) > 0 || (due.push(wait.then), false))
      for (const then of due) then()
      if (!answered) update?.(dt)
    },
    onExit: () => answer(null),
    onClose() { answered = true; if (music) stopLoop(0.2); onClose?.() },
  })
  panel.root.classList.add('dig')
  if (music) {
    requestMusicFocus()
    startLoop({ ...LOOP, instruments: DIG_INSTRUMENTS, gain: 0.9 })
  }
  function answer(result) {
    if (answered) return
    panel.close()
    done?.(result)
  }
  /** Runs `then` in a while, unless the panel has gone. */
  const wait = (left, then) => waits.push({ left, then })
  return { ...panel, answer, wait }
}
