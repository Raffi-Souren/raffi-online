import assert from 'node:assert/strict'
import test from 'node:test'

class Surface extends EventTarget {
  style = {}
  classList = { add() {}, remove() {}, toggle() {} }
  getBoundingClientRect() { return { left: 0, top: 0, width: 200, height: 200 } }
  setPointerCapture() {}
}
globalThis.window = new Surface()
globalThis.document = new Surface()
document.getElementById = () => null
globalThis.location = { search: '' }
globalThis.screen = { width: 390, height: 844 }
globalThis.matchMedia = () => ({ matches: true })
window.devicePixelRatio = 2
const { state } = await import('../engine/state.js')
const { input, initInput, updateInput, updateBoardInput, updateTraversalInput, endInputFrame, resetInput } = await import('../engine/input.js')
const elements = Object.fromEntries(['canvas', 'zone', 'base', 'knob', 'action', 'second', 'handbrake', 'touchRoot'].map(name => [name, new Surface()]))
elements.canvas.clientWidth = 390
elements.jump = new Surface()
elements.slide = new Surface()
elements.pauseButton = new Surface()
elements.phoneButton = new Surface()
initInput(elements)
function emit(target, type, properties = {}) {
  return target.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { button: 0, clientX: 60, clientY: 80, ...properties }))
}
function pointer(target, type, pointerId, clientX = 60, clientY = 80) { emit(target, type, { pointerId, clientX, clientY }) }
function keyboard(type, code) { emit(window, type, { code, key: code }) }

test('a jump tap survives a display frame without physics and loses its edge on reset', () => {
  pointer(elements.jump, 'pointerdown', 21)
  pointer(elements.jump, 'pointerup', 21)
  updateTraversalInput(true, false)
  endInputFrame()
  updateTraversalInput(true, false)
  assert.equal(input.jumpPressed, true)
  assert.equal(input.jump, false)
  resetInput()
  assert.equal(input.jumpPressed, false)
})

test('a quick slide survives a frame with no physics tick, but never carries into a vehicle', () => {
  pointer(elements.slide, 'pointerdown', 22)
  pointer(elements.slide, 'pointerup', 22)
  updateTraversalInput(true, false)
  endInputFrame()
  updateTraversalInput(true, false)
  assert.equal(input.slidePressed, true)
  assert.equal(input.slide, false)
  updateTraversalInput(false, false)
  assert.equal(input.slidePressed, false)
})

test('Space stays owned by its original action through a change of context', () => {
  keyboard('keydown', 'Space')
  updateTraversalInput(false, false)
  endInputFrame()
  updateTraversalInput(true, false)
  assert.equal(input.jump, false)
  keyboard('keyup', 'Space')
  keyboard('keydown', 'Space')
  updateTraversalInput(true, true)
  endInputFrame()
  updateTraversalInput(true, false)
  assert.equal(input.jump, true)
  keyboard('keyup', 'Space')
  updateTraversalInput(true, false)
  assert.equal(input.jump, false)
})

test('a tap on a touch control keeps its click from landing on the panel it opens', () => {
  // The press happens on touch-down. The browser's click arrives after the
  // lift, at whatever opened under the finger, such as Hagop's close button.
  for (const name of ['action', 'second', 'jump', 'slide', 'handbrake', 'pauseButton', 'phoneButton']) {
    pointer(elements[name], 'pointerdown', 31)
    pointer(elements[name], 'pointerup', 31)
    assert.equal(emit(elements[name], 'touchend'), false, name + ' let its tap through')
  }
  // The view and the stick keep the browser's own tap handling.
  assert.equal(emit(elements.canvas, 'touchend'), true)
  assert.equal(emit(elements.zone, 'touchend'), true)
})

test('cancelling a held climb releases its thumb without taking another input', () => {
  pointer(elements.jump, 'pointerdown', 14)
  pointer(elements.slide, 'pointerdown', 15)
  updateTraversalInput(true, false)
  assert.ok(input.jump && input.slide)
  endInputFrame()
  pointer(elements.jump, 'pointercancel', 14)
  updateTraversalInput(true, false)
  assert.ok(!input.jump && input.slide)
  emit(window, 'blur')
  assert.ok(!input.slide && !input.jump)
})
test.beforeEach(() => { resetInput(); state.ready = true; state.paused = false; document.hidden = false })

