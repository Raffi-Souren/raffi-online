// A stopped player can reach Phone and Pause without asking for the other
// controls. Only an intentional tap on the scene reveals camera and radio.
export const HUD_CONTEXT = { wake: 4, stop: 1.2, cash: 4, objective: 6 }

/** Pure: feed it the moment, get back what to show. */
export function createHudContext(cfg = HUD_CONTEXT) {
  let wakeUntil = -Infinity
  let stoppedSince = -Infinity
  let lastCash = null
  let cashUntil = -Infinity
  let lastObjective = null
  let objectiveUntil = -Infinity
  const wake = (t, seconds = cfg.wake) => { wakeUntil = Math.max(wakeUntil, t + seconds) }
  return {
    wake,
    update(t, { speed = 0, mode = 'foot', heat = 0, cash = '', objective = '', unread = false, paused = false } = {}) {
      if (cash !== lastCash) { if (lastCash !== null) cashUntil = t + cfg.cash; lastCash = cash }
      if (objective !== lastObjective) { if (objective) objectiveUntil = t + cfg.objective; lastObjective = objective }
      const moving = speed > (mode === 'vehicle' ? 1 : 0.6)
      if (moving) stoppedSince = null
      else if (stoppedSince === null) stoppedSince = t
      // Pausing freezes game time. Don't carry the last street tap out of the menu.
      if (paused) wakeUntil = -Infinity
      const awake = paused || t < wakeUntil
      const stopped = stoppedSince !== null && t - stoppedSince >= cfg.stop
      return {
        secondary: awake,
        phone: awake || unread || stopped,
        heat: heat > 0,
        details: awake || t < cashUntil,
        objective: awake || heat > 0 || t < objectiveUntil,
      }
    },
  }
}
