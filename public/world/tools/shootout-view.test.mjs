import assert from 'node:assert/strict'
import test from 'node:test'
import { PerspectiveCamera, Vector3 } from 'three'
import { beginShootoutRound, createShootoutState, resolveShootoutKick } from '../game/mission-core.js'
import { kickPath, shootoutFrame, shootoutPose, strokeLane } from '../game/shootout-view-core.js'

test('The Bowl shows both posts, touch targets and the ball in the desktop and phone windows', () => {
  for (const [width, height] of [[1280, 800], [390, 844], [320, 568], [360, 506], [844, 390]]) {
    const aspect = width / height
    const frame = shootoutFrame(aspect)
    const camera = new PerspectiveCamera(frame.fov, aspect, .1, 90)
    camera.position.set(0, frame.height, -12)
    camera.lookAt(0, frame.targetY, -30)
    camera.updateMatrixWorld()
    for (const point of [[4.4, 3.32, -30], [-4.4, 0, -30], [0, .06, -19], [0, .44, -19]]) {
      const { x, y, z } = new Vector3(...point).project(camera)
      assert.ok(Math.abs(x) < .92 && Math.abs(y) < .9 && Math.abs(z) < 1, String([width, height, point]))
    }
    const p = new Vector3(3.08, 1.4, -30).project(camera)
    assert.ok((1 - p.x) * width / 2 >= 30)
    assert.ok(p.x * width > 110)
  }
})

test('Only the tell is visible before a kick, including when the keeper bluffs', () => {
  const honest = beginShootoutRound(createShootoutState({}), {}, () => .1)
  const bluff = beginShootoutRound(createShootoutState({}), {}, () => .9)
  assert.equal(honest.tell, bluff.tell)
  assert.notEqual(honest.keeperDive, bluff.keeperDive)
  assert.deepEqual(shootoutPose(honest, -1, 5), shootoutPose(bluff, 1, 5))
  assert.ok(shootoutPose(bluff, 0, 5).keeperX < 0)
})

test('The real kick result, flight, contact and rebound agree for every lane and dive', () => {
  for (const keeperDive of [-1, 1]) {
    for (const lane of [-1, 0, 1]) {
      const round = { ...createShootoutState({}), keeperDive, tell: -keeperDive }
      const scored = resolveShootoutKick(round, lane)
      const start = shootoutPose(round, lane, 0)
      assert.equal(start.z, -19)
      assert.equal(start.result, '')
      const middle = shootoutPose({ ...round, resolveTimer: .49 }, lane, 0)
      assert.ok(middle.z < -19 && middle.z > -28.5 && middle.y > 1)
      assert.equal(middle.result, '')
      const contact = shootoutPose({ ...round, resolveTimer: .27 }, lane, 0)
      assert.equal(Math.sign(contact.x), lane)
      assert.equal(contact.result, scored ? 'goal' : 'save')
      assert.equal(Math.sign(contact.keeperX), lane === 0 ? 0 : keeperDive)
      const follow = shootoutPose({ ...round, resolveTimer: .01 }, lane, 0)
      if (scored) assert.ok(follow.z < -30)
      else if (lane) assert.ok(follow.z > -28.5)
      else assert.equal(follow.z, -28.5)
    }
  }
})

