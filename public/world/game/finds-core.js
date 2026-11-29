/**
 * RAFFI WORLD — digging upstate (data/finds.json). Pure rules, no DOM: what a
 * crate turns up, and the saved crate of records you have dug.
 */

export const CRATE_KEY = 'raffi-world:crate:v1'

function hash(text) {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619) }
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15
  return (h >>> 0) / 4294967296
}

/** A fresh crate: no records, no trips yet. */
export function createCrate() {
  return { version: 1, records: [], trips: 0 }
}

/** The saved crate, keeping only records the data knows. */
export function readCrate(raw, finds) {
  let value = raw
  if (typeof raw === 'string') { try { value = JSON.parse(raw) } catch { value = null } }
  const crate = createCrate()
  if (!value || typeof value !== 'object' || value.version !== 1) return crate
  const known = new Set((finds?.records || []).map((record) => record.id))
  crate.records = [...new Set((Array.isArray(value.records) ? value.records : []).filter((id) => known.has(id)))]
  crate.trips = Number.isInteger(value.trips) && value.trips >= 0 ? Math.min(value.trips, 99_999) : 0
  return crate
}

export function writeCrate(crate) {
  return JSON.stringify({ version: 1, records: crate.records, trips: crate.trips })
}

/**
 * What digging `spot` on trip `trip` turns up. `ownedPieces` are wardrobe
 * keys ('top:leather'); `findPieces` the looks.json pieces marked `find`
 * as [{ slot, id, name }]. Returns { type: 'record' | 'piece' | 'cash', ... }.
 * Records and pieces you already have are never found twice; when there is
 * nothing new of a kind, the dig turns up the next kind (cash last).
 */
export function rollFind({ spot, trip, crate, finds, findPieces = [], ownedPieces = new Set(), prefer = null }) {
  const roll = hash(`${spot}:${trip}`)
  // A clothes rail turns up clothes when there are any left to find.
  if (prefer === 'piece') {
    const fresh = findPieces.filter((piece) => !ownedPieces.has(`${piece.slot}:${piece.id}`))
    if (fresh.length && roll < 0.85) return { type: 'piece', ...fresh[Math.floor(hash(`${spot}:${trip}:piece`) * fresh.length)] }
  }
  const newPieces = findPieces.filter((piece) => !ownedPieces.has(`${piece.slot}:${piece.id}`))
  const newRecords = (finds.records || []).filter((record) => !crate.records.includes(record.id))
  const { piece: pieceOdds = 0.25, record: recordOdds = 0.55 } = finds.odds || {}
  const pick = (list, salt) => list[Math.floor(hash(`${spot}:${trip}:${salt}`) * list.length)]
  const cash = () => {
    const [lo, hi] = finds.cash || [4, 15]
    return { type: 'cash', amount: lo + Math.floor(hash(`${spot}:${trip}:cash`) * (hi - lo + 1)) }
  }
  if (roll < pieceOdds && newPieces.length) return { type: 'piece', ...pick(newPieces, 'piece') }
  if (roll < pieceOdds + recordOdds || !newPieces.length) {
    if (newRecords.length) return { type: 'record', ...pick(newRecords, 'record') }
  }
  if (newPieces.length && roll < pieceOdds + recordOdds) return { type: 'piece', ...pick(newPieces, 'piece') }
  return cash()
}

/** Records you have dug, as the gig reads them: more of them, the harder a set hits. */
export function crateDepth(crate, finds) {
  const total = (finds?.records || []).length || 1
  return Math.min(1, crate.records.length / total)
}
