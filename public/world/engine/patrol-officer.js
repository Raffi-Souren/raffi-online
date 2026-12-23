/** The foot patrol, in the same scale and local axes as the neighbourhood.
 * One indexed skin, one material, no external assets or per-frame vertex writes. */
import * as THREE from 'three'
import { ANKLE, HIP, officerStance, officerStride } from '../game/officer-pose-core.js'
import { createKnockdownPose } from './knockdown-pose.js'

const ink = '#162035', navy = '#273b5a', twill = '#394f70', seam = '#59718f'
const leather = '#161c29', sole = '#0e1119', brass = '#ffd27b', tape = '#9cdbdf'
const rigs = new WeakMap()
const pitch = new THREE.Quaternion(), goal = new THREE.Quaternion()
const sideAxis = new THREE.Vector3(1, 0, 0)

export function makeOfficer(index = 0) {
  const skin = index % 2 ? '#9f6346' : '#c38b6c'
  const shade = index % 2 ? '#693b2e' : '#914e40'
  const beard = index % 2 ? '#2a2224' : '#423437'
  const vertices = [], colours = [], indices = [], joints = [], weights = [], bones = []
  const rgb = new THREE.Color()
  function joint(name, parent, x, y, z = 0) {
    const bone = new THREE.Bone()
    bone.name = name
    bone.position.set(x, y, z)
    if (parent) parent.add(bone)
    bones.push(bone)
    return bone
  }

  // Build in bind space. The last optional bone blends in below a bent
  // sleeve or knee, so the cloth stays continuous through the stride.
  function vertex(bone, x, y, z, lower = bone, mix = 0) {
    vertices.push(x, y, z)
    colours.push(rgb.r, rgb.g, rgb.b)
    joints.push(bones.indexOf(bone), bones.indexOf(lower), 0, 0)
    weights.push(1 - mix, mix, 0, 0)
  }
  function profile(bone, x, color, rows, sides = 10, lower) {
    for (let r = 0; r < rows.length; r++) {
      // Height, half width, half depth, Z offset, bend weight, baked shading.
      const [y, w, d, z = 0, mix = 0, tone = 1] = rows[r]
      rgb.set(color).multiplyScalar(tone)
      const start = vertices.length / 3
      for (let i = 0; i < sides; i++) {
        const a = i * 2 * Math.PI / sides
        vertex(bone, x + Math.sin(a) * w, y, z + Math.cos(a) * d, lower, mix)
        if (r === 0) continue
        const p = start + i, q = start + (i + 1) % sides
        indices.push(p - sides, q - sides, p, q - sides, q, p)
      }
    }
  }
  function oval(bone, color, x, y, z, w, h, d, sides = 6) {
    profile(bone, x, color, [
      [y - h, .001, .001, z], [y - .58 * h, .86 * w, .86 * d, z],
      [y + .58 * h, .86 * w, .86 * d, z], [y + h, .001, .001, z],
    ], sides)
  }
  function trim(bone, color, x, y, z, w, h, d, angle = 0, yaw = 0) {
    const start = vertices.length / 3, c = Math.cos(angle), s = Math.sin(angle)
    const cy = Math.cos(yaw), sy = Math.sin(yaw)
    rgb.set(color)
    for (const dz of [-d / 2, d / 2]) for (const dy of [-h / 2, h / 2]) for (const dx of [-w / 2, w / 2]) {
      const across = c * dx - s * dy
      vertex(bone, x + cy * across + sy * dz, y + s * dx + c * dy, z + cy * dz - sy * across)
    }
    for (const i of [4,5,6,5,7,6, 0,2,1,1,2,3, 0,4,2,4,6,2, 1,3,5,3,7,5, 2,6,3,3,6,7, 0,1,4,1,5,4]) indices.push(start + i)
  }

  const pelvis = joint('pelvis', null, 0, HIP)
  const chest = joint('spine_01', pelvis, 0, .05)
  const head = joint('head', chest, 0, .545)
  profile(pelvis, 0, ink, [[.835,.02,.03,0,0,.48],[.87,.154,.099],[.95,.174,.129],[1.04,.15,.115]])
  profile(pelvis, 0, leather, [[.954,.18,.133],[1.014,.18,.133]], 14)
  trim(pelvis, '#afb5ba', 0,.985,.135,.072,.041,.012)
  trim(pelvis, ink, 0,.985,.142,.052,.022,.005)
  profile(chest, 0, navy, [
    [.987,.161,.119,0,0,.48],[1.049,.178,.14],[1.104,.168,.13,0,0,.77],[1.25,.19,.148,.005],
    [1.381,.197,.139,0,0,1.12],[1.459,.211,.102,-.007],[1.503,.091,.084,0,0,.67],[1.51,.01,.01],
  ], 14)
  // Stand collar, zip, pocket flaps, a clipped shoulder radio and utility belt.
  profile(chest, 0, skin, [[1.471,.067,.068,0,0,.5],[1.603,.062,.064,0,0,.8]])
  profile(chest, 0, ink, [[1.456,.098,.097],[1.521,.078,.077],[1.522,.059,.056]])
  trim(chest, ink, 0,1.278,.139,.009,.26,.034)
  for (const sign of [-1, 1]) {
    trim(chest, twill, sign * .078,1.288,.127,.095,.083,.032,0,sign * .316)
    trim(chest, seam, sign * .082,1.322,.14,.095,.011,.013,0,sign * .316)
    trim(chest, twill, sign * .049,1.452,.095,.052,.108,.031,-sign * .47)
    trim(chest, ink, sign * .149,1.472,-.006,.08,.017,.084,-sign * .26)
    trim(pelvis, leather, sign * .119,.96,.102,.072,.115,.059)
    trim(pelvis, navy, sign * .119,.992,.13,.067,.028,.01)
  }
  trim(chest, leather, -.123,1.375,.11,.068,.085,.047,.13,-.5)
  trim(chest, ink, -.15,1.442,.096,.009,.063,.012,.13,-.5)
  for (let i = 0; i < 3; i++) trim(chest, seam, -.136,1.361 + .012 * i,.132,.046,.005,.004,.13,-.5)
  // A fictional pair of crossing river lines, repeated on the back and cap.
  for (const sign of [-1, 1]) {
    trim(chest, brass, .086 + sign * .015,1.373,.125 - sign * .005,.038,.016,.013,sign * .43,.34)
    trim(chest, tape, sign * .062,1.366,-.127,.132,.019,.015,sign * .24,-sign * .24)
  }

  // The jaw and stubble share the cheek profile. A second shell showed
  // as a strap through the mouth and neck when the head turned.
  profile(head, 0, skin, [
    [1.523,.024,.033,.045,0,.23],[1.542,.054,.066,.043,0,.33],
    [1.568,.072,.081,.029,0,index % 2 ? .69 : .53],[1.589,.078,.088,.023,0,.94],
    [1.629,.089,.103,.008],[1.653,.087,.098,.007,0,.79],
    [1.682,.089,.104,.005,0,.78],[1.724,.085,.098,.003,0,.53],
  ], 14)
  // Nape and cropped temples, open at the face.
  profile(head, 0, beard, [[1.571,.043,.028,-.057],[1.616,.077,.056,-.05],
    [1.675,.092,.068,-.042],[1.715,.089,.074,-.031]], 10)
  for (const sign of [-1, 1]) {
    oval(head, shade, sign * .087,1.625,.001,.014,.032,.019)
    oval(head, skin, sign * .089,1.63,.006,.012,.024,.015)
    oval(head, '#ceb9a3', sign * .033,1.644,.098,.017,.006,.008)
    oval(head, sole, sign * .032,1.645,.104,.007,.006,.003)
    trim(head, beard, sign * .033,1.662,.098,.037,.007,.009,sign * .095,sign * .42)
    trim(head, beard, sign * .084,1.66,.025,.009,.055,.023)
  }
  profile(head, 0, skin, [[1.599,.008,.008,.11,0,.55],[1.609,.017,.016,.118],[1.655,.008,.007,.101,0,.86]], 6)
  oval(head, shade, 0,1.582,.111,.026,.005,.005, 6)
  profile(head, 0, navy, [[1.683,.099,.116],[1.729,.104,.121],[1.765,.089,.101],[1.786,.001,.001]], 14)
  profile(head, 0, ink, [[1.679,.1,.116],[1.706,.103,.121]], 14)
  oval(head, ink, 0,1.689,.117,.11,.007,.076, 10)
  trim(head, brass, 0,1.731,.117,.032,.017,.008)

  const limbs = [-1, 1].map(sign => {
    const id = sign === 1 ? 'l' : 'r', x = sign * .093, arm = sign * .209
    const thigh = joint('thigh_' + id, pelvis, x, 0)
    const knee = joint('calf_' + id, thigh, 0, (ANKLE - HIP) / 2)
    const boot = joint('foot_' + id, knee, 0, (ANKLE - HIP) / 2)
    profile(thigh, x, ink, [
      [.108,.061,.069,0,1,.65],[.19,.061,.066,0,1],[.338,.074,.079,-.012,1],
      [.464,.067,.076,0,.87,.73],[.52,.073,.081,.006,.5,1.21],[.601,.078,.085],
      [.802,.095,.113],[.921,.088,.102,0,0,.61],
    ], 8, knee)
    profile(boot, x, sole, [[.002,.067,.143,.055],[.031,.069,.147,.055]])
    profile(boot, x, leather, [[.03,.069,.147,.055],[.082,.067,.138,.053],[.12,.066,.092,.014],[.183,.064,.065]])
    profile(knee, x, navy, [[.137,.066,.073],[.173,.068,.074]], 8)

    const shoulder = joint('upperarm_' + id, chest, arm, .419)
    const elbow = joint('lowerarm_' + id, shoulder, 0, -.304)
    const hand = joint('hand_' + id, elbow, 0, -.267)
    profile(shoulder, arm, navy, [
      [.852,.04,.045,0,1],[.941,.045,.049,0,1],[1.041,.057,.062,0,1],
      [1.115,.054,.056,0,.5,.68],[1.187,.058,.064],[1.362,.068,.074],
      [1.421,.065,.071],[1.46,.043,.053],[1.468,.004,.006],
    ], 8, elbow)
    profile(shoulder, arm, tape, [[1.283,.065,.071],[1.301,.066,.072]], 8)
    profile(elbow, arm, ink, [[.846,.042,.047],[.882,.047,.051]], 8)
    oval(hand, skin, arm,.805,0,.033,.076,.051)
    oval(hand, skin, arm - sign * .027,.795,.041,.016,.046,.019)
    for (let finger = 0; finger < 4; finger++) {
      const tip = .696 + Math.abs(finger - 1) * .008, z = .033 - finger * .022
      profile(hand, arm, skin, [
        [tip,.001,.001,z],[tip + .008,.012,.01,z],[.757,.016,.012,z],[.781,.01,.01,z],
      ], 4)
    }
    return { sign, thigh, knee, boot, shoulder, elbow, hand }
  })

  const geometry = new THREE.BufferGeometry()
  geometry.setIndex(indices)
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3))
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(joints, 4))
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4))
  geometry.computeVertexNormals()
  const mesh = new THREE.SkinnedMesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .82 }))
  mesh.name = 'ped:suit'
  mesh.userData = { rig: 'biped', arch: 'suit', patrolOfficer: true }
  mesh.castShadow = mesh.receiveShadow = true
  mesh.add(pelvis)
  mesh.bind(new THREE.Skeleton(bones))
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .9, 0), 1.4)
  rigs.set(mesh, { pelvis, chest, head, limbs, phase: 0, weight: 0, reach: 0 })
  animateOfficer(mesh)
  return mesh
}

