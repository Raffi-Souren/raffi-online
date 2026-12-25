/**
 * RAFFI WORLD — input. Mobile is the primary target; desktop is the port.
 *
 * Left thumb: a virtual analog stick that appears wherever the thumb lands and
 * then stays put. Right thumb: a context button whose label changes with the
 * situation, plus a secondary. In a vehicle the right side becomes accelerate
 * and brake and the stick becomes steering only.
 *
 * Desktop: WASD move, Space handbrake / ollie / scooter exit, E context, R radio, P phone, Tab pause,
 * Q / X rotate the view 90°. A standard gamepad works too (gamepad-core.js).
 *
 * There is no gyroscope binding. The camera is fixed, so gyro has nothing to
 * control.
 */

import { device, bus, state } from './state.js'
import { readPad, firstPad } from './gamepad-core.js'
import { jumpGesture, stickSprint } from '../game/touch-controls-core.js'

export const input = {
  /** Screen-relative movement, -1..1 each axis. y+ is "away from viewer". */
  move: { x: 0, y: 0 },
  /** Magnitude 0..1 of the stick, before axis clamping. */
  moveAmount: 0,
  /**
   * The same axes read square for driving: x is steering and y is gas (+) or
   * brake (-), each reaching full travel on a diagonal, so W+D is full gas and
   * full lock at once. `move` stays round for walking.
   */
  drive: { x: 0, y: 0 },
  run: false,
  jump: false,
  jumpPressed: false,
  board: { cancel: true },
  slide: false,
  slidePressed: false,
  handbrake: false,
  boost: false,
  throttle: 0,
  brake: 0,
  /** Edge-triggered; read with consume(). */
  pressed: new Set(),
  held: new Set(),
  pinch: 1,
  anyInputYet: false,
  /** A gamepad has been used this session. */
  padActive: false,
  look: { x: 0, y: 0 },
}

const keyMap = {
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  ShiftLeft: 'run', ShiftRight: 'run',
  Space: 'space',
  KeyE: 'action', Enter: 'action',
  Digit1: 'replyFirst', Digit2: 'replySecond',
  KeyF: 'second',
  KeyJ: 'punch',
  KeyK: 'jump',
  KeyZ: 'slide',
  KeyN: 'boost',
  KeyH: 'horn',
  KeyR: 'radio',
  KeyM: 'map',
  KeyP: 'phone',
  Backquote: 'cheats',
  Tab: 'pause', Escape: 'pause',
  KeyQ: 'rotate-left',
  KeyX: 'rotate-right',
  // Cycle camera mode (classic / birds / chase / free). Touch uses #btn-cam.
  KeyC: 'cam',
  KeyV: 'cam',
}

const keys = new Map()
const actionOwners = new Map()
function keyHeld(name) {
  for (const held of keys.values()) if (held === name) return true
  return false
}
let lastForwardTap = -Infinity
let forwardRun = false
let jumpingWithSpace = false
let triggerSlide = false

// ------------------------------------------------------------- gamepad ---

let padHeld = new Set()

function currentPad() {
  let pads = null
  try { pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : null } catch { pads = null }
  return readPad(firstPad(pads))
}

/** Share held buttons across the dialog boundary so opening and closing
 * presses fire once. Keep all gameplay effects, including zoom, suspended. */
export function pollDialogPad() {
  const previous = padHeld
  padHeld = currentPad().held
  for (const name of ['second', 'pause', 'action', 'punch']) {
    if (padHeld.has(name) && !previous.has(name)) return name
  }
  return null
}

const PANEL_NAMES = { map: 'up', 'zoom-out': 'down', 'rotate-left': 'left', 'rotate-right': 'right' }
let panelHeld = new Set()

/**
 * The same for a panel that needs directions and releases: { down, up, move }
 * since the last look, with the stick and the D-pad both as left, right, up, down.
 */
export function pollPanelPad() {
  const pad = currentPad()
  const held = new Set([...pad.held].map((name) => PANEL_NAMES[name] || name))
  if (Math.abs(pad.move.x) > 0.5) held.add(pad.move.x < 0 ? 'left' : 'right')
  if (Math.abs(pad.move.y) > 0.5) held.add(pad.move.y < 0 ? 'down' : 'up')
  const before = panelHeld
  panelHeld = held
  padHeld = pad.held
  return { down: [...held].filter((name) => !before.has(name)), up: [...before].filter((name) => !held.has(name)), move: pad.move }
}

