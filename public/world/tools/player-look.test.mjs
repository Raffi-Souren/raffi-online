import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
const core = await import('../engine/player-look-core.js')
const { REGION, boneRegion, vertexRegion, rasterizeRegions, restylePixels, normalizeLook, resolveLook, readWardrobe, writeWardrobe, shopStock, wearable, ownedPieces, patternAt, LOOK_SLOTS } = core
const catalog = JSON.parse(fs.readFileSync(new URL('../data/looks.json', import.meta.url), 'utf8'))

test('bones map to the body parts the outfit cares about', () => {
  assert.equal(boneRegion('lowerarm_l'), REGION.forearm)
  assert.equal(boneRegion('upperarm_r'), REGION.upperArm)
  assert.equal(boneRegion('spine_03'), REGION.torso)
  assert.equal(boneRegion('neck_01'), REGION.torso)
  assert.equal(boneRegion('calf_l'), REGION.leg)
  assert.equal(boneRegion('ball_r'), REGION.foot)
  assert.equal(boneRegion('head'), REGION.head)
  assert.equal(boneRegion('hand_l'), REGION.other)
  const strip = { cx: 0, cz: 0, halfWidth: 0.06, minY: 1, maxY: 1.5 }
  assert.equal(vertexRegion('spine_03', 0.02, 1.3, 0.1, strip), REGION.tee, 'front centre shows the tee')
  assert.equal(vertexRegion('spine_03', 0.02, 1.3, -0.1, strip), REGION.torso, 'not the back')
  assert.equal(vertexRegion('spine_03', 0.12, 1.3, 0.1, strip), REGION.torso, 'not the sides')
})

test('triangles paint their part into UV space, with straight refined edges and grown padding', () => {
  // Two triangles making the unit square, one torso and one leg.
  const uv = new Float32Array([0, 0, 1, 0, 1, 1, 0, 1])
  const index = [0, 1, 2, 0, 2, 3]
  const regions = new Uint8Array([REGION.torso, REGION.leg, REGION.torso, REGION.torso])
  const mask = rasterizeRegions(uv, index, regions, 8, 8, 0)
  assert.ok(mask.every((value) => value === REGION.torso || value === REGION.leg))
  assert.equal(mask[7 * 8 + 0], REGION.torso)
  // Refined: the left half of the square (by interpolated x) becomes the tee.
  const positions = new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0])
  const fine = rasterizeRegions(uv, index, new Uint8Array(4).fill(REGION.torso), 8, 8, 0, {
    positions, regions: new Set([REGION.torso]), classify: (region, x) => (x < 0.5 ? REGION.tee : region),
  })
  for (let y = 0; y < 8; y++) {
    assert.equal(fine[y * 8 + 1], REGION.tee, `row ${y} left`)
    assert.equal(fine[y * 8 + 6], REGION.torso, `row ${y} right`)
  }
  // Padding grows into empty texels beside an island.
  const small = rasterizeRegions(new Float32Array([0, 0, 0.5, 0, 0.5, 0.5]), [0, 1, 2], new Uint8Array([REGION.leg, REGION.leg, REGION.leg]), 8, 8, 2)
  assert.equal(small[1 * 8 + 5], REGION.leg, 'grown a texel past the edge')
  assert.equal(small[7 * 8 + 7], REGION.unset)
})

test('garments change by body part and keep their baked shading; skin, socks and shoes stay', () => {
  const texel = (r, g, b) => [r, g, b, 255]
  const polo = [44, 68, 59], denim = [45, 59, 76]
  const rows = [
    [REGION.torso, texel(...polo)], [REGION.torso, texel(22, 34, 30)], [REGION.tee, texel(...polo)],
    [REGION.leg, texel(...denim)], [REGION.waist, texel(...denim)], [REGION.forearm, texel(180, 130, 100)],
    [REGION.leg, texel(220, 220, 230)], [REGION.foot, texel(40, 60, 170)], [REGION.other, texel(180, 130, 100)],
  ]
  const rgba = new Uint8ClampedArray(rows.flatMap(([, t]) => t))
  const mask = new Uint8Array(rows.map(([region]) => region))
  const pieces = resolveLook({ top: 'cord-open' }, catalog)
  const counts = restylePixels(rgba, mask, rows.length, pieces, { polo, jeans: denim, skin: [190, 140, 110], shoes: [40, 60, 170] })
  const at = (i) => [rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]]
  assert.ok(Math.max(...at(0)) < 60, 'shirt goes dark (black cord)')
  assert.ok(Math.max(...at(1)) < Math.max(...at(0)) + 1, 'darker baked shading stays darker')
  assert.ok(Math.min(...at(2)) > 200, 'tee shows white down the front')
  assert.ok(at(3)[0] > 120 && at(4)[0] > 120, 'denim becomes stone, waistband too')
  assert.ok(Math.max(...at(5)) < 60, 'long sleeves cover the forearm')
  assert.deepEqual(at(6), [220, 220, 230], 'pale socks untouched')
  assert.deepEqual(at(7), [40, 60, 170], 'blue trainers kept')
  assert.deepEqual(at(8), [180, 130, 100], 'hands untouched')
  assert.ok(counts.top >= 2 && counts.tee === 1 && counts.bottom === 2 && counts.sleeve === 1)
})

test('the default top is simply a white tee, one colour all over, short sleeves', () => {
  const rgba = new Uint8ClampedArray([44, 68, 59, 255, 44, 68, 59, 255, 180, 130, 100, 255])
  restylePixels(rgba, new Uint8Array([REGION.tee, REGION.torso, REGION.forearm]), 3, resolveLook({}, catalog), { polo: [44, 68, 59], jeans: [45, 59, 76] })
  assert.ok(Math.min(rgba[0], rgba[1], rgba[2]) > 200 && Math.min(rgba[4], rgba[5], rgba[6]) > 200)
  assert.deepEqual([rgba[8], rgba[9], rgba[10]], [180, 130, 100], 'bare forearms')
})

