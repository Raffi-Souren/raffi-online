/**
 * RAFFI WORLD — a crate you can put your hands in. Flip through it with a
 * drag, the wheel or the arrows, and pull what stops you. Three people have
 * one: Bea, with her father's three takes in among the rare ones; Lorna, whose
 * husband put everything back in the wrong jacket; and Bea again at closing,
 * when nobody can remember what it is called.
 */
import { data } from '../engine/state.js'
import { loopBeat, playSfx, setLoopPart } from '../engine/audio.js'
import { cleanChain, counterBeat, HOLE, jacketTarget, makeChain, makeTakes, openJacket, PATIENCE, TAKES, takeFit, takeGuide, takeLoop, tipFor } from './dig-core.js'
import { digPanel, el, fill, lines, pick, record, sleeve } from './dig-kit.js'

// --------------------------------------------------------------- the crate ---

/** `cards`: [{ art, name, note }]. Calls `onFront(card)` as they pass and `onPull(card)` when one comes out. */
export function flipCrate(host, cards, { tag = 'B-SIDE', onFront, onPull }) {
  const root = el('div', 'crate', `<div class="crate-back"></div><div class="crate-sleeves"></div><div class="crate-board"><i></i><b>${tag}</b><i></i></div>`)
  const caption = el('p', 'crate-front')
  caption.setAttribute('aria-live', 'polite')
  host.append(root, caption)
  const rack = root.querySelector('.crate-sleeves')
  const made = cards.map(({ art }) => { const card = el('div', 'crate-sleeve'); card.append(sleeve(el('img'), art)); rack.append(card); return card })
  let at = 0
  let shown = -0.9
  let last = -1
  let drag = null

  function front() {
    if (last === at) return
    last = at
    const { name, note } = cards[at]
    caption.replaceChildren(el('b', '', ''), el('span'), el('small', '', `${at + 1} / ${cards.length}`))
    caption.firstChild.textContent = name
    caption.children[1].textContent = note || ''
    onFront?.(cards[at])
  }
  function go(to) {
    const next = Math.max(0, Math.min(cards.length - 1, to))
    if (next !== at) playSfx('step', { gain: 0.5, rate: 1.7 + (next % 3) * 0.12 })
    at = next
    front()
  }
  const pull = () => onPull(cards[at])
  function paint() {
    made.forEach((card, i) => {
      const d = i - shown
      const hidden = d > 7 || d < -2.5
      card.style.visibility = hidden ? 'hidden' : 'visible'
      if (hidden) return
      const over = Math.max(0, Math.min(1, -d))
      const back = Math.max(0, d)
      card.style.transform = `translate3d(0, ${over * 16 - back * 5.4}%, ${over * 20 - back * 26}px) rotateX(${(8 - over * 86).toFixed(1)}deg)`
      card.style.filter = `brightness(${(1 - Math.min(0.66, back * 0.14) - over * 0.35).toFixed(2)})`
      card.style.zIndex = 100 - i
      card.style.opacity = d < -1 ? Math.max(0, 1 - (-d - 1)).toFixed(2) : 1
    })
  }
  root.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button) return
    event.preventDefault()
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, from: at, moved: false }
    try { root.setPointerCapture(event.pointerId) } catch {}
  })
  root.addEventListener('pointermove', (event) => {
    if (drag?.id !== event.pointerId) return
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y
    const along = Math.abs(dx) > Math.abs(dy) ? -dx : dy
    if (Math.abs(along) > 9) drag.moved = true
    if (drag.moved) go(drag.from + Math.round(along / 42))
  })
  const letGo = (event) => {
    if (drag?.id !== event.pointerId) return
    const { moved } = drag
    drag = null
    if (!moved && event.type === 'pointerup') pull()
  }
  root.addEventListener('pointerup', letGo)
  root.addEventListener('pointercancel', letGo)
  let rolled = 0
  root.addEventListener('wheel', (event) => {
    event.preventDefault()
    rolled += event.deltaY + event.deltaX
    if (Math.abs(rolled) < 40) return
    go(at + Math.sign(rolled))
    rolled = 0
  }, { passive: false })
  front()
  paint()
  return {
    root, caption,
    move: (by) => go(at + by), pull,
    get card() { return cards[at] },
    show(visible) { root.hidden = caption.hidden = !visible },
    update(dt) {
      const gap = at - shown
      if (Math.abs(gap) < 0.002) return
      shown += gap * Math.min(1, dt * 14)
      paint()
    },
  }
}
const FLIPS = { ArrowRight: 1, ArrowDown: 1, KeyD: 1, KeyS: 1, ArrowLeft: -1, ArrowUp: -1, KeyA: -1, KeyW: -1 }
const PAD_FLIPS = { right: 1, down: 1, left: -1, up: -1 }

