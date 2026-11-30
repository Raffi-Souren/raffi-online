/**
 * A contextual touch HUD, the way GTA does it: when nothing calls for them,
 * the secondary pieces fade away and the screen is the street, the map and
 * your thumbs. They come back when you stop, tap the view, get in or out of
 * a ride, or when what they show changes.
 *
 * - Always on: the map, the movement stick, the actions for what you are
 *   doing (gas, brake, exit...) and Pause.
 * - Secondary (zoom, radio, camera, the question block): on while you are
 *   stopped, for a few seconds after a tap on the view, after getting in or
 *   out, and at the start.
 * - Phone: as secondary, and always while a text is unread.
 * - Heat, clock and cash: as secondary, always while there is heat, and for
 *   a few seconds after the cash changes.
 * - Objective: as secondary, and for a few seconds after it changes.
 */

export const HUD_CONTEXT = { wake: 4, stop: 1.2, cash: 4, objective: 6, boot: 8 }

/** Pure: feed it the moment, get back what to show. */
export function createHudContext(cfg = HUD_CONTEXT) {
  let wakeUntil = cfg.boot
  let stoppedSince = null
  let lastMode = null
  let lastCash = null
  let cashUntil = -Infinity
  let lastObjective = null
  let objectiveUntil = -Infinity
  const wake = (t, seconds = cfg.wake) => { wakeUntil = Math.max(wakeUntil, t + seconds) }
  return {
    wake,
    update(t, { speed = 0, mode = 'foot', heat = 0, cash = '', objective = '', unread = false, paused = false } = {}) {
      if (mode !== lastMode) { if (lastMode !== null) wake(t); lastMode = mode }
      if (cash !== lastCash) { if (lastCash !== null) cashUntil = t + cfg.cash; lastCash = cash }
      if (objective !== lastObjective) { if (objective) objectiveUntil = t + cfg.objective; lastObjective = objective }
      const moving = speed > (mode === 'vehicle' ? 1 : 0.6)
      if (moving) stoppedSince = null
      else if (stoppedSince === null) stoppedSince = t
      const awake = paused || t < wakeUntil || (stoppedSince !== null && t - stoppedSince >= cfg.stop)
      return {
        secondary: awake,
        phone: awake || unread,
        heat: awake || heat > 0 || t < cashUntil,
        objective: awake || t < objectiveUntil,
      }
    },
  }
}
