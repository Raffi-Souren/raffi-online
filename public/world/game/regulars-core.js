/**
 * RAFFI WORLD — the regulars, pure rules: where each one is at this hour,
 * what they say to you today, and what they remember. People and lines are
 * in data/regulars.json. No browser, clock or scene in here.
 */

export const REGULARS_KEY = 'raffi-world:regulars:v1'
const MAX_FLAGS = 40

const object = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
const count = (value, max = 9999) => (Number.isFinite(value) ? Math.max(0, Math.min(max, Math.floor(value))) : 0)

export function emptyMemory() { return { version: 1, people: {} } }

/** What the save remembers, keeping only people the data knows and numbers that make sense. */
export function readMemory(raw, config) {
  let value = raw
  if (typeof raw === 'string') { try { value = raw.length < 32_768 ? JSON.parse(raw) : null } catch { value = null } }
  const memory = emptyMemory()
  if (!object(value) || value.version !== 1 || !object(value.people)) return memory
  for (const person of config?.people || []) {
    const entry = value.people[person.id]
    if (!object(entry)) continue
    memory.people[person.id] = {
      met: count(entry.met),
      day: typeof entry.day === 'string' ? entry.day.slice(0, 10) : null,
      heard: (Array.isArray(entry.heard) ? entry.heard : []).filter((id) => person.lines.some((line) => line.id === id)),
      flags: (Array.isArray(entry.flags) ? entry.flags : []).filter((flag) => typeof flag === 'string' && flag.length < 40).slice(-MAX_FLAGS),
      score: object(entry.score) ? Object.fromEntries(Object.entries(entry.score).slice(0, 12).map(([key, n]) => [key.slice(0, 24), count(n, 999_999)])) : {},
    }
  }
  return memory
}

export function writeMemory(memory) { return JSON.stringify(memory) }

const blank = () => ({ met: 0, day: null, heard: [], flags: [], score: {} })
export function memoryOf(memory, id) { return memory.people[id] || blank() }
function withPerson(memory, id, patch) {
  return { ...memory, people: { ...memory.people, [id]: { ...memoryOf(memory, id), ...patch } } }
}

/** Something that happened between you: a game won, a fig tree watered. */
export function addFlag(memory, id, flag) {
  const { flags } = memoryOf(memory, id)
  return flags.includes(flag) ? memory : withPerson(memory, id, { flags: [...flags, flag].slice(-MAX_FLAGS) })
}

/** A running number they keep on you, such as games won. */
export function addScore(memory, id, key, by = 1) {
  const { score } = memoryOf(memory, id)
  return withPerson(memory, id, { score: { ...score, [key]: count((score[key] || 0) + by, 999_999) } })
}

/** Hours run from `from` up to `to`, and may pass midnight. */
export function withinHours(hour, from = 0, to = 24) {
  return from <= to ? hour >= from && hour < to : hour >= from || hour < to
}

/** Where someone is at this hour: one of their posts, or null when they have gone home. */
export function postAt(person, hour) {
  return person.posts.find((post) => withinHours(hour, post.from, post.to)) || null
}

const list = (value) => (Array.isArray(value) ? value : value === undefined ? [] : [value])

/**
 * Whether a line's `when` holds. `facts` is what is true in the city now:
 * { completed, active, night, hour, heat, day, gigs, patioSets }.
 */
export function holds(when = {}, entry = blank(), facts = {}) {
  const done = new Set(facts.completed || [])
  return !(
    (when.met !== undefined && entry.met !== when.met) ||
    (when.metAtLeast !== undefined && entry.met < when.metAtLeast) ||
    (when.playedPatio !== undefined && (facts.patioSets > 0) !== when.playedPatio) ||
    (when.gigWins && Object.entries(when.gigWins).some(([id, least]) => (facts.gigs?.[id]?.wins || 0) < least)) ||
    list(when.done).some((id) => !done.has(id)) ||
    list(when.notDone).some((id) => done.has(id)) ||
    (when.during !== undefined && !list(when.during).includes(facts.active)) ||
    (when.night !== undefined && !!facts.night !== when.night) ||
    (when.hours && !withinHours(facts.hour ?? 12, ...when.hours)) ||
    (when.heat !== undefined && (facts.heat || 0) < when.heat) ||
    (when.newDay !== undefined && (entry.day !== facts.day) !== when.newDay) ||
    list(when.flag).some((flag) => !entry.flags.includes(flag)) ||
    list(when.noFlag).some((flag) => entry.flags.includes(flag)) ||
    Object.entries(when.score || {}).some(([key, least]) => (entry.score[key] || 0) < least)
  )
}

/**
 * Talking to someone: the first line, in the order written, that holds now.
 * A line is told once unless it says `again`; repeating lines take turns, so
 * the same one never comes twice running while another fits.
 */
export function talkTo(memory, person, facts = {}) {
  const entry = memoryOf(memory, person.id)
  const open = person.lines.filter((line) => holds(line.when, entry, facts))
  const fresh = open.find((line) => !line.again && !entry.heard.includes(line.id))
  const turns = open.filter((line) => line.again)
  const line = fresh || turns[entry.met % Math.max(1, turns.length)] || null
  const next = withPerson(memory, person.id, {
    met: count(entry.met + 1),
    day: facts.day ?? entry.day,
    heard: fresh ? [...entry.heard, fresh.id] : entry.heard,
    flags: line?.flag && !entry.flags.includes(line.flag) ? [...entry.flags, line.flag].slice(-MAX_FLAGS) : entry.flags,
  })
  return { line, memory: next, fresh: !!fresh }
}

/** Whether they have something new to say: a bright dot on the map. */
export function hasNews(memory, person, facts = {}) {
  const entry = memoryOf(memory, person.id)
  return person.lines.some((line) => !line.again && !entry.heard.includes(line.id) && holds(line.when, entry, facts))
}

/** What they would do with you now: a game, a job, a flash card. After a word first, on the day. */
export function offerFrom(memory, person, facts = {}, ready = () => true) {
  const entry = memoryOf(memory, person.id)
  if (!entry.met || entry.day !== facts.day) return null
  return (person.offers || []).find((offer) => holds(offer.when, entry, facts) && ready(offer)) || null
}
