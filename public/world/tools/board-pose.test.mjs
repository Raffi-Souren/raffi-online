import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
const { createBoardPose } = await import('../engine/humanoid-pose.js')

/** A minimal skater: pelvis, two legs and two arms, standing upright. */
function skater() {
  const model = new THREE.Group()
  const bone = (name, parent, x, y, z) => { const b = new THREE.Bone(); b.name = name; b.position.set(x, y, z); parent.add(b); return b }
  const pelvis = bone('pelvis', model, 0, 0.98, 0)
  for (const [side, x] of [['l', 0.11], ['r', -0.11]]) {
    const thigh = bone('thigh_' + side, pelvis, x, -0.05, 0)
    const calf = bone('calf_' + side, thigh, 0, -0.43, 0.02)
    bone('foot_' + side, calf, 0, -0.42, -0.02)
  }
  const spine = bone('spine_03', pelvis, 0, 0.35, 0)
  for (const [side, x] of [['l', 0.18], ['r', -0.18]]) {
    const upper = bone('upperarm_' + side, spine, x, 0.12, 0)
    bone('lowerarm_' + side, upper, x * 1.4, -0.02, 0)
  }
  model.updateMatrixWorld(true)
  return { model, pelvis, thigh: model.getObjectByName('thigh_l'), arm: model.getObjectByName('upperarm_l') }
}

test('the board pose never builds on itself when the clip under it holds still', () => {
  const { model, pelvis, thigh, arm } = skater()
  const pose = createBoardPose(model)
  const standing = pelvis.position.y
  // One frame: put back what the pose changed, step the clip (which here,
  // like a held idle, rewrites nothing), lay the pose on again.
  const frame = () => { pose.restore(); pose.update({}, 0, 0) }
  frame()
  const first = { pelvis: pelvis.position.y, thigh: thigh.quaternion.clone(), arm: arm.quaternion.clone() }
  assert.ok(Math.abs(first.pelvis - (standing - 0.10)) < 1e-6, 'the pose should sit the hips 10 cm lower')
  for (let i = 0; i < 120; i++) frame()
  assert.ok(Math.abs(pelvis.position.y - first.pelvis) < 1e-6, `the hips sank to ${pelvis.position.y.toFixed(2)} m over two seconds`)
  assert.ok(thigh.quaternion.angleTo(first.thigh) < 1e-4, 'the legs drifted')
  assert.ok(arm.quaternion.angleTo(first.arm) < 1e-4, 'the arms drifted')
  // Off the board, the clip's own pose comes back.
  pose.restore()
  assert.ok(Math.abs(pelvis.position.y - standing) < 1e-6)
})

test('the trailing foot kicks off, both ankles follow the incline and a grab brings a hand down', () => {
  const { model, arm } = skater()
  const pose = createBoardPose(model)
  const rear = model.getObjectByName('foot_l')
  const lead = model.getObjectByName('foot_r')
  const at = bone => bone.getWorldPosition(new THREE.Vector3())
  function frame(controls) {
    pose.restore()
    pose.update(controls, 5, 0)
    return { rear: at(rear), lead: at(lead), arm: arm.quaternion.clone() }
  }
  const neutral = frame({})
  const push = frame({ push:1, crouch:.05 })
  assert.ok(push.rear.z > neutral.rear.z + .20)
  assert.ok(push.rear.x > neutral.rear.x + .13)
  assert.ok(push.lead.distanceTo(neutral.lead) < .001)
  const slope = frame({ pitch:-.38, crouch:.10 })
  assert.ok(slope.lead.y > slope.rear.y + .15)
  const held = frame({ airborne:true, grab:'INDY', crouch:.30, catch:true })
  assert.ok(held.arm.angleTo(neutral.arm) > .25)
  const release = frame({})
  assert.ok(release.arm.angleTo(neutral.arm) < .001)
  assert.ok(release.rear.distanceTo(neutral.rear) < .001)
})

test('carving loads the hips, opens the arms and restores the stance before a trick', () => {
  const { model, pelvis, arm } = skater()
  const pose = createBoardPose(model)
  const shoulders = model.getObjectByName('spine_03')
  const deck = new THREE.Group()
  deck.rotation.y = -Math.PI / 2
  const frame = (carve, reduced = false) => {
    pose.restore()
    pose.update({ carve }, 9, { deck, reduced })
    return { hips: pelvis.position.clone(), chest: shoulders.quaternion.clone(), hand: arm.quaternion.clone() }
  }
  const straight = frame(0)
  const left = frame(-.26)
  const right = frame(.26)
  assert.ok(left.hips.y < straight.hips.y - .02)
  assert.ok(right.hips.y < straight.hips.y - .02)
  assert.ok(left.chest.angleTo(right.chest) > .08)
  assert.ok(left.hand.angleTo(right.hand) > .10)
  assert.ok(frame(-.26, true).hips.y > left.hips.y)
  for (let i = 0; i < 180; i++) frame(i % 2 ? .26 : -.26)
  const again = frame(0)
  assert.ok(again.hips.distanceTo(straight.hips) < 1e-6)
  assert.ok(again.chest.angleTo(straight.chest) < .001)
  assert.ok(again.hand.angleTo(straight.hand) < .001)
  pose.restore()
  pose.update({ airborne: true, grab: 'INDY' }, 9)
  assert.ok(shoulders.quaternion.angleTo(new THREE.Quaternion()) < .001)
})
