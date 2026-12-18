/** Hagop and his homing pigeons. The loft shares the city's wallet and sound mix. */
import * as THREE from 'three'
import { state, data, bus } from '../engine/state.js'
import { cam } from '../engine/camera.js'
import { pollDialogPad, resetInput } from '../engine/input.js'
import { MeshBuilder } from '../gen/builder.js'
import { earn } from './life.js'
import { LOFT_SPOTS } from './loft-layout-core.js'
import {
  LOFT_KEY, KNOCK_MS, readLoft, discoverLoft, loftGreeting, keeperHint, judgeEcho, nearestLoftSpot,
  LOFT_PRINT, readLoftPrint, loftFraming,
} from './loft-keeper-core.js'

const labels = { keeper: 'Hagop', note: 'Folded note', feather: 'Painted feather', garden: 'Roof garden' }
const finds = {
  note: '“Hagop, dinner at six. Bring basil from the other roof. No birds at the table this time. Love, Ani.”',
  feather: 'Blue enamel, still glossy. In tiny gold letters along the spine, “Myrtle, first bird home from Coney Island, 1988.”',
  garden: 'The evening flowers open. Among the tomato vines a second note reads, “Raf, take a bagful for the block. — Ani”',
}
let options, progress, approach, keeper, arm, objects
let dialog, title, count, line, rhythm, primary, hint
let firstTap = null
let timer = null
let poseDirty = false

// Join elliptical slices into a tailored profile. Each row gives the height,
// two radii, cloth colour below this row and optional centre offsets. Smooth
// curved sides, sharp folds between rows. XZ offsets give the knees and boots
// a stance without extra transforms or separate meshes per limb.
function profile(builder, x, z, sides, rows) {
  let previous
  for (const [y, width, depth, color, dx = 0, dz = 0] of rows) {
    const ring = Array.from({ length: sides }, (_, i) => {
      const a = i * Math.PI * 2 / sides
      return { x: x + dx + width * Math.sin(a), y, z: z + dz + depth * Math.cos(a) }
    })
    if (previous) {
      const normals = ring.map((p, i) => {
        const a = i * Math.PI * 2 / sides
        const nx = Math.sin(a) * depth, nz = Math.cos(a) * width
        const lower = previous[i]
        const ny = -(nx * (p.x - lower.x) + nz * (p.z - lower.z)) / (y - lower.y)
        return new THREE.Vector3(nx, ny, nz).normalize()
      })
      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides
        builder.quad([previous[i], previous[j], ring[j], ring[i]], color, null, 1, 1,
          { normals: [normals[i], normals[j], normals[j], normals[i]] })
      }
    }
    previous = ring
  }
}