/** The keys and buttons of any open crate. `crate()` is null while a record is out. */
const flipping = (crate) => ({
  onKey(event, down) {
    // E opens the crate in the world. Keep it usable on the record and
    // the confirmation, even after a pointer tap moved keyboard focus.
    if (event.code === 'KeyE') {
      const primary = document.querySelector('.dig .panel-buttons button.primary')
      if (!primary) return false
      if (down && !event.repeat) primary.click()
      return true
    }
    const by = FLIPS[event.code]
    if (!by || !crate()) return false
    if (down) crate().move(by)
    return true
  },
  onPad(name, down) {
    if (!down || !PAD_FLIPS[name] || !crate()) return false
    crate().move(PAD_FLIPS[name])
    return true
  },
})
const crateButtons = (crate, label = 'Pull it') => [
  { id: 'crate-prev', html: '‹', label: 'Flip back', onPress: () => crate.move(-1) },
  { id: 'crate-pull', label, primary: true, onPress: () => crate.pull() },
  { id: 'crate-next', html: '›', label: 'Flip on', onPress: () => crate.move(1) },
]

/** A record out of the crate: its sleeve, the disc on its way out, and what there is to know. */
function pulled({ art, name, by, detail, copy }) {
  const root = el('div', 'pulled', '<div class="pulled-disc"></div><div class="pulled-sleeve"></div><div class="pulled-words"><b></b><span></span><p></p><q></q></div>')
  root.querySelector('.pulled-sleeve').append(sleeve(el('img'), art))
  root.querySelector('b').textContent = name
  root.querySelector('span').textContent = by || ''
  root.querySelector('p').textContent = detail || ''
  root.querySelector('q').textContent = copy || ''
  return root
}
/** A real record's own facts, and what Bea has written on this copy's bag. */
export const pressing = (item) => ({ art: item.id, name: item.title, by: `${item.by} · ${item.label}, ${item.year}`, detail: item.rare, copy: item.copy })

// --------------------------------------------------------------- Bea: takes ---

/** Ray's part as it goes round: hollow where the band left room, solid where this take plays. */
function groove(take) {
  const row = (note) => 106 - (note + 6) * 5
  const bar = (kind) => ([step, note]) => `<rect class="${kind}" x="${step * 10 + 1.4}" y="${row(note)}" width="14" height="10" rx="2.5"/>`
  const fits = new Set(HOLE.map(String))
  const root = el('div', 'groove', `<svg viewBox="0 0 326 120" aria-hidden="true">${[0, 1, 2, 3, 4, 5, 6, 7].map((beat) => `<path class="beat" d="M${beat * 40 + 1} 2V118"/>`).join('')}${
    TAKES[take].line.map((note) => bar(fits.has(String(note)) ? 'fits' : 'misses')(note)).join('')}${HOLE.map(bar('hole')).join('')}<path class="head" d="M0 0V120"/></svg>`)
  const guide = takeGuide(TAKES[take].line)
  const status = el('div', 'groove-guide')
  status.dataset.cue = guide.cue
  status.textContent = lines('takes').guide[guide.cue] + ' · ' + guide.matched + '/' + guide.total
  root.append(status)
  const head = root.querySelector('.head')
  return { root, update() { head.setAttribute('transform', `translate(${(((loopBeat() % 8) + 8) % 8) * 40} 0)`) } }
}

let shown = null
export const closeCrate = () => shown?.close()

export function openTakes(stop, done) {
  const say = lines('takes')
  const cards = makeTakes(data.crate.records.map(({ id }) => id), stop?.seed || 'ray').map((card) => {
    if (card.take) return { ...card, name: '“' + data.crate.whites[Number(card.art.at(-1))] + '”', note: 'White label, in marker' }
    const { title, by } = record(card.art)
    return { ...card, name: title, note: by }
  })
  let tries = 0
  let out = null
  let line = null
  let met = false
  const panel = shown = digPanel({
    id: 'dig-takes', place: 'B-SIDE RECORDS · BEA', title: 'Find Ray’s bass', done,
    ...flipping(() => (out ? null : crate)),
    update(dt) { crate.update(dt); line?.update() },
    onClose: () => { shown = null },
  })
  const crate = flipCrate(panel.stage, cards, { onPull: pull, onFront(card) {
    if (card.take) panel.say(say.tip)
    else if (met || tries) panel.say(say.open)
  } })
  setLoopPart('counter', counterBeat())
  panel.say(say.open)
  panel.wait(6.5, () => { if (!out && !tries) panel.say(say.tip) })
  panel.buttons(crateButtons(crate))

  function pull(card) {
    playSfx('ui', { rate: 0.8 })
    crate.show(false)
    if (card.take) {
      line = groove(card.take)
      out = pulled({ art: card.art, name: card.name, by: 'Ray, in the back room, 1977' })
      out.classList.add('playing')
      out.querySelector('.pulled-words').append(line.root)
      setLoopPart('take', takeLoop(TAKES[card.take].line))
      panel.say(say.playing)
    } else {
      out = pulled(pressing(record(card.art)))
      panel.say(met ? fill(say.stranger, { title: card.name }) : say.stand)
      met = true
    }
    panel.stage.append(out)
    panel.buttons([
      { id: 'crate-back', label: 'Put it back', primary: !card.take, onPress: putBack },
      ...(card.take ? [{ id: 'crate-keep', label: 'That’s the one', primary: true, onPress: () => keep(card) }] : []),
    ])
  }
  function putBack() {
    out?.remove()
    out = line = null
    setLoopPart('take', null)
    crate.show(true)
    panel.buttons(crateButtons(crate))
  }
  function keep(card) {
    tries++
    if (takeFit(TAKES[card.take].line) < 1) {
      playSfx('ui', { rate: 0.55 })
      panel.say(say[card.take])
      putBack()
      return
    }
    const clean = tries === 1
    playSfx('pickup')
    out.classList.add('won')
    panel.say(clean ? say.clean : say.won)
    panel.buttons([{ id: 'dig-take', label: 'Take the bass', primary: true, onPress: () => panel.answer({ part: 0, clean, tries }) }])
  }
}