/** Reads the first standard gamepad and turns its buttons into presses and releases. */
function pollPad() {
  const pad = currentPad()
  for (const name of pad.held) {
    if (padHeld.has(name)) continue
    // The D-pad's zoom steps the camera out, and wraps back in.
    if (name === 'zoom-out') { if (!state.paused) { input.pinch = input.pinch >= 1.55 ? 0.75 : Math.min(1.6, input.pinch + 0.2); bus.emit('pinch', input.pinch) } continue }
    press(name, 'pad')
  }
  for (const name of padHeld) if (!pad.held.has(name) && name !== 'zoom-out') release(name, 'pad')
  padHeld = pad.held
  if (pad.active) input.anyInputYet = true
  input.padActive = pad.active || input.padActive
  return pad
}

/** True once and then cleared — use for menu presses, not held movement. */
export function consume(name) {
  if (input.pressed.has(name)) {
    input.pressed.delete(name)
    return true
  }
  return false
}

export function isHeld(name) { return input.held.has(name) }

// Decide what Space does on keydown, once. Moving through a ride prompt
// mid-jump must not cut a climb short, and braking must not launch a jump.
// Keep a quick tap until the first physics tick, even on a 120 Hz display.
export function updateTraversalInput(enabled, freeSpacePress) {
  if (!enabled) {
    footTouch = null
    input.jump = input.jumpPressed = input.slide = input.slidePressed = jumpingWithSpace = false
    return
  }
  jumpingWithSpace = (jumpingWithSpace || freeSpacePress) && isHeld('space')
  if (footTouch) resolveFootTouch()
  input.jump = jumpingWithSpace || isHeld('jump') || isHeld('handbrake') || footTouch?.action === 'jump'
  input.jumpPressed ||= freeSpacePress || input.pressed.has('jump') || input.pressed.has('handbrake')
  input.slide = isHeld('slide') || triggerSlide
  input.slidePressed ||= input.slide || input.pressed.has('slide')
}

function press(name, owner) {
  if (!actionOwners.has(name)) actionOwners.set(name, new Set())
  actionOwners.get(name).add(owner)
  if (!input.held.has(name)) input.pressed.add(name)
  input.held.add(name)
  input.anyInputYet = true
  bus.emit('input', name)
}

function release(name, owner) {
  const owners = actionOwners.get(name)
  if (!owners) return
  owners.delete(owner)
  if (!owners.size) {
    actionOwners.delete(name)
    input.held.delete(name)
  }
}

// ------------------------------------------------------------ keyboard ---

function onKeyDown(e) {
  if (!state.ready || e.altKey || e.ctrlKey || e.metaKey) return
  if (e.key !== 'Escape' && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target?.tagName)) return
  if (e.target?.tagName === 'BUTTON' && (e.code === 'Space' || e.code === 'Enter')) return
  // Tab opens pause during play, then returns to its native focus-navigation
  // job inside the modal. Escape remains the keyboard close action.
  if (e.code === 'Tab' && state.paused) return
  const name = e.key === '?' ? 'cheats' : keyMap[e.code]
  if (!name) return
  if (e.code === 'Tab' || e.code === 'Space' || e.code.startsWith('Arrow') || e.key === '?') e.preventDefault()
  if (e.repeat) return
  if (name === 'up' && state.mode !== 'vehicle' && !state.paused) {
    const now = performance.now()
    forwardRun = now - lastForwardTap < 300
    lastForwardTap = now
  }
  keys.set(e.code, name)
  press(name, e.code)
}

function onKeyUp(e) {
  const name = keys.get(e.code)
  if (!name) return
  keys.delete(e.code)
  if (name === 'up' && !keyHeld('up')) forwardRun = false
  release(name, e.code)
}

// --------------------------------------------------------------- touch ---

const stick = {
  id: null,
  sprint: false,
  originX: 0,
  originY: 0,
  x: 0,
  y: 0,
  radius: 52,
}

let els = {}
let lookPointer = null
let lookX = 0
let lookY = 0
const fingers = new Map()
let pinchFrom = null

