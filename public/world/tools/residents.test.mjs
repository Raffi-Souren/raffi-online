import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as THREE from 'three'
import { GLTFLoader } from '../vendor/loaders/GLTFLoader.js'
import { MeshoptDecoder } from '../vendor/utils/meshopt_decoder.module.js'
import { coversPlayer, residentDetails, residentStyle, residentGesture } from '../engine/resident-core.js'
import { createNearCharacters } from '../engine/near-characters.js'
import { createResidentPose } from '../engine/resident-pose.js'
import { detailResident } from '../engine/resident-material.js'

const seed = i => ({ npcId: 'npc-' + i, appearanceSeed: 'FIXED:ambient:' + i })
const phone = residentStyle({ ...seed(8), activityId: 'willow-neighbor' })
const dog = residentStyle({ ...seed(7), activityId: 'willow-stroll' })
const rest = { stride: 0, raise: 0 }

test('resident details follow the active tier including legacy names and startup', () => {
  for (const tier of ['low', 'performance', undefined, 'unknown']) assert.equal(residentDetails(tier), false)
  for (const tier of ['balanced', 'high', 'ultra', 'medium', 'cinematic']) assert.equal(residentDetails(tier), true)
})

test('seeded presentation preserves recurring identities and occupied hands', () => {
  const styles = Array.from({ length: 16 }, (_, i) => residentStyle(seed(i)))
  assert.deepEqual(styles[7], residentStyle(seed(7)))
  assert.ok(styles.every(({ width, depth }) => width >= .96 && width <= 1.04 && depth >= .97 && depth <= 1.03))
  assert.ok(new Set(styles.map(style => style.dye.join())).size >= 3)
  assert.ok(Math.abs(styles[5].phase - styles[6].phase) > .3, 'the two friends should not nod in sync')
  assert.equal(phone.activity, 'phone')
  assert.equal(dog.activity, 'walk-dog')
  assert.equal(residentStyle({ ...seed(12), activityId: 'waterfront-walk' }).activity, 'walk-dog')
  assert.equal(residentStyle({ ...seed(13), activityId: 'waterfront-friend' }).activity, 'phone')
  assert.equal(residentStyle({ ...seed(8), activityId: 'willow-neighbor', carriedItem: 'parcel' }).activity, null)
  for (const data of [{ conversationCharacter: true }, { appearanceId: 'ari' }, { npcId: 'tess' }]) {
    const style = residentStyle({ ...seed(7), activityId: 'willow-stroll', ...data })
    assert.deepEqual([style.width, style.depth, style.activity, ...style.dye], [1, 1, null, 1, 1, 1])
  }
})

test('distance controls gait, reading is for stops and reduced motion keeps idle poses still', () => {
  const simulate = hz => {
    let pose = rest
    for (let i = 0; i < hz; i++) pose = residentGesture(dog, 'walk', 1.3, i / hz, false, 1 / hz, pose)
    return pose.stride
  }
  for (const hz of [60, 120]) assert.ok(Math.abs(simulate(hz) - simulate(30)) < 1e-9)
  const reading = residentGesture(phone, 'idle', 0, 1, false, .5, rest)
  assert.ok(reading.raise > .95 && reading.nod > .34)
  assert.ok(residentGesture(phone, 'walk', 1, 2, false, .5, reading).raise < .04)
  const chat = residentGesture(residentStyle(seed(6)), 'talk', 0, 3, false, .1, rest)
  assert.notEqual(chat.turn, 0)
  for (const animation of ['idle', 'talk']) {
    assert.deepEqual(residentGesture(dog, animation, 0, 1, true, .1, rest),
      { raise: 0, nod: 0, turn: 0, stride: 0, wag: 0, sniff: 0 })
  }
})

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

