/**
 * RAFFI WORLD — the Strip relay, with Lena: her sound-truck generator against
 * the whole city's grid. It is beatmatching. The needle is the gap between two
 * machines, turning at exactly the rate they disagree: bring it to a crawl
 * with the pitch fader, then throw the breaker a hair before twelve.
 */
import { startDrone } from '../engine/audio.js'
import { closeBreaker, createSync, moveFader, pastTwelve, running, stepSync, syncHolds } from './relays-core.js'
import { bandsOf, buildings, n, openRelay, sound, stars } from './relay-kit.js'

const RAD = Math.PI / 180

/** Where the board puts things: beside each other on a wide stage, under each other on a tall one. */
function board({ w, h }) {
  if (h < 470) {
    const r = Math.min(150, (h - 104) * 0.42)
    return { wide: true, r, x: 46 + r + 14, y: 22 + r + 10, street: 0, top: 0, wave: { x: 2 * r + 116, y: 22 + r * 0.62, w: w - 2 * r - 146, h: r * 0.62 }, meter: { x: 2 * r + 116, y: 22 + r * 1.75 }, rail: { x: 60, w: w - 120, y: h - 44 } }
  }
  // From the fader up: the meters, the two waves, and whatever is left is the dial's, then the street's.
  const rail = { x: 72, w: w - 144, y: h - 54 }, tall = Math.min(44, h * 0.045)
  const meter = { x: 300, y: rail.y - 52, middle: true }, wave = { x: 60, y: meter.y - 36 - tall, w: w - 120, h: tall }
  const room = wave.y - tall - 12 - 14
  const r = Math.min(190, (room - 40) * 0.38), top = Math.max(0, room - 2 * r - 62)
  return { r, x: 300, y: top + 42 + r, street: top, top, wave, meter, rail }
}

/** Neon with nobody home, drawn as one bent tube each. */
const NEON = [
  ['#ff4d9d', 'M0-46L26 0H-26zM0 0V30M-16 30H16M-9-16H9'],
  ['#48e5ff', 'M-34 8Q0-42 34 8M-34 8L-42-8M-34 8L-18 10M-20-24a20 20 0 0 0 40 0'],
  ['#ffd23f', 'M0-34L10-10 36-9 15 7 23 32 0 17-23 32-15 7-36-9-10-10z'],
  ['#b98cff', 'M-34-22H34V14H-34zM-20 14V30M20 14V30M-20-8H-4M4-8H20'],
  ['#5dffa8', 'M-6 32Q-2 0 2-20M2-20Q-24-36-34-14M2-20Q-10-44-26-40M2-20Q22-46 34-26M2-20Q30-20 34 0'],
]