test('Tab and activation keys stay native on the recovery screen, and Tab pauses during play', () => {
  state.ready = false
  for (const code of ['Tab', 'Space', 'Enter']) {
    assert.equal(emit(window, 'keydown', { code }), true)
    assert.equal(input.pressed.size, 0)
  }
  state.ready = true
  assert.equal(emit(window, 'keydown', { code: 'Tab' }), false)
  assert.ok(input.pressed.has('pause'))
})

test('an interrupted pinch leaves a fresh one-finger drag in control without changing zoom', () => {
  const finger = (type, pointerId, clientX) => emit(elements.canvas, type, { pointerId, clientX, pointerType: 'touch' })
  for (const [target, event] of [[window, 'blur'], [window, 'resize'], [document, 'visibilitychange'], [elements.canvas, 'lostpointercapture']]) {
    finger('pointerdown', 1, 225)
    finger('pointerdown', 2, 325)
    finger('pointermove', 2, 305)
    assert.equal(input.pinch, 1.25)
    if (target === elements.canvas) {
      finger(event, 1, 225)
      finger(event, 2, 305)
    } else {
      document.hidden = true
      emit(target, event)
      document.hidden = false
    }
    finger('pointerdown', 3, 275)
    finger('pointermove', 3, 325)
    assert.equal(input.look.x, 50, event)
    assert.equal(input.pinch, 1.25, event)
    resetInput()
    input.pinch = 1
  }
})

test('a movement thumb and action thumb remain independent through a third pointer cancellation', () => {
  pointer(elements.zone, 'pointerdown', 1)
  pointer(elements.zone, 'pointermove', 1, 112, 80)
  pointer(elements.action, 'pointerdown', 2)
  pointer(elements.zone, 'pointerdown', 3)
  pointer(elements.zone, 'pointercancel', 3)
  updateInput('vehicle')
  assert.equal(input.move.x, 1)
  assert.equal(input.throttle, 1)
  pointer(elements.action, 'pointerup', 2)
  updateInput('vehicle')
  assert.equal(input.move.x, 1)
  assert.equal(input.throttle, 0)
  pointer(elements.zone, 'lostpointercapture', 1)
  updateInput('vehicle')
  assert.equal(input.moveAmount, 0)
})

test('multiple fingers and a keyboard key can share a held action without releasing one another', () => {
  keyboard('keydown', 'KeyF')
  pointer(elements.second, 'pointerdown', 2)
  pointer(elements.second, 'pointerdown', 3)
  keyboard('keyup', 'KeyF')
  pointer(elements.second, 'pointercancel', 2)
  updateInput('foot')
  assert.equal(input.run, true)
  pointer(elements.second, 'pointerup', 3)
  updateInput('foot')
  assert.equal(input.run, false)
})

test('W and ArrowUp release independently', () => {
  keyboard('keydown', 'KeyW')
  keyboard('keydown', 'ArrowUp')
  keyboard('keyup', 'ArrowUp')
  updateInput('foot')
  assert.equal(input.move.y, 1)
  keyboard('keyup', 'KeyW')
  updateInput('foot')
  assert.equal(input.move.y, 0)
})

test('a resting thumb has a dead zone and diagonal movement stays normalized', () => {
  pointer(elements.zone, 'pointerdown', 1)
  pointer(elements.zone, 'pointermove', 1, 63, 82)
  updateInput('foot')
  assert.equal(input.moveAmount, 0)
  pointer(elements.zone, 'pointermove', 1, 160, -20)
  updateInput('foot')
  assert.ok(Math.abs(Math.hypot(input.move.x, input.move.y) - 1) < 1e-10)
})

