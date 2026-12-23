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
  }
  assert.equal(tailoredRegion(0, 1.46, 0.12), REGION.crew)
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
