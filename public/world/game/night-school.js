import * as THREE from 'three'
import { bus, state } from '../engine/state.js'
import { INKS, LESSONS, MAX_POINTS, lessonHint, lessonProgress, muralContext, paintGuide, readEdition, requestedWall, wallDraft, wallSites } from './school-core.js'
import { getOutputVolume } from '../engine/audio.js'
import { drawWall, drawStudy, spray } from './school-art.js'

const readings = [
  ['Harvard GSD', 'https://www.gsd.harvard.edu/event/virgil-abloh/'],
  ['RISD', 'https://digitalcommons.risd.edu/visitingartistsandspeakers_video/5/'],
  ['Columbia GSAPP', 'https://www.arch.columbia.edu/events/455-virgil-abloh'],
]
// Both a signed print and the phone map open the corresponding study card.
function cardLink(id) {
  return '/?app=notes&tab=lectures&card=' + encodeURIComponent(id)
}

export function openStudyCard(id) {
  if (window.parent !== window) {
    window.parent.postMessage({ type: 'raffi-world:open-lectures', id }, location.origin)
  } else window.open(cardLink(id), '_blank', 'noopener,noreferrer')
}

const archiveKey = site => 'raffi-world:wall:v1:' + site.id

/** Each edition lives on the actual street. The studio reuses its canvas
 * for a close view. Editing creates a separate proof until the player signs. */
