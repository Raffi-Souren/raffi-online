import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
globalThis.location ||= { search: '' }; globalThis.matchMedia ||= () => ({ matches: false }); globalThis.window ||= { devicePixelRatio: 1 }; globalThis.screen ||= { width: 1280, height: 720 }
const { data } = await import('../engine/state.js')
const { placeSound, crashSound, driverCrash, sirenPitch, scrapeSound } = await import('../engine/audio-core.js')
const { createStreetVoices } = await import('../engine/street-audio.js')
data.vehicles = JSON.parse(fs.readFileSync(new URL('../data/vehicles.json', import.meta.url)))
const radio = JSON.parse(fs.readFileSync(new URL('../data/radio.json', import.meta.url)))

test('sound comes from where it happened, and stops at the end of its reach', () => {
  const ear = { x: 0, z: 0, yaw: 0 }
  const near = placeSound({ x: 0, z: 5 }, ear), far = placeSound({ x: 0, z: 60 }, ear)
  assert.ok(near.gain > far.gain && near.bright > far.bright && far.gain > 0)
  assert.equal(placeSound({ x: 0, z: 81 }, ear), null)
  assert.ok(placeSound({ x: 20, z: 0 }, ear).pan < -.5, 'facing +z, +x is on the left')
  assert.ok(placeSound({ x: 20, z: 0 }, { ...ear, yaw: Math.PI }).pan > .5, 'turn round and it is on the right')
  assert.ok(Math.abs(placeSound({ x: 0, z: 0 }, ear).pan) < 1e-9)
})

test('harder crashes sound bigger, and every one of them is an instrument we have', () => {
  assert.equal(crashSound(1), null)
  const heard = [2, 6, 12, 22].map(crashSound)
  assert.deepEqual(heard.map((h) => h.id), ['crash-tap', 'car-hit', 'crash', 'crash-heavy'])
  assert.ok(heard.every((h) => h.gain > 0 && h.gain <= 1.5))
  assert.ok(crashSound(400).gain <= 1.5)
  for (const id of [...heard.map((h) => h.id), 'hubcap', 'hubcap-settle', 'bumper-drop', 'car-alarm']) assert.ok(radio.sfx[id], id)
})

test('the impacted side follows the camera, while the crunch follows angle, speed and mass', () => {
  const side = { speed: 6, dx: 1, metal: true }
  const left = driverCrash(side), right = driverCrash(side, Math.PI)
  assert.deepEqual(left.map(v => v.id), ['car-hit', 'panel-drag'])
  assert.ok(left.every((v, i) => v.pan < 0 && right[i].pan === -v.pan))
  const straight = driverCrash({ ...side, yaw: Math.PI / 2 })
  assert.deepEqual(straight.map(v => v.id), ['car-hit', 'body-rattle'])
  assert.ok(straight[0].gain > left[0].gain)
  const truck = driverCrash({ speed: 19, mass: 3500, dz: 1 })
  assert.deepEqual(truck.map(v => v.id), ['crash-heavy', 'body-rattle', 'glass'])
  assert.ok(truck[0].rate < straight[0].rate)
  assert.ok([...left, ...straight, ...truck].every(hit => radio.sfx[hit.id].layers.length > 1))
  assert.deepEqual(driverCrash({ speed: 1 }), [])
})

test('the siren sweeps smoothly, quicker when they are close, and metal only drags while you move', () => {
  for (const yelp of [false, true]) {
    const notes = Array.from({ length: 600 }, (_, i) => sirenPitch(i / 60, { yelp }))
    assert.ok(Math.min(...notes) >= 640 && Math.max(...notes) <= 1340 && Math.max(...notes) - Math.min(...notes) > 500)
    assert.ok(notes.every((n, i) => !i || Math.abs(n - notes[i - 1]) < 120), 'no jumps')
  }
  assert.equal(scrapeSound(null).gain, 0)
  assert.equal(scrapeSound({ kind: 'car', stuckFrames: 5, speed: 0 }).gain, 0)
  assert.equal(scrapeSound({ kind: 'car', stuckFrames: 0, speed: 20 }).gain, 0)
  const drag = scrapeSound({ kind: 'car', stuckFrames: 5, speed: 12 })
  assert.ok(drag.gain > .1 && drag.gain <= .2)
})

