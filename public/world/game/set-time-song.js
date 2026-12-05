/**
 * RAFFI WORLD — UNION ST STRUT, the song SET TIME is played on. Pure data and
 * pure functions, no DOM, no audio: the audio engine plays what `barEvents`
 * says, and the chart is read off the same song, so every record that lands
 * on the line is a hit the band plays in that deck's part.
 *
 * An original funk tune in E dorian at 112 BPM, written for this game and
 * played by the game's own Web Audio instruments. No samples, no recordings.
 *
 * Patterns are 16 steps a bar (1 e & a 2 e & a ...). A digit is how hard the
 * hit is: 1 a ghost note, 2 a normal hit, 3 an accent. Pitched parts take one
 * entry of `notes` (semitones from the key) or `chords` per hit, in order.
 *
 * Decks: Deck A plays the bass, FX the snare and claps, Deck B the clav,
 * horns and organ. Drums and hats keep time and are nobody's to drop.
 */

export const LANE_PARTS = ['bass', 'snare', 'keys']

/** The instruments, as the audio engine's voice configs. `lane` is the deck that carries the part. */
export const INSTRUMENTS = {
  kick: { layers: [{ type: 'sine', hz: 55, pitchEnv: 3, decay: 0.3, gain: 1.7 }, { type: 'noise', hpf: 2600, decay: 0.012, gain: 0.45 }] },
  snare: { lane: 1, layers: [{ type: 'noise', bpf: 1800, q: 0.7, decay: 0.15, gain: 1.4 }, { type: 'triangle', hz: 185, pitchEnv: 1.5, decay: 0.08, gain: 1.1 }] },
  clap: { lane: 1, layers: [{ type: 'noise', bpf: 1300, q: 1.2, decay: 0.02, gain: 1.1 }, { type: 'noise', bpf: 1300, q: 1.2, decay: 0.02, gain: 1.1, delay: 0.011 }, { type: 'noise', bpf: 1250, q: 0.9, decay: 0.14, gain: 1.3, delay: 0.022 }] },
  rim: { lane: 1, layers: [{ type: 'noise', bpf: 2600, q: 4, decay: 0.03, gain: 1 }, { type: 'sine', hz: 1700, decay: 0.025, gain: 0.5 }] },
  hat: { type: 'noise', hpf: 8000, decay: 0.03, gain: 0.55, pan: -0.15 },
  ohat: { type: 'noise', hpf: 7000, decay: 0.2, gain: 0.42, pan: -0.15 },
  crash: { type: 'noise', hpf: 4200, decay: 1.5, gain: 0.6, pan: 0.2 },
  stick: { layers: [{ type: 'noise', bpf: 3000, q: 3, decay: 0.025, gain: 1 }, { type: 'sine', hz: 2100, decay: 0.02, gain: 0.4 }] },
  bass: { lane: 0, octave: 0, type: 'sawtooth', lpf: 900, q: 5, decay: 0.17, gain: 1.6 },
  bassLong: { lane: 0, octave: 0, type: 'sawtooth', lpf: 700, q: 3, decay: 0.7, gain: 1.5 },
  scratch: { type: 'noise', bpf: 2400, q: 2, decay: 0.018, gain: 0.5, pan: 0.2 },
  clav: { lane: 2, octave: 24, type: 'square', bpf: 1400, q: 1.8, decay: 0.07, gain: 1.2, pan: 0.2 },
  horns: { lane: 2, octave: 12, type: 'sawtooth', lpf: 2300, q: 0.9, decay: 0.2, gain: 1.5, pan: 0.1 },
  hornLong: { lane: 2, octave: 12, type: 'sawtooth', lpf: 1900, q: 0.9, decay: 0.9, gain: 1.4, pan: 0.1 },
  organ: { lane: 2, octave: 12, type: 'triangle', decay: 2.2, gain: 1.5 },
}

/** Voicings, in semitones from the key: the vamp is i9 to IV9, the horns stab triads. */
export const CHORDS = {
  i9: [3, 7, 10, 14],    // G B D F#: E minor 9 without its root (the bass has it)
  IV9: [9, 12, 15, 19],  // C# E G B: A9 without its root
  Em: [7, 12, 15],       // the horns: B E G
  G: [3, 7, 10],         // G B D
  A: [5, 9, 12],         // A C# E
  Bm: [7, 10, 14],       // B D F#
}

const groove = {
  kick: '2000000200200000',
  snare: '0000200101002001',
  hat: '2121212121212101',
  ohat: '0000000000000020',
  scratch: '0101101001011010',
}

/**
 * The song, section by section. Each part lists bar patterns that cycle
 * through the section; `last` replaces the section's final bar. `chart` is
 * what the decks play: per bar, a 16-step string per deck (only on eighths,
 * so a thumb can keep up), cycling the same way.
 */