export function initNightSchool(world, scene, collision, callbacks) {
  const sites = wallSites(world)
  const walls = sites.map((site, i) => {
    const canvas = document.createElement('canvas')
    canvas.width = 960
    canvas.height = 480
    let piece = null
    try { piece = readEdition(localStorage.getItem(archiveKey(site))) } catch {}
    drawWall(canvas.getContext('2d'), LESSONS[i], i, piece)
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    const material = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false })
    const geometry = new THREE.BoxGeometry(5.8, 2.9, .18)
    // Wrap a single canvas draw around the wall. The sides sample brick
    // rather than stretching all of the lettering onto a narrow edge.
    const uv = geometry.getAttribute('uv')
    for (let v = 0; v < 16; v++) uv.setXY(v, .01 + .01 * uv.getX(v), .4 + .15 * uv.getY(v))
    const board = new THREE.Mesh(geometry, material)
    const x = site.at.x - Math.sin(site.yaw) * 2.2
    const z = site.at.z - Math.cos(site.yaw) * 2.2
    board.position.set(x, 1.45 + site.base, z)
    board.rotation.y = site.yaw
    board.name = site.id
    scene.add(board)
    collision.add({ type: 'box', tag: 'mural', x, z, hx: 2.9, hz: .09, ry: -site.yaw, height: 2.9 + site.base })
    return { canvas, texture, site, piece, stored: true, credit: !!piece && (piece.credit === true || lessonProgress(i, piece.strokes).passed) }
  })

  const dialog = document.createElement('dialog')
  dialog.id = 'night-school'
  dialog.setAttribute('aria-labelledby', 'ns-title')
  dialog.innerHTML = `
    <header><b>BK / NIGHT SCHOOL</b><span id="ns-credit"></span><button data-act="exit" aria-label="Leave class">×</button></header>
    <p id="ns-route" role="status" hidden></p>
    <div class="ns-sheet">
      <div class="ns-lecture">
        <small id="ns-place"></small>
        <h2 id="ns-title"></h2><p id="ns-copy"></p>
        <details><summary>Sources · Virgil Abloh</summary><div class="ns-links"><a href="https://free-game.virgilabloh.com/" target="_blank" rel="noopener noreferrer">FREE GAME ↗</a>
          <a id="ns-source" target="_blank" rel="noopener noreferrer"></a>
          <a href="https://www.theshed.org/program/602-virgil-abloh-the-codes" target="_blank" rel="noopener noreferrer">The Codes ↗</a></div></details>
      </div>
      <div class="ns-proof"><canvas tabindex="0" width="960" height="480" aria-label="Spray wall. Drag to paint, or use the arrow keys and hold Space."></canvas><img hidden alt="Your Night School field sheet"></div>
      <div class="ns-tools">
        <div id="ns-inks" role="group" aria-label="Paint"></div>
        <div id="ns-caps" role="group" aria-label="Nozzle"></div>
        <button data-act="undo">Undo</button>
        <button data-act="name" title="Change your print name"></button>
      </div>
      <div id="ns-progress" role="status" hidden></div>
      <p id="ns-task" aria-live="polite"></p>
      <footer></footer>
    </div>`
  document.body.append(dialog)
  const get = selector => dialog.querySelector(selector)
  const embedded = !!window.parent && window.parent !== window
  const lectures = document.createElement('a')
  lectures.textContent = 'Open card in Notes ↗'
  lectures.href = '/?app=notes&tab=lectures'
  lectures.target = '_blank'
  lectures.rel = 'noopener noreferrer'
  if (embedded) lectures.onclick = event => {
    event.preventDefault()
    openStudyCard(wall.site.id)
  }
  const view = get('canvas'), ctx = view.getContext('2d')
  const layer = document.createElement('canvas')
  layer.width = view.width
  layer.height = view.height
  const paint = layer.getContext('2d')
  let index, wall, lesson, draft, phase, ink = 0, cap = 1, cursor, active, pointer
  let pendingRoute
  function route(site) {
    if (callbacks.route(site) === false) bus.emit('toast', 'Finish your activity and step outside to map a wall.')
  }
  // Notes may return to an existing game. Never discard an unsigned print.
  if (embedded) window.addEventListener('message', event => {
    if (event.source !== window.parent || event.origin !== location.origin) return
    const site = requestedWall(event.data, sites)
    if (!site) return
    if (!dialog.open) { route(site); return }
    // "Open wall" on an earned card returns to the visitor's actual piece
    // for the follow-up exercise. A live draft always takes priority.
    pendingRoute = site === wall.site ? null : site
    if (!pendingRoute && wall.credit && (phase === 'show' || phase === 'proof')) revise()
    get('#ns-route').hidden = !pendingRoute
    if (get('#ns-map')) get('#ns-map').hidden = !!pendingRoute
    get('#ns-route').textContent = pendingRoute ? 'Back on the street, follow the map to ' + site.short + '.' : ''
  })
  let playback
  function stopStudy() {
    playback?.close().catch(() => {})
    playback = null
  }
  // The city mix is suspended while a dialog is open. A single short
  // instrument plays the lengths of the horizontal treads in the drawing.
  function playSteps() {
    const volume = getOutputVolume()
    if (!volume || !window.AudioContext) return
    try {
      const audio = playback = new AudioContext()
      const start = audio.currentTime + .025
      for (let i=0; i<4; i++) {
        const x = lesson.path[i * 2][0]
        const at = start + (x - lesson.path[0][0]) / 500
        const end = at + (lesson.path[i * 2 + 1][0] - x) / 500
        const osc = audio.createOscillator()
        osc.type = 'triangle'
        osc.frequency.value = [98, 116.54, 146.83, 174.61][i]
        const amp = audio.createGain()
        amp.gain.setValueAtTime(0, at)
        amp.gain.linearRampToValueAtTime(.18 * volume, at + .01)
        amp.gain.exponentialRampToValueAtTime(.0001, end)
        osc.connect(amp).connect(audio.destination)
        if (i === 3) osc.onended = () => { if (playback === audio) stopStudy() }
        osc.start(at)
        osc.stop(end)
      }
    } catch { stopStudy() }
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopStudy() })
  const button = (parent, label, click, primary = false) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.textContent = label
    if (primary) b.className = 'ns-primary'
    b.onclick = click
    parent.append(b)
    return b
  }
  const enrolled = () => walls.filter(w => w.credit).length
  const nextWall = () => walls.find(w => !w.credit)
  function close() {
    active = pointer = null
    stopStudy()
    dialog.close()
    callbacks.resume()
    if (pendingRoute) route(pendingRoute)
    pendingRoute = null
    get('#ns-route').hidden = true
  }
  function revise() {
    draft = wallDraft(wall.piece, { revise: true })
    end()
    cursor = null
    show('paint')
  }
  function show(what) {
    stopStudy()
    phase = what
    const editing = phase === 'paint'
    dialog.dataset.phase = phase
    dialog.setAttribute('aria-labelledby', editing ? 'ns-progress' : 'ns-title')
    get('.ns-proof img').hidden = true
    view.hidden = false
    view.tabIndex = editing ? 0 : -1
    get('.ns-tools').hidden = !editing
    get('#ns-progress').hidden = !editing
    get('details').open = false
    get('.ns-lecture').hidden = editing
    get('#ns-credit').textContent = enrolled() + ' / ' + walls.length + ' WALL CARDS'
    get('#ns-place').textContent = 'STREET DESIGN  /  ' + wall.site.short.toUpperCase()
    get('#ns-title').textContent = lesson.title
    get('#ns-copy').textContent = lesson.lesson
    const [source, url] = readings[index]
    get('#ns-source').textContent = source + ' lecture ↗'
    get('#ns-source').href = url
    const footer = get('footer')
    footer.replaceChildren()
    if (editing) {
      button(footer, 'Lesson', () => show('class'))
      button(footer, 'Sign wall', sign, true).id = 'ns-sign'
      redraw()
      view.focus()
    } else {
      if (phase === 'class') {
        let flipped = false
        drawStudy(ctx, lesson, index, flipped)
        const toggle = button(footer, lesson.flip, () => {
          flipped = !flipped
          toggle.textContent = flipped ? 'Original' : lesson.flip
          get('#ns-copy').textContent = flipped ? lesson.study : lesson.lesson
          drawStudy(ctx, lesson, index, flipped)
          stopStudy()
          if (index === 0 && flipped) playSteps()
        })
      } else ctx.drawImage(wall.canvas, 0, 0)
      const next = nextWall()
      const credit = wall.credit
      const task = get('#ns-task')
      const resume = wall.piece && !draft.strokes.length
      if (phase === 'show') {
        get('#ns-title').textContent = lesson.names[wall.piece.name] + ' / ' + wall.piece.issue
        get('#ns-copy').textContent = (!wall.stored ? 'Saved for this visit only. ' : 'Signed on this device. ') +
          (!next ? 'Three wall cards earned. Print the set.' : credit ? lesson.title + ' is yours.' : 'Free paint. Finish the challenge for the card.')
        task.textContent = credit ? (wall.stored || embedded ? 'Study card earned' : 'Card in this tab only') :
          lessonHint(index, lessonProgress(index, wall.piece.strokes))
      } else if (credit) task.textContent = 'Wall complete'
      else if (resume) task.textContent = 'Continue your signed print. ' + lessonHint(index, lessonProgress(index, wall.piece.strokes))
      else task.textContent = lesson.task + ' Sign for a study card in Notes.'
      if (credit && (wall.stored || embedded)) {
        lectures.href = cardLink(wall.site.id)
        task.append(' · ', lectures)
      }
      if (phase === 'show') {
        button(footer, next ? 'Print PNG' : 'Print set', proof)
        if (!credit) button(footer, 'Finish brief', revise)
        if (credit && next) {
          const map = button(footer, 'Map ' + next.site.short, () => { pendingRoute = next.site; close() })
          map.id = 'ns-map'
          map.hidden = !!pendingRoute
        }
        button(footer, 'Back to street', close, true).focus()
      } else {
        if (resume) {
          button(footer, 'View print', () => show('show'))
          button(footer, 'New print', () => show('paint'))
          button(footer, credit ? 'Edit print' : 'Finish brief', revise, true).focus()
        } else {
          button(footer, draft.strokes.length ? 'Continue' : 'Spray paint', () => show('paint'), true).focus()
        }
      }
    }
  }
  function sign() {
    if (!draft.strokes.length) return
    wall.credit ||= lessonProgress(index, draft.strokes).passed
    draft.credit = wall.credit
    wall.piece = draft
    wall.stored = true
    const edition = JSON.stringify(draft)
    try { localStorage.setItem(archiveKey(wall.site), edition) } catch { wall.stored = false }
    // Send the signed strokes too. Notes may have no storage or an older print.
    if (wall.credit && embedded) window.parent.postMessage({
      type: 'raffi-world:lecture', wall: { id: wall.site.id, edition },
    }, location.origin)
    drawWall(wall.canvas.getContext('2d'), lesson, index, draft)
    wall.texture.needsUpdate = true
    show('show')
  }
  function proof() {
    const prints = nextWall() ? [wall] : walls
    const paper = document.createElement('canvas')
    paper.width = 1040
    paper.height = 120 + prints.length * 520
    const p = paper.getContext('2d')
    p.fillStyle = '#f8f0db'
    p.fillRect(0,0,paper.width,paper.height)
    p.fillStyle = '#121829'
    p.font = '900 32px monospace'
    p.fillText('RAFFI WORLD   /   BROOKLYN NIGHT SCHOOL',40,62)
    prints.forEach((w,i) => p.drawImage(w.canvas,40,103+520*i))
    phase = dialog.dataset.phase = 'proof'
    dialog.setAttribute('aria-labelledby', 'ns-task')
    get('.ns-lecture').hidden = true
    view.hidden = true
    const print = get('.ns-proof img')
    print.src = paper.toDataURL('image/png')
    print.hidden = false
    get('#ns-task').textContent = 'Your field sheet · ' + prints.map(w => w.site.short).join(' / ')
    const footer = get('footer')
    footer.replaceChildren()
    button(footer, 'Back', () => show('show'))
    const save = document.createElement('a')
    save.download = 'night-school-' + (prints.length > 1 ? 'series' : wall.site.id) + '.png'
    save.href = print.src
    save.textContent = 'Save PNG'
    footer.append(save)
    save.focus()
  }
  function refresh() {
    ctx.drawImage(layer,0,0)
    const progress = lessonProgress(index, draft.strokes)
    const { marks, count } = progress
    lesson.path.forEach(([x,y],i) => {
      if (marks[i]) return
      ctx.beginPath()
      ctx.arc(x,y,24,0,Math.PI*2)
      ctx.lineWidth = 3
      ctx.strokeStyle = '#fff2bb'
      ctx.stroke()
    })
    if (cursor) {
      ctx.strokeStyle = '#fff'
      ctx.lineWidth = 2
      ctx.strokeRect(cursor[0]-11,cursor[1]-11,22,22)
    }
    const full = count >= MAX_POINTS || draft.strokes.length >= 240
    const guide = paintGuide(index, progress, wall.credit, full)
    get('#ns-sign').disabled = !count
    // Announce newly hit marks once, not on every pointer move.
    for (const [id, text] of [['#ns-progress', guide.status], ['#ns-sign', guide.sign], ['#ns-task', guide.hint]]) {
      if (get(id).textContent !== text) get(id).textContent = text
    }
    get('#ns-progress').dataset.ready = String(progress.passed)
  }
  function tools() {
    for (const [id,n] of [['inks',ink],['caps',cap]]) {
      Array.from(get('#ns-'+id).children).forEach((b,i) => b.setAttribute('aria-pressed',String(i===n)))
    }
    get('[data-act=name]').textContent = 'Name · ' + lesson.names[draft.name]
    get('[data-act=undo]').disabled = !draft.strokes.length
  }
  function redraw() {
    drawWall(paint, lesson, index, draft, true)
    tools()
    refresh()
  }
  const end = () => { active = pointer = null }
  function dot(x,y) {
    if (phase !== 'paint') return
    const { count } = lessonProgress(index, draft.strokes)
    if (count >= MAX_POINTS || (!active && draft.strokes.length >= 240)) return
    if (!active) {
      draft.strokes.push(active = { ink, cap, points: [] })
      tools()
    }
    const pts = active.points, prev = pts.length
    x = Math.max(0,Math.min(960,Math.round(x)))
    y = Math.max(62,Math.min(392,Math.round(y)))
    const fromX = pts.at(-2) ?? x, fromY = pts.at(-1) ?? y
    const steps = Math.max(1, Math.ceil(Math.hypot(fromX-x,fromY-y) / 6))
    for (let j=1; j<=steps && count+j<=MAX_POINTS; j++) {
      pts.push(Math.round(fromX+(x-fromX)*j/steps),Math.round(fromY+(y-fromY)*j/steps))
    }
    spray(paint,active,prev)
    refresh()
  }
  function move(e) {
    if (pointer !== e.pointerId) return
    const r = view.getBoundingClientRect()
    dot((e.clientX-r.left)*960/r.width,(e.clientY-r.top)*480/r.height)
  }
  view.onpointerdown = e => {
    if (phase !== 'paint' || pointer !== null || e.button !== 0) return
    view.focus()
    cursor = null
    pointer = e.pointerId
    view.setPointerCapture(pointer)
    move(e)
  }
  view.onpointermove = move
  view.onpointerup = view.onpointercancel = view.onlostpointercapture = e => { if (e.pointerId === pointer) end() }
  view.onblur = end
  dialog.onkeydown = e => {
    e.stopPropagation()
    if (phase !== 'paint' || e.target !== view) return
    if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space'].includes(e.code)) return
    e.preventDefault()
    cursor ||= [480,230]
    const [x,y] = cursor
    cursor = [
      Math.max(0,Math.min(960,x+12*((e.code==='ArrowRight')-(e.code==='ArrowLeft')))),
      Math.max(62,Math.min(392,y+12*((e.code==='ArrowDown')-(e.code==='ArrowUp')))),
    ]
    if (e.code === 'Space' || active) dot(...cursor)
    else refresh()
  }
  dialog.onkeyup = e => { if (e.code === 'Space') end(); e.stopPropagation() }
  dialog.oncancel = e => { e.preventDefault(); close() }
  get('[data-act=exit]').onclick = close
  get('[data-act=name]').onclick = () => { draft.name = (draft.name + 1) % lesson.names.length; redraw() }
  get('[data-act=undo]').onclick = () => { end(); draft.strokes.pop(); redraw() }
  INKS.forEach((color,i) => {
    const b = button(get('#ns-inks'), '', () => { ink = i; tools() })
    b.style.background = color
    b.setAttribute('aria-label',['Orange','Yellow','Mint','Blue','Chalk','Black'][i])
  })
  ;['Fine','Mid','Fat'].forEach((name,i) => button(get('#ns-caps'),name,() => { cap = i; tools() }))
  return {
    get active() { return dialog.open },
    courses() {
      return walls.map(({ site, piece, credit, stored }, i) => ({
        site, credit, title: LESSONS[i].title, issue: piece?.issue,
        task: piece && !credit ? lessonHint(i, lessonProgress(i, piece.strokes)) : LESSONS[i].task,
        canRead: credit && (stored || embedded),
        mapWall: () => route(site),
      }))
    },
    context() { return muralContext(state, sites) },
    open(site) {
      index = sites.indexOf(site)
      if (index < 0 || dialog.open) return
      callbacks.pause()
      wall = walls[index]
      lesson = LESSONS[index]
      draft = wallDraft(wall.piece)
      end()
      cursor = null
      dialog.showModal()
      show('class')
    },
  }
}
