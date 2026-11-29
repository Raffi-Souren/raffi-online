import assert from 'node:assert/strict'
import test from 'node:test'
const { KNOCKDOWN, shouldKnockDown, startKnockdown, knockdownPose, knockdownEnds, knockdownLine, KNOCKDOWN_LINES } = await import('../game/knockdown-core.js')

test('who goes down: a sprint shove often, a run sometimes, a brush never; a second jab always', () => {
  const rolls = (options) => Array.from({ length: 400 }, (_, i) => shouldKnockDown({ ...options, id: 'npc-' + i, salt: i })).filter(Boolean).length / 400
  assert.equal(rolls({ by: 'bump', tier: 1 }), 0)
  const run = rolls({ by: 'bump', tier: 2 }), sprint = rolls({ by: 'bump', tier: 3 })
  assert.ok(run > 0.08 && run < 0.35, `run ${run}`)
  assert.ok(sprint > 0.45 && sprint < 0.75, `sprint ${sprint}`)
  const jab = rolls({ by: 'jab', now: 100 })
  assert.ok(jab > 0.35 && jab < 0.65, `jab ${jab}`)
  assert.equal(rolls({ by: 'jab', now: 100, lastJabAt: 97 }), 1, 'jabbed again within a few seconds')
  assert.ok(rolls({ by: 'jab', now: 100, lastJabAt: 80 }) < 1, 'an old jab does not count')
  assert.equal(rolls({ by: 'scrap' }), 1, 'the jab that wins a scrap')
  assert.equal(rolls({ by: 'bump', tier: 3, temper: 'tough' }), 0, 'tough ones keep their feet (they square up)')
  assert.equal(rolls({ by: 'scrap', story: true }), 0, 'story characters stay standing')
  assert.equal(shouldKnockDown({ by: 'jab', id: 'a', salt: 3, now: 1 }), shouldKnockDown({ by: 'jab', id: 'a', salt: 3, now: 1 }), 'deterministic')
})

test('they fall away from you', () => {
  const kd = startKnockdown(5, 2, 0, 0, 0)
  assert.deepEqual([kd.dirX, kd.dirZ], [1, 0])
  const same = startKnockdown(5, 1, 1, 1, 1)
  assert.equal(Math.hypot(same.dirX, same.dirZ), 1, 'a direction even on top of each other')
})

test('the fall: accelerating over, a bounce, still on the ground, up again, and done', () => {
  const kd = startKnockdown(10, 1, 0, 0, 0)
  assert.equal(knockdownPose(kd, 9).tilt, 0)
  const early = knockdownPose(kd, 10 + KNOCKDOWN.fall * 0.25), late = knockdownPose(kd, 10 + KNOCKDOWN.fall * 0.9)
  assert.equal(early.phase, 'fall')
  assert.ok(early.tilt < late.tilt / 4, 'gravity: slow to start')
  const landed = knockdownPose(kd, 10 + KNOCKDOWN.fall + 0.05)
  assert.equal(landed.phase, 'down')
  assert.ok(landed.tilt < KNOCKDOWN.tilt && landed.tilt > KNOCKDOWN.tilt - KNOCKDOWN.bounce - 1e-9, 'bounce')
  const lying = knockdownPose(kd, 10 + KNOCKDOWN.fall + KNOCKDOWN.down * 0.6)
  assert.equal(lying.tilt, KNOCKDOWN.tilt); assert.equal(lying.lift, KNOCKDOWN.lift)
  const rising = knockdownPose(kd, 10 + KNOCKDOWN.fall + KNOCKDOWN.down + KNOCKDOWN.rise * 0.5)
  assert.equal(rising.phase, 'rise'); assert.ok(rising.tilt > 0 && rising.tilt < KNOCKDOWN.tilt)
  const up = knockdownPose(kd, knockdownEnds(kd) + 0.01)
  assert.equal(up.phase, 'done'); assert.equal(up.tilt, 0); assert.equal(up.lift, 0)
  assert.ok(knockdownEnds(kd) - 10 < 3.5, 'nobody stays down long')
  for (let t = 9; t < 14; t += 0.01) {
    const pose = knockdownPose(kd, t)
    assert.ok(pose.tilt >= 0 && pose.tilt <= KNOCKDOWN.tilt + 1e-9 && pose.slide <= KNOCKDOWN.slide + 1e-9)
  }
})

test('a word from the ground', () => {
  assert.ok(KNOCKDOWN_LINES.includes(knockdownLine('npc-3', 1)))
  assert.equal(knockdownLine('npc-3', 1), knockdownLine('npc-3', 1))
})
