/**
 * Plays CRATE DIG's six stops and the mix through their own controls, for browser
 * smokes: it flips, pulls, taps, drags and listens to the loop's own clock, and
 * never touches a panel's state. On a phone everything is a tap or a drag.
 */
export async function playDig(page, type, { touch = false } = {}) {
  const press = (selector) => page.locator(selector)[touch ? 'tap' : 'click']()
  const crateTo = async (name) => {
    // Flip until the front of the crate says the name you want.
    for (let i = 0; i < 40; i++) {
      if ((await page.textContent('.crate-front b')) === name) return
      await press((await page.evaluate(() => /^(\d+) \/ \1$/.test(document.querySelector('.crate-front small').textContent))) || crateTo.back ? '#crate-prev' : '#crate-next')
      const [at, of] = (await page.textContent('.crate-front small')).split(' / ').map(Number)
      if (at === of) crateTo.back = true
      if (at === 1) crateTo.back = false
    }
    throw new Error('Not in the crate: ' + name)
  }
  await page.waitForSelector(type === 'mix' ? '.mixer' : '#dig-' + type)
  if (type === 'takes') {
    // Pull every white label and keep the one that plays in the gaps.
    for (let i = 0; i < 7; i++) {
      if (i === 0 && !touch) await page.keyboard.press('e')
      else await press('#crate-pull')
      if (await page.locator('.groove').count() && !(await page.locator('.groove .misses').count())) { await press('#crate-keep'); break }
      await press('#crate-back')
      await press('#crate-next')
    }
  } else if (type === 'chain') {
    for (let next = 'Union St Strut', i = 0; i < 6 && !(await page.locator('#dig-take').count()); i++) {
      await crateTo(next)
      await press('#crate-pull')
      next = await page.textContent('.pulled-words b')
      if (await page.locator('#crate-back').count()) await press('#crate-back')
    }
  } else if (type === 'mix') {
    const faders = page.locator('.mixer-faders button')
    for (const i of [0, 1, 2, 3, 4, 5, 1, 3, 4, 5]) await faders.nth(i)[touch ? 'tap' : 'click']()
    await page.waitForSelector('#mix-drop', { timeout: 30_000 })
    await page.evaluate(async () => {
      const { loopBeat } = await import('/world/engine/audio.js')
      await new Promise((then) => { const timer = setInterval(() => { if (loopBeat() % 4 < 0.12) { clearInterval(timer); then() } }, 3) })
      document.querySelector('#mix-drop').click()
    })
  } else await page.evaluate(async ([type, touch]) => {
    const [{ loopBeat }, { stepBeat }, { cutAt }] = await Promise.all([import('/world/engine/audio.js'), import('/world/game/set-time-song.js'), import('/world/game/dig-core.js')])
    const $ = (selector) => document.querySelector(selector)
    const key = (kind, code) => window.dispatchEvent(new KeyboardEvent(kind, { code, key: 'x', bubbles: true }))
    const pointer = (node, kind, x, y) => node.dispatchEvent(new PointerEvent(kind, { pointerId: 7, isPrimary: true, bubbles: true, pointerType: touch ? 'touch' : 'mouse', clientX: x, clientY: y }))
    const hit = (code, node) => { if (touch) { pointer(node, 'pointerdown'); pointer(node, 'pointerup') } else { key('keydown', code); key('keyup', code) } }
    const until = (tick) => new Promise((then) => { const timer = setInterval(() => { if ($('#dig-take') || tick()) { clearInterval(timer); then() } }, 4) })
    let turn = null
    /** Hits `list()` of [step, code, node] on the beat, once each time it is your turn. */
    const onBeat = (mine, list) => until(() => {
      if (!mine()) { turn = null; return }
      const beat = loopBeat()
      turn ||= { from: Math.round(beat / 4) * 4, left: list() }
      while (turn.left.length && beat >= turn.from + stepBeat(turn.left[0][0])) hit(...turn.left.shift().slice(1))
    })
    if (type === 'echo') {
      const pads = [...document.querySelectorAll('#dig-echo button')]
      await onBeat(() => $('.lane')?.classList.contains('mine'), () => [...document.querySelectorAll('.lane-row div')].flatMap((row) => [...row.children]
        .map((cell, step) => cell.className.includes('asked-for') && [step, row.dataset.pad === '1' ? 'KeyJ' : 'KeyF', pads.find((pad) => pad.textContent.startsWith(row.dataset.pad === '1' ? 'SNARE' : 'KICK'))]).filter(Boolean)).sort((a, b) => a[0] - b[0]))
    } else if (type === 'reply') {
      const windows = () => [...document.querySelectorAll('.alley button')]
      await onBeat(() => $('.alley')?.classList.contains('mine'), () => [[2, 0], [6, 1], [9, 3], [12, 2]].map(([step, pad]) => [step, 'Key' + 'DFJK'[pad], windows()[pad]]))
    } else if (type === 'trace') {
      const deck = $('.platter'), box = deck.getBoundingClientRect(), y = box.top + box.height / 2
      const off = [0, 0]
      if (touch) pointer(deck, 'pointerdown', box.left + box.width / 2, y)
      await until(() => {
        // Her line starts on one of two bars: watch her hand to learn which.
        const beat = loopBeat(), her = Number($('.path-her')?.getAttribute('cx') || 0) / 78
        ;[0, 4].forEach((bar, i) => { off[i] = off[i] * 0.995 + Math.abs(cutAt(beat - bar) - her) })
        pointer(deck, 'pointermove', box.left + box.width / 2 + cutAt(beat - (off[0] <= off[1] ? 0 : 4)) * box.width * 0.36, y)
      })
      pointer(deck, 'pointerup', 0, y)
    } else if (type === 'tuner') {
      // Slide toward wherever the wobble slows, by what the slider says aloud.
      const rank = { 'In tune': 0, 'Steady. Hold it.': 0, 'Slow wobble': 1, 'Fast wobble': 2 }
      let way = 1, last = 9
      const stop = () => { key('keyup', 'ArrowLeft'); key('keyup', 'ArrowRight') }
      await new Promise((then) => {
        const timer = setInterval(() => {
          const track = $('.tuner-slide')
          if (!track || $('#dig-take')) { stop(); clearInterval(timer); then(); return }
          const now = rank[track.getAttribute('aria-valuetext')], x = Number(track.getAttribute('aria-valuenow'))
          if (now === 0) { stop(); last = 0; return }
          if (Math.abs(x) >= 100) way = -Math.sign(x)
          else if (last === 0 || now > last) way = -way
          last = now
          stop()
          key('keydown', way > 0 ? 'ArrowRight' : 'ArrowLeft')
        }, 30)
      })
    }
  }, [type, touch])
  await page.waitForSelector('#dig-take', { timeout: 60_000 })
  const said = (await page.textContent('.panel-say')).trim()
  return { said, take: () => press('#dig-take') }
}
