import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Box3, Vector3 } from 'three'
import { tennisLanding } from '../game/sports-tennis-core.js'
import { TENNIS_RIVALS } from '../game/sports-tennis-ladder-core.js'

// Exercise the shipped rigs, animations and scene graph in Node. No WebGL,
// image decoding or canvas pixels are needed to inspect the world transforms.
globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1 }
globalThis.self = globalThis
globalThis.createImageBitmap = async () => ({ width: 1, height: 1 })
globalThis.ProgressEvent = class {}
globalThis.fetch = async url => {
  const source = new URL(url.url || url)
  if (source.protocol === 'blob:') return new Response()
  assert.equal(source.protocol, 'file:')
  return new Response(readFileSync(source))
}
const noop = () => {}
const context = {
  scale: noop, translate: noop, fillRect: noop, fillText: noop, beginPath: noop,
  moveTo: noop, quadraticCurveTo: noop, stroke: noop, createLinearGradient: () => ({ addColorStop: noop }),
}
globalThis.document = { createElement: () => ({ getContext: () => context }) }
const { createTennis } = await import('../game/sports-tennis.js')

test('both sidelines fit on desktop and phone, with the net centered and the near baseline wider', async () => {
  const game = await createTennis({ mode: 'watch' })
  for (const ratio of [16 / 9, 390 / 844, 844 / 390, 320 / 568, 1]) {
    game.resize(ratio)
    game.camera.updateMatrixWorld()
    const project = (x, z) => new Vector3(x, 0, z).project(game.camera)
    assert.equal(project(0, 0).x, 0)
    for (const x of [-5.46, 5.46]) {
      const near = project(x, 10)
      const far = project(x, -10)
      for (const point of [near, far]) {
        assert.ok(Math.abs(point.x) < .99 && Math.abs(point.y) < .99 && Math.abs(point.z) < 1)
      }
      assert.ok(near.y < far.y && Math.abs(near.x) > Math.abs(far.x))
    }
  }
  game.dispose()
  assert.equal(game.scene.children.length, 0)
})

test('a court tap places the serve and previews the next drive under the pointer after resize', async () => {
  const game = await createTennis({ mode: 'practice' })
  const tap = (x, z) => {
    const p = new Vector3(x, .06, z).project(game.camera)
    return { pointerAim: { x: p.x, y: -p.y } }
  }
  for (const ratio of [16 / 9, 390 / 844, 844 / 390, 320 / 568]) {
    game.resize(ratio)
    game.camera.updateMatrixWorld()
    for (const x of [-2.8, 2.8]) {
      game.update(1 / 60, tap(x, -5.75))
      const placed = game.snapshot().aim * 3.4
      assert.ok(Math.abs(placed - x) < 1e-6, `at aspect ${ratio}, tap at ${x} m aimed at ${placed} m`)
    }
  }
  const serve = tap(-1.8, -5.75)
  game.update(1 / 60, { ...serve, primaryPressed: true })
  assert.ok(Math.abs(tennisLanding(game.snapshot().ball).x + 1.8) < 1e-6)
  for (let i = 0; i < 150 && game.snapshot().ball?.lastHit === 'player'; i++) game.update(1 / 60, serve)
  assert.equal(game.snapshot().ball?.lastHit, 'opponent')
  assert.equal(game.snapshot().aim, 0, 'the serve tap is spent')
  game.update(1 / 60, tap(3.1, -7.36))
  assert.equal(game.snapshot().inReach, false)
  const marker = game.scene.getObjectByName('tennis aim')
  assert.equal(marker.visible, true)
  assert.ok(Math.abs(marker.position.x - 3.1) < 1e-6)
  game.dispose()
})

for (const hz of [30, 60, 120]) {
  test(`the grip stays in hand and both players launch from the strings at ${hz} Hz`, async () => {
    const game = await createTennis({ mode: 'watch', seed: 27183 })
    const hits = new Set()
    const point = new Vector3()
    for (let frame = 0; frame < hz * 12; frame++) {
      game.update(1 / hz, {})
      const { ball, events } = game.snapshot()
      if (!events.includes('hit')) continue
      const side = ball.lastHit
      hits.add(side)
      const racket = game.scene.getObjectByName(side + ' racket')
      const actor = game.scene.getObjectByName(side === 'player' ? 'player' : 'park:jules')
      actor.getObjectByName('hand_r').getWorldPosition(point)
      assert.ok(point.distanceTo(racket.position) < .001)
      racket.getObjectByName('String bed').getWorldPosition(point)
      const contact = new Vector3(ball.hitX, ball.hitY, ball.hitZ)
      assert.ok(point.distanceTo(contact) < .15, `${side} ${ball.shot} missed by ${point.distanceTo(contact)} m`)
    }
    assert.deepEqual(hits, new Set(['player', 'opponent']))
    game.dispose()
  })
}

test('racquets are the size of racquets next to the people holding them', async () => {
  const game = await createTennis({ mode: 'watch' })
  for (const side of ['player', 'opponent']) {
    const racket = game.scene.getObjectByName(side + ' racket')
    racket.position.set(0, 0, 0); racket.quaternion.identity(); racket.updateMatrixWorld(true)
    const all = new Box3(), size = new Vector3()
    for (const part of racket.children) if (part.isMesh) all.expandByObject(part, true)
    all.getSize(size)
    assert.ok(size.y > .66 && size.y < .76, `${side} racquet is ${size.y} m long`)
    assert.ok(size.x > .25 && size.x < .32, `${side} racquet head is ${size.x} m wide`)
  }
  game.dispose()
})

test('the stands, court and bridge stay batched during play', async () => {
  const game = await createTennis({ mode: 'watch' })
  let objects = 0, triangles = 0
  game.update(1 / 60, {})
  game.scene.traverseVisible(o => {
    if (!o.geometry) return
    objects++
    if (o.isMesh) triangles += (o.geometry.index?.count || o.geometry.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1)
  })
  assert.ok(objects < 64 && triangles < 50000, `${objects} objects and ${triangles} triangles`)
  game.dispose()
})

test('each waterfront partner takes the right racquet, appears on the board and coaches a loss once', async () => {
  for (const [rung, rival] of TENNIS_RIVALS.entries()) {
    const results = []
    const game = await createTennis({ rung, aspect: 390 / 844, finish: result => results.push(result) })
    assert.ok(game.scene.getObjectByName('park:' + rival.id))
    assert.deepEqual(game.snapshot().handGrips, [true, true])
    assert.equal(game.hud().board.right.name, rival.name.toUpperCase())
    assert.equal(game.hud().cue.text, 'YOUR SERVE')
    game.update(1 / 60, { primaryPressed: true })
    const cues = new Set()
    for (let i = 0; i < 20 * 30; i++) {
      game.update(1 / 30, {})
      cues.add(game.hud().cue?.text)
    }
    if (rival.id === 'imani') assert.ok(cues.has('MOVE IN'))
    if (rival.id === 'mateo') assert.ok(cues.has('LOB'))
    assert.equal(results.length, 1, rival.name)
    assert.equal(results[0].rung, rung)
    assert.equal(results[0].scoreAgainst, 3)
    assert.match(results[0].coach, /serve to bounce/)
    game.dispose()
    assert.equal(game.scene.children.length, 0)
  }
})
