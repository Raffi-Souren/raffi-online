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

test('the fall is staged: hit, stumble, sit, back on the pavement', () => {
  const kd = startKnockdown(10, 1, 0, 0, 0)
  const at = (t) => knockdownPose(kd, 10 + t)
  const before = knockdownPose(kd, 9)
  assert.equal(before.phase, 'standing'); assert.equal(before.tilt, 0); assert.equal(before.hip, 1)
  const hit = at(0.1)
  assert.equal(hit.phase, 'stagger')
  assert.ok(hit.hip > 0.9 && hit.tilt < 0.3, 'still on their feet as the hit lands')
  assert.ok(hit.arch > 0 && hit.nod > 0, 'head and chest snap back')
  // They sit down before they go back: the hips drop while the trunk is still well short of flat.
  const sitting = at(KNOCKDOWN.stagger + KNOCKDOWN.fall * 0.62)
  assert.equal(sitting.phase, 'fall')
  assert.ok(sitting.hip < 0.4 && sitting.tilt < KNOCKDOWN.flat / 2, `sat first (hip ${sitting.hip}, tilt ${sitting.tilt})`)
  assert.ok(sitting.hands.every(([, up]) => up < 0.1), 'hands reach back for the pavement')
  // The back meets the pavement at KNOCKDOWN.land, the moment the thud plays.
  const landed = at(KNOCKDOWN.land + 1e-6)
  assert.equal(landed.phase, 'down')
  assert.ok(Math.abs(landed.tilt - KNOCKDOWN.flat) < 1e-3 && Math.abs(landed.hip - KNOCKDOWN.floor) < 1e-3, 'flat on the ground')
  assert.equal(at(KNOCKDOWN.land - 0.01).phase, 'fall')
})

test('a bounce off the pavement, then breathing while they lie there', () => {
  const kd = startKnockdown(10, 1, 0, 0, 0)
  const at = (t) => knockdownPose(kd, 10 + t)
  let rebound = 0
  for (let t = KNOCKDOWN.land; t < KNOCKDOWN.land + 0.5; t += 0.005) {
    const pose = at(t)
    assert.ok(pose.tilt <= KNOCKDOWN.flat + 1e-9 && pose.tilt >= KNOCKDOWN.flat - KNOCKDOWN.bounce - 1e-9, `bounce within reason at ${t}`)
    rebound = Math.max(rebound, KNOCKDOWN.flat - pose.tilt)
  }
  assert.ok(rebound > KNOCKDOWN.bounce * 0.3, 'the trunk rebounds a little')
  const arches = []
  for (let t = KNOCKDOWN.land + 0.5; t < KNOCKDOWN.land + KNOCKDOWN.down; t += 0.02) arches.push(at(t).arch)
  assert.ok(Math.max(...arches) - Math.min(...arches) > 0.03, 'the chest rises and falls')
  assert.ok(arches.every((arch) => Math.abs(arch) < 0.1), 'breathing, not convulsing')
})

test('they get up in stages: sit up, lean over the feet, push up, done', () => {
  const kd = startKnockdown(10, 1, 0, 0, 0)
  const rise = (u) => knockdownPose(kd, 10 + KNOCKDOWN.land + KNOCKDOWN.down + KNOCKDOWN.rise * u)
  assert.equal(rise(0.1).phase, 'rise')
  const sat = rise(0.46)
  assert.ok(sat.tilt > 0 && sat.tilt < 0.6 && sat.hip < 0.2, 'sat up on the ground')
  const crouched = rise(0.7)
  assert.ok(crouched.tilt < 0, 'leaning forward over the feet to stand')
  assert.ok(crouched.hip > sat.hip && crouched.hip < 0.7, 'off the ground, not yet up')
  assert.ok(rise(0.9).hip > 0.9, 'pushed up')
  const done = knockdownPose(kd, knockdownEnds(kd) + 0.01), standing = knockdownPose(kd, 9)
  assert.equal(done.phase, 'done')
  for (const key of ['hip', 'tilt', 'arch', 'nod', 'roll', 'feet', 'hands', 'grip', 'plant']) assert.deepEqual(done[key], standing[key], `${key} back to standing`)
  assert.ok(knockdownEnds(kd) - 10 < 3.5, 'nobody stays down long')
})

test('the body never jumps or leaves the ground plan', () => {
  const kd = startKnockdown(10, 1, 0, 0, 0)
  let last = knockdownPose(kd, 9.99)
  for (let t = 9.995; t < knockdownEnds(kd) + 0.2; t += 0.005) {
    const pose = knockdownPose(kd, t)
    assert.ok(Math.abs(pose.tilt - last.tilt) < 0.1 && Math.abs(pose.hip - last.hip) < 0.1, `smooth at ${t.toFixed(3)}`)
    assert.ok(pose.tilt >= -0.5 && pose.tilt <= KNOCKDOWN.flat + 1e-9, `tilt ${pose.tilt}`)
    assert.ok(pose.hip >= KNOCKDOWN.floor - 1e-9 && pose.hip <= 1 + 1e-9, `hip ${pose.hip}`)
    assert.ok(pose.slide >= 0 && pose.slide <= KNOCKDOWN.slide + 1e-9 && pose.slide >= last.slide - 1e-9, 'carried back, never pulled forward')
    assert.ok(pose.grip >= 0 && pose.grip <= 1 && pose.plant >= 0 && pose.plant <= 1)
    last = pose
  }
})

test('a word from the ground', () => {
  assert.ok(KNOCKDOWN_LINES.includes(knockdownLine('npc-3', 1)))
  assert.equal(knockdownLine('npc-3', 1), knockdownLine('npc-3', 1))
})
