/**
 * RAFFI WORLD — a loop you can change while it plays: which hits fall where,
 * and where the beat is. Pure, so the audio engine and the tests agree.
 */

/** Every hit of a looped part from song beat `from` up to, not including, `to`: { event, beat }. */
export function loopHits(events, beats, from, to) {
  const hits = []
  if (!events?.length || !(beats > 0) || !(to > from)) return hits
  for (let turn = Math.floor(from / beats); turn * beats < to; turn++) {
    for (const event of events) {
      const beat = turn * beats + event.beat
      if (beat >= from && beat < to) hits.push({ event, beat })
    }
  }
  return hits.sort((a, b) => a.beat - b.beat)
}

/**
 * Seconds since the downbeat, kept through sound starting or stopping.
 * `heard` is the audio clock as the listener hears it, or null with no sound;
 * `own` is the page's clock, which carries the beat when there is none.
 */
export function createTransport(own, heard = null) {
  let audio = heard !== null
  let origin = heard ?? own
  let last = 0
  return {
    get audio() { return audio },
    get origin() { return origin },
    seconds(own, heard = null) {
      const now = heard ?? own
      if ((heard !== null) !== audio) {
        // Same place in the song, counted on the other clock from here on.
        audio = heard !== null
        origin = now - last
      }
      last = now - origin
      return last
    },
  }
}
