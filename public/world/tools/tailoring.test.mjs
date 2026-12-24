import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import {
  REGION, patternAt, readWardrobe, resolveLook, restylePixels, tailoredRegion, wearable, writeWardrobe,
} from '../engine/player-look-core.js'

const catalog = JSON.parse(fs.readFileSync(new URL('../data/looks.json', import.meta.url), 'utf8'))
const outfit = { top: 'bedford-check', bottom: 'pewter', shoes: 'bone' }

test('Bedford separates are in the mirror on an old save without displacing its clothes', () => {
  const fresh = readWardrobe(null, catalog)
  assert.deepEqual(fresh.look, catalog.default)
  const old = { ...fresh, look: { ...fresh.look, top: 'cord-tan' }, owned: ['top:cord-tan'] }
  assert.deepEqual(readWardrobe(writeWardrobe(old), catalog), old)
  for (const [slot, id] of Object.entries(outfit)) {
    assert.ok(wearable(catalog, slot).some(piece => piece.id === id))
  }
  const dressed = { ...old, look: { ...old.look, ...outfit } }
  assert.deepEqual(readWardrobe(writeWardrobe(dressed), catalog), dressed)
})

test('both lapels notch before the collar, framing a narrow curved crew neck', () => {
  for (const sign of [-1, 1]) {
    assert.equal(tailoredRegion(sign * 0.12, 1.39, 0.12), REGION.lapel)
    assert.equal(tailoredRegion(sign * 0.12, 1.407, 0.12), null)
    assert.equal(tailoredRegion(sign * 0.12, 1.435, 0.12), REGION.lapel)
    assert.equal(tailoredRegion(sign * 0.06, 1.46, 0.12), REGION.sweater)
    assert.equal(tailoredRegion(sign * 0.06, 1.474, 0.12), REGION.crew)
    assert.equal(tailoredRegion(sign * 0.06, 1.504, 0.055), REGION.crew)
  }
  assert.equal(tailoredRegion(0, 1.473, 0.12), REGION.crew)
  assert.equal(tailoredRegion(0, 1.46, 0.12), REGION.crew)
  assert.equal(tailoredRegion(0, 1.47, 0.089), REGION.neckband)
  assert.equal(tailoredRegion(0, 1.482, 0.08), REGION.crew)
  assert.equal(tailoredRegion(0.04, 1.51, 0.06), REGION.crew)
  assert.equal(tailoredRegion(0, 1.41, 0.12), REGION.sweater)
  assert.equal(tailoredRegion(0, 1.31, -0.1), null)
  assert.equal(tailoredRegion(0, 0.9, 0.12), null)
  assert.equal(tailoredRegion(0.14, 1.304, 0.12), REGION.welt)
})

test('the twill repeats at eight texels and averages to the same charcoal at distance', () => {
  let total = 0
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const yarn = patternAt('houndstooth', x, y)
    assert.deepEqual(yarn, patternAt('houndstooth', x + 8, y + 8))
    assert.notEqual(yarn.factor, 1)
    total += yarn.factor
  }
  assert.ok(Math.abs(total / 64 - 1) < 1e-6)
})

test('the knitted layer and collar ignore the tee selection and preserve skin and shoes', () => {
  const polo = [44, 68, 59], skin = [182, 133, 107], jeans = [45, 59, 76], shoes = [40, 60, 170]
  const pixels = [polo, polo, polo, polo, skin, jeans, shoes, skin]
  const mask = [REGION.sweater, REGION.crew, REGION.lapel, REGION.welt, REGION.crew, REGION.leg, REGION.foot, REGION.other]
  const paint = tee => {
    const rgba = new Uint8ClampedArray(pixels.flatMap(rgb => [...rgb, 255]))
    restylePixels(rgba, mask, mask.length, resolveLook({ ...outfit, tee }, catalog), { polo, skin, jeans, shoes })
    return pixels.map((_, i) => [...rgba.slice(i * 4, i * 4 + 3)])
  }
  const result = paint('white')
  assert.deepEqual(result, paint('black'))
  const [knit, crew, lapel, welt, neck, trousers, shoe, hand] = result
  assert.ok(Math.max(...knit) < 40 && Math.min(...crew) > 200)
  assert.ok(lapel[0] > welt[0] && welt[0] > knit[0])
  assert.deepEqual(neck, skin)
  assert.deepEqual(hand, skin)
  assert.ok(trousers[0] > trousers[2] && trousers[0] < 80)
  assert.ok(shoe[0] > shoe[2] && shoe[2] > 190)
})

