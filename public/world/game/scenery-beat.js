import { audioBeat, setHostMusicPlaying } from '../engine/audio.js'
import { hostPlaysStation } from '../engine/audio-core.js'
import { data, state } from '../engine/state.js'

let tapePlaying = false

/** Called after the parent and origin check. Older hosts report only music ownership. */
export function receiveHostAudio(message) {
  if (message?.type !== 'raffi-world:host-audio' || Array.isArray(message) || typeof message.playing !== 'boolean') return false
  const hasTape = Object.hasOwn(message, 'tapePlaying')
  if (Object.keys(message).length !== (hasTape ? 3 : 2) || (hasTape && typeof message.tapePlaying !== 'boolean')) return false
  setHostMusicPlaying(message.playing)
  tapePlaying = message.playing && message.tapePlaying === true
  return true
}

/** Hosted tapes supply playback status only. Draw to the city's clock, without changing audio or simulation. */
export function sceneryBeat() {
  const beat = audioBeat()
  const radio = state.radio
  if (beat != null || !tapePlaying || !radio.on || radio.blackout) return beat
  const station = data.radio.stations[radio.stationIndex]
  if (!hostPlaysStation(station, { hosted: window.parent !== window, storyPlayingMusic: state.storyPlayingMusic })) return null
  return radio.bar * 4 + radio.beat + radio.beatPhase
}
