/** Presentation only. The mission owns the outcome, tell odds and 700 ms clock. */
export function shootoutFrame(aspect) {
  // Look down the same penalty spot at any aspect. Leave shoulder room beyond
  // both posts even when playing in the desktop's portrait window.
  const span = Math.max(8, 10.6 / Math.max(.3, aspect))
  return {
    fov: 360 / Math.PI * Math.atan(span / 36),
    height: .18 + span * .165,
    targetY: 1.6 - .08 * span,
  }
}

/**
 * The corner a finger means: -1 left, 1 right, 0 for neither. Points are in
 * goal units, with the corners at x = ±1 and y = 0 level with them, down
 * positive. A held finger means the side it is on, as at the bedroom hoop. A
 * flick is let go long before it reaches the goal, so follow it there. A level
 * swipe simply means its direction.
 */
export function strokeLane(from, to, seconds) {
  const dx = to.x - from.x, up = from.y - to.y
  let x = to.x
  if (seconds < .3 && Math.hypot(dx, up) > .2) {
    if (up < Math.abs(dx) * .5) x = dx
    else if (to.y > 0) x += dx / up * to.y
  }
  return Math.abs(x) < .18 ? 0 : Math.sign(x)
}

/** The ball on its way to the keeper: 0 on the spot, 1 at his hands. */
export function kickPath(lane, flight) {
  return {
    x: lane * 3.08 * flight,
    y: .25 + .98 * flight + .47 * Math.sin(flight * Math.PI),
    z: -19 - 9.5 * flight,
  }
}

export function shootoutPose(shoot, lane, clock) {
  const live = shoot.phase === 'resolve'
  const elapsed = live ? Math.max(0, .7 - shoot.resolveTimer) : 0
  const flight = Math.min(1, elapsed / .42)
  const dive = flight * flight * (3 - 2 * flight)
  const follow = Math.max(0, (elapsed - .42) / .28)
  const side = live && lane ? shoot.keeperDive : 0
  const goal = live && lane !== 0 && lane !== side
  const lean = shoot.tell * (1 - dive)
  // The keeper can bluff. Nothing before release reveals the actual dive.
  const sway = Math.sin(clock * 4) * (1 - dive)
  const reach = side * dive
  const keeperX = lean * .29 + reach * (1.84 + .48 * follow)
  const keeperY = .94 + .33 * Math.sin(Math.PI * flight) + (.24 - .8 * follow) * Math.abs(reach)
  const ball = kickPath(live ? lane : 0, flight)
  // At contact the ball is level with outstretched hands. A goal sinks into
  // the net, a parry comes back out, a centre shot stays in the keeper's arms.
  return {
    keeperX, keeperY, tilt: -.2 * lean - 1.33 * reach + .025 * sway,
    lead: lean + reach, reach: Math.abs(reach), catch: side ? 0 : dive, sway,
    x: ball.x + (live ? lane * (goal ? .36 : .98) * follow : 0),
    y: ball.y + (goal ? -.93 * follow ** 2 : lane ? .9 * follow : -.05 * follow),
    z: ball.z + (goal ? -2.85 : lane ? 3.45 : 0) * follow,
    rotation: -elapsed * 21,
    result: flight < 1 ? '' : goal ? 'goal' : 'save',
  }
}