test('pushing past the stick rim sprints, leaving the other thumb free to jump', () => {
  pointer(elements.zone, 'pointerdown', 1)
  for (const [distance, run] of [[52, false], [72, true], [63, true], [53, false], [80, true]]) {
    pointer(elements.zone, 'pointermove', 1, 60, 80 - distance)
    updateInput('foot')
    assert.equal(input.moveAmount, 1)
    assert.equal(input.run, run)
  }
  pointer(elements.jump, 'pointerdown', 2)
  updateTraversalInput(true, false)
  assert.ok(input.jump && input.run)
  pointer(elements.zone, 'pointercancel', 1)
  updateInput('foot')
  assert.equal(input.run, false)
  assert.equal(input.moveAmount, 0)
  assert.ok(input.held.has('jump'))
})

function simpleJump(t) {
  let now = 0
  t.mock.method(performance, 'now', () => now)
  elements.jump.hasAttribute = key => key === 'data-swipe'
  t.after(() => { delete elements.jump.hasAttribute })
  return (type, ms, dy = 0) => {
    now = ms
    if (type === 'frame') updateTraversalInput(true, false)
    else emit(elements.jump, type, { pointerId: 7, pointerType: 'touch', clientY: 80 + dy })
  }
}

test('Simple slides once without a preceding hop, even across frames at a sprint', t => {
  const finger = simpleJump(t)
  pointer(elements.zone, 'pointerdown', 1)
  pointer(elements.zone, 'pointermove', 1, 60, 0)
  updateInput('foot')
  finger('pointerdown', 0)
  finger('frame', 20)
  assert.ok(input.run && !input.jump && !input.jumpPressed)
  finger('pointermove', 42, 10)
  finger('frame', 76)
  assert.ok(!input.jump && !input.jumpPressed && !input.slidePressed)
  finger('pointermove', 89, 22)
  endInputFrame()
  finger('frame', 99)
  assert.ok(input.slidePressed && !input.jumpPressed && !input.jump)
  input.slidePressed = false
  finger('pointermove', 110, 36)
  finger('pointerup', 124, 38)
  finger('frame', 140)
  assert.ok(input.run && !input.jumpPressed && !input.slidePressed && !input.slide)
})

test('Simple keeps a tap through a frame without physics, and a held jump cannot also slide', t => {
  const finger = simpleJump(t)
  finger('pointerdown', 0)
  finger('pointerup', 40, 2)
  endInputFrame()
  finger('frame', 45)
  assert.ok(input.jumpPressed && !input.jump && !input.slidePressed)
  resetInput()
  finger('pointerdown', 100)
  finger('frame', 173)
  assert.ok(input.jump && input.jumpPressed)
  input.jumpPressed = false
  finger('pointermove', 200, 30)
  finger('frame', 220)
  assert.ok(input.jump && !input.jumpPressed && !input.slidePressed)
  finger('pointerup', 240, 32)
  finger('frame', 250)
  assert.ok(!input.jump && !input.slidePressed)
})

test('a lost Simple thumb cannot trigger a jump, slide or board trick', t => {
  const finger = simpleJump(t)
  for (const cancel of ['pointercancel', 'lostpointercapture', 'reset', 'disabled']) {
    resetInput()
    finger('pointerdown', 0)
    if (cancel === 'reset') resetInput()
    else if (cancel === 'disabled') updateTraversalInput(false, false)
    else finger(cancel, 10)
    finger('pointerup', 44, 26)
    finger('frame', 120)
    assert.ok(!input.jumpPressed && !input.slidePressed && !input.jump, cancel)
  }
  finger('pointerdown', 150)
  finger('frame', 222)
  assert.ok(input.jump)
  updateBoardInput(true)
  assert.ok(!input.board.hold && !input.board.pop && !input.board.manual)
  updateTraversalInput(false, false)
  finger('pointerup', 260)
  finger('frame', 300)
  assert.ok(!input.jump && !input.jumpPressed)
})

test('swiping down on RUN adds one slide without releasing the movement thumb', () => {
  pointer(elements.zone, 'pointerdown', 1)
  pointer(elements.zone, 'pointermove', 1, 60, 35)
  pointer(elements.second, 'pointerdown', 2)
  pointer(elements.second, 'pointermove', 2, 60, 109)
  updateInput('foot')
  updateTraversalInput(true, false)
  assert.ok(input.run && !input.slide && !input.slidePressed)
  pointer(elements.second, 'pointermove', 2, 60, 110)
  updateTraversalInput(true, false)
  assert.ok(input.slide && input.slidePressed)
  endInputFrame()
  pointer(elements.second, 'pointermove', 2, 60, 131)
  assert.equal(input.pressed.has('slide'), false)
  pointer(elements.second, 'lostpointercapture', 2)
  pointer(elements.second, 'pointermove', 2, 60, 145)
  updateInput('foot')
  updateTraversalInput(true, false)
  assert.ok(!input.run && !input.slide && input.move.y > 0)
})

