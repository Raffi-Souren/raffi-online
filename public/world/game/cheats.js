/** The yellow question box's game rewards. Same actions for buttons and codes. */
import { data, state, device } from '../engine/state.js'

let root, actions, result, codeField, controls, toggle

function showControls(open) {
  controls.hidden = !open
  toggle.setAttribute('aria-expanded', String(open))
  toggle.textContent = open ? 'Hide controls' : 'All controls'
}

export function initCheats(callbacks) {
  actions = callbacks
  root = document.getElementById('cheat-menu')
  result = document.getElementById('cheat-result')
  codeField = document.getElementById('cheat-code')
  // Pause owns the list. Keep the native button so Enter and Space work
  // normally while gameplay input is suspended.
  controls = document.getElementById('cheat-controls')
  if (device.touch) {
    root.querySelector('.cheat-help p').textContent = 'Sprint · Push until the stick glows gold. All also gives you a Run button.'
    controls.append(document.querySelector('#pause .touch-help').cloneNode(true))
  } else controls.append(document.querySelector('#pause .pause-controls').cloneNode(true))
  toggle = document.getElementById('cheat-controls-toggle')
  toggle.addEventListener('click', () => showControls(controls.hidden))
  const grid = document.getElementById('cheat-actions')
  for (const cheat of data.cheats.codes) {
    const button = document.createElement('button')
    button.type = 'button'
    const name = document.createElement('strong')
    name.textContent = cheat.label
    const key = document.createElement('kbd')
    key.textContent = cheat.code
    const description = document.createElement('span')
    description.textContent = cheat.description
    button.append(name, key, description)
    button.addEventListener('click', () => activateCheat(cheat.code))
    grid.append(button)
  }
  document.getElementById('cheat-form').addEventListener('submit', (event) => {
    event.preventDefault()
    activateCheat(codeField.value)
    codeField.value = ''
  })
  document.getElementById('cheat-close').addEventListener('click', () => actions.close())
  const stations = document.getElementById('cheat-stations')
  for (const [index, station] of data.radio.stations.entries()) {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = station.name
    button.dataset.station = station.id
    button.addEventListener('click', () => {
      if (!station.unlocked) { result.textContent = 'Use MIXTAPE to unlock every station.'; return }
      actions.station(index)
      result.textContent = 'Tuned to ' + station.name + '.'
      syncStations()
    })
    stations.append(button)
  }
  root.addEventListener('keydown', (event) => {
    // Let the browser scroll the sheet instead of steering the paused game.
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') event.stopPropagation()
    if (event.key !== 'Tab') return
    const focusable = Array.from(root.querySelectorAll('button:not(:disabled), input'))
    const first = focusable[0], last = focusable.at(-1)
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
  })
}

function syncStations() {
  for (const button of root.querySelectorAll('[data-station]')) {
    const station = data.radio.stations.find((item) => item.id === button.dataset.station)
    button.setAttribute('aria-pressed', String(state.radio.on && station === data.radio.stations[state.radio.stationIndex]))
    button.title = station.unlocked ? 'Listen to ' + station.name : (station.unlockHint ? station.unlockHint + ', or use MIXTAPE' : 'Unlock with MIXTAPE')
  }
}

export function activateCheat(code) {
  const cheat = data.cheats.codes.find((item) => item.code === String(code).trim().toUpperCase())
  if (!cheat) { if (result) result.textContent = 'Try one of the codes on this sheet.'; return false }
  const message = actions.apply(cheat)
  if (result) result.textContent = message || cheat.label + ' activated.'
  syncStations()
  return true
}

export function showCheats(code = null) {
  showControls(false)
  root.classList.remove('hidden')
  root.querySelector('.cheat-panel').scrollTop = 0
  result.textContent = 'From the yellow box. With love.'
  if (code) activateCheat(code)
  syncStations()
  document.getElementById('cheat-close').focus()
}
export function hideCheats() { root?.classList.add('hidden') }
export function cheatsOpen() { return root && !root.classList.contains('hidden') }