function bindLook(canvas) {
  if (!canvas) return
  canvas.addEventListener('contextmenu', (event) => event.preventDefault())
  canvas.addEventListener('pointerdown', (event) => {
    if (state.paused || !state.ready || lookPointer !== null) return
    if (event.pointerType === 'touch' && event.clientX < canvas.clientWidth * 0.45) return
    lookPointer = event.pointerId
    lookX = event.clientX
    lookY = event.clientY
    canvas.setPointerCapture(event.pointerId)
    canvas.classList.add('looking')
  })
  canvas.addEventListener('pointermove', (event) => {
    if (lookPointer !== event.pointerId || state.paused) return
    input.look.x += event.clientX - lookX
    input.look.y += event.clientY - lookY
    lookX = event.clientX
    lookY = event.clientY
  })
  const end = (event) => {
    if (lookPointer !== event.pointerId) return
    lookPointer = null
    canvas.classList.remove('looking')
  }
  canvas.addEventListener('pointerup', end)
  canvas.addEventListener('pointercancel', end)
  canvas.addEventListener('lostpointercapture', end)
  canvas.addEventListener('wheel', (event) => {
    if (state.paused) return
    event.preventDefault()
    input.pinch = Math.max(0.75, Math.min(1.6, input.pinch + event.deltaY * 0.001))
    bus.emit('pinch', input.pinch)
  }, { passive: false })
  // Two fingers on the view pinch the camera in and out, as on any phone map;
  // explicit zoom steps are also available in Pause.
  const spread = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1 }
  canvas.addEventListener('pointerdown', (event) => {
    if (event.pointerType !== 'touch' || state.paused) return
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (fingers.size !== 2) return
    pinchFrom = { spread: spread(), pinch: input.pinch }
    // The second finger turns a look into a pinch.
    lookPointer = null
    canvas.classList.remove('looking')
  })
  canvas.addEventListener('pointermove', (event) => {
    if (!fingers.has(event.pointerId)) return
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (!pinchFrom || fingers.size !== 2 || state.paused) return
    input.pinch = Math.max(0.75, Math.min(1.6, pinchFrom.pinch * pinchFrom.spread / spread()))
    bus.emit('pinch', input.pinch)
  })
  const lift = (event) => { fingers.delete(event.pointerId); if (fingers.size < 2) pinchFrom = null }
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(event, lift)
}

function setStickVisual(on, ox, oy, kx, ky) {
  if (!on) stick.sprint = false
  if (!els.base) return
  els.base.classList.toggle('on', on)
  els.base.classList.toggle('sprint', stick.sprint)
  if (on) {
    els.base.style.left = ox + 'px'
    els.base.style.top = oy + 'px'
    els.knob.style.transform = `translate(${kx}px, ${ky}px)`
  }
}

function onStickDown(e) {
  if (stick.id !== null || state.paused || !state.ready || e.button !== 0) return
  e.preventDefault()
  stick.id = e.pointerId
  els.zone.setPointerCapture(e.pointerId)
  const rect = els.zone.getBoundingClientRect()
  stick.originX = e.clientX - rect.left
  stick.originY = e.clientY - rect.top
  stick.x = 0
  stick.y = 0
  setStickVisual(true, stick.originX, stick.originY, 0, 0)
  input.anyInputYet = true
}

function onStickMove(e) {
  if (stick.id !== e.pointerId) return
  e.preventDefault()
  const rect = els.zone.getBoundingClientRect()
  let dx = e.clientX - rect.left - stick.originX
  let dy = e.clientY - rect.top - stick.originY
  const len = Math.hypot(dx, dy)
  stick.sprint = state.mode === 'foot' && stickSprint(len, stick.sprint)
  if (len > stick.radius) {
    dx = (dx / len) * stick.radius
    dy = (dy / len) * stick.radius
  }
  // A small dead zone keeps a resting thumb from creeping or steering a car.
  const amount = Math.max(0, (Math.min(len / stick.radius, 1) - 0.1) / 0.9)
  stick.x = len ? dx / Math.min(len, stick.radius) * amount : 0
  stick.y = len ? dy / Math.min(len, stick.radius) * amount : 0
  setStickVisual(true, stick.originX, stick.originY, dx, dy)
}

function onStickUp(e) {
  if (stick.id !== e.pointerId) return
  stick.id = null
  stick.x = 0
  stick.y = 0
  setStickVisual(false)
}

