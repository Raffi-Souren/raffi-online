import assert from "node:assert/strict"
import test from "node:test"

import { BAR_CUES, barSamples, isBarCue, makeBarSound, type BarCue } from "./bar-sound"

const cues = Object.keys(BAR_CUES) as BarCue[]
const peak = (samples: Float32Array) => samples.reduce((max, v) => Math.max(max, Math.abs(v)), 0)
const loudness = (samples: Float32Array, from = 0, to = samples.length) => {
  let sum = 0
  for (let i = from; i < to; i++) sum += samples[i] ** 2
  return Math.sqrt(sum / Math.max(1, to - from))
}
/** The middle of the energy between 200 and 2400 Hz, where the liquid rings. */
const pitch = (samples: Float32Array, from: number, to: number) => {
  let sum = 0
  let energy = 0
  for (let hz = 200; hz <= 2400; hz += 100) {
    for (let start = from; start + 2048 <= to; start += 4096) {
      let re = 0
      let im = 0
      for (let i = 0; i < 2048; i++) {
        const turn = (2 * Math.PI * hz * i) / 44100
        re += samples[start + i] * Math.cos(turn)
        im += samples[start + i] * Math.sin(turn)
      }
      sum += (re * re + im * im) * hz
      energy += re * re + im * im
    }
  }
  return sum / energy
}

test("every bar sound can be heard, never clips, and starts and ends without a click", () => {
  for (const cue of cues) {
    for (const rate of [44100, 48000]) {
      const samples = barSamples(cue, rate)
      assert.equal(samples.length, Math.floor(BAR_CUES[cue] * rate), cue)
      assert.ok(samples.every(Number.isFinite), cue)
      const top = peak(samples)
      assert.ok(top > 0.05 && top < 0.98, `${cue} peaks at ${top.toFixed(2)}`)
      assert.ok(Math.abs(samples[0]) < 0.25, `${cue} starts at ${samples[0].toFixed(2)}`)
      assert.ok(Math.abs(samples[samples.length - 1]) < 0.01, cue)
    }
  }
})

test("no sound jumps out over the others", () => {
  const loud = cues.map(cue => loudness(barSamples(cue)))
  assert.ok(Math.max(...loud) / Math.min(...loud) < 12, loud.map((v, i) => cues[i] + " " + v.toFixed(3)).join(", "))
})

test("the note climbs as a glass fills, and wine comes out in gulps", () => {
  for (const cue of ["pour", "wine"] as const) {
    const samples = barSamples(cue)
    const third = Math.floor(samples.length / 3)
    assert.ok(pitch(samples, third * 2, samples.length) > pitch(samples, 0, third) * 1.3, cue)
  }

  // Loud and quiet follow each other several times a second.
  const wine = barSamples("wine")
  const step = 1764
  const steps = Array.from({ length: Math.floor(wine.length / step) }, (_, i) => loudness(wine, i * step, (i + 1) * step))
  const mean = steps.reduce((a, b) => a + b) / steps.length
  let gulps = 0
  for (let i = 1; i < steps.length; i++) if (steps[i] > mean && steps[i - 1] <= mean) gulps++
  assert.ok(gulps >= 4, `${gulps} gulps`)
})

test("the same sound comes out every time, and only known names are played", () => {
  for (const cue of cues) assert.deepEqual(barSamples(cue, 8000), barSamples(cue, 8000))
  for (const bad of ["toString", "", "song", null, undefined, 4, {}]) assert.equal(isBarCue(bad), false)
  assert.ok(cues.every(isBarCue))
})

test("a device without audio keeps quiet instead of failing", () => {
  const sound = makeBarSound()
  sound.unlock()
  sound.play("pour", 60)
  sound.play("sip", 0)
  sound.dispose()
})