/** Counts what gets built and keeps the last level asked of each control. */
function fakeContext() {
  const made = []
  const param = (value = 0) => ({ value, setTargetAtTime(v) { assert.ok(Number.isFinite(v)); this.value = v } })
  const node = (kind, more) => { const n = { kind, connect(to) { this.to = to }, start() {}, ...more }; made.push(n); return n }
  return { made,
    createGain: () => node('gain', { gain: param(1) }),
    createStereoPanner: () => node('pan', { pan: param() }),
    createBiquadFilter: () => node('filter', { frequency: param(), Q: param() }),
    createOscillator: () => node('osc', { frequency: param() }),
    createBufferSource: () => node('noise', {}) }
}

test('a chase builds no new voices, bends the siren as it passes and goes quiet after', () => {
  const context = fakeContext(), update = createStreetVoices(context, {}, { kind: 'out' })
  const built = context.made.length
  const [first, , car] = context.made.filter((n) => n.kind === 'osc')
  const loud = () => context.made.filter((n) => n.kind === 'gain').reduce((sum, n) => sum + n.gain.value, 0)
  assert.equal(loud(), 0, 'silent until there is something to hear')
  const ear = { x: 0, z: 0, yaw: 0 }
  const step = (time, street) => update(street, { vehicle: null, dialogue: false, time, now: time, level: 1 })
  let coming, going, beforePass, afterPass
  for (let i = 0; i <= 240; i++) {
    const time = i / 60, z = -60 + 30 * time
    step(time, { ear, sirens: [{ id: 'a', x: 3, z }, { id: 'b', x: 30, z: 40 }, { id: 'c', x: 90, z: 90 }], cars: [{ id: 'a', x: 3, z, speed: 30, slip: .9, archetypeId: 'rideshare-sedan' }] })
    const bend = first.frequency.value / sirenPitch(time)
    if (i === 90) coming = bend
    if (i === 180) going = bend
    if (i === 90) beforePass = car.frequency.value
    if (i === 180) afterPass = car.frequency.value
  }
  assert.ok(coming > 1.04 && going < .96, 'sharp on the way in, flat on the way out')
  assert.ok(beforePass > afterPass * 1.1, 'engine and siren bend together')
  assert.ok(loud() > 0)
  step(4.1, { ear, sirens: [], cars: [] })
  assert.equal(loud(), 0)
  step(4.2, null)
  assert.equal(loud(), 0)
  assert.equal(context.made.length, built, 'everything was made at the start')
})

test('a swipe tears through noise bands without an oscillator singing over it', () => {
  const drag = radio.sfx['panel-drag'].layers
  assert.ok(drag.every(part => part.type === 'noise'), 'a pitched voice is sweeping under the scrape')
  assert.ok(drag.some(part => part.bpf < 600) && drag.some(part => part.bpf > 2500))
  assert.ok(drag.some(part => part.delay > .1), 'a panel should catch more than once')
})

test('drag follows pressure, contact age and speed along the other car, in the listener’s frame', () => {
  const ride = Object.freeze({ kind: 'car', stuckFrames: 6, speed: 12, yaw: 0, lastNormalX: 1, lastNormalZ: 0, lastImpact: .26 })
  const brush = scrapeSound({ ...ride, lastImpact: .035 }), push = scrapeSound(ride)
  assert.ok(brush.gain < push.gain && brush.hz < push.hz, 'more pressure should catch harder')
  assert.ok(push.pan > .5 && scrapeSound(ride, Math.PI).pan === -push.pan)
  assert.ok(scrapeSound({ ...ride, speed: -6 }).hz < push.hz)
  assert.equal(scrapeSound({ ...ride, lastCollider: { tag: 'vehicle', vz: 12 } }).gain, 0, 'no sliding between matched cars')
  assert.equal(scrapeSound({ ...ride, lastNormalX: 0, lastNormalZ: 1 }).gain, 0, 'no dragging into a wall head on')
  assert.equal(scrapeSound({ ...ride, lastCollider: { tag: 'pedestrian' } }).gain, 0)
  const held = Array.from({ length: 120 }, (_, i) => scrapeSound({ ...ride, stuckFrames: i + 1 }))
  assert.ok(held.every(frame => frame.gain > 0 && frame.gain <= .2))
  assert.ok(new Set(held.map(frame => frame.hz.toFixed())).size > 20, 'the friction should not settle into a steady hiss')
  assert.deepEqual(held[5], push)
})

