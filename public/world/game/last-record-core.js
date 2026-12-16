/**
 * Race for the Last Record. Tess races for the records in her crate at the Crib
 * Garage cabinet; the block remembers how it went. Pure and DOM-free: the race
 * runs in the host page, and every result it sends back is checked here
 * before it can change anything.
 */
export const LAST_RECORD_KEY = 'raffi-world:last-record:v1'
export const RACE_CHALLENGE = 'raffi-world:race-challenge'
export const RACE_REQUEST = 'raffi-world:race-request'
export const RACE_RESULT = 'raffi-world:race-result'
export const RACE_STOP = { id: 'borough-gp', x: -459.5, z: -152.4 }
/** Tess's board stands beside her cabinet, on the garage side; you tag from the pavement in front. */
export const FLYER_BOARD = { x: -460.95, z: -153.75, hx: .56, hz: .07 }
export const TAG_SPOT = { x: -460.95, z: -152.75, radius: .95 }
export const TESS_SPOT = { x: -458.25, z: -153.05 }

/** Each one is a playable track in the site's featured crate. The grail is never in it. */
export const TESS_CRATE = [
  { id: 'four-tet-insect-near-piha-beach', title: 'Insect Near Piha Beach', artist: 'Four Tet' },
  { id: 'habibi-funk-beirut', title: 'Habibi Funk Beirut', artist: 'DJ Sweeterman' },
  { id: 'mos-def-auditorium-2', title: 'Auditorium', artist: 'Mos Def' },
]
export const RACE_SECTORS = ['the pier', 'the bridge', 'Old Fulton', 'the shop corner']
export const TAG_CANS = ['#fff6dc', '#101017', '#ff394b', '#ffcb37', '#40efbb', '#4076ff', '#c794ff']
export const TAG_CAPS = [10, 24, 52]
export const TAG_POINT_LIMIT = 1400
export const TAG_STROKE_LIMIT = 160
const APPLIED_LIMIT = 24
const HANDOFF_ID = /^[a-z0-9][a-z0-9-]{7,63}$/
const RESULT_KEYS = ['kind', 'v', 'challenge', 'race', 'stake', 'won', 'time', 'rival', 'splits', 'rivalSplits', 'verdict', 'sector', 'best']

export const recordById = id => TESS_CRATE.find(record => record.id === id) || null
const isPlain = value => !!value && typeof value === 'object' && !Array.isArray(value)
const exactKeys = (value, keys) => isPlain(value) && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key))
const isRecordId = id => typeof id === 'string' && !!recordById(id)

export function emptyLastRecord() {
  return { v: 1, crate: TESS_CRATE.map(record => record.id), stake: TESS_CRATE[0].id, won: [], flyer: null, hung: null, rematch: null, applied: [], races: 0, wins: 0 }
}

/** Times in whole milliseconds whose sector parts add up exactly. */
function validTimes(total, parts) {
  return Number.isSafeInteger(total) && total >= 15000 && total <= 600000 && Array.isArray(parts) &&
    parts.length === RACE_SECTORS.length && parts.every(part => Number.isSafeInteger(part) && part > 0) &&
    parts.reduce((sum, part) => sum + part, 0) === total
}

function validLayers(layers) {
  return Array.isArray(layers) && layers.length === 2 && layers.every(layer => exactKeys(layer, ['offset', 'coverage']) &&
    exactKeys(layer.offset, ['x', 'y']) && [layer.offset.x, layer.offset.y].every(v => Number.isFinite(v) && Math.abs(v) <= 18) &&
    Array.isArray(layer.coverage) && layer.coverage.length === 48 && layer.coverage.every(v => Number.isFinite(v) && v >= 0 && v <= 1) &&
    layer.coverage.reduce((a, b) => a + b, 0) / 48 >= .88)
}

const FLYER_KEYS = ['race', 'record', 'time', 'rival', 'splits', 'rivalSplits', 'best']
function validFlyer(flyer) {
  return exactKeys(flyer, FLYER_KEYS) && typeof flyer.race === 'string' && HANDOFF_ID.test(flyer.race) &&
    (flyer.record === null || isRecordId(flyer.record)) && validTimes(flyer.time, flyer.splits) &&
    validTimes(flyer.rival, flyer.rivalSplits) && flyer.time <= flyer.rival && typeof flyer.best === 'boolean'
}

/** One stroke: a can, a cap, and points as whole thousandths of the flyer. */
export function validTagStroke(stroke) {
  return exactKeys(stroke, ['c', 's', 'p']) && Number.isInteger(stroke.c) && stroke.c >= 0 && stroke.c < TAG_CANS.length &&
    Number.isInteger(stroke.s) && stroke.s >= 0 && stroke.s < TAG_CAPS.length && Array.isArray(stroke.p) &&
    stroke.p.length >= 2 && stroke.p.length % 2 === 0 && stroke.p.every(v => Number.isInteger(v) && v >= 0 && v <= 1000)
}

export const tagPointCount = tags => tags.reduce((sum, stroke) => sum + stroke.p.length / 2, 0)

