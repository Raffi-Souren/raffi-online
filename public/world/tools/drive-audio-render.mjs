import assert from 'node:assert/strict'
import fs from 'node:fs/promises'

// Staged drive on a level road, isolated from the live game's radio, traffic
// and user volume. Schedule the actual voices before starting the audio clock.
async function renderDrive({ archetypeId, surface, crashes, pavementPass }) {
  const { createDriveVoices } = await import('/world/engine/drive-audio.js')
  const { integrateCar } = await import('/world/engine/handling-core.js')
  const { data } = await import('/world/engine/state.js')
  const handling = data.vehicles.archetypes[archetypeId].handling
  const steps = surface ? [[surface.name, 2, .1], ['unmounted', .5]] : [
    // Segment, seconds, gas
    ['idle', 1], ['accelerate', 3, 1], ['boost', 1, 1], ['lift', .75],
    ['skid', .75, .45], ['brake', 3.5], ['unmounted', 2],
  ]
  const rate = 48000
  const duration = pavementPass ? 13 : crashes?.length ?? steps.reduce((total, [, seconds]) => total + seconds, 0)
  const context = new OfflineAudioContext(crashes || pavementPass ? 2 : 1, duration * rate, rate)
  const output = context.createGain()
  output.gain.value = data.radio.mix.masterGain
  output.connect(context.destination)
  const noise = context.createBuffer(1, rate * 2, rate)
  const samples = noise.getChannelData(0)
  let seed = 71
  for (let i = 0; i < samples.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    samples[i] = (seed / 0xffffffff) * 2 - 1
  }
  if (pavementPass) {
    // Same coupe twice, from a stationary listener's left to right.
    // Preserve the stereo placement and relative levels in the evidence.
    const { createStreetVoices } = await import('/world/engine/street-audio.js')
    const { createFootsteps } = await import('/world/engine/footsteps.js')
    const { stepVariation } = await import('/world/engine/audio-core.js')
    const shoe = createFootsteps(context, output)
    const street = createStreetVoices(context, noise, output)
    const ear = { x: 0, z: 0, yaw: 0 }
    for (let i = 0; i < 12; i++) {
      const stride = stepVariation(i, { speed: i < 6 ? 2.3 : 5.6 })
      shoe(i < 6 ? 'concrete' : 'asphalt', i, {
        ...stride, when: i < 6 ? .12 + i * .415 : 2.62 + (i - 6) * .258,
      }, () => {})
    }
    for (let tick = 0; tick < 8 * 60; tick++) {
      const elapsed = tick / 60, time = 4.25 + elapsed
      const pass = elapsed % 4
      const x = 48 - 24 * pass
      const slip = elapsed < 4 ? 0 : .96 * Math.max(0, Math.min(1, (pass - .88) * 3, (2.9 - pass) * 2))
      const car = { id: 'pass', x, z: 7, speed: 24, slip, archetypeId }
      street({ ear, sirens: [], cars: [car] }, { now: time, time, vehicle: null, dialogue: false, level: 1 })
    }
    const result = await context.startRendering()
    const left = result.getChannelData(0), right = result.getChannelData(1)
    const segments = [0, 2.6, 5.5, 6.5, 9.5, 10.5].map(start => ({
      start, left: levels(start, .5, left), right: levels(start, .5, right),
    }))
    return { encoded: await encode(left, right), rate, duration, segments,
      peak: Math.max(levels(0, duration, left).peak, levels(0, duration, right).peak) }
  }
  if (crashes) {
    const { driverCrash } = await import('/world/engine/audio-core.js')
    const { scheduleVoice } = await import('/world/engine/audio.js')
    for (const [start, event] of crashes.entries()) {
      const hits = driverCrash({ ...event, yaw: 0, metal: true, mass: 1400 })
      for (const hit of hits) for (const layer of data.radio.sfx[hit.id].layers) {
        const gain = 1.3 * hit.gain * (layer.level ?? 1)
        scheduleVoice(context, noise, layer, layer.hz || 220, start + .05 + (layer.delay || 0), output, gain, hit, () => {})
      }
    }
    const result = await context.startRendering()
    const left = result.getChannelData(0), right = result.getChannelData(1)
    const segments = crashes.map((event, start) => ({
      ...event, start, left: levels(start, 1, left), right: levels(start, 1, right),
    }))
    return { encoded: await encode(left, right), segments, rate, duration, masterGain: output.gain.value }
  }
  const update = createDriveVoices(context, noise, output, data.vehicles)
  const car = { kind: 'car', archetypeId, handling, speed: 0, yaw: 0, lateral: 0, angularVel: 0, gear: 1 }
  // A separate comparison holds speed and revs fixed on identical noise.
  // Let the steering rack, lateral velocity and tire slip settle naturally.
  if (surface) {
    car.speed = 13
    Object.assign(car, integrateCar(car, handling, { throttle: 0, brake: 0, steer: 0 }, 0))
  }
  const segments = [], upshifts = []
  let tick = 0
  for (const [name, seconds, throttle = 0] of steps) {
    const start = tick / 60
    const handbrake = name === 'skid'
    const steer = handbrake ? 1 : surface?.steer ?? 0
    const controls = { throttle, handbrake, steer, brake: name === 'brake' ? 1 : 0, serviceBrake: true }
    car.pedal = throttle
    car.boosting = name === 'boost'
    let maxSlip = 0
    for (let i = 0; i < seconds * 60; i++, tick++) {
      const now = tick / 60
      const next = integrateCar(car, handling, controls, 1 / 60)
      if (surface) {
        next.speed = car.speed
        next.rpm = car.rpm
      }
      if (next.gear > car.gear) upshifts.push(now)
      Object.assign(car, next)
      maxSlip = Math.max(maxSlip, car.slip)
      // Front wheels hit first, then rear wheels 2.6 m later at 13 m/s.
      const pavement = surface ? surface.pavement * (now < .2 ? 0 : now < .4 ? .5 : 1) : 0
      update(name === 'unmounted' ? null : car, { now, time: now, pavement })
    }
    segments.push({ name, start, seconds, endSpeed: car.speed, endRpm: car.rpm, maxSlip })
  }

  const audio = (await context.startRendering()).getChannelData(0)
  for (const segment of segments) Object.assign(segment, levels(segment.start, segment.seconds, audio))
  if (surface) segments[0].settled = levels(1, 1, audio)
  const tail = levels(duration - .25, .25, audio)
  return { encoded: await encode(audio), archetypeId, rate, duration, masterGain: output.gain.value, upshifts, segments, tail }

  function levels(start, seconds, audio) {
    let peak = 0, sum = 0, change = 0
    for (let i = start * rate; i < (start + seconds) * rate; i++) {
      const value = audio[i]
      if (!Number.isFinite(value)) throw new Error(archetypeId + ' non-finite sample at ' + i)
      peak = Math.max(peak, Math.abs(value))
      sum += value * value
      if (i > start * rate) change += (value - audio[i - 1]) ** 2
    }
    // First-difference energy relative to signal energy measures brightness
    // independently of gain. A louder copy of the same sound won't pass.
    return { peak, rms: Math.sqrt(sum / (seconds * rate)), brightness: sum ? Math.sqrt(change / sum) : 0 }
  }
  // Only transfer packed PCM over the browser connection, never a JSON
  // array of half a million floats. The metrics above use unclamped audio.
  function encode(...channels) {
    const pcm = new DataView(new ArrayBuffer(channels[0].length * channels.length * 2))
    for (const [c, samples] of channels.entries()) for (let i = 0; i < samples.length; i++) {
      const value = Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767)
      pcm.setInt16((i * channels.length + c) * 2, value, true)
    }
    const reader = new FileReader()
    return new Promise((resolve, reject) => {
      reader.onload = () => resolve(reader.result.split(',')[1])
      reader.onerror = () => reject(reader.error)
      reader.readAsDataURL(new Blob([pcm.buffer]))
    })
  }
}

