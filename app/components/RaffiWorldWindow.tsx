"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import dynamic from "next/dynamic"
import { ArrowLeft } from "lucide-react"

import WindowShell, { useWindowActivity } from "../../components/ui/WindowShell"
import GameShelfNav from "./GameShelfNav"
import { useAudio } from "../context/AudioContext"
import { BADCOMPANY_MIXES } from "@/data/audio-library"
import { getLabPost, type LabSlug } from "@/data/lab"

const CrateQuestGame = dynamic(() => import("./CrateQuestGame"), {
  ssr: false,
  loading: () => (
    <p role="status" style={{ padding: 24, color: "#e8debd" }}>
      Opening the record shop…
    </p>
  ),
})

interface RaffiWorldWindowProps {
  /** The iframe stays mounted when hidden so reopening preserves the run. */
  isOpen: boolean
  onClose: () => void
  /** Minimize the world and bring the Games shelf forward. */
  onOpenShelf?: () => void
  cheatRequest?: { id: number; code: string | null } | null
  /** The World's phone opens a Lab room in the desktop's Lab window. */
  onOpenLab?: (slug: LabSlug) => void
}

const WORLD_SRC = "/world/index.html"
const FORWARDED_WORLD_PARAMS = ["debug", "auto", "seed", "to", "grade", "district", "hour", "lowfi", "quality", "tier"]

function resolveWorldSrc() {
  if (typeof window === "undefined") return WORLD_SRC
  const incoming = new URLSearchParams(window.location.search)
  const forwarded = new URLSearchParams()
  for (const key of FORWARDED_WORLD_PARAMS) {
    const value = incoming.get(key)
    if (value !== null) forwarded.set(key, value)
  }
  const query = forwarded.toString()
  return query ? `${WORLD_SRC}?${query}` : WORLD_SRC
}

// The strip above an immersive World that holds the floating Back and window controls.
const IMMERSIVE_STRIP = "calc(env(safe-area-inset-top, 0px) + 60px)"