// Only Simple's ground jump shares its button with a swipe. Feed the
// traversal latches directly so a held thumb can't charge a board ollie
// when the same button changes jobs. Gesture timing never advances physics.
let footTouch = null
function resolveFootTouch(event) {
  const thumb = footTouch
  if (!thumb || thumb.action || state.paused || state.mode !== 'foot') return
  if (event) {
    thumb.dx = event.clientX - thumb.x
    thumb.dy = event.clientY - thumb.y
  }
  thumb.action = jumpGesture(thumb.dx, thumb.dy, performance.now() - thumb.start, event?.type === 'pointerup')
  if (!thumb.action) return
  if (thumb.action === 'slide') input.slidePressed = true
  else input.jumpPressed = true
  bus.emit('input', thumb.action)
}

// Keep the two-thumb layout. The same captured pointer that holds GAS
// can push through to nitrous, then slide back down to plain throttle.
const gasOrigins = new Map()
const runOrigins = new Map()
function bindButton(el, name) {
  if (!el) return
  const up = (event) => {
    if (name === 'jump' && footTouch?.id === event.pointerId) {
      if (event.type === 'pointerup') resolveFootTouch(event)
      footTouch = null
      return
    }
    if (event.type === 'pointercancel' && name === 'jump' && state.player.vehicle === 'skateboard') {
      input.pressed.delete(name)
      input.board = { cancel: true }
    }
    release(name, event.pointerId)
    if (name === 'second' && runOrigins.delete(event.pointerId)) release('slide', event.pointerId)
    if (name === 'primary') {
      gasOrigins.delete(event.pointerId)
      release('boost', event.pointerId)
    }
  }
  if (name === 'jump') el.addEventListener('pointermove', event => {
    if (footTouch?.id === event.pointerId) resolveFootTouch(event)
  })
  if (name === 'primary') el.addEventListener('pointermove', event => {
    const y = gasOrigins.get(event.pointerId)
    if (y == null || state.paused) return
    if (y - event.clientY > 30) {
      if (!actionOwners.get('boost')?.has(event.pointerId)) press('boost', event.pointerId)
    } else if (y - event.clientY < 15) release('boost', event.pointerId)
  })
  if (name === 'second') el.addEventListener('pointermove', event => {
    const y = runOrigins.get(event.pointerId)
    if (state.mode !== 'foot' || state.paused || y == null || event.clientY - y < 30) return
    if (!actionOwners.get('slide')?.has(event.pointerId)) press('slide', event.pointerId)
  })
  el.addEventListener('pointerdown', (event) => {
    event.preventDefault()
    if (state.paused || !state.ready || event.button !== 0) return
    el.setPointerCapture(event.pointerId)
    if (name === 'jump' && event.pointerType === 'touch' && state.mode === 'foot' && el.hasAttribute('data-swipe')) {
      footTouch ??= { id: event.pointerId, x: event.clientX, y: event.clientY, dx: 0, dy: 0, start: performance.now() }
      input.anyInputYet = true
      return
    }
    if (name === 'primary' && state.mode === 'vehicle') gasOrigins.set(event.pointerId, event.clientY)
    if (name === 'second' && state.mode === 'foot') runOrigins.set(event.pointerId, event.clientY)
    press(name, event.pointerId)
  })
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(event, up)
  // These controls act on touch-down, so the press can open a panel under
  // the finger: Hagop's note, the boat, the pause menu or the phone. The
  // browser sends the tap's click after the lift, to whatever is under the
  // finger by then, such as that panel's close button. Cancel it here.
  el.addEventListener('touchend', (event) => { if (event.cancelable) event.preventDefault() }, { passive: false })
}

// ---------------------------------------------------------------- init ---

export function resetInput() {
  keys.clear()
  lastForwardTap = -Infinity
  forwardRun = false
  gasOrigins.clear()
  runOrigins.clear()
  actionOwners.clear()
  input.held.clear()
  input.pressed.clear()
  input.move.x = 0
  input.move.y = 0
  input.moveAmount = 0
  input.drive.x = 0
  input.drive.y = 0
  input.throttle = 0
  input.brake = 0
  input.run = false
  updateTraversalInput(false, false)
  triggerSlide = false
  input.handbrake = false
  input.boost = false
  input.board = { cancel: true }
  stick.id = null
  stick.x = 0
  stick.y = 0
  lookPointer = null
  // A blur or hidden iframe can swallow pointerup. End the gesture but keep
  // the player's chosen camera distance.
  fingers.clear()
  pinchFrom = null
  input.look.x = 0
  input.look.y = 0
  els.canvas?.classList.remove('looking')
  setStickVisual(false)
}