function wav(pcm, rate, channels = 1) {
  const header = Buffer.alloc(44)
  header.write('RIFF')
  header.writeUInt32LE(36 + pcm.length, 4)
  header.write('WAVEfmt ', 8)
  header.writeUInt32LE(16, 16)
  header.writeUInt16LE(1, 20) // PCM
  header.writeUInt16LE(channels, 22)
  header.writeUInt32LE(rate, 24)
  header.writeUInt32LE(rate * channels * 2, 28)
  header.writeUInt16LE(channels * 2, 32)
  header.writeUInt16LE(16, 34)
  header.write('data', 36)
  header.writeUInt32LE(pcm.length, 40)
  return Buffer.concat([header, pcm])
}

export async function checkDriveAudio(page, out) {
  const report = []
  for (const id of ['grand-tourer', 'coupe-sport', 'delivery-truck']) {
    const { encoded, ...metrics } = await page.evaluate(renderDrive, { archetypeId: id })
    const pcm = Buffer.from(encoded, 'base64')
    assert.equal(pcm.length, metrics.rate * metrics.duration * 2, id + ' incomplete audio')
    const file = 'staged-drive-' + id + '.wav'
    await fs.writeFile(out + '/' + file, wav(pcm, metrics.rate))
    report.push({ file, ...metrics })
  }
  await fs.writeFile(out + '/staged-drive-levels.json', JSON.stringify(report, null, 2))
  for (const { file, segments, upshifts, tail } of report) {
    assert.ok(upshifts.length > 0, file + ' no upshifts')
    for (const { name, peak, rms, maxSlip, endSpeed } of segments) {
      const label = file + ' ' + name
      assert.ok(peak < 1, label + ' clipped')
      if (name !== 'unmounted') assert.ok(rms > .00001, label + ' silent')
      if (name === 'skid') assert.ok(maxSlip > .42, label + ' did not break traction')
      if (name === 'brake') assert.equal(endSpeed, 0, label + ' did not stop')
    }
    assert.ok(tail.peak < 1 / 32768, file + ' still audible after dismount')
    console.info(file, upshifts.length + ' upshifts, peak', Math.max(...segments.map(s => s.peak)), 'tail', tail.peak)
  }
  const { encoded, ...street } = await page.evaluate(renderDrive, { archetypeId: 'coupe-sport', pavementPass: true })
  await fs.writeFile(out + '/sidewalk-pass.wav', wav(Buffer.from(encoded, 'base64'), street.rate, 2))
  await fs.writeFile(out + '/sidewalk-pass.json', JSON.stringify(street, null, 2))
  assert.ok(street.peak < 1, 'clipped street recording')
  const [walk, run, approaching, leaving, slideIn, slideOut] = street.segments
  assert.ok(walk.left.rms > .00001 && run.right.rms > .00001, 'missing footsteps')
  for (const [a, b] of [[approaching, leaving], [slideIn, slideOut]]) {
    assert.ok(a.left.rms > a.right.rms && b.right.rms > b.left.rms, 'coupe did not pass left to right')
  }
  assert.ok(slideIn.left.brightness > approaching.left.brightness, 'skid missing over engine')
  await checkSurfaces(page, out)
  const tourer = report.find(take => take.archetypeId === 'grand-tourer')
  await checkCrashes(page, out, tourer.segments.find(s => s.name === 'boost'))
}

