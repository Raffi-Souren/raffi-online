/**
 * RAFFI WORLD — the Heights relay, with The Engineer: one dish on a hill over
 * a dark city, and somewhere in all that static, the song. There is nothing to
 * look at but how clean it sounds, so you steer by ear (or by the trace, which
 * says the same thing), and then you stay on it while it wanders.
 */
import { loopParts, setLoopLevel, startDrone } from '../engine/audio.js'
import { panelStick } from './panel.js'
import { HOLD_SECONDS, LOCK, carrierAt, createMast, hears, pushDish, stepMast } from './relays-core.js'
import { bandsOf, buildings, n, openRelay, sound, stars } from './relay-kit.js'

/** The patch of sky the dish can see, in drawing units. */
const sky = ({ w, h }) => {
  const low = h < 470
  const foot = h * (low ? 0.25 : 0.2), top = low ? 26 : 34
  return { x: 40, y: top, w: w - 80, h: h - foot - top - (low ? 6 : 24), foot, ring: low ? 40 : 58, scope: low ? 34 : 46 }
}
const place = (at, { x, y }) => ({ x: at.x + ((x + 1) / 2) * at.w, y: at.y + ((1 - y) / 2) * at.h })

const DISTRICTS = ['heights', 'bowl', 'downtown', 'strip', 'yards']

function paint(view) {
  const { w, h, dice: roll, relay } = view, at = sky(view)
  const line = h - at.foot * 0.42
  const near = buildings(roll, { x0: -10, x1: w + 10, base: n(h + 2), low: at.foot * 0.22, high: at.foot * 0.95, narrow: 20, wide: 52, cell: 7, lit: 0.5 })
  const far = buildings(roll, { x0: -10, x1: w + 10, base: n(line), low: 8, high: at.foot * 0.55, narrow: 10, wide: 30, cell: 6, lit: 0.4 })
  // The districts you already brought back are lit from the start. This hill is the last thing dark on its street.
  const back = DISTRICTS.map((id) => relay.relit.includes(id))
  const lit = (lights, fill) => lights.map((d, i) => (back[i] ? `<path d="${d}" fill="${fill}"/><path d="${d}" fill="${fill}" opacity=".3" transform="translate(0 1.5)"/>` : '')).join('') + bandsOf(lights.map((d, i) => (back[i] ? '' : d)), fill)
  // The river of stars nobody in this city has seen since the last one of these.
  let river = ''
  for (let i = 0; i < 190; i++) { const u = roll(), off = (roll() + roll() + roll() - 1.5) * h * 0.16; const x = u * (w + 80) - 40, y = h * 0.74 - u * h * 0.72 + off; river += `<circle cx="${n(x)}" cy="${n(y)}" r="${n(0.5 + roll() ** 4 * 1.5)}" opacity="${n(0.25 + roll() * 0.6)}"/>` }
  const tower = `<g transform="translate(${n(w * 0.86)} ${n(h)}) scale(${n(Math.max(0.62, Math.min(1.15, h / 640)) * 100) / 100})"><path d="M-46 0L-12-262M46 0L12-262M-40-44H40M-34-90H34M-28-136H28M-22-182H22M-16-226H16M-40-44L34-90M40-44L-34-90M-34-90L28-136M34-90L-28-136M-28-136L22-182M28-136L-22-182M-22-182L16-226M22-182L-16-226" stroke="#070b16" stroke-width="6" fill="none"/><path d="M-46 0L-12-262M46 0L12-262" stroke="#53688c" stroke-width="1.6" transform="translate(-2 0)"/><path d="M-3-262h6v-66h-6z" fill="#070b16"/><circle class="beacon" cy="-332" r="6"/>
    <g id="rm-dish" transform="translate(0 -276)"><path d="M-10 0q-34-26-28-70 20 44 66 60-14 16-38 10z" fill="#c9d4e6"/><path d="M-38-70q20 44 66 60" fill="none" stroke="#fff" stroke-width="3"/><path d="M-10-4l-22 -44M-10-4L-26-44" stroke="#8193b0" stroke-width="2"/><circle cx="-22" cy="-46" r="5" fill="#ffc457"/></g></g>`
  return `<svg viewBox="0 0 ${w} ${n(h)}" preserveAspectRatio="none" aria-hidden="true">
    <defs>
      <linearGradient id="rm-sky" x2="0" y2="1"><stop stop-color="#030613"/><stop offset=".6" stop-color="#0b1636"/><stop offset="1" stop-color="#23305c"/></linearGradient>
      <radialGradient id="rm-haze"><stop stop-color="#8fa4ff" stop-opacity=".26"/><stop offset="1" stop-color="#8fa4ff" stop-opacity="0"/></radialGradient>
      <radialGradient id="rm-gold"><stop stop-color="#ffd37a" stop-opacity=".75"/><stop offset=".5" stop-color="#ffb84d" stop-opacity=".2"/><stop offset="1" stop-color="#ffb84d" stop-opacity="0"/></radialGradient>
      <clipPath id="rm-scope"><circle r="${at.ring - 5}"/></clipPath>
    </defs>
    <rect width="${w}" height="${n(h)}" fill="url(#rm-sky)"/>
    <g transform="translate(${w / 2} ${n(h * 0.38)}) rotate(${n(-Math.atan2(h * 0.72, w) * 57.3)})"><ellipse rx="${n(Math.hypot(w, h) * 0.62)}" ry="${n(h * 0.13)}" fill="url(#rm-haze)"/><ellipse rx="${n(Math.hypot(w, h) * 0.5)}" ry="${n(h * 0.06)}" fill="url(#rm-haze)"/></g>
    ${stars(roll, 90, w, h * 0.8)}<g fill="#dfe6ff">${river}</g>
    <path d="${far.roofs}" fill="#101a3a"/>${lit(far.lights, '#e8b878')}<path d="${near.roofs}" fill="#060a18"/>${lit(near.lights, '#ffcf87')}
    <circle id="rm-glow" r="${at.ring * 3.2}" fill="url(#rm-gold)"/>
    <g id="rm-ring">
      <circle r="${at.ring}" fill="#050a18" fill-opacity=".55" stroke="#93a6d8" stroke-width="2"/>
      <g clip-path="url(#rm-scope)"><path id="rm-noise" fill="none" stroke="#a9b8dd" stroke-width="2.2"/><path id="rm-song" fill="none" stroke="#ffd37a" stroke-width="3.6" stroke-linejoin="round"/></g>
      <path d="M0-${at.ring + 13}v9M0 ${at.ring + 13}v-9M-${at.ring + 13} 0h9M${at.ring + 13} 0h-9" stroke="#dfe6ff" stroke-width="3" stroke-linecap="round"/>
      <circle id="rm-held" r="${at.ring}" fill="none" stroke="#ffd37a" stroke-width="7" stroke-linecap="round" transform="rotate(-90)" pathLength="100" stroke-dasharray="0 100"/>
    </g>
    ${tower}
  </svg><p class="rm-read" aria-hidden="true"></p>`
}