test('reset and vehicle controls cannot arm a foot slide or boost from a long steering drag', t => {
  const before = state.mode
  t.after(() => { state.mode = before })
  pointer(elements.second, 'pointerdown', 1)
  resetInput()
  pointer(elements.second, 'pointermove', 1, 60, 140)
  assert.equal(input.held.has('slide'), false)
  state.mode = 'vehicle'
  pointer(elements.zone, 'pointerdown', 2)
  pointer(elements.zone, 'pointermove', 2, 150, 80)
  pointer(elements.second, 'pointerdown', 3)
  pointer(elements.second, 'pointermove', 3, 60, 140)
  updateInput('vehicle', 'car')
  assert.equal(input.brake, 1)
  assert.equal(input.drive.x, 1)
  assert.ok(!input.boost && !input.run && !input.held.has('slide'))
})

test('a deliberate tap wakes the moving HUD but a drag, pinch or cancellation keeps it quiet', async t => {
  const { initHudContext, updateHudContext } = await import('../game/hud-context.js')
  const { time, player: { x } } = state
  t.after(() => { state.time = time; state.player.x = x })
  const hud = { dataset: {} }
  const view = new Surface()
  initHudContext({ hud, view, touch: { classList: { contains: () => false } } })
  const move = seconds => {
    state.time += seconds
    state.player.x += seconds * 3
    updateHudContext()
    return hud.dataset.quiet
  }
  const finger = (type, id = 1, dx = 0) =>
    emit(view, type, { pointerId: id, isPrimary: id === 1, clientX: 60 + dx })
  move(0)
  assert.match(move(10), /secondary/)
  finger('pointerdown')
  finger('pointermove', 1, 40)
  finger('pointerup')
  assert.match(move(.1), /secondary/)
  finger('pointerdown')
  finger('pointerdown', 2)
  finger('pointerup')
  finger('pointerup', 2)
  assert.match(move(.1), /secondary/)
  finger('pointerdown')
  finger('pointercancel')
  finger('pointerup')
  assert.match(move(.1), /secondary/)
  finger('pointerdown')
  finger('pointermove', 1, 3)
  assert.match(move(.1), /secondary/)
  finger('pointerup', 1, 3)
  assert.equal(hud.dataset.quiet, 'heat', 'the camera, clock and wallet must all wake on release, even between frames')
  assert.equal(move(.1), 'heat', 'a tap reveals the tools but never an empty Heat meter')
  assert.match(move(5), /secondary/)
  // Pointer one is already holding the stick, outside the view.
  finger('pointerdown', 2)
  finger('pointerup', 2)
  assert.equal(move(.1), 'heat', 'a tap reveals the tools but never an empty Heat meter')
})

test('blur, rotation and hiding clear controls and stale pointer moves cannot rearm them', () => {
  for (const [target, event] of [[window, 'blur'], [window, 'resize'], [document, 'visibilitychange']]) {
    pointer(elements.zone, 'pointerdown', 1)
    pointer(elements.zone, 'pointermove', 1, 112, 80)
    pointer(elements.action, 'pointerdown', 2)
    keyboard('keydown', 'KeyW')
    document.hidden = true
    emit(target, event)
    pointer(elements.zone, 'pointermove', 1, 130, 80)
    updateInput('vehicle')
    assert.equal(input.moveAmount, 0, event)
    assert.equal(input.throttle, 0, event)
    assert.equal(input.held.size, 0, event)
    document.hidden = false
  }
})

test('paused touch controls cannot queue movement or acceleration for resume', () => {
  state.paused = true
  pointer(elements.zone, 'pointerdown', 1)
  pointer(elements.zone, 'pointermove', 1, 112, 80)
  pointer(elements.action, 'pointerdown', 2)
  state.paused = false
  updateInput('vehicle')
  assert.equal(input.moveAmount, 0)
  assert.equal(input.throttle, 0)
})

