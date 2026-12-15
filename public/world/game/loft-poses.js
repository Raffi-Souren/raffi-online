/** A transient layer over Raf's clips. The existing two-bone solver plants
 * hands and feet, the collision controller remains the only owner of height. */
import * as THREE from 'three'
import { createKnockdownPose } from '../engine/knockdown-pose.js'

/**
 * An original cut-and-sew windbreaker, built cuff to cuff in one draw.
 * Cross sections taper from the loose, wind-filled back into short cuffs.
 * The back chevron dips towards the centre and wraps around the sleeves.
 */
function makeWindbreaker() {
  const positions = [], colors = []
  const ink = new THREE.Color()
  const vertex = (point, color) => {
    positions.push(...point)
    ink.set(color)
    colors.push(ink.r, ink.g, ink.b)
  }
  const sections = [
    // distance from zip, shoulder, hem, front, wind-filled back
    [0.008, 1.53, 0.99, 0.23, -0.42],
    [0.14, 1.54, 1.01, 0.22, -0.40],
    [0.24, 1.53, 1.09, 0.16, -0.36],
    [0.37, 1.56, 1.29, 0.10, -0.25],
    [0.51, 1.60, 1.39, 0.05, -0.18],
    [0.59, 1.62, 1.47, 0.03, -0.12],
    [0.65, 1.62, 1.50, 0.02, -0.10],
  ]
  const cuts = [...sections.map(([x, ...shape]) => [-x, ...shape]).reverse(), ...sections]
  const rings = cuts.map(([x, top, hem, front, back]) => {
    const band = hem + (top - hem) * (0.39 + Math.abs(x) * 0.34)
    const piping = Math.min(0.04, (top - hem) * 0.13)
    return [
      [x, top, 0.01], [x, top - piping, front], [x, hem, front * 0.8],
      [x, hem, back * 0.72], [x, hem + piping, back * 0.87],
      [x, band, back], [x, band + piping, back], [x, band + piping * 2, back * 0.97],
      [x, top - piping, back * 0.58],
    ]
  })
  const panels = [0x297ccc, 0x185aa3, 0x112340, 0x162c54, 0x113d7d, 0xff8740, 0xffefd3, 0x236ad1, 0x479bee]
  for (let i = 1; i < rings.length; i++) {
    const left = rings[i - 1], right = rings[i]
    const cuff = i === 1 || i === rings.length - 1
    for (let j = 0; j < panels.length; j++) {
      const k = (j + 1) % panels.length
      const zip = i === sections.length && j === 1
      const color = cuff ? 0x162c54 : zip ? 0xffab51 : panels[j]
      for (const point of [left[j], right[j], left[k], right[j], right[k], left[k]]) vertex(point, color)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }))
  mesh.name = 'Blue Loft · windbreaker'
  return mesh
}

export function createLoftPose(model) {
  const limbs = createKnockdownPose(model)
  const pelvis = model.getObjectByName('pelvis')
  const root = new THREE.Quaternion()
  const joint = new THREE.Quaternion()
  const at = new THREE.Vector3()
  const standing = new THREE.Vector3()
  const frame = {
    origin: new THREE.Vector3(), right: new THREE.Vector3(), up: new THREE.Vector3(),
    forward: new THREE.Vector3(), hip: 1,
  }
  // The ankle should stay level when IK bends a knee over a planted shoe.
  model.getWorldQuaternion(root).invert()
  const ankles = ['foot_l', 'foot_r'].map(name => model.getObjectByName(name)).filter(Boolean)
    .map(bone => ({ bone, rest: root.clone().multiply(bone.getWorldQuaternion(joint)), clip: new THREE.Quaternion() }))
  let applied = false, jacket = null
  return {
    restore() {
      if (!applied) return
      limbs.restore()
      pelvis.position.copy(standing)
      for (const { bone, clip } of ankles) bone.quaternion.copy(clip)
      if (jacket) jacket.visible = false
      applied = false
    },
    update(pose, drifting) {
      if (!pose || !pelvis) return
      applied = true
      standing.copy(pelvis.position)
      for (const { bone, clip } of ankles) clip.copy(bone.quaternion)
      model.getWorldPosition(frame.origin)
      model.getWorldQuaternion(root)
      frame.right.set(1, 0, 0).applyQuaternion(root)
      frame.up.set(0, 1, 0).applyQuaternion(root)
      frame.forward.set(0, 0, 1).applyQuaternion(root)
      pelvis.getWorldPosition(at).addScaledVector(frame.up, -pose.drop)
      pelvis.position.copy(pelvis.parent.worldToLocal(at))
      limbs.update(pose, frame)
      for (const { bone, rest } of ankles) {
        bone.parent.getWorldQuaternion(joint)
        bone.quaternion.slerp(joint.invert().multiply(root).multiply(rest), pose.plant ?? 1)
      }
      if (drifting) {
        if (!jacket) { jacket = makeWindbreaker(); model.add(jacket) }
        jacket.visible = true
      }
    },
    dispose() {
      if (!jacket) return
      jacket.removeFromParent()
      jacket.geometry.dispose()
      jacket.material.dispose()
      jacket = null
    },
  }
}
