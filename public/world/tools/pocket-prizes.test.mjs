import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { cinematicQuality } from '../engine/quality-core.js'
import { RoundedBoxGeometry } from '../../arcade/kit/RoundedBoxGeometry.js'
import '../../arcade/kit/geometry.js'
import '../../arcade/kit/plan.js'
import '../../arcade/kit/stage.js'

test('both red and blue Pocket Prizes machines open from their actual 3D positions', () => {
  const plan = globalThis.nightPlan(globalThis.arcadeGeometry({ ...T, RoundedBoxGeometry }, cinematicQuality('performance')))
  const secondBay = new T.Matrix4().makeTranslation(0, 0, -2.68)
  // The spare prize bank is modelled on the right and placed on the left by the alien cabinet.
  const frame = i => new T.Matrix4().makeRotationY(plan.angles[i]).setPosition(plan.locations[i][0], 0, plan.locations[i][1])
  const left = secondBay.clone().multiply(frame(2)).multiply(frame(3).invert())
  for (const [name, placement] of [['back', secondBay], ['sparePrizes', left]]) {
    const hit = globalThis.willowPrizeTarget(T, placement, plan.prizes[name])
    const taps = plan.spaces[name].filter(part => part.key === 'lamp:gacha' || part.key === 'lamp:prize' ||
      (part.key === 'glassPane' && part.w === .436) || (part.key === 'paint' && part.w === .142 && part.h === .037))
    assert.equal(taps.length, 9)
    for (const [i, { m }] of taps.entries()) {
      const point = new T.Vector3().setFromMatrixPosition(m).applyMatrix4(placement)
      const eye = new T.Vector3(0, 1.5, -3.05)
      const ray = new T.Ray(eye, point.clone().sub(eye).normalize())
      const bank = hit(ray)
      if (i < 8) assert.equal(bank, i < 4 ? 0 : 1, name + ' opens the tapped colour')
      else assert.ok(bank === 0 || bank === 1, 'shared marquee')
      assert.equal(hit(ray, .4), null, 'a closer game cabinet must win')
      assert.equal(hit(new T.Ray(eye, ray.direction.clone().negate())), null, 'behind camera')
    }
    assert.equal(hit(new T.Ray(new T.Vector3(0, 1.4, 0), new T.Vector3(0, 0, -1))), null, 'counter')
    assert.equal(hit(new T.Ray(new T.Vector3(0, 1.4, -3), new T.Vector3(0, -1, 0))), null, 'aisle floor')
  }
})
