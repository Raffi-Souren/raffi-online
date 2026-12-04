"use client"

import { useEffect, useRef, useState, type CSSProperties } from "react"
import { ChevronDown, ChevronUp, Pause, Play, Repeat, Repeat1, Shuffle, SkipBack, SkipForward } from "lucide-react"
import { useAudio } from "../context/AudioContext"
import { useMotionPreference } from "../context/MotionContext"
import { RADIO_STATIONS, stationFor, type RadioStation } from "@/data/radio-stations"
import Cassette from "./radio/Cassette"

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

function EjectIcon() {
  return (
    <svg width={13} height={13} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 4 21 15H3z" />
      <rect x={3} y={18} width={18} height={3} rx={1} />
    </svg>
  )
}

/**
 * One radio for the whole desktop: a tape deck with three tapes. A slim deck
 * sits at the bottom while something plays, and the full deck opens from it
 * (or the taskbar's radio button) with the tapes and the transport keys.
 * Every player on the site feeds the same one.
 */
export default function RadioTuner({ open, onOpenChange }: RadioTunerProps) {
  const {
    currentTrack, isPlaying, isLoading, needsTap, error, playlist, currentTime, duration,
    shuffle, repeatMode, togglePlay, playTrack, setPlaylist, stopTrack, nextTrack, previousTrack,
    toggleShuffle, cycleRepeatMode,
  } = useAudio()
  const { reducedMotion } = useMotionPreference()
  const panelRef = useRef<HTMLDivElement>(null)
  const [idleStation, setIdleStation] = useState<RadioStation>(RADIO_STATIONS[0])
  const station = currentTrack ? stationFor(currentTrack) : idleStation
  const live = Boolean(currentTrack && isPlaying && !isLoading && !needsTap && !error)
  const status = error ? "Jammed" : needsTap ? "Press play" : currentTrack && isPlaying && isLoading ? "Cueing…" : live ? "Playing" : currentTrack ? "Paused" : "Stopped"
  const playLabel = isPlaying && !isLoading ? "Pause" : "Play"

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

  const tune = (next: RadioStation) => {
    if (currentTrack && stationFor(currentTrack).id === next.id) {
      if (!isPlaying || error) togglePlay()
      return
    }
    setIdleStation(next)
    setPlaylist(next.tracks)
    playTrack(next.tracks[0])
  }

  const play = () => {
    if (!currentTrack) return tune(station)
    if (error) return playTrack(currentTrack)
    togglePlay()
  }

  const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0
  const hasPlaylist = playlist.length > 1
  // The tape's stripe colors the lamp, the meter and the counter's bar.
  const tint = { "--tape-stripe": station.look.stripe } as CSSProperties

  return (
    <>
      {open && (
        <div
          ref={panelRef}
          role="dialog"
          aria-label="Radio"
          data-radio-panel="true"
          data-station={station.id}
          data-motion-paused={reducedMotion}
          className="radio-panel"
          style={{ ...tint, bottom: currentTrack ? "calc(104px + env(safe-area-inset-bottom, 0px))" : "calc(48px + env(safe-area-inset-bottom, 0px))" }}
        >
          <div className="radio-panel-head">
            <span className="radio-status" data-live={live}>
              <span aria-hidden="true" className="radio-lamp" />
              {status}
            </span>
            <button type="button" className="radio-icon-button" aria-label="Close radio" onClick={() => onOpenChange(false)}>
              <ChevronDown size={16} aria-hidden="true" />
            </button>
          </div>

          {/* The loaded tape, behind the deck's window. */}
          <div className="radio-window">
            <Cassette station={station} progress={progress} spinning={live} named />
          </div>

          <div className="radio-now">
            <div className="radio-now-title">{currentTrack ? currentTrack.title : station.name}</div>
            <div className="radio-now-artist">{currentTrack ? currentTrack.artist : station.tagline}</div>
          </div>

          <div className="radio-counter" aria-hidden="true">
            <span>{time(currentTime)}</span>
            <span className="radio-progress"><span style={{ width: `${progress * 100}%` }} /></span>
            <span>{time(duration)}</span>
          </div>

          <div className="radio-controls" role="group" aria-label="Radio controls">
            <button type="button" className="radio-key" onClick={toggleShuffle} aria-pressed={shuffle} aria-label={shuffle ? "Shuffle on" : "Shuffle off"}>
              <Shuffle size={15} aria-hidden="true" />
            </button>
            <button type="button" className="radio-key" onClick={previousTrack} disabled={!hasPlaylist} aria-label="Previous track">
              <SkipBack size={15} fill="currentColor" aria-hidden="true" />
            </button>
            <button type="button" className="radio-key radio-play" data-down={live} onClick={play} aria-label={currentTrack ? `${playLabel} the radio` : `Play ${station.name}`}>
              {isPlaying && !isLoading ? <Pause size={17} fill="currentColor" aria-hidden="true" /> : <Play size={17} fill="currentColor" aria-hidden="true" style={{ marginLeft: 2 }} />}
            </button>
            <button type="button" className="radio-key" onClick={nextTrack} disabled={!hasPlaylist} aria-label="Next track">
              <SkipForward size={15} fill="currentColor" aria-hidden="true" />
            </button>
            <button type="button" className="radio-key" onClick={cycleRepeatMode} aria-pressed={repeatMode !== "off"} aria-label={`Repeat: ${repeatMode}`}>
              {repeatMode === "one" ? <Repeat1 size={15} aria-hidden="true" /> : <Repeat size={15} aria-hidden="true" />}
            </button>
          </div>

          <div className="radio-tapes" role="group" aria-label="Stations">
            {RADIO_STATIONS.map((entry) => (
              <button
                key={entry.id}
                type="button"
                aria-pressed={station.id === entry.id}
                title={entry.tagline}
                className="radio-tape"
                onClick={() => tune(entry)}
              >
                <Cassette station={entry} width={52} />
                <span className="radio-tape-name">{entry.name}</span>
              </button>
            ))}
          </div>

          {currentTrack && (
            <button type="button" className="radio-off" onClick={() => { stopTrack(); onOpenChange(false) }}>
              <EjectIcon />
              Eject
            </button>
          )}
        </div>
      )}

      {currentTrack && (
        <div data-radio-tuner="true" data-station={station.id} data-motion-paused={reducedMotion} className="radio-bar-wrap" style={tint}>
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
                <span className="radio-bar-station">{station.name}</span>
                <span className="radio-eq" data-live={live} aria-hidden="true"><i /><i /><i /><i /></span>
                <span className="radio-bar-status">{status}</span>
              </span>
              <span className="radio-bar-line">
                <span className="radio-bar-title">{currentTrack.title}</span>
                <span className="radio-bar-artist">{currentTrack.artist}</span>
              </span>
            </div>
            <div role="group" aria-label="Playback controls" className="radio-bar-controls">
              <button type="button" className="radio-key radio-bar-play" data-down={live} onClick={play} aria-label={playLabel}>
                {isPlaying && !isLoading ? <Pause size={16} fill="currentColor" aria-hidden="true" /> : <Play size={16} fill="currentColor" aria-hidden="true" style={{ marginLeft: 2 }} />}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
