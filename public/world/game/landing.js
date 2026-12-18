/** The renderer and fishing game arrive only when somebody boards. */
function loadingPanel(cancel) {
  const panel = document.createElement('dialog')
  panel.id = 'river-boarding'
  panel.setAttribute('aria-label', 'Boarding on the East River')
  const back = document.createElement('button')
  back.type = 'button'
  back.textContent = 'Stay on shore'
  back.addEventListener('click', cancel)
  panel.addEventListener('cancel', cancel)
  panel.append('Getting the boat ready…', back)
  document.body.append(panel)
  try { panel.showModal() } catch (error) { panel.remove(); throw error }
  return () => panel.remove()
}

/** All entrances share one visit. Cancel can win while the import is pending,
 * and a late response must never start a ride over the resumed city. */
export function createRiverTrip({ pause, resume, failed, canStart = () => true, load = () => import('./east-river.js'), loading = loadingPanel }) {
  // Keep the day's log across reboarding without tying a ride to a city save.
  const log = { catches: new Map(), best: null }
  let trip = null
  return {
    get active() { return trip !== null },
    abort() { trip?.abort() },
    async board() {
      if (trip) return false
      const controller = new AbortController()
      const { signal } = controller
      trip = controller
      let hide
      try {
        pause()
        const cancelled = new Promise(resolve => signal.addEventListener('abort', () => resolve(null), { once: true }))
        hide = loading(() => controller.abort())
        const game = await Promise.race([load(), cancelled])
        hide()
        hide = null
        // A hidden desktop may have suspended the city mid-download,
        // before the boat had a chance to receive the same host message.
        if (signal.aborted || !canStart()) return false
        await game.openEastRiver({ signal, log })
        return !signal.aborted
      } catch {
        if (!signal.aborted) failed()
        return false
      } finally {
        hide?.()
        trip = null
        resume()
      }
    },
  }
}
