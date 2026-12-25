import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'

globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1 }
globalThis.screen = { width: 1280, height: 720 }
const { data } = await import('../engine/state.js')
const { prepareUrbanSurfaces, applyUrbanSurfaceShader } = await import('../engine/urban-assets.js')

function fixture(t, failOnce) {
  // One real atlas cell and miniature 2 × 2 material tiles.
  const context = { drawImage() {}, getImageData: () => ({ data: new Uint8Array(16) }) }
  globalThis.document = { createElement: () => ({ getContext: () => context }) }
  data.blocks = { facades: {} }
  t.mock.method(globalThis, 'fetch', async () => ({
    ok: true, json: async () => ({ materials: Array(4).fill({ metersPerRepeat: 5 }) }),
  }))
  const requests = []
  t.mock.method(THREE.TextureLoader.prototype, 'loadAsync', async url => {
    const file = new URL(url).pathname.split('/').pop()
    requests.push(file)
    if (file === failOnce) { failOnce = null; throw new Error('Interrupted download') }
    return new THREE.Texture({ width: 4 })
  })
  const white = {}
  const atlas = {
    uv: name => name === 'road' ? { px: 0, py: 0 } : white,
    canvas: { width: 256, getContext: () => context }, texture: {},
  }
  return { requests, atlas }
}

function uniforms(surfaces) {
  const shader = { ...THREE.ShaderLib.standard, uniforms: {} }
  applyUrbanSurfaceShader(shader, surfaces)
  return shader.uniforms
}

test('Performance draws street color without requesting physical maps and shares upgrades across shaders', async t => {
  const { requests, atlas } = fixture(t)
  const surfaces = await prepareUrbanSurfaces(atlas, 'performance')
  assert.deepEqual(requests, ['albedo.webp'])
  const first = uniforms(surfaces)
  assert.equal(first.uSurfaceAlbedo.value.colorSpace, THREE.SRGBColorSpace)
  assert.equal(first.uSurfaceMask.value.image.data[0], 128)
  const loading = surfaces.ensureDetail()
  const second = uniforms(surfaces)
  for (const key of ['uSurfaceNormal', 'uSurfaceRoughness']) {
    assert.equal(second[key].value.image.width, 1)
    assert.equal(second[key].value.image.depth, 4)
  }
  await Promise.all([loading, surfaces.ensureDetail()])
  await surfaces.ensureDetail()
  const later = uniforms(surfaces)
  for (const key of ['uSurfaceNormal', 'uSurfaceRoughness']) {
    assert.equal(first[key].value.image.width, 2)
    assert.equal(second[key].value, first[key].value)
    assert.equal(later[key].value, first[key].value)
  }
  assert.deepEqual(requests, ['albedo.webp', 'normal.webp', 'roughness.webp'])
})

test('a failed upgrade keeps the fallback and retries only the missing map', async t => {
  const { requests, atlas } = fixture(t, 'roughness.webp')
  const surfaces = await prepareUrbanSurfaces(atlas, 'performance')
  const first = uniforms(surfaces)
  const fallback = first.uSurfaceRoughness.value
  await surfaces.ensureDetail()
  assert.equal(first.uSurfaceRoughness.value, fallback)
  assert.equal(first.uSurfaceNormal.value.image.width, 2)
  await surfaces.ensureDetail()
  assert.equal(first.uSurfaceRoughness.value.image.width, 2)
  assert.deepEqual(requests, ['albedo.webp', 'normal.webp', 'roughness.webp', 'roughness.webp'])
})

test('physical tiers retain their complete surface palette before first render', async t => {
  const { requests, atlas } = fixture(t)
  for (const tier of ['balanced', 'high', 'ultra']) {
    requests.length = 0
    const shader = uniforms(await prepareUrbanSurfaces(atlas, tier))
    assert.deepEqual(requests, ['albedo.webp', 'normal.webp', 'roughness.webp'])
    assert.equal(shader.uSurfaceNormal.value.image.width, 2)
    assert.equal(shader.uSurfaceRoughness.value.image.width, 2)
  }
})

test('curbs carry their wear mask independently of sidewalk joints, even on Performance', async t => {
  const { requests, atlas } = fixture(t)
  const white = atlas.uv('white')
  atlas.canvas.width = 512
  atlas.uv = name => name === 'curb' ? { px: 0, py: 0 } : name === 'sidewalk' ? { px: 256, py: 0 } : white
  const surfaces = await prepareUrbanSurfaces(atlas, 'performance')
  const mask = surfaces.mask.image.data
  assert.deepEqual([...mask.slice((256 * 512) * 4, (256 * 512) * 4 + 4)], [191, 255, 255, 0])
  assert.deepEqual([...mask.slice((256 * 512 + 256) * 4, (256 * 512 + 256) * 4 + 4)], [191, 255, 255, 255])
  assert.deepEqual(requests, ['albedo.webp'])
  for (const material of [THREE.ShaderLib.basic, THREE.ShaderLib.standard]) {
    const shader = { ...material, uniforms: {} }
    applyUrbanSurfaceShader(shader, surfaces)
    const source = shader.fragmentShader
    assert.match(source, /streetStone\(albedo,/)
    assert.match(source, /weatherBrick\(albedo,/)
    assert.ok(source.indexOf('streetStone(albedo,') < source.indexOf('#include <color_fragment>'))
  }
})