test('Performance residents leave the T-pose on their first visible frame, then sample at 12 Hz', async t => {
  const catalog = JSON.parse(await readFile(new URL('../data/population.json', import.meta.url), 'utf8'))
  t.mock.method(globalThis, 'fetch', async () => Response.json(catalog))
  const scene = new THREE.Scene(), actor = new THREE.Group()
  actor.userData = { ...seed(0), rig: 'biped', appearanceId: 'ari' }
  scene.add(actor)
  const template = await loadRig('ari-far.glb')
  const cast = await createNearCharacters(scene, { tier: 'performance', loadTemplate: async () => template })
  t.after(() => cast.dispose())
  const frame = () => cast.update(1 / 60, { player: { x: 0, z: 5 }, seed: 'FIXED' })
  frame()
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(frame().far, 1)
  const hand = side => scene.getObjectByName('hand_' + side).getWorldPosition(new THREE.Vector3())
  const span = hand('l').distanceTo(hand('r'))
  assert.ok(span < .8, 'first frame has outstretched arms at ' + span + ' m')
  assert.equal(frame().mixerUpdates, 0)
  assert.equal(Array.from({ length: 5 }, () => frame().mixerUpdates).reduce((a, b) => a + b), 1)
})

test('Bedford dancers absorb a bump once and return upright, even between mixer updates and detail changes', async t => {
  const catalog = JSON.parse(await readFile(new URL('../data/population.json', import.meta.url), 'utf8'))
  t.mock.method(globalThis, 'fetch', async () => Response.json(catalog))
  const templates = { far: await loadRig('ari-far.glb'), near: await loadRig('ari-near.glb') }
  const scene = new THREE.Scene(), actor = new THREE.Group()
  actor.userData = {
    rig: 'biped', npcId: 'bedford-0', appearanceId: 'ari', animationSpeed: 0,
    clubPose: { index: 0, role: 'dance', step: 0, energy: .52, cheer: false },
  }
  scene.add(actor)
  const cast = await createNearCharacters(scene, { tier: 'performance', loadTemplate: async (_, lod) => templates[lod] })
  t.after(() => cast.dispose())
  const sim = { player: { x: 0, z: 2 }, seed: 'FIXED', time: 0 }
  const frame = dt => {
    sim.time += dt
    actor.userData.clubPose.step = sim.time * 2 * Math.PI
    return cast.update(dt, sim)
  }
  const rig = () => scene.getObjectByName('near-characters').children.find(model => model.visible)
  const point = name => rig().getObjectByName(name).getWorldPosition(new THREE.Vector3())
  frame(0)
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(frame(0).far, 1)
  for (const tier of ['performance', 'high', 'performance']) {
    await cast.setQuality(tier)
    frame(0)
    await new Promise(resolve => setImmediate(resolve))
    assert.equal(frame(0)[tier === 'high' ? 'near' : 'far'], 1)
    actor.userData.streetReaction = { start: sim.time, strength: 3 }
    let peak = 0, recovered = 0
    for (let i = 0; i < 100; i++) {
      frame(1 / 60)
      const lean = point('head').sub(point('pelvis')).angleTo(new THREE.Vector3(0, 1, 0))
      peak = Math.max(peak, lean)
      if (i >= 62) recovered = Math.max(recovered, lean)
      if (i === 22) {
        const before = point('head')
        for (let j = 0; j < 10; j++) frame(0)
        assert.ok(before.distanceTo(point('head')) < .001, tier + ' redraw at the same time moved the head')
      }
    }
    assert.ok(peak < .5, tier + ' torso folded by ' + peak + ' radians')
    assert.ok(recovered < .28, tier + ' dancer still bent after a bump, angle ' + recovered)
  }
})

async function idleRig() {
  const { scene, animations } = await loadRig('mae-near.glb')
  scene.animations = animations
  const mixer = new THREE.AnimationMixer(scene)
  mixer.clipAction(animations.find(clip => clip.name === 'idle')).play()
  mixer.update(.33)
  scene.rotation.y = 1.67
  scene.position.set(-427, 0, -152)
  return scene
}

