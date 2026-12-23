/** Applies the contextual touch HUD (rules in hud-context-core.js) to the page. */
import { state } from '../engine/state.js'
import { createHudContext } from './hud-context-core.js'

let context = null
let els = null
let last = null
let applied = ''

/** Binds the HUD: wakes on a tap on the view (not on the controls). */
export function initHudContext(elements) {
  els = elements
  context = createHudContext()
  // A drag or a pinch changes the view without bringing the whole HUD back.
  // Count contacts on the view only. The other thumb may be steering.
  const contacts = new Set()
  let tap = null
  els.view?.addEventListener('pointerdown', e => {
    contacts.add(e.pointerId)
    tap = contacts.size === 1 ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null
  })
  els.view?.addEventListener('pointermove', e => {
    if (tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 8) tap = null
  })
  els.view?.addEventListener('pointerup', e => {
    contacts.delete(e.pointerId)
    if (tap?.id === e.pointerId) {
      context.wake(state.time)
      // A fading button can still be visible after closing Pause. Activate
      // all the targets on release, even if the next frame is expensive.
      updateHudContext()
    }
    tap = null
  })
  const cancel = e => {
    contacts.delete(e.pointerId)
    if (tap?.id === e.pointerId) tap = null
  }
  els.view?.addEventListener('pointercancel', cancel)
  els.view?.addEventListener('lostpointercapture', cancel)
}

/** Call once a frame; marks what is quiet on the HUD root for the CSS. */
export function updateHudContext() {
  if (!context || !els?.hud) return
  const touch = els.touch && !els.touch.classList.contains('hidden')
  const p = state.player
  const t = state.time
  // Speed over the last simulation step; a frame without a step keeps the last reading.
  if (!last) last = { t, x: p.x, z: p.z, speed: 0 }
  else if (t > last.t) last = { t, x: p.x, z: p.z, speed: Math.hypot(p.x - last.x, p.z - last.z) / (t - last.t) }
  const speed = last.speed
  const show = context.update(t, {
    speed,
    mode: state.mode,
    heat: Number(els.compliance?.dataset.tier || 0),
    cash: els.wallet?.textContent || '',
    objective: els.objective?.textContent || '',
    unread: els.phone?.hasAttribute('data-unread') || false,
    paused: state.paused,
  })
  // Only a touch HUD goes quiet; a keyboard player keeps the full readout.
  const quiet = touch ? Object.keys(show).filter((key) => !show[key]).join(' ') : ''
  if (quiet !== applied) {
    applied = quiet
    if (quiet) els.hud.dataset.quiet = quiet
    else delete els.hud.dataset.quiet
  }
}
