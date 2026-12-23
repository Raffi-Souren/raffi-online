/** The driver's car. Build the graph once at unlock, including the shift and
 * lift sounds. No samples, per-cylinder timers or node creation on a drive. */
import { driveSound, skateContactSound, skidSound, vehicleMotorSignature } from './audio-core.js'

// Relative exhaust pressure at each firing in one four-stroke cycle. Different
// paths to the tailpipe accent alternate banks. Model the uneven pulse train
// as a band-limited wave so even a low idle has detail on small speakers.
const banks = {
  touring: [1, .42, .85, .68, .46, 1, .36, .62],
  tuned: [1, .76, .52, .88, .62, .94],
  city: [1, .68, .9, .59],
  diesel: [1, .32, .73, .87, .43, .51],
  quiet: [1, .91, .95, .86],
}

function exhaustWave(context, bank) {
  const n = bank.length, real = new Float32Array(12 * n + 1), imag = new Float32Array(real.length)
  for (let h = 1; h < real.length; h++) {
    const order = h / n
    // A sharp pressure front and slower decay. Remove DC and rumble
    // below half the firing rate, keep the second and third harmonics.
    const level = Math.min(1, 2 * order) / (1 + .24 * order * order)
    bank.forEach((pressure, i) => {
      const angle = 2 * Math.PI * order * (i + .12 * (1 - pressure))
      real[h] += level * pressure * Math.cos(angle)
      imag[h] += level * pressure * Math.sin(angle)
    })
  }
  return context.createPeriodicWave(real, imag)
}

