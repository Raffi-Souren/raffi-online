"use client"

import { useEffect, useRef, useState, type CSSProperties } from "react"
import { ChevronDown, ChevronUp, Pause, Play, Radio, Repeat, Repeat1, Shuffle, SkipBack, SkipForward } from "lucide-react"
import { useAudio, type TrackSource } from "../context/AudioContext"
import { useMotionPreference } from "../context/MotionContext"
import { PROGRAMME } from "@/data/on-air"
import { GRAIL_STATION, RADIO_STATIONS, stationFor, type RadioStation } from "@/data/radio-stations"
import { useGrail } from "./radio/useGrail"
import { newYorkClock, showHour, upNext, type OnAirMoment } from "@/lib/on-air"
import { clockNow } from "@/lib/radio-clock"
import Cassette from "./radio/Cassette"
import { useListening, useOnAirNow } from "./radio/presence"

interface RadioTunerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

const time = (seconds: number) => {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0:00"
  const minutes = Math.floor(seconds / 60)
  const rest = Math.floor(seconds % 60)
  return minutes >= 60
    ? `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}:${String(rest).padStart(2, "0")}`
    : `${minutes}:${String(rest).padStart(2, "0")}`
}

// Where a pick came from, for "Your pick · from the iPod".
const PICKED_FROM: Record<Exclude<TrackSource, "radio">, string> = {
  tape: "the tape deck",
  ipod: "the iPod",
  crate: "the ? block",
  world: "Raffi World",
  lab: "the Tape Shelf",
  welcome: "welcome.txt",
  lost: "a lost page",
}

const tapeFor = (moment: OnAirMoment | null) => RADIO_STATIONS.find((entry) => entry.id === moment?.show.tape)

function EjectIcon() {
  return (
    <svg width={13} height={13} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 4 21 15H3z" />
      <rect x={3} y={18} width={18} height={3} rx={1} />
    </svg>
  )
}

/** "12 listening", or nothing when the room can't be counted. */
function ListeningCount({ tunedIn, className }: { tunedIn: boolean; className: string }) {
  const listening = useListening()
  if (listening === null) return null
  const text = listening === 0 && !tunedIn ? "Be the first to tune in" : `${listening} listening`
  return (
    <span className={className} data-radio-listening={listening}>
      <span aria-hidden="true" className="radio-listening-dot" />
      {text}
    </span>
  )
}

/**
 * One radio for the whole desktop. RAF RADIO is the station: one broadcast on
 * the New York clock, so everyone tuned in hears the same second. The deck
 * also takes picks (its three tapes, the iPod, the ? block, the World), and a
 * pick takes it off the air until "Back to live". A slim deck sits at the
 * bottom while something plays; the full deck opens from it or the taskbar.
 */
