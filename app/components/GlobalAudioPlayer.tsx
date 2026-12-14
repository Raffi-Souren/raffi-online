"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { BADCOMPANY_MIXES } from "@/data/audio-library"
import { PROGRAMME } from "@/data/on-air"
import { STILL, trackMotion, type StreamMotion } from "@/lib/audio-engine"
import { onAirAt } from "@/lib/on-air"
import { clockNow } from "@/lib/radio-clock"
import { useAudio } from "../context/AudioContext"

// "Tune in" starts whatever is on the air, so that is the stream worth warming
// up; the first mix stands in when nothing can go on the air.
const FALLBACK_WARM_URL = BADCOMPANY_MIXES[0]?.url
const warmUrl = () => onAirAt(clockNow(), PROGRAMME)?.track.url ?? FALLBACK_WARM_URL

// Visitors who asked to save data only load audio when they press play.
const savingData = () => {
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection
  return Boolean(connection?.saveData || /2g$/.test(connection?.effectiveType ?? ""))
}

interface SoundCloudProgress {
  currentPosition?: number
}

interface SoundCloudWidget {
  bind: (event: string, listener: (data: SoundCloudProgress) => void) => void
  unbind: (event: string) => void
  play: () => void
  pause: () => void
  seekTo: (milliseconds: number) => void
  setVolume: (volume: number) => void
  getDuration: (callback: (milliseconds: number) => void) => void
  load: (url: string, options: { auto_play: boolean; show_artwork: boolean; callback: () => void }) => void
}

interface SoundCloudApi {
  Widget: ((iframe: HTMLIFrameElement) => SoundCloudWidget) & {
    Events: Record<"READY" | "PLAY_PROGRESS" | "PLAY" | "FINISH" | "ERROR", string>
  }
}

function soundCloudApi() {
  return (window as Window & { SC?: SoundCloudApi }).SC
}

let scApiPromise: Promise<void> | null = null

function loadSoundCloudApi(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve()
  if (soundCloudApi()) return Promise.resolve()
  if (scApiPromise) return scApiPromise

  scApiPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[src="https://w.soundcloud.com/player/api.js"]')
    const script = existing ?? document.createElement("script")
    const cleanup = () => {
      window.clearTimeout(timeout)
      script.removeEventListener("load", loaded)
      script.removeEventListener("error", failed)
    }
    const failed = () => {
      cleanup()
      script.remove()
      reject(new Error("Failed to load SoundCloud API"))
    }
    const loaded = () => {
      if (!soundCloudApi()) return failed()
      cleanup()
      resolve()
    }
    const timeout = window.setTimeout(failed, 15000)
    script.addEventListener("load", loaded)
    script.addEventListener("error", failed)
    if (!existing) {
      script.src = "https://w.soundcloud.com/player/api.js"
      script.async = true
      document.body.appendChild(script)
    }
  }).catch((error: unknown) => {
    scApiPromise = null
    throw error
  })

  return scApiPromise
}