function paint(view) {
  const { w, h, dice: roll, relay } = view, at = board(view), { r } = at
  const hold = syncHolds(relay.state)
  const far = buildings(roll, { x0: -10, x1: w + 10, base: n(at.street + 2), low: 34, high: Math.max(60, at.street * 0.62), narrow: 34, wide: 78, cell: 9, lit: 0.36 })
  const arcAt = (deg, radius) => `${n(Math.sin(deg * RAD) * radius)} ${n(-Math.cos(deg * RAD) * radius)}`
  const ticks = Array.from({ length: 60 }, (_, i) => `M${arcAt(i * 6, r * (i % 5 ? 0.9 : 0.84))}L${arcAt(i * 6, r * 0.95)}`).join('')
  const screw = (x, y) => `<g transform="translate(${n(x)} ${n(y)})"><circle r="6" fill="#8d9b9c"/><path d="M-4-2L4 2" stroke="#25302f" stroke-width="2"/></g>`
  const lamp = (id, x, y) => `<g transform="translate(${n(x)} ${n(y)})"><circle r="21" fill="#182022" stroke="#93a6a6" stroke-width="4"/><circle r="15" fill="#3a2a1a"/><g id="${id}"><circle r="46" fill="url(#rs-glow)"/><circle r="15" fill="#fff1c4"/></g><path d="M-8-7q4-6 11-5" stroke="#fff" stroke-opacity=".5" stroke-width="2.4" fill="none"/></g>`
  const { rail, wave, meter } = at
  return `<svg viewBox="0 0 ${w} ${n(h)}" preserveAspectRatio="none" aria-hidden="true">
    <defs>
      <linearGradient id="rs-sky" x2="0" y2="1"><stop stop-color="#0a0b26"/><stop offset=".7" stop-color="#2a1746"/><stop offset="1" stop-color="#5a2452"/></linearGradient>
      <linearGradient id="rs-steel" x2=".25" y2="1"><stop stop-color="#48605f"/><stop offset=".5" stop-color="#334645"/><stop offset="1" stop-color="#1b2928"/></linearGradient>
      <radialGradient id="rs-face" cy=".38"><stop stop-color="#fbf3dc"/><stop offset=".75" stop-color="#e9dcb8"/><stop offset="1" stop-color="#b9a67c"/></radialGradient>
      <radialGradient id="rs-glow"><stop stop-color="#ffd888" stop-opacity=".85"/><stop offset="1" stop-color="#ffb347" stop-opacity="0"/></radialGradient>
      <linearGradient id="rs-glass" x2="1" y2="1"><stop stop-color="#fff" stop-opacity=".5"/><stop offset=".4" stop-color="#fff" stop-opacity=".04"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
      <linearGradient id="rs-cap" x2="0" y2="1"><stop stop-color="#f2f2ea"/><stop offset=".46" stop-color="#b8bcb4"/><stop offset=".5" stop-color="#4b5450"/><stop offset="1" stop-color="#8d948d"/></linearGradient>
    </defs>
    ${at.street ? `<rect width="${w}" height="${n(at.street + 6)}" fill="url(#rs-sky)"/>${stars(roll, 70, w, at.street * 0.8)}
      <path d="${far.roofs}" fill="#150d2b"/>${bandsOf(far.lights, '#ffcf87')}
      ${NEON.map(([color, d], i) => `<g transform="translate(${n(w * (0.1 + 0.2 * i))} ${n(at.street - 44 - (i % 2) * 26)}) scale(${n(Math.min(1.05, at.street / 190) * 10) / 10})" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${d}" stroke="#4d3f63" stroke-width="5"/><g class="band" style="--i:${i}"><path d="${d}" stroke="${color}" stroke-opacity=".35" stroke-width="15"/><path d="${d}" stroke="${color}" stroke-width="5.5"/><path d="${d}" stroke="#fff" stroke-opacity=".8" stroke-width="1.8"/></g></g>`).join('')}` : ''}
    <rect y="${n(at.top)}" width="${w}" height="${n(h - at.top)}" fill="url(#rs-steel)"/><path d="M0 ${n(at.top + 1.5)}H${w}" stroke="#a9c0bd" stroke-width="3" stroke-opacity=".7"/>
    ${screw(20, at.top + 22)}${screw(w - 20, at.top + 22)}${screw(20, h - 18)}${screw(w - 20, h - 18)}
    ${lamp('rs-lamp0', at.wide ? 34 : at.x - r - 46, at.y - (at.wide ? r - 6 : r * 0.55))}${lamp('rs-lamp1', at.wide ? 34 : at.x + r + 46, at.y + (at.wide ? r - 10 : -r * 0.55))}
    <g transform="translate(${n(at.x)} ${n(at.y)})">
      <circle r="${n(r + 15)}" fill="#0e1716"/><circle r="${n(r + 12)}" fill="none" stroke="#c8b27a" stroke-width="7"/><circle r="${n(r + 15)}" fill="none" stroke="#5b4a26" stroke-width="2"/>
      <circle r="${n(r)}" fill="url(#rs-face)"/>
      <path id="rs-hold" d="M0 0L${arcAt(-hold.arc, r * 0.8)}A${n(r * 0.8)} ${n(r * 0.8)} 0 0 1 ${arcAt(hold.arc, r * 0.8)}Z" fill="#2f9e6a" opacity=".32"/>
      <path d="${ticks}" stroke="#2a2518" stroke-width="2.6"/>
      <path d="M0 ${n(-r * 0.97)}l-9-13h18z" fill="#d23a2a"/>
      <g font-family="Tahoma, Verdana, sans-serif" font-weight="700" fill="#2a2518" text-anchor="middle"><text y="${n(-r * 0.62)}" font-size="${n(r * 0.17)}">12</text>
        <g font-size="${n(Math.max(14, r * 0.105))}"><text x="${n(-r * 0.36)}" y="${n(r * 0.36)}">SLOW</text><text x="${n(r * 0.36)}" y="${n(r * 0.36)}">FAST</text></g></g>
      <path d="${[-1, 1].map((side) => { const a = 180 - side * 72, b = 180 - side * 28, q = r * 0.7; return `M${arcAt(b, q)}A${n(q)} ${n(q)} 0 0 ${side < 0 ? 1 : 0} ${arcAt(a, q)}M${arcAt(a + side * 9, q * 0.92)}L${arcAt(a, q)}L${arcAt(a + side * 9, q * 1.09)}` }).join('')}" fill="none" stroke="#2a2518" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>
      <g id="rs-trail" fill="#d23a2a"></g>
      <g id="rs-needle"><path d="M-7 ${n(r * 0.22)}L-2.6 ${n(-r * 0.86)}h5.2L7 ${n(r * 0.22)}Z" fill="#171a1a"/><path d="M-3.4 ${n(-r * 0.6)}L-2.6 ${n(-r * 0.86)}h5.2l.8 ${n(r * 0.26)}z" fill="#d23a2a"/></g>
      <circle r="${n(r * 0.085)}" fill="#c8b27a" stroke="#5b4a26" stroke-width="2"/>
      <path d="M${arcAt(-62, r * 0.93)}A${n(r * 0.93)} ${n(r * 0.93)} 0 0 1 ${arcAt(20, r * 0.93)}Q0 ${n(-r * 0.4)} ${arcAt(-62, r * 0.93)}Z" fill="url(#rs-glass)"/>
    </g>
    <g transform="translate(${n(wave.x)} ${n(wave.y)})">
      <rect x="-10" y="${n(-wave.h - 12)}" width="${n(wave.w + 20)}" height="${n(2 * wave.h + 24)}" rx="9" fill="#07120f" stroke="#7f938f" stroke-width="3"/>
      <path d="M0 0H${n(wave.w)}" stroke="#2c4a42" stroke-width="1.4"/>
      <g fill="none" stroke-width="4" stroke-linejoin="round" class="rs-waves"><path id="rs-city" stroke="#ffc457"/><path id="rs-mine" stroke="#4fe3ff"/></g>
    </g>
    <g transform="translate(${n(meter.x)} ${n(meter.y)})" font-family="ui-monospace, Menlo, Consolas, monospace" font-weight="700" ${meter.middle ? 'text-anchor="middle"' : ''}>
      <text font-size="19" fill="#ffc457" ${meter.middle ? 'x="-120"' : ''}>CITY 60.0</text><text id="rs-hz" font-size="19" fill="#4fe3ff" ${meter.middle ? 'x="120"' : 'y="28"'}></text>
    </g>
    <g transform="translate(${rail.x} ${n(rail.y)})">
      <path d="M0 0H${rail.w}" stroke="#0a1110" stroke-width="13" stroke-linecap="round"/><path d="M0 1.5H${rail.w}" stroke="#5d7572" stroke-width="2.4" stroke-linecap="round"/>
      <path d="${Array.from({ length: 21 }, (_, i) => `M${n((rail.w * i) / 20)} -${i % 5 ? 16 : 22}v-7`).join('')}" stroke="#a9c0bd" stroke-width="2.4"/>
      <g id="rs-knob"><rect x="-19" y="-28" width="38" height="56" rx="6" fill="#0008" transform="translate(3 5)"/><rect x="-19" y="-28" width="38" height="56" rx="6" fill="url(#rs-cap)" stroke="#1b2322" stroke-width="2.4"/><path d="M-19 0h38" stroke="#4fe3ff" stroke-width="4"/></g>
    </g>
  </svg><div id="rs-fader" role="slider" tabindex="0" aria-label="Pitch" aria-valuemin="0" aria-valuemax="100"></div>`
}

