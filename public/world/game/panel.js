/**
 * RAFFI WORLD — the shell every panel over the street shares: where you are, a
 * way out, a stage, one line of somebody's voice and a few big buttons. While
 * one is open the city stands still behind it (main.js) and only the panel's
 * `update(dt)` runs. One panel is open at a time.
 *
 * Keys reach the panel before the game does. Tab stays inside, Escape steps
 * back, Space and Enter press the focused button, and `onKey(event, down)`
 * sees everything first: return true to say it was yours. A gamepad arrives at
 * `onPad(name, down)` as action, second, punch, radio, left, right, up, down…;
 * whatever it leaves alone, A presses the focused button and B or Start steps back.
 */
import * as THREE from 'three'
import { pollPanelPad, resetInput } from '../engine/input.js'

let shown = null

export const panelOpen = () => !!shown

/** The camera a panel wants the scene drawn from behind it, or null to leave the last frame there. */
export const panelView = (aspect) => shown?.view?.(aspect) || null

let lens = null
/** A camera for a panel's `view`, from [x, y, z, x, y, z]: where it stands and what it looks at. */
export function lensAt([x, y, z, ...at], aspect) {
  lens ||= new THREE.PerspectiveCamera(50, 1, 0.1, 400)
  lens.fov = aspect < 1 ? 62 : 46
  lens.aspect = aspect
  lens.position.set(x, y, z)
  lens.lookAt(...at)
  lens.updateProjectionMatrix()
  lens.updateMatrixWorld(true)
  return lens
}

/** The stick, as of the last `updatePanel`. */
export const panelStick = { x: 0, y: 0 }

/**
 * `spec`: { id, place, title, exit, onExit, onKey, onPad, update(dt), view(aspect), onClose }.
 * Leaving calls `onExit` (or just closes). `onClose` runs once, however it closes.
 * Returns { root, stage, title(text), say(text), buttons(list), close() }.
 */
export function openPanel({ id, place, title = '', exit = 'Step back', onExit, onKey, onPad, update, view, onClose }) {
  closePanel()
  const root = document.createElement('section')
  root.id = id
  root.className = 'panel'
  root.setAttribute('role', 'dialog')
  root.setAttribute('aria-modal', 'true')
  root.setAttribute('aria-label', [place, title].filter(Boolean).join(' · '))
  root.innerHTML = `<header><div><span class="panel-place"></span><h2></h2></div></header>
    <div class="panel-stage"></div>
    <footer><p class="panel-say" role="status"></p><div class="panel-buttons"></div></footer>`
  const heading = root.querySelector('h2')
  const line = root.querySelector('.panel-say')
  const row = root.querySelector('.panel-buttons')
  root.querySelector('.panel-place').textContent = place || ''
  heading.textContent = title
  const leave = () => (onExit ? onExit() : panel.close())
  const way = panelButton({ id: id + '-exit', label: exit, onPress: leave })
  way.classList.add('panel-exit')
  root.querySelector('header').append(way)

  const panel = {
    root, stage: root.querySelector('.panel-stage'), onKey, onPad, update, view, leave,
    title(text) { heading.textContent = text },
    say(text) { if (line.textContent !== text) line.textContent = text },
    /** Replaces the footer's buttons (see panelButton) and returns them by id. */
    buttons(list) {
      const active = document.activeElement
      const held = row.contains(active) ? active.id : null
      const made = list.map(panelButton)
      row.replaceChildren(...made)
      // Whoever was on a button stays on it; a panel that just opened starts on its main one.
      if (held !== null || active === document.body || (fresh && active === way)) {
        ;(made.find((button) => button.id === held) || made.find((button) => button.classList.contains('primary')) || made[0] || way).focus({ preventScroll: true })
      }
      fresh = false
      return Object.fromEntries(made.map((button) => [button.id, button]))
    },
    close() {
      if (shown !== panel) return
      shown = null
      window.removeEventListener('keydown', onKeyEvent, true)
      window.removeEventListener('keyup', onKeyEvent, true)
      root.remove()
      opener?.focus?.({ preventScroll: true })
      resetInput()
      onClose?.()
    },
  }
  const opener = document.activeElement
  let fresh = true
  shown = panel
  resetInput()
  // Whatever is still held down opened this panel. It is not an answer to it.
  pollPanelPad()
  document.body.append(root)
  window.addEventListener('keydown', onKeyEvent, true)
  window.addEventListener('keyup', onKeyEvent, true)
  way.focus({ preventScroll: true })
  return panel
}

export function closePanel() { shown?.close() }

/**
 * A button that answers a finger on the way down, so timing is honest, and a
 * keyboard or a screen reader as usual. `onPress(event)`, `onRelease()`.
 */
export function panelButton({ id, label, html, primary = false, pressed, disabled = false, onPress, onRelease }) {
  const button = document.createElement('button')
  button.type = 'button'
  if (id) button.id = id
  if (html) button.innerHTML = html
  else button.textContent = label
  if (html && label) button.setAttribute('aria-label', label)
  if (primary) button.classList.add('primary')
  if (pressed !== undefined) button.setAttribute('aria-pressed', String(pressed))
  button.disabled = disabled
  let down = false
  const release = () => { if (down) { down = false; onRelease?.() } }
  button.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0 || button.disabled) return
    event.preventDefault()
    button.focus({ preventScroll: true })
    down = true
    if (onRelease) { try { button.setPointerCapture(event.pointerId) } catch {} }
    onPress?.(event)
  })
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(type, release)
  // iOS answers a touch with a late second tap at whatever is there by then.
  button.addEventListener('touchend', (event) => event.preventDefault(), { passive: false })
  button.addEventListener('click', (event) => {
    if (event.detail || button.disabled) return
    onPress?.(event)
    onRelease?.()
  })
  return button
}

function onKeyEvent(event) {
  if (!shown || event.altKey || event.ctrlKey || event.metaKey) return
  const down = event.type === 'keydown'
  event.stopImmediatePropagation()
  if (shown.onKey?.(event, down)) { event.preventDefault(); return }
  if (!down) return
  if (event.key === 'Tab') {
    event.preventDefault()
    const stops = [...shown.root.querySelectorAll('button:not(:disabled), input, [tabindex="0"]')].filter((el) => el.getClientRects().length)
    const index = stops.indexOf(document.activeElement)
    stops[(index + (event.shiftKey ? stops.length - 1 : 1) + stops.length) % stops.length]?.focus()
  } else if (event.key === 'Escape') {
    event.preventDefault()
    if (!event.repeat) shown.leave()
  } else if ((event.code === 'Space' || event.key === 'Enter') && event.repeat) event.preventDefault()
}

export function updatePanel(dt) {
  const panel = shown
  if (!panel) return
  const pad = pollPanelPad()
  Object.assign(panelStick, pad.move)
  for (const [names, down] of [[pad.down, true], [pad.up, false]]) {
    for (const name of names) {
      if (shown !== panel) return
      if (panel.onPad?.(name, down) || !down) continue
      if (name === 'second' || name === 'pause') panel.leave()
      else if (name === 'action' && panel.root.contains(document.activeElement)) document.activeElement.click?.()
    }
  }
  if (shown === panel) panel.update?.(dt)
}
