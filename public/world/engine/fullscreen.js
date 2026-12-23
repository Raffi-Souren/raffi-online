// Dispatch synchronously so the host can use this same tap for native
// fullscreen. The standalone game already occupies the whole viewport.
export function initFullscreen(button, view = window, page = document) {
  const root = page.documentElement
  const native = () => page.fullscreenElement || page.webkitFullscreenElement
  const request = root.requestFullscreen || root.webkitRequestFullscreen
  const exit = page.exitFullscreen || page.webkitExitFullscreen
  let expanded = false
  function paint(active) {
    expanded = active
    button.textContent = active ? 'Exit full screen' : 'Full screen'
    button.setAttribute('aria-pressed', String(active))
  }
  if (view.parent === view && (!request || !exit || page.fullscreenEnabled === false)) {
    button.hidden = true
    return
  }
  paint(!!native())
  view.addEventListener('raffi-world:fullscreen', event => paint(!!event.detail?.active))
  // Only a phone tap on Step outside opts in. A keyboard activation and a
  // programmatic click both have detail 0. Older Safari omits pointerType.
  if (view.parent !== view) page.getElementById?.('boot-start')?.addEventListener('click', event => {
    if (expanded || (event.pointerType ? event.pointerType !== 'touch' : !(event.detail > 0))) return
    if (!view.matchMedia('(pointer: coarse) and (max-width: 600px), (pointer: coarse) and (max-height: 520px)').matches) return
    view.dispatchEvent(new CustomEvent('raffi-world:enter-fullscreen'))
  }, { once: true })
  const sync = () => paint(!!native())
  page.addEventListener('fullscreenchange', sync)
  page.addEventListener('webkitfullscreenchange', sync)
  button.addEventListener('click', async () => {
    if (!view.dispatchEvent(new CustomEvent('raffi-world:toggle-fullscreen', { cancelable: true }))) return
    try {
      if (expanded) await exit.call(page)
      else await request.call(root)
    } catch {
      button.textContent = expanded ? 'Exit full screen' : 'Full screen unavailable'
    }
  })
}