/** Two machines drawn against each other: the same wave when they agree. */
function wavePath(shift, width, height, scroll) {
  let d = ''
  for (let i = 0; i <= 60; i++) d += `${i ? 'L' : 'M'}${n((width * i) / 60)} ${n(-height * Math.sin(i * 0.42 - scroll + shift))}`
  return d
}

export function openSyncRelay(stop, done) {
  let city = null, mine = null, side = 0, drag = null, kick = 0
  const keys = { left: false, right: false }
  const shut = (relay) => {
    if (relay.state.phase !== 'run') return
    sound('winch', { gain: 2, rate: 0.8 })
    relay.act(closeBreaker)
  }
  openRelay(stop, done, {
    id: 'relay-sync', place: 'The Strip · with Lena', title: 'Bring it in on twelve', slow: true,
    create: createSync, step: stepSync, paint,
    buttons: (relay) => [{ id: 'relay-close', label: 'Throw the breaker', primary: true, onPress: () => shut(relay) }],
    bind(relay) {
      relay.at = board(relay.view)
      relay.parts = Object.fromEntries(['needle', 'trail', 'lamp0', 'lamp1', 'city', 'mine', 'hz', 'knob', 'hold'].map((id) => [id, relay.find('#rs-' + id)]))
      relay.parts.fader = relay.find('#rs-fader')
      const { rail } = relay.at, { px } = relay.view
      Object.assign(relay.parts.fader.style, { left: n((rail.x - 24) / px) + 'px', width: n((rail.w + 48) / px) + 'px', top: n((rail.y - 34) / px) + 'px', height: n(68 / px) + 'px' })
    },
    opened(relay) {
      relay.say('“It’s beatmatching. That needle is the gap between my generator and the city. Slow it to a crawl, then drop it in just before twelve.”')
      city = startDrone([110, 220], { type: 'triangle', gain: 0.03, lpf: 700, pan: -0.4 })
      mine = startDrone([110, 220, 330], { type: 'triangle', gain: 0.05, lpf: 900, pan: 0.4 })
      const { stage } = relay
      stage.addEventListener('pointerdown', (event) => {
        if (event.button || !event.isPrimary) return
        event.preventDefault()
        stage.setPointerCapture?.(event.pointerId)
        const box = stage.getBoundingClientRect(), { rail } = relay.at, { px } = relay.view
        const x = (event.clientX - box.left) * px, y = (event.clientY - box.top) * px
        // On the rail the knob comes to your finger. Anywhere else it moves with it.
        if (Math.abs(y - rail.y) < 40) relay.act(moveFader, (x - rail.x) / rail.w)
        drag = { x, from: relay.state.fader }
      })
      stage.addEventListener('pointermove', (event) => {
        if (!drag) return
        const x = (event.clientX - stage.getBoundingClientRect().left) * relay.view.px
        relay.act(moveFader, drag.from + (x - drag.x) / relay.at.rail.w)
      })
      for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) stage.addEventListener(type, () => { drag = null })
    },
    onKey(event, down, relay) {
      const way = { ArrowLeft: 'left', KeyA: 'left', ArrowDown: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'right' }[event.code]
      if (way) { keys[way] = down; return true }
      if (!['Space', 'Enter', 'NumpadEnter'].includes(event.code) || document.activeElement?.closest?.('#relay-slow, #relay-sync-exit')) return false
      if (down && !event.repeat) shut(relay)
      return true
    },
    onPad(name, down, relay) {
      if (name === 'left' || name === 'right') { keys[name] = down; return true }
      if (name !== 'action') return false
      if (down) shut(relay)
      return true
    },
    steer(relay, dt) {
      const way = (keys.right ? 1 : 0) - (keys.left ? 1 : 0)
      // A tap is a nudge, holding is a sweep.
      relay.sweep = way ? Math.min(1, (relay.sweep || 0.12) + dt * 1.1) : 0
      if (way) relay.act(moveFader, relay.state.fader + way * relay.sweep * 0.42 * dt)
    },
    heard(event, relay) {
      if (event.type === 'joined') {
        relay.found = event
        sound('seat', { gain: 1.6, rate: 0.7 })
      } else if (event.type === 'thrown-out') {
        kick = 1
        sound('bang'); sound('spark')
        relay.say(event.why === 'fast' ? '“Too fast. The city threw you straight off. Pull the pitch down till that needle crawls.”'
          : event.why === 'slow' ? '“Too slow, you’re dragging. Push the pitch up a little.”'
            : `“You dropped it at ${event.clock}. Wait for twelve. It’s the one, same as any record.”`)
      }
    },
    draw(relay, dt) {
      const { state, parts, at } = relay
      if (!parts.needle) return
      const off = pastTwelve(state), over = state.phase === 'done', turn = over ? 0 : state.turn - Math.floor(state.turn)
      kick = Math.max(0, kick - dt * 2.4)
      parts.needle.setAttribute('transform', `rotate(${n(turn * 360 + (relay.still ? 0 : kick * 9 * Math.sin(relay.time * 70)))})`)
      // Every time it comes round, the two hums have met.
      const now = Math.sign(off)
      if (!over && side && now !== side && Math.abs(off) < 60) sound('bell', { hz: [state.slip > 0 ? 659.3 : 523.3], gain: 0.2 })
      side = now
      const apart = over ? 0 : Math.abs(Math.sin(turn * Math.PI))
      for (const lamp of [parts.lamp0, parts.lamp1]) lamp.setAttribute('opacity', n(apart * 0.96 + 0.02))
      const { wave } = at, scroll = relay.still ? 0 : relay.time * 3.2
      parts.city.setAttribute('d', wavePath(0, wave.w, wave.h * 0.86, scroll))
      parts.mine.setAttribute('d', wavePath(turn * Math.PI * 2, wave.w, wave.h * 0.86, scroll))
      const slow = Math.abs(state.slip) <= syncHolds(state).slip
      parts.hold.setAttribute('opacity', over ? 0.8 : slow ? 0.55 : 0.2)
      const hz = `YOU ${(over ? 60 : running(state)).toFixed(1)}`
      if (parts.hz.textContent !== hz) parts.hz.textContent = hz
      parts.knob.setAttribute('transform', `translate(${n(state.fader * at.rail.w)} 0)`)
      const read = Math.round(state.fader * 100), said = slow ? 'Crawling' : state.slip > 0 ? 'Too fast' : 'Too slow'
      if (parts.fader.getAttribute('aria-valuenow') !== String(read)) parts.fader.setAttribute('aria-valuenow', read)
      if (parts.fader.getAttribute('aria-valuetext') !== said) parts.fader.setAttribute('aria-valuetext', said)
      relay.root.dataset.phase = state.phase
      mine?.level(over ? 0 : 0.25 + 0.75 * (1 - apart))
      mine?.bend(state.slip * 24)
    },
    ended(relay) {
      city?.level(0); mine?.level(0)
      if (relay.found?.pushed) relay.say('“It held. You came in slow, so the city had to drag you. Look, though. Look at it.”')
    },
    closed() { city?.stop(); mine?.stop() },
    end: { title: 'The Strip is back', say: '“In on the one. Nobody even heard the join. Every sign on this street, all at once.”' },
  })
}
