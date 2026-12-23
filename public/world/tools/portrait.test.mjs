import assert from 'node:assert/strict'
import test from 'node:test'
import { beardDensity, fitRoundLens, shapeRaf, waveOffset } from '../engine/portrait-core.js'

test('both player rigs leave room for a bridge and frame the eyes without oversized lenses', () => {
  for (const x of [-.0303, .0313]) {
    const lens = fitRoundLens({ x, y: 1.66, z: .159, rx: .030, ry: .022, outer: Math.sign(x) * .061 })
    assert.ok(Math.abs(lens.x) - lens.rx >= .005)
    assert.ok(lens.rx / lens.ry < 1.12 && lens.ry > .021)
    assert.ok(lens.y < 1.66 && lens.y > 1.65)
    assert.ok(Math.abs(lens.outer) > Math.abs(lens.x) + lens.rx)
  }
})

test('tapered whiskers, chin patch and shadow miss lips, nose, cheek, neck and ears', () => {
  assert.ok(beardDensity(.012, 1.601, .15) > beardDensity(.042, 1.565, .11))
  assert.ok(beardDensity(0, 1.567, .14) > 0)
  for (const point of [[0, 1.585, .16], [0, 1.615, .17], [.04, 1.63, .13], [0, 1.52, .07], [.08, 1.59, .05]]) {
    assert.equal(beardDensity(...point), 0)
  }
})

test('waves lift the crown, fall over the forehead and leave the neckline alone', () => {
  assert.ok(waveOffset(0,1.786,.06)[1] > 0)
  assert.ok(waveOffset(.028,1.70,.158)[1] < 0)
  assert.deepEqual(waveOffset(0,1.58,-.05), [0,0,0])
  assert.notDeepEqual(waveOffset(-.028,1.70,.158)[1], waveOffset(.028,1.70,.158)[1])
})

test('the wool coat has ease over the tee, while shoes, hands and hips keep their anchors', () => {
  assert.ok(shapeRaf(.14,1.15,0,true)[0] > .14)
  assert.deepEqual(shapeRaf(.14,1.15,0,false), [.14,1.15,0])
  for (const p of [[.1,0,0],[.02,.84,.04],[.82,1.42,.04]]) assert.deepEqual(shapeRaf(...p,true),p)
})