test('phone follows the palm in front of a turned, animated rig and returns the exact clip when interrupted', async () => {
  const model = await idleRig()
  const pose = createResidentPose(model, phone)
  const bones = ['head', 'upperarm_r', 'lowerarm_r'].map(name => model.getObjectByName(name))
  const before = bones.map(b => b.quaternion.toArray())
  const prop = model.getObjectByName('character-accessory:phone')
  for (let i = 0; i < 40; i++) {
    assert.equal(pose.update('idle', 0, i / 30, 1 / 30, false, false), 36)
    pose.restore()
    assert.deepEqual(bones.map(b => b.quaternion.toArray()), before)
  }
  assert.ok(prop.position.y > 1.15 && prop.position.y < 1.5 && prop.position.z > .25)
  assert.equal(prop.children[0].castShadow, false)
  assert.equal(pose.update('idle', 0, 2, .03, false, true), 0)
  assert.equal(prop.visible, false)
  pose.dispose()
  assert.equal(prop.parent, null)
})

test('the terrier and leash share one unshadowed mesh and yield to the reaction clip', async () => {
  const model = await idleRig()
  const pose = createResidentPose(model, dog)
  const prop = model.getObjectByName('sidewalk-terrier')
  assert.ok(prop.isInstancedMesh && !prop.castShadow)
  assert.equal(pose.update('walk', 1.2, 1, .05, false, false), 320)
  assert.ok(prop.instanceMatrix.array.every(Number.isFinite))
  const start = prop.instanceMatrix.array.slice()
  pose.restore()
  pose.update('walk', 1.2, 1.05, .05, false, false)
  assert.notDeepEqual(prop.instanceMatrix.array, start)
  pose.restore()
  assert.equal(pose.update('walk', 1.2, 1.1, .05, false, true), 0)
  assert.equal(prop.visible, false)
  pose.dispose()
  assert.equal(prop.parent, null)
})

