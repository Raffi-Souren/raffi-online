/**
 * RAFFI WORLD — the Bowl relay, with Tasha: the floodlight breakers are up a
 * pole nobody is climbing in this wind, and there is a ball. Drag to aim, let
 * go to kick, and lean on it while it flies.
 */
import { panelStick } from './panel.js'
import { KICK, aimKick, arc, ballAt, catchOf, createKick, flightOf, handleAt, leanKick, stepKick, strike } from './relays-core.js'
import { bandsOf, buildings, n, openRelay, sound, stars } from './relay-kit.js'

/** The eye: a metre up, a few steps behind the ball. `m` is one metre at the pole, in drawing units. */
const EYE = { up: 1, back: 4.2 }
const lens = ({ w, h }) => {
  const m = Math.min(92, h / 9.5)
  return { m, x: w / 2, y: h - m * 3.35, focal: m * (KICK.far + EYE.back) }
}
const spot = (at, { x, y, z }) => { const k = at.focal / (z + EYE.back); return { x: at.x + x * k, y: at.y - (y - EYE.up) * k, k } }

const TASHA = `<ellipse cy="2" rx="24" ry="4" fill="#000" opacity=".35"/><path d="M-24-4h42l5-4" stroke="#ff7a59" stroke-width="4" stroke-linecap="round" fill="none"/><circle cx="-14" r="3.4" fill="#f4ecd8"/><circle cx="10" r="3.4" fill="#f4ecd8"/>
  <path d="M-10-6l3-24h14l4 24h-7L0-22-4-6z" fill="#2b3f73"/><path d="M-10-28q-3-24 4-28H6q7 5 4 28z" fill="#ffcc4d"/><path d="M8-52l17-15" stroke="#6d4330" stroke-width="5.4" stroke-linecap="round"/><path d="M-9-52l-8 18" stroke="#6d4330" stroke-width="5.4" stroke-linecap="round"/>
  <circle cy="-64" r="8" fill="#6d4330"/><path d="M-9-65q0-11 9-11t9 11q3 9 0 14-2-9-9-9t-9 9q-3-5 0-14z" fill="#17131c"/><path d="M-9-67h18v4H-9z" fill="#e84f8a"/>`