// A single figure plus one forearm hinged at the elbow. Hagop keeps his cap,
// silver moustache and hand signal at every detail setting.
function buildKeeper() {
  const { materials, atlas, scene } = options
  const lighting = data.blocks.vertexLighting
  const b = new MeshBuilder(lighting, atlas)
  const skin = '#b8754c', hair = '#d6ccbb', jacket = '#b66228', stitch = '#84441e'
  const cuff = '#653721', ink = '#223148', cap = '#206ba6', wool = '#f8e4bc'
  function face(x, y, z, sx, sy, sz, color, seg = 5, rings = 3) {
    b.sphere({ x, y, z, sx, sy, sz, color, seg, rings })
  }
  b.plane({ y: 0.028, w: 1.18, d: 0.96, color: '#111727', rect: atlas.uv('blob') })
  for (const sign of [-1, 1]) {
    const x = sign * 0.115, z = sign * 0.051
    // Leather soles, toe, instep. One boot sits half a stride forward.
    profile(b, x, z, 6, [
      [0.003, 0.081, 0.148, null, 0, 0.052], [0.035, 0.082, 0.152, '#221f23', 0, 0.052],
      [0.08, 0.077, 0.138, '#653d2b', 0, 0.05], [0.142, 0.072, 0.084, '#563126'],
    ])
    profile(b, x, 0, 6, [
      [0.107, 0.081, 0.092, null, 0, z], [0.15, 0.091, 0.092, '#182430', 0, z],
      [0.18, 0.079, 0.083, ink, 0, z], [0.465, 0.083, 0.094, ink, 0, 0.025 + z / 2],
      [0.51, 0.091, 0.101, '#2d3c53', 0, 0.035 + z / 2], [0.84, 0.113, 0.13, ink, -sign * 0.027],
    ])
    // Shoulders round into the jacket. The elbow swings slightly forward.
    profile(b, sign * 0.246, 0, 6, [
      [1.035, 0.055, 0.065, null, 0, 0.015], [1.079, 0.081, 0.086, stitch, 0, 0.01],
      [1.117, 0.073, 0.081, '#a55525'], [1.32, 0.085, 0.105, jacket, -sign * 0.016],
      [1.39, 0.068, 0.095, jacket, -sign * 0.033], [1.435, 0.022, 0.048, jacket, -sign * 0.075],
    ])
    // Ears, temples, eye sockets, brows and swept moustache.
    face(sign * 0.099, 1.574, 0.016, 0.022, 0.038, 0.021, skin)
    face(sign * 0.086, 1.616, -0.026, 0.025, 0.058, 0.068, '#9c9282')
    face(sign * 0.041, 1.598, 0.122, 0.022, 0.012, 0.008, '#e4c5a0')
    face(sign * 0.04, 1.599, 0.128, 0.011, 0.012, 0.009, '#251c1a')
    face(sign * 0.042, 1.619, 0.116, 0.036, 0.009, 0.016, '#554235')
    face(sign * 0.026, 1.539, 0.119, 0.036, 0.014, 0.019, hair, 6)
  }
  profile(b, 0, 0, 10, [
    [0.806, 0.169, 0.121], [0.827, 0.202, 0.14, cuff], [0.865, 0.205, 0.146, stitch],
    [0.903, 0.229, 0.177, jacket], [1.153, 0.213, 0.173, jacket],
    [1.32, 0.218, 0.159, jacket], [1.43, 0.175, 0.124, jacket], [1.466, 0.072, 0.085, stitch],
  ])
  // The zip opens onto a cream undershirt. Two folded lapels and a pen pocket.
  const p = (x, y, z) => ({ x, y, z })
  b.quad([p(-0.06, 1.129, 0.159), p(0, 1.097, 0.179), p(0, 1.435, 0.127), p(-0.094, 1.402, 0.12)], wool)
  b.quad([p(0, 1.097, 0.179), p(0.06, 1.129, 0.159), p(0.094, 1.402, 0.12), p(0, 1.435, 0.127)], wool)
  b.quad([p(-0.009, 0.846, 0.15), p(0.009, 0.846, 0.15), p(0.009, 0.906, 0.18), p(-0.009, 0.906, 0.18)], cuff)
  b.billboard({ y: 1.004, z: 0.18, w: 0.014, h: 0.196, color: cuff })
  for (const sign of [-1, 1]) {
    const lapel = [p(0, 1.097, 0.182), p(sign * 0.13, 1.35, 0.134), p(sign * 0.106, 1.43, 0.116), p(sign * 0.054, 1.343, 0.161)]
    b.quad(sign > 0 ? lapel : lapel.reverse(), '#884423')
  }
  b.box({ x: 0.128, y: 1.181, z: 0.132, ry: -0.44, w: 0.097, h: 0.102, d: 0.019, color: stitch })
  b.box({ x: 0.13, y: 1.223, z: 0.138, ry: -0.44, w: 0.105, h: 0.02, d: 0.02, color: '#dc8b4d' })
  b.box({ x: 0.147, y: 1.24, z: 0.12, w: 0.014, h: 0.049, d: 0.017, color: cap })
  b.cylinder({ y: 1.46, r: 0.076, h: 0.11, color: skin, caps: false })
  profile(b, 0, 0, 10, [
    [1.466, 0.044, 0.06, null, 0, 0.048], [1.492, 0.08, 0.099, '#a26547', 0, 0.026],
    [1.559, 0.102, 0.114, skin, 0, 0.017], [1.61, 0.104, 0.119, skin, 0, 0.011],
    [1.677, 0.102, 0.11, skin],
  ])
  face(0, 1.57, 0.13, 0.023, 0.043, 0.031, '#ad6442', 6, 4)
  face(0, 1.517, 0.126, 0.027, 0.005, 0.008, '#6b3428')
  profile(b, 0, 0, 10, [
    [1.638, 0.112, 0.135], [1.661, 0.12, 0.138, '#18486e'],
    [1.713, 0.116, 0.129, cap], [1.75, 0.08, 0.09, cap], [1.763, 0.001, 0.001, cap],
  ])
  face(0, 1.649, 0.116, 0.115, 0.018, 0.101, '#18486e', 8)
  b.billboard({ y: 1.697, z: 0.135, w: 0.037, h: 0.032, color: '#ffd380' })
  const sleeve = new MeshBuilder(lighting, atlas)
  function forearm(mesh, x, y, sign) {
    const z = sign > 0 ? 0.081 : 0
    profile(mesh, x, z, 6, [
      [y - 0.253, 0.056, 0.057], [y - 0.214, 0.064, 0.061, stitch],
      [y - 0.179, 0.073, 0.07, jacket], [y - 0.14, 0.066, 0.066, '#a55525'],
      [y, 0.079, 0.081, jacket, 0, -z + 0.013], [y + 0.052, 0.038, 0.036, jacket, 0, -z],
    ])
    mesh.sphere({ x, y: y - 0.288, z, sx: 0.036, sy: 0.067, sz: 0.051, color: skin, seg: 5, rings: 4 })
    mesh.sphere({ x: x - sign * 0.039, y: y - 0.308, z: z + 0.044, sx: 0.02, sy: 0.044, sz: 0.022, color: skin, seg: 5, rings: 3 })
    for (let i = 0; i < 4; i++) {
      mesh.cylinder({ x: x - sign * 0.009, y: y - 0.359, z: z + 0.034 - i * 0.022,
        h: i === 3 ? 0.054 : 0.08, r: 0.012, rTop: 0.015, color: skin, seg: 4, caps: false })
    }
  }
  forearm(b, 0.246, 1.079, 1)
  forearm(sleeve, 0, 0, -1)
  keeper = new THREE.Mesh(b.build(), materials.actor)
  keeper.name = 'blue-loft:hagop'
  const { x, y, z, yaw } = LOFT_SPOTS.keeper
  keeper.position.set(x, y, z)
  keeper.rotation.y = yaw
  arm = new THREE.Mesh(sleeve.build(), materials.actor)
  arm.position.set(-0.246, 1.079, 0.009)
  keeper.add(arm)
  scene.add(keeper)
}

