import * as THREE from 'three'

const VERT = /* glsl */ `void main() { gl_Position = vec4(position.xy, 1.0, 1.0); }`
const FADE = /* glsl */ `
  uniform sampler2D tFrom, tTo;
  uniform float uMix;
  void main() {
    ivec2 at = ivec2(gl_FragCoord.xy);
    gl_FragColor = mix(texelFetch(tFrom, at, 0), texelFetch(tTo, at, 0), uMix);
  }
`

/**
 * The sky that car paint, glass, wet streets and every shaded wall pick up.
 * Filtering a sky is too slow to do each frame, so a new light filters its own
 * once, as it starts to show, and fades across. Filtered skies hold linear
 * light: a mix of two is exactly what filtering the mix would give. The scene
 * keeps one texture throughout, so no material has to be set up again.
 */
export function createReflections(renderer, scene) {
  const skies = new Map()
  const uniforms = { tFrom: { value: null }, tTo: { value: null }, uMix: { value: 1 } }
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    name: 'world:sky-fade', uniforms, vertexShader: VERT, fragmentShader: FADE,
    depthTest: false, depthWrite: false, toneMapped: false,
  }))
  quad.frustumCulled = false
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  let shown = null, stale = false

  function filtered({ key, filter }) {
    if (!skies.has(key)) skies.set(key, filter())
    return skies.get(key)
  }

  /** `amount` of the way from one sky to another. Each has a `key` and a `filter()` that makes its render target. */
  function fade(from, to, amount) {
    const end = filtered(to), start = amount < 1 ? filtered(from) : end
    for (const [key, sky] of skies) {
      if (sky === start || sky === end) continue
      sky.dispose()
      skies.delete(key)
    }
    uniforms.tFrom.value = start.texture
    uniforms.tTo.value = end.texture
    uniforms.uMix.value = amount
    stale = true
    if (shown) return
    shown = end.clone()
    scene.environment = shown.texture
    draw()
  }

  /** Before each frame. Costs nothing while the light holds still. */
  function draw() {
    if (!stale) return
    stale = false
    const target = renderer.getRenderTarget()
    renderer.setRenderTarget(shown)
    renderer.render(quad, camera)
    renderer.setRenderTarget(target)
  }

  return { fade, draw }
}
