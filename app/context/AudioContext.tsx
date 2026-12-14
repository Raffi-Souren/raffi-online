"use client"

import { createContext, useContext, useState, useCallback, useEffect, useRef, type ReactNode } from "react"
import { type Track, getRandomTrackIndex } from "@/data/audio-library"
import { PROGRAMME } from "@/data/on-air"
import { resolveTrackEnd, type RepeatMode } from "@/lib/audio-engine"
import { onAirAt } from "@/lib/on-air"
import { clockNow } from "@/lib/radio-clock"

export type { Track }
export type { RepeatMode }

/** Where a pick came from. "radio" is the live broadcast. */
export type TrackSource = "radio" | "tape" | "ipod" | "crate" | "world" | "lab" | "welcome" | "room" | "lost"

/**
 * The hidden player, as seen from a tap. Safari and iOS only let audio start inside the
 * user's own gesture, so play controls call `startInGesture` synchronously instead of
 * waiting for React effects or a network round trip.
 */
export interface AudioEngine {
  /** Hold a loaded pick under the needle. The returned release seeks before resuming. */
  holdPick: (url: string) => ((seconds: number) => void) | undefined
  /** Starts `url` now if it is already loaded in the player. Returns false otherwise. */
  startInGesture: (url: string) => boolean
  /** True when the player itself failed and a retry needs a fresh one. */
  needsRebuild: () => boolean
  /** Loads `url` quietly so a later tap can start it at once. Never interrupts a selected track. */
  warm: (url: string) => void
}

interface AudioContextType {
  holdPick: () => ((seconds: number) => void) | undefined
  /** True while the radio is tuned to the live broadcast rather than a pick. */
  onAir: boolean
  /** Where the current track came from; "radio" on the air. */
  source: TrackSource | null
  /** When the live track started on the air, so the player can join it at the right second. */
  liveStart: { url: string; startedAt: number } | null
  /** Tunes in to RAF RADIO at this moment of the broadcast. False when nothing can go on the air. */
  goLive: () => boolean
  isPlaying: boolean
  currentTrack: Track | null
  playlist: Track[]
  duration: number
  currentTime: number
  isLoading: boolean
  /** The stream is loaded but the browser held playback until the next tap (Safari, iOS). */
  needsTap: boolean
  error: string | null
  shuffle: boolean
  repeatMode: RepeatMode
  volume: number
  setVolume: (volume: number) => void
  seekTo: (seconds: number) => void
  seekRequest: { trackId: string; seconds: number; token: number } | null
  /**
   * Increments every time the current track should restart from 0. The player
   * engine watches this and issues an explicit seek — a state toggle alone is
   * not enough to make the SoundCloud widget rewind.
   */
  replayToken: number
  retryToken: number
  /** Plays a pick, which takes the radio off the air until `goLive`. */
  playTrack: (track: Track, from?: TrackSource) => void
  /** After a jam: rejoins the broadcast on the air, or starts the pick again from where it came. */
  retryTrack: () => void
  pauseTrack: () => void
  resumeTrack: () => void
  togglePlay: () => void
  stopTrack: () => void
  nextTrack: () => void
  previousTrack: () => void
  /** Advance when a track finishes playing (honors repeat mode). */
  handleTrackEnd: () => void
  setPlaylist: (tracks: Track[]) => void
  setDuration: (duration: number) => void
  setCurrentTime: (time: number) => void
  setLoading: (loading: boolean) => void
  setNeedsTap: (needsTap: boolean) => void
  setError: (error: string | null) => void
  clearError: () => void
  /** The player registers itself here so taps can start audio in the same gesture. */
  registerEngine: (engine: AudioEngine | null) => void
  warmTrack: (url: string) => void
  toggleShuffle: () => void
  cycleRepeatMode: () => void
}

const AudioContext = createContext<AudioContextType | undefined>(undefined)

