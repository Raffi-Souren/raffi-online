import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import * as rules from '../game/touch-controls-core.js'

const css = readFileSync(new URL('../game/touch.css', import.meta.url), 'utf8')

test('the short phone title leaves room for both start buttons without the desktop spacer', () => {
  const compact = css.split('@media (pointer: coarse) and (max-height: 620px)')[1]?.split('@media')[0] || ''
  assert.match(compact, /#boot-inner\s*\{[^}]*padding-top:\s*0/)
  assert.match(compact, /#boot-start, #boot-continue\s*\{[^}]*min-height:\s*44px/)
})

test('a two-line phone goal stays above the map and a chase interrupts and restores it', () => {
  const goal = 'CHOOSE A RIDE OR TAKE THE SUBWAY'
  assert.match(css.match(/#objective\s*\{[^}]*line-clamp[^}]*\}/)?.[0] || '', /line-clamp:\s*2/)
  assert.equal(rules.streetObjective(goal, 0, false), goal)
  assert.match(rules.streetObjective(goal, 2, false), /out of sight/i)
  assert.match(rules.streetObjective(goal, 3, true), /repaint/i)
  assert.equal(rules.streetObjective('GO TO · CRATE DIG', 0, true), 'GO TO · CRATE DIG')
})

test('park instructions match the touch buttons while keyboard directions remain available', async () => {
  const { parkWords } = await import('../game/sports-core.js')
  const serve = 'Your serve · Space or SWING'
  assert.equal(parkWords(serve, true), 'Your serve · Tap Swing')
  assert.equal(parkWords(serve, false), serve)
  const tennis = JSON.parse(readFileSync(new URL('../data/sports.json', import.meta.url))).sports.tennis
  assert.doesNotMatch(parkWords(tennis.description, true), /Space|[EQ] \//)
  assert.equal(parkWords('Opponent serves shortly', true), 'Opponent serves shortly')
  const defend = readFileSync(new URL('../game/sports-soccer-core.js', import.meta.url), 'utf8').match(/'(Win space[^']+)'/)[1]
  assert.equal(parkWords(defend, true), 'Win space, then tap Press.')
  assert.equal(parkWords(defend, false), defend)
})

test('every room entrance leaves space for the camera, the exit and the nearest rack or chair', async () => {
  const { frontDoor, roomArrival } = await import('../game/room-core.js')
  const { interiors, camera } = JSON.parse(readFileSync(new URL('../data/world.json', import.meta.url)))
  const saved = { x: 2, z: 1, yaw: 0 }
  for (const room of interiors) {
    assert.equal(roomArrival(room, room.spawn, false), room.spawn)
    assert.equal(roomArrival(room, saved, true), saved)
    const at = roomArrival(room, room.spawn, true)
    // Any closer to the wall behind you and all you see is your own back. Any
    // further in and you skip part of a shop whose camera already sits closer.
    const boom = room.footDistance ?? camera.footDistance, space = room.bounds.maxZ - at.z
    assert.ok(space > boom - 1.2, room.id)
    if (room.bounds.maxZ - room.spawn.z > boom - .2) assert.equal(at, room.spawn, room.id + ' is deep enough already')
    else assert.ok(space <= boom, room.id + ' starts at the door, not in the middle')
    assert.equal(at.yaw, room.spawn.yaw)
    const door = frontDoor(room)
    assert.ok(Math.hypot(door.x - at.x, door.z - at.z) <= door.radius, room.id)
    for (const spot of room.spots || []) assert.ok(Math.hypot(spot.x - at.x, spot.z - at.z) > spot.radius, room.id)
  }
})

test('a call starts at its phone inset without sliding in from the desktop anchor', () => {
  const call = css.match(/#hud:has\(#touch\.dialogue\) #subtitle\.show:not\(\.caption\)\s*\{[^}]*\}/)?.[0] || ''
  assert.match(call, /transform:\s*none;/)
  assert.match(call, /transition:\s*none;/)
})

test('a computer keeps its full briefing box: only a touch screen turns on the phone call card', () => {
  // Every #touch.dialogue rule above reaches the shared #subtitle box, and #touch is only hidden on a computer.
  const main = readFileSync(new URL('../engine/main.js', import.meta.url), 'utf8')
  const on = main.match(/touchRoot\??\.classList\.toggle\('dialogue',([^)]*)\)/)?.[1] || ''
  assert.match(on, /device\.touch/)
})

test('every speaker is readable on the cream briefing card', () => {
  const sheet = readFileSync(new URL('../style.css', import.meta.url), 'utf8')
  const rule = sheet.match(/#subtitle:not\(\.call, \.caption, \.chatting\) #subtitle-speaker\s*\{([^}]*)\}/)?.[1] || ''
  const [, share, ink] = rule.match(/color-mix\(in srgb, var\(--speaker-accent[^)]*\)*\) (\d+)%, (#[0-9a-f]{6})\)/i) || []
  assert.ok(ink, 'the name mixes its accent into the ink')
  const paper = sheet.match(/#subtitle \{[^}]*background: (#[0-9a-f]{6})/i)[1]
  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
  const light = c => c.map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0)
  const { speakers } = JSON.parse(readFileSync(new URL('../data/dialogue.json', import.meta.url), 'utf8'))
  for (const { label, accent } of [...Object.values(speakers), { label: 'RAFFI WORLD', accent: '#3ddcff' }]) {
    const name = rgb(accent).map((v, i) => v * share / 100 + rgb(ink)[i] * (1 - share / 100))
    const contrast = (light(rgb(paper)) + .05) / (light(name) + .05)
    assert.ok(contrast >= 4.5, `${label} reads at ${contrast.toFixed(2)}`)
  }
})

test('a street conversation keeps its place while the replies come and go', () => {
  const card = css.match(/#hud:has\(#touch\.hidden\)([^{]*)#subtitle\.chatting\.show\s*\{([^}]*)\}/)
  assert.ok(card)
  assert.doesNotMatch(card[1], /neighbor-replies/)
  assert.match(card[2], /bottom:\s*calc\(100px/)
})
