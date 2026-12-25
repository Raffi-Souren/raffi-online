/**
 * RAFFI WORLD — the set at Casa Estrella. Pure rules, no DOM: how the crowd
 * builds while you play, what a set pays, and the saved record of sets.
 * The set itself is played on Ghost Deck (a real two-deck DJ app, embedded),
 * so the game only knows how long you played; the crowd and the pay follow
 * that, the records you have dug upstate, and a fresh cut.
 */

/** Where people dance. The two at the ends only come for the light models. */
export const DANCERS = [[-1.6, -1.2], [1.7, -1.0], [-3.2, 0.2], [3.1, 0.4], [-1.4, 1.5], [1.5, 1.7], [-4.6, 1.8], [4.4, 2.0]]

export const GIG = {
  minSeconds: 60,     // shorter than this is a soundcheck, not a set
  payBase: 40,
  perMinute: 12,
  maxMinutes: 6,      // pay stops climbing after this; the set can run on
  crateBonus: 0.5,    // a full crate of dug records pays half again
  freshTip: 0.25,     // the barber's fresh cut: tips on top
  soundcheckPay: 10,
  cooldown: 300,      // seconds of play between sets
  idleEnergy: 0.22,   // the room before you start
}

export const DJ_KEY = 'raffi-world:dj:v1'

/** How hard the room is going, 0..1, `seconds` into a set with a crate `depth` of 0..1. */
export function crowdEnergy(seconds, depth = 0) {
  if (!(seconds > 0)) return GIG.idleEnergy
  const ceiling = 0.78 + 0.22 * Math.max(0, Math.min(1, depth))
  const build = 1 - Math.exp(-seconds / (75 - 25 * depth))
  // A little swell and dip, like a room does.
  const swell = 0.04 * Math.sin(seconds / 9)
  return Math.max(GIG.idleEnergy, Math.min(1, GIG.idleEnergy + (ceiling - GIG.idleEnergy) * build + swell))
}

/** The crowd meter, 0..5 bars. */
export function crowdBars(energy) {
  return Math.max(0, Math.min(5, Math.round(energy * 5)))
}

/** What a set of `seconds` pays: { pay, tip, minutes, soundcheck }. */
export function setPay(seconds, { depth = 0, fresh = false } = {}) {
  const minutes = Math.max(0, seconds) / 60
  if (seconds < GIG.minSeconds) return { pay: GIG.soundcheckPay, tip: 0, minutes, soundcheck: true }
  const pay = Math.round((GIG.payBase + GIG.perMinute * Math.min(minutes, GIG.maxMinutes)) * (1 + GIG.crateBonus * Math.max(0, Math.min(1, depth))))
  return { pay, tip: fresh ? Math.max(1, Math.round(pay * GIG.freshTip)) : 0, minutes, soundcheck: false }
}

/** Whether the booth is free again (`lastAt` the end of the last set, play time). */
export function boothReady(lastAt, now) {
  return !Number.isFinite(lastAt) || now < lastAt || now - lastAt >= GIG.cooldown
}

export function createRecord() {
  return { version: 1, sets: 0, best: 0 }
}

export function readRecord(raw) {
  let value = raw
  if (typeof raw === 'string') { try { value = JSON.parse(raw) } catch { value = null } }
  const record = createRecord()
  if (!value || typeof value !== 'object' || value.version !== 1) return record
  if (Number.isInteger(value.sets) && value.sets >= 0) record.sets = Math.min(value.sets, 99_999)
  if (Number.isFinite(value.best) && value.best >= 0) record.best = Math.min(Math.round(value.best), 86_400)
  return record
}

export function writeRecord(record) {
  return JSON.stringify({ version: 1, sets: record.sets, best: record.best })
}

/** "4:07" for a set length. */
export function clock(seconds) {
  const s = Math.max(0, Math.floor(seconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
