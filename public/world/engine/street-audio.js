/**
 * The voices of other people's cars: two sirens that swell and bend as they
 * come past, an engine and tyres for whoever is nearest, and metal dragged
 * along a wall. All of them exist from the start and only change level, so a
 * chase never has to build anything (engine/audio.js owns the context).
 */
import { data } from './state.js'
import { placeSound, scrapeSound, sirenPitch, skidSound, vehicleMotorSignature } from './audio-core.js'

const SIREN_REACH = 190, CAR_REACH = 46
const SOUND = 343 // m/s

export function createStreetVoices(context, noise, output) {
  const gain = (to) => { const node = context.createGain(); node.gain.value = 0; node.connect(to); return node }
  const placed = () => {
    const pan = context.createStereoPanner ? context.createStereoPanner() : null
    pan?.connect(output)
    return { pan, level: gain(pan || output) }
  }
  const tone = (type, hz, q, to) => {
    const filter = context.createBiquadFilter()
    filter.type = type
    filter.frequency.value = hz
    filter.Q.value = q
    filter.connect(to)
    return filter
  }
  const hiss = (to, resonance) => {
    const source = context.createBufferSource()
    source.buffer = noise
    source.loop = true
    source.connect(to)
    if (resonance) source.connect(resonance)
    source.start()
  }
  const sirens = [0, 1].map((index) => {
    const out = placed()
    // A horn throat: hollow in the middle, nothing on top.
    const filter = tone('lowpass', 2400, .9, out.level)
    const osc = context.createOscillator()
    osc.type = 'square'
    osc.connect(filter)
    osc.start()
    return { ...out, filter, osc, phase: index * .37 }
  })
  const car = placed()
  const motorFilter = tone('lowpass', 420, .8, car.level)
  const motor = context.createOscillator()
  motor.type = 'sawtooth'
  motor.connect(motorFilter)
  motor.start()
  const tyres = placed()
  const tyreFilter = tone('bandpass', 1500, 6.8, tyres.level)
  const rubber = gain(tyres.pan || output)
  const resonance = tone('bandpass', 920, 44, rubber)
  hiss(tyreFilter, resonance)
  // The bright tearing edge and the lower panel resonance move together.
  const scrape = placed()
  const scrapeFilter = tone('bandpass', 1200, 2.2, scrape.level)
  const panel = tone('bandpass', 460, .85, scrape.level)
  hiss(scrapeFilter, panel)
  const set = (param, value, now, ease) => param.setTargetAtTime(value, now, ease)
  const last = new Map()
  // A patrol car can own both a siren and the nearest engine. Reuse its
  // range sample so the two voices bend together in the same frame.
  function doppler(id, d, time) {
    const before = last.get(id)
    if (before?.time === time) return before.bend
    const dt = before ? time - before.time : 0
    let bend = 1
    if (dt > 0 && dt < .2) {
      const closing = Math.max(-45, Math.min(45, (before.d - d) / dt))
      bend = before.bend + (1 / (1 - closing / SOUND) - before.bend) * (1 - Math.exp(-10 * dt))
    }
    last.set(id, { d, time, bend })
    return bend
  }

  /** `street` = { ear: {x,z,yaw}, sirens: [{id,x,z,yelp}], cars: [{id,x,z,speed,slip,pedal,archetypeId}] }, or null for silence. */
  return function update(street, { vehicle, dialogue, time, now, level }) {
    const ear = street?.ear
    const near = !ear ? [] : street.sirens.map((s) => ({ ...s, place: placeSound(s, ear, SIREN_REACH), d: Math.hypot(s.x - ear.x, s.z - ear.z) }))
      .filter((s) => s.place).sort((a, b) => a.d - b.d).slice(0, 2)
    sirens.forEach((voice, i) => {
      const source = near[i]
      const place = source?.place
      set(voice.level.gain, place ? .036 * place.gain * (i ? .7 : 1) * (dialogue ? .4 : 1) * level : 0, now, .09)
      if (!source) return
      // Coming at you it rides sharp, going away it drops: the tell of a near miss.
      const bend = doppler(source.id, source.d, time)
      set(voice.osc.frequency, sirenPitch(time, { yelp: source.yelp, phase: voice.phase }) * bend, now, .02)
      set(voice.filter.frequency, 900 + 1900 * place.bright, now, .1)
      if (voice.pan) set(voice.pan.pan, place.pan, now, .08)
    })
    if (last.size > 12) for (const [id, item] of last) if (time - item.time > 2) last.delete(id)

    let nearest = null, loudest = null, most = 0
    for (const other of ear ? street.cars : []) {
      const place = placeSound(other, ear, CAR_REACH)
      if (!place) continue
      if (!nearest || place.gain > nearest.place.gain) nearest = { other, place }
      // The traffic planner reports zero forward speed during a shove.
      // Use the actual motion across the axle, never the route turn angle.
      let wheels = other
      const motion = other.traffic && other.mesh?.userData
      if (motion && !other.speed && (motion.vx || motion.vz)) {
        const lateral = motion.vx * Math.cos(other.yaw) - motion.vz * Math.sin(other.yaw)
        wheels = { speed: Math.hypot(motion.vx, motion.vz), slip: Math.abs(lateral) / 6 }
      }
      if (!wheels.slip) continue
      const slide = skidSound(data.vehicles?.player?.tireSqueal, wheels, time)
      if (slide.gain * place.gain > most) { most = slide.gain * place.gain; loudest = { other, slide, place } }
    }
    const streetLevel = (dialogue ? .48 : 1) * level
    set(car.level.gain, nearest ? (nearest.other.traffic ? .029 : .055) * nearest.place.gain * streetLevel : 0, now, .08)
    if (nearest) {
      const profile = data.vehicles?.archetypes[nearest.other.archetypeId]?.sound
      const voice = vehicleMotorSignature(profile, nearest.other.speed, nearest.other.pedal ?? .7)
      const other = nearest.other
      const bend = doppler(other.id ?? other.mesh?.id, Math.hypot(other.x - ear.x, other.z - ear.z), time)
      if (motor.type !== voice.wave) motor.type = voice.wave
      set(motor.frequency, voice.hz * bend, now, .05)
      set(motorFilter.frequency, voice.cutoff * 1.4 * nearest.place.bright, now, .06)
      if (car.pan) set(car.pan.pan, nearest.place.pan, now, .08)
    }
    const cabin = vehicle?.kind === 'car'
    const ease = !ear || !level ? .018 : loudest ? .025 : .063
    set(tyres.level.gain, most * (loudest?.place.bright || 0) * (cabin ? .47 : .9) * streetLevel, now, ease)
    set(rubber.gain, loudest ? loudest.slide.toneGain * loudest.place.gain * (cabin ? .63 : .9) * streetLevel : 0, now, ease)
    if (loudest) {
      const { other, slide, place } = loudest
      const bend = doppler(other.id ?? other.mesh?.id, Math.hypot(other.x - ear.x, other.z - ear.z), time)
      set(tyreFilter.frequency, slide.hz * bend * (.72 + .28 * place.bright), now, .03)
      set(resonance.frequency, slide.toneHz * bend, now, .021)
      if (tyres.pan) set(tyres.pan.pan, place.pan, now, .055)
    }
    const drag = scrapeSound(vehicle, ear?.yaw)
    set(scrape.level.gain, drag.gain * streetLevel, now, drag.gain ? .012 : .028)
    if (drag.gain) {
      set(scrapeFilter.frequency, drag.hz, now, .018)
      set(scrapeFilter.Q, drag.q, now, .025)
      set(panel.frequency, drag.hz * .24, now, .035)
      if (scrape.pan) set(scrape.pan.pan, drag.pan, now, .015)
    }
  }
}
