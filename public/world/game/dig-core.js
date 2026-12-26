/**
 * RAFFI WORLD — the rules of CRATE DIG, with no page and no sound. Six people
 * hold the six parts of UNION ST STRUT and each gives theirs up a different
 * way: hear which take fits the band, follow a chain of wrong jackets, play a
 * beat back, trace a scratch by hand, tune out a wobble, answer a horn. Then
 * Bea asks for the mix. Panels in dig-*.js draw this; beats come from the loop.
 */
import { barEvents, CHORDS, INSTRUMENTS, SONG, stepBeat } from './set-time-song.js'
import { makeSeededRng } from './replay-core.js'

const clamp = (value, low, high) => Math.min(high, Math.max(low, value))
const midiHz = (midi) => 440 * 2 ** ((midi - 69) / 12)
/** A note of the song's scale, in semitones from its key, at an instrument's own octave. */
const pitch = (part, semitones) => midiHz(SONG.key + (INSTRUMENTS[part]?.octave || 0) + semitones)

/** The same shuffle for the same words: a day, a run, a name. */
const seeded = (words) => makeSeededRng([...String(words)].reduce((hash, char) => Math.imul(hash ^ char.codePointAt(0), 16777619), 2166136261))

export function shuffled(list, rng) {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

// ---------------------------------------------------------- the six parts ---

/** Four bars that go round while you ride. */
export const LOOP = { bpm: SONG.bpm, beats: 16 }
export const PARTS = ['bass', 'keys', 'drums', 'scratch', 'organ', 'brass']
export const PART_NAMES = ['Roof Rack Bass', 'Stoop Keys', 'Yard Drums', 'Bowl Scratch', 'Plaza Organ', 'Back Door Brass']

/** The record's own instruments, plus a hand on a platter: forward chirps up, back chirps down. */
export const DIG_INSTRUMENTS = {
  ...INSTRUMENTS,
  cutForward: { pan: 0.15, layers: [{ type: 'sawtooth', hz: 760, pitchEnv: 0.3, lpf: 2600, decay: 0.11, gain: 0.5 }, { type: 'noise', bpf: 2600, q: 1.4, decay: 0.09, gain: 0.7 }] },
  cutBack: { pan: 0.15, layers: [{ type: 'sawtooth', hz: 260, pitchEnv: 2.8, lpf: 2200, decay: 0.12, gain: 0.5 }, { type: 'noise', bpf: 1500, q: 1.4, decay: 0.1, gain: 0.7 }] },
  dust: { type: 'noise', bpf: 4200, q: 2, decay: 0.02, gain: 0.35 },
}

/** Bars of the song, laid end to end from beat 0 and cut down to some of the band. */
const fromSong = (parts, bars, gain = 1) => bars.flatMap((bar, i) => barEvents(bar)
  .filter((event) => parts.includes(event.part))
  .map(({ part, gain: level, hz, beat }) => ({ beat: beat - bar * 4 + i * 4, part, gain: level * gain, hz })))

/** Tasha's scratch, as where her hand is on the record from beat 0 to 8: [beat, position -1 to 1]. */
export const CUT = [
  [0, -0.8], [0.5, 0.8], [1, -0.8], [1.5, 0.8], [2, 0.8], [2.5, -0.8], [3, 0.8], [3.5, -0.8],
  [4, -0.8], [4.75, 0.8], [5.5, -0.8], [6, 0.1], [6.5, -0.8], [7, 0.8], [7.5, 0.8], [8, -0.8],
]
/** Where her hand is at `beat`, going round. */
export function cutAt(beat) {
  const at = ((beat % 8) + 8) % 8
  let i = 1
  while (CUT[i][0] < at) i++
  const [from, a] = CUT[i - 1], [to, b] = CUT[i]
  const u = clamp((at - from) / (to - from || 1), 0, 1)
  return a + (b - a) * (u * u * (3 - 2 * u))
}
const cutHits = () => CUT.slice(1).flatMap(([, at], i) => (at === CUT[i][1] ? [] : [{ beat: CUT[i][0], part: at > CUT[i][1] ? 'cutForward' : 'cutBack', gain: 0.55, hz: [null] }]))

const chord = (beat, name, gain) => ({ beat, part: 'organ', gain, hz: CHORDS[name].map((note) => pitch('organ', note)) })

/** What each part plays in the loop, as the audio engine's events. `answer` is the horn line the player made up. */
export function partLoop(index, answer = null) {
  switch (PARTS[index]) {
    case 'bass': return fromSong(['bass'], [4, 5, 4, 5])
    case 'keys': return fromSong(['clav'], [4, 5, 4, 5])
    case 'drums': return fromSong(['kick', 'snare', 'hat', 'ohat'], [4, 5, 6, 7])
    case 'scratch': return [...cutHits(), ...cutHits().map((hit) => ({ ...hit, beat: hit.beat + 8 }))]
    case 'organ': return [chord(0, 'i9', 0.8), chord(6.5, 'IV9', 0.8), chord(8, 'i9', 0.8), chord(14.5, 'IV9', 0.8)]
    // Two bars of the band's stabs, then his question and somebody's answer.
    case 'brass': return [
      ...fromSong(['horns'], [16, 17], 0.8),
      ...QUESTIONS[2].map(([step, pad]) => horn(8 + stepBeat(step), pad)),
      ...(answer?.length ? answer : HER_ANSWER).map(([step, pad]) => horn(12 + stepBeat(step), pad)),
    ]
    default: return []
  }
}

/** Bea, knuckles on the counter and one hand on an old organ: what a record is held up against. */
export const counterBeat = () => [0, 4, 8, 12].flatMap((bar) => [
  ...[0, 7, 10].map((step) => ({ beat: bar + stepBeat(step), part: 'kick', gain: 0.4, hz: [null] })),
  ...[4, 12].map((step) => ({ beat: bar + stepBeat(step), part: 'rim', gain: 0.9, hz: [null] })),
  ...(bar % 8 ? [] : [chord(bar, 'i9', 0.4)]),
])

// ------------------------------------------------------- Bea: which take ---

/** Ray's bass line as the eye reads it: two bars, [step, semitones]. */
export const HOLE = [4, 5].flatMap((bar, i) => {
  const { steps, notes } = SONG.sections.groove.parts.bass[bar % 2]
  return [...steps].map((level, step) => [Number(level), step]).filter(([level]) => level > 1)
    // Ghost notes are felt more than heard, but they use up a note of the line.
    .map(([, step]) => [i * 16 + step, notes[[...steps.slice(0, step)].filter((level) => level !== '0').length % notes.length]])
})

/** The three takes Ray left. One of them is the one the band kept. */
export const TAKES = {
  right: { line: HOLE, fits: true },
  late: { line: HOLE.map(([step, note]) => [(step + 3) % 32, note]).sort((a, b) => a[0] - b[0]), fits: false },
  sour: { line: HOLE.map(([step, note]) => [step, note + 1]), fits: false },
}
/** How much of a take lands in the hole, 0 to 1. */
export function takeFit(line) {
  const hole = new Set(HOLE.map(([step, note]) => step + ':' + note))
  return line.filter(([step, note]) => hole.has(step + ':' + note)).length / Math.max(HOLE.length, line.length)
}
/** The same comparison the player can see in Bea's piano roll. */
export function takeGuide(line) {
  const matched = line.filter(([s, n]) => HOLE.some(([step, note]) => s === step && n === note)).length
  const onBeat = line.every(([s]) => HOLE.some(([step]) => step === s))
  return { matched, total: HOLE.length, cue: takeFit(line) === 1 ? 'locked' : onBeat ? 'pitch' : 'timing' }
}

/** A bass line as a two-bar part of the loop. */
export const takeLoop = (line) => [0, 8].flatMap((turn) => line.map(([step, note]) => ({ beat: turn + stepBeat(step), part: 'bass', gain: 0.9, hz: [pitch('bass', note)] })))

/** Bea's back crate: four real rarities and Ray's three white labels, `white-0` to `white-2`. */
export function makeTakes(records, seed) {
  const rng = seeded(seed)
  const whites = shuffled(['right', 'late', 'sour'], rng).map((take, i) => ({ art: 'white-' + i, take }))
  const strangers = shuffled(records, rng).slice(0, 4).map((id) => ({ art: id }))
  // Never open on an answer: the first thing you see is something you would stop for anyway.
  return [strangers[0], ...shuffled([...strangers.slice(1), ...whites], rng)]
}

// -------------------------------------------------- Lorna: wrong jackets ---

/**
 * Walt put each record back in the jacket he had last held, so every record
 * names the next jacket to open. Following them from the band's own empty one
 * is always `hops` jackets, whatever else is in the box.
 */
export function makeChain(jackets, seed, { hops = 3, size = 8 } = {}) {
  const rng = seeded(seed)
  const [...ids] = shuffled(jackets, rng).slice(0, size - 1)
  const trail = ids.slice(0, hops)
  const rest = ids.slice(hops)
  // The strangers point round among themselves, so a wrong turn still leads somewhere.
  const inside = { strut: trail[0] }
  trail.forEach((id, i) => { inside[id] = trail[i + 1] || 'strut' })
  rest.forEach((id, i) => { inside[id] = rest[(i + 1) % rest.length] })
  const cards = shuffled(ids, rng)
  // The band's jacket comes a few in, where a hand finds it by flipping.
  cards.splice(2, 0, 'strut')
  return { cards: cards.map((id) => ({ art: id, inside: inside[id] })), trail: ['strut', ...trail], opened: [] }
}
/** Looks inside a jacket: what is in it, whether that is the one, and whether looking was a wasted move. */
export function openJacket(chain, id) {
  const card = chain.cards.find(({ art }) => art === id)
  if (!card) return null
  if (!chain.opened.includes(id)) chain.opened.push(id)
  return { inside: card.inside, found: card.inside === 'strut', wasted: !chain.trail.includes(id) }
}
/** Only remember clues the player actually found, starting with the
 * band's jacket. A wrong sleeve cannot send them round the decoy loop. */
export function jacketTarget(chain) {
  return chain.trail.find(id => !chain.opened.includes(id)) ?? null
}

export function tunerGreeting(lines, run) {
  return run?.collectedIndexes?.includes(2) ? lines.otis : lines.open
}

/** No jacket opened that the last one didn't name. */
export const cleanChain = (chain) => chain.opened.every((id) => chain.trail.includes(id))

// -------------------------------------------------------- Otis: the echo ---

export const PADS = ['KICK', 'SNARE']
/** Three bars he plays, each [step, pad]: feet, then hands, then the ghost notes. */
export const BEATS = [
  [[0, 0], [7, 0], [10, 0]],
  [[0, 0], [4, 1], [7, 0], [10, 0], [12, 1]],
  [[0, 0], [4, 1], [7, 1], [9, 1], [10, 0], [12, 1], [15, 1]],
]
/** Seconds either side of a hit that count, and that count as dead on. */
export const FEEL = { ok: 0.17, tight: 0.075 }
const secondsPerBeat = 60 / LOOP.bpm
/** A round is his bar, your bar, and a bar to breathe and hear how it went. */
export const ROUND = 12
/** The first downbeat far enough off to get ready for. */
const nextBar = (beat, ready = 1) => Math.ceil((beat + ready) / 4) * 4

/** Call and echo. `beat` is the loop's own beat. */
export function createEcho(rounds, beat) {
  return { rounds, round: 0, start: nextBar(beat), heard: 0, yours: false, taps: [], hits: [], retries: 0, tight: 0, done: false }
}
const at = ([step]) => stepBeat(step)

/** Count over Otis's last three beats. The input window opens slightly before PLAY. */
export function echoCue(echo, beat) {
  const tick = Math.floor(beat - echo.start)
  if (echo.done || tick < 0 || tick >= 8) return 'wait'
  if (tick === 0) return 'listen'
  return tick < 4 ? 4 - tick : 'play'
}

/** Moves the exchange on to `beat`. Returns events: call { pad }, yours, pass, again, done. */
export function stepEcho(echo, beat) {
  const events = []
  if (echo.done) return events
  const pattern = echo.rounds[echo.round]
  const into = beat - echo.start
  while (echo.heard < pattern.length && into >= at(pattern[echo.heard])) {
    if (into < 4) events.push({ type: 'call', step: pattern[echo.heard][0], pad: pattern[echo.heard][1] })
    echo.heard++
  }
  // The turn is announced a little ahead, so a hit on the one is never early.
  if (!echo.yours && into >= 3.6) { echo.yours = true; events.push({ type: 'yours' }) }
  if (into < 8.2) return events
  const missed = pattern.length - echo.hits.length
  const extra = echo.taps.length - echo.hits.length
  const passed = missed <= (pattern.length > 4 ? 1 : 0) && extra <= 2
  events.push({ type: passed ? 'pass' : 'again', hits: echo.hits.length, of: pattern.length, extra })
  if (passed) echo.round++
  else echo.retries++
  Object.assign(echo, { start: echo.start + ROUND, heard: 0, taps: [], hits: [], yours: false })
  if (echo.round >= echo.rounds.length) { echo.done = true; events.push({ type: 'done' }) }
  return events
}

/** The player's hit: how far off it was in seconds and which note it took, or null if it took none. */
export function tapEcho(echo, pad, beat) {
  if (echo.done || !echo.yours) return null
  const into = beat - echo.start - 4
  let best = null
  echo.rounds[echo.round].forEach((note, index) => {
    if (note[1] !== pad || echo.hits.includes(index)) return
    const off = (into - at(note)) * secondsPerBeat
    if (Math.abs(off) <= FEEL.ok && (!best || Math.abs(off) < Math.abs(best.off))) best = { index, off, tight: Math.abs(off) <= FEEL.tight }
  })
  echo.taps.push([into, pad])
  if (best) { echo.hits.push(best.index); if (best.tight) echo.tight++ }
  return best
}

// ---------------------------------------------------- Tasha: by hand ---

/** Following her line: how close the hand has to be, and how much of eight beats has to be on it. */
export const TRACE = { reach: 0.5, pass: 0.55, clean: 0.8, beats: 8 }

export function createTrace(beat) {
  return { start: nextBar(beat, 2), on: 0, total: 0, passes: 0, best: 0, done: false }
}
/** `hand` is -1 to 1. Returns { near, events }: 'again' or 'done' at the end of a pass, with its score. */
export function stepTrace(trace, beat, hand, dt) {
  const into = beat - trace.start
  if (trace.done || into < 0) return { near: null, events: [] }
  if (into >= TRACE.beats) {
    const score = trace.on / Math.max(0.001, trace.total)
    trace.best = Math.max(trace.best, score)
    trace.passes++
    trace.on = trace.total = 0
    trace.done = score >= TRACE.pass
    if (!trace.done) trace.start += ROUND
    return { near: null, events: [{ type: trace.done ? 'done' : 'again', score }] }
  }
  const near = Math.abs(hand - cutAt(into)) <= TRACE.reach
  trace.total += dt
  if (near) trace.on += dt
  return { near, events: [] }
}

// ------------------------------------------------- Winston: out of tune ---

/** Three reeds, in cents from true. The last is played while a train comes in and drags it flat. */
export const REEDS = [
  { from: 42, span: 70 },
  { from: -64, span: 100 },
  { from: 30, span: 100, train: { depth: 46, seconds: 7 } },
]
/** Cents that count as in tune, and how long they have to hold. Steady hands are given longer than quick ones. */
export const TRUE_WITHIN = 6
export const HOLD = 1.1

export function createTuner() {
  return { reed: 0, held: 0, time: 0, slips: 0, wasTrue: false, done: false }
}
/** Cents off with the slide at `slide` (-1 to 1): what you hear as a wobble of that many beats. */
export function centsOff(tuner, slide) {
  const reed = REEDS[tuner.reed]
  const sag = reed.train ? reed.train.depth * Math.sin(Math.PI * clamp(tuner.time / reed.train.seconds, 0, 1)) ** 2 : 0
  return reed.from - sag + slide * reed.span
}
/** Wobbles a second between two reeds that far apart, on the organ's middle A. */
export const wobble = (cents, hz = 440) => Math.abs(hz * (2 ** (cents / 1200) - 1))

/** Returns { cents, events }: 'locked' when a reed is home, 'slipped' when a true one gets away, 'done'. */
export function stepTuner(tuner, slide, dt) {
  const events = []
  if (tuner.done) return { cents: 0, events }
  tuner.time += dt
  const cents = centsOff(tuner, slide)
  const reed = REEDS[tuner.reed]
  const within = Math.abs(cents) <= (reed.train ? TRUE_WITHIN * 2 : TRUE_WITHIN)
  if (within) tuner.held += dt
  else {
    if (tuner.wasTrue && tuner.held > 0.25) { tuner.slips++; events.push({ type: 'slipped' }) }
    tuner.held = Math.max(0, tuner.held - dt * 2)
  }
  tuner.wasTrue = within
  if (tuner.held >= (reed.train ? HOLD * 2.4 : HOLD)) {
    events.push({ type: 'locked', reed: tuner.reed })
    Object.assign(tuner, { reed: tuner.reed + 1, held: 0, time: 0, wasTrue: false })
    if (tuner.reed >= REEDS.length) { tuner.done = true; events.push({ type: 'done' }) }
  }
  return { cents, events }
}

// ------------------------------------------------ Lonnie: don't copy me ---

/** Four windows on the alley, low to high. The second is home: the song's own E. */
export const WINDOWS = [{ note: 'B', semitones: 7 }, { note: 'D', semitones: 10 }, { note: 'E', semitones: 12 }, { note: 'G', semitones: 15 }]
export const HOME = 2
export const horn = (beat, pad, long = false) => ({ beat, part: long ? 'hornLong' : 'horns', gain: 0.95, hz: [pitch('horns', WINDOWS[pad].semitones)] })
/** Three questions: each stops one note short of home. */
export const QUESTIONS = [
  [[0, 2], [4, 3], [8, 1]],
  [[0, 2], [3, 3], [6, 2], [10, 0]],
  [[0, 3], [2, 2], [4, 1], [8, 2], [11, 3]],
]
/** What Dolores played back in '77, for a record nobody has answered yet. */
const HER_ANSWER = [[0, 3], [3, 2], [6, 1], [8, 2]]

/**
 * How an answer sounded. Anything goes as long as it is an answer: three notes
 * or more, the last of them home, and not just his own line back at him.
 */
export function hearAnswer(question, notes) {
  if (notes.length < 3) return 'short'
  if (notes.at(-1)[1] !== HOME) return 'open'
  if (notes.length === question.length && notes.every(([, played], i) => played === question[i][1])) return 'copy'
  return 'home'
}

export function createReply(beat) {
  return { round: 0, start: nextBar(beat), heard: 0, notes: [], yours: false, misses: 0, answers: [], done: false }
}
export function stepReply(reply, beat) {
  const events = []
  if (reply.done) return events
  const question = QUESTIONS[reply.round]
  const into = beat - reply.start
  while (reply.heard < question.length && into >= at(question[reply.heard])) {
    if (into < 4) events.push({ type: 'call', pad: question[reply.heard][1] })
    reply.heard++
  }
  if (!reply.yours && into >= 3.6) { reply.yours = true; events.push({ type: 'yours' }) }
  if (into < 8.1) return events
  const verdict = hearAnswer(question, reply.notes)
  events.push({ type: 'verdict', verdict, notes: reply.notes })
  if (verdict === 'home') { reply.answers.push(reply.notes); reply.round++ } else reply.misses++
  Object.assign(reply, { start: reply.start + ROUND, heard: 0, notes: [], yours: false })
  if (reply.round >= QUESTIONS.length) { reply.done = true; events.push({ type: 'done' }) }
  return events
}
/** A note of the player's, kept to the nearest sixteenth so the record can play it back. */
export function playReply(reply, pad, beat) {
  if (reply.done || !reply.yours) return false
  const step = clamp(Math.round((beat - reply.start - 4) * 4), 0, 15)
  if (reply.notes.length >= 10 || reply.notes.at(-1)?.[0] === step) return false
  reply.notes.push([step, pad])
  return true
}

// ------------------------------------------------------------ Bea: the mix ---

/** Bars the break has to breathe, and how close to the one a drop has to land, in seconds. */
export const MIX = { breath: 2, one: 0.16, party: 4 }

export function createMix() {
  return { step: 'all', on: [false, false, false, false, false, false], since: 0, dropAt: null, off: null, done: false }
}
/** Only the drums and one friend: what a DJ calls the break. */
export const isBreak = (on) => on[2] && on.filter(Boolean).length === 2

export function toggleMix(mix, part, beat) {
  if (mix.step !== 'all' && mix.step !== 'strip') return false
  mix.on[part] = !mix.on[part]
  if (mix.step === 'all' && mix.on.every(Boolean)) { mix.step = 'strip'; mix.since = beat }
  else if (mix.step === 'strip' && isBreak(mix.on)) { mix.step = 'hold'; mix.since = Math.ceil(beat / 4) * 4 }
  return true
}
/** Everybody back. Counts from the nearest downbeat, early or late. */
export function dropMix(mix, beat) {
  if (mix.step !== 'ready') return null
  const one = Math.round(beat / 4) * 4
  mix.off = (beat - one) * secondsPerBeat
  mix.step = 'party'
  mix.dropAt = one
  mix.on = mix.on.map(() => true)
  return { off: mix.off, onTheOne: Math.abs(mix.off) <= MIX.one }
}
export function stepMix(mix, beat) {
  if (mix.step === 'hold' && beat >= mix.since + MIX.breath * 4 - 1) { mix.step = 'ready'; return 'ready' }
  if (mix.step === 'party' && !mix.done && beat >= mix.dropAt + MIX.party * 4) { mix.done = true; return 'done' }
  return null
}

// ------------------------------------------------------------ Bea’s beat desk ---

export const CUT_DRUMS = ['kick', 'snare', 'hat']
export const CUT_KEY = 'raffi-world:booth-cut:v1'

/** One local pressing, separate from both the campaign save and the player's crate. */
export function readCut(raw) {
  let saved
  try { if (typeof raw === 'string' && raw.length <= 256) saved = JSON.parse(raw) } catch {}
  const bass = saved?.bass
  if (!Array.isArray(bass) || bass.length !== 4 || !bass.every(n => Number.isInteger(n) && n >= 0 && n < 4) ||
      !CUT_DRUMS.every(key => typeof saved[key] === 'string' && /^[01]{8}$/.test(saved[key]))) {
    return { bass: [0, 1, 2, 3], kick: '10000100', snare: '00100010', hat: '11111111' }
  }
  return { bass, kick: saved.kick, snare: saved.snare, hat: saved.hat }
}

export const cutStep = beat => beat < 0 ? -1 : Math.floor(beat * 2) % 8

/** Reorder whole beats within each bar so the bass keeps Ray's timing and chord changes. */
export function cutLoop(cut, index, answer) {
  if (index === 0) {
    const bass = partLoop(0)
    return [0, 4, 8, 12].flatMap(bar => cut.bass.flatMap((source, slot) => bass
      .filter(note => Math.floor(note.beat) === bar + source)
      .map(note => ({ ...note, beat: note.beat - source + slot }))))
  }
  if (index !== 2) return partLoop(index, answer)
  const drums = []
  for (let step = 0; step < LOOP.beats * 2; step++) {
    for (const part of CUT_DRUMS) {
      if (cut[part][step % 8] === '1') drums.push({ beat: step / 2, part, gain: part === 'hat' && step % 2 ? 0.4 : 0.8, hz: [null] })
    }
  }
  return drums
}

// ----------------------------------------------------- what you take home ---

export const CRATE_KEY = 'raffi-world:crate:v1'
export const emptyCrate = () => ({ version: 1, sides: [], flips: [], answer: null, finds: [], day: null, digs: 0 })

/** The crate as saved, or as much of it as makes sense. `records` are the ids there are to find. */
export function readCrate(raw, records) {
  const crate = emptyCrate()
  let saved
  try { saved = typeof raw === 'string' && raw.length < 20_000 ? JSON.parse(raw) : raw } catch { return crate }
  if (!saved || typeof saved !== 'object' || saved.version !== 1) return crate
  const list = (value) => (Array.isArray(value) ? value : [])
  crate.sides = [...new Set(list(saved.sides).filter((side) => Number.isInteger(side) && side >= 0 && side < PARTS.length))].sort()
  // A part can only be turned over once its other side has been earned.
  crate.flips = [...new Set(list(saved.flips).filter((side) => crate.sides.includes(side)))].sort()
  crate.finds = [...new Set(list(saved.finds).filter((id) => records.includes(id)))]
  const answer = list(saved.answer).filter((note) => Array.isArray(note) && Number.isInteger(note[0]) && note[0] >= 0 && note[0] < 16 && WINDOWS[note[1]]).slice(0, 10)
  crate.answer = answer.length ? answer : null
  crate.day = /^\d{4}-\d\d-\d\d$/.test(saved.day) ? saved.day : null
  crate.digs = Number.isInteger(saved.digs) && saved.digs > 0 ? Math.min(saved.digs, 100_000) : 0
  return crate
}

// ------------------------------------------------------------ the B-sides ---

/** The same six parts, cut another way. Set Time can play them: only the sound of the band changes. */
export const B_SIDES = [
  { name: 'Rubber Band Bass', instruments: { bass: { type: 'triangle', lpf: 620, q: 8, decay: 0.26, gain: 2.3 }, bassLong: { type: 'triangle', lpf: 520, q: 5, decay: 0.95, gain: 2.1 } } },
  { name: 'Kitchen Keys', instruments: { clav: { type: 'triangle', bpf: 1100, q: 0.7, decay: 0.24, gain: 1.9 } } },
  { name: 'Brush Drums', instruments: { snare: { layers: [{ type: 'noise', bpf: 3400, q: 0.6, decay: 0.2, gain: 1.25 }, { type: 'triangle', hz: 210, pitchEnv: 1.2, decay: 0.05, gain: 0.5 }] }, kick: { layers: [{ type: 'sine', hz: 49, pitchEnv: 2.1, decay: 0.42, gain: 1.8 }] }, hat: { type: 'noise', hpf: 9500, decay: 0.05, gain: 0.5, pan: -0.15 } } },
  { name: 'Tunnel Scratch', instruments: { scratch: { layers: [{ type: 'noise', bpf: 1900, q: 3, decay: 0.03, gain: 0.55, pan: 0.2 }, { type: 'noise', bpf: 1500, q: 3, decay: 0.03, gain: 0.3, delay: 0.2 }] }, clap: { layers: [{ type: 'noise', bpf: 1100, q: 1, decay: 0.1, gain: 1.3 }, { type: 'noise', bpf: 1000, q: 1, decay: 0.09, gain: 0.55, delay: 0.134 }] } } },
  { name: 'Sunday Organ', instruments: { organ: { type: 'square', lpf: 1300, decay: 2.6, gain: 0.95 } } },
  { name: 'Harmon Brass', instruments: { horns: { type: 'sawtooth', bpf: 1700, q: 2.4, decay: 0.24, gain: 2.1 }, hornLong: { type: 'sawtooth', bpf: 1500, q: 2.2, decay: 1.1, gain: 1.9 } } },
]
/** The band's instruments with these B-sides swapped in. The lanes, the notes and the chart never move. */
export function instrumentsFor(sides, base = INSTRUMENTS) {
  const out = { ...base }
  for (const side of sides || []) {
    for (const [part, voice] of Object.entries(B_SIDES[side]?.instruments || {})) {
      const { lane, octave, pan } = base[part]
      out[part] = { ...(lane !== undefined && { lane }), ...(octave !== undefined && { octave }), ...(pan !== undefined && { pan }), ...voice }
    }
  }
  return out
}

// ---------------------------------------------------------- closing time ---

/** Seconds a customer hums at you before they settle for less. */
export const PATIENCE = 30
/** Three people who can't remember what it's called. The same three for everybody, all day. */
export function makeCustomers(records, day, { customers = 3, size = 10 } = {}) {
  const rng = seeded('closing:' + day)
  const crate = shuffled(records, rng).slice(0, size)
  return { crate, wants: shuffled(crate, rng).slice(0, customers) }
}
/** What a find is worth: quicker is better, and a wrong pull costs the tip. */
export const tipFor = (seconds, wrong) => Math.max(1, Math.round(6 - seconds / 6) - wrong * 2)
