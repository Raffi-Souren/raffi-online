// The black octagon, proved both ways: one broken pixel through the glow as it was, and with the guard.
import fs from 'node:fs/promises'
import { launch, base, out } from './lib.mjs'
const guarded = await fs.readFile(new URL('../public/world/engine/post.js', import.meta.url), 'utf8')
const guard = /vec3 finite\(vec3 c\) \{[^\n]*\}/
if (!guard.test(guarded)) throw new Error('no guard to take out')
const browser = await launch(), result = {}
for (const [name, body] of [['as it was', guarded.replace(guard, 'vec3 finite(vec3 c) { return c; }')], ['guarded', guarded]]) {
  const context = await browser.newContext({ viewport: { width: 640, height: 400 } }), page = await context.newPage(), said = []
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) said.push(m.text().slice(0, 200)) })
  await page.route('**/world/engine/post.js*', (route) => route.fulfill({ contentType: 'application/javascript', body }))
  await page.goto(base + '/world/index.html?debug=1&tier=low&seed=FIXED&auto=1', { waitUntil: 'domcontentloaded', timeout: 120_000 })
  await page.waitForFunction(() => window.RAFFI_WORLD?.ready, null, { timeout: 180_000 })
  const { png, ...seen } = await page.evaluate(async () => {
    const [THREE, { createPostPass }, { gfx: { renderer } }] = await Promise.all([import('three'), import('/world/engine/post.js'), import('/world/engine/render.js')])
    const gl = renderer.getContext(), w = 320, h = 200, W = gl.drawingBufferWidth, H = gl.drawingBufferHeight
    const post = createPostPass({ hdr: true, bloom: true }), found = {}; let whole = null, png = null
    post.setInternalSize(w, h)
    for (const [kind, bits] of [['none', 0x3800], ['nan', 0x7e00], ['infinity', 0x7c00]]) {
      const px = new Uint16Array(w * h * 4).fill(0x3800), at = (h / 2 * w + w / 2) * 4; px.fill(bits, at, at + 3)
      const texture = new THREE.DataTexture(px, w, h, THREE.RGBAFormat, THREE.HalfFloatType); texture.minFilter = texture.magFilter = THREE.LinearFilter; texture.needsUpdate = true
      post.render(renderer, { texture, width: w, height: h }); renderer.setRenderTarget(null)
      const seen = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, seen); whole ||= seen
      let n = 0, black = 0
      for (let i = 0; i < seen.length; i += 4) { const s = seen[i] + seen[i + 1] + seen[i + 2]; if (Math.abs(s - whole[i] - whole[i + 1] - whole[i + 2]) > 36) n++; if (s < 24) black++ }
      found[kind] = { changed: +(n / (W * H) * 100).toFixed(2) + '%', black: +(black / (W * H) * 100).toFixed(2) + '%' }
      if (kind === 'nan') { const c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(seen), W, H), 0, 0); png = c.toDataURL('image/png').split(',')[1] }
      texture.dispose()
    }
    post.dispose()
    return { ...found, png }
  })
  await fs.writeFile(`${out}/glow-${name.replace(/\W+/g, '-')}.png`, Buffer.from(png, 'base64'))
  result[name] = { ...seen, said }; console.log(name, JSON.stringify(result[name])); await context.close()
}
await fs.writeFile(out + '/glow.json', JSON.stringify(result, null, 1)); await browser.close()
