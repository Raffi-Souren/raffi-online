/**
 * RAFFI WORLD — B-Side Records and the crate you fill there: the parts of
 * Union St Strut playing as you ride home with them, the B-sides a clean find
 * earns, the listening booth, closing time and the rare book. The rules are in
 * dig-core.js; the shop itself is gen/b-side.js.
 */
import { state, data, bus } from '../engine/state.js'
import { loopBeat, loopParts, playSfx, requestMusicFocus, setLoopPart, startLoop, stopLoop } from '../engine/audio.js'
import { B_SIDES, CRATE_KEY, DIG_INSTRUMENTS, LOOP, PARTS, emptyCrate, instrumentsFor, makeCustomers, partLoop, readCrate } from './dig-core.js'
import { openBook, openClosing, openShelf } from './dig-crate.js'
import { openBooth } from './dig-tune.js'
import { lines, loadSleeves, pick } from './dig-kit.js'
import { queueDialogue } from './dialogue.js'
import { toast } from './hud.js'
import { interiorById } from './interiors.js'
import { earn } from './life.js'
import { pressingAt } from './pressing-core.js'
import { registerActivity } from './regulars.js'

/** What each stop has to teach (data/field-notes.json). */
const PART_NOTES = ['pocket', null, 'subdivide', 'scratch', 'beating', 'call']
let deps = { facts: () => ({ parts: [] }) }
let crate = emptyCrate()
let ride = null
let later = null
let pets = 0

const storage = () => { try { return globalThis.localStorage } catch { return null } }
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
const ids = () => data.crate.records.map(({ id }) => id)
function keep(change) {
  crate = { ...crate, ...change }
  try { storage()?.setItem(CRATE_KEY, JSON.stringify(crate)) } catch {}
}

/** `facts()`: { small, night, done, parts, busy } — a phone, after dark, the job finished, the parts in hand, work waiting here. */
export function initDig(options) {
  deps = options
  crate = readCrate(storage()?.getItem(CRATE_KEY), ids())
  ride = later = null
  // Once a day. After that she would rather talk.
  registerActivity('daily-dig', openDaily, () => crate.day !== today())
}

export const digCrate = () => crate
/** The parts Set Time plays from their other side. */
export const flippedSides = () => crate.flips

/** Every part once the song is back together, else the ones this job has found. */
export function partsInHand() {
  const { done, parts } = deps.facts()
  return done ? PARTS.map((_, i) => i) : parts
}

// ---------------------------------------------------------------- the shop ---

export async function enterShop() {
  const shop = interiorById('b-side')?.shop
  if (!shop) return
  dressShop()
  if (shop.painted) return
  // A record with no picture of its front wears the sleeve Bea lettered for it.
  const drawn = await loadSleeves().catch(() => null)
  shop.print({
    small: deps.facts().small,
    titles: PARTS.map((_, i) => pressingAt(i).title),
    records: data.crate.jackets.map(({ title, by }) => ({ title, artist: by })),
    fronts: data.crate.records.map(({ id, front }) => (front ? `assets/records/${id}.webp` : drawn?.(id))),
  })
}

function dressShop() {
  interiorById('b-side')?.shop?.dress({ night: deps.facts().night, parts: partsInHand() })
}

/** Something to look at in the shop. A job's own work at the counter comes first. */
export function shopSpotContext() {
  if (state.interior?.id !== 'b-side' || state.mode !== 'foot' || deps.facts().busy) return null
  const spot = state.interior.spots.find((s) => Math.hypot(s.x - state.player.x, s.z - state.player.z) <= s.radius)
  return spot ? { ...spot, kind: 'b-side', key: 'E', target: spot.id } : null
}

const bea = (text) => queueDialogue({ text, label: 'BEA', accent: '#FF7FB2' }, { duration: 3 })

