// Muted Crate Dig in the phone's actual window. Only briefing and placement
// are fixtures. Use the visible jackets and groove to solve each shuffled box.
import assert from 'node:assert/strict'

export async function checkVinylTouch(page, out, inspect) {
  const { bea, lorna, otis, scooter, whites, guide, spawn } = await page.evaluate(async () => {
    const { data } = await import('/world/engine/state.js')
    const { toggleMute } = await import('/world/engine/audio.js')
    const world = window.RAFFI_WORLD
    if (!world.audioSnapshot().muted) toggleMute()
    if (!world.startMissionById('crate-dig') || !world.confirmMissionBriefing()) throw new Error('Could not start Crate Dig')
    world.dismissDialogue()
    const job = data.missions.missions.find(m => m.id === 'crate-dig')
    const [bea, lorna, otis] = job.objectives.find(o => o.kind === 'collect').points
    const { spawn } = data.world.interiors.find(r => r.id === bea.room.id)
    return { bea, lorna, otis, scooter: job.startVehicle.at, whites: data.crate.whites, guide: data.crate.lines.takes.guide, spawn }
  })
  const tap = selector => page.locator(selector).tap()
  const action = async (at, label) => {
    await page.evaluate(({ x, z }) => window.RAFFI_WORLD.teleport(x, z), at)
    await page.locator('#btn-action', { hasText: new RegExp('^' + label + '$') }).tap()
  }
  const collected = () => page.evaluate(() => window.RAFFI_WORLD.missionSnapshot().collected)
  const front = () => page.textContent('.crate-front b')

  // Check both sizes on the same open panel. The footer must leave room
  // for the record name and the visual cue, even with a three-line hint.
  async function check(name, content, ids) {
    for (const [width, height] of [[375, 507], [357, 390]]) {
      await page.setViewportSize({ width, height })
      const stage = name + '-' + width + 'x' + height
      const fits = await page.locator(content).evaluate(async node => {
        const panel = node.closest('.panel')
        const entering = [panel, node.closest('.pulled')].flatMap(el => el?.getAnimations() || [])
        await Promise.all(entering.filter(a => a.effect.getTiming().iterations !== Infinity).map(a => a.finished))
        const box = node.getBoundingClientRect()
        const footer = panel.querySelector('footer').getBoundingClientRect()
        return box.height > 0 && box.top >= 0 && box.bottom <= footer.top + .5 && footer.bottom <= innerHeight + .5
      })
      const row = await page.evaluate(inspect, 'vinyl')
      await page.screenshot({ path: out + '/' + stage + '.png' })
      assert.ok(fits, stage + ' content clipped or under footer')
      assert.deepEqual(row.issues, [], stage + ' controls')
      for (const id of ids) assert.ok(row.buttons.some(b => b.id === id), stage + ' missing ' + id)
    }
  }

  await action(bea, 'ENTER')
  await page.waitForFunction(() => window.RAFFI_WORLD.interiorSnapshot().active === 'b-side')
  await page.waitForFunction(async () => (await import('/world/game/interiors.js')).activeInterior().shop.painted)
  await page.evaluate(() => window.RAFFI_WORLD.setCameraMode('chase'))
  await action(bea.room, 'DIG')
  await page.locator('#dig-takes').waitFor()
  await check('vinyl-crate', '.crate-front', ['crate-prev', 'crate-pull', 'crate-next'])
  await tap('#crate-pull')
  await page.locator('.pulled-words q').waitFor()
  await check('vinyl-rare', '.pulled-words', ['crate-back'])
  // Some pressings fit. Longer liner notes must scroll independently of Back.
  const readable = await page.locator('.pulled-words').evaluate(words => {
    if (words.scrollHeight <= words.clientHeight + 1) return true
    const css = getComputedStyle(words)
    return /auto|scroll/.test(css.overflowY) && /auto|pan-y|manipulation/.test(css.touchAction)
      && getComputedStyle(words.closest('.panel')).touchAction !== 'none'
  })
  assert.ok(readable, 'rare pressing text clipped without touch scrolling')
  await tap('#crate-back')

  // The right label can come first. Remember its slot and come back after
  // finding a mismatch. Putting one back must never grant a part.
  let match = -1, wrong = false, slot = 0
  while (slot < 6 && (match < 0 || !wrong)) {
    await tap('#crate-next')
    slot++
    const title = await front()
    if (!whites.some(name => title.includes(name))) continue
    await tap('.crate')
    await page.locator('.groove').waitFor()
    const cue = await page.locator('.groove-guide').innerText()
    if (await page.locator('.groove .misses').count()) {
      assert.ok(cue.includes(guide.pitch) || cue.includes(guide.timing), 'missing tip for a wrong take')
      if (!wrong) await check('vinyl-miss', '.groove', ['crate-back'])
      wrong = true
    } else {
      assert.ok(cue.includes(guide.locked), 'missing tip for a matching take')
      match = slot
      if (wrong) break
    }
    await tap('#crate-back')
    assert.deepEqual(await collected(), [])
  }
  assert.ok(wrong && match >= 0, 'expected both a wrong take and a matching take')
  if (slot !== match) {
    for (let i = slot; i > match; i--) await tap('#crate-prev')
    await tap('.crate')
  }
  assert.ok(await page.locator('.groove .fits').count())
  assert.equal(await page.locator('.groove .misses').count(), 0)
  await check('vinyl-match', '.groove', ['crate-keep'])
  await tap('#crate-keep')
  await check('vinyl-bass', '.groove', ['dig-take'])
  assert.match(await page.textContent('#dig-take'), /take the bass/i)
  await tap('#dig-take')
  await page.locator('#dig-takes').waitFor({ state: 'detached' })
  assert.deepEqual(await collected(), [0])
  const board = await page.evaluate(async () => {
    const { activeInterior } = await import('/world/game/interiors.js')
    const found = activeInterior().group.getObjectByName('b-side:found')
    return { visible: found.visible, indices: found.geometry.index.count }
  })
  assert.deepEqual(board, { visible: true, indices: 6 }, 'first jacket missing before leaving B-Side')
  const settled = await page.evaluate(() => window.layout.state.time + 1)
  await page.waitForFunction(t => window.layout.state.time >= t, settled)
  assert.match(await page.textContent('#objective'), /BACK DOOR TO OTIS · 1\/6 · \d\d:\d\d/)
  assert.equal(await page.textContent('#minimap-label'), 'YARD')
  await page.screenshot({ path: out + '/vinyl-board.png' })

  // At the front glass the minimap reads 1 m. The button must still work
  // here, not just on the entry mat. Return through the yard with the bass.
  const { glass, yard } = await page.evaluate(async () => {
    const { activeInterior } = await import('/world/game/interiors.js')
    const { slideCircle } = await import('/world/engine/physics.js')
    const { spec, collision } = activeInterior()
    const { x, z } = slideCircle(collision, spec.spawn.x + .5, spec.spawn.z, 0, 4, .45)
    return { glass: { x, z }, yard: spec.doors.find(door => door.id === 'yard').out }
  })
  await page.setViewportSize({ width: 375, height: 507 })
  async function approach(x, z, yaw, label, shot) {
    const ready = await page.evaluate(async ({ x, z, yaw }) => {
      const { teleportPlayer } = await import('/world/game/player.js')
      const { alignShopView } = await import('/world/engine/camera.js')
      teleportPlayer(x, z, yaw)
      alignShopView()
      return window.layout.state.time + .75
    }, { x, z, yaw })
    await page.waitForFunction(t => window.layout.state.time >= t, ready)
    const button = page.locator('#btn-action', { hasText: label })
    await button.waitFor()
    await page.screenshot({ path: out + '/' + shot + '.png' })
    return button
  }
  const exit = await approach(glass.x, glass.z, 0, /^EXIT$/, 'vinyl-front-glass')
  await exit.tap()
  await page.waitForFunction(() => !window.RAFFI_WORLD.interiorSnapshot().active)
  // Inspect the unmounted scooter before riding can settle its wheels.
  await approach(scooter.x + 1.25, scooter.z, 0, /^RIDE$/, 'vinyl-scooter')
  // Stand just to one side so the player doesn't hide the yard door.
  const enter = await approach(yard.x - 1.2, yard.z, yard.yaw + Math.PI, /^ENTER$/, 'vinyl-yard-door')
  await enter.tap()
  await page.waitForFunction(() => window.RAFFI_WORLD.interiorSnapshot().active === 'b-side')
  assert.deepEqual(await collected(), [0])
  await page.setViewportSize({ width: 357, height: 390 })
  await action(spawn, 'EXIT')
  await page.waitForFunction(() => !window.RAFFI_WORLD.interiorSnapshot().active)
  await action(lorna, 'DIG')
  await page.locator('#dig-chain').waitFor()
  // Read each title once, then flip straight to the jacket the last label named.
  const titles = [await front()]
  while (titles.length < 8) {
    await tap('#crate-next')
    titles.push(await front())
  }
  let target = 'Union St Strut', at = titles.length - 1
  for (let hop = 0; hop < 4; hop++) {
    const next = titles.indexOf(target)
    assert.ok(next >= 0, 'missing jacket ' + target)
    while (at !== next) {
      await tap(at < next ? '#crate-next' : '#crate-prev')
      at += Math.sign(next - at)
    }
    assert.equal(await front(), target)
    await tap('#crate-pull')
    target = await page.textContent('.pulled-words b')
    if (hop < 3) {
      await tap('#crate-back')
      assert.ok((await page.textContent('#dig-chain .panel-say')).includes(target), 'lost next jacket clue')
    }
  }
  await check('vinyl-keys', '.pulled-words', ['dig-take'])
  await tap('#dig-take')
  await page.locator('#dig-chain').waitFor({ state: 'detached' })
  assert.deepEqual(await collected(), [0, 1])
  // Listen without sound. The campaign test plays the responses, here we
  // check the visible count and the first downbeat in the phone window.
  await page.setViewportSize({ width: 375, height: 507 })
  await action(otis, 'PLAY')
  await page.locator('#dig-echo .lane-turn strong').filter({ hasText: /^[321]$/ }).waitFor()
  await page.screenshot({ path: out + '/vinyl-count-in.png' })
  await page.locator('#dig-echo .lane-turn b', { hasText: 'PLAY NOW' }).waitFor()
  await tap('#dig-echo-exit')
  await page.locator('#dig-echo').waitFor({ state: 'detached' })
  assert.deepEqual(await collected(), [0, 1], 'hearing the count grants no credit')
  // Open the listening booth as a fixture without granting any more parts.
  const booth = () => page.evaluate(async () => {
    const { openBooth } = await import('/world/game/dig-tune.js')
    const { emptyCrate } = await import('/world/game/dig-core.js')
    openBooth(emptyCrate(), () => {}, () => {})
  })
  await booth()
  await tap('#cut-open')
  await tap('#cut-bass-0')
  await tap('#cut-snare')
  await tap('#cut-step-7')
  await check('vinyl-cut', '.beat-desk', ['cut-bass-0', 'cut-step-7', 'cut-snare', 'cut-back', 'cut-save'])
  await tap('#cut-save')
  await tap('#cut-back')
  await tap('#dig-booth-exit')
  await booth()
  assert.equal(await page.textContent('#cut-open'), 'Play my cut')
  await tap('#cut-open')
  assert.equal(await page.textContent('#cut-bass-0 b'), 'B')
  await tap('#cut-snare')
  assert.equal(await page.getAttribute('#cut-step-7', 'aria-pressed'), 'true')
  await tap('#dig-booth-exit')
  assert.deepEqual(await collected(), [0, 1], 'making a beat grants no mission credit')
  assert.equal(await page.evaluate(() => window.RAFFI_WORLD.audioSnapshot().muted), true)
}
