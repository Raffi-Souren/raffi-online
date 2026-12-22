/**
 * RAFFI WORLD — what the five relay panels share: a stage painted to the shape
 * of the screen it is on, a 60 Hz clock, their own sounds, a slower option, and
 * the moment the switch goes over. Their rules are in relays-core.js.
 *
 * A relay answers `done({ quality: 'clean' | 'steady' })` once the switch has
 * gone over, or `done(null)` when the player steps away.
 */
import { hashSeed, state } from '../engine/state.js'
import { cam } from '../engine/camera.js'
import { hitLoop, loopParts, setLoopLevel } from '../engine/audio.js'
import { createFixedClock } from '../engine/fixed-step.js'
import { openPanel } from './panel.js'
import { dice, relayQuality } from './relays-core.js'

/** Heavy electrical work: contacts, sparks, steel, wind and water, a ball, a radio between stations. */
const SOUNDS = {
  switch: { layers: [
    { type: 'sine', hz: 44, pitchEnv: 3.4, decay: 0.75, gain: 2.2 }, { type: 'sine', hz: 88, pitchEnv: 2, decay: 0.3, gain: 1.2 },
    { type: 'noise', bpf: 520, q: 0.7, decay: 0.16, gain: 1.8 }, { type: 'noise', hpf: 3600, decay: 0.05, gain: 0.9 },
    { type: 'triangle', hz: 233, pitchEnv: 1.3, decay: 0.55, gain: 0.55, delay: 0.012 }, { type: 'noise', bpf: 900, q: 1.6, decay: 0.09, gain: 0.8, delay: 0.09 },
  ] },
  seat: { layers: [{ type: 'sine', hz: 74, pitchEnv: 2.3, decay: 0.2, gain: 1.4 }, { type: 'noise', bpf: 1500, q: 1, decay: 0.05, gain: 0.9 }, { type: 'triangle', hz: 392, pitchEnv: 1.2, decay: 0.12, gain: 0.35, delay: 0.01 }] },
  spark: { layers: [{ type: 'noise', hpf: 4200, decay: 0.05, gain: 0.8 }, { type: 'noise', bpf: 2600, q: 3, decay: 0.11, gain: 0.7, delay: 0.03 }, { type: 'noise', hpf: 5200, decay: 0.04, gain: 0.5, delay: 0.1 }] },
  bang: { layers: [{ type: 'sine', hz: 50, pitchEnv: 3, decay: 0.45, gain: 1.7 }, { type: 'noise', lpf: 1400, decay: 0.28, gain: 1.3 }, { type: 'sawtooth', hz: 98, slideTo: 46, decay: 0.3, lpf: 900, gain: 0.7 }] },
  steel: { layers: [{ type: 'triangle', hz: 174, pitchEnv: 1.15, decay: 0.7, gain: 0.7 }, { type: 'triangle', hz: 467, decay: 0.4, gain: 0.3 }, { type: 'noise', bpf: 1100, q: 1.2, decay: 0.1, gain: 0.9 }] },
  winch: { layers: [{ type: 'noise', bpf: 760, q: 5, decay: 0.05, gain: 0.32 }, { type: 'square', hz: 62, decay: 0.05, lpf: 420, gain: 0.3 }] },
  gust: { type: 'noise', bpf: 420, q: 1.1, decay: 1.5, gain: 0.5 },
  kick: { layers: [{ type: 'sine', hz: 82, pitchEnv: 2.6, decay: 0.12, gain: 1.6 }, { type: 'noise', bpf: 950, q: 0.8, decay: 0.05, gain: 0.8 }] },
  bounce: { layers: [{ type: 'sine', hz: 120, pitchEnv: 1.7, decay: 0.1, gain: 0.8 }, { type: 'noise', bpf: 1300, q: 1, decay: 0.03, gain: 0.3 }] },
  static: { type: 'noise', hpf: 2400, decay: 0.09, gain: 0.7 },
  crackle: { type: 'noise', bpf: 3400, q: 4, decay: 0.02, gain: 0.9 },
  tick: { layers: [{ type: 'noise', bpf: 3000, q: 4, decay: 0.02, gain: 0.5 }, { type: 'sine', hz: 1500, decay: 0.02, gain: 0.2 }] },
  bell: { layers: [{ type: 'sine', decay: 1.4, gain: 0.9 }, { type: 'triangle', decay: 0.5, gain: 0.3 }] },
  swell: { type: 'sawtooth', lpf: 700, q: 0.8, decay: 2.6, gain: 0.55 },
}

export function sound(part, { hz = [null], gain = 1, rate = 1, bright = 1 } = {}) { hitLoop({ part, hz, gain, rate, bright }, SOUNDS) }

