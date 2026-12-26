/**
 * RAFFI WORLD — the organ and the mix. Winston's reeds have drifted: two notes
 * a hair apart wobble, and the wobble slows as you slide them together. Then,
 * back at the shop, Bea hands you the faders with everybody in the room.
 */
import { loopBeat, playSfx, setLoopLevel, setLoopPart, startDrone } from '../engine/audio.js'
import { B_SIDES, createMix, createTuner, DIG_INSTRUMENTS, dropMix, HOLD, instrumentsFor, PART_NAMES, partLoop, REEDS, stepMix, stepTuner, toggleMix, TRUE_WITHIN, tunerGreeting, wobble } from './dig-core.js'
import { beatDesk } from './dig-desk.js'
import { lensAt, panelButton, panelStick } from './panel.js'
import { digPanel, el, fill, lines } from './dig-kit.js'

let shown = null
export const closeTune = () => shown?.close()

// ---------------------------------------------------------------- Winston ---

const NOTES = [220, 261.63, 329.63]

export function openTuner(stop, done) {
  const say = lines('tuner')
  const tuner = createTuner()
  let slide = 0
  let keys = 0
  let held = false
  let phase = 0
  let still = null
  let bent = null
  const home = []
  const panel = shown = digPanel({
    id: 'dig-tuner', place: 'THE PLAZA · WINSTON', title: 'Stop the wobble', music: false, done,
    onKey(event, down) {
      const way = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 }[event.code]
      if (!way) return false
      keys = down ? way : keys === way ? 0 : keys
      return true
    },
    onPad(name, down) {
      if (name !== 'left' && name !== 'right') return false
      keys = down ? (name === 'left' ? -1 : 1) : 0
      return true
    },
    update,
    onClose() { shown = null; for (const drone of [still, bent, ...home]) drone?.stop() },
  })
  const rig = el('div', 'tuner', `<svg viewBox="0 0 400 130" aria-hidden="true"><path class="wave true"/><path class="wave mine"/></svg><div class="tuner-lamps">${'<i></i>'.repeat(3)}</div><div class="tuner-slide" role="slider" tabindex="0" aria-label="Reed" aria-valuemin="-100" aria-valuemax="100"><u></u><b></b></div>`)
  panel.stage.append(rig)
  const [steady, mine] = rig.querySelectorAll('.wave')
  const lamps = [...rig.querySelectorAll('.tuner-lamps i')]
  const track = rig.querySelector('.tuner-slide')
  const knob = track.querySelector('b')
  const follow = (event) => { const box = track.getBoundingClientRect(); slide = Math.max(-1, Math.min(1, ((event.clientX - box.left) / box.width * 2 - 1) / 0.9)) }
  track.addEventListener('pointerdown', (event) => { event.preventDefault(); held = true; track.focus({ preventScroll: true }); try { track.setPointerCapture(event.pointerId) } catch {} follow(event) })
  track.addEventListener('pointermove', (event) => { if (held) follow(event) })
  for (const type of ['pointerup', 'pointercancel']) track.addEventListener(type, () => { held = false })
  panel.say(tunerGreeting(say, stop?.run))
  sound()

  function sound() {
    still?.stop()
    bent?.stop()
    if (tuner.done) return
    const hz = NOTES[tuner.reed]
    still = startDrone([hz, hz * 2], { type: 'square', gain: 0.05, lpf: 1100, pan: -0.15 })
    bent = startDrone([hz, hz * 2], { type: 'square', gain: 0.05, lpf: 1100, pan: 0.15 })
  }
  function wave(offset, size) {
    let d = ''
    for (let x = 0; x <= 400; x += 8) d += (x ? 'L' : 'M') + x + ' ' + (65 + Math.sin(x / 400 * Math.PI * 6 + offset) * size).toFixed(1)
    return d
  }
  function update(dt) {
    const lean = keys || (Math.abs(panelStick.x) > 0.15 ? panelStick.x : 0)
    if (lean && !tuner.done) slide = Math.max(-1, Math.min(1, slide + lean * dt * 0.42))
    const { cents, events } = stepTuner(tuner, slide, dt)
    bent?.bend(cents)
    // One wave slides past the other as fast as the two notes wobble: still means true.
    phase += Math.sign(cents) * wobble(cents, NOTES[Math.min(tuner.reed, 2)] * 2) * dt * 2.2
    if (Math.abs(cents) < TRUE_WITHIN) phase *= Math.max(0, 1 - dt * 5)
    steady.setAttribute('d', wave(0, 34))
    mine.setAttribute('d', wave(tuner.done ? 0 : phase + Math.sign(cents) * Math.min(1.2, Math.abs(cents) / 30), 34))
    knob.style.left = 50 + slide * 45 + '%'
    track.setAttribute('aria-valuenow', Math.round(slide * 100))
    track.setAttribute('aria-valuetext', tuner.done ? 'In tune' : Math.abs(cents) < TRUE_WITHIN ? 'Steady. Hold it.' : Math.abs(cents) < 20 ? 'Slow wobble' : 'Fast wobble')
    rig.classList.toggle('steady', tuner.wasTrue || tuner.done)
    lamps.forEach((lamp, i) => { lamp.style.setProperty('--full', i < tuner.reed ? 1 : i > tuner.reed ? 0 : Math.min(1, tuner.held / (REEDS[i].train ? HOLD * 2.4 : HOLD))) })
    for (const event of events) {
      if (event.type === 'slipped') panel.say(say.slipped)
      else if (event.type === 'locked') {
        playSfx('ui-confirm')
        home.push(startDrone([NOTES[event.reed]], { type: 'square', gain: 0.022, lpf: 900 }))
        slide = 0
        held = false
        sound()
        if (event.reed === 0) panel.say(say.locked[0])
        else if (event.reed === 1) { panel.say(say.locked[1] + ' ' + say.train); rig.classList.add('train') }
      } else if (event.type === 'done') {
        const clean = !tuner.slips
        rig.classList.remove('train')
        rig.classList.add('done')
        playSfx('pickup')
        panel.say(clean ? say.clean : say.won)
        panel.buttons([{ id: 'dig-take', label: 'Take the organ', primary: true, onPress: () => panel.answer({ part: 4, clean, tries: tuner.slips + 1 }) }])
      }
    }
  }
}