// All three roof details share one draw. The objects remain after discovery
// so a player can read a letter again without earning the reward a second time.
function buildFinds() {
  const { materials, atlas, scene } = options
  const { note, feather, garden } = LOFT_SPOTS
  const b = new MeshBuilder(data.blocks.vertexLighting, atlas)
  b.box({ x: note.x, y: note.y + 0.038, z: note.z, w: 0.51, h: 0.062, d: 0.33, color: '#fff1ce' })
  b.plane({ x: note.x, y: note.y + 0.071, z: note.z, d: 0.02, w: 0.49, color: '#236ca8' })
  b.cylinder({ x: note.x, y: note.y + 0.08, z: note.z, h: 0.021, r: 0.055, color: '#b7301b' })
  b.plane({ x: feather.x, y: feather.y + 0.021, z: feather.z, w: 0.065, d: 1.16, color: '#ffc969' })
  for (const sign of [-1, 1]) {
    for (let n = 0; n < 5; n++) {
      b.plane({ x: feather.x + sign * 0.127, y: feather.y + 0.022, z: feather.z - 0.32 + n * 0.15,
        ry: -sign * 0.48, w: n === 0 ? 0.19 : 0.31, d: 0.123, color: n === 1 ? '#f8e9a7' : '#479be9' })
    }
  }
  b.cylinder({ ...garden, y: garden.y + 0.15, h: 0.3, r: 0.125, rTop: 0.2, color: '#dc6e52', seg: 6 })
  for (let n = -1; n <= 1; n++) {
    const x = garden.x + n * 0.11, y = garden.y + 0.62 - Math.abs(n) * 0.106, z = garden.z
    b.cylinder({ x, y: y - 0.14, z, h: 0.35, r: 0.017, color: '#6c984a', seg: 4, caps: false })
    b.sphere({ x, y, z, sx: 0.092, sy: 0.083, sz: 0.098, color: '#ffce50', seg: 6, rings: 3 })
  }
  objects = new THREE.Mesh(b.build(), materials.actor)
  objects.name = 'blue-loft:finds'
  scene.add(objects)
}