test('a sustained wall scrape stays on its side, then goes silent without allocating more voices', async () => {
  const { CollisionWorld, stepVehicle } = await import('../engine/physics.js')
  const world = new CollisionWorld()
  world.add({ type: 'box', x: -2.9, z: 0, hx: 1, hz: 200, tag: 'wall' })
  const car = { kind: 'car', x: 0, z: 0, speed: 16, lateral: 0, yaw: -.25, wheel: 0, angularVel: 0, driven: true }
  const context = fakeContext(), update = createStreetVoices(context, {}, { kind: 'out' })
  const count = context.made.length
  const levels = () => context.made.filter(n => n.kind === 'gain' && n.gain.value > 0)
  const street = { ear: { x: 0, z: 0, yaw: 0 }, cars: [], sirens: [] }
  for (let i = 0; i < 60; i++) {
    stepVehicle(car, data.vehicles.archetypes['grand-tourer'].handling, { throttle: .45, steer: -.35, brake: 0, serviceBrake: true }, 1 / 60, world)
    update(street, { vehicle: car, now: i / 60, time: i / 60, level: 1 })
  }
  assert.ok(car.stuckFrames > 30 && car.speed > 8, 'sliding while in contact')
  assert.ok(levels().some(n => n.to.pan?.value > .5), 'the right panel is still grinding')
  update(street, { vehicle: null, now: 1, time: 1, level: 1 })
  assert.equal(levels().length, 0)
  assert.equal(context.made.length, count)
})

test('a heavy crash moves the body first, then sheds material after the initial crush', () => {
  const layers = radio.sfx['crash-heavy'].layers
  const thuds = layers.filter(l => l.type === 'sine' && l.hz < 150 && (l.delay || 0) < .03)
  assert.ok(thuds.length >= 2 && thuds.some(l => (l.slideTo || l.hz) < 60), 'chassis and cabin resonances')
  assert.ok(layers.some(l => l.type === 'noise' && (l.delay || 0) < .004 && l.bpf > 1000), 'sharp leading edge')
  assert.ok(layers.some(l => l.type === 'noise' && l.delay > .38), 'late debris')
})

test('street skids follow the sliding car, including a shunted cab with zero engine speed', () => {
  const context = fakeContext(), update = createStreetVoices(context, {}, { kind: 'out' })
  const built = context.made.length
  const ear = { x: 0, z: 0, yaw: 0 }
  const cab = { id: 'cab', traffic: true, x: 8, z: 0, yaw: 0, speed: 0, mesh: { userData: { vx: 7, vz: 0 } } }
  const idler = { id: 'near', x: -3, z: 0, speed: 0 }
  const step = (time, car, options) => update({ ear, sirens: [], cars: [idler, car] }, { time, now: time, level: 1, ...options })
  const tone = context.made.find(n => n.kind === 'filter' && n.Q.value > 30)
  const edge = context.made.find(n => n.kind === 'filter' && n.type === 'bandpass' && n.Q.value > 5 && n !== tone)
  step(0, cab)
  assert.ok(tone.to.gain.value > 0 && edge.to.gain.value > 0)
  assert.ok(tone.to.to.pan.value < -.5 && edge.to.to.pan.value < -.5, 'the engine is nearer on the other side')
  step(.02, { ...cab, yaw: Math.PI / 2 })
  assert.equal(tone.to.gain.value + edge.to.gain.value, 0, 'rolling in line with the wheels')

  const ride = { id: 'coasting', x: -4, z: 5, coastingOut: true, speed: 20, slip: .9 }
  for (let i = 0; i < 20; i++) step(.1 + i / 60, { ...ride, z: ride.z + (20 - i) / 3 })
  step(.5, ride)
  const approaching = tone.frequency.value, near = edge.to.gain.value
  assert.ok(near > 0 && tone.to.to.pan.value > 0)
  step(.5, ride, { dialogue: true })
  assert.ok(edge.to.gain.value < near * .6)
  step(.5, ride, { vehicle: { kind: 'car' } })
  assert.ok(edge.to.gain.value < near, 'less high end through the cabin')
  for (let i = 1; i <= 20; i++) step(.5 + i / 60, { ...ride, z: ride.z + i / 3 })
  assert.ok(tone.frequency.value < approaching && edge.to.gain.value < near)
  step(1, ride, { level: 0 })
  assert.equal(tone.to.gain.value + edge.to.gain.value, 0)
  assert.equal(context.made.length, built)
})