// ------------------------------------------------------ Lorna: wrong jackets ---

export function openChain(stop, done) {
  const say = lines('chain')
  const name = (id) => (id === 'strut' ? 'Union St Strut' : record(id).title)
  const chain = makeChain(data.crate.jackets.map(({ id }) => id), stop?.seed || 'walt')
  const cards = chain.cards.map(({ art }) => ({ art, name: name(art), note: art === 'strut' ? 'The Union Street Regulars' : record(art).by }))
  let out = null
  const panel = shown = digPanel({
    id: 'dig-chain', place: 'LORNA’S STOOP', title: 'Find Walt’s keys', done,
    ...flipping(() => (out ? null : crate)),
    update(dt) { crate.update(dt) },
    onClose: () => { shown = null },
  })
  function nextSleeve(wasted = false) {
    const target = jacketTarget(chain)
    if (target) panel.say(fill(wasted ? say.wasted : say.next, { title: name(target) }))
  }
  const crate = flipCrate(panel.stage, cards, { tag: 'WALT’S', onPull: look, onFront() {
    if (chain.opened.length) nextSleeve()
  } })
  panel.say(say.open)
  panel.wait(6.5, () => { if (!out && !chain.opened.length) panel.say(say.tip) })
  panel.buttons(crateButtons(crate, 'Look inside'))

  function look({ art }) {
    const { inside, found, wasted } = openJacket(chain, art)
    playSfx('ui', { rate: found ? 1.2 : 0.8 })
    crate.show(false)
    out = pulled({ art, name: name(inside), by: 'is what’s in the “' + name(art) + '” jacket' })
    out.classList.add('peek')
    // The label in the middle is the record's own: the next jacket to look for.
    out.querySelector('.pulled-disc').append(sleeve(el('img'), inside))
    panel.stage.append(out)
    if (found) {
      const clean = cleanChain(chain)
      out.classList.add('won')
      playSfx('pickup')
      panel.say(clean ? say.clean : say.won)
      panel.buttons([{ id: 'dig-take', label: 'Take the keys', primary: true, onPress: () => panel.answer({ part: 1, clean, tries: chain.opened.length }) }])
      return
    }
    nextSleeve(wasted)
    panel.buttons([{ id: 'crate-back', label: 'Put it back', primary: true, onPress() {
      out.remove()
      out = null
      crate.show(true)
      panel.buttons(crateButtons(crate, 'Look inside'))
    } }])
  }
}

// ------------------------------------------------------------- closing time ---