async function checkCrashes(page, out, boost) {
  // At zero yaw +X is on the listener's left. Leave a second per impact.
  const crashes = [
    { name: 'tap', speed: 3, dx: 0, dz: 1 }, { name: 'left swipe', speed: 7, dx: 1, dz: 0 },
    { name: 'right swipe', speed: 7, dx: -1, dz: 0 }, { name: 'head-on', speed: 20, dx: 0, dz: 1 },
  ]
  const { encoded, ...metrics } = await page.evaluate(renderDrive, { archetypeId: 'grand-tourer', crashes })
  const pcm = Buffer.from(encoded, 'base64')
  assert.equal(pcm.length, metrics.rate * crashes.length * 4, 'incomplete stereo audio')
  await fs.writeFile(out + '/staged-crashes.wav', wav(pcm, metrics.rate, 2))
  await fs.writeFile(out + '/staged-crashes.json', JSON.stringify(metrics, null, 2))
  for (const { name, dx, left, right } of metrics.segments) {
    assert.ok(Math.max(left.peak, right.peak) < 1 && Math.min(left.rms, right.rms) > .00001, name + ' clipped or silent')
    const ratio = left.rms / right.rms
    assert.ok(dx > 0 ? ratio > 1.5 : dx < 0 ? ratio < 1 / 1.5 : Math.abs(1 - ratio) < .01, name + ' misplaced')
  }
  assert.ok(metrics.segments[3].left.rms > 2 * metrics.segments[0].left.rms, 'head-on too close to tap')
  // Compare equal one-second windows before the master compressor. A hard
  // hit should clear a boosted engine, with room for both in the same mix.
  const headOn = metrics.segments[3].left
  assert.ok(headOn.peak > 1.4 * boost.peak, 'impact transient buried by the engine')
  assert.ok(headOn.rms > boost.rms, 'no weight behind the initial contact')
  assert.ok(headOn.peak + boost.peak < .85, 'too little headroom for the street')
}

async function checkSurfaces(page, out) {
  const archetypeId = 'grand-tourer'
  const takes = [], clips = []
  for (const surface of [
    { name: 'street', pavement: 0 }, { name: 'two wheels up', pavement: .5 },
    { name: 'sidewalk', pavement: 1 }, { name: 'street turn', pavement: 0, steer: .45 },
  ]) {
    const { encoded, rate, duration, segments, tail } = await page.evaluate(renderDrive, { archetypeId, surface })
    const pcm = Buffer.from(encoded, 'base64')
    assert.equal(pcm.length, rate * duration * 2, surface.name + ' incomplete audio')
    clips.push(pcm)
    const { settled, endSpeed, endRpm } = segments[0]
    takes.push({ ...surface, start: takes.length * duration, ...settled, speed: endSpeed, rpm: endRpm, rate })
    assert.ok(segments.every(s => s.peak < 1) && tail.peak < 1 / 32768, surface.name + ' clipping or ringing')
  }
  const [street, half, sidewalk] = takes
  await fs.writeFile(out + '/staged-surfaces.wav', wav(Buffer.concat(clips), street.rate))
  await fs.writeFile(out + '/staged-surfaces.json', JSON.stringify({ archetypeId, takes }, null, 2))
  assert.ok(street.rms > .00001 && street.brightness > 0, 'silent street comparison')
  assert.ok(Math.abs(sidewalk.rms / half.rms - 1) > .005, 'two and four wheels sound alike')
  for (const take of takes.slice(1)) {
    assert.equal(take.speed, street.speed, take.name + ' changed speed')
    assert.equal(take.rpm, street.rpm, take.name + ' changed revs')
    assert.ok(take.rms > .00001 && take.brightness > 0, take.name + ' silent')
    assert.ok(Math.abs(take.rms / street.rms - 1) > .005, take.name + ' unchanged level')
    assert.ok(Math.abs(take.brightness / street.brightness - 1) > .005, take.name + ' unchanged tone')
  }
}
