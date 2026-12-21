/** A side-on hoist. Dimensions use the drawing's 600 × 480 coordinate system.
 * Fit the two outer cases before lowering the sub between them. */
export const CASES = [
  { name: 'Tape deck', bay: 166, length: 222, arc: 1.08, period: 6, side: 1 },
  { name: 'Tube amp', bay: 434, length: 207, arc: 1.19, period: 5, side: -1 },
  { name: 'Bass cabinet', bay: 300, length: 188, arc: 1.28, period: 4.5, side: 1 },
]

export const DECK_Y = 402
const CROOK_Y = 56
const SETTLE_TICKS = 39
const CATCH_TICKS = 33

export function createLoad(steady = false) {
  return { loaded: 0, phase: 'swing', ticks: 0, angle: 0, mistakes: 0, points: 0,
    misses: 0, steady, release: null }
}

// The load keeps a little lateral travel as the brake bites. The same
// prediction drives the hanging plumb line, grading and the descent.
function swing(state, cargo) {
  const omega = 2 * Math.PI / cargo.period
  const angle = cargo.side * cargo.arc * Math.cos(state.angle)
  const x = 300 + cargo.length * Math.sin(angle)
  const height = CROOK_Y + (cargo.length - 72) * Math.cos(angle) + 108
  const drift = -cargo.length * Math.cos(angle) * cargo.side * cargo.arc * omega * Math.sin(state.angle)
  const aim = x + drift * .09
  const offset = aim - cargo.bay
  return { x, height, aim, offset, tilt: -angle * 6, ready: Math.abs(offset) <= 56 }
}

export function yardPose(state) {
  if (state.phase === 'done') return null
  const cargo = CASES[state.loaded]
  if (state.phase === 'swing') return swing(state, cargo)
  const { x, height, aim, tilt, ready, duration } = state.release
  if (state.phase === 'settle') {
    return { x: cargo.bay, height: DECK_Y, tilt: 0, aim, ready: false }
  }
  // An off-centre case gets caught above the stack, then winched back.
  const u = state.phase === 'drop' ? state.ticks / duration : Math.min(1, 1.22 * (1 - state.ticks / CATCH_TICKS))
  const end = ready ? DECK_Y : Math.min(DECK_Y - (state.loaded ? 94 : 12), height + 48)
  const fraction = 1 - (1 - u) ** 2
  const atHook = x + (aim - x) * fraction
  // Guide rails square the case before its lower corners reach any packed gear.
  const seat = ready ? Math.min(1, Math.max(0, (u - .18) * 3)) : 0
  return {
    x: atHook + (cargo.bay - atHook) * seat,
    height: height + (end - height) * u * u,
    tilt: tilt * (1 - u), aim, ready: false,
  }
}

export function dropCase(state) {
  if (state.phase !== 'swing') return state
  const pose = yardPose(state)
  const duration = Math.round(12 + Math.sqrt(DECK_Y - pose.height) * 1.5)
  return { ...state, phase: 'drop', ticks: 0, release: { ...pose, duration } }
}

// Called from the dialog's private 60 Hz clock. Misses slow the current
// swing but never erase earlier placements or spend the driving timer.
export function stepLoad(state) {
  if (state.phase === 'done') return state
  const ticks = state.ticks + 1
  if (state.phase === 'swing') {
    const speed = state.steady ? .48 : Math.max(.54, 1 - state.misses * .16)
    const angle = state.angle + 2 * Math.PI * speed / (60 * CASES[state.loaded].period)
    return { ...state, ticks, angle }
  }
  if (state.phase === 'drop' && ticks >= state.release.duration) {
    if (!state.release.ready) return { ...state, ticks: 0, phase: 'miss', misses: state.misses + 1, mistakes: state.mistakes + 1 }
    const accuracy = 1 - Math.abs(state.release.offset) / 56
    return { ...state, ticks: 0, phase: 'settle', points: state.points + .5 + .5 * accuracy }
  }
  if (state.phase === 'miss' && ticks >= CATCH_TICKS) {
    return { ...state, ticks: 0, phase: 'swing', release: null }
  }
  if (state.phase === 'settle' && ticks >= SETTLE_TICKS) {
    const loaded = state.loaded + 1
    return { ...state, ticks: 0, angle: 0, loaded, misses: 0, phase: loaded === CASES.length ? 'done' : 'swing', release: null }
  }
  return { ...state, ticks }
}

export function loadQuality(state) {
  return Math.max(0, state.points / CASES.length - state.mistakes * .08)
}