test('A finger aims where it is held, and a flick is followed to the goal', () => {
  const at = (x, y) => ({ x, y })
  // Held or dragged slowly, the shot follows the finger, wherever it began.
  assert.equal(strokeLane(at(0, 1.8), at(-.7, .4), 1), -1)
  assert.equal(strokeLane(at(-1, 0), at(.6, 0), 1), 1)
  assert.equal(strokeLane(at(-1, 0), at(.1, 0), 1), 0, 'back in the middle there is no shot')
  // Taps.
  assert.equal(strokeLane(at(-.9, .5), at(-.9, .5), .08), -1)
  assert.equal(strokeLane(at(.4, 1.5), at(.42, 1.5), .08), 1)
  assert.equal(strokeLane(at(.05, 0), at(.05, 0), .08), 0)
  // A short flick off the ball, let go well before the goal.
  assert.equal(strokeLane(at(0, 1.8), at(-.12, 1.4), .12), -1)
  assert.equal(strokeLane(at(0, 1.8), at(.1, 1.45), .12), 1)
  assert.equal(strokeLane(at(0, 1.8), at(.01, 1.2), .12), 0, 'straight at the keeper is not a side')
  // A right thumb flicks up and slightly in, still at the right post.
  assert.equal(strokeLane(at(1, 2), at(.85, 1.2), .15), 1)
  // A level swipe low on the screen means its direction, even short of the middle.
  assert.equal(strokeLane(at(.9, 2), at(.3, 2.05), .15), -1)
  assert.equal(strokeLane(at(-.9, 2), at(-.3, 1.9), .15), 1)
})

test('The dotted line is the path the ball takes', () => {
  for (const lane of [-1, 1]) for (const flight of [.25, .5, 1]) {
    const round = { ...createShootoutState({}), phase: 'resolve', keeperDive: lane, resolveTimer: .7 - .42 * flight }
    const { x, y, z } = shootoutPose(round, lane, 0), path = kickPath(lane, flight)
    for (const [ball, dot] of [[x, path.x], [y, path.y], [z, path.z]]) assert.ok(Math.abs(ball - dot) < 1e-9)
  }
})

