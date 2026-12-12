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