export function initLoftKeeper(deps) {
  options = deps
  approach = null
  let raw
  try { raw = localStorage.getItem(LOFT_KEY) } catch {}
  progress = readLoft(raw)
}

function remember(next) {
  progress = next
  try { localStorage.setItem(LOFT_KEY, JSON.stringify(progress)) } catch {}
}

// One exposure while the city is paused. Read only the game's own canvas
// before WebGL discards its buffer, and restore the play view in this task.
function keepFirstPrint() {
  const { canvas, render } = options
  try {
    if (!readLoft(localStorage.getItem(LOFT_KEY)).called) return false
    if (readLoftPrint(localStorage.getItem(LOFT_PRINT))) return true
    if (!canvas?.width || !canvas.height || !render) return false
    const film = document.createElement('canvas')
    film.width = 320
    film.height = 240
    const ctx = film.getContext('2d')
    if (!ctx) return false
    const crop = loftFraming(canvas.width, canvas.height)
    const lens = new THREE.PerspectiveCamera(crop.fov, canvas.width / canvas.height, 0.15, 1400)
    const { x, y, z } = LOFT_SPOTS.keeper
    lens.position.set(x + 5, y + 3.4, z + 6)
    lens.lookAt(x, y + 2.25, z - 1.4)
    try {
      render(lens)
      ctx.drawImage(canvas, crop.x, crop.y, crop.w, crop.h, 0, 0, film.width, film.height)
    } finally { render(cam.camera) }
    const raw = JSON.stringify({ taken: Date.now(), jpeg: film.toDataURL('image/jpeg', 0.8) })
    if (!readLoftPrint(raw)) return false
    localStorage.setItem(LOFT_PRINT, raw)
    return true
  } catch { /* Private storage or a lost context leaves the Homing Club print. */ }
  return false
}

export function updateLoftKeeper(dt, route = null) {
  if (!options) return
  approach = route
  if (isKeeperOpen()) {
    const button = pollDialogPad()
    if (button === 'second' || button === 'pause') closeKeeper()
    else if (button === 'action') primary.click()
    else if (button === 'punch' && !hint.hidden) hint.click()
  }
  const { x, z } = LOFT_SPOTS.keeper
  const dx = state.player.x - x, dz = state.player.z - z
  const visible = !state.interior && dx * dx + dz * dz <= 32 * 32
  if (visible && !keeper) {
    buildKeeper()
    buildFinds()
  }
  if (!keeper) return
  keeper.visible = objects.visible = visible
  if (!visible || state.paused) return
  const near = dx * dx + dz * dz < 36 && state.player.y > LOFT_SPOTS.keeper.y - 2
  const angle = (near ? Math.atan2(dx, dz) : LOFT_SPOTS.keeper.yaw) - keeper.rotation.y
  keeper.rotation.y += Math.atan2(Math.sin(angle), Math.cos(angle)) * Math.min(1, 4 * dt)
  const tap = isKeeperOpen() && dialog.dataset.stage === 'demo'
  const greeting = near && !cam.reducedMotion ? 0.18 * Math.sin(state.time * 3) : 0
  arm.rotation.x = tap ? (dialog.dataset.beat === '1' ? -1.7 : -2.15) : near ? -1.59 + greeting : -0.32
}

