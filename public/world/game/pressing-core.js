import { barEvents, SONG } from './set-time-song.js'

// Sleeve numbers follow the six pickup locations in missions.json. Each one
// previews a different part of the actual arrangement the visitor plays next.
const cuts = [
  { title: 'Roof Rack Bass', bar: 4, parts: ['bass'] },
  { title: 'Stoop Keys', bar: 5, parts: ['clav'] },
  { title: 'Yard Drums', bar: 16, parts: ['kick', 'snare', 'clap'] },
  { title: 'Bowl Scratch', bar: 15, parts: ['scratch', 'hat'] },
  { title: 'Plaza Organ', bar: 24, parts: ['organ'] },
  { title: 'Back Door Brass', bar: 14, parts: ['horns'], from: 1 },
]

export function pressingAt(index) {
  const cut = cuts[index]
  if (!cut || !Number.isInteger(index)) return null
  const start = cut.bar * 4 + (cut.from || 0)
  const events = barEvents(cut.bar)
    .filter(hit => cut.parts.includes(hit.part) && hit.beat >= start && hit.beat < start + 2)
    .map(hit => ({ ...hit, beat: hit.beat - start }))
  return { title: cut.title, track: SONG.title, bpm: SONG.bpm, events }
}
