import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Vector3 } from 'three'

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
