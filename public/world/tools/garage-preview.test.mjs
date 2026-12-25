import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { garagePreview } from '../game/garage-preview.js'

const { archetypes } = JSON.parse(readFileSync(new URL('../data/vehicles.json', import.meta.url)))

test('garage profiles use the selected paint and model, with both wheels on the floor', () => {
  const profiles = new Set()
  for (const [id, car] of Object.entries(archetypes)) {
    if (!car.silhouette?.wheelbase) continue
    const svg = garagePreview(id, car, '#35B9B1', '#E8B5CB')
    assert.match(svg, /^<svg .*width="100%".*viewBox="0 0 320 116"/)
    assert.match(svg, /fill="#35B9B1"/)
    assert.match(svg, /fill="#E8B5CB"/)
    assert.doesNotMatch(svg, /undefined|NaN|Infinity|<image|href=/)
    const wheels = [...svg.matchAll(/<g class="tyre" transform="translate\(([\d.]+) ([\d.]+)\) scale\(([\d.]+)\)"/g)]
    assert.equal(wheels.length, 2, id)
    const [a, b] = wheels
    assert.equal(a[2], b[2])
    assert.equal(a[3], b[3])
    // The tyre radius in the local wheel drawing is 18 units.
    const radius = Number(a[3]) * 18
    assert.ok(Math.abs(Number(a[2]) + radius - 100) < .01, id)
    const { wheelbase, wheelRadius } = car.silhouette
    assert.ok(Math.abs((Number(b[1]) - Number(a[1])) / radius - wheelbase / wheelRadius) < .01, id)
    if (['grand-tourer', 'compact', 'sedan', 'wagon', 'coupe-sport', 'track-coupe'].includes(id)) profiles.add(svg)
  }
  assert.equal(profiles.size, 6)
})

test('garage graphics never interpolate markup or unsafe paint values', () => {
  const unsafe = '"><script>alert(1)</script>'
  const svg = garagePreview(unsafe, {
    label: unsafe, colors: [['url(https://invalid)', unsafe]],
    silhouette: { length: Infinity, width: NaN, hood: { length: unsafe }, wheelbase: unsafe },
  }, '#ffffff' + unsafe, 'url(#other)')
  assert.doesNotMatch(svg, /Infinity|NaN|script|undefined|invalid|#other/)
  assert.match(garagePreview('compact', archetypes.compact), new RegExp(archetypes.compact.colors[0][0]))
})
