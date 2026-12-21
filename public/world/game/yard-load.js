import { bus } from '../engine/state.js'
import { cam } from '../engine/camera.js'
import { pollDialogPad, resetInput } from '../engine/input.js'
import { createFixedClock } from '../engine/fixed-step.js'
import { CASES, DECK_Y, createLoad, dropCase, yardPose, stepLoad, loadQuality } from './yard-load-core.js'

let hoist = null

// Each piece of the sound system fits the same road case. Local (0,0) is
// the midpoint of its bottom rail, so the clamp and load share one pivot.
function gear(i) {
  const faces = [
    `<g stroke="#b7c4c2" stroke-width="4" fill="#152233">
      <circle cx="-22" cy="-49" r="17"/><circle cx="22" cy="-49" r="17"/>
      <path d="M-22-32H22" stroke-width="2"/></g>
      <g fill="#e4be7c"><circle cx="-22" cy="-49" r="6"/><circle cx="22" cy="-49" r="6"/></g>
      <path stroke="#7edab7" stroke-width="5" d="M-34-19h11m4 0h5m4 0h5"/><path stroke="#ef7057" stroke-width="5" d="M23-19h11"/>`,
    `<rect x="-40" y="-66" width="80" height="32" fill="#ffd090" rx="3"/>
      <path stroke="#782c37" stroke-width="3" d="M-21-34l11-23m32 23L17-58M-34-58h7m50 0h11"/>
      <path stroke="#252837" stroke-width="5" d="M0-67v34"/>
      <path d="M-34-20H38" stroke="#c6c8c3" stroke-width="10" stroke-linecap="round" stroke-dasharray="1 16"/>`,
    `<circle cy="-42" r="31" stroke="#54637a" stroke-width="4" fill="#050a16"/>
      <circle cy="-42" r="22" stroke="#28384a" stroke-width="9"/>
      <circle cy="-42" r="12" fill="#e9815f"/><circle cx="36" cy="-65" r="4" fill="#7edab7"/>`,
  ]
  return `<g id="yard-gear-${i}">
    <rect x="-56" y="-84" width="112" height="84" rx="6" fill="#0e1929" stroke="#081322" stroke-width="3"/>
    <rect x="-52" y="-80" width="104" height="76" rx="3" stroke="#687789" stroke-width="5" fill="#273949"/>
    <path stroke="#d7d2b9" stroke-width="9" fill="none" d="M-52-67v-13h13M52-67v-13H39M-52-17v13h13M52-17v13H39"/>
    ${faces[i]}
  </g>`
}

