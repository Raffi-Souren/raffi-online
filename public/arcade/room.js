// Isolated from the city's animation loop. Only the parent mounts games.
import * as THREE from 'three'
import { RoundedBoxGeometry } from './kit/RoundedBoxGeometry.js'
import { mergeGeometries } from '../world/vendor/utils/BufferGeometryUtils.js'
import { cinematicQuality, startPlan, classifyGpu } from '../world/engine/quality-core.js'
import { catalog } from './catalog.js'
import { DRINKS, SIPS, drinkById, readGlass } from './drinks.js'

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

function prizes(bank = 0) {
  if (enabled && !failed) tell('prizes', bank)
}

function shift(offset) {
  stage.seek((Math.max(selected, 0) + offset + projects.length) % projects.length)
}

function focusRoom() {
  canvas.focus({ preventScroll: true })
}

function device(gl) {
  const debug = gl?.getExtension('WEBGL_debug_renderer_info')
  const gpu = debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : ''
  return classifyGpu(gpu, { mobile: matchMedia('(pointer: coarse)').matches })
}

window.addEventListener('message', e => {
  if (e.origin !== location.origin || e.source !== parent || e.data?.type !== 'willow:control') return
  const { action, value } = e.data
  if (action === 'active') {
    enabled = value === true
    motion()
    return
  }
  if (!stage || failed) return
  // A visitor can sign a score while the Games list has rendering paused.
  if (typeof action === 'string' && action.startsWith('record:')) {
    const i = projects.findIndex(p => p.id === action.slice(7))
    if (i >= 0 && typeof value === 'string' && value.length <= 40) stage.record(i, value)
    return
  }
  if (!enabled) return
  if (action === 'home') stage.home()
  else if (action === 'bar') stage.bar()
  else if (action === 'pour') stage.pour(drinkById(value))
  else if (action === 'sip') stage.sip()
  else if (action === 'carry') {
    const i = projects.findIndex(p => p.id === value)
    if (i < 0) return
    stage.carry(value)
    stage.seek(i)
  }
  else if (action === 'seek' || action === 'play') {
    const i = projects.findIndex(p => p.id === value)
    if (i < 0) return
    if (action === 'play') stage.play(i)
    else stage.seek(i)
  } else if (action === 'next' || action === 'previous') shift(action === 'next' ? 1 : -1)
  else return
  focusRoom()
})

window.addEventListener('keydown', e => {
  if (!stage || !enabled || failed || e.altKey || e.ctrlKey || e.metaKey || e.repeat) return
  if (e.key === 'Enter' || e.code === 'KeyE') selected < 0 ? tell('service', { enter: true }) : stage.play(selected)
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') shift(e.key === 'ArrowLeft' ? -1 : 1)
  else if (e.code === 'KeyB') stage.bar()
  else if (e.code === 'KeyP') prizes()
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
    let tier = params.get('tier')
    if (tier === 'auto') {
      const gl = canvas.getContext('webgl2', { alpha: false, antialias: true, powerPreference: 'high-performance' })
      tier = startPlan(device(gl)).tier
    }
    stage = window.makeStage(canvas, catalog, {
      files: Object.fromEntries(surfaces.map(id => [id, './surfaces/' + id + '.webp'])),
      quality: cinematicQuality(tier),
      // The city can pass an explicit tier on re-entry. Check this canvas too.
      software: gl => device(gl) === 'software',
      zoom: moving => tell('zoom', moving),
      select, launch, shift, prizes, flat,
      drinks: DRINKS, sips: SIPS, serve: tell,
      ready() {
        const last = projects.findIndex(p => p.id === params.get('cabinet'))
        const glass = readGlass(Object.fromEntries(['id', 'left', 'at'].map(k => [k, params.get('glass-' + k) ?? undefined])))
        if (glass) stage.place(drinkById(glass.id), glass.left, glass.at)
        stage.reveal(last)
        tell('ready')
      },
    })
    motion()
  }
} catch {
  flat()
}
