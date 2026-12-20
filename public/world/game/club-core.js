import { SONG, songChart, barEvents } from './set-time-song.js'

/** The Club's return bookings. The bass, backbeat and lead score are
 * generated together with the audio so a pad always plays what you hear. */
export const BOOKINGS = [
  { id: 'stoop', title: 'STOOP LIGHTS', bpm: 98, bars: 12, fee: 6, root: 38, swing: .22,
    bass: [[0, 7, 10], [0, 6, 12]], lead: [2, 10, 14], line: [3, 7, 10, 5], part: 'organ' },
  { id: 'lorimer', title: 'LORIMER LOCAL', bpm: 122, bars: 16, fee: 10, root: 41, swing: .08,
    bass: [[0, 3, 10, 14], [0, 6, 8, 13]], lead: [2, 6, 11, 14], line: [12, 10, 7, 3], part: 'clav' },
  { id: 'dawn', title: 'FIRST TRAIN HOME', bpm: 134, bars: 24, fee: 16, root: 36, swing: 0,
    bass: [[0, 6, 10, 12], [0, 3, 8, 10]], lead: [2, 5, 9, 14], line: [7, 12, 15, 10], part: 'horns' },
  { id: SONG.id, title: SONG.title, bpm: SONG.bpm, bars: 32, fee: 12 },
]

export function clubBar(slot, bar) {
  if (slot.id === SONG.id) return barEvents(bar, slot.bars)
  const events = []
  function hit(step, part, lane = null, midi = null, gain = .8) {
    const beat = bar * 4 + (step + (step % 2) * slot.swing) / 4
    events.push({ step, beat, part, lane, gain, hz: [midi === null ? null : 440 * 2 ** ((midi - 69) / 12)] })
  }
  if (bar < 0) {
    for (const i of [0, 4, 8, 12]) hit(i, 'stick')
    return events
  }
  const drop = bar >= slot.bars / 2
  const bridge = bar === slot.bars - 3 || bar === slot.bars / 2 - 1
  const root = slot.root + [0, 0, 5, -2][bar % 4]
  const last = bar === slot.bars - 1
  for (const step of slot.id === 'lorimer' ? [0, 4, 8, 12] : [0, 7, 10]) {
    if (!bridge) hit(step, 'kick')
  }
  for (let i = 0; i < 16; i += 2) hit(i, i === 14 ? 'ohat' : 'hat', null, null, i % 4 ? .58 : .28)
  for (const step of [4, 12]) hit(step, bridge ? 'rim' : 'snare', 1)
  if (!bridge) {
    const bass = slot.bass[bar % 2]
    for (const step of bass.slice(0, bar < 2 ? 1 : drop ? 4 : 2)) {
      hit(step, step === 0 ? 'bassLong' : 'bass', 0, root + (step === 10 ? 7 : 0))
    }
  }
  if (bar >= 2) {
    const notes = slot.lead.slice(0, drop || bridge ? 4 : 2)
    notes.forEach((step, i) => hit(step, slot.part, 2, root + 12 + slot.line[(i + bar) % 4], .64))
  }
  if (last || bar === slot.bars / 2) hit(0, 'crash', null, null, .48)
  return events.sort((a, b) => a.step - b.step)
}

// The room follows the run of clean records. Never fake the response
// just because the song reached a drop.
export function floorResponse({ crowd, combo }, beat) {
  const energy = Math.min(1, crowd * .62 + Math.min(1, combo / 8) * .38)
  return { beat, energy, cheer: combo >= 4 && energy > .65 && beat % 4 < 2 }
}

export function clubChart(slot) {
  if (slot.id === SONG.id) return songChart(slot.bars).map(({ beat, lane }, id) => ({ id, beat, lane }))
  return Array.from({ length: slot.bars }, (_, bar) => clubBar(slot, bar))
    .flat().filter(e => e.lane !== null).map(({ beat, lane }, id) => ({ id, beat, lane }))
}

export function readClubRecord(raw) {
  const best = {}
  try {
    const saved = JSON.parse(raw)
    for (const { id } of BOOKINGS) {
      if (Number.isSafeInteger(saved?.[id]) && saved[id] > 0) best[id] = saved[id]
    }
  } catch { /* An older visit need not have any scores. */ }
  return best
}

export function settleBooking(slot, summary, best) {
  if (summary?.status !== 'cleared' || !Number.isSafeInteger(summary.score) || summary.score <= 0) return null
  const peak = Math.max(best[slot.id] || 0, summary.score)
  return { cash: slot.fee, best: { ...best, [slot.id]: peak }, record: peak > (best[slot.id] || 0) }
}

/** Leave a generous centre aisle, separate knots of friends and a way
 * round either side of the booth. Positive Z faces the entrance. */
export function clubGuests() {
  const guests = [{ x: 0, z: -23.7, yaw: 0, role: 'dj' }, { x: -11.3, z: 6, yaw: Math.PI / 2, role: 'bar' }]
  for (const side of [-1, 1]) {
    for (const [x, z, angle] of [
      [2.2, -14, .35], [3.2, -13, -.45], [5.4, -9, 1.1], [2, -8, -.2],
      [3.5, -5, .8], [4.6, -5, -1.4], [2.4, -.8, .3], [5.3, 2, 1.6],
      [4.3, 3, -1.3], [2, 6, -.5], [5, 10, .8], [2.7, 13, -.3],
      [6.4, 17, 1.6], [4.7, 17.7, -1.7], [3.7, 23, .85],
    ]) guests.push({ x: side * (x + .31 * (1 + Math.sin(z + side))), z: z + side * 1.4 + .66 * Math.sin(x * 3), yaw: Math.PI + side * angle, role: z > 16 ? 'talk' : 'dance' })
  }
  return guests
}

/** One stationary floor interaction and a separate booking at the booth. */
export function clubAction(player, unlocked, busy) {
  if (busy) return null
  if (Math.abs(player.x) < 5 && Math.abs(player.z + 22) < 4.4) {
    return { kind: 'club-set', label: unlocked ? 'SPIN' : 'INFO', prompt: unlocked ? 'TAKE THE BOOTH · CHOOSE A SET' : 'PLAY SET TIME AT THE FRONT DOOR' }
  }
  if (Math.abs(player.x) < 7 && player.z > -15 && player.z < 15) {
    return { kind: 'club-dance', label: 'DANCE', prompt: 'DANCE · BRING THE ROOM UP' }
  }
  return null
}