// The skyline and load stay in one retained SVG. Only the rig and its
// landing mark move while the player waits for a clear bay.
function dock() {
  return `<svg viewBox="0 0 600 480" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="yard-sky" x2="0" y2="1">
        <stop stop-color="#283459"/><stop offset=".48" stop-color="#b26e7c"/><stop offset=".8" stop-color="#fb946d"/><stop offset="1" stop-color="#ffd88c"/>
      </linearGradient>
      <pattern id="yard-windows" width="24" height="19" patternUnits="userSpaceOnUse">
        <rect width="24" height="19" fill="#433953"/><path stroke="#916675" stroke-width="4" d="M2 5h4m6 0h5"/><path stroke="#efa576" stroke-width="4" d="M12 14h4"/>
      </pattern>
      <pattern id="yard-stripe" width="24" height="24" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
        <rect width="12" height="24" fill="#f3b85a"/>
      </pattern>
      ${CASES.map((_, i) => gear(i)).join('')}
    </defs>
    <rect width="600" height="320" fill="url(#yard-sky)"/>
    <circle cx="454" cy="184" r="62" fill="#ffad6c" opacity=".35"/>
    <circle cx="454" cy="184" r="46" fill="#ffe1a1"/>
    <path stroke="#ffccac" stroke-width="3" opacity=".45" d="M0 170h151m-65 9h87m153 11h116m61-36h97m-63-8h63"/>
    <path stroke="#262d46" fill="none" stroke-width="3" d="M119 114q10-1 15 7q3-8 12-9m11-19q7 2 11 8q3-6 12-6"/>
    <path fill="#935967" d="M0 279v-47h95v16h122v-65h42v22h24v40h18v-14h43v-22h39v42h96v-34h68v26h53v36Z"/>
    <path fill="url(#yard-windows)" d="M0 283v-99h57v50h12v-19h29v33h69v-48h27v47h29v-20h42v33h84v-24h38v19h68v-27h21v-19h38v37h36v-63h50v100Z"/>
    <g stroke="#242542" fill="none">
      <path stroke-width="5" d="M60 283l30-127l36 127M56 176l153-51M91 152v55"/>
      <path stroke-width="2" d="M56 176l34-66l119 15v66M90 110v63l14 34H77l34 39H66l54 30"/>
      <path stroke-width="12" d="M63 177l54-18M209 191v12"/>
    </g>
    <rect y="280" width="600" height="200" fill="#313450"/>
    <path stroke="#ff976a" stroke-width="4" opacity=".8" d="M408 287h86m-55 9h44m-90 10h69m17 0h37m-87 13h53"/>
    <path stroke="#766484" stroke-width="4" d="M253 293h120m-282 7h57m-134 20h201m-37-33h27m-90 24h160m248-10h77"/>
    <path fill="#141e33" d="M0 339h600v141H0ZM0 0h28v348H0Zm571 0h29v348h-29Z"/>
    <path fill="#243547" d="M0 0h600v31H0Z"/><path stroke="#546475" stroke-width="5" d="M0 24h600M17 0v356M581 0v356"/>
    <path fill="#080e1c" d="M0 456h600v24H0Z"/>
    <path fill="#263342" stroke="#758091" stroke-width="3" d="M81 402h438v45H81Z"/>
    <path fill="url(#yard-stripe)" d="M80 406h440v11H80Z"/>
    <path stroke="#0a0e19" stroke-width="18" d="M145 449v32m34-32v32m239-32v32m34-32v32"/>
    <path stroke="#fc8269" stroke-width="9" d="M90 433h27m364 0h27"/>
    ${CASES.map(({ bay }, i) => `<g transform="translate(${bay} ${DECK_Y})">
      <path d="M-59 0H59" stroke="#697282" stroke-width="5"/>
      <use class="yard-packed" href="#yard-gear-${i}" visibility="hidden"/>
    </g>`).join('')}
    <g id="yard-target">
      <rect x="-57" y="-86" width="114" height="84" fill="currentColor" fill-opacity=".18" stroke="currentColor" stroke-width="4" stroke-dasharray="8 6"/>
      <path stroke="currentColor" stroke-width="7" d="M-58-15v14H58v-14" fill="none"/>
      <path d="M-15-53h30L0-35Z" fill="currentColor"/>
    </g>
    <g id="yard-guide">
      <path id="yard-thread" d="M0 0V-297" stroke="#fffcdd" stroke-width="3" stroke-dasharray="5 5"/>
      <path fill="#fff7d0" stroke="#111927" stroke-width="3" d="M0 1l-12-17H12Z"/>
    </g>
    <path id="yard-cable" stroke="#152137" stroke-width="5" fill="none"/>
    <g id="yard-trolley">
      <rect x="-35" y="15" width="70" height="28" fill="#141e33" stroke="#141e33" stroke-width="4"/>
      <rect x="-35" y="15" width="70" height="28" fill="url(#yard-stripe)"/>
      <circle cy="49" r="12" fill="#deb35c" stroke="#172338" stroke-width="6"/>
    </g>
    <g id="yard-lift"><path stroke="#142136" stroke-width="6" fill="none" d="M-42-82L0-110l42 28"/>
      <circle cy="-108" r="7" fill="#efb458" stroke="#19273c" stroke-width="3"/>
      <use id="yard-unit"/>
    </g>
  </svg>`
}

function paint() {
  const { state, root, drop, note, lift, trolley, cable, guide } = hoist
  const cargo = CASES[state.loaded]
  const { x, height, aim, tilt, ready } = yardPose(state)
  const placed = state.phase === 'settle'
  const changed = hoist.phase !== state.phase
  if (changed) {
    hoist.phase = state.phase
    hoist.packed.forEach((caseEl, i) => caseEl.setAttribute('visibility', i < state.loaded ? 'visible' : 'hidden'))
    root.querySelector('#yard-unit').setAttribute('href', '#yard-gear-' + state.loaded)
    root.querySelector('#yard-target').setAttribute('transform', `translate(${cargo.bay} ${DECK_Y})`)
    root.querySelector('strong').textContent = `${state.loaded + 1}/3 · ${cargo.name}`
    note.textContent = ({
      swing: 'Drop when the arrow lines up with the lit bay.',
      drop: 'Lowering…',
      miss: 'Caught it. Try again at a slower swing.',
      settle: state.loaded === CASES.length - 1 ? 'All strapped in. Take the wheel.' :
        Math.abs(state.release?.offset) < 14 ? 'Dead center.' : 'Locked in.',
    })[state.phase]
    guide.style.display = state.phase === 'swing' ? '' : 'none'
    cable.style.display = placed ? 'none' : ''
  }
  if (ready !== hoist.ready || changed) {
    hoist.ready = ready
    root.dataset.ready = drop.dataset.ready = ready ? 'yes' : 'no'
    drop.textContent = ready ? 'Drop now' : state.phase === 'swing' ? 'Drop' : placed ? 'Locked' : 'Wait'
    if (ready) bus.emit('sfx', 'ui-blip')
  }
  const cart = 300 + 72 * (x - 300) / cargo.length
  const angle = tilt * Math.PI / 180
  trolley.setAttribute('transform', `translate(${cart} 0)`)
  cable.setAttribute('d', `M${cart} 56L${x + Math.sin(angle) * 108} ${height - Math.cos(angle) * 108}`)
  lift.setAttribute('transform', `translate(${x} ${height}) rotate(${tilt})`)
  hoist.thread.setAttribute('d', `M0 0L${x - aim} ${height - DECK_Y}`)
  guide.setAttribute('transform', `translate(${aim} ${DECK_Y})`)
}