export function animateOfficer(mesh, { dt = 0, distance = 0, reach = 0, reducedMotion = false, fall = null } = {}) {
  const rig = rigs.get(mesh)
  const { pelvis, chest, head, limbs } = rig
  rig.fallPose?.restore()
  pelvis.rotation.set(0, 0, 0)
  const speed = dt > 0 ? distance / dt : 0
  const stride = officerStride(speed)
  const blend = dt > 0 ? 1 - Math.exp(-dt * 16) : 1
  rig.phase = dt > 0 ? (rig.phase + distance / stride.length) % 1 : 0
  rig.weight += (Math.min(1, speed / 1.1) - rig.weight) * blend
  rig.reach += (reach - rig.reach) * blend
  const stance = officerStance(rig.phase, stride, rig.weight)
  const swing = Math.cos(rig.phase * Math.PI * 2) * rig.weight
  const run = stride.run * rig.weight
  pelvis.position.y = stance.hip
  chest.rotation.set(.14 * run + .085 * rig.reach, (reducedMotion ? 0 : .12 * swing) + .14 * rig.reach, 0)
  head.rotation.set(-.75 * chest.rotation.x, -chest.rotation.y, 0)
  for (const [i, limb] of limbs.entries()) {
    const { sign, shoulder, elbow, hand } = limb
    const leg = stance.legs[i]
    limb.thigh.rotation.x = leg.thigh
    limb.knee.rotation.x = leg.knee
    limb.boot.rotation.set(leg.ankle, 0, 0)
    // Right palm up facing the runner, left forearm drawn in across the vest.
    const arm = .12 + .21 * run - sign * swing * (.34 + .24 * run)
    shoulder.rotation.set(THREE.MathUtils.lerp(arm, sign < 0 ? -1.31 : -.21, rig.reach), 0, sign * (.105 + .04 * run))
    elbow.rotation.x = THREE.MathUtils.lerp(-.26 - run * .79, sign < 0 ? -.54 : -2.28, rig.reach)
    elbow.rotation.z = THREE.MathUtils.lerp(-sign * (.105 + .21 * run), sign > 0 ? -.72 : 0, rig.reach)
    hand.rotation.set(sign < 0 ? -1.15 * rig.reach : 0, (sign < 0 ? 1.44 : -.55) * rig.reach, 0)
  }
  if (fall) {
    // Keep the collision root upright. Reuse the residents' hand / foot
    // solver in world space, turning the figure about the hips.
    rig.fallPose ??= createKnockdownPose(pelvis)
    rig.frame ??= { origin: new THREE.Vector3(), forward: new THREE.Vector3(), right: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0), hip: HIP }
    const frame = rig.frame
    const lift = reducedMotion ? 0 : fall.lift || 0
    // The resident solver targets the ankle 6% of the hip height above
    // ground. Patrol boots have a thicker sole and a higher ankle.
    frame.origin.copy(mesh.position).y += lift + ANKLE - HIP * .06
    frame.forward.set(0, 0, 1).applyQuaternion(mesh.quaternion)
    frame.right.set(1, 0, 0).applyQuaternion(mesh.quaternion)
    // The cap and jacket add thickness on the ground. Roll the shoulder
    // into the impact, then square it above the supporting elbow to rise.
    const spread = THREE.MathUtils.smoothstep(fall.tilt, 1.1, 1.5)
    pelvis.position.y = HIP * fall.hip + lift + .03 * (1 - fall.hip) + .035 * spread
    const roll = fall.roll * fall.side * (fall.phase === 'rise' ? .1 : 1)
    pelvis.rotation.set(-fall.tilt, reducedMotion ? 0 : roll, 0)
    mesh.updateMatrixWorld(true)
    // The base stance is static, so keep both feet planted until the
    // pelvis has risen back to standing height.
    const plant = Math.max(fall.plant, 1 - THREE.MathUtils.smoothstep(fall.hip, .975, 1))
    // With the broader shoulders of the jacket, spread the arms as the
    // back lands so there is room for the elbows beside the body.
    const hands = fall.hands.map(([out, up, forward]) => [out * (1 + .22 * spread), up, forward])
    rig.fallPose.update({ ...fall, plant, hands }, frame)
    // Keep the boot flat as the knee folds, toes up when lying back.
    for (const { knee, boot, hand, elbow } of limbs) {
      pitch.setFromAxisAngle(sideAxis, -Math.max(0, fall.tilt - .24))
      knee.getWorldQuaternion(goal).invert().multiply(mesh.quaternion).multiply(pitch)
      boot.quaternion.slerp(goal, plant)
      const brace = 1 - THREE.MathUtils.smoothstep(hand.matrixWorld.elements[13] - frame.origin.y, .04, .2)
      if (brace) {
        pitch.setFromAxisAngle(sideAxis, -1.55)
        elbow.getWorldQuaternion(goal).invert().multiply(mesh.quaternion).multiply(pitch)
        hand.quaternion.slerp(goal, brace)
      }
    }
  }
}

export function disposeOfficer(mesh) {
  mesh.removeFromParent()
  mesh.skeleton.dispose()
  mesh.geometry.dispose()
  mesh.material.dispose()
  rigs.delete(mesh)
}
