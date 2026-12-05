/**
 * RAFFI WORLD — SET TIME, the set at THE CLUB. Pure rules, no DOM.
 *
 * Records slide down three lanes toward the decks: deck A on the left, the
 * FX pad in the middle, deck B on the right. Hit a lane as its record lands
 * on the line. The crowd meter is the room: clean hits lift it, a record
 * that lands untouched lets it sag, and if the room empties the set is over.
 * A tap with nothing landing is just a DJ fidgeting, so it costs nothing.
 *
 * Time is counted in beats from the first downbeat of the set, so a chart
 * plays at any tempo and stays on the music's bar lines. The chart and the
 * music are one song (set-time-song.js).
 */

import { SONG, songChart, sectionAt } from './set-time-song.js'

export { sectionAt }
export const LANES = 3

export const SET = {
  bars: 32,
  countIn: 4,          // beats of count-in before the first downbeat
  leadSeconds: 1.6,    // how long a record is on screen before it lands
  perfect: 0.075,      // seconds either side of the beat for a clean hit
  good: 0.15,          // ...and for a hit at all
  // Hitting about three records in five keeps the room; fewer and it drains.
  crowdStart: 0.65,
  crowdPerfect: 0.04,
  crowdGood: 0.03,
  crowdMiss: 0.045,
  graceBars: 4,        // the room never empties during the opening bars
  comboStep: 10,       // every 10 in a row raises the multiplier...
  maxMultiplier: 4,    // ...up to 4x
}

/**
 * The chart: every record, in order, as { id, beat, lane }. A double (two
 * lanes on one beat) is two notes with the same beat. It is read off the
 * song (set-time-song.js): each record is a hit that deck's part plays, so
 * the records land on the music, not just on the grid.
 */
export function buildChart({ bars = SET.bars } = {}) {
  return songChart(bars).map((note, id) => ({ id, beat: note.beat, lane: note.lane }))
}

export function createSet({ bpm = SONG.bpm, bars = SET.bars } = {}) {
  return {
    bpm: Math.max(60, Math.min(180, Number(bpm) || SONG.bpm)),
    bars,
    notes: buildChart({ bars }),
    judged: new Map(),   // note id -> 'perfect' | 'good' | 'miss'
    next: 0,             // first note not yet judged (all before it are)
    crowd: SET.crowdStart,
    combo: 0,
    bestCombo: 0,
    score: 0,
    perfect: 0,
    good: 0,
    miss: 0,
    status: 'playing',   // playing | cleared | emptied
    lastBeat: -SET.countIn,
  }
}

export const secondsPerBeat = (set) => 60 / set.bpm
export const lengthBeats = (set) => set.bars * 4

function multiplier(combo) {
  return Math.min(SET.maxMultiplier, 1 + Math.floor(combo / SET.comboStep))
}

function judge(set, note, grade) {
  set.judged.set(note.id, grade)
  if (grade === 'miss') {
    set.miss++
    set.combo = 0
    set.crowd = Math.max(0, set.crowd - SET.crowdMiss)
  } else {
    set.combo++
    set.bestCombo = Math.max(set.bestCombo, set.combo)
    set[grade]++
    set.score += (grade === 'perfect' ? 100 : 50) * multiplier(set.combo)
    set.crowd = Math.min(1, set.crowd + (grade === 'perfect' ? SET.crowdPerfect : SET.crowdGood))
  }
  while (set.next < set.notes.length && set.judged.has(set.notes[set.next].id)) set.next++
}

/**
 * A press on `lane` at `beat`. Takes the nearest unjudged record in that lane
 * within the hit window. Returns { grade, note, offset } (offset in seconds,
 * negative when early) or null for a tap with nothing landing.
 */
export function tapLane(set, lane, beat) {
  if (set.status !== 'playing') return null
  const spb = secondsPerBeat(set)
  let best = null
  let bestOffset = Infinity
  for (let i = set.next; i < set.notes.length; i++) {
    const note = set.notes[i]
    const offset = (beat - note.beat) * spb
    if (offset < -SET.good) break
    if (note.lane !== lane || set.judged.has(note.id)) continue
    if (Math.abs(offset) <= SET.good && Math.abs(offset) < Math.abs(bestOffset)) { best = note; bestOffset = offset }
  }
  if (!best) return null
  const grade = Math.abs(bestOffset) <= SET.perfect ? 'perfect' : 'good'
  judge(set, best, grade)
  return { grade, note: best, offset: bestOffset }
}

/**
 * Moves the set to `beat`: records that went past the line untouched are
 * misses, the room can empty (after the grace bars), and the set clears once
 * its last record has landed and the final bar has rung out.
 * Returns the notes missed this step.
 */
export function stepSet(set, beat) {
  if (set.status !== 'playing') return []
  set.lastBeat = beat
  const spb = secondsPerBeat(set)
  const missed = []
  for (let i = set.next; i < set.notes.length; i++) {
    const note = set.notes[i]
    if ((beat - note.beat) * spb <= SET.good) break
    if (set.judged.has(note.id)) continue
    judge(set, note, 'miss')
    missed.push(note)
  }
  if (set.crowd <= 0 && beat >= SET.graceBars * 4) set.status = 'emptied'
  else if (set.next >= set.notes.length && beat >= lengthBeats(set)) set.status = 'cleared'
  return missed
}

/** Records on screen at `beat`: each with `ahead` (seconds until it lands, negative after). */
export function visibleNotes(set, beat, leadSeconds = SET.leadSeconds) {
  const spb = secondsPerBeat(set)
  const out = []
  for (let i = Math.max(0, set.next - 6); i < set.notes.length; i++) {
    const note = set.notes[i]
    const ahead = (note.beat - beat) * spb
    if (ahead > leadSeconds) break
    if (ahead < -0.35) continue
    const grade = set.judged.get(note.id) || null
    // A record that was played is gone (the deck flashes instead); a missed
    // one slides on past the line. After a pause rewinds, played ones stay gone.
    if (grade && grade !== 'miss') continue
    if (grade === 'miss' && ahead > 0) continue
    out.push({ ...note, ahead, grade })
  }
  return out
}

/** The summary card: accuracy (perfect counts full, good half) and a letter. */
export function setSummary(set) {
  const total = set.notes.length
  const accuracy = total ? (set.perfect + set.good * 0.5) / total : 0
  const hit = total ? (set.perfect + set.good) / total : 0
  const grade = set.status === 'emptied' ? '—' : accuracy >= 0.95 ? 'S' : accuracy >= 0.85 ? 'A' : accuracy >= 0.7 ? 'B' : 'C'
  return {
    status: set.status,
    total,
    perfect: set.perfect,
    good: set.good,
    miss: set.miss,
    accuracy,
    hit,
    bestCombo: set.bestCombo,
    score: set.score,
    crowd: set.crowd,
    grade,
  }
}

/** Bars of the crowd meter, 0..5. */
export function crowdBars(crowd) {
  return Math.max(0, Math.min(5, Math.ceil(crowd * 5 - 1e-9)))
}

/**
 * Where a paused set picks up. The set's first downbeat moves later by whole
 * bars, so its records stay on the music's bar lines, and far enough that the
 * set resumes at least a count-in before the moment it was paused.
 * Returns the number of beats to add to the set's start.
 */
export function resumeShift(pausedAtBeat, beatNow, countIn = SET.countIn) {
  const gap = Math.max(0, beatNow - pausedAtBeat)
  return Math.ceil((gap + countIn) / 4) * 4
}