export function loftKeeperContext() {
  if (!options || state.mode !== 'foot' || state.interior || state.paused || isKeeperOpen()) return null
  const hit = nearestLoftSpot(LOFT_SPOTS, state.player)
  if (!hit) return null
  const label = hit.id === 'keeper' ? 'TALK' : hit.id === 'note' ? 'READ' : 'LOOK'
  return { ...hit, kind: 'loft', target: hit.id, key: 'E', label, prompt: label + ' · ' + labels[hit.id] }
}

export function isKeeperOpen() { return !!dialog?.open }

// Simulation is stopped during a conversation. Keep the browser free to
// deliver rhythm taps while the city is still, including on slower phones.
export function keeperPoseChanged() {
  const changed = poseDirty
  poseDirty = false
  return changed
}

export function loftSnapshot() {
  return {
    called: progress?.called || false, found: [...(progress?.found || [])],
    open: isKeeperOpen(), stage: isKeeperOpen() ? dialog.dataset.stage : 'closed',
    route: approach, near: loftKeeperContext()?.target || null,
  }
}

function buildPanel() {
  dialog = document.createElement('dialog')
  dialog.id = 'loft-keeper'
  dialog.setAttribute('aria-labelledby', 'loft-title')
  dialog.setAttribute('aria-describedby', 'loft-line')
  dialog.innerHTML = `
    <header>
      <div><small>BLUE LOFT · <span id="loft-count"></span></small><h2 id="loft-title"></h2></div>
      <button type="button" id="loft-close" aria-label="Leave the conversation">×</button>
    </header>
    <p id="loft-line" role="status" aria-live="polite"></p>
    <div id="loft-rhythm" hidden aria-hidden="true">
      <svg viewBox="0 0 52 44" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
        <path d="M12 31v-6L7 17q-2-5 3-5l6 6V6a3 3 0 0 1 6 0v8-9a3 3 0 0 1 6 0v9-6a3 3 0 0 1 6 0v8-4a3 3 0 0 1 6 0v8q0 6-6 11H12zm1 5h21m-20 4h19"/>
      </svg>
      <b>1</b><i></i><b>2</b>
    </div>
    <footer>
      <button type="button" id="loft-primary" aria-keyshortcuts="E" autofocus></button>
      <button type="button" id="loft-hint">Any clues?</button>
    </footer>`
  document.body.append(dialog)
  title = dialog.querySelector('#loft-title')
  count = dialog.querySelector('#loft-count')
  line = dialog.querySelector('#loft-line')
  rhythm = dialog.querySelector('#loft-rhythm')
  primary = dialog.querySelector('#loft-primary')
  hint = dialog.querySelector('#loft-hint')
  primary.addEventListener('click', primaryAction)
  hint.addEventListener('click', () => {
    show('hint', keeperHint(progress), 'Back to Hagop')
    primary.focus()
  })
  dialog.querySelector('#loft-close').addEventListener('click', closeKeeper)
  dialog.addEventListener('cancel', event => { event.preventDefault(); closeKeeper() })
  dialog.addEventListener('keydown', event => {
    event.stopPropagation()
    if (event.altKey || event.metaKey || event.ctrlKey) return
    if (event.code === 'KeyE') {
      event.preventDefault()
      if (!event.repeat) primaryAction(event)
    } else if (event.repeat && ['Enter', 'Space'].includes(event.code)) {
      event.preventDefault()
    }
  })
  dialog.addEventListener('keyup', event => event.stopPropagation())
  window.addEventListener('resize', () => { if (isKeeperOpen()) poseDirty = true })
  window.addEventListener('blur', interruptCall)
  document.addEventListener('visibilitychange', () => { if (document.hidden) interruptCall() })
  window.addEventListener('message', event => {
    if (event.source === window.parent && event.origin === location.origin &&
      event.data?.type === 'raffi-world:activity' && event.data.active === false) interruptCall()
  })
}