// -------------------------------------------------------- the listening booth ---

/** All six going round. A part you have the B-side of turns over when you touch it; `flip(sides)` keeps the choice. */
export function openBooth(crate, flip, done) {
  const say = lines('shop')
  let flips = [...crate.flips]
  const turn = (part) => {
    if (!crate.sides.includes(part)) { playSfx('ui', { rate: 0.55 }); panel.say(fill(say.locked, { part: PART_NAMES[part] })); return }
    flips = flips.includes(part) ? flips.filter((side) => side !== part) : [...flips, part].sort()
    playSfx('ui', { rate: flips.includes(part) ? 1.3 : 0.9, gain: 0.5 })
    flip(flips)
    play(part)
    paint()
    panel.say(flips.includes(part) ? fill(say.flipped, { side: B_SIDES[part].name }) : fill(say.unflipped, { part: PART_NAMES[part] }))
  }
  const panel = shown = digPanel({
    id: 'dig-booth', place: 'B-SIDE RECORDS · THE BOOTH', title: 'Flip it over', exit: 'Leave', done,
    onKey(event, down) {
      if (sampler.key(event, down)) return true
      const part = FADERS[event.code]
      if (part === undefined) return false
      if (down && !event.repeat) turn(part)
      return true
    },
    onPad: (name, down) => sampler.move(name, down),
    update: () => sampler.update(loopBeat()),
    onClose: () => { shown = null },
  })
  const desk = el('div', 'mixer booth', '<div class="mixer-faders"></div>')
  const faders = PART_NAMES.map((name, part) => panelButton({ html: '<i></i><b></b><small></small>', label: name, pressed: false, onPress: () => turn(part) }))
  desk.firstChild.append(...faders)
  panel.stage.append(desk)
  function play(part) {
    setLoopPart(part, partLoop(part, crate.answer), { instruments: instrumentsFor(flips, DIG_INSTRUMENTS) })
  }
  function paint() {
    faders.forEach((fader, part) => {
      const have = crate.sides.includes(part), over = flips.includes(part)
      fader.setAttribute('aria-pressed', String(over))
      fader.classList.toggle('locked', !have)
      fader.children[1].textContent = PART_NAMES[part].split(' ').at(-1)
      fader.children[2].textContent = !have ? 'A only' : over ? B_SIDES[part].name.split(' ').slice(0, -1).join(' ') : 'A-side'
      fader.setAttribute('aria-label', have ? `${PART_NAMES[part]}, ${over ? 'B-side: ' + B_SIDES[part].name : 'A-side'}` : PART_NAMES[part] + ', A-side only')
    })
  }
  PART_NAMES.forEach((_, part) => play(part))
  paint()
  panel.say(crate.sides.length ? say.listen : say.none)
  const sampler = beatDesk(panel, desk, () => instrumentsFor(flips, DIG_INSTRUMENTS))
  sampler.entrance()
}

