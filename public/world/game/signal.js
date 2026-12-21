import { playSfx } from '../engine/audio.js'
import { createPatch, jackLabel, tracePatch, rotateJack, patchHint } from './signal-core.js'

let panel = null

export function closePatch() {
  panel?.close()
  panel?.remove()
  panel = null
}

export function openPatch(finale, done) {
  closePatch()
  const patch = createPatch(finale)
  const el = document.createElement('dialog')
  panel = el
  el.id = 'relay'
  el.setAttribute('aria-labelledby', 'patch-title')
  el.innerHTML = `
    <article>
      <header><span>MNFR &nbsp; / &nbsp; ${finale ? 'ROOF LINK' : 'TAPE ROOM'} &nbsp;·&nbsp; 0${finale ? 2 : 1}</span>
      <button type="button" id="relay-exit">Quit job</button></header>
      <h1 id="patch-title">${finale ? 'Light up Brooklyn' : 'Recover the set'}</h1>
      <p>Turn the cables to join the gold input to the blue socket.</p>
      <section>
        <div id="patch-board" role="group" aria-label="Cable switches, three rows of three"></div>
        <div class="plug source" style="top:${patch.start === 6 ? 83.33 : 50}%">IN</div>
        <div class="plug target">FM</div>
      </section>
      <footer><span role="status" id="relay-status"></span><button type="button" id="relay-hint">Hint</button></footer>
      <button type="button" id="relay-send" disabled>${finale ? 'Go live' : 'Save tape'} &nbsp; →</button>
    </article>`
  const get = id => el.querySelector('#relay-' + id)
  const buttons = patch.board.map((_, i) => {
    const jack = document.createElement('button')
    jack.type = 'button'
    jack.dataset.jack = i
    jack.addEventListener('click', () => {
      patch.board[i] = rotateJack(patch.board[i])
      hint = false
      paint(true)
    })
    el.querySelector('#patch-board').append(jack)
    return jack
  })
  let hint = false
  function paint(sound) {
    const { lit, connected } = tracePatch(patch)
    el.classList.toggle('live', connected)
    get('send').disabled = !connected
    get('hint').hidden = connected
    get('status').textContent = connected ? '●  Union St Strut · linked' :
      hint ? 'Turn the striped cable' : lit.size ? 'Signal · ' + lit.size + ' linked' : 'Start at IN'
    buttons.forEach((button, i) => {
      const mask = patch.board[i]
      const hot = lit.has(i)
      button.classList.toggle('linked', hot)
      button.classList.toggle('hinted', hint && i === patchHint(patch))
      button.setAttribute('aria-label', `Cable ${i + 1}, ${jackLabel(mask)}${hot ? ', live' : ''}${patch.start === i ? ', input on left' : i === 5 ? ', output on right' : ''}`)
      const direction = [3, 6, 12, 9].indexOf(mask)
      const path = direction === -1 ? 'M24 0V48' : 'M24 0V10Q24 24 38 24H48'
      const angle = direction === -1 ? (mask === 5 ? 0 : 90) : direction * 90
      button.innerHTML = `<svg aria-hidden="true" viewBox="0 0 48 48"><g transform="rotate(${angle} 24 24)" fill="none"><path d="${path}" stroke="#050d18" stroke-width="10"/><path d="${path}" stroke="currentColor" stroke-width="6"/><path d="${path}" stroke="#fff" stroke-opacity=".45" stroke-width="1.4"/></g></svg>`
    })
    if (sound) playSfx('pickup', { rate: connected ? 1.35 : .48 + lit.size * .075, gain: connected ? .62 : .23 })
  }
  function finish(ok) {
    closePatch()
    done(ok)
  }
  el.oncancel = e => { e.preventDefault(); finish(false) }
  el.onkeydown = e => {
    e.stopPropagation()
    const i = buttons.indexOf(e.target)
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowUp: -3, ArrowDown: 3 }[e.key]
    if (i >= 0 && step) {
      e.preventDefault()
      buttons[(i + step + 9) % 9].focus()
    }
  }
  get('exit').onclick = () => finish(false)
  get('hint').onclick = () => { hint = true; paint(false); buttons[patchHint(patch)]?.focus() }
  get('send').onclick = () => { if (tracePatch(patch).connected) finish(true) }
  document.body.append(el)
  paint(false)
  el.showModal()
  buttons[patch.start].focus({ preventScroll: true })
}
