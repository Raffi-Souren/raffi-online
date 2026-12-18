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
  const skin = index % 2 ? '#995638' : '#be7c55'
  const shade = index % 2 ? '#743f30' : '#97543d'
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
    rgb.set(color)
    for (let r = 0; r < rows.length; r++) {
      // Height, half width, half depth, Z offset, bend weight.
      const [y, w, d, z = 0, mix = 0] = rows[r]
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
  function trim(bone, color, x, y, z, w, h, d, angle = 0) {
    const start = vertices.length / 3, c = Math.cos(angle), s = Math.sin(angle)
    rgb.set(color)
    for (const dz of [-d / 2, d / 2]) for (const dy of [-h / 2, h / 2]) for (const dx of [-w / 2, w / 2]) {
      vertex(bone, x + c * dx - s * dy, y + s * dx + c * dy, z + dz)
    }
    for (const i of [4,5,6,5,7,6, 0,2,1,1,2,3, 0,4,2,4,6,2, 1,3,5,3,7,5, 2,6,3,3,6,7, 0,1,4,1,5,4]) indices.push(start + i)
  }

  const pelvis = joint('pelvis', null, 0, HIP)
  const chest = joint('spine_01', pelvis, 0, .05)
  const head = joint('head', chest, 0, .545)
  profile(pelvis, 0, ink, [[.835,.02,.03],[.87,.16,.1],[.95,.184,.131],[1.04,.15,.115]])
  profile(pelvis, 0, leather, [[.954,.185,.134],[1.014,.185,.134]], 14)
  trim(pelvis, '#afb5ba', 0,.985,.135,.072,.041,.012)
  trim(pelvis, ink, 0,.985,.142,.052,.022,.005)
  profile(chest, 0, navy, [
    [.987,.163,.119],[1.049,.187,.14],[1.104,.174,.13],[1.25,.20,.151,.005],
    [1.381,.214,.142],[1.459,.229,.105,-.007],[1.503,.094,.084],[1.51,.01,.01],
  ], 14)
  // Stand collar, zip, pocket flaps, a clipped shoulder radio and utility belt.
  profile(chest, 0, skin, [[1.471,.072,.073],[1.603,.066,.068]])
  profile(chest, 0, ink, [[1.456,.108,.103],[1.537,.084,.086],[1.538,.068,.066]])
  trim(chest, ink, 0,1.278,.142,.014,.26,.034)
  for (const sign of [-1, 1]) {
    trim(chest, twill, sign * .083,1.288,.137,.098,.091,.032)
    trim(chest, seam, sign * .083,1.322,.15,.098,.012,.014)
    trim(chest, twill, sign * .054,1.46,.096,.057,.118,.031,-sign * .47)
    trim(chest, ink, sign * .164,1.472,-.006,.08,.017,.084,-sign * .26)
    trim(pelvis, leather, sign * .131,.96,.102,.072,.115,.059)
    trim(pelvis, navy, sign * .131,.992,.13,.067,.028,.01)
  }
  trim(chest, leather, -.136,1.375,.12,.068,.085,.047,.13)
  trim(chest, ink, -.163,1.442,.118,.009,.063,.012,.13)
  for (let i = 0; i < 3; i++) trim(chest, seam, -.136,1.361 + .012 * i,.145,.046,.005,.004,.13)
  // A fictional pair of crossing river lines, repeated on the back and cap.
  for (const sign of [-1, 1]) {
    trim(chest, brass, .087 + sign * .015,1.373,.146,.038,.016,.011,sign * .43)
    trim(chest, tape, sign * .062,1.366,-.135,.132,.019,.014,sign * .24)
  }

  // Jaw, cheekbones, ears, cropped hair and a visor shading the eye sockets.
  profile(head, 0, skin, [
    [1.521,.023,.043,.047],[1.547,.066,.08,.042],[1.59,.093,.101,.021],
    [1.648,.103,.115,.009],[1.717,.099,.108,.004],[1.762,.066,.078],
  ], 14)
  profile(head, 0, beard, [[1.53,.05,.055,.042],[1.555,.076,.085,.039],[1.583,.093,.103,.022]], 14)
  oval(head, beard, 0,1.666,-.061,.108,.107,.085, 10)
  for (const sign of [-1, 1]) {
    oval(head, shade, sign * .099,1.628,.004,.02,.036,.023)
    oval(head, skin, sign * .103,1.632,.01,.016,.026,.019)
    oval(head, '#dac5af', sign * .042,1.657,.112,.022,.009,.008)
    oval(head, sole, sign * .041,1.657,.119,.008,.008,.006)
    trim(head, beard, sign * .043,1.672,.115,.042,.009,.012,-sign * .08)
    trim(head, beard, sign * .095,1.665,.04,.014,.058,.024)
  }
  profile(head, 0, skin, [[1.603,.009,.01,.124],[1.616,.02,.019,.13],[1.667,.01,.009,.115]], 6)
  trim(head, shade, 0,1.59,.123,.044,.01,.009)
  trim(head, beard, 0,1.589,.129,.038,.004,.004)
  profile(head, 0, navy, [[1.694,.114,.132],[1.736,.119,.138],[1.778,.098,.11],[1.801,.001,.001]], 14)
  profile(head, 0, ink, [[1.687,.113,.132],[1.716,.117,.137]], 14)
  oval(head, ink, 0,1.698,.128,.128,.009,.082, 12)
  trim(head, brass, 0,1.746,.135,.044,.017,.007)

  const limbs = [-1, 1].map(sign => {
    const id = sign === 1 ? 'l' : 'r', x = sign * .098, arm = sign * .245
    const thigh = joint('thigh_' + id, pelvis, x, 0)
    const knee = joint('calf_' + id, thigh, 0, (ANKLE - HIP) / 2)
    const boot = joint('foot_' + id, knee, 0, (ANKLE - HIP) / 2)
    profile(thigh, x, ink, [
      [.108,.072,.079,0,1],[.19,.067,.075,0,1],[.338,.084,.087,-.012,1],
      [.464,.075,.079,0,.87],[.52,.081,.089,.006,.5],[.601,.091,.096],
      [.802,.104,.119],[.921,.093,.105],
    ], 8, knee)
    profile(boot, x, sole, [[.002,.079,.147,.055],[.031,.081,.153,.055]])
    profile(boot, x, leather, [[.03,.081,.153,.055],[.082,.079,.144,.053],[.12,.076,.098,.014],[.183,.069,.073]])
    profile(knee, x, navy, [[.137,.076,.08],[.173,.078,.081]], 8)

    const shoulder = joint('upperarm_' + id, chest, arm, .419)
    const elbow = joint('lowerarm_' + id, shoulder, 0, -.304)
    const hand = joint('hand_' + id, elbow, 0, -.267)
    profile(shoulder, arm, navy, [
      [.852,.048,.052,0,1],[.941,.052,.061,0,1],[1.041,.068,.069,0,1],
      [1.115,.065,.06,0,.5],[1.187,.072,.071],[1.362,.082,.089],
      [1.421,.08,.086],[1.466,.053,.066],[1.478,.008,.009],
    ], 8, elbow)
    profile(shoulder, arm, tape, [[1.283,.081,.084],[1.304,.082,.086]], 8)
    profile(elbow, arm, ink, [[.846,.05,.054],[.882,.054,.059]], 8)
    oval(hand, skin, arm,.805,0,.039,.077,.057)
    oval(hand, skin, arm - sign * .032,.795,.045,.02,.05,.022)
    for (let finger = 0; finger < 4; finger++) {
      oval(hand, skin, arm,.741 + Math.abs(finger - 1) * .007,.036 - finger * .024,.021,.052,.015, 4)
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
    shoulder.rotation.set(THREE.MathUtils.lerp(arm, sign < 0 ? -1.31 : -.21, rig.reach), 0, sign * .096)
    elbow.rotation.x = THREE.MathUtils.lerp(-.26 - run * .79, sign < 0 ? -.54 : -2.28, rig.reach)
    elbow.rotation.z = sign > 0 ? -.72 * rig.reach : 0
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