export function useShopSpot(id) {
  if (id === 'book') openBook(crate.finds, () => {})
  else if (id === 'own') openShelf(() => {})
  else if (id === 'cat') {
    toast(pick(lines('shop').cat, pets++ % lines('shop').cat.length), 2.6)
    playSfx('ui', { rate: 0.32, gain: 0.7 })
  } else if (id === 'booth') {
    if (partsInHand().length < PARTS.length) { bea(lines('shop').booth); return }
    openBooth(crate, (flips) => keep({ flips }), () => {})
  }
}

// ------------------------------------------------------------ closing time ---

function openDaily() {
  const day = today()
  openClosing(makeCustomers(ids(), day), crate.finds, ({ finds, tips }) => {
    // Walk out before helping anybody and the three of them are still there.
    if (!finds.length) return
    const fresh = finds.filter((id) => !crate.finds.includes(id))
    keep({ finds: [...crate.finds, ...fresh], day, digs: crate.digs + 1 })
    earn(tips)
    bea(crate.finds.length === ids().length ? lines('closing').all : lines('closing').done)
  })
}

// ------------------------------------------------------------ on the way ---

/** One stop's work is done: what you take from it, beyond the part itself. */
export function digWorkDone({ part, mix, clean, answer }) {
  if (mix) return
  if (part === undefined) return
  if (answer) keep({ answer })
  if (PART_NOTES[part]) bus.emit('field-note', PART_NOTES[part])
  const fresh = clean && !crate.sides.includes(part)
  if (fresh) {
    keep({ sides: [...crate.sides, part].sort(), flips: [...crate.flips, part].sort() })
    later = { left: 3.4, text: `B-SIDE · ${B_SIDES[part].name.toUpperCase()} · IT PLAYS IN YOUR SETS NOW` }
  }
  ride = { parts: [], newest: part, radio: null }
  dressShop()
}

/** The B-sides earned during a run, for its slip. */
export function earnedSides(work) {
  const won = Object.values(work || {}).filter((result) => result.clean && B_SIDES[result.part])
  return won.length > 1 ? [`${won.length} B-sides`] : won.map(({ part }) => B_SIDES[part].name + ' B-side')
}

const partId = (part) => 'ride:' + part
const dial = () => `${state.radio.on}:${state.radio.stationIndex}`

/**
 * The parts you have, going round together while you ride. Whoever you just
 * found comes in on the next bar. Touch the radio and it is the radio's turn.
 */
export function updateDig(dt, riding) {
  if (later && (later.left -= dt) <= 0) { toast(later.text, 3.2); later = null }
  const { parts } = deps.facts()
  if (!riding || !parts.length) {
    if (ride?.radio && loopParts()?.every((id) => String(id).startsWith('ride:'))) stopLoop(0.4)
    ride = null
    return
  }
  ride ||= { parts: [], newest: null, radio: null }
  if (ride.quiet) return
  if (!loopParts()?.includes(partId(ride.parts[0]))) {
    requestMusicFocus()
    startLoop({ ...LOOP, instruments: instrumentsFor(crate.flips, DIG_INSTRUMENTS), gain: 0.5 })
    ride.parts = parts.filter((part) => part !== ride.newest)
    for (const part of ride.parts) setLoopPart(partId(part), partLoop(part, crate.answer))
    if (!ride.parts.length) { ride.parts = [ride.newest ?? parts[0]]; setLoopPart(partId(ride.parts[0]), partLoop(ride.parts[0], crate.answer)); ride.newest = null }
    ride.radio = dial()
    return
  }
  if (ride.radio !== dial()) { stopLoop(0.4); ride.quiet = true; return }
  if (ride.newest !== null && loopBeat() >= 3.9) {
    setLoopPart(partId(ride.newest), partLoop(ride.newest, crate.answer))
    ride.parts.push(ride.newest)
    ride.newest = null
  }
}

/** Read-only, for smokes. */
export const digSnapshot = () => ({ ...crate, riding: ride && !ride.quiet ? ride.parts.concat(ride.newest ?? []) : [] })
