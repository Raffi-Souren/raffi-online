// Isolated from the city's animation loop. Only the parent mounts games.
import * as THREE from 'three'
import { RoundedBoxGeometry } from './kit/RoundedBoxGeometry.js'
import { mergeGeometries } from '../world/vendor/utils/BufferGeometryUtils.js'
import { cinematicQuality } from '../world/engine/quality-core.js'
import { catalog } from './catalog.js'

const surfaces = [
  'brick', 'brickN', 'grain', 'light', 'metal', 'oil', 'plaster', 'stone', 'stoneN',
  'tile', 'vinyl', 'vinylN', 'wear', 'wood', 'woodN', 'district', ...catalog.decor.posters,
]
window.RoomEngine = { ...THREE, RoundedBoxGeometry, mergeGeometries }
const params = new URLSearchParams(location.search)
const canvas = document.querySelector('canvas')
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const projects = catalog.projects
let stage, selected = 0, enabled = true, failed = false
const tell = (action, value) => parent.postMessage({ type: 'willow:room', action, value }, location.origin)

function motion() {
  stage?.update(enabled && !failed && !document.hidden, reduced.matches)
}

function flat() {
  failed = true
  motion()
  tell('fallback')
}

function select(i) {
  selected = i
  tell('select', i === -1 ? 'bar' : projects[i].id)
}

function launch(i) {
  if (enabled && !failed && projects[i]) tell('play', projects[i].id)
}

function shift(offset) {
  stage.seek((Math.max(selected, 0) + offset + projects.length) % projects.length)
}

function focusRoom() {
  canvas.focus({ preventScroll: true })
}

window.addEventListener('message', e => {
  if (e.origin !== location.origin || e.source !== parent || e.data?.type !== 'willow:control') return
  const { action, value } = e.data
  if (action === 'active') {
    enabled = value === true
    motion()
    return
  }
  if (!stage || !enabled || failed) return
  if (action === 'home') stage.home()
  else if (action === 'bar') stage.bar()
  else if (action === 'seek') {
    const i = projects.findIndex(p => p.id === value)
    if (i < 0) return
    stage.seek(i)
  } else if (action === 'next' || action === 'previous') shift(action === 'next' ? 1 : -1)
  else return
  focusRoom()
})

window.addEventListener('keydown', e => {
  if (!stage || !enabled || failed || e.altKey || e.ctrlKey || e.metaKey || e.repeat) return
  if (e.key === 'Enter' || e.code === 'KeyE') launch(selected)
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') shift(e.key === 'ArrowLeft' ? -1 : 1)
  else if (e.code === 'KeyB') stage.bar()
  else return
  e.preventDefault()
})
document.addEventListener('visibilitychange', motion)
reduced.addEventListener('change', motion)
window.addEventListener('pagehide', () => stage?.update(false, true))

try {
  if (window.parent === window) {
    // A shared link should open the real game host, with its save and return path.
    location.replace('/?app=world&arcade=1')
  } else {
    stage = window.makeStage(canvas, catalog, {
      files: Object.fromEntries(surfaces.map(id => [id, './surfaces/' + id + '.webp'])),
      quality: cinematicQuality(params.get('tier')),
      select, launch, shift, flat,
      ready() {
        const last = projects.findIndex(p => p.id === params.get('cabinet'))
        if (last >= 0) stage.seek(last)
        tell('ready')
      },
    })
    motion()
  }
} catch {
  flat()
}