// Count every dot across strokes, including a short last stroke before saving.
export const tagPaintPercent = points => Math.ceil(Math.max(0, TAG_POINT_LIMIT - points) * 100 / TAG_POINT_LIMIT)

export const canStartTagStroke = tags => tags.length < TAG_STROKE_LIMIT && tagPointCount(tags) < TAG_POINT_LIMIT

function validTags(tags) {
  return Array.isArray(tags) && tags.length <= TAG_STROKE_LIMIT && tags.every(validTagStroke) && tagPointCount(tags) <= TAG_POINT_LIMIT
}

/** Anything damaged or unexpected starts the block over rather than half-loading. */
export function validateLastRecord(raw) {
  if (raw == null) return emptyLastRecord()
  const keys = ['v', 'crate', 'stake', 'won', 'flyer', 'hung', 'rematch', 'applied', 'races', 'wins']
  if (!exactKeys(raw, keys) || raw.v !== 1) return null
  const { crate, won } = raw
  if (!Array.isArray(crate) || !crate.every(isRecordId) || new Set(crate).size !== crate.length) return null
  if (!Array.isArray(won) || won.length > TESS_CRATE.length || !won.every(entry => exactKeys(entry, ['id', 'race', 'time']) && isRecordId(entry.id) &&
    typeof entry.race === 'string' && HANDOFF_ID.test(entry.race) && Number.isSafeInteger(entry.time) && entry.time >= 15000 && entry.time <= 600000)) return null
  const owned = won.map(entry => entry.id)
  if (new Set(owned).size !== owned.length || owned.some(id => crate.includes(id)) || crate.length + owned.length !== TESS_CRATE.length) return null
  if (raw.stake !== null && !crate.includes(raw.stake)) return null
  if (raw.stake === null && crate.length) return null
  if (raw.flyer !== null && !validFlyer(raw.flyer)) return null
  if (raw.hung !== null) {
    const { layers, tags, ...flyer } = isPlain(raw.hung) ? raw.hung : {}
    if (!validFlyer(flyer) || !validLayers(layers) || !validTags(tags)) return null
  }
  if (raw.rematch !== null && !(exactKeys(raw.rematch, ['race', 'record', 'time', 'rival', 'verdict', 'sector']) &&
    typeof raw.rematch.race === 'string' && HANDOFF_ID.test(raw.rematch.race) && (raw.rematch.record === null || isRecordId(raw.rematch.record)) &&
    Number.isSafeInteger(raw.rematch.time) && Number.isSafeInteger(raw.rematch.rival) && raw.rematch.time >= raw.rematch.rival &&
    typeof raw.rematch.verdict === 'string' && raw.rematch.verdict.length > 0 && raw.rematch.verdict.length <= 120 && !/[\u0000-\u001f]/.test(raw.rematch.verdict) &&
    (raw.rematch.sector === null || (Number.isInteger(raw.rematch.sector) && raw.rematch.sector >= 0 && raw.rematch.sector < RACE_SECTORS.length)))) return null
  if (!Array.isArray(raw.applied) || raw.applied.length > APPLIED_LIMIT || !raw.applied.every(id => typeof id === 'string' && HANDOFF_ID.test(id)) || new Set(raw.applied).size !== raw.applied.length) return null
  if (!Number.isSafeInteger(raw.races) || !Number.isSafeInteger(raw.wins) || raw.wins < owned.length || raw.wins > raw.races || raw.races > 1000000) return null
  return structuredClone(raw)
}

export function loadLastRecord(storage) {
  try {
    const text = storage?.getItem(LAST_RECORD_KEY)
    if (!text) return emptyLastRecord()
    if (text.length > 24000) return emptyLastRecord()
    return validateLastRecord(JSON.parse(text)) || emptyLastRecord()
  } catch { return emptyLastRecord() }
}

export function storeLastRecord(storage, memory) {
  try {
    const text = JSON.stringify(memory)
    if (text.length > 24000 || !validateLastRecord(memory)) return false
    if (!storage) return false
    storage.setItem(LAST_RECORD_KEY, text)
    return true
  } catch { return false }
}

/** What stepping up to the cabinet asks for: the chosen record, or whatever Tess has left. */
export function createChallenge(memory, start, id) {
  if (typeof id !== 'string' || !HANDOFF_ID.test(id)) return null
  const stake = memory.crate.includes(memory.stake) ? memory.stake : memory.crate[0] ?? null
  return { id, start: !!start, stake, crate: [...memory.crate] }
}

export function raceChallengePrompt(memory) {
  const record = recordById(memory.crate.includes(memory.stake) ? memory.stake : memory.crate[0])
  const who = memory.rematch ? 'REMATCH TESS' : 'RACE TESS'
  return record ? `${who} · FOR ${record.title.toUpperCase()}` : `${who} · FOR THE TIME`
}