export const SONG = {
  id: 'union-st-strut',
  title: 'UNION ST STRUT',
  bpm: 112,
  key: 40,        // E2
  swing: 0.18,    // the off sixteenths sit this much of a sixteenth late
  countIn: { stick: '3000200020002000' },
  sections: {
    intro: {
      parts: {
        kick: ['2000000200200000'],
        snare: ['0000200000002000'],
        hat: ['2020202020202020'],
        clav: [{ steps: '0030020000300200', chords: ['i9'] }],
        bass: [null, null, { steps: '3000000000200000', notes: [0, 0] }, { steps: '3000000000200020', notes: [0, 0, -2] }],
      },
      chart: [
        { fx: '0000100000001000' },
        { fx: '0000100000001000' },
        { a: '1000000000000000', fx: '0000000000001000' },
        { a: '1000000000000000', fx: '0000000000001000' },
      ],
    },
    groove: {
      parts: {
        ...wrap(groove),
        bass: [
          { steps: '3002002100302020', notes: [0, 12, 10, 0, 3, 5, 7] },
          { steps: '3002002100212020', notes: [0, 12, 10, 0, -5, -3, -2, -1] },
        ],
        clav: [
          { steps: '0030020000300200', chords: ['i9'] },
          { steps: '0030020000300200', chords: ['i9', 'i9', 'IV9', 'IV9'] },
        ],
        horns: [null, { steps: '0000000000000030', chords: ['A'] }],
      },
      chart: [
        { a: '1000000000100000', fx: '0000100000001000', b: '0010000000000000' },
        { a: '1000000000000000', fx: '0000100000001000', b: '0000000000100010' },
      ],
    },
    build: {
      parts: {
        kick: ['2000200020002000', '2000200020002000', '2000200020002000', '2000200020000000'],
        snare: ['0000200020002020', '0000200000202020', '2020202020202020', '1122222233330000'],
        hat: ['2020202020202020', '2020202020202020', '2020202020202020', '2020202020200000'],
        scratch: [null, null, '1111111111111111', '1111111111110000'],
        bass: [
          { steps: '2020202020202020', notes: [0, 12] },
          { steps: '2020202020202020', notes: [3, 15] },
          { steps: '2020202020202020', notes: [5, 17] },
          { steps: '3020202020200000', notes: [7, 19] },
        ],
        horns: [
          { steps: '0000000000003000', chords: ['Em'] },
          { steps: '0000000030003000', chords: ['G'] },
          { steps: '0000300030003000', chords: ['A'] },
          { steps: '0000300030000000', chords: ['Bm'] },
        ],
      },
      chart: [
        { a: '1000000000000000', fx: '0000100010001010' },
        { a: '1000000000000000', fx: '0000100000100010', b: '0000000010001000' },
        { a: '1000000000000000', fx: '0010001000100010', b: '0000100010001000' },
        { a: '1000000000000000', fx: '0010001000100000', b: '0000100010000000' },
      ],
    },
    drop: {
      parts: {
        crash: ['3000000000000000', null, null, null],
        kick: ['2000002200200000'],
        snare: ['0000300101003001'],
        clap: ['0000300000003000'],
        hat: ['2121212121212101'],
        ohat: ['0000000000000020'],
        scratch: ['0101101001011010'],
        bass: [
          { steps: '3002002100210030', notes: [0, 12, 10, 0, 3, 5, 7] },
          { steps: '3002002100202030', notes: [0, 12, 10, 0, -5, -2, -1] },
        ],
        clav: [{ steps: '0000020000000200', chords: ['i9', 'IV9'] }],
        horns: [
          { steps: '3000000000200000', chords: ['Em', 'A'] },
          { steps: '0030000000200020', chords: ['Em', 'A', 'A'] },
        ],
      },
      chart: [
        { a: '1000000000000010', fx: '0000100000001000', b: '1000000000100000' },
        { a: '1000000000000000', fx: '0000100000001000', b: '0010000000100010' },
      ],
    },
    breakdown: {
      parts: {
        kick: ['2000000000200000'],
        hat: ['0010001000100010'],
        rim: ['0000000000002000'],
        organ: [{ steps: '3000000000000000', chords: ['i9'] }, null, { steps: '3000000000000000', chords: ['IV9'] }, null],
        bassLong: [{ steps: '3000000000000000', notes: [0] }, { steps: '3000000000000000', notes: [0] }, { steps: '3000000000000000', notes: [5] }, null],
        bass: [null, null, null, { steps: '3000000020202020', notes: [5, -5, -3, -2, -1] }],
      },
      chart: [
        { b: '1000000000000000' },
        { a: '1000000000000000', fx: '0000000000001000' },
        { b: '1000000000000000' },
        { a: '1000000000000000', fx: '0000000000001000' },
      ],
    },
    outro: {
      parts: {
        crash: ['3000000000000000', null, null, null],
        ...wrap(groove),
        bass: [
          { steps: '3002002100302020', notes: [0, 12, 10, 0, 3, 5, 7] },
          { steps: '3002002100212020', notes: [0, 12, 10, 0, -5, -3, -2, -1] },
        ],
        clav: [
          { steps: '0030020000300200', chords: ['i9'] },
          { steps: '0030020000300200', chords: ['i9', 'i9', 'IV9', 'IV9'] },
        ],
        horns: [null, { steps: '0000000000000030', chords: ['A'] }],
      },
      chart: [
        { a: '1000000000100000', fx: '0000100000001000', b: '0010000000000000' },
        { a: '1000000000000000', fx: '0000100000001000', b: '0000000000100010' },
      ],
      // The last bar: everybody on the one, then it rings out.
      last: {
        parts: { kick: '3000000000000000', crash: '3000000000000000', bassLong: { steps: '3000000000000000', notes: [0] }, hornLong: { steps: '3000000000000000', chords: ['Em'] } },
        chart: { a: '1000000000000000', b: '1000000000000000' },
      },
    },
  },
}

