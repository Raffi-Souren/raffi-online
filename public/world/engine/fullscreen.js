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