export function AudioProvider({ children }: { children: ReactNode }) {
  const [isPlaying, setIsPlaying] = useState(false)
  const [currentTrack, setCurrentTrack] = useState<Track | null>(null)
  const [playlist, setPlaylist] = useState<Track[]>([])
  const [duration, setDuration] = useState(0)
  const [currentTime, setCurrentTime] = useState(0)
  const [isLoading, setIsLoading] = useState(false)
  const [needsTap, setNeedsTap] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [shuffle, setShuffle] = useState(false)
  // Default "all" preserves the original wrap-around behavior.
  const [repeatMode, setRepeatMode] = useState<RepeatMode>("all")
  const [replayToken, setReplayToken] = useState(0)
  const [retryToken, setRetryToken] = useState(0)
  const [volume, updateVolume] = useState(80)
  const [seekRequest, setSeekRequest] = useState<AudioContextType["seekRequest"]>(null)
  const [onAir, setOnAir] = useState(false)
  const [source, setSource] = useState<TrackSource | null>(null)
  const [liveStart, setLiveStart] = useState<AudioContextType["liveStart"]>(null)
  // When the live track leaves the air, so the next one is always the one after it.
  const liveEndsRef = useRef(0)
  const engineRef = useRef<AudioEngine | null>(null)

  const warmTrack = useCallback((url: string) => engineRef.current?.warm(url), [])
  const registerEngine = useCallback((engine: AudioEngine | null) => {
    engineRef.current = engine
  }, [])

  const holdPick = () => {
    if (!currentTrack || onAir || !isPlaying || isLoading || error || needsTap || !duration) return
    return engineRef.current?.holdPick(currentTrack.url)
  }

  // After a failure, rebuild the player only if it broke; a stream that merely stalled
  // (or was blocked until a tap) just needs this tap to start.
  const recoverFromError = useCallback(() => {
    if (!error) return
    setIsLoading(true)
    if (!engineRef.current || engineRef.current.needsRebuild()) setRetryToken((token) => token + 1)
  }, [error])

  const setVolume = useCallback((value: number) => {
    if (Number.isFinite(value)) updateVolume(Math.max(0, Math.min(100, value)))
  }, [])

  const seekTo = useCallback(
    (seconds: number) => {
      if (!currentTrack || duration <= 0 || !Number.isFinite(seconds)) return
      const position = Math.max(0, Math.min(duration, seconds))
      setCurrentTime(position)
      setSeekRequest((previous) => ({ trackId: currentTrack.id, seconds: position, token: (previous?.token ?? 0) + 1 }))
    },
    [currentTrack, duration],
  )

  const clearError = useCallback(() => {
    setError(null)
  }, [])

  const toggleShuffle = useCallback(() => {
    setShuffle((prev) => !prev)
  }, [])

  const cycleRepeatMode = useCallback(() => {
    setRepeatMode((prev) => (prev === "off" ? "all" : prev === "all" ? "one" : "off"))
  }, [])

  const startTrack = useCallback(
    (track: Track) => {
      recoverFromError()
      setError(null)
      setNeedsTap(false)

      // If it's the same track, just resume
      if (currentTrack?.id === track.id) {
        setIsPlaying(true)
        engineRef.current?.startInGesture(track.url)
        return
      }

      // For a new track, set loading state
      setIsLoading(true)
      setCurrentTrack(track)
      setIsPlaying(true)
      setCurrentTime(0)
      setDuration(0)
      setSeekRequest(null)
      // Starts at once when the player already holds this stream (it warms the first mix).
      engineRef.current?.startInGesture(track.url)
    },
    [currentTrack, recoverFromError],
  )

  const playTrack = useCallback(
    (track: Track, from?: TrackSource) => {
      setOnAir(false)
      setLiveStart(null)
      setSource(from ?? null)
      startTrack(track)
    },
    [startTrack],
  )

  // Joins the broadcast at `at`: the track on the air then, from that second.
  const tuneIn = useCallback(
    (at: number) => {
      const moment = onAirAt(at, PROGRAMME)
      if (!moment) return false
      liveEndsRef.current = moment.endsAt
      setOnAir(true)
      setSource("radio")
      setPlaylist([moment.track])
      setLiveStart({ url: moment.track.url, startedAt: moment.startedAt })
      startTrack(moment.track)
      return true
    },
    [startTrack],
  )

  const goLive = useCallback(() => tuneIn(clockNow()), [tuneIn])

  const retryTrack = useCallback(() => {
    if (onAir && goLive()) return
    if (currentTrack) startTrack(currentTrack)
  }, [onAir, goLive, currentTrack, startTrack])

  const pauseTrack = useCallback(() => {
    setIsPlaying(false)
    setNeedsTap(false)
  }, [])

  const resumeTrack = useCallback(() => {
    // Live radio doesn't wait for you: coming back means rejoining the broadcast.
    if (onAir && goLive()) return
    if (currentTrack) {
      recoverFromError()
      setError(null)
      setNeedsTap(false)
      setIsPlaying(true)
      engineRef.current?.startInGesture(currentTrack.url)
    }
  }, [currentTrack, recoverFromError, onAir, goLive])

  const togglePlay = useCallback(() => {
    // A press while the stream is still starting, or held for a tap, means "start", not
    // "pause": when a browser blocked the start, this tap is the gesture it was waiting for.
    if (isPlaying && (isLoading || needsTap) && currentTrack) {
      if (engineRef.current?.startInGesture(currentTrack.url)) setNeedsTap(false)
      return
    }
    if (isPlaying) pauseTrack()
    else resumeTrack()
  }, [isPlaying, isLoading, needsTap, currentTrack, pauseTrack, resumeTrack])

  // Held for a tap (Safari and iOS hold a song that no tap started, such as the next one
  // on the radio): any tap or key on the page is that tap, not only the deck's own button.
  useEffect(() => {
    const url = currentTrack?.url
    if (!isPlaying || !needsTap || !url) return
    const types = ["pointerup", "touchend", "click", "keydown"] as const
    const start = (event: Event) => {
      if (event instanceof KeyboardEvent && (event.metaKey || event.ctrlKey || event.altKey || event.key === "Escape" || event.key === "Tab")) return
      if (engineRef.current?.startInGesture(url)) setNeedsTap(false)
    }
    for (const type of types) window.addEventListener(type, start, { capture: true, passive: true })
    return () => {
      for (const type of types) window.removeEventListener(type, start, { capture: true })
    }
  }, [isPlaying, needsTap, currentTrack?.url])

  const stopTrack = useCallback(() => {
    setOnAir(false)
    setSource(null)
    setLiveStart(null)
    setIsPlaying(false)
    setCurrentTrack(null)
    setIsLoading(false)
    setNeedsTap(false)
    setError(null)
    setCurrentTime(0)
    setDuration(0)
    setSeekRequest(null)
  }, [])

  const requestReplay = useCallback(() => {
    setCurrentTime(0)
    setIsPlaying(true)
    setReplayToken((token) => token + 1)
  }, [])

  // Stepping through a pick's playlist keeps it a pick from the same place.
  const nextTrack = useCallback(() => {
    // Nobody skips on live radio.
    if (onAir || !currentTrack || playlist.length === 0) return
    if (playlist.length === 1 && playlist[0].id === currentTrack.id) return requestReplay()

    const currentIndex = playlist.findIndex((track) => track.id === currentTrack.id)

    if (shuffle) {
      const randomIndex = getRandomTrackIndex(playlist.length, currentIndex)
      startTrack(playlist[randomIndex])
      return
    }

    const nextIndex = (currentIndex + 1) % playlist.length
    startTrack(playlist[nextIndex])
  }, [currentTrack, playlist, startTrack, shuffle, requestReplay, onAir])

  const previousTrack = useCallback(() => {
    if (onAir || !currentTrack || playlist.length === 0) return
    if (currentTime > 3 || (playlist.length === 1 && playlist[0].id === currentTrack.id)) return requestReplay()

    const currentIndex = playlist.findIndex((track) => track.id === currentTrack.id)

    if (shuffle) {
      const randomIndex = getRandomTrackIndex(playlist.length, currentIndex)
      startTrack(playlist[randomIndex])
      return
    }

    const prevIndex = currentIndex < 0 ? playlist.length - 1 : (currentIndex - 1 + playlist.length) % playlist.length
    startTrack(playlist[prevIndex])
  }, [currentTrack, playlist, startTrack, shuffle, requestReplay, currentTime, onAir])

  // Called by the player engine when a track naturally finishes.
  const handleTrackEnd = useCallback(() => {
    if (!currentTrack) return
    // On the air, the broadcast goes on to whatever follows this track.
    if (onAir) {
      if (!tuneIn(Math.max(clockNow(), liveEndsRef.current + 1))) setIsPlaying(false)
      return
    }

    const currentIndex = playlist.findIndex((track) => track.id === currentTrack.id)
    const action = resolveTrackEnd({
      currentIndex,
      playlistLength: playlist.length,
      shuffle,
      repeatMode,
    })

    if (action.type === "stop") {
      setIsPlaying(false)
      return
    }

    if (action.type === "replay") {
      requestReplay()
      return
    }

    const nextTrackToPlay = playlist[action.index]

    // Landing back on the current track means "start it over" — startTrack would
    // see the same id and no-op, leaving playback dead.
    if (!nextTrackToPlay || nextTrackToPlay.id === currentTrack.id) {
      requestReplay()
      return
    }

    startTrack(nextTrackToPlay)
  }, [currentTrack, playlist, startTrack, shuffle, repeatMode, requestReplay, onAir, tuneIn])

  // A held song never finishes, so the deck would sit on it after it left the air. Keep
  // the song that is on the air now loaded (when its slot ends, and on coming back to the
  // page), so the tap starts the broadcast where it is, not a song that has gone by.
  useEffect(() => {
    if (!onAir || !isPlaying || !needsTap) return
    const follow = () => {
      if (clockNow() > liveEndsRef.current) tuneIn(clockNow())
    }
    const timer = window.setTimeout(follow, Math.max(1_000, liveEndsRef.current - clockNow() + 1_000))
    document.addEventListener("visibilitychange", follow)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener("visibilitychange", follow)
    }
  }, [onAir, isPlaying, needsTap, tuneIn])

  return (
    <AudioContext.Provider
      value={{
        holdPick,
        onAir,
        source,
        liveStart,
        goLive,
        retryTrack,
        isPlaying,
        currentTrack,
        playlist,
        duration,
        currentTime,
        isLoading,
        needsTap,
        error,
        shuffle,
        repeatMode,
        volume,
        setVolume,
        seekTo,
        seekRequest,
        replayToken,
        retryToken,
        playTrack,
        pauseTrack,
        resumeTrack,
        togglePlay,
        stopTrack,
        nextTrack,
        previousTrack,
        handleTrackEnd,
        setPlaylist,
        setDuration,
        setCurrentTime,
        setLoading: setIsLoading,
        setNeedsTap,
        setError,
        clearError,
        toggleShuffle,
        cycleRepeatMode,
        registerEngine,
        warmTrack,
      }}
    >
      {children}
    </AudioContext.Provider>
  )
}

export function useAudio() {
  const context = useContext(AudioContext)
  if (context === undefined) {
    throw new Error("useAudio must be used within an AudioProvider")
  }
  return context
}
