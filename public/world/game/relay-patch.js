/**
 * RAFFI WORLD — the Downtown relay, with Nico: a street vault whose cables
 * came down in a tangle. Follow the one from the lit socket with your eyes and
 * push its plug onto the live bar, people before signs, before the bar
 * overheats. What each cable feeds stands right above its socket and comes back on.
 */
import { startDrone } from '../engine/audio.js'
import { panelButton } from './panel.js'
import { LOADS, createPatchbay, seatPlug, shakeCable, stepPatchbay } from './relays-core.js'
import { bandsOf, buildings, n, openRelay, sound, stars } from './relay-kit.js'

const EDGE = 28
const GRAIN = 5

/** What each cable feeds, standing on y 0 and about 100 wide: the dark shape, and what lights up. */
const PLACES = {
  Hospital: `<path d="M-45 0V-58h22v-30h46v30h22V0Z"/><path d="M-12-88v-9h24v9Z"/>
    <g class="on"><path fill="#ffe2a6" d="M-39-51h7v6h-7zM-39-38h7v6h-7zM-39-25h7v6h-7zM32-51h7v6h-7zM32-38h7v6h-7zM32-25h7v6h-7zM-17-46h8v7h-8zM-4-46h8v7h-8zM9-46h8v7H9zM-17-32h8v7h-8zM-4-32h8v7h-8zM9-32h8v7H9zM-9-14H9V0H-9z"/>
    <path fill="#ff5d5d" d="M-5-82H5v7h7v10H5v7H-5v-7h-7v-10h7z"/><circle cy="-70" r="24" fill="#ff5d5d" opacity=".16"/></g>`,
  Signals: `<path d="M30 0v-86h5V0zM-36-84H34v4h-70zM-44-88h16v40h-16zM-10-88H6v40h-16zM22-40h18v18H22zM-40 0l6-7H-12l6 7z"/>
    <g class="on"><circle cx="-36" cy="-56" r="5" fill="#59f2a4"/><circle cx="-36" cy="-56" r="19" fill="#59f2a4" opacity=".2"/><circle cx="-2" cy="-56" r="5" fill="#59f2a4"/><circle cx="-2" cy="-56" r="19" fill="#59f2a4" opacity=".2"/><path fill="#fff" d="M31-37a2 2 0 11.1 0zM29-34h4l3 4-2 1-2-2v3l2 5h-2l-2-4-2 4h-2l2-6v-3l-2 2-1-1z"/></g>`,
  Lifts: `<path d="M-28 0V-92l12-10h32l12 10V0Z"/><path d="M-3-102h6v-14h-6z"/>
    <g class="on"><path fill="#9fe3ff" opacity=".28" d="M-9-94H9V0H-9z"/><path fill="#ffe2a6" d="M-23-84h8v5h-8zM-23-72h8v5h-8zM-23-60h8v5h-8zM-23-48h8v5h-8zM-23-36h8v5h-8zM-23-24h8v5h-8zM15-78h8v5h-8zM15-66h8v5h-8zM15-54h8v5h-8zM15-42h8v5h-8zM15-30h8v5h-8zM15-18h8v5h-8z"/><rect class="car" x="-7" y="-16" width="14" height="14" fill="#fff"/></g>`,
  Lamps: `<path d="M-32 0v-68q0-9 9-9h4v3h-4q-5 0-5 6V0zM1 0v-82q0-9 9-9h4v3h-4q-5 0-5 6V0zM33 0v-68q0-9 9-9h4v3h-4q-5 0-5 6V0zM-46 0h92v-4h-92z"/>
    <g class="on"><path fill="#ffc96b" opacity=".3" d="M-22-74l-16 70h32zM11-88L-9-4h40zM43-74L27-4h32z"/><path fill="#fff1c9" d="M-26-76h9v5h-9zM7-90h9v5H7zM39-76h9v5h-9z"/></g>`,
  Signs: `<path d="M-42 0v-48h16v-46h18v46h50V0Z"/>
    <g class="on"><path fill="none" stroke="#ff6bb5" stroke-width="3" d="M-23-91h12v40h-12zM-20-84h6m-6 8h6m-6 8h6m-6 8h6"/><path fill="none" stroke="#7df0ff" stroke-width="3" d="M-36-42h72v16h-72z"/><path fill="none" stroke="#ffe27a" stroke-width="2.6" d="M-28-30v-8h6v8zM-16-30v-8h6v4h-6M2-30H-4v-8h6m-6 4h5M8-30v-8l6 8v-8"/><path fill="#ffe2a6" d="M-32-20h12V0h-12zM-12-20H0V0h-12zM8-20h24v14H8z"/></g>`,
}

