import { playTrackPreview } from '../engine/audio.js'
import { toast } from './hud.js'
import { pressingAt } from './pressing-core.js'
import { INSTRUMENTS } from './set-time-song.js'

let stopPreview
let sleeve

export function foundPressing(index, count, { quiet = false } = {}) {
  const cut = pressingAt(index)
  if (!cut) return
  closePressing()
  if (!quiet) stopPreview = playTrackPreview(cut.events, INSTRUMENTS, cut.bpm)

  // Use the normal notification slot so controls, captions and quiet mode keep
  // their space. If a subtitle has queued the pickup, its plain text still works.
  const label = cut.track + ' · ' + count + '/6'
  const message = label + ' ' + cut.title
  toast(message, 3)
  const host = document.getElementById('toast')
  if (host?.textContent !== message) return
  sleeve = document.createElement('span')
  sleeve.className = 'pressing'
  sleeve.dataset.cut = index
  const heading = document.createElement('small')
  heading.textContent = label
  sleeve.append(heading, ' ' + cut.title)
  host.replaceChildren(sleeve)
}

export function closePressing() {
  stopPreview?.()
  stopPreview = null
  if (sleeve?.isConnected) {
    sleeve.parentNode.classList.remove('show')
    sleeve.remove()
  }
  sleeve = null
}
