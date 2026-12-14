"use client"

import { useEffect, useRef, useState, type CSSProperties } from "react"
import { ChevronDown, ChevronUp, Pause, Play, Radio } from "lucide-react"
import { useAudio, type TrackSource } from "../context/AudioContext"
import { useMotionPreference } from "../context/MotionContext"
import { PROGRAMME } from "@/data/on-air"
import { getFocusableElements } from "@/components/ui/WindowShell"
import { GRAIL_STATION, RADIO_STATIONS, stationFor, type RadioStation } from "@/data/radio-stations"
import { useGrail } from "./radio/useGrail"
import { SHOWS, newYorkClock, showHour, upNext, type OnAirMoment } from "@/lib/on-air"
import { clockNow } from "@/lib/radio-clock"
import { Knob, KeyGlyph, PixelCassette, Speaker, VuMeter } from "./radio/Boombox"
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
  room: "Raffi’s room",
}

const tapeFor = (moment: OnAirMoment | null) => RADIO_STATIONS.find((entry) => entry.id === moment?.show.tape)

// Each show has its own spot on the dial, in the order they go on the air.
const FREQUENCIES = [88.3, 92.7, 96.1, 100.9, 105.5]
const DIAL = [88, 92, 96, 100, 104, 108]
const dialAt = (megahertz: number) => ((megahertz - 87.5) / 20.5) * 100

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
    toggleShuffle, cycleRepeatMode, onAir, source, goLive, pauseTrack, volume,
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
    const panel = panelRef.current
    if (!open || !panel) return
    const trigger = document.activeElement instanceof HTMLElement && document.activeElement !== document.body
      ? document.activeElement
      : null
    const close = panel.querySelector<HTMLButtonElement>('[aria-label="Close radio"]')
    close?.focus({ preventScroll: true })
    let restore = true
    const keydown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault()
        event.stopPropagation()
        if (!event.repeat) onOpenChange(false)
        return
      }
      if (event.key !== "Tab") return
      const controls = getFocusableElements(panel)
      const first = controls[0]
      const last = controls[controls.length - 1]
      if (!panel.contains(document.activeElement) || document.activeElement === (event.shiftKey ? first : last)) {
        event.preventDefault()
        ;(event.shiftKey ? last : first)?.focus()
      }
    }
    const pointerdown = (event: PointerEvent) => {
      const target = event.target as Element | null
      if (panel.contains(target) || target?.closest?.("[data-radio-toggle]")) return
      // A click elsewhere should keep its new destination, including Start.
      restore = false
      onOpenChange(false)
    }
    window.addEventListener("keydown", keydown, true)
    window.addEventListener("pointerdown", pointerdown, true)
    return () => {
      window.removeEventListener("keydown", keydown, true)
      window.removeEventListener("pointerdown", pointerdown, true)
      if (!restore) return
      const fallback = document.querySelector<HTMLButtonElement>('button[data-radio-toggle][aria-label="Radio"]')
      ;(trigger?.isConnected ? trigger : fallback)?.focus({ preventScroll: true })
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
      ? `Up next: ${next.track.title} — ${next.track.artist}`
      : `Up next: ${next.show.name} at ${newYorkClock(next.startedAt)}`
    : null

  // The boombox's own read-outs: the dial finds the show on the air, the LCD says what the
  // deck is doing, and the sliders sit where a real one's would.
  const showIndex = moment ? SHOWS.findIndex((show) => show.id === moment.show.id) : -1
  const frequency = showIndex >= 0 ? FREQUENCIES[showIndex % FREQUENCIES.length] : null
  const needle = frequency ? dialAt(frequency) : 2
  const lcdWord = error ? "JAM" : needsTap ? "PRESS ▶" : !currentTrack ? "STBY" : isPlaying && isLoading ? "CUE" : onAir ? "RADIO" : "TAPE"
  const lcdLine = currentTrack && !onAir
    ? `SIDE A  ${time(currentTime)}`
    : frequency ? `FM ${frequency.toFixed(1)}  ${newYorkClock(clockNow())}` : newYorkClock(clockNow())
  const sourceStop = !currentTrack ? "off" : onAir ? "radio" : "tape"
  const pause = () => (isPlaying ? pauseTrack() : play())

  return (
    <>
      {open && (
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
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
            <span className="bbx-handle" aria-hidden="true"><i /></span>
            <button type="button" className="radio-icon-button" aria-label="Close radio" onClick={() => onOpenChange(false)}>
              <ChevronDown size={16} aria-hidden="true" />
            </button>
          </div>

          {/* The boombox: speakers either side, the LCD and dial, the tape in its well. */}
          <div className="bbx" data-live={live} data-held={needsTap}>
            <div className="bbx-face">
              <div className="bbx-side" data-side="left">
                <div className="bbx-sliders" aria-hidden="true">
                  <span className="bbx-slider" data-color="cyan" data-stop={sourceStop}>
                    <i />
                    <b>RADIO</b>
                    <b>TAPE</b>
                    <b>OFF</b>
                  </span>
                  <span className="bbx-slider" data-color="pink" data-stop={onAir && live ? "radio" : "tape"}>
                    <i />
                    <b>FM ST</b>
                    <b>FM</b>
                    <b>AM</b>
                  </span>
                </div>
                <Speaker live={live} />
              </div>
              <div className="bbx-core">
                <div className="bbx-lcd" aria-hidden="true" data-held={needsTap}>
                  <span className="bbx-lcd-word">{lcdWord}</span>
                  <span className="bbx-lcd-line">{lcdLine}</span>
                </div>
                <div className="bbx-dial" aria-hidden="true">
                  <span className="bbx-dial-band">FM</span>
                  <span className="bbx-dial-scale">
                    {DIAL.map((mark) => <span key={mark} style={{ "--at": dialAt(mark) / 100 } as CSSProperties}>{mark}</span>)}
                  </span>
                  <span className="bbx-dial-needle" style={{ "--at": needle / 100 } as CSSProperties} />
                  <span className="bbx-dial-st" data-lit={onAir && live}>ST</span>
                </div>
                <div className="bbx-well">
                  <PixelCassette station={station} progress={progress} spinning={live} named scale={2} />
                  <span className="bbx-plate" aria-hidden="true">TAPE</span>
                </div>
              </div>
              <div className="bbx-side" data-side="right">
                <div className="bbx-knobs" aria-hidden="true">
                  <span><Knob turn={needle / 100} />TUNING</span>
                  <span><Knob turn={volume / 100} />VOLUME</span>
                </div>
                <Speaker live={live} />
              </div>
            </div>

            <div className="bbx-strip">
              <span className="bbx-badge" aria-hidden="true">
                <b>RAF</b>
                <small>STEREO RADIO CASSETTE</small>
              </span>
              <span className="bbx-meters" aria-hidden="true">
                <span><VuMeter live={live} side="left" /><small>LEVEL-L</small></span>
                <span><VuMeter live={live} side="right" /><small>LEVEL-R</small></span>
              </span>
              <span className="bbx-fn" role="group" aria-label="Play order">
                <button type="button" className="bbx-fn-key" onClick={toggleShuffle} disabled={onAir} aria-pressed={shuffle} aria-label={shuffle ? "Shuffle on" : "Shuffle off"}>
                  <small>SHUF</small>
                  <i />
                </button>
                <button type="button" className="bbx-fn-key" onClick={cycleRepeatMode} disabled={onAir} aria-pressed={repeatMode !== "off"} aria-label={`Repeat: ${repeatMode}`}>
                  <small>{repeatMode === "one" ? "REP 1" : "REP"}</small>
                  <i />
                </button>
              </span>
            </div>

            {/* Piano keys. A key stays down while it holds: PLAY while the tape runs, PAUSE while paused. */}
            <div className="bbx-keys" role="group" aria-label="Radio controls">
              <button type="button" className="bbx-key" data-key="live" data-down={tunedIn} disabled={!moment} onClick={() => goLive()} aria-label={tunedIn ? "Live on RAF RADIO" : "Go live on RAF RADIO"}>
                <span className="bbx-key-label">LIVE<KeyGlyph name="rec" /></span>
                <span className="bbx-key-cap" />
              </button>
              <button
                type="button"
                className="bbx-key radio-play"
                data-key="play"
                data-down={live}
                onClick={() => { if (!live) play() }}
                aria-label={currentTrack ? "Play the radio" : moment ? "Tune in to RAF RADIO" : `Play ${station.name}`}
              >
                <span className="bbx-key-label">PLAY<KeyGlyph name="play" /></span>
                <span className="bbx-key-cap" />
              </button>
              <button type="button" className="bbx-key" data-key="rew" onClick={previousTrack} disabled={!canStep} aria-label="Previous track">
                <span className="bbx-key-label">REW<KeyGlyph name="rew" /></span>
                <span className="bbx-key-cap" />
              </button>
              <button type="button" className="bbx-key" data-key="ffwd" onClick={nextTrack} disabled={!canStep} aria-label="Next track">
                <span className="bbx-key-label">FFWD<KeyGlyph name="ffwd" /></span>
                <span className="bbx-key-cap" />
              </button>
              <button type="button" className="bbx-key" data-key="eject" disabled={!currentTrack} onClick={() => { stopTrack(); onOpenChange(false) }} aria-label="Eject">
                <span className="bbx-key-label">STOP/EJ<KeyGlyph name="eject" /></span>
                <span className="bbx-key-cap" />
              </button>
              <button type="button" className="bbx-key" data-key="pause" data-down={Boolean(currentTrack) && !isPlaying} disabled={!currentTrack} onClick={pause} aria-label="Pause the radio">
                <span className="bbx-key-label">PAUSE<KeyGlyph name="pause" /></span>
                <span className="bbx-key-cap" />
              </button>
            </div>
            <p className="bbx-model" aria-hidden="true">RB-718 · BROOKLYN, N.Y.</p>
          </div>

          {/* With nothing loaded, the on-air card below says what to do: no blank title or counter. */}
          {(currentTrack || !moment) && (
            <div className="radio-now">
              <div className="radio-now-title">{currentTrack ? currentTrack.title : station.name}</div>
              <div className="radio-now-artist">{currentTrack ? currentTrack.artist : station.tagline}</div>
              {pickedFrom && <div className="radio-now-pick">Your pick · from {pickedFrom}</div>}
            </div>
          )}

          {currentTrack && (
            <div className="radio-counter" aria-hidden="true">
              <span>{time(currentTime)}</span>
              <span className="radio-progress"><span style={{ width: `${progress * 100}%` }} /></span>
              <span>{time(duration)}</span>
            </div>
          )}
          {onAir && currentTrack && <p className="radio-live-note">Live radio doesn’t skip. Pick a tape to choose your own.</p>}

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
                <PixelCassette station={entry} />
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

        </div>
      )}

      {currentTrack && (
        <div data-radio-tuner="true" data-station={station.id} data-on-air={onAir} data-motion-paused={reducedMotion} className="radio-bar-wrap" style={tint}>
          <span className="bbx-bar-handle" aria-hidden="true" />
          <div className="radio-bar" data-live={live} data-held={needsTap}>
            <button
              type="button"
              data-radio-toggle="true"
              className="radio-bar-tape"
              aria-expanded={open}
              aria-label={open ? "Close radio" : "Open radio"}
              onClick={() => onOpenChange(!open)}
            >
              <PixelCassette station={station} progress={progress} spinning={live} />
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