// -------------------------------------------------------------------- Bea ---

const FADERS = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, Digit5: 4, Digit6: 5 }

/** `stop.answer` is the horn line the player made up for Lonnie. */
export function openMix(stop, done) {
  const say = lines('mix')
  const mix = createMix()
  let landed = null
  let at = 0
  const point = stop?.point
  const panel = shown = digPanel({
    id: 'dig-mix', place: 'B-SIDE RECORDS · BEA', title: 'All six', done,
    onKey(event, down) {
      if (sampler.key(event, down)) return true
      const part = FADERS[event.code]
      if (part === undefined) return false
      if (down && !event.repeat) push(part)
      return true
    },
    onPad(name, down) {
      if (mix.done) return sampler.move(name, down)
      if (!down || mix.step === 'ready' || mix.step === 'party') return false
      if (name === 'left' || name === 'right') { at = (at + (name === 'left' ? 5 : 1)) % 6; faders[at].focus(); return true }
      return false
    },
    view: (aspect) => (point?.view ? lensAt(point.view, aspect) : null),
    update,
    onClose: () => { shown = null },
  })
  const desk = el('div', 'mixer', '<div class="mixer-faders"></div><div class="mixer-count"><i></i><i></i><i></i><i></i></div>')
  const faders = PART_NAMES.map((name, part) => panelButton({ html: `<i></i><b>${name.split(' ').at(-1)}</b><small>${name.split(' ').slice(0, -1).join(' ')}</small>`, label: name, pressed: false, onPress: () => push(part) }))
  desk.firstChild.append(...faders)
  panel.stage.append(desk)
  const sampler = beatDesk(panel, desk, () => DIG_INSTRUMENTS, {
    id: 'dig-take', label: 'Hear it at the club', primary: true,
    onPress: () => panel.answer({ mix: true, clean: landed.onTheOne, tries: 1 }),
  })
  const counts = [...desk.querySelectorAll('.mixer-count i')]
  // Everyone is playing from the start. A fader only decides who you hear, so they always come in together.
  PART_NAMES.forEach((_, part) => { setLoopPart(part, partLoop(part, stop?.answer)); setLoopLevel(part, 0) })
  panel.say(say.open)

  function paint() {
    faders.forEach((fader, part) => { fader.setAttribute('aria-pressed', String(mix.on[part])); setLoopLevel(part, mix.on[part] ? 1 : 0) })
  }
  function push(part) {
    if (mix.step === 'ready') return drop()
    const before = mix.step
    if (!toggleMix(mix, part, loopBeat())) return
    playSfx('ui', { rate: mix.on[part] ? 1.3 : 0.8, gain: 0.5 })
    paint()
    if (mix.step !== before) panel.say(say[mix.step])
  }
  function drop() {
    const result = dropMix(mix, loopBeat())
    if (!result) return
    landed = result
    paint()
    desk.classList.add('party')
    if (result.onTheOne) playSfx('crowd-cheer', { gain: 0.6 })
    panel.say(result.onTheOne ? say.one : result.off < 0 ? say.early : say.late)
    panel.buttons([])
  }
  function update() {
    const beat = loopBeat()
    if (mix.done) sampler.update(beat)
    counts.forEach((light, i) => light.classList.toggle('on', Math.floor(((beat % 4) + 4) % 4) === i))
    const event = stepMix(mix, beat)
    if (event === 'ready') {
      panel.say(say.ready)
      panel.buttons([{ id: 'mix-drop', label: 'Everybody back in', primary: true, onPress: drop }]) ['mix-drop'].focus()
    } else if (event === 'done') {
      panel.say(say.won)
      sampler.entrance()['dig-take'].focus({ preventScroll: true })
    }
  }
}
