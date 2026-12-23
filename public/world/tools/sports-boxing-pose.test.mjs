import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as THREE from 'three'
import { GLTFLoader } from '../vendor/loaders/GLTFLoader.js'
import { MeshoptDecoder } from '../vendor/utils/meshopt_decoder.module.js'
import { makeBoxer } from '../game/sports-boxer-pose.js'
// Run the authored clip and skeleton in Node. Pixel decoding belongs to the browser smoke.
async function loadRig(file) {
  const bytes = await readFile(new URL('../assets/population/' + file, import.meta.url))
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  loader.register(parser => ({
    name: 'test-texture',
    beforeRoot() { parser.loadTextureImage = () => Promise.resolve(new THREE.Texture()) },
  }))
  return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '')
}

async function corner(id) {
  const { scene, animations } = await loadRig(id + '-near.glb')
  const group = new THREE.Group()
  group.add(scene)
  const mixer = new THREE.AnimationMixer(scene)
  mixer.clipAction(animations.find(clip => clip.name === 'idle')).play()
  mixer.update(.25)
  const ring = new THREE.Scene()
  ring.add(group)
  const boxer = makeBoxer({ group }, ring, new THREE.MeshStandardMaterial(), new Set())
  const joint = name => group.getObjectByName(name).getWorldPosition(new THREE.Vector3())
  const pose = (state = {}, opts = {}) => {
    boxer.reset()
    boxer.update({ speed: 0, ...state }, 0, .25, opts)
    ring.updateMatrixWorld(true)
  }
  return { boxer, pose, joint, group }
}

for (const id of ['player', 'june']) {
  test(id + ' wears compact gloves and keeps the eyes visible behind a staggered guard', async () => {
    const { boxer, pose, joint } = await corner(id)
    const [lead, rear] = boxer.gloves
    const size = new THREE.Box3().setFromObject(lead, true).getSize(new THREE.Vector3())
    assert.ok(size.x <= .184 && size.z <= .16 && size.y <= .27, 'glove dimensions in metres ' + size.toArray())
    pose()
    assert.ok(lead.position.z - rear.position.z > .12)
    assert.ok(rear.position.y > lead.position.y + .04)
    for (const [i, glove] of boxer.gloves.entries()) {
      assert.ok(glove.position.distanceTo(joint(i ? 'hand_r' : 'hand_l')) < 1e-5)
      assert.ok(new THREE.Box3().setFromObject(glove, true).max.y < joint('head').y + .1)
    }
    const base = lead.position.clone()
    pose({ guarding: true })
    assert.ok(lead.position.y > base.y + .075 && lead.position.z < base.z)
    assert.ok(lead.position.distanceTo(rear.position) > .15)
  })
}

test('a straight lands on its striking pad at close range, even on a shorter opponent', async () => {
  const { boxer, pose, group } = await corner('player')
  for (const yaw of [0, 1.2, -2.8]) {
    group.rotation.y = yaw
    for (const [i, kind] of ['jab', 'counter'].entries()) {
      const contact = new THREE.Vector3(0, 1.38, .78).applyQuaternion(group.quaternion)
      const attack = { kind, impactAt: .2, elapsed: .2 }
      pose({ attack }, { contact })
      const pad = boxer.gloves[i].localToWorld(new THREE.Vector3(0, .17, 0))
      assert.ok(pad.distanceTo(contact) < .025, kind + ' error in metres ' + pad.distanceTo(contact))
    }
  }
})
