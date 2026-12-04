"use client"

import { useEffect, useRef, useState } from "react"
import { ChevronDown, ChevronUp, Pause, Play, Power, Repeat, Repeat1, Shuffle, SkipBack, SkipForward } from "lucide-react"
import { useAudio } from "../context/AudioContext"
import { useMotionPreference } from "../context/MotionContext"
import { RADIO_STATIONS, dialPosition, stationFor, type RadioStation } from "@/data/radio-stations"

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

const TICKS = [88, 92, 96, 100, 104, 108]

/**
 * One radio for the whole desktop: a slim bar while something is on, and a
 * tuner that opens from it (or the taskbar's radio button) with the stations,
 * the dial and the controls. Every player on the site feeds the same one.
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
  const status = error ? "Off air" : needsTap ? "Tap play" : currentTrack && isPlaying && isLoading ? "Tuning in…" : live ? "On air" : currentTrack ? "Paused" : "Off"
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

  return (
    <>
      {open && (
        <div
          ref={panelRef}
          role="dialog"
          aria-label="Radio"
          data-radio-panel="true"
          data-motion-paused={reducedMotion}
          className="radio-panel"
          style={{ bottom: currentTrack ? "calc(104px + env(safe-area-inset-bottom, 0px))" : "calc(48px + env(safe-area-inset-bottom, 0px))" }}
        >
          <div className="radio-panel-head">
            <span className="radio-onair" data-live={live}>
              <span aria-hidden="true" className="radio-onair-dot" />
              {status}
            </span>
            <button type="button" className="radio-icon-button" aria-label="Close radio" onClick={() => onOpenChange(false)}>
              <ChevronDown size={16} aria-hidden="true" />
            </button>
          </div>

          <div className="radio-stations" role="group" aria-label="Stations">
            {RADIO_STATIONS.map((entry) => (
              <button
                key={entry.id}
                type="button"
                aria-pressed={station.id === entry.id}
                className="radio-station"
                onClick={() => tune(entry)}
              >
                <span className="radio-station-name">{entry.name}</span>
                <span className="radio-station-freq">{entry.frequency}</span>
              </button>
            ))}
          </div>

          <div className="radio-dial" aria-hidden="true">
            <div className="radio-dial-scale" />
            {TICKS.map((tick) => (
              <span key={tick} className="radio-dial-number" style={{ left: `${dialPosition(String(tick)) * 100}%` }}>{tick}</span>
            ))}
            <span className="radio-needle" style={{ left: `${dialPosition(station.frequency) * 100}%` }} />
          </div>

          <div className="radio-now">
            <div className="radio-now-title">{currentTrack ? currentTrack.title : station.name}</div>
            <div className="radio-now-artist">{currentTrack ? currentTrack.artist : station.tagline}</div>
          </div>

          <div className="radio-progress" aria-hidden="true">
            <span style={{ width: `${progress * 100}%` }} />
          </div>
          <div className="radio-times" aria-hidden="true">
            <span>{time(currentTime)}</span>
            <span>{station.frequency} FM</span>
            <span>{time(duration)}</span>
          </div>

          <div className="radio-controls" role="group" aria-label="Radio controls">
            <button type="button" className="radio-icon-button" onClick={toggleShuffle} aria-pressed={shuffle} aria-label={shuffle ? "Shuffle on" : "Shuffle off"} style={{ opacity: shuffle ? 1 : 0.5 }}>
              <Shuffle size={17} aria-hidden="true" />
            </button>
            <button type="button" className="radio-icon-button" onClick={previousTrack} disabled={!hasPlaylist} aria-label="Previous track">
              <SkipBack size={18} fill="currentColor" aria-hidden="true" />
            </button>
            <button type="button" className="radio-play" onClick={play} aria-label={currentTrack ? `${playLabel} the radio` : `Play ${station.name}`}>
              {isPlaying && !isLoading ? <Pause size={20} fill="currentColor" aria-hidden="true" /> : <Play size={20} fill="currentColor" aria-hidden="true" style={{ marginLeft: 2 }} />}
            </button>
            <button type="button" className="radio-icon-button" onClick={nextTrack} disabled={!hasPlaylist} aria-label="Next track">
              <SkipForward size={18} fill="currentColor" aria-hidden="true" />
            </button>
            <button type="button" className="radio-icon-button" onClick={cycleRepeatMode} aria-label={`Repeat: ${repeatMode}`} style={{ opacity: repeatMode === "off" ? 0.5 : 1 }}>
              {repeatMode === "one" ? <Repeat1 size={17} aria-hidden="true" /> : <Repeat size={17} aria-hidden="true" />}
            </button>
          </div>

          {currentTrack && (
            <button type="button" className="radio-off" onClick={() => { stopTrack(); onOpenChange(false) }}>
              <Power size={13} aria-hidden="true" />
              Turn off
            </button>
          )}
        </div>
      )}

      {currentTrack && (
        <div data-radio-tuner="true" data-motion-paused={reducedMotion} className="radio-bar-wrap">
          <div className="radio-bar" data-live={live}>
            <button
              type="button"
              data-radio-toggle="true"
              className="radio-bar-tuner"
              aria-expanded={open}
              aria-label={open ? "Close radio" : "Open radio"}
              onClick={() => onOpenChange(!open)}
            >
              <span className="radio-knob" aria-hidden="true" />
              <span className="radio-bar-freq">{station.frequency}</span>
              <span className="radio-bar-fm">FM</span>
              {open ? <ChevronDown size={13} aria-hidden="true" /> : <ChevronUp size={13} aria-hidden="true" />}
            </button>
            {/* The text opens the tuner too; the knob button is the keyboard way in. */}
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
              <button type="button" className="radio-bar-play" onClick={play} aria-label={playLabel}>
                {isPlaying && !isLoading ? <Pause size={17} fill="currentColor" aria-hidden="true" /> : <Play size={17} fill="currentColor" aria-hidden="true" style={{ marginLeft: 2 }} />}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