/** What comes out of the dish, drawn: grass for static, a clean wave for the song, teeth for someone else's. */
function trace(width, tall, at, seed, kind) {
  let d = ''
  for (let i = 0; i <= 44; i++) {
    const u = i / 44, x = -width + u * 2 * width
    const y = kind === 'song' ? Math.sin(u * 13 - at * 7) * 0.62 + Math.sin(u * 26 - at * 7) * 0.3
      : kind === 'other' ? ((u * 7 - at * 2.2) % 1 + 1) % 1 * 2 - 1
        : Math.sin(i * 127.1 + seed * 311.7) * Math.sin(i * 53.7 + seed * 91.3) * 1.5
    d += `${i ? 'L' : 'M'}${n(x)} ${n(y * tall)}`
  }
  return d
}

export function openMastRelay(stop, done) {
  const keys = { left: false, right: false, up: false, down: false }
  let drag = null, hiss = 0, tone = null, rival = null, near = '', told = 0
  openRelay(stop, done, {
    id: 'relay-mast', place: 'The Heights · with The Engineer', title: 'Find the song and stay on it', slow: true, music: 0,
    create: createMast, step: stepMast, paint,
    bind(relay) {
      relay.at = sky(relay.view)
      relay.parts = Object.fromEntries(['glow', 'ring', 'noise', 'song', 'held', 'dish'].map((id) => [id, relay.find('#rm-' + id)]))
      relay.parts.read = relay.find('.rm-read')
    },
    opened(relay) {
      relay.say('“Every station went off tonight but one. Turn the dish till the static thins out. When you hear it, stay with it. It drifts.”')
      relay.song = loopParts() || []
      // On a night with nothing back yet, the song is only its own chord.
      if (!relay.song.length) tone = startDrone([164.8, 246.9, 329.6, 415.3], { type: 'triangle', gain: 0.07, lpf: 1300 })
      if (relay.state.others.length) rival = startDrone([233.1, 349.2], { type: 'sawtooth', gain: 0.04, lpf: 1000 })
      const { stage } = relay
      const reach = (event) => { const box = stage.getBoundingClientRect(), { px } = relay.view, { at } = relay; return { x: (((event.clientX - box.left) * px - at.x) / at.w) * 2 - 1, y: 1 - (((event.clientY - box.top) * px - at.y) / at.h) * 2 } }
      stage.addEventListener('pointerdown', (event) => {
        if (event.button || !event.isPrimary) return
        event.preventDefault()
        stage.setPointerCapture?.(event.pointerId)
        const from = reach(event)
        // The dish goes with your finger from wherever it is, so nothing hides under it.
        drag = { off: { x: relay.state.aim.x - from.x, y: relay.state.aim.y - from.y }, to: { ...relay.state.aim } }
      })
      stage.addEventListener('pointermove', (event) => { if (drag) { const now = reach(event); drag.to = { x: now.x + drag.off.x, y: now.y + drag.off.y } } })
      for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) stage.addEventListener(type, () => { drag = null })
    },
    onKey(event, down) {
      const way = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down' }[event.code]
      if (!way) return false
      keys[way] = down
      return true
    },
    onPad(name, down) {
      if (!(name in keys)) return false
      keys[name] = down
      return true
    },
    steer(relay, dt) {
      let x = (keys.right ? 1 : 0) - (keys.left ? 1 : 0) + panelStick.x, y = (keys.up ? 1 : 0) - (keys.down ? 1 : 0) + panelStick.y
      if (drag) { x = (drag.to.x - relay.state.aim.x) * 9; y = (drag.to.y - relay.state.aim.y) * 9 }
      else {
        // A tap is a nudge, holding is a sweep.
        relay.sweep = x || y ? Math.min(1, (relay.sweep || 0.3) + dt * 1.5) : 0
        x *= relay.sweep; y *= relay.sweep
      }
      relay.act(pushDish, x, y)
    },
    heard(event, relay) {
      if (event.type === 'found') { sound('bell', { hz: [659.3], gain: 0.4 }); relay.say('“There. That’s it. Don’t let go of it.”') }
      else if (event.type === 'dropped') { sound('static', { gain: 1.3 }); relay.say(`“Lost it. It went ${event.way}. Go after it.”`) }
      else if (event.type === 'locked') sound('seat', { gain: 1.3 })
    },
    draw(relay, dt) {
      const { state, parts, at } = relay
      if (!parts.ring) return
      const over = state.phase === 'done', heard = over ? { song: 1, other: 0 } : hears(state)
      const spot = place(at, over ? carrierAt(state) : state.aim)
      parts.ring.setAttribute('transform', `translate(${n(spot.x)} ${n(spot.y)})`)
      // Finding it is by ear. Once you are nearly on it the sky warms where it is, so staying on it is a chase.
      const warm = place(at, carrierAt(state))
      parts.glow.setAttribute('transform', `translate(${n(warm.x)} ${n(warm.y)})`)
      parts.glow.setAttribute('opacity', Math.max(0, (heard.song - 0.2) * 1.25).toFixed(2))
      const seed = relay.still ? 1 : Math.floor(relay.time * 24), clear = heard.song ** 1.3
      const theirs = heard.other > heard.song && heard.other > 0.2
      parts.noise.setAttribute('d', trace(at.ring, at.scope * 0.72 * (1 - clear), relay.time, seed, theirs ? 'other' : 'noise'))
      parts.noise.classList.toggle('theirs', theirs)
      parts.song.setAttribute('d', trace(at.ring, at.scope * 0.85 * clear, relay.still ? 0 : relay.time, seed, 'song'))
      parts.held.setAttribute('stroke-dasharray', `${n(over ? 100 : (100 * state.held) / HOLD_SECONDS[state.level])} 100`)
      parts.held.setAttribute('opacity', over || state.held ? 1 : 0)
      parts.dish.setAttribute('transform', `translate(0 -276) rotate(${n(state.aim.x * 34 - state.aim.y * 16 + 8)})`)
      const word = over || heard.song >= LOCK ? 'Clear' : theirs ? 'Someone else' : heard.song > 0.42 ? 'Close' : heard.song > 0.12 ? 'Something' : 'Static'
      if (word !== near) { near = word; parts.read.textContent = word; relay.root.dataset.near = word }
      if (over) return
      told -= dt
      if (theirs && heard.other > 0.4 && told <= 0) { told = 9; relay.say('“That’s the taxi dispatcher. Loud, always was. It isn’t ours.”') }
      for (const part of relay.song || []) setLoopLevel(part, 0.04 + 0.96 * clear)
      tone?.level(clear); rival?.level(heard.other * (1 - clear))
      hiss -= dt
      if (hiss <= 0) { hiss = 0.062; if (clear < 0.97) sound('static', { gain: 0.32 * (1 - clear), rate: 0.7 + 0.5 * heard.song }) }
      if (!relay.still && Math.random() < dt * 3 * (1 - clear)) sound('crackle', { gain: 0.6 })
    },
    ended() { tone?.level(1); rival?.level(0) },
    closed() { tone?.stop(); rival?.stop() },
    end: { title: 'The Heights are back', say: '“Hear that? That’s been going round up here all night with nobody to hear it. Now everybody can.”' },
  })
}