test('driving reads the keys square: W+D is full gas and full lock while walking stays round', () => {
  keyboard('keydown', 'KeyW')
  keyboard('keydown', 'KeyD')
  updateInput('vehicle')
  assert.equal(input.throttle, 1)
  assert.equal(input.drive.x, 1)
  assert.ok(Math.abs(input.move.x - Math.SQRT1_2) < 1e-9, 'walking lost its round diagonal')
  keyboard('keyup', 'KeyW')
  keyboard('keyup', 'KeyD')
  updateInput('vehicle')
  assert.equal(input.drive.x, 0)
  assert.equal(input.throttle, 0)
})

test('a diagonal thumb at the rim is full gas and full lock; a small nudge steers gently', () => {
  const rim = 52 * Math.SQRT1_2
  pointer(elements.zone, 'pointerdown', 1, 60, 80)
  pointer(elements.zone, 'pointermove', 1, 60 + rim, 80 - rim)
  updateInput('vehicle')
  assert.ok(input.drive.x > 0.97, String(input.drive.x))
  assert.ok(input.throttle > 0.97, String(input.throttle))
  pointer(elements.zone, 'pointermove', 1, 60 + 52 * 0.3, 80)
  updateInput('vehicle')
  assert.ok(input.drive.x > 0 && input.drive.x < input.move.x, `${input.drive.x} vs ${input.move.x}`)
  assert.equal(input.throttle, 0, 'a level nudge must not press the gas')
  pointer(elements.zone, 'pointerup', 1)
})

test('a thumb steering hard never brakes by sagging, and a held GAS owns the pedals', () => {
  // Far right with a slight downward sag: that is steering, not braking.
  pointer(elements.zone, 'pointerdown', 1, 60, 80)
  pointer(elements.zone, 'pointermove', 1, 60 + 52, 80 + 52 * 0.3)
  updateInput('vehicle')
  assert.ok(input.drive.x > 0.9, String(input.drive.x))
  assert.equal(input.brake, 0, 'a sagging steering thumb braked the car')
  // Holding GAS, even a stick pushed well down only steers.
  pointer(elements.action, 'pointerdown', 2)
  pointer(elements.zone, 'pointermove', 1, 60 + 40, 80 + 40)
  updateInput('vehicle')
  assert.equal(input.throttle, 1)
  assert.equal(input.brake, 0, 'the stick cancelled a held GAS')
  pointer(elements.action, 'pointerup', 2)
  // On its own, a stick pulled mostly down still brakes and reverses.
  pointer(elements.zone, 'pointermove', 1, 60 + 10, 80 + 50)
  updateInput('vehicle')
  assert.ok(input.brake > 0.5, String(input.brake))
  pointer(elements.zone, 'pointerup', 1)
})

test('sliding up on GAS spends nitrous without stealing steering or releasing the gas pedal', () => {
  resetInput()
  const before = state.mode
  state.mode = 'vehicle'
  try {
    pointer(elements.zone, 'pointerdown', 22)
    pointer(elements.zone, 'pointermove', 22, 112, 80)
    pointer(elements.action, 'pointerdown', 23)
    for (const [y, boost] of [[78, false], [42, true], [58, true], [72, false], [10, true]]) {
      pointer(elements.action, 'pointermove', 23, 60, y)
      updateInput('vehicle', 'car')
      assert.equal(input.throttle, 1)
      assert.ok(input.drive.x > .9)
      assert.equal(input.boost, boost)
    }
    pointer(elements.action, 'pointercancel', 23)
    updateInput('vehicle', 'car')
    assert.equal(input.boost, false)
    assert.equal(input.throttle, 0)
    pointer(elements.action, 'pointerdown', 24)
    pointer(elements.action, 'pointermove', 24, 60, 20)
    resetInput()
    pointer(elements.action, 'pointermove', 24, 60, 10)
    updateInput('vehicle', 'car')
    assert.equal(input.boost, false)
  } finally {
    state.mode = before
    resetInput()
  }
})

