/** Close-up sidewalk vignettes. Only the visible near rig owns its prop. */
import * as THREE from 'three'
import { createCharacterAccessory } from './character-accessories.js'
import { residentGesture } from './resident-core.js'
import { settleShoulders } from './gait-pose.js'

// One instanced draw, including the lead. +z follows the resident along the sidewalk.
function createTerrier() {
  const coat = 0xaf6337, cream = 0xffe2ba, ears = 0x633627, nose = 0x1d1920
  const colors = [coat, cream, coat, cream, nose, 0x009e91, ears, ears, nose, nose, coat, cream, cream, cream, cream, 0x274647]
  const shape = new THREE.IcosahedronGeometry(1)
  const material = new THREE.MeshStandardMaterial({ roughness: .93 })
  const dog = new THREE.InstancedMesh(shape, material, colors.length)
  dog.name = 'sidewalk-terrier'
  dog.frustumCulled = false
  dog.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  colors.forEach((color, i) => dog.setColorAt(i, new THREE.Color(color)))
  const part = new THREE.Object3D(), link = new THREE.Vector3(), axis = new THREE.Vector3(0, 1, 0)
  function place(index, x, y, z, width, height, depth, pitch = 0) {
    part.position.set(x - .56, y, z + .32)
    part.rotation.set(pitch, 0, 0)
    part.scale.set(width, height, depth)
    part.updateMatrix()
    dog.setMatrixAt(index, part.matrix)
  }
  function animate(hand, { stride, sniff, wag }, moving) {
    const head = .43 - sniff
    place(0, 0, .255, 0, .118, .134, .268)
    place(1, 0, .307, .15, .112, .16, .112, .5)
    place(2, 0, head, .215, .14, .135, .145)
    place(3, 0, head - .047, .314, .092, .071, .104)
    place(4, 0, head - .023, .395, .039, .029, .028)
    place(5, 0, .347, .173, .127, .035, .13, .45)
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1
      place(6 + i, side * .114, head + .017, .189, .045, .105, .069, -.28)
      place(8 + i, side * .061, head + .022, .311, .018, .022, .019)
    }
    place(10, wag, .361, -.251, .046, .157, .043, -.55)
    for (let i = 0; i < 4; i++) {
      const diagonal = i === 0 || i === 3 ? 1 : -1
      const lift = moving ? Math.max(0, diagonal * Math.sin(stride)) * .05 : 0
      const swing = moving ? diagonal * Math.cos(stride) * .48 : 0
      place(11 + i, i % 2 ? .067 : -.067, .127 + lift, (i < 2 ? .146 : -.146) - swing * .1, .042, .15, .047, swing)
    }
    part.position.set(-.56, .38, .459)
    link.subVectors(hand, part.position)
    part.position.lerp(hand, .5)
    part.scale.set(.009, link.length() * .59, .009)
    part.quaternion.setFromUnitVectors(axis, link.normalize())
    part.updateMatrix()
    dog.setMatrixAt(15, part.matrix)
    dog.instanceMatrix.needsUpdate = true
  }
  dog.userData.triangles = colors.length * shape.attributes.position.count / 3
  dog.animate = animate
  dog.release = () => { dog.removeFromParent(); dog.dispose(); material.dispose(); shape.dispose() }
  return dog
}

export function createResidentPose(model, style) {
  const head = model.getObjectByName('head')
  const upper = model.getObjectByName('upperarm_r'), elbow = model.getObjectByName('lowerarm_r')
  const wrist = model.getObjectByName('hand_r'), grip = model.getObjectByName('middle_01_r') || wrist
  if (!head || !upper || !elbow || !wrist) return null
  const phone = style.activity === 'phone' ? createCharacterAccessory('phone') : null
  const dog = style.activity === 'walk-dog' ? createTerrier() : null
  const prop = phone || dog
  if (prop) {
    if (phone) phone.children[0].castShadow = false
    prop.visible = false
    model.add(prop)
  }
  const chest = model.getObjectByName('spine_01'), neck = model.getObjectByName('neck_01')
  const bones = phone ? [head, upper, elbow] : [head, chest, neck].filter(Boolean)
  const rest = bones.map(() => new THREE.Quaternion())
  const direction = new THREE.Vector3(), target = new THREE.Vector3(), palm = new THREE.Vector3()
  const parent = new THREE.Quaternion(), turn = new THREE.Quaternion()
  let saved = false, pose = { raise: 0, stride: 0 }

  function aim(joint, child, x, y, z) {
    direction.copy(child.position).normalize().applyQuaternion(joint.quaternion)
    joint.parent.getWorldQuaternion(parent).invert()
    target.set(x, y, z).applyQuaternion(model.quaternion).applyQuaternion(parent).normalize()
    turn.setFromUnitVectors(direction, target)
    joint.quaternion.premultiply(turn)
  }

  return {
    restore() {
      if (saved) bones.forEach((bone, i) => bone.quaternion.copy(rest[i]))
      saved = false
    },
    update(animation, speed, time, dt, reducedMotion, interrupted) {
      if (prop) prop.visible = false
      if (interrupted) return 0
      const still = !prop && !reducedMotion && (animation === 'idle' || animation === 'walk')
        ? Math.max(0, 1 - speed / 1.2) : 0
      if (!still && !prop && animation !== 'talk') return 0
      pose = residentGesture(style, animation, speed, time, reducedMotion, dt, pose)
      bones.forEach((bone, i) => rest[i].copy(bone.quaternion))
      saved = true
      head.rotation.x += pose.nod
      head.rotation.y += pose.turn
      if (still) settleShoulders(chest, neck, time, style.phase, still)
      if (!prop || (phone && pose.raise < .04)) return 0
      prop.visible = true
      if (phone) {
        aim(upper, elbow, -.1, -.83, .52)
        upper.quaternion.slerp(rest[1], 1 - pose.raise)
        aim(elbow, wrist, .36, .53, .77)
        elbow.quaternion.slerp(rest[2], 1 - pose.raise)
      }
      model.worldToLocal(grip.getWorldPosition(palm))
      if (dog) dog.animate(palm, pose, speed > .16)
      if (phone) {
        phone.position.copy(palm)
        phone.position.y += .036
        phone.rotation.set(.43, -.23, 0)
      }
      return prop.userData.triangles
    },
    dispose() { phone?.dispose(); dog?.release() },
  }
}