/** Which districts already have their lights, by name, from the job itself. */
export function relitDistricts({ run, stage }) {
  const points = (stage === 'collect' ? run?.collect : run?.route)?.points || []
  return (run?.completedPointIndexes || []).map((index) => points[index]?.relay).filter(Boolean)
}

/** Asked for once, the slower way stays on for the rest of the night. */
let slowly = null

/** A detached snapshot for the campaign smoke. All actions still go through the panel. */
let active = null
export const relaySnapshot = () => active && structuredClone(active.state)

/**
 * Opens one relay. `spec`: { id, place, title, create(level, seed), step(state), paint(view) → svg,
 * bind(relay), draw(relay, dt), heard(event, relay), onKey, onPad, slow, buttons(relay), end: { title, say }, music }.
 * `paint` is called again whenever the stage changes shape; `bind` finds its moving parts.
 */
export function openRelay(stop, done, spec) {
  const level = Math.min(4, stop?.run?.completedPointIndexes?.length || 0)
  // Returning to a panel on the same night must give the same puzzle, including on replay.
  const source = stop?.seed ?? `${state.seed}:${spec.id}:${level}`
  const seed = typeof source === 'string' ? hashSeed(source) : source
  slowly ??= cam.reducedMotion
  const clock = createFixedClock()
  // The song the city has so far steps back while you work, and comes forward after.
  const song = loopParts() || []
  for (const part of song) setLoopLevel(part, spec.music ?? 0.3)
  let ending = 0, noticed = null, answer = null

  const relay = {
    level, stop, relit: relitDistricts(stop || {}), still: cam.reducedMotion, time: 0, parts: {}, view: null,
    state: { ...spec.create(level, seed), gentle: slowly },
    /** Runs a verb on the state and hears what it did. */
    act(verb, ...rest) { if (!ending) { relay.state = verb(relay.state, ...rest); notice() } },
    say(text) { panel.say(text) },
    title(text) { panel.title(text) },
    find: (selector) => panel.stage.querySelector(selector),
    all: (selector) => [...panel.stage.querySelectorAll(selector)],
    stage: null, root: null,
  }

  const panel = openPanel({
    id: spec.id, place: spec.place, title: spec.title,
    onExit: () => finish(ending ? answer : null),
    onKey(event, down) {
      if (ending) {
        if (down && !event.repeat && (event.code === 'Space' || event.key === 'Enter') && ending < END - 0.5) { finish(answer); return true }
        return event.key !== 'Escape' && event.key !== 'Tab'
      }
      return spec.onKey?.(event, down, relay)
    },
    onPad(name, down) {
      if (ending) { if (down && name === 'action' && ending < END - 0.5) finish(answer); return true }
      return spec.onPad?.(name, down, relay)
    },
    update,
    onClose() {
      active = null
      shape.disconnect()
      for (const part of song) setLoopLevel(part, 1)
      spec.closed?.(relay)
    },
  })
  active = relay
  relay.stage = panel.stage
  relay.root = panel.root
  panel.root.classList.add('relay')
  panel.root.classList.toggle('still', relay.still)
  panel.root.dataset.level = level

  function repaint() {
    const width = panel.stage.clientWidth, height = panel.stage.clientHeight
    if (!width || !height || (relay.view && Math.abs(relay.view.width - width) < 1 && Math.abs(relay.view.height - height) < 1)) return
    const held = panel.stage.contains(document.activeElement) ? document.activeElement.id : null
    // Drawings are 600 units wide and as tall as the stage; `px` is how many units make one pixel.
    relay.view = { width, height, w: 600, h: (600 * height) / width, px: 600 / width, dice: dice(level * 7 + 3), relay }
    panel.stage.innerHTML = spec.paint(relay.view)
    spec.bind?.(relay)
    if (held) document.getElementById(held)?.focus({ preventScroll: true })
    spec.draw?.(relay, 0)
  }
  function slower() {
    slowly = !slowly
    relay.state = { ...relay.state, gentle: slowly }
    controls()
  }
  function controls() {
    relay.buttons = panel.buttons([
      ...(spec.slow ? [{ id: 'relay-slow', label: 'Take it slow', pressed: slowly, onPress: slower }] : []),
      ...(spec.buttons?.(relay) || []),
    ])
  }
  function notice() {
    const { event } = relay.state
    if (!event || event === noticed) return
    noticed = event
    spec.heard?.(event, relay)
  }
  function update(dt) {
    relay.time += dt
    if (ending) {
      ending -= dt
      spec.draw?.(relay, dt)
      if (ending <= 0) finish(answer)
      return
    }
    spec.steer?.(relay, dt)
    clock.advance(dt, () => {
      relay.state = spec.step(relay.state)
      notice()
      if (relay.state.phase === 'done') return false
    })
    if (relay.state.phase === 'done') throwSwitch()
    spec.draw?.(relay, dt)
  }
  function throwSwitch() {
    ending = END
    answer = { quality: relayQuality(relay.state) }
    panel.root.classList.add('thrown')
    panel.root.dataset.quality = answer.quality
    panel.title(spec.end.title)
    panel.say(spec.end.say)
    sound('switch', { gain: 1.4 })
    sound('spark', { gain: 0.9 })
    // One street after another takes the load, each with its own contactor, and the hum comes up under them.
    for (let i = 0; i < BANDS; i++) setTimeout(() => ending && sound('seat', { rate: 0.7 + i * 0.09, gain: 1.1 - i * 0.12 }), (BAND_START + i * BAND_STEP) * 1000)
    for (const [i, hz] of [82.4, 123.5, 164.8, 246.9].entries()) setTimeout(() => ending && sound('swell', { hz: [hz], gain: 0.8 - i * 0.12 }), 160 + i * 90)
    if (answer.quality === 'clean') for (const [i, hz] of [659.3, 784, 987.8, 1318.5].entries()) setTimeout(() => ending && sound('bell', { hz: [hz], gain: 0.55 }), 620 + i * 95)
    panel.buttons([{ id: 'relay-on', label: 'Keep moving', primary: true, onPress: () => { if (ending < END - 0.35) finish(answer) } }])
    spec.ended?.(relay)
  }
  function finish(result) {
    panel.close()
    done(result)
  }

  const shape = new ResizeObserver(repaint)
  repaint()
  controls()
  shape.observe(panel.stage)
  spec.opened?.(relay)
  return relay
}
const END = 2.6
/** Streets come back in this many goes. relays.css has the same timing. */
const BANDS = 5, BAND_START = 0.26, BAND_STEP = 0.15

