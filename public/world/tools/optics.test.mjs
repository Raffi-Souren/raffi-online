import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { photoLenses, lensIndex, reflectionAmount } from '../engine/optics-core.js'
import { createPostPass } from '../engine/post.js'

test('the phone offers still lenses with reduced motion, and only Sharp below High', () => {
  for (const tier of ['high', 'ultra']) {
    assert.deepEqual(photoLenses(tier, false), ['Sharp', 'Portrait', 'Pan'])
    assert.deepEqual(photoLenses(tier, true), ['Sharp', 'Portrait'])
    assert.equal(lensIndex(tier, true, { lens: 'Pan', focus: 6 }), 0)
    assert.equal(lensIndex(tier, true, { lens: 'Portrait', focus: 6 }), 1)
    assert.equal(lensIndex(tier, false, { lens: 'Pan', focus: 6 }), 2)
  }
  for (const tier of ['performance', 'balanced', 'unknown', undefined]) {
    assert.deepEqual(photoLenses(tier, false), ['Sharp'])
    assert.equal(lensIndex(tier, false, { lens: 'Portrait', focus: 6 }), 0)
  }
})

test('gameplay cameras and invalid photo settings always stay sharp', () => {
  assert.equal(lensIndex('high', false), 0)
  assert.equal(lensIndex('high', false, { lens: 'unknown', focus: 1 }), 0)
  for (const focus of [undefined, null, 0, -2, NaN, Infinity]) {
    assert.equal(lensIndex('high', false, { lens: 'Pan', focus }), 0)
  }
})

test('screen reflections follow outdoor wetness, bounded and only on High and Ultra', () => {
  for (const tier of ['performance', 'balanced', undefined]) {
    assert.equal(reflectionAmount({ tier, rain: 1 }), 0)
  }
  for (const tier of ['high', 'ultra']) {
    assert.equal(reflectionAmount({ tier, rain: 1, interior: true }), 0)
    assert.equal(reflectionAmount({ tier, rain: 0.33 }), 0.33)
    assert.equal(reflectionAmount({ tier, rain: 2 }), 1)
    for (const rain of [undefined, NaN, Infinity, -1, 0]) assert.equal(reflectionAmount({ tier, rain }), 0)
  }
})

test('the existing output pass follows the active camera, available depth and live tier', () => {
  const post = createPostPass({ bloom: false })
  const phone = new THREE.PerspectiveCamera(50, 16 / 9, 0.15, 1400)
  phone.userData.photo = { lens: 'Pan', focus: 4.5 }
  phone.position.set(4, 3, 5)
  phone.lookAt(1, 0, 0)
  phone.updateMatrixWorld(true)
  const chase = new THREE.PerspectiveCamera(70, 16 / 9, 0.1, 500)
  const scene = new THREE.WebGLRenderTarget(320, 180, { depthTexture: new THREE.DepthTexture(320, 180) })
  const noDepth = new THREE.WebGLRenderTarget(320, 180)
  const renderer = { getRenderTarget: () => null, setRenderTarget() {}, render() {} }
  const u = post.uniforms
  function draw(camera, options, target = scene) {
    post.setCinematic({ tier: 'high', rain: 0.6, ...options })
    post.render(renderer, target, camera)
    assert.equal(post.passes, 1)
    return [post.material.defines.WORLD_CINEMA, u.uLens.value, u.uFocus.value, u.uRainMirror.value]
  }
  try {
    post.setPresent({ antialias: false, sharpen: 0 })
    post.setInternalSize(scene.width, scene.height)
    assert.deepEqual(draw(phone), [2, 2, 4.5, 0.6])
    assert.ok(u.uCameraWorld.value.equals(phone.matrixWorld))
    assert.ok(u.uSceneProjection.value.equals(phone.projectionMatrix))
    assert.deepEqual(u.uPixel.value.toArray(), [1 / 320, 1 / 180])
    const version = post.material.version
    assert.deepEqual(draw(chase, { tier: 'ultra' }), [2, 0, 0, 0.6])
    assert.equal(post.material.version, version)
    assert.deepEqual(draw(phone, { reducedMotion: true, interior: true }), [2, 0, 0, 0])
    assert.deepEqual(draw(phone), [2, 2, 4.5, 0.6])
    assert.deepEqual(draw(phone, {}, noDepth), [0, 0, 0, 0])
    assert.equal(u.tDepth.value, null)
    assert.deepEqual(draw(chase, { tier: 'balanced' }), [1, 0, 0, 0])
    assert.equal(u.tDepth.value, scene.depthTexture)
    assert.ok(u.uInvProjection.value.equals(chase.projectionMatrixInverse))
    assert.deepEqual(draw(phone, { tier: 'performance' }), [0, 0, 0, 0])
    assert.deepEqual(draw(new THREE.OrthographicCamera()), [0, 0, 0, 0])
  } finally { post.dispose(); scene.dispose(); noDepth.dispose() }
})

test('no blur ever reads the raw scene, so one broken pixel cannot spread into a black hole', async () => {
  const { readFileSync } = await import('node:fs')
  const source = file => readFileSync(new URL('../engine/' + file, import.meta.url), 'utf8')
  const post = source('post.js')
  const passes = {
    output: post.match(/const FRAG = [\s\S]*?\n`\n/)[0], glow: post.match(/const BLOOM_DOWN = [\s\S]*?\n`\n/)[0], lens: source('optics.js'),
  }
  for (const [name, glsl] of Object.entries(passes)) {
    const reads = glsl.match(/\w*\(?texture2D\(tDiffuse/g)
    assert.ok(reads?.length, name)
    for (const read of reads) assert.equal(read, 'finite(texture2D(tDiffuse', name)
  }
  assert.match(passes.glow, /\$\{FINITE\}/)
  assert.match(passes.output, /\$\{FINITE\}/)
})