/** Bea's counter at the end of the day. `day` is { crate, wants } from makeCustomers; answers { finds, tips }. */
export function openClosing(day, found, done) {
  const say = lines('closing')
  const cards = day.crate.map((id) => ({ art: id, name: record(id).title, note: record(id).by }))
  const finds = []
  let tips = 0
  let turn = 0
  let wrong = 0
  let time = 0
  let out = null
  const panel = shown = digPanel({
    id: 'dig-closing', place: 'B-SIDE RECORDS · CLOSING', title: 'What’s it called?', music: false, done: () => done({ finds, tips }), exit: 'Leave',
    ...flipping(() => (out ? null : crate)),
    update(dt) {
      crate.update(dt)
      if (out) return
      time += dt
      fuse.style.transform = `scaleX(${Math.max(0, 1 - time / PATIENCE)})`
      if (time >= PATIENCE) next(say.gone)
    },
    onClose: () => { shown = null },
  })
  const ask = el('div', 'closing-ask', '<small></small><p></p><i></i>')
  const fuse = ask.querySelector('i')
  panel.stage.append(ask)
  const crate = flipCrate(panel.stage, cards, { onPull: hand })
  panel.stage.classList.add('asked')
  greet(say.open)

  function greet(line) {
    time = wrong = 0
    ask.hidden = false
    ask.querySelector('small').textContent = `CUSTOMER ${turn + 1} OF ${day.wants.length}`
    ask.querySelector('p').textContent = '“' + record(day.wants[turn]).ask + '”'
    panel.say(line)
    panel.buttons(crateButtons(crate, 'This one?'))
  }
  function hand({ art }) {
    if (art !== day.wants[turn]) {
      playSfx('ui', { rate: 0.6 })
      panel.say(pick(say.wrong, wrong++))
      return
    }
    playSfx('pickup')
    const tip = tipFor(time, wrong)
    tips += tip
    finds.push(art)
    crate.show(false)
    ask.hidden = true
    out = pulled(pressing(record(art)))
    out.classList.add('won')
    panel.stage.append(out)
    panel.say(`${pick(say.right, turn)} +$${tip}${found.includes(art) ? '' : ' · ' + say.book}`)
    const lastOne = turn === day.wants.length - 1
    panel.buttons([{ id: 'closing-next', label: lastOne ? 'Lock up' : 'Next customer', primary: true, onPress: () => next(' ') }])
  }
  function next(line) {
    out?.remove()
    out = null
    turn++
    if (turn >= day.wants.length) { panel.answer(true); return }
    crate.show(true)
    greet(line === ' ' ? '' : line)
  }
}

/** Raffi's own records, on loan to the shop: nothing to win, just a good shelf. */
export function openShelf(done) {
  const cards = data.crate.records.filter(({ own }) => own)
    .sort((a, b) => !!b.front - !!a.front).map(({ id, title, by }) => ({ art: id, name: title, note: by }))
  let out = null
  const panel = shown = digPanel({
    id: 'dig-shelf', place: 'B-SIDE RECORDS', title: 'Raffi’s shelf', music: false, exit: 'Leave', done,
    ...flipping(() => (out ? null : crate)),
    update(dt) { crate.update(dt) },
    onClose: () => { shown = null },
  })
  const crate = flipCrate(panel.stage, cards, { tag: 'RAFFI’S', onPull: look })
  shelf()
  function shelf() {
    out?.remove()
    out = null
    crate.show(true)
    panel.say(lines('shop').own)
    panel.buttons(crateButtons(crate))
  }
  function look({ art }) {
    const item = record(art)
    playSfx('ui', { rate: 0.8 })
    crate.show(false)
    out = pulled(pressing(item))
    out.classList.add('playing')
    panel.stage.append(out)
    panel.say('')
    panel.buttons([
      { id: 'crate-back', label: 'Put it back', primary: true, onPress: shelf },
      { id: 'book-read', label: 'Read about it ↗', onPress: () => window.open(item.source, '_blank', 'noopener') },
    ])
  }
}

/** Everything you have found for somebody, and gaps for the rest. */
export function openBook(found, done) {
  const { records } = data.crate
  let out = null
  const panel = shown = digPanel({ id: 'dig-book', place: 'B-SIDE RECORDS', title: `The rare book · ${found.length} of ${records.length}`, music: false, exit: 'Close', done, onClose: () => { shown = null } })
  const grid = el('div', 'rare-book')
  panel.stage.append(grid)
  for (const item of records) {
    const have = found.includes(item.id)
    const cell = el('button', (have ? 'have' : '') + (item.own ? ' own' : ''))
    cell.type = 'button'
    if (have) cell.append(sleeve(el('img'), item.id))
    else cell.textContent = '?'
    cell.setAttribute('aria-label', have ? `${item.title}, ${item.by}` : 'Not found yet')
    cell.addEventListener('click', () => (have ? open(item) : panel.say('Somebody asked for this one: “' + item.ask + '”')))
    grid.append(cell)
  }
  shelf()
  function shelf() {
    out?.remove()
    out = null
    grid.hidden = false
    panel.say(found.length === records.length ? lines('closing').all : found.length ? 'Real records, all of them rare. A gold edge means it’s off Raffi’s own shelf.' : 'Help a customer at closing and it goes in here.')
    panel.buttons([])
  }
  function open(item) {
    grid.hidden = true
    out = pulled(pressing(item))
    panel.stage.append(out)
    panel.say('')
    panel.buttons([
      { id: 'book-back', label: 'Back to the book', primary: true, onPress: shelf },
      { id: 'book-read', label: 'Read about it ↗', onPress: () => window.open(item.source, '_blank', 'noopener') },
    ])
  }
}