test('A corner tap queues one kick, holds that lane through a parry and cleans up the pitch', async t => {
  const { readFile } = await import('node:fs/promises')
  const { Scene, Texture, Vector3 } = await import('three')
  const { GLTFLoader } = await import('../vendor/loaders/GLTFLoader.js')
  const { MeshoptDecoder } = await import('../vendor/utils/meshopt_decoder.module.js')
  // Decode the real sports skeleton in Node, leaving image decoding and DOM
  // layout to the browser. No network, renderer or test-only game hooks.
  const data = await readFile(new URL('../assets/population/malik-near.glb', import.meta.url))
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  loader.register(parser => ({
    name: 'test-texture',
    beforeRoot() { parser.loadTextureImage = () => Promise.resolve(new Texture()) },
  }))
  const template = await loader.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.length), '')
  t.mock.method(GLTFLoader.prototype, 'loadAsync', async () => template)
  t.mock.method(globalThis, 'fetch', async url => new Response(await readFile(url)))
  const buttons = [0, 1].map(() => ({
    classList: { toggle() {} }, style: {}, addEventListener(type, handler) { this[type] = handler },
  }))
  const labels = {}
  const strokes = {}
  const panel = {
    addEventListener(type, handler) { strokes[type] = handler }, setPointerCapture() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 390, height: 844 }),
    dataset: {}, setAttribute() {}, querySelectorAll: () => buttons,
    querySelector: key => labels[key] ??= {}, remove() { this.removed = true },
  }
  const ctx = { fillRect() {}, fillText() {}, strokeRect() {}, beginPath() {}, arc() {}, fill() {} }
  globalThis.location = { search: '' }
  globalThis.window = {}
  globalThis.matchMedia = () => ({ matches: false })
  globalThis.document = {
    getElementById: () => ({ append() {} }),
    createElement: name => name === 'section' ? panel : { getContext: () => ctx },
  }
  t.after(() => {
    for (const key of ['location', 'window', 'matchMedia', 'document']) delete globalThis[key]
  })
  const { loadPopulationTemplate } = await import('../engine/population.js')
  await loadPopulationTemplate('malik', 'near')
  const { openShootoutView, updateShootoutView, closeShootoutView, shootoutCamera } = await import('../game/shootout-view.js')
  const { state, bus } = await import('../engine/state.js')
  const scene = new Scene(), shots = [], sounds = [], aims = []
  const unsubscribe = bus.on('sfx', sound => sounds.push(sound))
  t.after(unsubscribe)
  openShootoutView(scene, lane => shots.push(lane), lane => aims.push(lane))
  await new Promise(resolve => setImmediate(resolve))
  assert.ok(scene.getObjectByName('park:mateo'))
  const shoot = beginShootoutRound(createShootoutState({}), {}, () => .1)
  updateShootoutView(shoot, 0, 1 / 60)
  shootoutCamera(390 / 844)
  assert.ok(parseFloat(buttons[0].style.left) < 30 && parseFloat(buttons[1].style.left) > 70)
  state.paused = true
  buttons[1].click()
  state.paused = false
  buttons[0].click()
  buttons[1].click()
  assert.deepEqual(shots, [-1])
  resolveShootoutKick(shoot, shots[0])
  updateShootoutView(shoot, -1, 1 / 60)
  for (let i = 0; i < 26; i++) {
    shoot.resolveTimer -= 1 / 60
    updateShootoutView(shoot, 1, 1 / 60)
  }
  assert.equal(panel.dataset.feedback, 'save')
  assert.deepEqual(sounds, ['tennis-hit', 'boxing-guard'])
  assert.ok(buttons.every(button => button.disabled))
  const palm = scene.getObjectByName('hand_r').getWorldPosition(new Vector3())
  assert.ok(palm.distanceTo(new Vector3(-3.08, 1.23, -28.5)) < .22, String(palm.toArray()))
  beginShootoutRound(shoot, {}, () => .1)
  updateShootoutView(shoot, 0, 1 / 60)
  assert.equal(labels['#shot-score span'].textContent, 'Saved · Kick 2/5')
  assert.ok(buttons.every(button => !button.disabled))
  buttons[1].click()
  assert.deepEqual(shots, [-1, 1])
  resolveShootoutKick(shoot, 1)
  updateShootoutView(shoot, 1, 1 / 60)
  assert.equal(labels['#shot-score strong'].textContent, '0/3 goals')
  shoot.resolveTimer = .02
  updateShootoutView(shoot, 0, 1 / 60)
  assert.equal(labels['#shot-score strong'].textContent, '1/3 goals')
  assert.equal(sounds.at(-1), 'crowd-cheer')

  // A finger: drag to the left, change your mind, then flick right.
  beginShootoutRound(shoot, {}, () => .1)
  updateShootoutView(shoot, 0, 1 / 60)
  const touch = (type, clientX, clientY, timeStamp, pointerId = 7) => strokes[type]({ clientX, clientY, timeStamp, pointerId, button: 0 })
  const dots = () => scene.getObjectByProperty('isInstancedMesh', true).visible
  touch('pointerdown', 195, 640, 0)
  touch('pointermove', 90, 500, 500)
  updateShootoutView(shoot, aims.at(-1), 1 / 60)
  assert.equal(aims.at(-1), -1)
  assert.equal(dots(), true)
  assert.equal(labels['#shot-hint small'].textContent, 'Let go to shoot left')
  touch('pointerup', 300, 500, 520, 8)
  touch('pointermove', 196, 500, 900)
  touch('pointerup', 196, 500, 910)
  updateShootoutView(shoot, aims.at(-1), 1 / 60)
  assert.equal(dots(), false)
  assert.deepEqual(shots, [-1, 1], 'letting go in the middle, or lifting another finger, keeps the ball')
  touch('pointerdown', 195, 640, 2000)
  touch('pointercancel', 60, 600, 2050)
  assert.equal(aims.at(-1), 0)
  assert.deepEqual(shots, [-1, 1])
  touch('pointerdown', 195, 640, 3000)
  touch('pointerup', 215, 590, 3090)
  buttons[1].click()
  assert.deepEqual(shots, [-1, 1, 1], 'one flick is one kick')
  resolveShootoutKick(shoot, 1)
  updateShootoutView(shoot, 1, 1 / 60)
  assert.equal(dots(), false)
  touch('pointerdown', 60, 400, 3200)
  touch('pointerup', 60, 400, 3250)
  assert.deepEqual(shots, [-1, 1, 1], 'nothing to kick while the ball is away')
  closeShootoutView()
  assert.equal(shootoutCamera(), null)
  assert.equal(scene.children.length, 0)
  assert.equal(panel.removed, true)
})