test('a trimmed beard clears stubble below the jaw but keeps the skin', () => {
  const rgba = new Uint8ClampedArray([120, 90, 70, 255, 200, 150, 120, 255])
  const mask = new Uint8Array([REGION.shaveHead, REGION.shave])
  const pieces = resolveLook({ beard: 'trim' }, catalog)
  restylePixels(rgba, mask, 2, pieces, { skin: [196, 146, 118] })
  assert.ok(rgba[0] > 180, 'stubble lifted to skin tone')
  assert.ok(Math.abs(rgba[4] - 200) < 2, 'already-clean skin barely moves')
  const full = new Uint8ClampedArray([120, 90, 70, 255])
  restylePixels(full, new Uint8Array([REGION.shaveHead]), 1, resolveLook({ beard: 'full' }, catalog), { skin: [196, 146, 118] })
  assert.equal(full[0], 120, 'a grown-out beard is left alone')
})

test('patterns are stable and stay in range', () => {
  for (const pattern of ['rib', 'paint', 'stitch', 'quilt', 'panel', undefined]) {
    for (let i = 0; i < 200; i++) {
      const a = patternAt(pattern, i * 7, i * 13), b = patternAt(pattern, i * 7, i * 13)
      assert.deepEqual(a, b)
      assert.ok(a.factor > 0.5 && a.factor < 1.3 && a.mix >= 0 && a.mix <= 1)
    }
  }
})

test('the catalog: a default like the photos, every piece named, shops and finds priced sensibly', () => {
  const look = normalizeLook({}, catalog)
  assert.deepEqual(Object.keys(look), LOOK_SLOTS)
  assert.equal(look.top, 'tee'); assert.equal(look.tee, 'white'); assert.equal(look.cap, 'none'); assert.equal(look.glasses, 'wire-gold'); assert.equal(look.beard, 'trim')
  const lists = { top: 'tops', tee: 'tees', bottom: 'bottoms', shoes: 'shoes', cap: 'caps', glasses: 'glasses', hair: 'hair', beard: 'beards' }
  for (const [slot, list] of Object.entries(lists)) {
    assert.ok(catalog[list][look[slot]], `default ${slot} exists`)
    for (const [id, piece] of Object.entries(catalog[list])) {
      assert.ok(piece.name && piece.name.length < 40, `${list}.${id} named`)
      assert.ok(!/margiela|balenciaga|gucci|prada|nike|adidas/i.test(piece.name), `${id}: no brand names`)
      if (piece.price) assert.ok(['thrift', 'consignment', 'barber'].includes(piece.shop), `${id} sold somewhere`)
      if (piece.color) assert.match(piece.color, /^#[0-9a-f]{6}$/i)
    }
  }
  assert.ok(shopStock(catalog, 'thrift').length >= 8)
  assert.ok(shopStock(catalog, 'consignment').length >= 6)
  assert.ok(shopStock(catalog, 'barber').length >= 3)
  assert.ok(Object.values(catalog.tops).some((piece) => piece.find), 'something to find upstate')
})

test('the wardrobe saves what you own and never dresses you in what you do not', () => {
  let wardrobe = readWardrobe(null, catalog)
  assert.deepEqual(wardrobe.look, normalizeLook({}, catalog))
  assert.ok(!wearable(catalog, 'top', wardrobe.owned).some((piece) => piece.id === 'cord-tan'))
  wardrobe = readWardrobe(writeWardrobe({ look: { ...wardrobe.look, top: 'cord-tan', shoes: 'split-toe' }, owned: ['top:cord-tan'] }), catalog)
  assert.equal(wardrobe.look.top, 'cord-tan')
  assert.equal(wardrobe.look.shoes, 'trainers', 'unowned boots come off')
  assert.ok(shopStock(catalog, 'thrift', wardrobe.owned).find((item) => item.id === 'cord-tan').owned)
  assert.deepEqual(readWardrobe('{nope', catalog).owned, [])
  assert.deepEqual(readWardrobe({ version: 1, owned: ['top:ghost', 'nonsense', 42] }, catalog).owned, [])
  assert.ok(ownedPieces(catalog).has('glasses:none'), 'free pieces are always yours')
})

test('earned jackets stay wearable, only Night Transfer reaches the thrift rack', () => {
  const before = readWardrobe(null, catalog)
  for (const id of ['escape-red', 'transfer-blue', 'petal-lilac']) {
    const onRack = id === 'transfer-blue'
    assert.ok(!ownedPieces(catalog).has('top:' + id))
    assert.ok(!catalog.tops[id].find)
    const item = shopStock(catalog, 'thrift').find(item => item.id === id)
    assert.equal(Boolean(item), onRack)
    if (onRack) {
      assert.equal(item.owned, false)
      assert.ok(item.price > 0 && !catalog.tops[id].reward)
      assert.equal(shopStock(catalog, 'thrift', ['top:' + id]).find(item => item.id === id).owned, true)
    } else assert.ok(!catalog.tops[id].shop)
    const restored = readWardrobe(writeWardrobe({ ...before, owned: ['top:' + id] }), catalog)
    assert.deepEqual(restored.look, before.look)
    assert.ok(wearable(catalog, 'top', restored.owned).some(piece => piece.id === id))
    assert.equal(readWardrobe(writeWardrobe({ ...restored, look: { ...restored.look, top: id } }), catalog).look.top, id)
  }
})
