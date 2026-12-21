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
  // At contact the ball is level with outstretched hands. A goal sinks into
  // the net, a parry comes back out, a centre shot stays in the keeper's arms.
  return {
    keeperX, keeperY, tilt: -.2 * lean - 1.33 * reach + .025 * sway,
    lead: lean + reach, reach: Math.abs(reach), catch: side ? 0 : dive, sway,
    x: live ? lane * (3.08 * flight + (goal ? .36 : .98) * follow) : 0,
    y: .25 + .98 * flight + .47 * Math.sin(flight * Math.PI)
      + (goal ? -.93 * follow ** 2 : lane ? .9 * follow : -.05 * follow),
    z: -19 - 9.5 * flight + (goal ? -2.85 : lane ? 3.45 : 0) * follow,
    rotation: -elapsed * 21,
    result: flight < 1 ? '' : goal ? 'goal' : 'save',
  }
}
