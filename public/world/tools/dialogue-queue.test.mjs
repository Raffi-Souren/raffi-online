import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
globalThis.location = { search: '' }; globalThis.matchMedia = () => ({ matches: false }); globalThis.window = { devicePixelRatio: 1 }; globalThis.screen = { width: 1280, height: 720 }
const { data, device } = await import('../engine/state.js')
data.dialogue = JSON.parse(fs.readFileSync(new URL('../data/dialogue.json', import.meta.url), 'utf8'))
const { initDialogue, queueDialogue, updateDialogue, advanceDialogue, dismissDialogue, clearPassingDialogue, isDialogueBlocking, isDialogueActive } = await import('../game/dialogue.js')

const classes = new Set()
/** The browser reporting that the box has faded, in or out. */
let faded = null
const els = {
  root: { addEventListener: (type, fn) => { if (type === 'transitionend') faded = (propertyName = 'opacity') => fn({ target: els.root, propertyName }) }, classList: { add: (...c) => c.forEach((x) => classes.add(x)), remove: (...c) => c.forEach((x) => classes.delete(x)), toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)) }, style: { setProperty() {} } },
  kicker: { textContent: '' }, speaker: { textContent: '' }, text: { textContent: '' },
  next: { classList: { add() {}, remove() {} }, hidden: true, addEventListener() {} },
}
initDialogue(els)
test.beforeEach(() => dismissDialogue())
/** The text on screen once typing has finished. */
const showing = () => { updateDialogue(10); return isDialogueActive() ? els.text.textContent : null }
/** Run the clock for a while. */
function runFor(seconds) { for (let t = 0; t < seconds; t += 0.1) updateDialogue(0.1) }
/** Run the clock until the line on screen leaves (at most ten seconds). */
function untilNext() {
  const before = els.text.textContent
  for (let t = 0; t < 10 && isDialogueActive() && els.text.textContent === before; t += 0.05) updateDialogue(0.05)
}

test('a line to read goes straight to the front: a briefing never waits behind passing lines', () => {
  queueDialogue([{ text: 'Tip one' }, { text: 'Tip two' }, { text: 'Tip three' }])
  assert.equal(showing(), 'Tip one')
  let briefed = false
  queueDialogue([{ text: 'The briefing' }], { blocking: true, onComplete: () => { briefed = true } })
  assert.equal(isDialogueBlocking(), true, 'the briefing did not take over at once')
  assert.equal(showing(), 'The briefing')
  runFor(30)
  assert.equal(showing(), 'The briefing', 'a line to read must wait for the player')
  advanceDialogue()
  assert.equal(briefed, true)
  assert.equal(isDialogueActive(), false, 'the passing lines it replaced came back after the briefing')
})

test('chatter only plays into silence', () => {
  queueDialogue([{ text: 'A call' }])
  queueDialogue([{ text: 'A bark' }], { ambient: true })
  assert.equal(showing(), 'A call')
  runFor(8)
  assert.equal(isDialogueActive(), false, 'the bark queued behind the call')
  queueDialogue([{ text: 'A bark' }], { ambient: true })
  assert.equal(showing(), 'A bark')
})

test('a tip plays once a session', () => {
  queueDialogue([{ text: 'Four doors, one destination.' }], { once: 'mount:car' })
  assert.equal(showing(), 'Four doors, one destination.')
  runFor(8)
  queueDialogue([{ text: 'Four doors, one destination.' }], { once: 'mount:car' })
  assert.equal(isDialogueActive(), false)
})

test('passing lines never back up: the newest few wait, older ones are dropped', () => {
  for (let i = 1; i <= 8; i++) queueDialogue([{ text: `Line ${i}` }])
  const seen = []
  for (let i = 0; i < 12 && isDialogueActive(); i++) { seen.push(showing()); untilNext() }
  assert.deepEqual(seen, ['Line 1', 'Line 6', 'Line 7', 'Line 8'])
})

test('a passing line is a subtitle that leaves within a few seconds', () => {
  queueDialogue([{ text: 'Nico here. Got four quick stops Downtown if you are up for it. The clock starts when you say yes.' }])
  showing()
  assert.ok(classes.has('caption'), 'not drawn as a subtitle')
  runFor(5.4)
  assert.equal(isDialogueActive(), false, 'a passing line stayed up more than about five seconds')
  queueDialogue([{ text: 'Read me' }], { blocking: true })
  showing()
  assert.equal(classes.has('caption'), false, 'a line to read lost its box')
})