const lines = {
  open: '“Hospital first. Follow its cable down with your eyes, then push that plug in.”',
  seated: { Hospital: '“Hospital’s up. Breathe. Signals next.”', Signals: '“Green lights. Look at that. Lifts next.”', Lifts: '“Somebody just got out of a lift and hugged a stranger. Lamps.”', Lamps: '“I can see my own hands again. Last one.”' },
  wrong: { Hospital: 'the hospital', Signals: 'the signals', Lifts: 'the lifts', Lamps: 'the street lamps', Signs: 'the signs' },
}

function smooth(cable, map) {
  const points = []
  for (let i = 0; i < cable.length - 1; i++) {
    const [a, b, c, d] = [cable[Math.max(0, i - 1)], cable[i], cable[i + 1], cable[Math.min(cable.length - 1, i + 2)]]
    for (let k = 0; k < GRAIN; k++) {
      const t = k / GRAIN
      points.push(map([0, 1].map((axis) => 0.5 * (2 * b[axis] + (c[axis] - a[axis]) * t + (2 * a[axis] - 5 * b[axis] + 4 * c[axis] - d[axis]) * t * t + (3 * b[axis] - a[axis] - 3 * c[axis] + d[axis]) * t * t * t))))
    }
  }
  points.push(map(cable[cable.length - 1]))
  return points
}
const line = (points) => 'M' + points.map(([x, y]) => n(x) + ' ' + n(y)).join('L')

function layout({ w, h, px }, count) {
  const slot = (w - EDGE * 2) / count
  const size = Math.max(46 * px, Math.min(slot * 0.8, 66 * px))
  const top = Math.max(100, Math.min(h * 0.28, 210))
  const bar = 20 * px
  return { slot, size, top, bar, beam: 23 * px, foot: h - bar - size * 0.86, x: (u) => EDGE + (w - EDGE * 2) * u }
}

