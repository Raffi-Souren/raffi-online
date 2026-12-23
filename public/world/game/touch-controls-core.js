// The movement thumb can sprint without borrowing the other thumb from Jump.
// Leave a gap on the way back so a shaky thumb doesn't keep changing pace.
export function stickSprint(distance, running) {
  return distance >= (running ? 54 : 72)
}

// A street with nothing to interact with needs no placeholder button.
// The right thumb keeps Jump and Run even when an offer comes into range.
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

// One notice at a time in normal play. The timed race has its own measured
// caption and timing lanes on larger screens.
export function deferNotice({ blocking, touch, shortPortrait, race }) {
  return blocking || shortPortrait || (touch && !race)
}
