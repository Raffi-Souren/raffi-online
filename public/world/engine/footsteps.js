/** Render a short mono shoe contact once per material, gait and take. The
 * cache belongs to the audio context, never the simulation or its RNG. */
export const SAMPLE_RATE = 24000
const TAKES = 6
const frames = seconds => Math.round(seconds * SAMPLE_RATE)
const tau = 2 * Math.PI / SAMPLE_RATE

// Body frequency, outsole scuff frequency and number of loose grains.
const floor = {
  concrete: { body: 165, scuff: 2150, grains: 8 },
  asphalt: { body: 128, scuff: 1440, grains: 24 },
  wood: { body: 134, scuff: 1160, grains: 3 },
  metal: { body: 212, scuff: 2580, grains: 5 },
  grass: { body: 102, scuff: 1580, grains: 26 },
}

export function renderFootstep(surface, take, running) {
  const material = floor[surface] || floor.concrete
  const samples = new Float32Array(frames(.22))
  let seed = 19837 + 3571 * take
  const rand = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296)
  const sole = (running ? .026 : .042) + rand() * .014
  const force = running ? 1.25 : 1
  const tuning = .92 + rand() * .16
  const soft = surface === 'grass'
  const road = surface === 'asphalt'

  // A resonant band of noise with independent attack and decay. Use a
  // short impulse and longer ringing modes for the boards and steel deck.
  function strike(start, hz, q, attack, decay, level, ring = false) {
    const w = tau * hz
    const alpha = Math.sin(w) / (2 * q)
    const a = 2 * Math.cos(w) / (1 + alpha), b = (1 - alpha) / (1 + alpha)
    const width = Math.sqrt(alpha / (1 + alpha))
    const release = Math.exp(-1 / (SAMPLE_RATE * decay))
    const offset = frames(start), rise = frames(attack)
    const end = Math.min(samples.length, offset + frames(7 * decay))
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0, env = level
    for (let i = offset; i < end; i++) {
      const x = ring ? 0 : rand() * 2 - 1
      const y = ring ? Math.sin(w * (i - offset)) : width * (x - x2) + a * y1 - b * y2
      samples[i] += y * env * Math.min(1, (i - offset) / rise)
      x2 = x1; x1 = x; y2 = y1; y1 = y
      env *= release
    }
  }

  // Compress the heel, roll onto the forefoot, then let the tread scrape.
  strike(0, material.body * tuning, 1.2, .003, .022, .074)
  strike(.002, 590 * tuning, .95, .001, .011, soft ? .011 : road ? .019 : .035)
  // A sharp slap on a slab, a shorter damped heel and a trail of
  // aggregate under the toe on the road. No pitched ring on either.
  if (surface === 'concrete') {
    strike(.005, 950 * tuning, 1.9, .001, .009, .022)
    strike(sole + .003, 1270 * tuning, 1.4, .001, .012, .019)
  } else if (road) {
    strike(.008, 350 * tuning, .95, .004, .016, .035)
    strike(sole, 810 * tuning, 1.6, .007, .029, .018)
  }
  // Cloth and a trailing toe release soften the gap between contacts.
  strike(sole + .009, 735 * tuning, .6, .017, .031, .009 * (running ? 1.3 : 1))
  strike(sole + .015, material.scuff * tuning, 1.2, .012, .015, road ? .021 : .008)
  strike(sole, 265 * tuning, 1.1, .002, .014, .036)
  strike(sole * .7, material.scuff * tuning, .8, .018, .024, soft ? .015 : .023)
  for (let i = 0; i < material.grains; i++) {
    strike(.003 + rand() * (soft ? .13 : sole + .035), 1100 + rand() * (road ? 2600 : 4600),
      1.4, .0006, soft ? .006 : road ? .003 : .002, (.004 + rand() * .015) * (soft ? 1.25 : 1))
  }
  if (surface === 'wood') {
    strike(.002, 113 * tuning, 1, .003, .036, .042, true)
    strike(.003, 337 * tuning, 1, .001, .021, .032, true)
    strike(sole, 197 * tuning, 1, .002, .026, .029, true)
  } else if (surface === 'metal') {
    strike(.002, 288 * tuning, 1, .002, .043, .028, true)
    strike(.002, 719 * tuning, 1, .001, .035, .018, true)
    strike(sole, 1720 * tuning, 1, .001, .028, .009, true)
  }

  // No abrupt cut at the buffer boundary. Keep room for the mixer's
  // per-foot gain, speed variation and the radio.
  for (let i = 0; i < samples.length; i++) {
    samples[i] *= force * Math.min(1, (samples.length - i - 1) / frames(.01))
  }
  return samples
}

export function createFootsteps(context, output) {
  // At most 60 buffers (~1.3 MB) if every surface is walked and sprinted.
  const cache = new Map()
  return (surface, index, { rate, pan, gain, run, bright = 1, when = 0 }, done) => {
    const take = index % TAKES, running = run > .5
    const key = surface + ':' + take + ':' + running
    if (!cache.has(key)) {
      const pcm = renderFootstep(surface, take, running)
      const buffer = context.createBuffer(1, pcm.length, SAMPLE_RATE)
      buffer.getChannelData(0).set(pcm)
      cache.set(key, buffer)
    }
    const source = context.createBufferSource()
    source.buffer = cache.get(key)
    source.playbackRate.value = rate
    const level = context.createGain()
    level.gain.value = gain
    source.connect(level)
    const panner = context.createStereoPanner?.()
    const tread = context.createBiquadFilter()
    tread.type = 'highshelf'
    tread.frequency.value = 1350
    tread.gain.value = 20 * Math.log10(bright)
    if (panner) { panner.pan.value = pan; level.connect(panner).connect(tread) }
    else level.connect(tread)
    tread.connect(output)
    source.onended = () => {
      source.disconnect(); level.disconnect(); panner?.disconnect(); tread.disconnect(); done()
    }
    source.start(when)
  }
}