test('a line keeps its look and its words while it fades, then clears', () => {
  queueDialogue([{ text: 'Too hot. Half the tip.', delivery: 'call' }])
  assert.equal(showing(), 'Too hot. Half the tip.')
  for (let t = 0; t < 10 && isDialogueActive(); t += 0.02) updateDialogue(0.02)
  assert.equal(classes.has('show'), false)
  // Stripped at once, the subtitle flashed as the big empty briefing card.
  assert.ok(classes.has('caption') && classes.has('call'), 'the box changed shape on its way out')
  assert.equal(els.text.textContent, 'Too hot. Half the tip.')
  // A slow machine paints the fade long after the game's clock says it is over.
  runFor(0.4)
  faded('transform')
  assert.ok(classes.has('caption'), 'the box changed shape halfway out')
  faded()
  assert.equal(els.text.textContent, '', 'hidden words were left for a screen reader')
  assert.equal(classes.has('caption') || classes.has('call'), false)
  // The next line never waits for a fade to finish.
  queueDialogue([{ text: 'Go' }]); for (let t = 0; t < 10 && isDialogueActive(); t += 0.02) updateDialogue(0.02)
  queueDialogue([{ text: 'Read me' }], { blocking: true })
  assert.equal(showing(), 'Read me')
  faded() // the end of the fade in
  runFor(2)
  assert.equal(els.text.textContent, 'Read me')
  // A browser that never says so still ends up with a clean box.
  advanceDialogue()
  runFor(1.2)
  assert.equal(els.text.textContent, '')
})

test('a drill opens on a clean screen: no words stay behind while the street stands still', () => {
  queueDialogue([{ text: 'Raf. Follow the blue arrows.' }])
  showing()
  clearPassingDialogue()
  // The drill's own screen stops the street clock, so no fade will finish.
  assert.equal(els.text.textContent, '')
  assert.equal(classes.has('show'), false)
  assert.ok(classes.has('caption'), 'the strip turned into the big card on its way out')
  runFor(0.4)
})

test('a line to read takes over from a passing call at once, and the call still does its job', () => {
  // A mission-passed call while driving carries the next offer as its follow-up.
  let offered = 0
  queueDialogue([{ text: 'All four. You came through.' }], { onComplete: () => { offered++ } })
  queueDialogue([{ text: 'Waiting tip' }])
  queueDialogue([{ text: 'Another call' }], { onComplete: () => { offered++ } })
  assert.equal(showing(), 'All four. You came through.')
  queueDialogue([{ text: 'Caught.' }], { blocking: true })
  assert.equal(showing(), 'Caught.', 'the line to read waited behind a passing call')
  assert.equal(offered, 2, 'a follow-up was lost')
  advanceDialogue()
  assert.equal(isDialogueActive(), false, 'passing lines came back after the line to read')
})

test('vehicle tips name the live phone controls and keep keyboard instructions on desktop', t => {
  const touch = device.touch
  t.after(() => { device.touch = touch })
  for (const [id, expected] of [['ride-board', /KICK.*OLLIE.*FLIP.*EXIT/], ['ride-car', /GAS/], ['ride-scooter', /EXIT/]]) {
    device.touch = true
    queueDialogue(id)
    assert.match(showing(), expected)
    dismissDialogue()
    device.touch = false
    queueDialogue(id)
    assert.equal(showing(), data.dialogue.lines[id].text)
    dismissDialogue()
  }
})

test('a Slow Jam drop retires requests without cutting off anyone else or losing the next offer', () => {
  let offers = 0
  queueDialogue('m-escort-request', { substitutions: { station: 'FLIP SIDE' } })
  queueDialogue([{ text: 'Next turn.' }])
  queueDialogue(['m-escort-played', 'm-escort-request-2'])
  assert.match(showing(), /FLIP SIDE/)
  clearPassingDialogue('engineer')
  queueDialogue('m-escort-win', { onComplete: () => offers++ })
  assert.equal(showing(), 'Next turn.')
  advanceDialogue()
  assert.equal(showing(), data.dialogue.lines['m-escort-win'].text)
  advanceDialogue()
  assert.equal(offers, 1)
  assert.equal(isDialogueActive(), false)
})

test('a drill starts clean: street lines give way, a line to read stays and follow-ups still run', () => {
  let rewarded = false
  queueDialogue('garage-choice', { duration: 5.5 })
  queueDialogue([{ text: 'Come back tomorrow.' }], { onComplete: () => { rewarded = true } })
  assert.match(showing(), /blue arrows behind the garage/)
  clearPassingDialogue()
  assert.equal(isDialogueActive(), false, 'the garage line followed the player into the drill')
  assert.equal(classes.has('show'), false, 'the caption box stayed open')
  assert.equal(rewarded, true, 'a cleared line dropped its follow-up')
  runFor(8)
  assert.equal(isDialogueActive(), false, 'a cleared line came back')

  queueDialogue([{ text: 'Read this first.' }], { blocking: true })
  queueDialogue([{ text: 'Chatter' }])
  clearPassingDialogue()
  assert.equal(showing(), 'Read this first.', 'a line to read was cleared')
  advanceDialogue()
  assert.equal(isDialogueActive(), false, 'chatter waited behind the line to read')
})