function paint(view) {
  const { w, h, px, dice: roll, relay } = view
  const { state } = relay
  const at = layout(view, state.count)
  const { beam } = at
  const thick = Math.max(8, Math.min(11, 6.4 * px))
  // The last of each cable runs on behind its plug.
  const map = ([x, y]) => [at.x(x), at.top + 10 + (at.foot - at.top - 10) * y + (y > 0.995 ? 15 * px : 0)]
  const drawn = state.cables.map((cable) => smooth(cable, map))
  const city = buildings(roll, { x0: -10, x1: w + 10, base: n(at.top - beam), low: 30, high: at.top * 0.7, cell: Math.max(7, 6 * px) })
  // Each cable lies over the ones before it. Where there is room it dips under one instead,
  // which is drawn again on top for a hand's width. Either way the upper one drops a shadow.
  const spots = state.crossings.map((one) => map(one.at))
  const shades = state.cables.map(() => ''), dips = []
  const heading = (points, k) => Math.atan2(points[k + 1][1] - points[k - 1][1], points[k + 1][0] - points[k - 1][0])
  for (const [index, one] of state.crossings.entries()) {
    const [x, y] = spots[index], middle = one.along.map((along) => Math.max(1, Math.round(along * GRAIN)))
    const turn = Math.max(0.3, Math.abs(Math.sin(heading(drawn[one.a], middle[0]) - heading(drawn[one.b], middle[1]))))
    const reach = thick * (0.85 / turn + 0.7)
    const dip = index % 2 === 0 && !spots.some((other, k) => k !== index && Math.hypot(other[0] - x, other[1] - y) < reach + thick * 1.8)
    const id = dip ? one.a : one.b, points = drawn[id]
    const piece = (far) => {
      let from = middle[dip ? 0 : 1], to = from
      while (from > 0 && Math.hypot(points[from][0] - x, points[from][1] - y) < far) from--
      while (to < points.length - 1 && Math.hypot(points[to][0] - x, points[to][1] - y) < far) to++
      return line(points.slice(from, to + 1))
    }
    const shade = `<path class="shade wide" d="${piece(reach * 0.55)}"/><path class="shade" d="${piece(reach * 0.55)}"/>`
    if (!dip) { shades[id] += shade; continue }
    const d = piece(reach)
    dips.push(`<g class="cable c${id}">${shade}<path class="edge" d="${d}"/><path class="body" d="${d}"/><path class="shine" d="${d}"/></g>`)
  }
  const strands = state.cables.map((_, i) => `<g class="cable">${shades[i]}</g><g class="cable c${i}"><use href="#strand-${i}" class="edge"/><use href="#strand-${i}" class="body"/><use href="#strand-${i}" class="shine"/><use href="#strand-${i}" class="flow f${i}"/></g>`)

  const sockets = state.order.map((_, i) => {
    const x = at.x((i + 0.5) / state.count), size = Math.min(1.35, at.slot / 108, (at.top - beam - 6) / 118)
    return `<g class="place p${i}" transform="translate(${n(x)} ${n(at.top - beam)}) scale(${size.toFixed(2)})">${PLACES[LOADS[i]]}</g>`
  }).join('')
  const big = Math.max(1, Math.min(1.9, px * 1.15))
  const collars = state.order.map((_, i) => {
    const x = at.x((i + 0.5) / state.count)
    return `<g class="collar s${i}" transform="translate(${n(x)} ${n(at.top + 9)}) scale(${big.toFixed(2)})"><circle class="glow" cy="4" r="25"/><path class="nut" d="M-12-9h24l5 11-5 11h-24l-5-11z"/><path d="M-10-7h20" stroke="#fff3d2" stroke-width="2" opacity=".7"/><text y="${n(2 + (4.6 * px) / big)}" text-anchor="middle" font-size="${n((13 * px) / big)}">${i + 1}</text></g>`
  }).join('')
  const deep = at.foot - at.top

  return `<svg viewBox="0 0 ${w} ${n(h)}" preserveAspectRatio="none" aria-hidden="true">
    <defs>
      <linearGradient id="rp-sky" x2="0" y2="1"><stop stop-color="#050915"/><stop offset=".62" stop-color="#0e1f35"/><stop offset="1" stop-color="#28435a"/></linearGradient>
      <linearGradient id="rp-board" x2="0" y2="1"><stop stop-color="#1d5a5c"/><stop offset=".5" stop-color="#17484c"/><stop offset="1" stop-color="#0d2b31"/></linearGradient>
      <linearGradient id="rp-steel" x2="0" y2="1"><stop stop-color="#8b9a9c"/><stop offset=".18" stop-color="#4d5c61"/><stop offset="1" stop-color="#222d33"/></linearGradient>
      <linearGradient id="rp-copper" x2="0" y2="1"><stop stop-color="#ffc48d"/><stop offset=".25" stop-color="#c6763d"/><stop offset="1" stop-color="#6a351b"/></linearGradient>
      <radialGradient id="rp-torch" gradientUnits="userSpaceOnUse" cx="${w / 2}" cy="${n(h * 0.4)}" r="${n(Math.max(w, h) * 0.62)}"><stop stop-color="#fff3cf" stop-opacity=".1"/><stop offset=".16" stop-color="#ffefc4" stop-opacity=".045"/><stop offset=".34" stop-color="#0a1c20" stop-opacity="0"/><stop offset="1" stop-color="#01070b" stop-opacity=".78"/></radialGradient>
      <pattern id="rp-brush" width="7" height="90" patternUnits="userSpaceOnUse"><path d="M1 0v90M4.5 12v60" stroke="#fff" stroke-opacity=".025"/></pattern>
      ${drawn.map((points, i) => `<path id="strand-${i}" pathLength="100" d="${line(points)}"/>`).join('')}
    </defs>
    <rect width="${w}" height="${n(at.top)}" fill="url(#rp-sky)"/>
    ${stars(roll, 34, w, at.top * 0.8)}
    <path d="${city.roofs}" fill="#0b1626"/>${bandsOf(city.lights, '#d9a45c')}
    <g fill="#1a2a3e">${sockets}</g>
    <rect y="${n(at.top)}" width="${w}" height="${n(h - at.top)}" fill="url(#rp-board)"/><rect y="${n(at.top)}" width="${w}" height="${n(h - at.top)}" fill="url(#rp-brush)"/>
    <g fill="none" stroke="#08201f" stroke-opacity=".55" stroke-width="2"><path d="M${w / 3} ${n(at.top)}V${n(h)}M${(w * 2) / 3} ${n(at.top)}V${n(h)}"/></g>
    <g fill="none" stroke="#0a2b2e" stroke-width="13"><path d="M52 ${n(at.top)}v${n(deep * 0.34)}q0 22 22 22h${n(w * 0.24)}q22 0 22 22V${n(h)}M${w - 60} ${n(at.top)}v${n(deep * 0.56)}q0 20-20 20h-70q-20 0-20 20V${n(h)}"/></g>
    <g fill="none" stroke="#2c7274" stroke-opacity=".35" stroke-width="2"><path d="M49 ${n(at.top)}v${n(deep * 0.34)}q0 25 25 25h${n(w * 0.24)}M${w - 63} ${n(at.top)}v${n(deep * 0.56)}"/></g>
    <g fill="#e9e2c4" fill-opacity=".17" font-family="Impact, 'Arial Narrow', sans-serif" letter-spacing="3"><text x="${n(w * 0.5)}" y="${n(at.top + deep * 0.52)}" text-anchor="middle" font-size="${n(Math.min(66, deep * 0.24))}">VAULT 3</text><text x="${n(w * 0.5)}" y="${n(at.top + deep * 0.52 + 26)}" text-anchor="middle" font-size="17">13 200 VOLTS  ·  DOWNTOWN</text></g>
    <g transform="translate(${n(w * 0.845)} ${n(at.top + deep * 0.8)}) scale(.9)" opacity=".5"><path d="M0-26L25 18h-50z" fill="#e0b13c" stroke="#1c1606" stroke-width="3" stroke-linejoin="round"/><path d="M3-14L-6 4H0l-3 11L7-4H1z" fill="#1c1606"/></g>
    <path d="M${n(w * 0.12)} ${n(at.top)}l-3 ${n(deep * 0.2)} 8 ${n(deep * 0.1)} 2-${n(deep * 0.3)}zM${n(w * 0.71)} ${n(at.top)}l-2 ${n(deep * 0.3)} 6 ${n(deep * 0.12)} 3-${n(deep * 0.42)}z" fill="#c8703a" opacity=".13"/>
    <g fill="#0a2326">${[14, w - 14].flatMap((x) => [0.12, 0.5, 0.88].map((u) => `<circle cx="${x}" cy="${n(at.top + beam + (at.foot - at.top) * u)}" r="4.5"/><path d="M${x - 3} ${n(at.top + beam + (at.foot - at.top) * u - 2)}l6 4" stroke="#5a8f8d" stroke-width="1.4"/>`)).join('')}</g>
    <g style="--thick:${n(thick)}">${strands.join('')}${dips.join('')}</g>
    ${state.cables.map((_, i) => `<use href="#strand-${i}" class="trace t${i}"/><use href="#strand-${i}" class="told o${i}"/>`).join('')}
    <rect id="rp-dark" y="${n(at.top)}" width="${w}" height="${n(h - at.top)}" fill="url(#rp-torch)"/>
    <rect y="${n(at.top - beam)}" width="${w}" height="${n(beam)}" fill="url(#rp-steel)"/><path d="M0 ${n(at.top + 1.5)}h${w}" stroke="#03090b" stroke-width="5" opacity=".6"/>
    ${collars}
    <rect y="${n(h - at.bar)}" width="${w}" height="${n(at.bar)}" fill="url(#rp-copper)"/>
    <rect id="rp-hot" y="${n(h - at.bar)}" width="${w}" height="${n(at.bar)}" fill="#ff3b12" opacity="0"/>
    <path d="M0 ${n(h - at.bar)}h${w}" stroke="#ffd9ad" stroke-width="2" opacity=".6"/>
  </svg>
  <div class="rp-heat" style="bottom:${n((at.bar * 0.5) / px - 3)}px"><i></i><b>Too hot</b></div>
  ${state.order.map((_, i) => `<span class="rp-name s${i}" style="left:${n((at.x((i + 0.5) / state.count) / w) * 100)}%;top:${n((at.top - beam) / px)}px;height:${n(beam / px)}px">${LOADS[i]}</span>`).join('')}`
}

