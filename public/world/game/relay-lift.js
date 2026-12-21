/**
 * RAFFI WORLD — the Yards relay, with Maya: a gale, a barge that won't sit
 * still, and a transformer in two pieces that has to go down between the
 * yellow guides. Hold to pay out cable, let go to hang. The load is a real
 * pendulum in a real wind, so the only thing worth watching is the swing.
 */
import { startDrone } from '../engine/audio.js'
import { PAD_Y, PIECES, TROLLEY, GRIP, createLift, gust, holdLift, liftPose, stepLift } from './relays-core.js'
import { bandsOf, buildings, n, openRelay, sound } from './relay-kit.js'

/** Half the width of each piece at its base, so the guides show exactly how much room there is. */
const HALF = [62, 34]

/** The load as it hangs, base on y 0. */
const TANK = `<path d="M-62 0v-78q0-6 6-6H56q6 0 6 6V0Z" fill="url(#rl-tank)"/>
  <path d="M-62-10H62V0H-62z" fill="#20332f"/><path d="M-62-84h124v-7H-62z" fill="#93b2a6"/><path d="M-62-84h124v2H-62z" fill="#dff3e6" opacity=".6"/>
  <g stroke="#1d302c" stroke-width="3.4">${[-55, -47, -39, 39, 47, 55].map((x) => `<path d="M${x}-76V-14"/>`).join('')}</g>
  <g stroke="#a9c9bd" stroke-opacity=".55" stroke-width="1.2">${[-52.6, -44.6, -36.6, 41.4, 49.4].map((x) => `<path d="M${x}-76V-14"/>`).join('')}</g>
  <path d="M-27-70h54v46h-54z" fill="#6f9086"/><path d="M0-65L17-34h-34z" fill="#f3c33f" stroke="#1b1a10" stroke-width="3" stroke-linejoin="round"/><path d="M3-57l-8 13h5l-3 8 9-12H1z" fill="#1b1a10"/>
  <path d="M-19-28h38" stroke="#dfeadf" stroke-width="2.4" opacity=".7"/>
  <path d="M-46-91v-5h12v5M34-91v-5h12v5" fill="none" stroke="#f3c33f" stroke-width="4"/>
  <circle class="pilot" cx="0" cy="-17" r="3.6"/>`
const BUSHINGS = `<path d="M-34 0v-9h68V0z" fill="#3c5650"/><path d="M-34-9h68v2.4h-68z" fill="#cfe7da" opacity=".5"/>
  ${[-23, 0, 23].map((x) => `<g transform="translate(${x} -9)"><path d="M-4 0v-50h8V0z" fill="#5d2a17"/>${[0, 1, 2, 3, 4].map((i) => `<ellipse cy="${-6 - i * 9}" rx="${10.4 - i * 0.9}" ry="4.4" fill="#a4532f"/><ellipse cx="-3" cy="${-7.4 - i * 9}" rx="${5 - i * 0.5}" ry="1.5" fill="#ffc9a0" opacity=".75"/>`).join('')}<path d="M-3-48h6v-8h-6z" fill="#e2a35b"/><circle cy="-58" r="4" fill="#ffd291"/></g>`).join('')}
  <path d="M-30-9V-64M30-9V-64" stroke="#f3c33f" stroke-width="2.6"/><path d="M-32-64h64" stroke="#f3c33f" stroke-width="3.4"/>`

/** Someone in hi-vis on the end of the quay, telling a crane what to do with their arms. */
const MAYA = `<ellipse cy="1" rx="17" ry="4" fill="#000" opacity=".4"/>
  <path d="M-8 0l2-30h5l1 13 1-13h5L8 0H2L0-14-2 0z" fill="#1a2740"/><path d="M-9-28q-2-20 2-25H7q4 5 2 25z" fill="#ff7b2e"/>
  <path d="M-9-39H9v4H-9zM-5-53h3v24h-3zM2-53h3v24H2z" fill="#f4ffd0"/><circle cy="-60" r="6.6" fill="#8b5a3c"/><path d="M-8-62q0-9 8-9t8 9h3v2.4H-8z" fill="#ffe25a"/>
  <g class="arm left"><path d="M-7-50l-17 1" stroke="#ff7b2e" stroke-width="6" stroke-linecap="round"/><path d="M-24-49h-9" stroke="#fff6c0" stroke-width="5" stroke-linecap="round"/></g>
  <g class="arm right"><path d="M7-50l17 1" stroke="#ff7b2e" stroke-width="6" stroke-linecap="round"/><path d="M24-49h9" stroke="#fff6c0" stroke-width="5" stroke-linecap="round"/></g>`

