import * as T from 'three'
import { getQuality } from '../engine/render.js'
import { currentHour } from '../engine/state.js'
import { createGovernor, stepGovernor } from '../engine/quality-core.js'
import {
  channel, createBoat, createCruise, stepBoat, riverDrag, riverBearing, riverDestination,
  species, createFishing, strike, stepFishing, fishingSpot,
} from './river-core.js'
import { makeRiverScene } from './river-scene.js'

const controls = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'fast', KeyW: 'fast', ArrowDown: 'stop', KeyS: 'stop', Space: 'reel',
}

const habitats = ['Open water', 'Bridge shade', 'Piers']

export function openEastRiver({ signal, log = { catches: new Map(), best: null } } = {}) {
  if (signal?.aborted) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const controller = new AbortController()
    const listen = (el, name, fn, capture = false) =>
      el.addEventListener(name, fn, { capture, signal: controller.signal })
    const panel = document.createElement('dialog')
    panel.id = 'east-river'
    panel.setAttribute('aria-label', 'East River boat and fishing')
    const style = document.createElement('link')
    style.rel = 'stylesheet'
    style.href = new URL('./river.css', import.meta.url).href
    panel.innerHTML = `
      <canvas tabindex="0" aria-label="Steer with arrows or WASD. C for cruise, F to fish or drive, Space to cast and reel. P to pause. Escape returns to shore."></canvas>
      <header><button data-do="leave">‹ Shore</button>
        <div><strong>East River</strong><span id="river-speed"></span></div>
        <button data-do="pause">Pause</button></header>
      <div id="river-guide"><b></b><span></span></div>
      <button data-do="log" id="river-log" aria-controls="river-break"></button>
      <footer>
        <div id="river-sail">
          <div class="helm"><button data-do="left" aria-label="Steer left">‹</button><button data-do="right" aria-label="Steer right">›</button></div>
          <div class="choices"><button data-do="cruise">Cruise</button><button data-do="fish">Fish</button></div>
          <div class="helm"><button data-do="stop">Brake</button><button data-do="fast">Go</button></div>
        </div>
        <div id="river-tackle" hidden>
          <div id="river-tip" role="status"></div>
          <div id="river-meter"><i></i></div>
          <div id="river-line"><i></i></div>
          <div class="choices"><button data-do="drive">Drive</button><button data-do="reel">Cast</button></div>
        </div>
      </footer>
      <div id="river-break" hidden>
        <section id="river-card" aria-labelledby="river-card-title">
          <div>Brooklyn · Catch &amp; release</div>
          <strong id="river-card-title">East River Three</strong>
          <ul>${species.map((name, i) => `<li><b>${name}</b><span>${habitats[i]}</span><output></output></li>`).join('')}</ul>
          <div id="river-stamp"></div>
        </section>
        <button data-do="resume">Resume</button>
        <span id="river-course"></span>
        <div class="choices"><button data-do="reset">Start buoy run</button>
          <button data-do="tour" hidden>Free ride</button></div>
        <small>Drag or use arrows to steer. Up for speed, down to brake.<br>C cruise · F fish · Space cast and reel</small>
        <button data-do="leave">Return to shore</button>
      </div>`
    const find = s => panel.querySelector(s)
    const button = name => find('[data-do="' + name + '"]')
    const canvas = find('canvas')
    const sail = find('#river-sail'), tackle = find('#river-tackle')
    const guide = find('#river-guide'), meter = find('#river-meter'), line = find('#river-line')
    const pauseCard = find('#river-break')
    let drag
    const keys = new Map()
    const held = action => [...keys.values()].includes(action)
    const book = log.catches
    let boat = createCruise(), fish = null, paused = false, active = true
    let renderer, view, frame = 0, previous = 0
    const scene = new T.Scene(), camera = new T.PerspectiveCamera()
    const quality = getQuality()
    const governor = createGovernor({ ...quality, ceiling: quality.tier })
    const hour = currentHour()
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    const running = () => active && !document.hidden && !paused && !controller.signal.aborted
    function close(error) {
      if (controller.signal.aborted) return
      controller.abort()
      cancelAnimationFrame(frame)
      panel.remove()
      style.remove()
      try {
        view?.dispose()
        renderer?.dispose()
        renderer?.forceContextLoss()
      } finally {
        if (error) reject(error)
        else resolve()
      }
    }
    function resize() {
      const w = Math.max(innerWidth, 1), h = Math.max(innerHeight, 1)
      const budget = governor.tier === 'performance' ? 960 * 540 : quality.maxPixels
      const ratio = Math.min(devicePixelRatio, quality.pixelRatio, Math.sqrt(budget / (w * h)))
      renderer.setSize(Math.max(1, Math.floor(w * ratio * governor.scale)),
        Math.max(1, Math.floor(h * ratio * governor.scale)), false)
      camera.aspect = w / h
    }
    function setup() {
      view?.dispose()
      view = makeRiverScene(T, scene, camera, { tier: governor.tier, hour, reduced: motion.matches })
      canvas.dataset.tier = governor.tier
      resize()
    }
    function updateLog() {
      button('log').textContent = book.size + '/' + species.length + ' fish · Log'
      const full = book.size === species.length
      find('#river-card').classList.toggle('complete', full)
      find('#river-stamp').textContent = full ? 'All three released · Full card' : 'Best catches this visit'
      find('#river-card').querySelectorAll('output').forEach((stamp, i) => {
        const size = book.get(species[i])
        stamp.textContent = size ? size + ' cm' : '—'
        stamp.classList.toggle('landed', !!size)
      })
    }
    function display() {
      sail.hidden = !!fish
      guide.hidden = !!fish
      tackle.hidden = !fish
      find('#river-speed').textContent = fish ? 'Catch & release' : Math.round(boat.speed * 1.944) + ' kn'
      panel.dataset.phase = fish?.phase || 'ride'
      if (!fish) {
        button('cruise').setAttribute('aria-pressed', String(boat.cruise))
        const gate = boat.racing && channel[boat.gate]
        let title, hint
        if (!boat.racing) {
          const here = fishingSpot(boat)
          const target = riverDestination(boat, book)
          title = target ? riverBearing(boat, target) + ' ' + habitats[target.spot] : habitats[here]
          hint = 'Here · ' + species[here]
        } else if (gate) {
          const arrow = riverBearing(boat, gate)
          const distance = Math.round(Math.hypot(boat.x - gate.x, boat.z - gate.z))
          title = boat.flash > 0 ? 'Through ' + boat.gate + ' of ' + channel.length
            : arrow + ' ' + distance + ' m · ' + boat.gate + '/' + channel.length
          hint = '↙↓↘'.includes(arrow) ? 'Turn back for the gate'
            : boat.gate ? boat.elapsed.toFixed(1) + ' s' : 'Thread the orange buoys'
        } else {
          title = 'Run complete'
          hint = boat.elapsed.toFixed(1) + ' s · Best ' + boat.best.toFixed(1) + ' s'
        }
        if (boat.turn > 0) title = 'Back to the channel'
        find('#river-guide b').textContent = title
        find('#river-guide span').textContent = hint
        return
      }
      const { phase, ease, progress, power, species: name, length, tension, reason } = fish
      const fighting = phase === 'fight'
      const alert = fighting && ease
      const prompts = {
        aim: ['Cast', name + ' · Cast in the gold for a bigger fish.'],
        cast: ['Casting…', 'Watch the float.'],
        wait: ['Wait…', 'Wait for the float to dip.'],
        bite: ['Hook!', 'Bite! Tap now.'],
        fight: [alert ? 'Ease off' : 'Hold to reel', alert ? 'Let it run. Release to lower tension.' : 'Hold to reel. Let go on each run.'],
        away: ['Try again', reason],
        caught: ['Cast again', name + ' · ' + length + ' cm · Released'],
      }
      const [action, tip] = prompts[phase]
      if (button('reel').textContent !== action) button('reel').textContent = action
      if (find('#river-tip').textContent !== tip) find('#river-tip').textContent = tip
      meter.hidden = !fighting && phase !== 'aim'
      meter.dataset.alert = String(!!alert)
      meter.firstElementChild.style.width = (fighting ? tension : power) * 100 + '%'
      line.hidden = !fighting
      line.firstElementChild.style.width = progress * 100 + '%'
    }
    function tick(now) {
      if (!running()) return
      try {
        const ms = previous ? Math.max(0, now - previous) : 0
        const dt = Math.min(.1, ms / 1000)
        previous = now
        if (quality.preset === 'auto' && ms > 0) {
          const change = stepGovernor(governor, ms, now / 1000)
          if (change?.tier) setup()
          else if (change) resize()
        }
        boat = stepBoat(boat, { steer: drag?.steer || +held('right') - +held('left'),
          throttle: drag?.throttle || +held('fast') - +held('stop'), anchored: !!fish }, dt)
        if (boat.best != null) log.best = boat.best
        if (fish) {
          const before = fish.phase
          fish = stepFishing(fish, held('reel'), dt)
          if (fish.phase === 'caught' && before !== 'caught') {
            book.set(fish.species, Math.max(fish.length, book.get(fish.species) || 0))
            updateLog()
          }
        }
        display()
        view.update({ boat, fish, time: boat.time, dt })
        renderer.render(scene, camera)
        frame = requestAnimationFrame(tick)
      } catch (err) { close(err) }
    }
    listen(canvas, 'pointerdown', e => {
      if (!running() || fish || drag || e.button !== 0) return
      canvas.setPointerCapture(e.pointerId)
      drag = { x: e.clientX, y: e.clientY, id: e.pointerId }
    })
    listen(canvas, 'pointermove', e => {
      if (drag?.id === e.pointerId) Object.assign(drag, riverDrag(e.clientX - drag.x, e.clientY - drag.y, innerWidth))
    })
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      listen(canvas, type, e => { if (drag?.id === e.pointerId) drag = null })
    }
    function clear() {
      drag = null
      keys.clear()
      for (const el of panel.querySelectorAll('[data-held]')) delete el.dataset.held
    }
    function activity() {
      cancelAnimationFrame(frame)
      clear()
      previous = 0
      if (running()) frame = requestAnimationFrame(tick)
    }
    function togglePause() {
      paused = !paused
      pauseCard.hidden = !paused
      activity()
      if (paused) {
        button('reset').textContent = boat.racing ? 'Restart run' : 'Start buoy run'
        button('tour').hidden = !boat.racing
        find('#river-course').textContent = 'Six orange gates. Time starts at the first.' +
          (log.best == null ? '' : ' Best ' + log.best.toFixed(1) + ' s')
        button('resume').focus()
      } else canvas.focus()
    }
    function action(id) {
      if (id === 'leave') return close()
      if (id === 'reset' || id === 'tour') {
        fish = null
        boat = id === 'tour' ? createCruise() : { ...createBoat(), best: log.best }
        display()
        return togglePause()
      }
      if (['log', 'pause', 'resume'].includes(id)) return togglePause()
      if (!running()) return
      if (id === 'fish' || id === 'drive') {
        clear()
        fish = fish ? null : createFishing(boat)
        if (!fish) boat.cruise = true
        canvas.focus()
      }
      if (id === 'cruise' && !fish) boat.cruise = !boat.cruise
      if (id === 'reel' && fish) {
        fish = ['caught', 'away'].includes(fish.phase) ? createFishing(boat) : strike(fish)
      }
      display()
    }
    function down(key, id) {
      if (keys.has(key) || !running() || (id === 'reel') !== !!fish) return
      if (id === 'reel' && !held(id)) action(id)
      keys.set(key, id)
      button(id).dataset.held = ''
    }
    function up(key) {
      const id = keys.get(key)
      keys.delete(key)
      if (id && !held(id)) delete button(id).dataset.held
    }
    for (const el of panel.querySelectorAll('button')) {
      const id = el.dataset.do
      if (Object.values(controls).includes(id)) {
        listen(el, 'pointerdown', e => {
          if (e.button !== 0) return
          el.setPointerCapture(e.pointerId)
          down(e.pointerId, id)
        })
        for (const type of ['pointercancel', 'lostpointercapture', 'pointerup']) listen(el, type, e => up(e.pointerId))
        listen(el, 'click', e => { if (e.detail === 0) action(id) })
      } else listen(el, 'click', () => action(id))
    }
    listen(window, 'keydown', e => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.code === 'Tab') return
      const id = controls[e.code]
      const cmd = { KeyF: 'fish', KeyC: 'cruise', KeyP: 'pause', Escape: 'leave' }[e.code]
      if (!id && !cmd) return
      if (e.code === 'Space' && e.target instanceof HTMLButtonElement && e.target !== button('reel')) return
      e.preventDefault()
      e.stopImmediatePropagation()
      if (e.repeat) return
      if (cmd) action(cmd)
      else down(e.code, id)
    }, true)
    listen(window, 'keyup', e => { if (controls[e.code]) up(e.code) }, true)
    listen(window, 'blur', clear)
    listen(window, 'message', e => {
      if (e.source !== window.parent || e.origin !== location.origin || e.data?.type !== 'raffi-world:activity') return
      active = !!e.data.active
      activity()
    })
    listen(panel, 'cancel', e => { e.preventDefault(); close() })
    listen(document, 'visibilitychange', activity)
    listen(canvas, 'webglcontextlost', () => close(new Error('River graphics interrupted')))
    if (signal) listen(signal, 'abort', () => close())
    try {
      document.head.append(style)
      document.body.append(panel)
      updateLog()
      panel.showModal()
      canvas.focus()
      renderer = new T.WebGLRenderer({ canvas, antialias: quality.samples > 0 })
      renderer.toneMapping = T.ACESFilmicToneMapping
      renderer.toneMappingExposure = 1.1
      setup()
      listen(window, 'resize', resize)
      listen(motion, 'change', setup)
      activity()
    } catch (err) { close(err) }
  })
}