export function initInput(elements) {
  els = elements
  bindLook(els.canvas)

  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)
  window.addEventListener('blur', resetInput)
  window.addEventListener('resize', resetInput)
  document.addEventListener('visibilitychange', () => { if (document.hidden) resetInput() })

  if (els.zone) {
    els.zone.addEventListener('pointerdown', onStickDown)
    els.zone.addEventListener('pointermove', onStickMove)
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) els.zone.addEventListener(event, onStickUp)
  }

  // Touch primary is context on foot and held throttle while mounted. Keeping
  // it distinct from keyboard E prevents the first GAS press from exiting.
  bindButton(els.action, 'primary')
  bindButton(els.second, 'second')
  bindButton(els.punch, 'punch')
  bindButton(els.jump, 'jump')
  bindButton(els.slide, 'slide')
  bindButton(els.handbrake, 'handbrake')
  els.nitroButton = document.getElementById?.('btn-nitro')
  bindButton(els.nitroButton, 'nitro')
  els.nitroButton?.addEventListener('keydown', event => {
    if (event.code !== 'Space' && event.code !== 'Enter') return
    event.preventDefault()
    if (!event.repeat && state.ready && !state.paused) press('nitro', 'keyboard')
  })
  els.nitroButton?.addEventListener('keyup', event => {
    if (event.code === 'Space' || event.code === 'Enter') release('nitro', 'keyboard')
  })
  els.nitroButton?.addEventListener('blur', () => release('nitro', 'keyboard'))
  bindButton(els.radio, 'radio')
  bindButton(els.cam, 'cam')
  bindButton(els.exit, 'exit')
  bindButton(els.pauseButton, 'pause')
  bindButton(els.phoneButton, 'phone')

  if (device.touch && els.touchRoot) els.touchRoot.classList.remove('hidden')
}

/** Folds keyboard and touch into the shared input struct. Call once per frame. */
/**
 * @param mode         'foot' | 'vehicle'
 * @param vehicleKind  optional archetype kind (e.g. 'skateboard') when mounted
 */