const shore = ({ w, h }) => {
  const water = Math.max(50, h * 0.135)
  const s = Math.min(1.42, (h - water - 20) / 374)
  return { s, x: 300 - 300 * s, y: h - water - PAD_Y * s, line: h - water, top: h - water - (PAD_Y - TROLLEY.y) * s, w, h }
}

function wave(roll, w, y, swell, step) {
  let d = `M-140 ${n(y)}`
  for (let x = -140; x < w + 140; x += step) d += `q${step / 4} ${n(-swell * (0.7 + roll() * 0.6))} ${step / 2} 0t${step / 2} 0`
  return d
}

function paint(view) {
  const { w, h, dice: roll, relay } = view, at = shore(view)
  const horizon = at.line - 26 - h * 0.03
  const far = buildings(roll, { x0: -10, x1: w + 10, base: n(horizon + 2), low: 12, high: Math.min(74, h * 0.15), narrow: 16, wide: 44, cell: 6.5 })
  const grip = GRIP[relay.level]
  const guide = (x, side) => `<g transform="translate(${x} 0) scale(${side} 1)"><path d="M0 2V-30L15-50h7L8-28V2z" fill="url(#rl-hazard)" stroke="#1b160a" stroke-width="1.6"/></g>`
  // Quay cranes asleep on the far side, their jibs up.
  const crane = (x, k) => `<g transform="translate(${n(x)} ${n(horizon + 2)}) scale(${k})"><path d="M-20 0l5-58h6L-14 0zM20 0l-5-58H9L14 0zM-17-26h34v4h-34zM-24-62h48v7h-48zM-6-62L-2-92h5l4 30zM22-60l46-44 3 3-42 44zM0-92l66-10v2L0-88zM-24-60l-14 2v-5l14-2z"/><circle class="beacon" cx="69" cy="-104" r="3.4"/></g>`
  let rain = ''
  for (let i = 0; i < 90; i++) { const x = roll() * (w + 200) - 100, y = roll() * (h + 60) - 60, l = 16 + roll() * 26; rain += `M${n(x)} ${n(y)}l${n(-l * 0.22)} ${n(l)}` }
  const cloud = (x, y, k, fill, o) => `<path transform="translate(${n(x)} ${n(y)}) scale(${k})" opacity="${o}" fill="${fill}" d="M-190 24q-30-34 22-40 8-40 66-32 28-36 84-14 60-26 88 14 66-10 74 30 58 6 32 42z"/>`
  const beam = at.top - 20 * at.s

  return `<svg viewBox="0 0 ${w} ${n(h)}" preserveAspectRatio="none" aria-hidden="true">
    <defs>
      <linearGradient id="rl-sky" x2="0" y2="1"><stop stop-color="#0b1220"/><stop offset=".5" stop-color="#1c3145"/><stop offset=".82" stop-color="#3f6a72"/><stop offset="1" stop-color="#8fae9b"/></linearGradient>
      <linearGradient id="rl-sea" x2="0" y2="1"><stop stop-color="#2b5561"/><stop offset="1" stop-color="#08161f"/></linearGradient>
      <linearGradient id="rl-rust" x2="0" y2="1"><stop stop-color="#d8703a"/><stop offset=".3" stop-color="#a1482a"/><stop offset="1" stop-color="#471d18"/></linearGradient>
      <linearGradient id="rl-tank" x2="0" y2="1"><stop stop-color="#8fb0a4"/><stop offset=".35" stop-color="#5c7f76"/><stop offset="1" stop-color="#35504a"/></linearGradient>
      <linearGradient id="rl-lamp" x2="0" y2="1"><stop stop-color="#fff2bf" stop-opacity=".5"/><stop offset="1" stop-color="#fff2bf" stop-opacity="0"/></linearGradient>
      <radialGradient id="rl-moon"><stop stop-color="#eef6e6"/><stop offset=".3" stop-color="#dcebd8" stop-opacity=".55"/><stop offset="1" stop-color="#bcd6cc" stop-opacity="0"/></radialGradient>
      <pattern id="rl-hazard" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(38)"><rect width="12" height="12" fill="#ffd02e"/><rect width="6" height="12" fill="#1f1a10"/></pattern>
    </defs>
    <rect width="${w}" height="${n(horizon + 4)}" fill="url(#rl-sky)"/>
    <circle cx="${n(w * 0.2)}" cy="${n(horizon * 0.36)}" r="${n(Math.min(150, horizon * 0.5))}" fill="url(#rl-moon)" opacity=".8"/><circle cx="${n(w * 0.2)}" cy="${n(horizon * 0.36)}" r="17" fill="#f2f8e8"/>
    <g class="clouds">${cloud(w * 0.24, horizon * 0.44, 0.9, '#1a2c3f', 0.92)}${cloud(w * 0.72, horizon * 0.3, 1.25, '#142335', 0.9)}${cloud(w * 0.94, horizon * 0.62, 0.8, '#274354', 0.75)}${cloud(w * 0.05, horizon * 0.72, 0.8, '#2b4959', 0.7)}${h > 600 ? cloud(w * 0.5, horizon * 0.1, 1.5, '#0f1a29', 0.9) : ''}</g>
    <path d="${far.roofs}" fill="#16293a"/>${bandsOf(far.lights, '#ffcf87')}
    <g fill="#13222f">${crane(w * 0.1, 0.95)}${crane(w * 0.79, 1.15)}</g>
    <rect y="${n(horizon)}" width="${w}" height="${n(h - horizon)}" fill="url(#rl-sea)"/>
    <g id="rl-w0"><path d="${wave(roll, w, horizon + 12, 3, 60)}V${n(h)}H-140z" fill="#2c5a66"/><path d="${wave(roll, w, horizon + 12, 3, 60)}" fill="none" stroke="#8fc0bd" stroke-opacity=".35" stroke-width="1.6"/></g>
    <g transform="translate(${n(at.x)} ${n(at.y)}) scale(${at.s.toFixed(3)})">
      <path id="rl-cone" d="M286 32L${300 - 170} ${PAD_Y + 6}H${300 + 170}L314 32z" fill="url(#rl-lamp)"/>
      <g id="rl-barge">
        <path d="M-176 0H176L158 58H-150Z" fill="url(#rl-rust)"/><path d="M-176 0H176l-3 9H-172z" fill="#f0a368"/><path d="M-160 32H164l-3 6H-156z" fill="#f3e6c8" opacity=".5"/>
        <g fill="#130d0c">${[-128, -78, -28, 22, 72, 122].map((x) => `<circle cx="${x}" cy="21" r="8.5"/>`).join('')}</g><g fill="#7c3522">${[-128, -78, -28, 22, 72, 122].map((x) => `<circle cx="${x}" cy="21" r="3.6"/>`).join('')}</g>
        <path d="M-92 0v-7H92v7z" fill="#4e5b60"/><path d="M-92-7H92v2H-92z" fill="#b9cdd0" opacity=".7"/>
        <path d="M-168 0v-16h3V0zM168 0v-16h-3V0zM-168-15h24v2h-24zM168-15h-24v2h24z" fill="#e8ddc3" opacity=".75"/>
        <ellipse id="rl-shadow" cy="-4" rx="60" ry="5" fill="#02070b"/>
        <g id="rl-set0" opacity="0" transform="translate(0 -7)">${TANK}<g class="arms">${[-1, 1].map((side) => `<path transform="scale(${side} 1)" d="M50-94h${n(HALF[1] + grip - 50)}l9-15h6l-10 21H50z" fill="#ffd02e" stroke="#1b160a" stroke-width="1.4"/>`).join('')}</g></g>
        <g id="rl-set1" opacity="0" transform="translate(0 -103)">${BUSHINGS}</g>
        ${guide(-HALF[0] - grip, -1)}${guide(HALF[0] + grip, 1)}
      </g>
      <g stroke="#0c141c" stroke-width="2.4" fill="none"><path id="rl-cable"/></g>
      <g id="rl-hook">
        <path id="rl-sling" fill="none" stroke="#e9e2cf" stroke-width="2.4"/>
        <path d="M-13-24h26l4 9-4 11h-26l-4-11z" fill="#ffd02e" stroke="#1b160a" stroke-width="2"/><path d="M-9-20h18v5H-9z" fill="#1b160a"/><path d="M0-4v7q7 0 7 6t-7 5" fill="none" stroke="#e9e2cf" stroke-width="3.4"/>
        <g id="rl-load0" transform="translate(0 ${26 + PIECES[0].height})">${TANK}</g><g id="rl-load1" transform="translate(0 ${26 + PIECES[1].height})">${BUSHINGS}</g>
      </g>
    </g>
    <g id="rl-spray"></g>
    <g fill="url(#rl-rust)" stroke="#2a110e" stroke-width="1.6"><path d="M-20 ${n(beam - 13)}H${w + 20}v13H-20z"/><path fill="none" stroke="#7a3020" stroke-width="5" d="M-20 ${n(beam - 44)}H${w + 20}${Array.from({ length: 16 }, (_, i) => `M${i * 40} ${n(beam - 44)}l20 31 20-31`).join('')}"/></g>
    ${at.top > 120 ? `<g fill="none" stroke="#7a3020" stroke-width="7"><path d="M${n(w * 0.72)} ${n(beam - 46)}L${n(w * 0.8)} ${n(beam - 250)}L${n(w * 0.88)} ${n(beam - 46)}M${n(w * 0.755)} ${n(beam - 134)}h${n(w * 0.09)}"/><path stroke-width="2.6" stroke="#0c141c" d="M${n(w * 0.8)} ${n(beam - 250)}L-20 ${n(beam - 40)}M${n(w * 0.8)} ${n(beam - 250)}L${w + 20} ${n(beam - 120)}"/></g>` : ''}
    <g transform="translate(${n(at.x + 300 * at.s)} ${n(at.top)}) scale(${at.s.toFixed(3)})"><path d="M-34-20h68v15l-12 9h-44l-12-9z" fill="#ffd02e" stroke="#1b160a" stroke-width="2"/><g fill="#1b160a"><circle cx="-20" cy="-21" r="6"/><circle cx="20" cy="-21" r="6"/></g><path d="M-14 4h28l-4 7h-20z" fill="#fff7d6"/></g>
    <g id="rl-w1"><path d="${wave(roll, w, at.line + 30, 5, 96)}V${n(h)}H-140z" fill="#123240"/><path d="${wave(roll, w, at.line + 30, 5, 96)}" fill="none" stroke="#a8d6cf" stroke-opacity=".5" stroke-width="2"/></g>
    <g id="rl-w2"><path d="${wave(roll, w, h - Math.max(8, (h - at.line) * 0.2), 6, 140)}V${n(h + 20)}H-140z" fill="#091c27"/></g>
    <g transform="translate(${w} ${n(h)})"><path d="M-104 6v-26h110V6z" fill="#2b2a2b"/><path d="M-108-24h114v7h-114z" fill="#4c4a47"/><path d="M-32-24v-126h5v126z" fill="#6d777c"/><g id="rl-sock" transform="translate(-30 -146)"><path d="M0-9L-22-7v14L0 9z" fill="#ff7b2e"/><path d="M-22-7l-20 2v10l20 2z" fill="#f4ecd8"/><path d="M-42-5l-20 2v6l20 2z" fill="#ff7b2e"/></g></g>
    <g transform="translate(0 ${n(h)})"><path d="M-6 6v-26h134V6z" fill="#2b2a2b"/><path d="M-6-24h138v7H-6z" fill="#4c4a47"/><path d="M103-24v-12h-6v-7h22v7h-6v12z" fill="#15181b"/><g id="rl-maya" transform="translate(52 -23)">${MAYA}</g></g>
    <path id="rl-rain" d="${rain}" fill="none" stroke="#cfe6e4" stroke-width="1.5" stroke-opacity=".34"/>
  </svg>`
}