function finish(result) {
  const done = hoist.onDone
  closeYardLoad()
  done(result)
}

function release() {
  if (!hoist || hoist.state.phase !== 'swing') return
  hoist.state = dropCase(hoist.state)
  bus.emit('sfx', 'footstep-metal')
  paint()
}

function steady() {
  hoist.state = { ...hoist.state, steady: !hoist.state.steady }
  hoist.slow.setAttribute('aria-pressed', String(hoist.state.steady))
  hoist.drop.focus()
}

function onKey(event) {
  if (event.altKey || event.ctrlKey || event.metaKey) return
  event.stopImmediatePropagation()
  if (event.key === 'Tab') {
    event.preventDefault()
    const buttons = [...hoist.root.querySelectorAll('button')]
    const index = buttons.indexOf(document.activeElement)
    buttons[(index + (event.shiftKey ? buttons.length - 1 : 1)) % buttons.length].focus()
  } else if (event.key === 'Escape') {
    event.preventDefault()
    finish(null)
  } else if ((event.code === 'Space' || event.key === 'Enter') && event.target !== hoist.exit && event.target !== hoist.slow) {
    event.preventDefault()
    if (!event.repeat) release()
  }
}

export function openYardLoad(onDone) {
  if (hoist) return false
  const root = document.createElement('section')
  root.id = 'yard-load'
  root.setAttribute('role', 'dialog')
  root.setAttribute('aria-modal', 'true')
  root.setAttribute('aria-label', 'Yard Run · Load the van')
  root.innerHTML = `<header><div><span>Yard Run · Load the van</span><strong></strong></div>
    <button id="yard-exit">Exit</button></header>
    ${dock()}
    <footer>
      <p role="status"></p>
      <button id="yard-slow" aria-pressed="${cam.reducedMotion}">Slow swing</button>
      <button id="yard-drop"></button>
    </footer>`
  const get = id => root.querySelector('#yard-' + id)
  const drop = get('drop')
  hoist = { root, drop, exit: get('exit'), slow: get('slow'), note: root.querySelector('p'),
    cable: get('cable'), trolley: get('trolley'), lift: get('lift'), thread: get('thread'), guide: get('guide'),
    packed: root.querySelectorAll('.yard-packed'), onDone, state: createLoad(cam.reducedMotion),
    clock: createFixedClock(), opener: document.activeElement }
  hoist.exit.onclick = () => finish(null)
  hoist.slow.onclick = steady
  // Grade the frame the player sees on touch-down, not a later click.
  for (const el of [drop, root.querySelector('svg')]) {
    el.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0) return
      event.preventDefault()
      release()
    })
    el.addEventListener('touchend', event => event.preventDefault(), { passive: false })
  }
  drop.onclick = event => { if (!event.detail) release() }
  resetInput()
  document.body.append(root)
  window.addEventListener('keydown', onKey, true)
  paint()
  drop.focus()
  return true
}

export function closeYardLoad() {
  if (!hoist) return
  window.removeEventListener('keydown', onKey, true)
  hoist.root.remove()
  hoist.opener?.focus()
  hoist = null
  resetInput()
}

export function updateYardLoad(dt) {
  if (!hoist) return
  const action = pollDialogPad()
  if (action === 'second' || action === 'pause') return finish(null)
  if (action === 'action') release()
  if (action === 'punch') steady()
  hoist.clock.advance(dt, () => {
    const old = hoist.state.phase
    hoist.state = stepLoad(hoist.state)
    const phase = hoist.state.phase
    if (phase === 'done') return false
    if (phase !== old && phase === 'settle') bus.emit('sfx', 'deck-clean')
    if (phase !== old && phase === 'miss') bus.emit('sfx', 'deck-miss')
  })
  if (hoist.state.phase === 'done') return finish({ quality: loadQuality(hoist.state) })
  paint()
}

export function yardLoadSnapshot() {
  if (!hoist) return null
  const { state } = hoist
  return { phase: state.phase, loaded: state.loaded, total: CASES.length, ready: hoist.ready,
    mistakes: state.mistakes, caseName: CASES[state.loaded].name, quality: loadQuality(state) }
}