test('the crew stays continuous over dark tabs and bright buttons and ends at bare skin', () => {
  const skin = [181, 135, 101]
  const pixels = [[0, 1, 0], [110, 145, 135], [44, 68, 59], skin]
  const rgba = new Uint8ClampedArray(pixels.flatMap(rgb => [...rgb, 255]))
  const mask = [REGION.crew, REGION.crew, REGION.crew, REGION.crew]
  restylePixels(rgba, mask, 4, resolveLook(outfit, catalog), { polo: pixels[2], skin })
  assert.deepEqual(rgba.slice(0, 4), rgba.slice(4, 8))
  assert.ok(rgba[0] > 200)
  assert.deepEqual(rgba.slice(0, 4), rgba.slice(8, 12))
  assert.deepEqual([...rgba.slice(12, 15)], skin)
})

test('crew neck removes the complete loose polo trim while preserving the connected shirt and skin', async () => {
  const { shirtParts, shapeRaf } = await import('../engine/portrait-core.js')
  const vertices = [
    [0,1.52,0],[0,1.48,.09],[.04,1.49,.07], // collar tab
    [0,1.43,.123],[.001,1.43,.123],[0,1.432,.123], // button
    [0,1.48,.08],[.03,1.49,.074],[0,1.44,.11], // top of shirt
    [.03,1.49,.074],[0,1.44,.11],[0,1.28,.168], // linked across UV seam
    [0,1.476,.08],[.04,1.51,.064],[0,1.65,.145], // neck
    [.335,1.5,0],[.358,1.483,.01],[.435,1.483,.01], // arm
  ]
  const indices = vertices.map((_,i) => i)
  const parts = shirtParts(vertices.flat(), indices)
  assert.deepEqual(indices.filter(i => parts[i] <= 1), indices.slice(6))
  assert.deepEqual(indices.filter(i => parts[i] === 1), indices.slice(-3))
  for (const sign of [-1,1]) {
    const [x] = shapeRaf(sign * .358, 1.483, .01, true, true)
    assert.ok(Math.abs(x) < .33 && Math.abs(x) > .31)
  }
})

test('sleeves finish with a straight knit cuff on each wrist, independent of bone weights', () => {
  for (const sign of [-1,1]) for (const z of [-.01,.04,.07]) {
    assert.equal(tailoredRegion(sign*.64,1.46,z), REGION.forearm)
    assert.equal(tailoredRegion(sign*.66,1.46,z), REGION.wrist)
    assert.equal(tailoredRegion(sign*.675,1.46,z), REGION.other)
  }
})

test('a work coat frames its tee above the buttons and leaves the wrist below the cuff bare', () => {
  const coat = resolveLook({ top: 'chore-navy' }, catalog)
  const skin = [182, 136, 100], polo = [44, 68, 59]
  for (const sign of [-1, 1]) {
    assert.equal(tailoredRegion(sign * .064, 1.46, .105, false), REGION.tee)
    assert.equal(tailoredRegion(sign * .064, 1.09, .105, false), REGION.torso)
    const mask = [.638, .656, .682].map(w => tailoredRegion(sign * w, 1.46, .02, false))
    const rgba = new Uint8ClampedArray(mask.flatMap(() => [...skin, 255]))
    restylePixels(rgba, mask, 3, coat, { polo, skin })
    assert.ok(rgba[6] < rgba[2] && rgba[4] < 40)
    assert.deepEqual([...rgba.slice(8, 11)], skin)
  }
})