const side = (value) => (value < 0 ? 'left' : 'right')

export function openLiftRelay(stop, done) {
  let hum = null, paid = 0, blowing = 0, creaked = 0, splash = 0, shake = 0
  const hold = (relay, down) => relay.act(holdLift, down)
  openRelay(stop, done, {
    id: 'relay-lift', place: 'The Yards · with Maya', title: 'Set it down between the posts', slow: true,
    create: createLift, step: stepLift, paint,
    buttons: (relay) => [{ id: 'relay-lower', label: 'Hold to lower', primary: true, onPress: () => hold(relay, true), onRelease: () => hold(relay, false) }],
    bind(relay) {
      const el = (id) => relay.find('#rl-' + id)
      relay.parts = Object.fromEntries(['barge', 'shadow', 'cable', 'hook', 'sling', 'load0', 'load1', 'set0', 'set1', 'sock', 'rain', 'w0', 'w1', 'w2', 'maya', 'cone', 'spray'].map((id) => [id, el(id)]))
      relay.at = shore(relay.view)
    },
    opened(relay) {
      relay.say('“Don’t watch the sock. Watch the swing, and let it down as it comes to you.”')
      hum = startDrone([61.7, 123.5], { type: 'triangle', gain: 0.03, lpf: 300 })
      const { stage } = relay
      stage.addEventListener('pointerdown', (event) => { if (event.button) return; event.preventDefault(); stage.setPointerCapture?.(event.pointerId); hold(relay, true) })
      for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) stage.addEventListener(type, () => hold(relay, false))
    },
    onKey(event, down, relay) {
      if (!['Space', 'Enter', 'NumpadEnter', 'ArrowDown', 'KeyS'].includes(event.code)) return false
      // The slower option and the way out are still buttons.
      const { activeElement } = document
      if (event.code !== 'ArrowDown' && event.code !== 'KeyS' && activeElement?.closest?.('#relay-slow, #relay-lift-exit')) return false
      if (!event.repeat) hold(relay, down)
      return true
    },
    onPad(name, down, relay) {
      if (name !== 'action' && name !== 'down') return false
      hold(relay, down)
      return true
    },
    heard(event, relay) {
      if (event.type === 'set') {
        sound('steel', { gain: 1.2, rate: event.piece ? 1.2 : 0.8 }); sound('seat', { rate: 0.6, gain: 1.4 })
        splash = 1
        if (relay.state.piece + 1 < PIECES.length) {
          relay.title('Now the bushings, on top')
          relay.say(event.scraped ? '“It’s down. Kissed the post, but it’s down. This one’s lighter: the wind likes it.”' : '“Like a feather. This one’s lighter, so the wind will play with it.”')
        }
      } else if (event.type === 'clip') {
        sound('bang'); sound('steel', { rate: 1.5 })
        splash = 0.6; shake = 1
        relay.say(`“Clipped the ${side(event.side)} post. Hang on, let it swing back, then down.”`)
      }
    },
    draw(relay, dt) {
      const { state, parts, at } = relay
      if (!parts.barge) return
      const pose = liftPose(state), wind = gust(state), over = state.phase === 'done'
      const t = relay.time, still = relay.still
      splash = Math.max(0, splash - dt * 1.6); shake = Math.max(0, shake - dt * 3)
      const dip = splash * 7 * Math.sin((1 - splash) * 9)
      parts.barge.setAttribute('transform', `translate(${n(pose.pad)} ${n(pose.deck + 7 + dip)}) rotate(${n(Math.sin(state.sea * 1.3) * 0.9 + shake * 1.4)})`)
      const loaded = state.phase !== 'set' && !over
      const { x, y } = pose.hook
      parts.cable.setAttribute('d', `M${TROLLEY.x - 5} ${TROLLEY.y}L${n(x - 5)} ${n(y - 22)}M${TROLLEY.x + 5} ${TROLLEY.y}L${n(x + 5)} ${n(y - 22)}`)
      parts.hook.setAttribute('transform', `translate(${n(x)} ${n(y)}) rotate(${n(pose.tilt)})`)
      const half = [40, 30][Math.min(1, state.piece)]
      parts.sling.setAttribute('d', loaded ? `M-${half} 26L0 8L${half} 26` : 'M-9 24L0 8L9 24')
      for (const i of [0, 1]) {
        parts['load' + i].setAttribute('opacity', loaded && state.piece === i ? 1 : 0)
        const down = state.piece > i || (state.piece === i && state.phase === 'set')
        parts['set' + i].setAttribute('opacity', down ? 1 : 0)
        // The guides pull it the last hand's width.
        const slide = down && state.piece === i ? (relay.landed ?? 0) * Math.max(0, 1 - state.ticks / 9) : 0
        parts['set' + i].setAttribute('transform', `translate(${n(slide)} ${i ? -103 : -7})`)
      }
      if (state.event?.type === 'set') relay.landed = state.event.offset
      // The work light is straight above, so the shadow is where the load would land if it stopped swinging now.
      const near = Math.max(0, Math.min(1, 1 - (pose.rest - pose.base) / 240))
      parts.shadow.setAttribute('cx', n(pose.offset))
      parts.shadow.setAttribute('cy', state.piece ? -101 : -8)
      parts.shadow.setAttribute('rx', n(HALF[Math.min(1, state.piece)] * (0.72 + 0.28 * near)))
      parts.shadow.setAttribute('opacity', loaded ? n(0.25 + near * 0.55) : 0)
      const puff = wind * 0.9 + (still ? 0 : Math.sin(t * 9) * 0.08)
      parts.sock.setAttribute('transform', `translate(-30 -146) rotate(${n(-(1 - Math.abs(puff)) * 62 * Math.sign(-puff || 1))}) scale(${puff > 0 ? -1 : 1} 1)`)
      if (!still) {
        parts.rain.setAttribute('transform', `translate(${n(((t * 60 * wind) % 90))} ${n(((t * 620) % 60) - 60)}) skewX(${n(-wind * 14)})`)
        for (const [i, pace] of [[0, 5], [1, -9], [2, 14]]) parts['w' + i].setAttribute('transform', `translate(${n(Math.sin(t * 0.28 + i) * pace * 3)} ${n(Math.sin(t * 1.15 + i * 1.7) * (2 + i * 1.6))})`)
      }
      const signal = over ? 'up' : state.phase === 'clip' ? 'stop' : state.lowering ? 'down' : 'wait'
      if (parts.maya.dataset.signal !== signal) parts.maya.dataset.signal = signal
      parts.cone.setAttribute('opacity', n(over ? 1 : 0.8 + 0.2 * Math.sin(t * 13) * (Math.sin(t * 0.7) > 0.93 ? 1 : 0)))
      relay.root.dataset.lowering = state.lowering

      if (over) { hum?.level(0); return }
      paid += state.lowering && state.phase === 'hang' ? dt : 0
      if (paid > 0.085) { paid = 0; sound('winch') }
      hum?.level(0.4 + 0.6 * Math.abs(wind)); hum?.bend(wind * 60)
      blowing -= dt
      if (Math.abs(wind) > 0.55 && blowing <= 0) { blowing = 1.6; sound('gust', { gain: 0.6 + Math.abs(wind), rate: 0.8 + Math.abs(wind) * 0.5 }) }
      // Steel complains at the end of a swing.
      const turned = Math.sign(state.spin)
      if (turned !== creaked && Math.abs(state.angle) > 0.12) sound('steel', { gain: 0.16, rate: 0.55 + Math.abs(state.angle) })
      creaked = turned
    },
    ended(relay) { hold(relay, false); relay.find('#rl-hook')?.classList.add('gone') },
    closed() { hum?.stop() },
    end: { title: 'The Yards are back', say: '“Look at every crane light up. That was two of you: you and the wind.”' },
  })
}
