/** First Fitting. The walk runs on World ticks, even with the music muted. */
export const BPM = 108
export const BEATS_PER_ACT = 8

export const LOOKS = [
  {
    name: 'Fire Escape', primary: 0xe73937, accent: 0xffb320, trim: 0xfff4d6,
    description: 'A saffron cape spills out of a red trench.',
  },
  {
    name: 'Night Transfer', primary: 0x3853ec, accent: 0x62ffce, trim: 0x191434,
    description: 'Mint chevrons wrap an oversized cobalt puffer.',
  },
  {
    name: 'Petal Press', primary: 0xd29bff, accent: 0xff368a, trim: 0x4e113f,
    description: 'An orchid suit trails fuchsia from one hip.',
  },
]

// Absolute beats. Each move takes one step. A split offers either wing,
// and a pose lands in the lane the player chose, even after a missed mark.
const move = (beat, lane) => ({ beat, type: 'move', lane })
const split = beat => move(beat, null)
const pose = beat => ({ beat, type: 'pose', lane: null })

export const ACTS = [
  {
    name: 'Stoop Light', description: 'Porch lights ripple down Henry Street.',
    cues: [move(2, -1), pose(4), move(6, 0)],
  },
  {
    name: 'Fulton Bloom', description: 'Shop awnings open into flowers.',
    cues: [move(9, 1), pose(11), move(13, 0), pose(15)],
  },
  {
    name: 'Bridge Fold', description: 'Bridge cables pleat like silk.',
    cues: [split(17), pose(19), move(20, 0), move(21, -1), pose(23)],
  },
  {
    name: 'Red Hook Tide', description: 'The harbor lifts the front row.',
    cues: [move(25, 0), move(26, 1), pose(28), move(29, 0), pose(31)],
  },
  {
    name: 'Atlantic Halo', description: 'Gold rings rise above the terminal.',
    cues: [split(33), pose(34), move(35, 0), pose(36), split(37), pose(38), pose(39)],
  },
]

export const CUES = ACTS.flatMap(act => act.cues)
export const TOTAL_BEATS = ACTS.length * BEATS_PER_ACT

export function createRunway(lookIndex = 0) {
  return {
    look: Number.isInteger(lookIndex) && LOOKS[lookIndex] ? lookIndex : 0,
    frame: 0, beat: 0, act: 0, actBeat: 0, done: false,
    lane: 0, fromLane: 0, moveFrame: null, poseFrame: null,
    score: 0, hits: 0, perfect: 0, misses: 0, combo: 0, bestCombo: 0,
    total: CUES.length, next: CUES[0], last: null,
  }
}

function judge(s, rating) {
  const { beat, type } = s.next
  let points = 0
  if (rating === 'miss') {
    s.misses++
    s.combo = 0
  } else {
    points = (rating === 'perfect' ? 100 : 70) + 5 * Math.min(4, s.combo)
    s.score += points
    s.hits++
    if (rating === 'perfect') s.perfect++
    s.combo++
    s.bestCombo = Math.max(s.combo, s.bestCombo)
  }
  s.last = { frame: s.frame, beat, type, lane: s.lane, rating, points }
  s.next = CUES[s.hits + s.misses] ?? null
}

/** Advance one 60 Hz tick. Inputs are fresh presses. Unscored taps still
 * animate, so the player can improvise between cues or correct a wrong turn. */
export function stepRunway(s, { left, right, pose } = {}) {
  if (s.done) return s
  s.frame++
  s.beat = Math.min(TOTAL_BEATS, s.frame * BPM / 3600)
  s.act = Math.min(ACTS.length - 1, Math.floor(s.beat / BEATS_PER_ACT))
  s.actBeat = s.beat - s.act * BEATS_PER_ACT
  s.done = s.beat === TOTAL_BEATS

  const direction = Number(!!right) - Number(!!left)
  const lane = Math.max(-1, Math.min(1, s.lane + direction))
  if (lane !== s.lane) {
    s.fromLane = s.lane
    s.lane = lane
    s.moveFrame = s.frame
  }
  if (pose) s.poseFrame = s.frame

  const cue = s.next
  if (!cue) return s
  // Round each target from the start. Rounding the length of a beat instead
  // would lose 13 ticks by the last pose. The opening act allows extra slack.
  const offset = s.frame - Math.round(cue.beat * 3600 / BPM)
  const goodTicks = cue.beat < BEATS_PER_ACT ? 16 : 13
  if (offset > goodTicks) {
    judge(s, 'miss')
  } else if (offset >= -goodTicks) {
    // Already on the mark after a miss? Pose there instead of stepping away.
    const onMark = cue.lane === null ? lane !== 0 : lane === cue.lane
    const hit = cue.type === 'pose' ? pose : onMark && (direction || pose)
    if (hit) judge(s, Math.abs(offset) <= 6 ? 'perfect' : 'good')
  }
  return s
}

/** Accuracy is a percentage. Streaks add points without raising the grade.
 * Every walk finishes, so the score can be chased again on an encore. */
export function runwayResult(s) {
  const accuracy = Math.round((70 * s.hits + 30 * s.perfect) / s.total)
  const grade = accuracy >= 94 ? 'S' : accuracy >= 78 ? 'A' : accuracy >= 54 ? 'B' : 'C'
  return {
    score: s.score, grade, hits: s.hits, perfect: s.perfect, total: s.total,
    bestCombo: s.bestCombo, accuracy, done: s.done,
  }
}