test('Shift and N both request boost in a car, neither arms a board or scooter', () => {
  resetInput()
  for (const code of ['ShiftLeft', 'ShiftRight', 'KeyN']) {
    keyboard('keydown', code)
    for (const kind of ['skateboard', 'scooter', 'car']) {
      updateInput('vehicle', kind)
      assert.equal(input.boost, kind === 'car')
    }
    keyboard('keyup', code)
    updateInput('vehicle', 'car')
    assert.equal(input.boost, false)
  }
  resetInput()
})

test('a board pop belongs to the board and survives a display frame without a physics tick', () => {
  keyboard('keydown', 'Space')
  updateBoardInput(false)
  endInputFrame()
  updateBoardInput(true)
  assert.equal(input.board.pop, false, 'the mount press should not pop')
  keyboard('keyup', 'Space')
  pointer(elements.jump, 'pointerdown', 42)
  pointer(elements.jump, 'pointerup', 42)
  updateBoardInput(true)
  endInputFrame()
  updateBoardInput(true)
  assert.equal(input.board.pop, true)
  assert.equal(input.board.hold, false)
  updateBoardInput(false)
  assert.equal(input.board.pop, false)
})

test('two thumbs can combine a flip and ollie, and a canceled charge never pops', () => {
  state.player.vehicle = 'skateboard'
  try {
    pointer(elements.jump, 'pointerdown', 42)
    updateBoardInput(true)
    assert.ok(input.board.pop && input.board.hold)
    endInputFrame()
    // A canceled contact is not a release.
    input.board.pop = input.board.cancel = false
    pointer(elements.jump, 'pointercancel', 42)
    updateBoardInput(true)
    assert.ok(input.board.cancel && !input.board.hold && !input.board.pop)
    pointer(elements.jump, 'pointerdown', 43)
    pointer(elements.second, 'pointerdown', 44)
    pointer(elements.jump, 'pointerup', 43)
    updateBoardInput(true)
    assert.ok(input.board.pop && !input.board.hold && input.board.flip)
    pointer(elements.second, 'pointerup', 44)
    emit(window, 'blur')
    updateBoardInput(true)
    assert.ok(input.board.cancel && !input.board.flip && !input.board.pop)
  } finally {
    state.player.vehicle = null
  }
})

test('a board grab is held until button-up, and a manual is a separate one-shot', () => {
  keyboard('keydown', 'KeyJ')
  updateBoardInput(true)
  assert.ok(input.board.grab && input.board.grabbing)
  input.board.grab = false
  endInputFrame()
  pointer(elements.slide, 'pointerdown', 44)
  updateBoardInput(true)
  assert.ok(input.board.manual && !input.board.grab && input.board.grabbing)
  keyboard('keyup', 'KeyJ')
  pointer(elements.slide, 'pointerup', 44)
  updateBoardInput(true)
  assert.equal(input.board.grabbing, false)
})

test('a board has room to tighten a diagonal turn on either edge without changing trick directions', () => {
  for (const side of [-1, 1]) {
    pointer(elements.zone, 'pointerdown', 81)
    const turn = angle => {
      pointer(elements.zone, 'pointermove', 81, 60 + side * 52 * Math.sin(angle), 80 - 52 * Math.cos(angle))
      updateInput('vehicle', 'skateboard')
      return input.board.carve * side
    }
    const diagonal = turn(Math.PI / 4)
    assert.ok(input.drive.x * side > .99 && input.throttle > .99)
    const sweeping = turn(Math.PI / 3)
    assert.ok(diagonal > .5 && diagonal < .75 && sweeping > diagonal && sweeping < .95)
    assert.ok(turn(Math.PI / 2) > .99)
    assert.equal(input.throttle, 0)
    pointer(elements.zone, 'pointerup', 81)
    updateInput('vehicle', 'skateboard')
    assert.equal(input.board.carve, 0)
  }
  keyboard('keydown', 'KeyW')
  keyboard('keydown', 'KeyD')
  updateInput('vehicle', 'skateboard')
  assert.equal(input.board.carve, 1)
  keyboard('keyup', 'KeyW')
  keyboard('keyup', 'KeyD')
  resetInput()
})