export function createDriveVoices(context, noise, output, vehicles, skateSfx) {
  const gain = to => {
    const node = context.createGain()
    node.gain.value = 0
    node.connect(to)
    return node
  }
  const voice = (type, hz, q) => {
    const level = gain(output)
    const filter = context.createBiquadFilter()
    filter.type = type
    filter.frequency.value = hz
    filter.Q.value = q
    filter.connect(level)
    return { filter, level }
  }
  const hiss = (hz, q, rate) => {
    const layer = voice('bandpass', hz, q)
    const source = context.createBufferSource()
    source.buffer = noise
    source.playbackRate.value = rate
    source.loop = true
    source.connect(layer.filter)
    source.start()
    return { ...layer, source }
  }
  const oscillator = (to, wave) => {
    const node = context.createOscillator()
    node.type = wave
    node.connect(to)
    node.start()
    return node
  }

  // A quieter 3:1 pair behind the pulse train keeps the gearbox audible
  // between throttle changes. The electric scooter uses only this pair.
  const motor = voice('lowpass', 280, .5)
  const main = oscillator(motor.filter, 'sawtooth')
  const blend = gain(motor.filter)
  blend.gain.value = 1 / 3
  const twin = oscillator(blend, 'sawtooth')
  twin.detune.value = 11
  const exhaust = voice('lowpass', 440, 1)
  const crank = oscillator(exhaust.filter, 'triangle')
  const waves = new Map()
  if (context.createPeriodicWave) {
    for (const [id, bank] of Object.entries(banks)) waves.set(id, exhaustWave(context, bank))
  }
  const contact = hiss(1800, vehicles?.player?.tireSqueal?.noiseQ ?? 7.5, 1)
  // A narrow band of the same contact noise rings like rubber without
  // an oscillator holding a pure note over the engine.
  const resonance = voice('bandpass', 920, 44)
  contact.source.connect(resonance.filter)
  const road = hiss(300, .72, .83)
  const intake = hiss(960, 1.4, 1.13)
  const shift = hiss(135, .9, .67)
  // The tire below the shrill skid, the body knock on a curb, and the
  // rhythm of the sidewalk joints. Run the joints at audio rate so they
  // don't stutter or reverse on a phone drawing at 20 frames per second.
  const tread = hiss(740, 9, .92)
  const knock = gain(output)
  const body = oscillator(knock, 'sine')
  const joints = gain(road.level.gain)
  const seams = oscillator(joints, 'sawtooth')
  const layers = [motor, exhaust, contact, resonance, road, intake, shift, tread]
  let last = null, family = null
  const set = (param, target, now, tau) => param.setTargetAtTime(target, now, tau)

  return function update(vehicle, { now, time, dialogue = false, pavement }) {
    if (!vehicle) {
      if (last) {
        for (const layer of layers) set(layer.level.gain, 0, now, .018)
        set(knock.gain, 0, now, .018)
        set(joints.gain, 0, now, .018)
      }
      last = null
      return
    }
    const car = vehicle.kind === 'car', board = vehicle.kind === 'skateboard'
    const profile = vehicles?.archetypes[vehicle.archetypeId]?.sound || {}
    const pedal = vehicle.pedal ?? vehicle.throttle ?? 0
    const motorNote = vehicleMotorSignature(profile, vehicle.speed, pedal, vehicle)
    const mix = car && dialogue ? .48 : 1
    const mounted = last?.vehicle === vehicle
    const sound = car ? driveSound(vehicle, profile, motorNote, time, mounted ? last.sound : null, pavement) : null
    const hz = sound?.hz ?? motorNote.hz
    if (main.type !== motorNote.wave) main.type = twin.type = motorNote.wave
    // Start on the correct note instead of sweeping down from the default 440 Hz.
    const pitch = (node, value, ease) => mounted ? set(node.frequency, value, now, ease) : node.frequency.setValueAtTime(value, now)
    pitch(main, hz, .035)
    pitch(twin, hz, .035)
    set(motor.filter.frequency, motorNote.cutoff, now, .045)
    set(motor.level.gain, board ? 0 : mix * motorNote.gain * (car ? .31 : .75), now, .04)
    if (car) {
      const id = profile.voice || 'city'
      if (family !== id && waves.has(id)) {
        crank.setPeriodicWave(waves.get(id))
        family = id
      }
      pitch(crank, sound.exhaustHz / (family ? banks[family].length : 1), .025)
      set(exhaust.filter.frequency, sound.cutoff, now, .03)
      set(road.filter.frequency, sound.roadHz, now, .07)
      set(intake.filter.frequency, sound.intakeHz, now, .045)
      set(shift.filter.frequency, sound.shiftHz, now, .01)
      pitch(body, 59 + 79 * sound.bump + 85 * sound.thump, .007)
      pitch(seams, sound.seamHz, .045)
      set(tread.filter.frequency, sound.howlHz, now, .022)
    }
    set(exhaust.level.gain, car ? mix * sound.exhaust : 0, now, .016)
    set(road.level.gain, car ? mix * sound.road : 0, now, .06)
    set(intake.level.gain, car ? mix * sound.intake : 0, now, .04)
    set(shift.level.gain, car ? mix * (sound.thump + .48 * sound.bump) : 0, now, .008)
    set(knock.gain, car ? mix * (.14 * sound.bump + .072 * sound.thump) : 0, now, .006)
    set(joints.gain, car ? mix * sound.road * sound.concrete * .62 : 0, now, .06)
    set(tread.level.gain, car ? mix * sound.scrub * (.052 + .17 * (vehicle.slip || 0)) : 0, now, .03)

    // Reuse the contact filter for urethane and trucks on a grind rail.
    const tire = board ? skateContactSound(skateSfx, vehicle) : skidSound(vehicles?.player?.tireSqueal, vehicle, time, pavement)
    set(contact.filter.frequency, tire.hz, now, .04)
    set(contact.filter.Q, tire.q, now, .025)
    // Spin up promptly. Leave a short tail as the tires regain purchase.
    const ease = !car ? .012 : tire.gain ? .02 : .058
    set(contact.level.gain, vehicle.kind === 'scooter' ? 0 : mix * tire.gain, now, ease)
    if (car) set(resonance.filter.frequency, tire.toneHz, now, .021)
    set(resonance.level.gain, car ? mix * tire.toneGain : 0, now, ease)
    last = { vehicle, sound }
  }
}
