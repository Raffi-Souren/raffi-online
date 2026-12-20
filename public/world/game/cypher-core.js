// One bar, eight swung eighths. The challenge cards use the same one-based
// step numbers as the sequencer. A row's low bit is the downbeat.
export const PARTS = ['Kick', 'Clap', 'Bass']
const mask = (...steps) => steps.reduce((bits, step) => bits | (1 << (step - 1)), 0)
const count = bits => bits.toString(2).split('1').length - 1
const after = bits => (bits << 1 & 255) | (bits >> 7)

export const ROUNDS = [
  {
    bpm: 96, root: 36,
    call: 'I’m the A on the express. You still waiting for a ride.',
    reply: 'You skipped half the stops. I got the whole block outside.',
    loop: [mask(1, 5), mask(3, 7), mask(1, 6)],
    cues: ['Kick on 1 & 6', 'Two claps', 'Bass on 4 & 8'],
    judge: ([kick, clap, bass]) => [
      (kick & mask(1, 6)) === mask(1, 6), count(clap) === 2, (bass & mask(4, 8)) === mask(4, 8),
    ],
  },
  {
    bpm: 102, root: 38,
    call: 'I could fill the whole pier with the people in my line.',
    reply: 'That’s the ferry, Dot. They’ve been here since nine.',
    loop: [mask(1, 4), mask(3, 7), mask(1, 5, 7)],
    cues: ['Three kicks', 'Two even claps', 'Bass = kicks'],
    judge: ([kick, clap, bass]) => [
      count(kick) === 3, count(clap) === 2 && !(clap & 85), bass === kick && kick !== 0,
    ],
  },
  {
    bpm: 110, root: 41,
    call: 'When the lights hit the bridge, the whole city knows my name.',
    reply: 'I cut the power for a bar. They kept clapping just the same.',
    loop: [mask(1, 3, 6), mask(3, 7), mask(1, 6)],
    cues: ['Three kicks', 'Clap one step later', 'Two solo bass hits'],
    judge: ([kick, clap, bass]) => [
      count(kick) === 3, clap === after(kick) && kick !== 0, count(bass) === 2 && !(bass & (kick | clap)),
    ],
  },
]

export function flipPad(loop, row, step) {
  return loop.map((bits, i) => i === row ? bits ^ (1 << step) : bits)
}

// A soft hat marks the pulse even if all the pads are off. The bass plays
// different notes per column, so two winning arrangements can sound distinct.
export function cypherBar(round, loop, bar) {
  const events = []
  const notes = [0, 12, 7, 3, 0, -2, 7, 10]
  for (let i = 0; i < 8; i++) {
    const beat = bar * 4 + i * .5 + (i % 2 ? .065 : 0)
    events.push({ beat, part: 'hat', gain: i % 2 ? .42 : .22, hz: [null] })
    for (const [row, part] of ['kick', 'clap', 'sub'].entries()) {
      if (!(loop[row] & (1 << i))) continue
      const hz = row === 2 ? 440 * 2 ** ((round.root + notes[i] - 69) / 12) : null
      events.push({ beat, part, gain: row === 2 ? .72 : .9, hz: [hz] })
    }
  }
  return events
}

export function cypherStep(beat) {
  const phase = beat % 4
  return beat < 0 ? -1 : Math.floor(phase) * 2 + (phase % 1 >= .565 - 1e-8 ? 1 : 0)
}