function show(stage, text, action) {
  clearTimeout(timer)
  firstTap = null
  dialog.dataset.stage = stage
  dialog.dataset.beat = '0'
  line.textContent = text
  count.textContent = progress.found.length + ' / 3 FOUND'
  primary.textContent = action
  primary.setAttribute('aria-disabled', String(stage === 'demo'))
  hint.hidden = stage !== 'greet' && stage !== 'won'
  rhythm.hidden = stage !== 'demo' && stage !== 'echo'
}

function greet() {
  show('greet', loftGreeting(approach, progress.called), progress.called ? 'Call again' : 'Teach me')
}

export function talkToKeeper(id) {
  if (!id || loftKeeperContext()?.target !== id) return false
  if (!dialog) buildPanel()
  resetInput()
  poseDirty = true
  title.textContent = id === 'keeper' ? 'Hagop · pigeon keeper' : labels[id]
  if (id === 'keeper') greet()
  else {
    const result = discoverLoft(progress, id, state.grade.forced || state.grade.current)
    if (result.reward) {
      remember(result.progress)
      earn(result.reward)
    }
    const message = result.waiting
      ? 'The flowers beside the tomatoes are closed. Come back at dusk, or choose Dusk in the pause menu.'
      : finds[id]
    show('read', message, result.reward ? 'Keep looking · +$' + result.reward : 'Back to the roof')
  }
  dialog.showModal()
  return true
}

export function closeKeeper() {
  if (!isKeeperOpen()) return
  clearTimeout(timer)
  firstTap = null
  dialog.close()
  resetInput()
}

function interruptCall() {
  if (!isKeeperOpen() || !['demo', 'echo'].includes(dialog.dataset.stage)) return
  show('retry', 'We lost the beat. Ready for another listen?', 'Show me again')
}

function knock(beat) {
  dialog.dataset.beat = String(beat)
  if (dialog.dataset.stage === 'demo') poseDirty = true
  bus.emit('sfx', { id: 'footstep-wood', rate: 1.4, gain: 1.2 })
}

function primaryAction(event) {
  if (!isKeeperOpen()) return
  switch (dialog.dataset.stage) {
    case 'greet':
    case 'retry':
      show('demo', 'Two knocks on the wood. Watch my hand, then copy the space between them.', 'Watch…')
      knock(1)
      timer = setTimeout(() => {
        knock(2)
        timer = setTimeout(() => show('echo', 'Your turn. Tap twice, about seven tenths of a second apart.', 'Tap · 1'), 520)
      }, KNOCK_MS)
      break
    case 'demo': break
    case 'echo': {
      // When a frame stalls, use the original input timestamp instead of
      // charging rendering or dispatch time to the player's interval.
      const now = event.timeStamp
      if (firstTap === null) {
        firstTap = now
        knock(1)
        primary.textContent = 'Tap · 2'
        timer = setTimeout(() => { dialog.dataset.beat = '2' }, KNOCK_MS)
        break
      }
      knock(2)
      const result = judgeEcho(firstTap, now)
      if (result === 'matched') {
        if (!progress.called) remember({ ...progress, called: true })
        options.onCall?.()
        const message = keepFirstPrint()
          ? 'There goes Myrtle! Follow her to the tomatoes. I left you a print on your bookshelf back home.'
          : 'There goes Myrtle! See where she lands? She likes my neighbor’s tomatoes more than my seed.'
        show('won', message, 'Follow the birds')
      } else {
        const cue = result === 'early' ? 'Give them a little more space.' : 'A little closer together.'
        show('retry', cue + ' Myrtle’s still listening.', 'Show me again')
      }
      break
    }
    case 'hint': greet(); break
    default: closeKeeper()
  }
}