function wrap(parts) {
  return Object.fromEntries(Object.entries(parts).map(([name, steps]) => [name, [steps]]))
}

/** The shape of the night, bar by bar: what each section asks of the DJ. */
export function sectionAt(bar, bars = 32) {
  const u = bar / bars
  if (u < 0.125) return 'intro'       // bars 0-3: the backbeat, then the one
  if (u < 0.375) return 'groove'      // 4-11: the band's in
  if (u < 0.5) return 'build'         // 12-15: it climbs, then a beat of silence
  if (u < 0.75) return 'drop'         // 16-23: the room goes
  if (u < 0.875) return 'breakdown'   // 24-27: breathe
  return 'outro'                      // 28-31: one more time, then out
}

/** Where `bar` sits in its section: the section, the bar's index in it, and whether it is the section's last. */
function place(bar, bars) {
  const name = sectionAt(bar, bars)
  let first = bar
  while (first > 0 && sectionAt(first - 1, bars) === name) first--
  let end = bar
  while (end < bars - 1 && sectionAt(end + 1, bars) === name) end++
  return { name, section: SONG.sections[name], index: bar - first, last: bar === end }
}

const cycle = (list, index) => (Array.isArray(list) ? list[index % list.length] : list) ?? null

/** Beats from the bar's downbeat to its `step`th sixteenth, swing and all. */
export function stepBeat(step, swing = SONG.swing) {
  return step / 4 + (step % 2 ? swing / 4 : 0)
}

const midiHz = (midi) => 440 * 2 ** ((midi - 69) / 12)
const VELOCITY = { 1: 0.35, 2: 0.8, 3: 1 }

/** The patterns that play in `bar`, by part name. Bar -1 is the count-in. */
export function barParts(bar, bars = 32) {
  if (bar < 0) return { stick: SONG.countIn.stick }
  const { section, index, last } = place(bar, bars)
  if (last && section.last) return section.last.parts
  const out = {}
  for (const [name, list] of Object.entries(section.parts)) {
    const pattern = cycle(list, index)
    if (pattern) out[name] = pattern
  }
  return out
}

/**
 * Every sound in `bar`, in time order: { step, beat, part, lane, gain, hz }.
 * `beat` counts from the set's first downbeat (bar 0); `hz` lists one pitch
 * per voice (a chord is several), or [null] for a drum.
 */
export function barEvents(bar, bars = 32) {
  const events = []
  for (const [part, pattern] of Object.entries(barParts(bar, bars))) {
    const instrument = INSTRUMENTS[part]
    const steps = typeof pattern === 'string' ? pattern : pattern.steps
    let hit = 0
    for (let step = 0; step < 16; step++) {
      const level = steps[step]
      if (level === '0' || level === undefined) continue
      let hz = [null]
      if (pattern.notes) hz = [midiHz(SONG.key + (instrument.octave || 0) + pattern.notes[hit % pattern.notes.length])]
      else if (pattern.chords) hz = CHORDS[pattern.chords[hit % pattern.chords.length]].map((note) => midiHz(SONG.key + (instrument.octave || 0) + note))
      events.push({ step, beat: bar * 4 + stepBeat(step), part, lane: instrument.lane ?? null, gain: VELOCITY[level] || 0.8, hz })
      hit++
    }
  }
  return events.sort((a, b) => a.step - b.step)
}

/** The deck strings for `bar`: { a, fx, b }, any of them missing for a bar that deck sits out. */
export function barChart(bar, bars = 32) {
  const { section, index, last } = place(bar, bars)
  if (last && section.last) return section.last.chart
  return cycle(section.chart, index) || {}
}

/** The whole chart: every record as { beat, lane }, in time order (doubles share a beat). */
export function songChart(bars = 32) {
  const notes = []
  for (let bar = 0; bar < bars; bar++) {
    const decks = barChart(bar, bars)
    for (const [lane, key] of ['a', 'fx', 'b'].entries()) {
      const steps = decks[key]
      if (!steps) continue
      for (let step = 0; step < 16; step++) if (steps[step] === '1') notes.push({ beat: bar * 4 + stepBeat(step), lane })
    }
  }
  return notes.sort((x, y) => x.beat - y.beat || x.lane - y.lane)
}
