/** Small two-bone presentation solver. Simulation/collision stay authoritative. */
import * as THREE from 'three'
const v=()=>new THREE.Vector3(),q=()=>new THREE.Quaternion()
export function createBoardPose(model){
  model.updateMatrixWorld(true)
  const pelvis=model.getObjectByName('pelvis'),rootRotation=model.getWorldQuaternion(q())
  const limbs=['l','r'].map(side=>({side,hip:model.getObjectByName('thigh_'+side),knee:model.getObjectByName('calf_'+side),ankle:model.getObjectByName('foot_'+side)}))
  for(const leg of limbs)if(leg.ankle){leg.footRest=rootRotation.clone().invert().multiply(leg.ankle.getWorldQuaternion(q()))}
  const a=v(),b=v(),c=v(),target=v(),direction=v(),pole=v(),bend=v(),knee=v(),from=v(),to=v(),delta=q(),parent=q(),world=q()
  const chest = model.getObjectByName('spine_01') || model.getObjectByName('spine_03')
  const neck = model.getObjectByName('neck_01')
  const sideOn = q().setFromAxisAngle(v().set(0, 1, 0), Math.PI / 2)
  const shoes = q(), frame = q(), angles = new THREE.Euler()
  const toe = q(), up = v().set(0, 1, 0)
  const arms = ['l', 'r'].map(side => ({
    sign: side === 'l' ? 1 : -1,
    upper: model.getObjectByName('upperarm_' + side),
    elbow: model.getObjectByName('lowerarm_' + side),
    wrist: model.getObjectByName('hand_' + side),
  }))
  // Bones have different local axes. Apply the turn in the rider's frame.
  function turn(bone, pitch, yaw) {
    if (!bone) return
    bone.parent.getWorldQuaternion(parent)
    world.copy(parent).invert().multiply(frame)
    delta.setFromEuler(angles.set(pitch, yaw, 0)).premultiply(world).multiply(world.invert())
    bone.quaternion.premultiply(delta)
    bone.updateWorldMatrix(false, true)
  }
  function aim(joint,child,point){
    joint.getWorldPosition(a);child.getWorldPosition(b);from.copy(b).sub(a).normalize();to.copy(point).sub(a).normalize();delta.setFromUnitVectors(from,to)
    joint.parent.getWorldQuaternion(parent);joint.quaternion.premultiply(parent.clone().invert().multiply(delta).multiply(parent));joint.updateWorldMatrix(false,true)
  }
  function solve(leg, point, toeAngle) {
    if(!leg.hip||!leg.knee||!leg.ankle)return
    leg.hip.getWorldPosition(a);leg.knee.getWorldPosition(b);leg.ankle.getWorldPosition(c)
    const origin=a.clone(),l1=a.distanceTo(b),l2=b.distanceTo(c),distance=Math.min(l1+l2-.0001,Math.max(.01,a.distanceTo(point)))
    direction.copy(point).sub(a).normalize();pole.set(0,0,1).transformDirection(model.matrixWorld)
    bend.copy(pole).addScaledVector(direction,-pole.dot(direction)).normalize()
    const along=(l1*l1-l2*l2+distance*distance)/(2*distance)
    knee.copy(origin).addScaledVector(direction,along).addScaledVector(bend,Math.sqrt(Math.max(0,l1*l1-along*along)))
    aim(leg.hip,leg.knee,knee);aim(leg.knee,leg.ankle,point)
    world.copy(shoes).multiply(toe.setFromAxisAngle(up, toeAngle)).multiply(leg.footRest)
    leg.ankle.parent.getWorldQuaternion(parent)
    leg.ankle.quaternion.copy(parent.invert().multiply(world))
    leg.ankle.updateWorldMatrix(false, true)
  }
  // Every bone the pose touches, so the clip's own values can be put back
  // before the next animation step. three.js only rewrites a bone when its
  // animated value changes, so on a clip that holds still a pose layered on
  // top would otherwise build on itself frame after frame (the pelvis sank
  // 10 cm a frame and the legs folded with it).
  const touched=[chest,neck,...limbs.flatMap(leg=>[leg.hip,leg.knee,leg.ankle]),...arms.flatMap(arm=>[arm.upper,arm.elbow])].filter(Boolean)
  let saved=null
  return {restore(){
    if(!saved)return
    if(pelvis)pelvis.position.copy(saved.pelvis)
    touched.forEach((bone,i)=>bone.quaternion.copy(saved.bones[i]))
    saved=null
  },update(pose={},speed=0,stance={}){
    saved={pelvis:pelvis?pelvis.position.clone():null,bones:touched.map(bone=>bone.quaternion.clone())}
    model.updateMatrixWorld(true)
    const { deck, switched, reduced } = stance
    const riding = deck && pose.carve != null
    const lead = riding && switched ? -1 : 1
    const pace = riding ? THREE.MathUtils.smoothstep(speed, 0, 3.5) : 0
    const carve = riding && !reduced ? pose.carve : 0
    const load = Math.abs(carve)
    model.getWorldQuaternion(frame)
    if (riding) deck.getWorldQuaternion(shoes).multiply(sideOn)
    else shoes.copy(frame)
    if (pelvis) {
      // Bend both knees under load. Face across the board, then open
      // the shoulders toward the nose and look through the turn.
      const p = pelvis.getWorldPosition(a)
      p.y -= .10 + (pose.crouch || 0) + pace * .028 + load * .17
      p.add(b.set(-lead * .026 * pace, 0, 0).applyQuaternion(frame))
      pelvis.position.copy(pelvis.parent.worldToLocal(p))
      pelvis.updateWorldMatrix(false, true)
    }
    const facing = stance.facing ?? lead * pace
    if (riding || facing) {
      turn(chest, .23 * carve, -.45 * facing - lead * .32 * carve)
      turn(neck, .43 * carve, -1.12 * facing - lead * .50 * carve)
    }
    for(const leg of limbs){
      const side=leg.side==='l'?1:-1
      // The model is side-on, so local X runs along the deck from
      // nose to tail. Match each ankle to its own truck on a slope.
      // Grip at .104 m plus .100 m from the sole to the ankle on both rigs.
      // Set the heel back so the middle of the sole sits over the trucks.
      target.set(side*.225, riding ? .204 : .09 + side*.225*Math.sin(pose.pitch || 0), riding ? -.052 : side*.012)
      if (side === lead && pose.push) {
        target.x += lead * pose.push * .21
        target.z += Math.abs(pose.push) * .27
        target.y -= Math.abs(pose.push) * .09
      }
      // A small trailing-foot flick clears the deck during the flip; both
      // shoes return to grip before the board descends.
      if(pose.airborne&&!pose.catch){target.y+=.08;target.z+=side===-1?.08:0}
      // The board banks less than the hips. Anchor the ankles to its
      // actual interpolated angle and keep the soles parallel to the grip.
      if (riding) deck.localToWorld(target.applyQuaternion(sideOn))
      else model.localToWorld(target)
      // Open the leading foot a little toward the nose.
      solve(leg, target, riding && side !== lead ? -.36 * lead : 0)
    }
    for (const { upper, elbow, wrist, sign } of arms) {
      if (!upper || !elbow) continue
      const reach = pose.grab && (pose.grab === 'NOSEGRAB' || pose.grab === 'MELON' ? sign < 0 : sign > 0)
      if (reach) target.set(sign*.24, .25, .10)
      else if (riding) target.set(sign * (.26 + .04 * pace + .28 * load),
        1.08 - (pose.crouch || 0) * .6 + .16 * load,
        -.02 + sign * lead * (.10 * pace + .36 * carve + (pose.push || 0) * .18))
      else target.set(sign*(pose.airborne?.42:.29),1.08-(pose.crouch||0)*.6,.04+(pose.balance||0)*.07 + sign*(pose.push||0)*.18)
      model.localToWorld(target)
      aim(upper, elbow, target)
      if (riding && wrist) {
        // Let one arm reach as the other tucks. Bend toward the chest's
        // forward side in rider space, independent of either arm's bind axes.
        upper.getWorldPosition(a)
        elbow.getWorldPosition(b)
        direction.subVectors(b, a).normalize()
        bend.set(0, 0, 1).applyQuaternion(frame)
        bend.addScaledVector(direction, -bend.dot(direction)).normalize()
        const flex = .32 + .08 * pace + .75 * load + sign * lead * .58 * carve
        target.copy(b).add(direction).addScaledVector(bend, Math.tan(flex))
        aim(elbow, wrist, target)
      }
    }
  }}
}
