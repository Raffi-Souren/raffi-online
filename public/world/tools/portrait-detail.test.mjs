import assert from 'node:assert/strict'
import test from 'node:test'
import { portraitDetail } from '../engine/portrait-detail.js'

test('eyes stay in both lids, natural waves stay below the height limit, caps remove only the waves', () => {
  for (const hair of [false, true]) {
    const g = portraitDetail(hair)
    const p = g.attributes.position
    const color = g.attributes.color
    assert.ok(g.index.count / 3 < 2700)
    const eyes = new Set()
    let locks = 0
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
      assert.ok(Number.isFinite(x+y+z) && Math.abs(x) < .108 && y < 1.822)
      if (y < 1.666) {
        assert.ok(Math.abs(x) > .014 && Math.abs(x) < .046 && y > 1.65 && z > .129 && z < .15)
        if (color.getX(i) > .7) eyes.add(Math.sign(x))
      } else locks++
    }
    assert.equal(eyes.size, 2)
    assert.equal(locks > 0, hair)
  }
})