const PLUG = `<svg viewBox="0 0 56 68" aria-hidden="true"><path d="M22 0h12v12H22z" fill="#1b1310"/><path d="M14 10h28l4 9v20l-5 8H15l-5-8V19z" fill="#1c2226" stroke="#05090b" stroke-width="2"/><path d="M16 13h24l2 5H14z" fill="#fff" opacity=".16"/><path d="M13 24h30M13 30h30M13 36h30" stroke="#05090b" stroke-width="2.4"/><path class="ring" d="M12 40h32v5H12z"/><path d="M16 47h6v15l-3 5-3-5zM25 47h6v17l-3 4-3-4zM34 47h6v15l-3 5-3-5z" fill="#e7b368" stroke="#4e2f12" stroke-width="1.4"/></svg>`

export function openPatchRelay(stop, done) {
  let hum = null, plugs = []
  const press = (relay, slot) => relay.act(seatPlug, slot)
  const step = (relay, by) => {
    const free = plugs.filter((plug) => !plug.disabled)
    const index = free.indexOf(document.activeElement)
    free[(index + by + free.length) % free.length]?.focus({ preventScroll: true })
  }
  openRelay(stop, done, {
    id: 'relay-patch', place: 'Downtown · with Nico', title: 'Follow the cable from 1', slow: true,
    create: createPatchbay, step: stepPatchbay, paint,
    buttons: (relay) => [{ id: 'relay-shake', label: 'Shake the cable', onPress: () => relay.act(shakeCable) }],
    bind(relay) {
      const { state, view } = relay
      const at = layout(view, state.count)
      plugs = state.order.map((_, slot) => {
        const plug = panelButton({ id: 'rp-plug-' + slot, label: `Plug ${slot + 1} of ${state.count}`, html: PLUG, onPress: () => press(relay, slot) })
        plug.className = 'rp-plug'
        Object.assign(plug.style, { left: n((at.x((slot + 0.5) / state.count) / view.w) * 100) + '%', top: n((at.foot - 4) / view.px) + 'px', width: n(at.size / view.px) + 'px', height: n((at.size * 1.16) / view.px) + 'px' })
        relay.stage.append(plug)
        return plug
      })
      relay.parts = { hot: relay.find('#rp-hot'), gauge: relay.find('.rp-heat'), torch: relay.find('#rp-torch') }
      relay.shown = null
    },
    opened(relay) {
      relay.say(lines.open)
      plugs[0].focus({ preventScroll: true })
      hum = startDrone([110, 220, 330], { type: 'sawtooth', gain: 0.022, lpf: 520 })
      // Nico's torch goes where you look.
      relay.stage.addEventListener('pointermove', (event) => {
        const box = relay.stage.getBoundingClientRect()
        relay.look = [((event.clientX - box.left) / box.width) * 600, ((event.clientY - box.top) / box.height) * relay.view.h]
      })
      relay.stage.addEventListener('focusin', (event) => { const slot = plugs.indexOf(event.target); if (slot >= 0) relay.look = [layout(relay.view, relay.state.count).x((slot + 0.5) / relay.state.count), relay.view.h * 0.6] })
      relay.light = [300, relay.view.h * 0.4]
    },
    heard(event, relay) {
      const { state } = relay
      const name = (cable) => LOADS[cable]
      if (event.type === 'seated') {
        sound('seat', { rate: 1 + event.cable * 0.12 })
        sound('spark', { gain: 0.6 })
        if (state.phase !== 'done') { relay.title(`Now ${state.next + 1}: ${name(state.next).toLowerCase()}`); relay.say(lines.seated[name(event.cable)]) }
      } else if (event.type === 'wrong') {
        sound('bang', { gain: 0.8 }); sound('spark')
        relay.say(`“That one feeds ${lines.wrong[name(event.cable)]}. You want the cable from ${event.wanted + 1}.”`)
        relay.told = { cable: event.cable, until: relay.time + 0.9, wrong: true }
      } else if (event.type === 'shake') {
        sound('winch', { rate: 0.7, gain: 1.4 })
        relay.say('“There. See it move?”')
        relay.told = { cable: event.cable, until: relay.time + 1.1 }
      } else if (event.type === 'trip') {
        sound('bang'); sound('switch', { gain: 0.7, rate: 0.8 })
        relay.title('Start again from 1')
        relay.say('“It cooked. Same tangle though, and now you know half of it.”')
      }
      plugs[state.order[state.next]]?.disabled || (document.activeElement?.disabled && step(relay, 1))
    },
    onKey(event, down, relay) {
      if (!down) return false
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { step(relay, event.key === 'ArrowLeft' ? -1 : 1); return true }
      const slot = Number(event.key) - 1
      if (slot >= 0 && slot < relay.state.count) { if (!event.repeat) { plugs[slot].focus({ preventScroll: true }); press(relay, slot) } return true }
      if (event.code === 'KeyS') { if (!event.repeat) relay.act(shakeCable); return true }
      return false
    },
    onPad(name, down, relay) {
      if (!down) return false
      if (name === 'left' || name === 'right') { step(relay, name === 'left' ? -1 : 1); return true }
      if (name === 'punch') { relay.act(shakeCable); return true }
      return false
    },
    draw(relay, dt) {
      const { state, parts, root } = relay
      const key = [state.phase, state.next, relay.told && relay.told.until > relay.time ? relay.told.cable + ':' + !!relay.told.wrong : ''].join()
      if (key !== relay.shown) {
        relay.shown = key
        const told = key.endsWith(',') ? null : relay.told
        root.dataset.phase = state.phase
        for (let i = 0; i < state.count; i++) {
          const live = i < state.next
          for (const el of relay.all(`.c${i}, .p${i}, .s${i}, .f${i}`)) { el.classList.toggle('live', live); el.classList.toggle('want', i === state.next && state.phase !== 'done') }
          relay.find('.t' + i).classList.toggle('want', i === state.next && state.phase === 'trace')
          relay.find('.o' + i).classList.toggle('show', told?.cable === i)
          for (const el of relay.all('.c' + i)) el.classList.toggle('shake', !!told && !told.wrong && told.cable === i && !relay.still)
          const plug = plugs[state.order[i]]
          plug.disabled = live
          plug.classList.toggle('live', live)
          plug.classList.toggle('kicked', !!told?.wrong && told.cable === i)
          plug.classList.toggle('shake', !!told && !told.wrong && told.cable === i)
        }
      }
      parts.hot.setAttribute('opacity', n(Math.max(0, state.heat - 0.25) * 1.2))
      parts.gauge.style.setProperty('--heat', state.heat.toFixed(3))
      parts.gauge.classList.toggle('close', state.heat > 0.72)
      hum?.level(state.phase === 'trip' ? 0 : 0.35 + 0.65 * state.heat)
      hum?.bend(state.heat * 160)
      if (relay.look && !relay.still) for (const axis of [0, 1]) relay.light[axis] += (relay.look[axis] - relay.light[axis]) * Math.min(1, dt * 7)
      parts.torch.setAttribute('cx', n(relay.light?.[0] ?? 300))
      parts.torch.setAttribute('cy', n(relay.light?.[1] ?? 200))
    },
    ended() { hum?.stop(); hum = null },
    closed() { hum?.stop() },
    end: { title: 'Downtown is back', say: '“That’s a city. That’s an actual city. Go, go, I’ve got this one.”' },
  })
}