export default function GlobalAudioPlayer() {
  const {
    currentTrack,
    isPlaying,
    isLoading,
    volume,
    seekRequest,
    replayToken,
    retryToken,
    handleTrackEnd,
    pauseTrack,
    setCurrentTime,
    setDuration,
    setLoading,
    setError,
    registerEngine,
    needsTap,
    setNeedsTap,
    liveStart,
    warmTrack,
  } = useAudio()

  const [playerUrl, setPlayerUrl] = useState<string | null>(null)
  // State (not just a ref) so the load/play effects re-run and reconcile once
  // the widget comes up — a track can be picked before the API finishes loading.
  const [widgetReady, setWidgetReady] = useState(false)
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const widgetRef = useRef<SoundCloudWidget | null>(null)
  const loadedUrlRef = useRef<string | null>(null)
  const readyUrlRef = useRef<string | null>(null)
  // The player itself failed (script or widget error), so a retry needs a fresh iframe.
  const brokenRef = useRef(false)
  // Set when play() had to run outside a tap; if nothing plays soon, ask for one.
  const nudgeRef = useRef<number | null>(null)
  // Fades: the player's own gain on top of the visitor's volume, so a pause, a
  // stop or a new track eases out and the next start eases in.
  const gainRef = useRef(1)
  const fadeRef = useRef<{ timer: number; done?: () => void } | null>(null)
  // True from the widget's PLAY until it is paused, finished or replaced.
  const audibleRef = useRef(false)
  // Whether the latest start is really playing. The widget reports PLAY even when the
  // browser holds the stream, so only a position that moves counts (see trackMotion).
  const motionRef = useRef<StreamMotion>(STILL)

  // Keep the latest callbacks/state in refs so the widget's bound listeners
  // always use fresh values without needing to rebind.
  const isPlayingRef = useRef(isPlaying)
  const handleTrackEndRef = useRef(handleTrackEnd)
  const volumeRef = useRef(volume)
  const currentUrlRef = useRef(currentTrack?.url)
  // On the air, where the live track started, and the start this player last joined.
  const liveStartRef = useRef(liveStart)
  const joinedRef = useRef<typeof liveStart>(null)
  // A join the widget dropped gets one more seek; this is the start it was tried for.
  const rejoinedRef = useRef<typeof liveStart>(null)
  useEffect(() => {
    volumeRef.current = volume
  }, [volume])
  useEffect(() => {
    currentUrlRef.current = currentTrack?.url
  }, [currentTrack?.url])
  useEffect(() => {
    liveStartRef.current = liveStart
  }, [liveStart])
  useEffect(() => {
    isPlayingRef.current = isPlaying
  }, [isPlaying])
  useEffect(() => {
    handleTrackEndRef.current = handleTrackEnd
  }, [handleTrackEnd])

  // Live radio joins a track mid-way, at the second everyone else is hearing.
  // `settled` marks the join done once the track is actually playing.
  const joinLive = useCallback((widget: SoundCloudWidget, url: string | null | undefined, settled: boolean) => {
    const live = liveStartRef.current
    if (!live || !url || live.url !== url || joinedRef.current === live) return
    const seconds = (clockNow() - live.startedAt) / 1000
    try {
      if (seconds > 2) widget.seekTo(seconds * 1000)
    } catch {
      // The widget went away; the next load joins again.
    }
    if (settled) joinedRef.current = live
  }, [])

  const applyVolume = useCallback((widget: SoundCloudWidget | null = widgetRef.current) => {
    try {
      widget?.setVolume(Math.round(volumeRef.current * gainRef.current))
    } catch {
      // The widget went away; the next one takes the volume when it loads.
    }
  }, [])
  // Ending a fade early still runs what it was for (each step checks it still applies).
  const stopFade = useCallback((flush = true) => {
    const fade = fadeRef.current
    if (!fade) return
    window.clearInterval(fade.timer)
    fadeRef.current = null
    if (flush) fade.done?.()
  }, [])
  const fadeTo = useCallback(
    (target: number, milliseconds: number, done?: () => void) => {
      stopFade()
      const widget = widgetRef.current
      const from = gainRef.current
      if (!widget || Math.abs(target - from) < 0.02) {
        gainRef.current = target
        applyVolume(widget)
        done?.()
        return
      }
      const started = performance.now()
      const timer = window.setInterval(() => {
        const t = Math.min(1, (performance.now() - started) / milliseconds)
        gainRef.current = from + (target - from) * t * t * (3 - 2 * t)
        applyVolume(widget)
        if (t < 1) return
        window.clearInterval(timer)
        if (fadeRef.current?.timer === timer) fadeRef.current = null
        done?.()
      }, 30)
      fadeRef.current = { timer, done }
    },
    [applyVolume, stopFade],
  )
  // A start from silence begins at zero; the widget's PLAY brings it up.
  const silenceForStart = useCallback(
    (widget: SoundCloudWidget) => {
      if (audibleRef.current) return
      stopFade()
      gainRef.current = 0
      applyVolume(widget)
    },
    [applyVolume, stopFade],
  )
  // Once paused, the player rests at the visitor's volume again; the next start
  // still begins from silence and eases in.
  const settle = useCallback(
    (widget: SoundCloudWidget) => {
      gainRef.current = 1
      applyVolume(widget)
    },
    [applyVolume],
  )
  useEffect(() => () => stopFade(false), [stopFade])

  // play() outside a tap starts on Chrome, but Safari and iOS hold it: the widget still
  // reports PLAY, and its position never moves. That is how the next song on the radio
  // went silent while the deck said "On air". If the stream has not moved shortly after
  // a start, say so ("Press play"), so one tap starts it, rather than leaving the deck
  // showing Pause over silence.
  const clearNudge = useCallback(() => {
    if (nudgeRef.current !== null) window.clearTimeout(nudgeRef.current)
    nudgeRef.current = null
  }, [])
  const nudgeIfHeld = useCallback(
    (url: string, milliseconds: number) => {
      clearNudge()
      motionRef.current = STILL
      nudgeRef.current = window.setTimeout(() => {
        nudgeRef.current = null
        if (currentUrlRef.current !== url || !isPlayingRef.current || motionRef.current.moving) return
        // Held: the start the tap makes eases in, and joins the broadcast at that second.
        audibleRef.current = false
        joinedRef.current = null
        setNeedsTap(true)
      }, milliseconds)
    },
    [clearNudge, setNeedsTap],
  )
  const playOutsideTap = useCallback(
    (widget: SoundCloudWidget, url: string) => {
      silenceForStart(widget)
      widget.play()
      nudgeIfHeld(url, 3500)
    },
    [nudgeIfHeld, silenceForStart],
  )
  useEffect(() => clearNudge, [clearNudge])

  // Taps call this synchronously. Safari and iOS only start audio inside the user's own
  // gesture, so waiting for an effect or a network round trip would need a second tap.
  useEffect(() => {
    registerEngine({
      holdPick: (url) => {
        const widget = widgetRef.current
        if (!widget || readyUrlRef.current !== url || liveStartRef.current || !audibleRef.current) return
        // A finger on the platter stops the record immediately. Keep the
        // transport armed so the regular pause fade never races the scratch.
        try {
          stopFade(false)
          clearNudge()
          widget.pause()
        } catch {
          return
        }
        return (seconds) => {
          if (widgetRef.current !== widget || currentUrlRef.current !== url || readyUrlRef.current !== url ||
              liveStartRef.current || !isPlayingRef.current || brokenRef.current) return
          try {
            widget.seekTo(seconds * 1000)
            widget.play()
            setCurrentTime(seconds)
            if (gainRef.current < 1) fadeTo(1, 80)
          } catch {
            // If the widget went away, keep the regular retry control usable.
            pauseTrack()
          }
        }
      },
      startInGesture: (url) => {
        const widget = widgetRef.current
        if (!widget || readyUrlRef.current !== url) return false
        try {
          clearNudge()
          // A start from a tap is not held; if it never moves, the stream is the
          // problem, and the load timeout says so.
          motionRef.current = STILL
          silenceForStart(widget)
          widget.play()
          return true
        } catch {
          return false
        }
      },
      needsRebuild: () => brokenRef.current,
      warm: (url) => {
        // Leave a selected track alone: replacing it would break resume.
        if (currentUrlRef.current || loadedUrlRef.current === url) return
        const widget = widgetRef.current
        if (!widget) {
          if (loadedUrlRef.current) return
          loadedUrlRef.current = url
          setPlayerUrl(url)
          return
        }
        if (!readyUrlRef.current) return
        loadedUrlRef.current = url
        readyUrlRef.current = null
        try {
          widget.load(url, {
            auto_play: false,
            show_artwork: false,
            callback: () => {
              if (widgetRef.current !== widget || loadedUrlRef.current !== url) return
              readyUrlRef.current = url
              applyVolume(widget)
              // Picked while it was still loading: start it now.
              if (currentUrlRef.current === url && isPlayingRef.current) playOutsideTap(widget, url)
            },
          })
        } catch {
          loadedUrlRef.current = null
        }
      },
    })
    return () => registerEngine(null)
  }, [registerEngine, clearNudge, playOutsideTap, silenceForStart, applyVolume, fadeTo, stopFade, pauseTrack, setCurrentTime])

  // Warm the player once the page settles, so the first "Tune in" starts inside its tap.
  useEffect(() => {
    if (playerUrl || !FALLBACK_WARM_URL || savingData()) return
    const idleWindow = window as Window & {
      requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number
      cancelIdleCallback?: (handle: number) => void
    }
    let idle: number | null = null
    const warm = () => {
      if (loadedUrlRef.current) return
      const url = warmUrl()
      if (!url) return
      loadedUrlRef.current = url
      setPlayerUrl(url)
    }
    const timer = window.setTimeout(() => {
      if (idleWindow.requestIdleCallback) idle = idleWindow.requestIdleCallback(warm, { timeout: 3000 })
      else warm()
    }, 1500)
    return () => {
      window.clearTimeout(timer)
      if (idle !== null) idleWindow.cancelIdleCallback?.(idle)
    }
  }, [playerUrl])

  // While nothing is picked, keep whatever is on the air warm as the songs change,
  // so a tap on "Tune in" still starts inside the tap. Only while the page is in view.
  useEffect(() => {
    if (!widgetReady || currentTrack || savingData()) return
    let timer = 0
    const rewarm = () => {
      window.clearTimeout(timer)
      if (document.hidden) return
      const moment = onAirAt(clockNow(), PROGRAMME)
      if (!moment) return
      warmTrack(moment.track.url)
      timer = window.setTimeout(rewarm, Math.max(5_000, moment.endsAt - clockNow() + 1_000))
    }
    rewarm()
    document.addEventListener("visibilitychange", rewarm)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener("visibilitychange", rewarm)
    }
  }, [widgetReady, currentTrack, warmTrack])

  // Mount the hidden iframe once, using the first track that gets selected.
  useEffect(() => {
    if (currentTrack?.url && !playerUrl) {
      setPlayerUrl(currentTrack.url)
      loadedUrlRef.current = currentTrack.url
      setLoading(true)
    }
  }, [currentTrack?.url, playerUrl, setLoading])

  // Initialize the SoundCloud widget exactly once, after the iframe exists.
  useEffect(() => {
    if (!playerUrl || !iframeRef.current) return
    let cancelled = false
    let dispose: (() => void) | null = null

    loadSoundCloudApi()
      .then(() => {
        const SC = soundCloudApi()
        if (cancelled || !iframeRef.current || !SC) return
        const widget = SC.Widget(iframeRef.current)
        widgetRef.current = widget
        // Rebinding after a network error reloads the selected stream in place.
        if (retryToken > 0) loadedUrlRef.current = null

        const events = SC.Widget.Events

        widget.bind(events.READY, () => {
          brokenRef.current = false
          setWidgetReady(true)
          // A different stream was requested while the iframe booted; the load effect takes it.
          if (loadedUrlRef.current !== playerUrl) return
          const readyUrl = playerUrl
          readyUrlRef.current = readyUrl
          applyVolume(widget)
          joinLive(widget, readyUrl, false)
          // Warmed before anyone pressed play: stay quiet until a track is chosen.
          if (currentUrlRef.current !== readyUrl) return
          widget.getDuration((d: number) => {
            if (widgetRef.current === widget && currentUrlRef.current === readyUrl && d && d > 0) {
              setDuration(d / 1000)
            }
          })
          if (isPlayingRef.current) playOutsideTap(widget, readyUrl)
          else setLoading(false)
        })

        widget.bind(events.PLAY, () => {
          if (!isPlayingRef.current) {
            audibleRef.current = false
            return widget.pause()
          }
          audibleRef.current = true
          if (gainRef.current < 1 && !fadeRef.current) fadeTo(1, 700)
          if (!readyUrlRef.current || readyUrlRef.current !== currentUrlRef.current) return
          joinLive(widget, readyUrlRef.current, true)
          // Not "playing" yet: the browser may be holding it. PLAY_PROGRESS decides.
        })

        widget.bind(events.PLAY_PROGRESS, (data) => {
          if (
            readyUrlRef.current &&
            readyUrlRef.current === currentUrlRef.current &&
            data?.currentPosition !== undefined
          ) {
            setCurrentTime(data.currentPosition / 1000)
            const wasMoving = motionRef.current.moving
            motionRef.current = trackMotion(motionRef.current, data.currentPosition, performance.now())
            // The stream really started: whatever was waiting on it can stop waiting.
            if (motionRef.current.moving && !wasMoving && isPlayingRef.current) {
              clearNudge()
              setNeedsTap(false)
              setLoading(false)
              setError(null)
            }
            // On the air, a join the widget dropped leaves this far behind the broadcast:
            // seek once more. Never back: a song that ended a moment early starts the
            // next one a moment ahead, and that's fine.
            const live = liveStartRef.current
            if (live && joinedRef.current === live && rejoinedRef.current !== live && live.url === readyUrlRef.current) {
              const behind = (clockNow() - live.startedAt) / 1000 - data.currentPosition / 1000
              if (behind > 8) {
                rejoinedRef.current = live
                widget.seekTo(clockNow() - live.startedAt)
              }
            }
            if (isPlayingRef.current && motionRef.current.moving) {
              // Never left quiet: anything playing without a fade comes back up.
              audibleRef.current = true
              if (gainRef.current < 1 && !fadeRef.current) fadeTo(1, 400)
            }
          }
        })

        // Read through the ref so this binding never captures a stale callback.
        widget.bind(events.FINISH, () => {
          audibleRef.current = false
          motionRef.current = STILL
          if (readyUrlRef.current && readyUrlRef.current === currentUrlRef.current) handleTrackEndRef.current()
        })

        widget.bind(events.ERROR, () => {
          brokenRef.current = true
          setError("Unable to play this track. Try another one or shuffle.")
          setLoading(false)
          pauseTrack()
        })

        dispose = () => {
          try {
            widget.unbind(events.READY)
            widget.unbind(events.PLAY_PROGRESS)
            widget.unbind(events.PLAY)
            widget.unbind(events.FINISH)
            widget.unbind(events.ERROR)
          } catch {
            // Widget already torn down with the iframe; nothing to release.
          }
        }
      })
      .catch(() => {
        if (cancelled) return
        brokenRef.current = true
        setError("Could not load the audio player.")
        setLoading(false)
        pauseTrack()
      })

    return () => {
      cancelled = true
      dispose?.()
      widgetRef.current = null
      readyUrlRef.current = null
      setWidgetReady(false)
    }
  }, [playerUrl, retryToken, setLoading, setDuration, setCurrentTime, setError, pauseTrack, playOutsideTap, clearNudge, setNeedsTap, applyVolume, fadeTo, joinLive])

  useEffect(() => {
    // A stream waiting for a tap is fine as it is; the timeout is for streams that never load.
    if (!isLoading || needsTap) return
    const timeout = window.setTimeout(() => {
      pauseTrack()
      setLoading(false)
      setError("This stream did not start. Press play to retry or choose another track.")
    }, 20000)
    return () => window.clearTimeout(timeout)
  }, [isLoading, needsTap, currentTrack?.id, retryToken, pauseTrack, setLoading, setError])

  // When the track changes, stream the new one in-place via widget.load (no remount).
  // Depends on `widgetReady` so a track selected before the widget came up still
  // gets loaded instead of leaving the iframe stuck on the initial URL.
  useEffect(() => {
    const url = currentTrack?.url
    const widget = widgetRef.current
    if (!url) {
      // Stopped: keep the stream loaded (it stays warm) but rewind it for next time.
      // A stop while it plays eases out first, in the play/pause effect below.
      if (widget && widgetReady && !audibleRef.current) {
        try {
          stopFade()
          widget.pause()
          widget.seekTo(0)
          settle(widget)
        } catch {
          // The widget went away; the next selection reloads it.
        }
      }
      return
    }
    if (!widget || !widgetReady) return
    if (loadedUrlRef.current === url) {
      // Already in the player (warmed, or the iframe's first stream): nothing to load,
      // but the duration was never read for this selection.
      if (readyUrlRef.current === url) {
        applyVolume(widget)
        widget.getDuration((d: number) => {
          if (widgetRef.current === widget && currentUrlRef.current === url && d && d > 0) setDuration(d / 1000)
        })
      }
      return
    }

    loadedUrlRef.current = url
    readyUrlRef.current = null
    motionRef.current = STILL
    setLoading(true)
    setCurrentTime(0)
    setDuration(0)

    const load = () => {
      if (widgetRef.current !== widget || currentUrlRef.current !== url || loadedUrlRef.current !== url) return
      audibleRef.current = false
      widget.load(url, {
        auto_play: isPlayingRef.current,
        show_artwork: false,
        callback: () => {
          // The widget may have been torn down while the load was in flight.
          if (widgetRef.current !== widget || currentUrlRef.current !== url) return
          readyUrlRef.current = url
          applyVolume(widget)
          joinLive(widget, url, false)
          widget.getDuration((d: number) => {
            if (currentUrlRef.current === url && d && d > 0) setDuration(d / 1000)
          })
          if (isPlayingRef.current) playOutsideTap(widget, url)
          else setLoading(false)
        },
      })
    }
    if (audibleRef.current) fadeTo(0, 220, load)
    else load()
  }, [currentTrack?.url, widgetReady, setLoading, setCurrentTime, setDuration, playOutsideTap, applyVolume, fadeTo, stopFade, settle, joinLive])

  // Reflect play/pause toggles onto the widget: a pause eases out, a play eases in.
  useEffect(() => {
    const widget = widgetRef.current
    if (!widget || !widgetReady) return
    try {
      if (isPlaying) {
        stopFade()
        // Pressed again while it was still easing out: bring it back up.
        if (audibleRef.current) fadeTo(1, 300)
        else {
          silenceForStart(widget)
          motionRef.current = STILL
        }
        widget.play()
      } else {
        const halt = () => {
          if (isPlayingRef.current || widgetRef.current !== widget) return
          try {
            widget.pause()
            if (!currentUrlRef.current) widget.seekTo(0)
            settle(widget)
          } catch {
            // Gone already; the next selection reloads it.
          }
          audibleRef.current = false
        }
        if (audibleRef.current) fadeTo(0, 260, halt)
        else halt()
      }
    } catch {
      // Widget not ready yet; the READY/load callbacks will sync state.
    }
  }, [isPlaying, widgetReady, fadeTo, stopFade, silenceForStart, settle])

  useEffect(() => {
    if (widgetReady) applyVolume()
  }, [volume, widgetReady, applyVolume])

  // Rejoining live on the track that's already loaded: no load, no new PLAY, so seek now.
  useEffect(() => {
    const widget = widgetRef.current
    if (!widget || !widgetReady || !liveStart || readyUrlRef.current !== liveStart.url || !audibleRef.current) return
    joinLive(widget, liveStart.url, true)
  }, [liveStart, widgetReady, joinLive])

  useEffect(() => {
    if (widgetReady && seekRequest?.trackId === currentTrack?.id && seekRequest) {
      widgetRef.current?.seekTo(seekRequest.seconds * 1000)
    }
  }, [seekRequest, widgetReady, currentTrack?.id])

  // Repeat-one (and any wrap back onto the current track) restarts playback.
  // The widget sits at the end of the track after FINISH, so `play()` alone is
  // not reliable — it needs an explicit rewind first.
  useEffect(() => {
    if (replayToken === 0) return
    if (!widgetRef.current || !widgetReady) return
    try {
      motionRef.current = STILL
      widgetRef.current.seekTo(0)
      widgetRef.current.play()
      setCurrentTime(0)
    } catch {
      // Widget went away mid-replay; the next track change will resync.
    }
  }, [replayToken, widgetReady, setCurrentTime])

  if (!playerUrl) return null

  const embedUrl = `https://w.soundcloud.com/player/?url=${encodeURIComponent(
    playerUrl,
  )}&auto_play=false&hide_related=true&show_comments=false&show_user=false&show_reposts=false&visual=false&show_artwork=false`

  return (
    <div
      aria-hidden="true"
      style={{
        position: "fixed",
        bottom: "0",
        right: "0",
        width: "1px",
        height: "1px",
        overflow: "hidden",
        pointerEvents: "none",
        opacity: 0.01,
        zIndex: -1,
      }}
    >
      <iframe
        key={retryToken}
        ref={iframeRef}
        title="Audio stream"
        src={embedUrl}
        width="320"
        height="166"
        scrolling="no"
        frameBorder="no"
        allow="autoplay; encrypted-media"
        tabIndex={-1}
      />
    </div>
  )
}