// -------------------------------------------------------------- paint ---

export const n = (value) => Math.round(value * 10) / 10

/**
 * A row of buildings from x0 to x1 standing on `base`: { roofs, lights }, one
 * path each for the silhouettes, and `bands` paths of lit windows, so a street
 * can come back a stretch at a time.
 */
export function buildings(roll, { x0, x1, base, low, high, narrow = 26, wide = 64, bands = 5, lit = 0.42, cell = 9 }) {
  let roofs = ''
  const lights = Array.from({ length: bands }, () => '')
  for (let x = x0; x < x1;) {
    const width = narrow + roll() * (wide - narrow), tall = low + (high - low) * roll() ** 1.4
    const top = base - tall
    const step = roll()
    // Setbacks, a water tank, a mast: roofs nobody drew with a ruler.
    if (step < 0.3) roofs += `M${n(x)} ${base}V${n(top + tall * 0.24)}h${n(width * 0.18)}V${n(top)}h${n(width * 0.62)}V${n(top + tall * 0.16)}h${n(width * 0.2)}V${base}Z`
    else if (step < 0.5) roofs += `M${n(x)} ${base}V${n(top)}h${n(width * 0.3)}v-5h-3v-11l7-6 7 6v11h-3v5h${n(width * 0.7 - 8)}V${base}Z`
    else if (step < 0.6) roofs += `M${n(x)} ${base}V${n(top)}h${n(width * 0.5)}v${n(-tall * 0.22 - 6)}h2v${n(tall * 0.22 + 6)}h${n(width * 0.5 - 2)}V${base}Z`
    else roofs += `M${n(x)} ${base}V${n(top)}h${n(width)}V${base}Z`
    const band = Math.min(bands - 1, Math.floor(((x + width / 2 - x0) / (x1 - x0)) * bands))
    for (let y = top + tall * 0.26 + 4; y < base - cell; y += cell * 1.25) for (let u = x + 5; u < x + width - 6; u += cell) if (roll() < lit) lights[band] += `M${n(u)} ${n(y)}h${n(cell * 0.45)}v${n(cell * 0.6)}h${n(-cell * 0.45)}z`
    x += width + (roll() < 0.2 ? roll() * 8 : 0)
  }
  return { roofs, lights }
}

/** The windows of a street, dark until the switch goes over (relays.css). */
export const bandsOf = (lights, fill = '#ffd591') => lights.map((d, i) => `<path class="band" style="--i:${i % BANDS}" d="${d}" fill="${fill}"/>`).join('')

/** Stars, thinning out towards `down`. */
export function stars(roll, count, w, down) {
  let out = ''
  for (let i = 0; i < count; i++) {
    const y = roll() ** 1.5 * down, r = 0.6 + roll() ** 3 * 1.3
    out += `<circle cx="${n(roll() * w)}" cy="${n(y)}" r="${n(r)}" opacity="${n(0.25 + 0.7 * roll() * (1 - y / down))}"/>`
  }
  return `<g fill="#fff">${out}</g>`
}