export function updateInput(mode, vehicleKind = null) {
  const pad = pollPad()
  triggerSlide = pad.brake > 0.55
  let mx = 0
  let my = 0

  if (keyHeld('left')) mx -= 1
  if (keyHeld('right')) mx += 1
  if (keyHeld('up')) my += 1
  if (keyHeld('down')) my -= 1
  let dx = mx
  let dy = my
  let stickPedal = 0
  let stickSteer = 0

  if (stick.id !== null) {
    mx += stick.x
    my += -stick.y
    // Driving maps the round stick onto a square, so the rim of a diagonal is
    // full gas and full lock, and eases steering near the centre so a resting
    // thumb holds a straight line.
    let sx = stick.x
    let sy = -stick.y
    const reach = Math.hypot(sx, sy)
    const major = Math.max(Math.abs(sx), Math.abs(sy))
    if (major > 1e-6) { sx *= reach / major; sy *= reach / major }
    stickSteer = Math.sign(sx) * Math.abs(sx) ** 1.35
    stickPedal = sy
    dx += stickSteer
    dy += sy
  }

  if (pad.move.x || pad.move.y) {
    // A gamepad stick is read like the touch stick: round for walking, square for driving.
    mx += pad.move.x
    my += pad.move.y
    let sx = pad.move.x, sy = pad.move.y
    const reach = Math.hypot(sx, sy), major = Math.max(Math.abs(sx), Math.abs(sy))
    if (major > 1e-6) { sx *= reach / major; sy *= reach / major }
    const steer = Math.sign(sx) * Math.abs(sx) ** 1.35
    stickSteer += steer
    stickPedal += sy
    dx += steer
    dy += sy
  }
  // The right stick looks around, like dragging the view.
  if (pad.look.x || pad.look.y) { input.look.x += pad.look.x * 16; input.look.y += pad.look.y * 10 }

  // Keep the stick round for carves. A diagonal can still tighten into
  // a full turn. Read before normalization so W + A/D retains full lock.
  if (vehicleKind === 'skateboard') {
    input.board.carve = Math.sign(mx) * Math.min(1, Math.abs(mx)) ** 1.35
  }
  const len = Math.hypot(mx, my)
  if (len > 1) { mx /= len; my /= len }
  input.move.x = mx
  input.move.y = my
  input.moveAmount = Math.min(len, 1)
  input.drive.x = Math.max(-1, Math.min(1, dx))
  input.drive.y = Math.max(-1, Math.min(1, dy))

  input.run = keyHeld('run') || (mode === 'foot' && (stick.sprint || (forwardRun && keyHeld('up')) || input.held.has('second')))
  // Space = handbrake. CAM is reserved for camera-mode cycling, not drift.
  input.handbrake = keyHeld('space') || input.held.has('handbrake')
  const driving = mode === 'vehicle' && vehicleKind === 'car'
  // The race pedal owns both throttle and boost, leaving the other thumb
  // free for steering. Emptying the tank requires a fresh press on refill.
  if (input.held.has('nitro') && (!driving || els.nitroButton.hidden)) {
    for (const owner of actionOwners.get('nitro')) release('nitro', owner)
  }
  const nitro = input.held.has('nitro')
  input.boost = driving && (isHeld('boost') || isHeld('run') || nitro)

  if (mode === 'vehicle') {
    const gasBtn = input.held.has('primary') || nitro ? 1 : 0
    // Skateboard: secondary is kickflip (edge in main), not continuous brake.
    // Stick/S still brakes so you can stop without tricking.
    const brakeBtn = vehicleKind === 'skateboard' ? 0 : (input.held.has('second') ? 1 : 0)
    // On a phone the stick steers. Held GAS or BRAKE owns the pedals, and on
    // its own the stick is a pedal only when it points mostly up or down, so
    // a thumb steering hard never brakes the car by sagging an inch.
    const keyPedal = dy - stickPedal
    const stickIsPedal = !gasBtn && !brakeBtn && !pad.gas && !pad.brake && Math.abs(stickPedal) >= Math.max(0.12, Math.abs(stickSteer) * 0.6)
    const pedal = Math.max(-1, Math.min(1, keyPedal + (stickIsPedal ? stickPedal : 0)))
    // Triggers are the pedals on a gamepad.
    let throttle = Math.max(gasBtn, pad.gas, pedal > 0.12 ? pedal : 0)
    let brake = Math.max(brakeBtn, pad.brake, pedal < -0.12 ? -pedal : 0)
    // Panic mash: brake/reverse wins over gas so walls are escapable.
    if (brake > 0.05 && throttle > 0.05) throttle = 0
    input.throttle = throttle
    input.brake = brake
  } else {
    input.throttle = 0
    input.brake = 0
  }
}

/** The board takes over the foot controls. Preserve a tap between
 * physics ticks, but do not inherit the Space press used to mount. */
export function updateBoardInput(enabled) {
  const b = input.board
  if (!enabled) {
    b.carve = undefined
    b.hold = b.pop = b.flip = b.grab = b.grabbing = b.manual = false
    b.cancel = true
    return
  }
  b.pop ||= input.pressed.has('space') || input.pressed.has('jump') || input.pressed.has('handbrake')
  b.hold = isHeld('space') || isHeld('jump') || isHeld('handbrake')
  b.flip ||= input.pressed.has('second')
  b.grab ||= input.pressed.has('punch')
  b.grabbing = isHeld('punch')
  b.manual ||= input.pressed.has('slide')
}

/** Clears one-shot presses. Call at the very end of the frame. */
export function endInputFrame() {
  input.pressed.clear()
  input.look.x = 0
  input.look.y = 0
}

/** Updates the on-screen label of the context button. */
export function setActionLabel(text) {
  if (els.action && els.action.textContent !== text) els.action.textContent = text
}

export function setSecondLabel(text) {
  if (els.second && els.second.textContent !== text) els.second.textContent = text
}

export function setCamLabel(text) {
  if (els.cam && els.cam.dataset.view !== text) {
    els.cam.dataset.view = text
    els.cam.setAttribute('aria-label', 'Switch camera, currently ' + text)
  }
}
