import test from 'node:test'
import assert from 'node:assert/strict'
import { DirectionalLight, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene } from 'three'

test('returning to High reuses the shader and reconnects fresh shadow boundaries', async () => {
  globalThis.location = { search: '' }
  globalThis.matchMedia = () => ({ matches: false })
  globalThis.window = { devicePixelRatio: 1 }
  globalThis.screen = { width: 1280, height: 720 }
  const { gfx, updateCascades } = await import('../engine/render.js')
  const { state } = await import('../engine/state.js')
  const camera = new PerspectiveCamera(58, 1.6, .12, 500)
  const material = new MeshStandardMaterial()
  const original = shader => { shader.uniforms.streetLamp = { value: 3 } }
  material.onBeforeCompile = original
  material.customProgramCacheKey = () => 'city-lamps'
  // r183 stores a map of programs but just one live uniforms object per
  // material. Only a cache miss runs the material's compile hook.
  const props = { programs: new Map() }
  Object.assign(gfx, {
    scene: new Scene(), lighting: { sun: new DirectionalLight() },
    renderer: { properties: new Map([[material, props]]), shadowMap: {} },
    materialSets: { physical: { opaque: material } },
    quality: { csm: true, cascadeShadowSize: 1024, shadowRadius: 2.5 },
  })
  gfx.scene.add(new Mesh(undefined, material))
  function draw(cascades) {
    assert.equal(updateCascades(camera), cascades)
    const key = material.customProgramCacheKey()
    if (!props.programs.has(key)) {
      props.uniforms = {}
      material.onBeforeCompile({ uniforms: props.uniforms })
      props.programs.set(key, true)
    }
    assert.equal(props.uniforms.streetLamp.value, 3)
    if (cascades) {
      assert.equal(props.uniforms.CSM_cascades.value.length, 3)
      assert.equal(props.uniforms.cameraNear.value, camera.near)
    } else {
      assert.equal(key, 'city-lamps')
      assert.equal(material.onBeforeCompile, original)
      assert.ok(!props.uniforms.CSM_cascades)
    }
  }
  for (let cycle = 0; cycle < 20; cycle++) {
    draw(true)
    camera.near += .02
    camera.updateProjectionMatrix()
    draw(true)
    if (cycle % 2) state.interior = { id: 'club-floor' }
    else gfx.quality.csm = false
    draw(false)
    state.interior = null
    gfx.quality.csm = true
  }
  assert.equal(props.programs.size, 2, 'one street shader with cascades, one without')
})