export default function RaffiWorldWindow({ isOpen, onClose, onOpenShelf, cheatRequest, onOpenLab }: RaffiWorldWindowProps) {
  // Resolve once: changing iframe src would restart the game.
  const [src] = useState(resolveWorldSrc)
  const [compact, setCompact] = useState(false)
  // A phone held sideways: the window's title bar, shelf bar and the taskbar left the
  // game about 250px of height, and its touch buttons ran into each other. There the
  // window fills the screen like the shelf games, with its controls floating above.
  const [immersive, setImmersive] = useState(false)
  const [questOpen, setQuestOpen] = useState(false)
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const openLabRef = useRef(onOpenLab)
  openLabRef.current = onOpenLab
  const openShelfRef = useRef(onOpenShelf)
  openShelfRef.current = onOpenShelf
  const questRef = useRef<HTMLDivElement>(null)
  const { active } = useWindowActivity()
  const { isPlaying, isLoading, needsTap, pauseTrack, resumeTrack, currentTrack, playTrack, setPlaylist, volume, setVolume } = useAudio()
  // BADCO FM in the World plays real mixes through this shared player. Only a
  // mix the World started is stopped when it tunes away.
  const worldMixRef = useRef<string | null>(null)
  const worldBaseVolumeRef = useRef<number | null>(null)
  const volumeRef = useRef(volume)
  volumeRef.current = volume
  const nextMixRef = useRef(0)
  const currentTrackRef = useRef(currentTrack)
  currentTrackRef.current = currentTrack

  const syncWorldActivity = useCallback(() => {
    iframeRef.current?.contentWindow?.postMessage(
      { type: "raffi-world:activity", active: isOpen && active },
      window.location.origin,
    )
  }, [isOpen, active])
  useEffect(syncWorldActivity, [syncWorldActivity])
  const syncCheatRequest = useCallback(() => {
    if (!cheatRequest || !isOpen) return
    iframeRef.current?.contentWindow?.postMessage(
      { type: "raffi-world:cheats", action: "open", requestId: cheatRequest.id, code: cheatRequest.code },
      window.location.origin,
    )
  }, [cheatRequest, isOpen])
  useEffect(syncCheatRequest, [syncCheatRequest])
  const syncHostAudio = useCallback(() => {
    iframeRef.current?.contentWindow?.postMessage({ type: "raffi-world:host-audio", playing: isPlaying }, window.location.origin)
  }, [isPlaying])
  useEffect(syncHostAudio, [syncHostAudio])

  // iPhone holds a mix the World asks for outside a tap (picking up a tape, tuning in
  // while driving), and a tap inside the World never reaches the site, so the player
  // waited for a tap that could not come and the station stayed silent. While a World
  // mix has not started (still loading, or held for a tap), the next tap in the World
  // starts it, inside that gesture; if it is still waiting, the World says so.
  const worldMixWaiting =
    isPlaying && (needsTap || isLoading) && worldMixRef.current !== null && worldMixRef.current === currentTrack?.id
  useEffect(() => {
    if (!worldMixWaiting) return
    const frame = iframeRef.current?.contentWindow
    if (!frame) return
    const start = () => {
      if (worldMixRef.current) resumeTrack()
    }
    frame.addEventListener("touchend", start, true)
    frame.addEventListener("click", start, true)
    const hint = window.setTimeout(
      () => frame.postMessage({ type: "raffi-world:radio-now", title: "tap the screen to hear it" }, window.location.origin),
      needsTap ? 0 : 2500,
    )
    return () => {
      window.clearTimeout(hint)
      frame.removeEventListener("touchend", start, true)
      frame.removeEventListener("click", start, true)
    }
  }, [worldMixWaiting, needsTap, resumeTrack])

  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== iframeRef.current?.contentWindow) return
      if (!event.data || typeof event.data !== "object" || Array.isArray(event.data)) return
      if (Object.keys(event.data).length !== 2) return
      if (event.data.type === "raffi-world:audio-focus" && event.data.action === "radio") pauseTrack()
      if (event.data.type === "raffi-world:radio-mix" && event.data.action === "play") {
        const playing = currentTrackRef.current
        const mix = playing && BADCOMPANY_MIXES.some((entry) => entry.id === playing.id)
          ? playing
          : BADCOMPANY_MIXES[nextMixRef.current++ % BADCOMPANY_MIXES.length]
        worldMixRef.current = mix.id
        if (worldBaseVolumeRef.current === null) worldBaseVolumeRef.current = volumeRef.current
        setPlaylist(BADCOMPANY_MIXES)
        playTrack(mix, "world")
        iframeRef.current?.contentWindow?.postMessage({ type: "raffi-world:radio-now", title: mix.title.slice(0, 140) }, window.location.origin)
      }
      if (event.data.type === "raffi-world:radio-mix" && event.data.action === "stop") {
        if (worldMixRef.current && BADCOMPANY_MIXES.some((mix) => mix.id === currentTrackRef.current?.id)) pauseTrack()
        if (worldBaseVolumeRef.current !== null) setVolume(worldBaseVolumeRef.current)
        worldBaseVolumeRef.current = null
        worldMixRef.current = null
      }
      if (event.data.type === "raffi-world:radio-volume" && typeof event.data.volume === "number" && Number.isFinite(event.data.volume) && event.data.volume >= 0 && event.data.volume <= 1 && worldBaseVolumeRef.current !== null) {
        setVolume(worldBaseVolumeRef.current * event.data.volume)
      }
      if (event.data.type === "raffi-world:crate-quest" && event.data.action === "open") setQuestOpen(true)
      if (event.data.type === "raffi-world:open-shelf" && event.data.action === "open") openShelfRef.current?.()
      if (event.data.type === "raffi-world:open-lab" && typeof event.data.slug === "string") {
        const post = getLabPost(event.data.slug)
        if (post) openLabRef.current?.(post.slug)
      }
    }
    window.addEventListener("message", receive)
    return () => window.removeEventListener("message", receive)
  }, [pauseTrack, playTrack, setPlaylist, setVolume])

  // A different desktop track takes ownership back, with its original volume.
  useEffect(() => {
    if (!worldMixRef.current || !currentTrack || BADCOMPANY_MIXES.some((mix) => mix.id === currentTrack.id)) return
    if (worldBaseVolumeRef.current !== null) setVolume(worldBaseVolumeRef.current)
    worldBaseVolumeRef.current = null
    worldMixRef.current = null
  }, [currentTrack, setVolume])

  useEffect(() => {
    if (!questOpen || !isOpen || !active) return
    const frame = requestAnimationFrame(() => questRef.current?.focus({ preventScroll: true }))
    return () => cancelAnimationFrame(frame)
  }, [questOpen, isOpen, active])

  const returnToWorld = useCallback((action: "complete" | "exit") => {
    iframeRef.current?.contentWindow?.postMessage({ type: "raffi-world:crate-quest", action }, window.location.origin)
    setQuestOpen(false)
    requestAnimationFrame(() => iframeRef.current?.focus({ preventScroll: true }))
  }, [])

  useEffect(() => {
    const shortViewport = window.matchMedia("(max-height: 520px)")
    const touch = window.matchMedia("(pointer: coarse)")
    const sync = () => {
      setCompact(shortViewport.matches)
      setImmersive(shortViewport.matches && touch.matches)
    }
    sync()
    shortViewport.addEventListener("change", sync)
    touch.addEventListener("change", sync)
    return () => {
      shortViewport.removeEventListener("change", sync)
      touch.removeEventListener("change", sync)
    }
  }, [])

  return (
    <WindowShell
      title="RAFFI WORLD"
      onClose={onClose}
      hidden={!isOpen}
      fullBleed
      fill
      compact={compact}
      immersive={immersive}
      maxWidth="min(1400px, 100%)"
      closeOnEscape={false}
    >
      {immersive ? (
        // The window's own controls float top right; Back floats top left. The strip
        // keeps both clear of the game's minimap and pause button.
        <div style={{ position: "relative", height: IMMERSIVE_STRIP, flexShrink: 0, background: "#0b1418" }}>
          {onOpenShelf && (
            <button
              type="button"
              onClick={onOpenShelf}
              className="game-touch focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-300"
              style={{
                position: "absolute",
                top: "calc(env(safe-area-inset-top, 0px) + 8px)",
                left: "calc(env(safe-area-inset-left, 0px) + 8px)",
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                minHeight: 44,
                minWidth: 44,
                padding: "0 14px",
                borderRadius: 999,
                border: "1px solid rgba(244, 236, 216, 0.35)",
                background: "rgba(16, 24, 32, 0.78)",
                color: "#f4ecd8",
                fontSize: 13,
                fontWeight: 700,
              }}
            >
              <ArrowLeft size={16} /> Game shelf
            </button>
          )}
        </div>
      ) : (
        onOpenShelf && (
          <GameShelfNav onBack={onOpenShelf} compact={compact}>
            <span style={{ fontSize: 11, color: "#5d6f7a", paddingRight: 4 }}>Your session stays open</span>
          </GameShelfNav>
        )
      )}
      <iframe
        ref={iframeRef}
        src={src}
        onLoad={() => { syncWorldActivity(); syncCheatRequest(); syncHostAudio() }}
        title="RAFFI WORLD"
        tabIndex={questOpen ? -1 : 0}
        aria-hidden={questOpen ? "true" : undefined}
        allow="autoplay; fullscreen; gamepad; accelerometer; gyroscope"
        style={{
          border: "none",
          display: "block",
          visibility: questOpen ? "hidden" : "visible",
          pointerEvents: questOpen ? "none" : "auto",
          flex: "1 1 auto",
          height: "100%",
          minHeight: 0,
          width: "100%",
        }}
      />
      {questOpen && (
        <div
          ref={questRef}
          tabIndex={-1}
          role="region"
          aria-label="Crate Quest — record shop mission"
          style={{
            position: "absolute",
            inset: 0,
            // Below the floating strip, so the window controls never cover the hunt's own.
            top: immersive ? IMMERSIVE_STRIP : 0,
            background: "#182d31",
            display: "flex",
            flexDirection: "column",
            overflow: "auto",
          }}
        >
          <CrateQuestGame
            active={isOpen && active}
            onComplete={() => returnToWorld("complete")}
            onExit={() => returnToWorld("exit")}
          />
        </div>
      )}
    </WindowShell>
  )
}
