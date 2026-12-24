import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { askForLight, fadeLight, heldBlue } from '../engine/atmosphere-core.js'
import { createReflections } from '../engine/reflections.js'

const step = 1 / 180
const settled = id => ({ current: id, target: id, blend: 1, next: null })

/** Fades for a while and returns how much of each light was showing after every step. */
function watch(grade, frames, seen = []) {
  for (let i = 0; i < frames; i++) {
    fadeLight(grade, step, (id, t, from) => {
      const mix = { dusk: 0, haze: 0, night: 0 }
      mix[from] += 1 - t
      mix[id] += t
      seen.push(mix)
    })
  }
  return seen
}

const largest = seen => Math.max(0, ...seen.slice(1).flatMap((mix, i) => Object.keys(mix).map(id => Math.abs(mix[id] - seen[i][id]))))

test('skipping through stations never jumps the light, and it ends on the last one asked for', () => {
  const lights = ['dusk', 'night', 'dusk', 'night', 'haze', 'dusk', 'night']
  for (const gap of [1, 7, 40, 90, 179, 180, 181, 400]) {
    const grade = settled('haze'), seen = [{ dusk: 0, haze: 1, night: 0 }]
    for (const id of lights) {
      askForLight(grade, id)
      watch(grade, gap, seen)
    }
    watch(grade, 400, seen)
    assert.ok(largest(seen) <= step + 1e-9, `every ${gap} steps`)
    assert.deepEqual(grade, settled('night'), `every ${gap} steps`)
  }
})

test('turning straight back takes only as long as it had been fading', () => {
  const grade = settled('dusk')
  askForLight(grade, 'night')
  watch(grade, 45)
  askForLight(grade, 'dusk')
  assert.ok(Math.abs(watch(grade, 400).length - 45) <= 1)
  assert.deepEqual(grade, settled('dusk'))
})

test('a light that was only passing is forgotten when you go back to the one arriving', () => {
  const grade = settled('dusk')
  askForLight(grade, 'night')
  watch(grade, 45)
  askForLight(grade, 'haze')
  askForLight(grade, 'night')
  watch(grade, 400)
  assert.deepEqual(grade, settled('night'))
  // A door or a loaded game sets the light outright. Nothing left over may follow it.
  askForLight(grade, 'dusk')
  watch(grade, 45)
  askForLight(grade, 'haze')
  Object.assign(grade, { current: 'night', target: 'night', blend: 1 })
  askForLight(grade, 'dusk')
  watch(grade, 400)
  assert.deepEqual(grade, settled('dusk'))
})

test('dusk leaves in the colour it was showing, whatever the clock says', () => {
  const shown = (id, fromId, t, blue) => ({ id, fromId, t, blue, enabled: true })
  // A golden station after dark, and the real blue hour running into night.
  assert.equal(heldBlue(shown('dusk', null, 1, 0), .01), 0)
  assert.equal(heldBlue(shown('dusk', null, 1, 1), .01), 1)
  assert.equal(heldBlue(shown('night', 'dusk', .4, 0), .41), 0)
  assert.equal(heldBlue(shown('dusk', 'night', .4, .5), .41), .5)
  // Nothing to keep: the clock decides.
  assert.equal(heldBlue(shown('night', 'dusk', 1, 1), .01), null, 'that dusk is long gone')
  assert.equal(heldBlue(shown('dusk', null, 1, 0), 1), null, 'settled')
  assert.equal(heldBlue({ ...shown('dusk', null, 1, 1), enabled: false }, .01), null, 'indoors')
  assert.equal(heldBlue(null, .01), null)
})

function studio() {
  const scene = new THREE.Scene(), draws = [], live = new Set(), made = []
  let target = 'screen'
  const renderer = {
    getRenderTarget: () => target,
    setRenderTarget: next => { target = next },
    render(quad) {
      const { tFrom, tTo, uMix } = quad.material.uniforms
      draws.push({ into: target, from: tFrom.value.name, to: tTo.value.name, mix: uMix.value })
    },
  }
  const sky = key => ({
    key,
    filter() {
      const filtered = new THREE.WebGLRenderTarget(384, 512, { type: THREE.HalfFloatType, depthBuffer: false })
      Object.assign(filtered.texture, { name: key, mapping: THREE.CubeUVReflectionMapping })
      filtered.addEventListener('dispose', () => live.delete(key))
      live.add(key)
      made.push(key)
      return filtered
    },
  })
  return { scene, renderer, draws, live, made, sky, target: () => target, reflections: createReflections(renderer, scene) }
}

test('reflections fade with the light: one new sky, one small draw a frame, the same texture all along', () => {
  const { scene, draws, live, made, sky, target, reflections } = studio()
  reflections.fade(sky('day'), sky('day'), 1)
  const texture = scene.environment
  assert.equal(texture.mapping, THREE.CubeUVReflectionMapping)
  assert.deepEqual([texture.image.width, texture.image.height, texture.type], [384, 512, THREE.HalfFloatType])
  assert.deepEqual(draws.map(d => [d.to, d.mix]), [['day', 1]], 'there before the first frame is drawn')
  reflections.draw()
  assert.equal(draws.length, 1, 'nothing to do while the light holds still')
  for (let i = 1; i <= 60; i++) {
    // Slower screens take several steps of the game between frames.
    for (const part of [.25, .5, .75, 1]) reflections.fade(sky('day'), sky('night'), (i - 1 + part) / 60)
    reflections.draw()
    const last = draws.at(-1)
    assert.deepEqual([last.to, last.mix], ['night', i / 60])
    if (i < 60) assert.equal(last.from, 'day')
    assert.equal(last.into.texture, texture)
    assert.equal(target(), 'screen')
  }
  assert.equal(draws.length, 61)
  assert.deepEqual(made, ['day', 'night'])
  assert.deepEqual([...live], ['night'], 'the old sky is let go')
  assert.equal(scene.environment, texture)
})

test('turning back needs no new sky, and walking through a door changes over at once', () => {
  const { draws, live, made, sky, reflections } = studio()
  reflections.fade(sky('day'), sky('day'), 1)
  reflections.fade(sky('day'), sky('night'), .4)
  reflections.fade(sky('night'), sky('day'), .6)
  reflections.draw()
  assert.deepEqual([draws.at(-1).from, draws.at(-1).to, draws.at(-1).mix], ['night', 'day', .6])
  assert.deepEqual(made, ['day', 'night'])
  reflections.fade(sky('shop'), sky('shop'), 1)
  reflections.draw()
  assert.deepEqual([draws.at(-1).to, draws.at(-1).mix], ['shop', 1])
  assert.deepEqual([...live], ['shop'])
  // Back out into the middle of a fade.
  reflections.fade(sky('night'), sky('day'), .7)
  reflections.draw()
  assert.deepEqual([draws.at(-1).from, draws.at(-1).to, draws.at(-1).mix], ['night', 'day', .7])
  assert.deepEqual([...live].sort(), ['day', 'night'])
})
