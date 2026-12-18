/** One boot, one waiter. The host can hide a frame without hiding its tab. */
export function createFirstFrameGate(view, hostActive, graphicsFailed) {
  let wake = null
  return {
    async wait() {
      // Check on entry and after every notification. A quick switch back to
      // Arcade can hide the city again before the promise continuation runs.
      while (!graphicsFailed()) {
        // The iframe can be hidden before the first activity message arrives.
        // frameElement is null when standalone or framed across origins.
        if (hostActive() && !view.document.hidden && view.frameElement?.getAttribute('aria-hidden') !== 'true') return true
        await new Promise(resolve => { wake = resolve })
      }
      return false
    },
    changed() {
      wake?.()
      wake = null
    },
  }
}

/** Only offer a lighter graphics setting after a working context was lost. */
export function recoveryFor(error, { contextLost = false, validSave = false, saveChecked = false } = {}) {
  const unavailable = !contextLost && /webgl|graphics context|context creation|gpu adapter/i.test(String(error?.message || error || ''))
  const save = validSave
    ? 'A verified local save is on this browser. Choose Continue once the game loads.'
    : saveChecked ? 'No valid local save was found.' : 'Existing browser saves have not been changed.'

  if (unavailable) {
    return {
      kind: 'graphics-unavailable',
      title: 'This browser cannot start 3D.',
      message: 'Pick another game on the shelf, or enable hardware acceleration and restart your browser. Raffi World needs WebGL2.',
      offerPerformance: false,
      save,
    }
  }
  return {
    kind: contextLost ? 'context-lost' : 'load-failed',
    title: contextLost ? 'The graphics session was interrupted.' : 'Part of the city could not load.',
    message: contextLost
      ? 'Reload to restart the graphics session. If this keeps happening, try performance mode.'
      : 'Reload to retry the game assets. If they still fail, check your connection or try again shortly.',
    offerPerformance: contextLost,
    save,
  }
}
