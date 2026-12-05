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
 * plays at any tempo and stays on the music's bar lines.
 */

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

function rng(seed) {
  let h = 2166136261
  for (const ch of String(seed)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) }
  return () => {
    h += 0x6D2B79F5
    let t = h
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** The shape of the night, bar by bar: what each section asks of the DJ. */
export function sectionAt(bar, bars = SET.bars) {
  const u = bar / bars
  if (u < 0.125) return 'intro'       // bars 0-3: on the one and the three
  if (u < 0.375) return 'groove'      // 4-11: every beat
  if (u < 0.5) return 'build'         // 12-15: eighths creep in
  if (u < 0.75) return 'drop'         // 16-23: the room goes
  if (u < 0.875) return 'breakdown'   // 24-27: breathe
  return 'outro'                      // 28-31: one more time, then out
}

/**
 * The chart: every record, in order, as { id, beat, lane }. A double (two
 * lanes on one beat) is two notes with the same beat. Deterministic by seed.
 */
export function buildChart({ bars = SET.bars, seed = 'set-time' } = {}) {
  const random = rng(seed)
  const notes = []
  const add = (beat, lane) => notes.push({ id: notes.length, beat, lane })
  const pick = (avoid = -1) => {
    let lane = Math.floor(random() * LANES)
    if (lane === avoid) lane = (lane + 1 + Math.floor(random() * (LANES - 1))) % LANES
    return lane
  }
  let last = 1
  for (let bar = 0; bar < bars; bar++) {
    const at = bar * 4
    const section = sectionAt(bar, bars)
    const lastBar = bar === bars - 1
    if (section === 'intro') {
      add(at, 1)
      add(at + 2, bar % 2 ? 2 : 0)
      last = 1
    } else if (section === 'groove') {
      // A walk across the decks, a different one every bar.
      for (let beat = 0; beat < 4; beat++) { last = beat === 0 ? pick() : pick(last); add(at + beat, last) }
    } else if (section === 'build') {
      for (let beat = 0; beat < 4; beat++) { last = pick(last); add(at + beat, last) }
      // The build adds off-beats as it climbs: one, then two, then three.
      const fills = Math.min(3, bar - Math.round(bars * 0.375) + 1)
      for (let i = 0; i < fills; i++) add(at + 3.5 - i, (last + 1 + i) % LANES)
    } else if (section === 'drop') {
      const firstOfDrop = bar === Math.round(bars * 0.5)
      if (firstOfDrop) { add(at, 0); add(at, 2) } else add(at, pick())
      for (let beat = 1; beat < 4; beat++) { last = pick(last); add(at + beat, last) }
      // Every other bar ends on a run of eighths across the decks.
      if (bar % 2) { add(at + 2.5, 0); add(at + 3.5, 2) }
    } else if (section === 'breakdown') {
      add(at, 1)
      if (bar % 2 === 0) add(at + 2, pick(1))
    } else {
      for (let beat = 0; beat < 4; beat++) {
        if (lastBar && beat > 0) break
        last = pick(last)
        add(at + beat, last)
      }
      if (lastBar) { add(at, (last + 1) % LANES) }
    }
  }
  notes.sort((a, b) => a.beat - b.beat || a.lane - b.lane)
  notes.forEach((note, index) => { note.id = index })
  return notes
}

export function createSet({ bpm = 124, bars = SET.bars, seed = 'set-time' } = {}) {
  return {
    bpm: Math.max(60, Math.min(180, Number(bpm) || 124)),
    bars,
    notes: buildChart({ bars, seed }),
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
