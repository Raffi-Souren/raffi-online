// The movement thumb can sprint without borrowing the other thumb from Jump.
// Leave a gap on the way back so a shaky thumb doesn't keep changing pace.
export function stickSprint(distance, running) {
  return distance >= (running ? 54 : 72)
}

// Resolve a grounded Simple touch once. Give a downward swipe a little
// longer to cross the button, without delaying taps or an upward flick.
export function jumpGesture(dx, dy, elapsedMs, lifted = false) {
  const down = dy > Math.abs(dx)
  if (down && dy >= 20) return 'slide'
  if (lifted || dy <= -12 || elapsedMs >= (down && dy >= 6 ? 160 : 70)) return 'jump'
  return null
}

// A street with nothing to interact with needs no placeholder button.
// Jump stays under the thumb even when an offer comes into range.
export function touchActions({ foot, traversal, boarding, dialogue, busy, mission, interaction, motion, extras, upstairs }) {
  const context = !busy && (mission || interaction)
  const free = foot && !dialogue && !busy
  return {
    action: dialogue || !foot || !!context,
    jump: boarding || traversal,
    slide: boarding || (traversal && !context &&
      (extras || motion?.surface === 'scaffold' || motion?.nearBarrier === 'slide' || motion?.phase === 'slide')),
    punch: boarding || (free && traversal && !upstairs && extras),
  }
}

export function deferNotice({ blocking, touch, shortPortrait }) {
  return blocking || shortPortrait || touch
}

// Advice temporarily covers a street goal. Keep the underlying objective
// intact so changing jobs or losing Heat never restores a stale marker.
export function streetObjective(goal, tier, driving) {
  if (!tier) return goal
  return driving ? 'Lose the patrol or use a repaint bay' : 'Stay out of sight until Heat fades'
}