export default function RadioTuner({ open, onOpenChange }: RadioTunerProps) {
  const {
    currentTrack, isPlaying, isLoading, needsTap, error, playlist, currentTime, duration,
    shuffle, repeatMode, togglePlay, playTrack, setPlaylist, stopTrack, nextTrack, previousTrack,
    toggleShuffle, cycleRepeatMode, onAir, source, goLive,
  } = useAudio()
  const { reducedMotion } = useMotionPreference()
  const panelRef = useRef<HTMLDivElement>(null)
  const [idleStation, setIdleStation] = useState<RadioStation>(RADIO_STATIONS[0])
  const moment = useOnAirNow(open || onAir)
  // Pull the grail from Downtown Dig's crate and a gold tape joins the deck.
  const grail = useGrail()
  const tapes = grail ? [...RADIO_STATIONS, GRAIL_STATION] : RADIO_STATIONS
  const live = Boolean(currentTrack && isPlaying && !isLoading && !needsTap && !error)
  const tunedIn = onAir && Boolean(currentTrack) && isPlaying && !needsTap && !error
  // The deck shows the loaded tape; with nothing loaded, the tape that's on the air.
  const station = currentTrack ? stationFor(currentTrack) : tapeFor(moment) ?? idleStation
  const status = error
    ? "Jammed"
    : needsTap
      ? "Press play"
      : currentTrack && isPlaying && isLoading
        ? "Cueing…"
        : live
          ? onAir ? "On air" : "Your pick"
          : currentTrack ? "Paused" : "Stopped"
  const playLabel = isPlaying && !isLoading && !needsTap ? "Pause" : "Play"
  const next = moment ? upNext(moment, PROGRAMME) : null
  const pickedFrom = currentTrack && !onAir && source && source !== "radio" ? PICKED_FROM[source] : null

  useEffect(() => {
    if (!open) return
    const keydown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onOpenChange(false)
    }
    const pointerdown = (event: PointerEvent) => {
      const target = event.target as Element | null
      if (panelRef.current?.contains(target) || target?.closest?.("[data-radio-toggle]")) return
      onOpenChange(false)
    }
    window.addEventListener("keydown", keydown)
    window.addEventListener("pointerdown", pointerdown, true)
    return () => {
      window.removeEventListener("keydown", keydown)
      window.removeEventListener("pointerdown", pointerdown, true)
    }
  }, [open, onOpenChange])

  // A tape is a pick: it plays from the top and takes the deck off the air.
  const tune = (tape: RadioStation) => {
    if (!onAir && currentTrack && stationFor(currentTrack).id === tape.id) {
      if (!isPlaying || error) togglePlay()
      return
    }
    setIdleStation(tape)
    setPlaylist(tape.tracks)
    playTrack(tape.tracks[0], "tape")
  }

  const play = () => {
    if (!currentTrack) {
      if (!goLive()) tune(station)
      return
    }
    if (error) {
      if (onAir && goLive()) return
      return playTrack(currentTrack, source ?? "tape")
    }
    togglePlay()
  }

  const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0
  const canStep = !onAir && playlist.length > 1
  // The tape's stripe colors the lamp, the meter and the counter's bar.
  const tint = { "--tape-stripe": station.look.stripe } as CSSProperties
  const nextLine = next
    ? next.show.id === moment?.show.id
      ? `Next: ${next.track.title}`
      : `Next: ${next.show.name} at ${newYorkClock(next.startedAt)}`
    : null

  return (
    <>
      {open && (
        <div
          ref={panelRef}
          role="dialog"
          aria-label="Radio"
          data-radio-panel="true"
          data-station={station.id}
          data-on-air={onAir}
          data-motion-paused={reducedMotion}
          className="radio-panel"
          style={{ ...tint, bottom: currentTrack ? "calc(104px + env(safe-area-inset-bottom, 0px))" : "calc(48px + env(safe-area-inset-bottom, 0px))" }}
        >
          <div className="radio-panel-head">
            <span className="radio-status" data-live={live} data-on-air={onAir && live}>
              <span aria-hidden="true" className="radio-lamp" />
              {status}
            </span>
            <button type="button" className="radio-icon-button" aria-label="Close radio" onClick={() => onOpenChange(false)}>
              <ChevronDown size={16} aria-hidden="true" />
            </button>
          </div>

          {/* The station: what's on the air right now, for everyone. */}
          {moment && (
            <section className="radio-onair" aria-label="RAF RADIO, on the air" data-tuned-in={tunedIn}>
              <div className="radio-onair-top">
                <span className="radio-onair-sign" data-lit={tunedIn}>On air</span>
                <span className="radio-onair-name">RAF RADIO</span>
                <span className="radio-onair-clock" title="New York time">{newYorkClock(clockNow())} NYC</span>
              </div>
              <div className="radio-onair-show">
                <strong>{moment.show.name}</strong>
                <span>{moment.show.blurb}</span>
              </div>
              {/* Tuned in, the deck below shows the song; otherwise it's what you'd hear. */}
              {!tunedIn && (
                <div className="radio-onair-track" data-radio-on-air-track>
                  <span className="radio-onair-title">{moment.track.title}</span>
                  <span className="radio-onair-artist">{moment.track.artist}</span>
                </div>
              )}
              <div className="radio-onair-foot">
                {tunedIn ? (
                  <span className="radio-onair-here">You’re live</span>
                ) : (
                  <button type="button" className="radio-onair-go" onClick={() => goLive()}>
                    <Radio size={14} aria-hidden="true" />
                    {currentTrack && !onAir ? "Back to live" : "Tune in"}
                  </button>
                )}
                <ListeningCount tunedIn={tunedIn} className="radio-onair-count" />
              </div>
              {nextLine && <p className="radio-onair-next">{nextLine}</p>}
            </section>
          )}

          {/* The loaded tape, behind the deck's window. */}
          <div className="radio-window">
            <Cassette station={station} progress={progress} spinning={live} named />
          </div>

          <div className="radio-now">
            <div className="radio-now-title">{currentTrack ? currentTrack.title : moment ? "Nothing loaded" : station.name}</div>
            <div className="radio-now-artist">
              {currentTrack
                ? currentTrack.artist
                : moment ? "Tune in to RAF RADIO, or pick a tape." : station.tagline}
            </div>
            {pickedFrom && <div className="radio-now-pick">Your pick · from {pickedFrom}</div>}
          </div>

          <div className="radio-counter" aria-hidden="true">
            <span>{time(currentTime)}</span>
            <span className="radio-progress"><span style={{ width: `${progress * 100}%` }} /></span>
            <span>{time(duration)}</span>
          </div>

          <div className="radio-controls" role="group" aria-label="Radio controls">
            <button type="button" className="radio-key" onClick={toggleShuffle} disabled={onAir} aria-pressed={shuffle} aria-label={shuffle ? "Shuffle on" : "Shuffle off"}>
              <Shuffle size={15} aria-hidden="true" />
            </button>
            <button type="button" className="radio-key" onClick={previousTrack} disabled={!canStep} aria-label="Previous track">
              <SkipBack size={15} fill="currentColor" aria-hidden="true" />
            </button>
            <button
              type="button"
              className="radio-key radio-play"
              data-down={live}
              onClick={play}
              aria-label={currentTrack ? `${playLabel} the radio` : moment ? "Tune in to RAF RADIO" : `Play ${station.name}`}
            >
              {isPlaying && !isLoading && !needsTap ? <Pause size={17} fill="currentColor" aria-hidden="true" /> : <Play size={17} fill="currentColor" aria-hidden="true" style={{ marginLeft: 2 }} />}
            </button>
            <button type="button" className="radio-key" onClick={nextTrack} disabled={!canStep} aria-label="Next track">
              <SkipForward size={15} fill="currentColor" aria-hidden="true" />
            </button>
            <button type="button" className="radio-key" onClick={cycleRepeatMode} disabled={onAir} aria-pressed={repeatMode !== "off"} aria-label={`Repeat: ${repeatMode}`}>
              {repeatMode === "one" ? <Repeat1 size={15} aria-hidden="true" /> : <Repeat size={15} aria-hidden="true" />}
            </button>
          </div>
          {onAir && currentTrack && <p className="radio-live-note">Live radio doesn’t skip. Pick a tape to choose your own.</p>}

          <p className="radio-section-label">Pick your own</p>
          <div className="radio-tapes" role="group" aria-label="Stations" data-tapes={tapes.length}>
            {tapes.map((entry) => (
              <button
                key={entry.id}
                type="button"
                aria-pressed={Boolean(currentTrack) && !onAir && station.id === entry.id}
                title={entry.tagline}
                className="radio-tape"
                data-tape={entry.id}
                onClick={() => tune(entry)}
              >
                <Cassette station={entry} width={52} />
                <span className="radio-tape-name">{entry.name}</span>
              </button>
            ))}
          </div>

          {moment && (
            <details className="radio-schedule">
              <summary>Today on RAF RADIO</summary>
              <ol>
                {moment.day.shows.map((slot) => (
                  <li key={slot.show.id} data-now={slot.show.id === moment.show.id}>
                    <span className="radio-schedule-hour">{showHour(slot.show)}</span>
                    <span className="radio-schedule-show">
                      <strong>{slot.show.name}</strong>
                      <span>{slot.show.blurb}</span>
                    </span>
                  </li>
                ))}
              </ol>
              <p>Times are New York time. Each show starts when the last song before it ends.</p>
            </details>
          )}

          {currentTrack && (
            <button type="button" className="radio-off" onClick={() => { stopTrack(); onOpenChange(false) }}>
              <EjectIcon />
              Eject
            </button>
          )}
        </div>
      )}

      {currentTrack && (
        <div data-radio-tuner="true" data-station={station.id} data-on-air={onAir} data-motion-paused={reducedMotion} className="radio-bar-wrap" style={tint}>
          <div className="radio-bar" data-live={live}>
            <button
              type="button"
              data-radio-toggle="true"
              className="radio-bar-tape"
              aria-expanded={open}
              aria-label={open ? "Close radio" : "Open radio"}
              onClick={() => onOpenChange(!open)}
            >
              <Cassette station={station} progress={progress} spinning={live} width={46} />
              {open ? <ChevronDown size={13} aria-hidden="true" /> : <ChevronUp size={13} aria-hidden="true" />}
            </button>
            {/* The text opens the deck too; the tape button is the keyboard way in. */}
            <div data-radio-toggle="true" className="radio-bar-meta" onClick={() => onOpenChange(!open)}>
              <span className="radio-bar-line">
                <span className="radio-bar-station">{onAir ? "RAF RADIO" : station.name}</span>
                <span className="radio-eq" data-live={live} aria-hidden="true"><i /><i /><i /><i /></span>
                <span className="radio-bar-status" data-on-air={onAir && live}>{onAir && live ? "Live" : status}</span>
                {onAir && <ListeningCount tunedIn={tunedIn} className="radio-bar-count" />}
              </span>
              <span className="radio-bar-line">
                <span className="radio-bar-title">{currentTrack.title}</span>
                <span className="radio-bar-artist">{currentTrack.artist}</span>
              </span>
            </div>
            <div role="group" aria-label="Playback controls" className="radio-bar-controls">
              <button type="button" className="radio-key radio-bar-play" data-down={live} onClick={play} aria-label={playLabel}>
                {isPlaying && !isLoading && !needsTap ? <Pause size={16} fill="currentColor" aria-hidden="true" /> : <Play size={16} fill="currentColor" aria-hidden="true" style={{ marginLeft: 2 }} />}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
