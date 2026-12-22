/**
 * The voices of other people's cars: two sirens that swell and bend as they
 * come past, an engine and tyres for whoever is nearest, and metal dragged
 * along a wall. All of them exist from the start and only change level, so a
 * chase never has to build anything (engine/audio.js owns the context).
 */
import { data } from './state.js'
import { placeSound, scrapeSound, sirenPitch, tireSqueal, vehicleMotorSignature } from './audio-core.js'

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
  const hiss = (to) => {
    const source = context.createBufferSource()
    source.buffer = noise
    source.loop = true
    source.connect(to)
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
  hiss(tyreFilter)
  const scrape = gain(output)
  const scrapeFilter = tone('bandpass', 1200, 2.2, scrape)
  hiss(scrapeFilter)
  const set = (param, value, now, ease) => param.setTargetAtTime(value, now, ease)
  const last = new Map()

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
      const before = last.get(source.id)
      const dt = before ? time - before.time : 0
      const closing = dt > 0 && dt < .2 ? Math.max(-45, Math.min(45, (before.d - source.d) / dt)) : 0
      const bend = (before?.bend ?? 1) * .85 + .15 / (1 - closing / SOUND)
      last.set(source.id, { d: source.d, time, bend })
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
      const slide = tireSqueal(data.vehicles?.player?.tireSqueal, other.slip)
      if (slide.gain * place.gain > most) { most = slide.gain * place.gain; loudest = { slide, place } }
    }
    set(car.level.gain, nearest ? .055 * nearest.place.gain * level : 0, now, .08)
    if (nearest) {
      const profile = data.vehicles?.archetypes[nearest.other.archetypeId]?.sound
      const voice = vehicleMotorSignature(profile, nearest.other.speed, nearest.other.pedal ?? .7)
      set(motor.frequency, voice.hz, now, .05)
      set(motorFilter.frequency, voice.cutoff * 1.4 * nearest.place.bright, now, .06)
      if (car.pan) set(car.pan.pan, nearest.place.pan, now, .08)
    }
    set(tyres.level.gain, most * .9 * level, now, .05)
    if (loudest) {
      set(tyreFilter.frequency, loudest.slide.hz * .86, now, .05)
      if (tyres.pan) set(tyres.pan.pan, loudest.place.pan, now, .08)
    }
    const drag = scrapeSound(vehicle)
    set(scrape.gain, drag.gain * level, now, .03)
    set(scrapeFilter.frequency, drag.hz, now, .05)
  }
}