test('the fabric shader uses real joint indices and preserves the baked map and original material', async () => {
  const model = await idleRig()
  const mesh = model.getObjectByProperty('isSkinnedMesh', true)
  let body = null, hair = null
  model.traverse(child => {
    if (/baked skin and clothes/.test(child.material?.name)) body = child
    if (child.material?.alphaTest > 0) hair = child
  })
  assert.ok(mesh && body && hair)
  const shader = THREE.ShaderLib.standard
  for (const actor of [body, hair]) {
    const original = actor.material
    actor.material = original.clone()
    const source = { vertexShader: shader.vertexShader, fragmentShader: shader.fragmentShader, uniforms: {} }
    detailResident(actor, phone.dye)
    actor.material.onBeforeCompile(source)
    assert.equal(actor.material.map, original.map)
    assert.notEqual(actor.material.onBeforeCompile, original.onBeforeCompile)
    assert.doesNotMatch(source.fragmentShader, /#include <map_fragment>/)
    if (actor === body) {
      assert.deepEqual(source.uniforms.coatDye.value.toArray(), phone.dye)
      assert.equal(body.skeleton.bones[source.uniforms.bodyJoints.value.w].name, 'head')
      assert.match(source.vertexShader, /vFabricFace/)
    }
  }
})

test('the active tier removes both vignettes without replacing identities or collision proxies', async t => {
  const catalog = JSON.parse(await readFile(new URL('../data/population.json', import.meta.url), 'utf8'))
  t.mock.method(globalThis, 'fetch', async () => Response.json(catalog))
  // Hold the base rig constant so the whole difference in cost is the vignettes.
  const template = await idleRig()
  const scene = new THREE.Scene()
  const actors = ['willow-stroll', 'willow-neighbor'].map((activityId, i) => {
    const actor = new THREE.Group()
    actor.position.x = i
    actor.userData = { ...seed(7 + i), activityId, rig: 'biped' }
    scene.add(actor)
    return actor
  })
  const cast = await createNearCharacters(scene, {
    tier: 'performance', loadTemplate: async () => ({ scene: template, animations: template.animations }),
  })
  const frame = () => ({ ...cast.update(.1, { player: { x: 0, z: 0 }, seed: 'FIXED', time: 1 }) })
  frame()
  await new Promise(resolve => setImmediate(resolve))
  const base = frame()
  assert.equal(base.far, 2)
  assert.equal(scene.getObjectByName('sidewalk-terrier'), undefined)
  await cast.setQuality('balanced')
  frame()
  await new Promise(resolve => setImmediate(resolve))
  const detailed = frame()
  assert.equal(detailed.error, null)
  assert.equal(detailed.near, 2)
  assert.equal(detailed.triangles - base.triangles, 356)
  assert.equal(detailed.draws - base.draws, 2)
  await cast.setQuality('performance')
  const low = frame()
  assert.equal(low.draws, base.draws)
  assert.equal(low.triangles, base.triangles)
  assert.deepEqual(low.sources.map(s => s.identity), detailed.sources.map(s => s.identity))
  cast.dispose()
  assert.deepEqual(scene.children.map(child => child.uuid), actors.map(actor => actor.uuid))
  assert.ok(actors.every(actor => actor.layers.mask === 1))
})

test('the chase cutaway covers the near shoulder, with hysteresis, but never looks past the player or through floors', () => {
  const player = { x: 0, y: 0, z: 0 }
  const lens = { x: -3, y: 2, z: 0 }
  const hit = (x, y, z, hidden) => coversPlayer(lens, player, { x, y, z }, hidden)
  assert.ok(hit(-1, 0, .3))
  assert.ok(!hit(-1, 0, .37))
  assert.ok(hit(-1, 0, .37, true))
  assert.ok(!hit(-1, 0, .42, true))
  assert.ok(!hit(.1, 0, 0))
  assert.ok(!hit(-4, 0, 0))
  assert.ok(!hit(-1, 2, 0))
  assert.ok(!hit(-1, -1, 0))
  assert.ok(!coversPlayer(player, player, player))
})

test('the Willow Place chase view cuts only the spectator render, including before a rig loads', async t => {
  const catalog = JSON.parse(await readFile(new URL('../data/population.json', import.meta.url), 'utf8'))
  t.mock.method(globalThis, 'fetch', async () => Response.json(catalog))
  const template = await idleRig()
  const scene = new THREE.Scene(), actor = new THREE.Group()
  actor.userData = { ...seed(7), activityId: 'willow-stroll', rig: 'biped' }
  actor.position.set(-434.86, 0, -139.32)
  scene.add(actor)
  const cast = await createNearCharacters(scene, {
    tier: 'performance', loadTemplate: async () => ({ scene: template, animations: template.animations }),
  })
  const camera = new THREE.PerspectiveCamera(55, 390 / 844, .05, 100)
  camera.position.set(-436.16, 2.23, -139.21)
  camera.lookAt(-434, 1.4, -139.4)
  const state = { mode: 'foot', player: { x: -434, y: 0, z: -139.4 }, seed: 'FIXED', time: 1 }
  const frame = (chase = true) => cast.update(1/60, state, camera, false, chase).active
  frame()
  assert.ok(actor.visible && actor.userData.behindPlayer)
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(frame(), 0)
  assert.ok(actor.visible && actor.userData.presentationReplaced)
  assert.equal(frame(false), 1, 'photo views must keep the full cast')
  assert.equal(frame(), 0)
  state.mode = 'vehicle'
  assert.equal(frame(), 1)
  state.mode = 'foot'
  actor.position.z -= .5
  assert.equal(frame(), 1, 'a step to the side brings the resident back')
  // Switch the activity before the visible idle clip has faded to sit.
  actor.position.set(-434.65, .17, -139.34)
  actor.userData.animationState = 'sit'
  assert.equal(frame(), 0, 'the animated head still covers the lens on the curb')
  assert.equal(frame(false), 1, 'a photo still includes the guest mid-transition')
  cast.dispose()
  assert.equal(actor.userData.behindPlayer, undefined)
  assert.equal(actor.visible, true)
})

test('street clothing reads the activity, never the face, and stays put across tiers', async () => {
  const { prepareClothing } = await import('../engine/population.js')
  const { createResidentRig, disposeResidentRig } = await import('../engine/near-characters.js')
  const style = residentStyle({ ...seed(0), activityRole: 'doorstep-delivery' })
  assert.equal(style.print, 'courier')
  assert.equal(residentStyle({ ...seed(2), carriedItem: 'records' }).print, 'vinyl')
  assert.equal(residentStyle({ ...seed(3), activityId: 'prospect-loop' }).print, 'track')
  assert.equal(residentStyle({ ...seed(0), appearanceId: 'ari', carriedItem: 'parcel' }).print, undefined)
  // Pinned outer-shell vertex counts. Including a hand, head, skirt or
  // undershirt in the connected section must fail even on the distant rig.
  const tops = {
    ari: [898, 253], noah: [625, 183], inez: [904, 254], malik: [1024, 257],
    owen: [913, 258], sam: [859, 226], rosa: [558, 113], kai: [1783, 745],
  }
  for (const [id, counts] of Object.entries(tops)) {
    for (const lod of ['near', 'far']) {
      const template = await loadRig(id + '-' + lod + '.glb')
      const body = template.scene.getObjectByName(id + '_body_clothing')
      prepareClothing(body)
      const { position, residentTop } = body.geometry.attributes
      let shirt = 0
      for (let i = 0; i < position.count; i++) {
        if (!residentTop.getX(i)) continue
        shirt++
        assert.ok(position.getY(i) < .8 && position.getY(i) > -.15 && Math.abs(position.getX(i)) < .85)
      }
      assert.equal(shirt, counts[lod === 'near' ? 0 : 1], id + ' ' + lod)
      const rig = createResidentRig(template, { id }, lod, style)
      const mesh = rig.model.getObjectByName(body.name)
      assert.equal(mesh.geometry, body.geometry)
      assert.equal(rig.model.scale.x, style.width)
      const shader = { ...THREE.ShaderLib.standard, uniforms: {} }
      mesh.material.onBeforeCompile(shader)
      assert.match(shader.vertexShader, /residentTop/)
      assert.match(shader.fragmentShader, /streetPrint/)
      assert.equal(shader.uniforms.streetPrint.value.name, 'courier')
      disposeResidentRig(rig)
    }
  }
})

test('folds shade only the outer shirt on each population tier', async () => {
  const { prepareClothing } = await import('../engine/population.js')
  for (const lod of ['near', 'far']) {
    const { scene } = await loadRig('noah-' + lod + '.glb')
    const body = scene.getObjectByName('noah_body_clothing')
    const { position } = body.geometry.attributes
    const before = Array.from({ length: position.count }, (_, i) => position.getZ(i))
    prepareClothing(body)
    const { residentTop, color } = body.geometry.attributes
    assert.ok(color && body.material.vertexColors)
    let changed = 0
    for (let i = 0; i < position.count; i++) {
      const delta = Math.abs(position.getZ(i) - before[i])
      assert.ok(delta < .02)
      if (residentTop.getX(i)) {
        if (color.getX(i) < .93 && delta > .001) changed++
      } else {
        assert.equal(delta, 0)
        assert.equal(color.getX(i), 1)
      }
    }
    assert.ok(changed > 5)
  }
})

test('idle residents breathe out of sync without accumulating an offset or moving their shoes', async () => {
  const model = await idleRig()
  const head = () => model.getObjectByName('head').getWorldPosition(new THREE.Vector3())
  const foot = () => model.getObjectByName('foot_r').getWorldPosition(new THREE.Vector3())
  const base = head(), shoe = foot()
  const sample = phase => {
    const pose = createResidentPose(model, { phase })
    for (let i = 0; i < 20; i++) {
      pose.update('idle', 0, 1, 1 / 60, false, false)
      assert.ok(foot().distanceTo(shoe) < 1e-6)
      pose.restore()
      assert.ok(head().distanceTo(base) < 1e-6)
    }
    pose.update('idle', 0, 1, 1 / 60, false, false)
    const moved = head()
    pose.restore()
    pose.update('idle', 0, 1, 1 / 60, true, false)
    assert.ok(head().distanceTo(base) < 1e-6)
    pose.dispose()
    return moved
  }
  assert.ok(sample(0).distanceTo(sample(3)) > .008)
})