/** The host's message, checked the same way the race checked it, plus what only the city knows. */
export function checkRaceResult(event, parent, origin, pending, memory, seen = new Set()) {
  if (event.source !== parent || event.origin !== origin) return { ok: false, reason: 'sender' }
  const message = event.data
  if (!exactKeys(message, ['type', 'result']) || message.type !== RACE_RESULT) return { ok: false, reason: 'shape' }
  const result = message.result
  if (!exactKeys(result, RESULT_KEYS) || result.kind !== 'borough-sprint' || result.v !== 1) return { ok: false, reason: 'shape' }
  if (!pending || result.challenge !== pending.id) return { ok: false, reason: 'challenge' }
  if (typeof result.race !== 'string' || !HANDOFF_ID.test(result.race)) return { ok: false, reason: 'shape' }
  if (seen.has(result.race) || memory.applied.includes(result.race)) return { ok: false, reason: 'repeat' }
  if (typeof result.won !== 'boolean' || typeof result.best !== 'boolean') return { ok: false, reason: 'shape' }
  if (!validTimes(result.time, result.splits) || !validTimes(result.rival, result.rivalSplits)) return { ok: false, reason: 'times' }
  if (result.won ? result.time > result.rival : result.time < result.rival) return { ok: false, reason: 'times' }
  if (result.stake !== null && (!pending.crate.includes(result.stake) || !memory.crate.includes(result.stake))) return { ok: false, reason: 'stake' }
  if (typeof result.verdict !== 'string' || !result.verdict || result.verdict.length > 120 || /[\u0000-\u001f]/.test(result.verdict)) return { ok: false, reason: 'shape' }
  if (result.sector !== null && !(Number.isInteger(result.sector) && result.sector >= 0 && result.sector < RACE_SECTORS.length)) return { ok: false, reason: 'shape' }
  return { ok: true, result: structuredClone(result) }
}

/** One finished race changes the block once: a record and a flyer to pull, or a rematch card. */
export function applyRaceResult(memory, result) {
  const next = structuredClone(memory)
  next.races = Math.min(1000000, next.races + 1)
  next.applied = [...next.applied, result.race].slice(-APPLIED_LIMIT)
  let outcome = 'lost'
  if (result.won) {
    next.wins = Math.min(next.races, next.wins + 1)
    if (result.stake !== null) {
      next.crate = next.crate.filter(id => id !== result.stake)
      next.won = [...next.won, { id: result.stake, race: result.race, time: result.time }]
      outcome = 'record'
    } else outcome = 'won'
    next.stake = next.crate[0] ?? null
    next.flyer = { race: result.race, record: result.stake, time: result.time, rival: result.rival, splits: [...result.splits], rivalSplits: [...result.rivalSplits], best: result.best }
    next.rematch = null
  } else {
    if (result.stake !== null) next.stake = result.stake
    next.rematch = { race: result.race, record: result.stake, time: result.time, rival: result.rival, verdict: result.verdict, sector: result.sector }
  }
  return validateLastRecord(next) ? { memory: next, outcome } : { memory, outcome: null }
}

/** The real split on a victory flyer: where the time was actually made. */
export function flyerGain(flyer) {
  let index = 0
  for (let i = 1; i < flyer.splits.length; i++) if (flyer.rivalSplits[i] - flyer.splits[i] > flyer.rivalSplits[index] - flyer.splits[index]) index = i
  return { sector: RACE_SECTORS[index], ms: flyer.rivalSplits[index] - flyer.splits[index], margin: flyer.rival - flyer.time }
}

export const seconds = ms => (ms / 1000).toFixed(2)

/** A flyer can wait at Mae's through several losses. Announce the latest race first. */
export function raceSessionNews(memory, session) {
  const last = session.at(-1)
  if (!last) return null
  if (last.outcome === 'lost') {
    const reminder = memory.flyer ? ' Mae still has your victory flyer.' : ''
    return `Tess pinned a card on her board. “${last.result.verdict} Rematch?”${reminder}`
  }
  const won = session.filter(entry => entry.outcome === 'record').map(entry => recordById(entry.result.stake)?.title).filter(Boolean)
  const lead = won.length ? `You took ${won.join(' and ')} off Tess.` : `You beat Tess by ${seconds(last.result.rival - last.result.time)}s.`
  return `${lead} Mae can pull your victory flyer at her print table.`
}

/** Pulling the flyer at Mae's hangs it on the block, ready for paint. */
export function hangFlyer(memory, layers) {
  if (!memory.flyer || !validLayers(layers)) return { memory, hung: false }
  const next = structuredClone(memory)
  next.hung = { ...next.flyer, layers: structuredClone(layers), tags: [] }
  next.flyer = null
  return validateLastRecord(next) ? { memory: next, hung: true } : { memory, hung: false }
}

/** Tags stay within a fixed budget of points, so the block never outgrows storage. */
export function tagFlyer(memory, tags) {
  if (!memory.hung || !validTags(tags)) return { memory, tagged: false }
  const next = structuredClone(memory)
  next.hung.tags = structuredClone(tags)
  return validateLastRecord(next) ? { memory: next, tagged: true } : { memory, tagged: false }
}

export function chooseStake(memory, id) {
  if (!memory.crate.includes(id)) return memory
  return { ...structuredClone(memory), stake: id }
}