function paint(view) {
  const { w, h, dice: roll, relay } = view, at = lens(view), { m } = at
  const ground = spot(at, { x: 0, y: 0, z: KICK.far }).y
  const horizon = Math.min(ground - m * 0.35, at.y + m * 0.1)
  const far = buildings(roll, { x0: -10, x1: w + 10, base: n(horizon + 2), low: 14, high: Math.min(96, horizon * 0.26), narrow: 22, wide: 58, cell: 7.5 })
  const top = spot(at, { x: 0, y: 5.95, z: KICK.far }).y
  const flood = (x, k, i) => `<g transform="translate(${n(x)} ${n(ground)}) scale(${k})"><path d="M-3 0L-2-236h4L3 0z" fill="#26364a"/><path d="M-34-262h68v28h-68z" fill="#1a2636" stroke="#3b4f68" stroke-width="2"/>${[-22, 0, 22].map((u) => `<circle cx="${u}" cy="-248" r="8.6" fill="#33475f"/>`).join('')}
    <g class="band" style="--i:${i}"><path d="M-34-234L-190 30H190L34-234z" fill="url(#rk-beam)"/>${[-22, 0, 22].map((u) => `<circle cx="${u}" cy="-248" r="9" fill="#fffbe2"/><circle cx="${u}" cy="-248" r="24" fill="url(#rk-lamp)"/>`).join('')}</g></g>`
  // The far wall of the bowl, its coping, and the lines four winters of wheels have drawn on it.
  const lip = ground + m * 0.2
  const handles = relay.state.handles
  return `<svg viewBox="0 0 ${w} ${n(h)}" preserveAspectRatio="none" aria-hidden="true">
    <defs>
      <linearGradient id="rk-sky" x2="0" y2="1"><stop stop-color="#071026"/><stop offset=".62" stop-color="#1a2a55"/><stop offset="1" stop-color="#5c4a78"/></linearGradient>
      <linearGradient id="rk-wall" x2="0" y2="1"><stop stop-color="#7d8ba6"/><stop offset=".25" stop-color="#53617e"/><stop offset=".7" stop-color="#36425d"/><stop offset="1" stop-color="#4b5876"/></linearGradient>
      <linearGradient id="rk-wood" x2="1"><stop stop-color="#7b5638"/><stop offset=".4" stop-color="#5c3d27"/><stop offset="1" stop-color="#33211a"/></linearGradient>
      <linearGradient id="rk-beam" x2="0" y2="1"><stop stop-color="#fff6cf" stop-opacity=".5"/><stop offset="1" stop-color="#fff6cf" stop-opacity="0"/></linearGradient>
      <radialGradient id="rk-lamp"><stop stop-color="#fff8d8" stop-opacity=".9"/><stop offset="1" stop-color="#ffe9a3" stop-opacity="0"/></radialGradient>
      <radialGradient id="rk-leather" cx=".36" cy=".3"><stop stop-color="#fff"/><stop offset=".55" stop-color="#f3ede0"/><stop offset="1" stop-color="#a49a98"/></radialGradient>
    </defs>
    <rect width="${w}" height="${n(horizon + 4)}" fill="url(#rk-sky)"/>${stars(roll, 110, w, horizon * 0.86)}
    <path d="${far.roofs}" fill="#141f3d"/>${bandsOf(far.lights)}
    <rect y="${n(horizon)}" width="${w}" height="${n(h - horizon)}" fill="#26344f"/>
    ${flood(w * 0.12, n((m / 92) * 10) / 10 || 0.1, 1)}${flood(w * 0.88, n((m / 92) * 10) / 10 || 0.1, 3)}
    <path d="M${n(-w * 0.2)} ${n(lip + m * 0.5)}Q${w / 2} ${n(lip - m * 0.42)} ${n(w * 1.2)} ${n(lip + m * 0.5)}V${n(h)}H${n(-w * 0.2)}Z" fill="url(#rk-wall)"/>
    <path d="M${n(-w * 0.2)} ${n(lip + m * 0.5)}Q${w / 2} ${n(lip - m * 0.42)} ${n(w * 1.2)} ${n(lip + m * 0.5)}" fill="none" stroke="#dfe7f2" stroke-width="5"/>
    <g fill="none" stroke="#1d2740" stroke-opacity=".5" stroke-width="2.6"><path d="M${n(w * 0.06)} ${n(lip + m * 0.9)}Q${n(w * 0.32)} ${n(lip + m * 0.32)} ${n(w * 0.52)} ${n(lip + m * 1.4)}"/><path d="M${n(w * 0.97)} ${n(lip + m * 0.8)}Q${n(w * 0.7)} ${n(lip + m * 0.5)} ${n(w * 0.58)} ${n(lip + m * 1.8)}"/><path d="M${n(w * 0.2)} ${n(h)}Q${n(w * 0.5)} ${n(lip + m)} ${n(w * 0.86)} ${n(h)}"/></g>
    <g transform="translate(${n(w * 0.17)} ${n(lip + m * 1.32)}) scale(${n(m * 0.105) / 10 * 1.35})"><path d="M-26 6q26-20 60 0t62-3" stroke="#ff6f9f" stroke-width="11" fill="none" stroke-linecap="round" opacity=".55"/><path d="M-20 22q30-16 62 0" stroke="#5fe0ff" stroke-width="8" fill="none" stroke-linecap="round" opacity=".45"/></g>
    <g id="rk-pole" transform="translate(${n(at.x)} 0)">
      <path d="M${n(-m * 0.13)} ${n(ground + 4)}L${n(-m * 0.1)} ${n(top)}H${n(m * 0.1)}L${n(m * 0.13)} ${n(ground + 4)}Z" fill="url(#rk-wood)"/>
      <path d="${Array.from({ length: 6 }, (_, i) => `M${n((i % 2 ? 1 : -1) * m * 0.12)} ${n(ground - m * (0.7 + i * 0.42))}h${n((i % 2 ? 1 : -1) * m * 0.17)}`).join('')}" stroke="#9aa7b8" stroke-width="3.4" stroke-linecap="round"/>
      <g id="rk-flag" transform="translate(0 ${n(top)})"><path d="M0 0v${n(-m * 0.42)}" stroke="#9aa7b8" stroke-width="3"/><path id="rk-cloth" fill="#ff7a59"/></g>
    </g>
    ${handles.map((handle, i) => { const y = spot(at, { x: 0, y: handle.y + 0.72, z: KICK.far }).y, x = at.x + handle.x * m, dir = Math.sign(handle.x)
      return `<g class="arm a${i}"><path d="M${n(at.x)} ${n(y)}H${n(x + dir * m * 0.34)}" stroke="#4d3422" stroke-width="${n(m * 0.11)}" stroke-linecap="round"/><path d="M${n(at.x + dir * m * 0.1)} ${n(y + m * 0.5)}L${n(at.x + handle.x * m * 0.55)} ${n(y)}" stroke="#7d8ba0" stroke-width="3"/>
        <path d="M${n(x - m * 0.19)} ${n(y - m * 0.36)}h${n(m * 0.38)}v${n(m * 0.42)}h${n(-m * 0.38)}z" fill="#61758c" stroke="#1c2738" stroke-width="2"/><circle class="pilot" cx="${n(x)}" cy="${n(y - m * 0.17)}" r="${n(m * 0.075)}"/></g>
        <g id="rk-h${i}" class="handle"><path class="cord" stroke="#e8e3d2" stroke-width="2.6"/><circle class="halo" r="${n(catchOf(relay.state) * m)}"/><circle class="ring" r="${n(m * 0.2)}"/><path class="grip" d="M${n(-m * 0.2)} ${n(m * 0.2)}h${n(m * 0.4)}"/></g>` }).join('')}
    <g transform="translate(${n(w * (h > 640 ? 0.8 : 0.86))} ${n(lip + m * 0.24)}) scale(${n(m / 92 * 12.5) / 10})">${TASHA}</g>
    <g id="rk-dots"></g>
    <g id="rk-cross"><circle r="13" fill="none" stroke="#fff" stroke-width="3"/><path d="M-21 0h13M8 0h13M0-21v13M0 8v13" stroke="#fff" stroke-width="3" stroke-linecap="round"/></g>
    <ellipse id="rk-shade" fill="#0b1226" opacity=".45"/>
    <g id="rk-ball"><circle r="10" fill="url(#rk-leather)"/><g id="rk-seams" fill="#28314a"><path d="M0-3.6l3.4 2.5-1.3 4h-4.2l-1.3-4z"/><path d="M0-10l2.6 1.9L0-6.4-2.6-8.1zM9.5-3.1l-.5 3.3-2.7-1.5.9-2.7zM-9.5-3.1l.5 3.3 2.7-1.5-.9-2.7zM5.9 8.1l-3-.3.7-2.700 3 .7zM-5.9 8.1l3-.3-.7-2.700-3 .7z"/></g></g>
  </svg><p class="rk-wind" aria-hidden="true"></p>`
}

const lines = {
  over: '“Over it. Take some off.”', under: '“Under it. Get your foot through it.”',
  left: '“Left of it. The wind’s in on this too.”', right: '“Right of it. The wind’s in on this too.”',
}

export function openKickRelay(stop, done) {
  const keys = { left: false, right: false, up: false, down: false }
  let drag = null, spun = 0, swing = 0
  const kick = (relay) => {
    if (relay.state.phase !== 'aim') return
    sound('kick')
    // A foot puts something on every ball. Into the wind, if it has any sense.
    relay.act(strike, relay.state.wind ? Math.sign(relay.state.wind) * 0.55 : 0.2)
  }
  const wind = (relay) => {
    const { state } = relay, sign = relay.find('.rk-wind')
    const hard = Math.abs(state.wind) * (state.gentle ? 0.6 : 1)
    if (sign) sign.textContent = hard ? `Wind ${state.wind > 0 ? '→' : '←'} ${'▮'.repeat(hard > 2 ? 3 : hard > 1.3 ? 2 : 1)}` : 'No wind down here'
  }
  openRelay(stop, done, {
    id: 'relay-kick', place: 'The Bowl · with Tasha', title: 'Kick the breakers over', slow: true,
    create: createKick, step: stepKick, paint,
    buttons: (relay) => [{ id: 'relay-kick-it', label: 'Kick', primary: true, onPress: () => kick(relay) }],
    bind(relay) {
      relay.at = lens(relay.view)
      relay.parts = Object.fromEntries(['dots', 'cross', 'shade', 'ball', 'seams', 'cloth'].map((id) => [id, relay.find('#rk-' + id)]))
      relay.parts.handles = relay.state.handles.map((_, i) => relay.find('#rk-h' + i))
      relay.parts.dots.innerHTML = Array.from({ length: 15 }, () => '<circle fill="#fff"/>').join('')
      wind(relay)
    },
    opened(relay) {
      relay.say(relay.state.wind ? '“Nobody’s climbing that in this. But I’ve seen you take a penalty. Drag to aim, let go to kick, and lean on it if the wind takes it.”' : '“Nobody’s climbing that in the dark. But I’ve seen you take a penalty. Drag to aim, let go to kick.”')
      const { stage } = relay
      const reach = (event) => ({ x: event.clientX * relay.view.px, y: event.clientY * relay.view.px })
      stage.addEventListener('pointerdown', (event) => {
        if (event.button || !event.isPrimary) return
        event.preventDefault()
        stage.setPointerCapture?.(event.pointerId)
        const from = reach(event), box = stage.getBoundingClientRect()
        drag = { ...from, aim: relay.state.aim, rise: relay.state.rise, far: 0, lean: relay.state.phase === 'fly' ? (event.clientX < box.left + box.width / 2 ? -1 : 1) : 0 }
      })
      stage.addEventListener('pointermove', (event) => {
        if (!drag || drag.lean) return
        const now = reach(event), dx = now.x - drag.x, dy = drag.y - now.y
        drag.far = Math.max(drag.far, Math.hypot(dx, dy) / relay.view.px)
        // The mark moves exactly as far as your finger does.
        relay.act(aimKick, drag.aim + dx / (KICK.side * relay.at.m), drag.rise + dy / ((KICK.high - KICK.low) * relay.at.m))
      })
      stage.addEventListener('pointerup', () => { if (drag && !drag.lean && drag.far > 9) kick(relay); drag = null })
      for (const type of ['pointercancel', 'lostpointercapture']) stage.addEventListener(type, () => { drag = null })
    },
    onKey(event, down, relay) {
      const way = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down' }[event.code]
      if (way) { keys[way] = down; return true }
      if (!['Space', 'Enter', 'NumpadEnter'].includes(event.code) || document.activeElement?.closest?.('#relay-slow, #relay-kick-exit')) return false
      if (down && !event.repeat) kick(relay)
      return true
    },
    onPad(name, down, relay) {
      if (name in keys) { keys[name] = down; return true }
      if (name !== 'action') return false
      if (down) kick(relay)
      return true
    },
    steer(relay, dt) {
      const x = (keys.right ? 1 : 0) - (keys.left ? 1 : 0) + panelStick.x, y = (keys.up ? 1 : 0) - (keys.down ? 1 : 0) + panelStick.y
      if (relay.state.phase === 'aim') {
        relay.sweep = x || y ? Math.min(1, (relay.sweep || 0.25) + dt * 1.6) : 0
        if (x || y) relay.act(aimKick, relay.state.aim + x * relay.sweep * 0.95 * dt, relay.state.rise + y * relay.sweep * 0.8 * dt)
      }
      relay.act(leanKick, relay.state.phase === 'fly' ? x || drag?.lean || 0 : 0)
    },
    heard(event, relay) {
      if (event.type === 'thrown') {
        sound('seat', { gain: 1.4 }); sound('spark'); sound('steel', { gain: 0.6, rate: 1.6 })
        relay.hit = { handle: event.handle, at: relay.time }
        const left = relay.state.handles.filter(({ thrown }) => !thrown).length
        if (left) { relay.title(left === 1 ? 'One more' : `${left} more`); relay.say(relay.state.kicks === relay.state.handles.length - left ? '“Oh, that’s disgusting. Again.”' : '“There it is. Next one.”') }
      } else if (event.type === 'miss') {
        sound('bounce'); setTimeout(() => sound('bounce', { gain: 0.5 }), 190)
        relay.say(lines[event.why])
      }
    },
    draw(relay, dt) {
      const { state, parts, at } = relay
      if (!parts.ball) return
      const { m } = at, aiming = state.phase === 'aim', over = state.phase === 'done'
      // Where it would go in still air: the wind is your problem.
      const time = flightOf(state.rise)
      for (const [i, dot] of [...parts.dots.children].entries()) {
        const p = spot(at, arc(state.aim, state.rise, (time * (i + 1)) / 16))
        dot.setAttribute('cx', n(p.x)); dot.setAttribute('cy', n(p.y)); dot.setAttribute('r', n(Math.max(2, p.k * 0.022)))
      }
      parts.dots.setAttribute('opacity', aiming ? 0.75 : 0)
      const mark = spot(at, arc(state.aim, state.rise, time))
      parts.cross.setAttribute('transform', `translate(${n(mark.x)} ${n(mark.y)})`)
      parts.cross.setAttribute('opacity', aiming ? 1 : state.phase === 'fly' ? 0.35 : 0)
      const ball = ballAt(state), p = spot(at, ball), floor = spot(at, { ...ball, y: 0 })
      const back = state.phase === 'back' ? Math.min(1, state.ticks / 18) : 0
      const flying = state.phase === 'fly'
      if (flying) spun += dt * 900
      parts.ball.setAttribute('transform', `translate(${n(p.x)} ${n(p.y + (state.phase === 'back' ? back * back * m * 2 : 0))}) scale(${n((p.k * KICK.ball) / 10 * 100) / 100})`)
      parts.ball.setAttribute('opacity', state.phase === 'back' || over ? n(1 - back) : 1)
      parts.seams.setAttribute('transform', `rotate(${n(spun % 360)})`)
      parts.shade.setAttribute('cx', n(floor.x)); parts.shade.setAttribute('cy', n(floor.y))
      parts.shade.setAttribute('rx', n(floor.k * KICK.ball * 1.1)); parts.shade.setAttribute('ry', n(floor.k * KICK.ball * 0.3))
      parts.shade.setAttribute('opacity', aiming || flying ? 0.45 : 0)
      state.handles.forEach((handle, i) => {
        const group = parts.handles[i], here = handleAt(state, handle)
        const q = spot(at, { ...here, z: KICK.far }), pin = spot(at, { x: state.handles[i].x, y: handle.y + 0.72, z: KICK.far })
        const drop = handle.thrown ? m * 0.28 : 0
        group.classList.toggle('thrown', handle.thrown)
        relay.find('.a' + i).classList.toggle('thrown', handle.thrown)
        const shaken = relay.hit?.handle === i ? Math.max(0, 1 - (relay.time - relay.hit.at) * 2) : 0
        const x = q.x + (relay.still ? 0 : shaken * Math.sin(relay.time * 60) * 5)
        group.setAttribute('transform', `translate(${n(x)} ${n(q.y + drop)})`)
        group.querySelector('.cord').setAttribute('d', `M${n(pin.x - x)} ${n(pin.y - q.y - drop)}L0 ${n(-m * 0.2)}`)
      })
      swing += dt * (relay.still ? 0 : 5 + Math.abs(state.wind) * 2)
      const blow = state.wind / 2.5, long = m * (0.28 + Math.abs(blow) * 0.55), sag = m * 0.34 * (1 - Math.abs(blow))
      const side = blow < 0 ? -1 : 1, flap = Math.sin(swing) * m * 0.05
      parts.cloth.setAttribute('d', `M0 ${n(-m * 0.42)}Q${n(side * long * 0.5)} ${n(-m * 0.42 + sag * 0.4 + flap)} ${n(side * long)} ${n(-m * 0.36 + sag)}L0 ${n(-m * 0.2)}Z`)
      const button = relay.buttons?.['relay-kick-it']
      if (button) button.disabled = !aiming
      if (relay.wasGentle !== state.gentle) { relay.wasGentle = state.gentle; wind(relay) }
    },
    end: { title: 'The Bowl is back', say: '“Did you SEE that? Lights on, and now it’s a stadium. Go on, I’ll keep the ball.”' },
  })
}
