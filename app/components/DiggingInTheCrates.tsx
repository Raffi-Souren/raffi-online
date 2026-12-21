"use client"

import { useCallback, useEffect, useState, useSyncExternalStore } from "react"
import { Shuffle, CheckCircle, Pause, Play, RotateCcw, Trophy } from "lucide-react"
import { useAudio } from "../context/AudioContext"
import { GRAIL_MIX, GRAIL_STORY, SOUNDCLOUD_TRACKS, getRandomTrackIndex, type Track } from "@/data/audio-library"
import { SKIPPED_REPORT, type DigReport } from "@/lib/crate-run-engine"
import { unlockGrail } from "@/lib/grail"
import { unlockLecture } from "@/lib/lectures"
import LectureDoor from "./LectureDoor"
import { hasCratePass, subscribeCratePass } from "@/lib/crate-pass"
import worldCheats from "../../public/world/data/cheats.json"
import WindowShell from "../../components/ui/WindowShell"
import CrateRunGame from "./crate-run/CrateRunGame"
import CrateDig from "./crate-run/CrateDig"

interface DiggingInTheCratesProps {
  onOpenLectures: () => void
  isOpen: boolean
  onClose?: () => void
  onWorldCheat?: (code: string | null) => void
}

type CratePhase = "level" | "dig" | "reward"

const PHASE_TITLES: Record<CratePhase, string> = {
  level: "World 1-1 · Downtown Dig",
  dig: "Raf’s Records",
  reward: "Raf’s crate",
}

export default function DiggingInTheCrates({ isOpen, onClose, onOpenLectures, onWorldCheat }: DiggingInTheCratesProps) {
  const { currentTrack, isPlaying, isLoading, needsTap, error, playTrack, retryTrack, setPlaylist, togglePlay } = useAudio()
  // Playing means sound is coming out; a press while it loads or waits for a tap starts it.
  const audible = isPlaying && !isLoading && !needsTap
  // Minimize keeps this session mounted, so restoring resumes the same phase.
  const [phase, setPhase] = useState<CratePhase>("level")
  const [report, setReport] = useState<DigReport>(SKIPPED_REPORT)
  const [pulledGrail, setPulledGrail] = useState(false)
  const [run, setRun] = useState(0)
  const [wideShort, setWideShort] = useState(false)
  const pass = useSyncExternalStore(subscribeCratePass, hasCratePass, () => false)

  useEffect(() => {
    const query = window.matchMedia("(max-height: 520px) and (orientation: landscape)")
    const sync = () => setWideShort(query.matches)
    sync()
    query.addEventListener("change", sync)
    return () => query.removeEventListener("change", sync)
  }, [])

  useEffect(() => {
    if (!isOpen) {
      setPhase("level")
      setReport(SKIPPED_REPORT)
      setPulledGrail(false)
    }
  }, [isOpen])

  const handleCleared = useCallback((cleared: DigReport) => {
    setReport(cleared)
    setPhase("dig")
  }, [])

  // The pull is a tap, so the SoundCloud widget is allowed to start audio.
  const handlePull = useCallback(
    (track: Track) => {
      const grail = track.id === GRAIL_MIX.id
      // The grail is yours from here: a gold tape on the radio deck.
      if (grail) unlockGrail()
      unlockLecture("crates")
      setPulledGrail(grail)
      setPlaylist(SOUNDCLOUD_TRACKS)
      playTrack(track, "crate")
      setPhase("reward")
    },
    [playTrack, setPlaylist],
  )

  const runItBack = () => {
    setRun((value) => value + 1)
    setPulledGrail(false)
    setPhase("level")
  }

  const handleShuffle = useCallback(() => {
    const currentIndex = currentTrack ? SOUNDCLOUD_TRACKS.findIndex((t) => t.id === currentTrack.id) : -1
    const randomIndex = getRandomTrackIndex(SOUNDCLOUD_TRACKS.length, currentIndex)
    // Re-assert the crate as the active playlist — another surface (the iPod)
    // may have swapped it out while this window was open.
    setPlaylist(SOUNDCLOUD_TRACKS)
    playTrack(SOUNDCLOUD_TRACKS[randomIndex], "crate")
  }, [currentTrack, playTrack, setPlaylist])

  // Closing the crate keeps the music playing via the global radio bar.
  const handleClose = () => {
    onClose?.()
  }

  if (!isOpen) return null

  if (phase !== "reward") {
    return (
      <WindowShell title={PHASE_TITLES[phase]} onClose={handleClose} appearance="crate" maxWidth={phase === "level" ? "900px" : "28rem"} fill={phase === "level" && wideShort} fullBleed={phase === "level"} compact={phase === "level"} closeOnEscape={phase !== "level"}>
        <div className="game-surface" style={{ display: "contents" }}>
          {phase === "level" ? (
            <CrateRunGame key={run} onCleared={handleCleared} onRetry={runItBack} onUsePass={pass ? () => handleCleared(SKIPPED_REPORT) : undefined} />
          ) : (
            <CrateDig key={run} report={report} onPull={handlePull} />
          )}
        </div>
      </WindowShell>
    )
  }

  return (
    <WindowShell title={PHASE_TITLES.reward} onClose={handleClose} appearance="crate" maxWidth="28rem">
      <div style={{ padding: "1.25rem", backgroundColor: "white" }}>
        {pulledGrail && (
          <div data-grail-unlocked role="status" style={{ marginBottom: "1rem", padding: "0.85rem 1rem", borderRadius: 8, border: "2px solid #121826", background: "linear-gradient(135deg, #fff3cf, #ffe08a 45%, #e3b552)", color: "#121826", display: "flex", gap: "0.75rem", alignItems: "flex-start" }}>
            <Trophy size={24} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <p style={{ margin: 0, fontWeight: 800, fontSize: "1rem" }}>You found the holy grail</p>
              <p style={{ margin: "0.25rem 0 0", fontSize: "0.875rem", lineHeight: 1.45 }}>{GRAIL_STORY.liner} It isn’t on the radio, a tape, the iPod or in the World. It’s yours now: look for the gold tape on the radio deck.</p>
            </div>
          </div>
        )}
        <div style={{ marginBottom: "1rem", display: "flex", alignItems: "flex-start", gap: "0.75rem" }}>
          <CheckCircle size={22} style={{ color: "#10B981", flexShrink: 0, marginTop: "2px" }} />
          <div>
            <p
              style={{
                fontWeight: "bold",
                color: "#000000",
                margin: 0,
                marginBottom: "0.25rem",
                fontSize: "0.9375rem",
              }}
            >
              You pulled one from Raf’s crate
            </p>
            <p style={{ fontSize: "0.875rem", color: "#374151", margin: 0 }}>Shuffle to dig for another, or run the level again.</p>
          </div>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "1rem",
            width: "100%",
          }}
        >
          {currentTrack ? (
            <>
              <h2
                style={{
                  fontSize: "1.5rem",
                  fontWeight: "600",
                  marginBottom: "0.5rem",
                  textAlign: "center",
                }}
              >
                {currentTrack.title}
              </h2>
              <p
                style={{
                  fontSize: "0.875rem",
                  color: "#666",
                  marginBottom: "0.5rem",
                }}
              >
                {currentTrack.artist}
              </p>

              <button
                onClick={() => (error && currentTrack ? retryTrack() : togglePlay())}
                aria-label={audible ? "Pause" : "Play"}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "0.5rem",
                  width: "3.5rem",
                  height: "3.5rem",
                  borderRadius: "50%",
                  backgroundColor: "#ff5500",
                  color: "white",
                  border: "none",
                  cursor: "pointer",
                  marginBottom: "0.5rem",
                }}
              >
                {audible ? <Pause size={24} fill="currentColor" /> : <Play size={24} fill="currentColor" />}
              </button>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "0.25rem",
                }}
              >
                <div
                  style={{
                    width: "8px",
                    height: "8px",
                    borderRadius: "50%",
                    backgroundColor: "#ff5500",
                  }}
                />
                <span
                  style={{
                    fontSize: "0.875rem",
                    color: "#666",
                  }}
                >
                  {error
                    ? "Track unavailable. Try Shuffle or Play to retry."
                    : needsTap
                      ? "Tap play to start"
                      : isLoading
                      ? "Loading your track…"
                      : isPlaying
                        ? "Playing on SoundCloud"
                        : "Paused"}
                </span>
              </div>
            </>
          ) : (
            <p
              style={{
                fontSize: "1rem",
                color: "#666",
                textAlign: "center",
              }}
            >
              Click &quot;Shuffle&quot; to discover a random track!
            </p>
          )}
        </div>

        <div
          style={{
            display: "flex",
            gap: "0.75rem",
            marginTop: "1.5rem",
          }}
        >
          <button
            onClick={handleShuffle}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.5rem",
              padding: "0.75rem 1.5rem",
              backgroundColor: "#3b82f6",
              color: "white",
              border: "none",
              borderRadius: "0.375rem",
              fontSize: "1rem",
              fontWeight: "500",
              cursor: "pointer",
            }}
          >
            <Shuffle size={20} />
            Shuffle
          </button>
          <button
            onClick={runItBack}
            aria-label="Run the level again"
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              minWidth: "3rem",
              padding: "0.75rem",
              backgroundColor: "#f3e8bf",
              color: "#43381d",
              border: "1px solid #c5ab60",
              borderRadius: "0.375rem",
              cursor: "pointer",
            }}
          >
            <RotateCcw size={20} aria-hidden="true" />
          </button>
          <button
            onClick={handleClose}
            style={{
              padding: "0.75rem 1.5rem",
              backgroundColor: "#6b7280",
              color: "white",
              border: "none",
              borderRadius: "0.375rem",
              fontSize: "1rem",
              fontWeight: "500",
              cursor: "pointer",
            }}
          >
            OK
          </button>
        </div>
        <LectureDoor id="crates" onOpen={onOpenLectures} />
        {onWorldCheat && (
          <section aria-label="Raffi World cheat sheet" style={{ marginTop: 24, paddingTop: 20, borderTop: "1px solid #d7d6cc" }}>
            <h2 style={{ margin: "0 0 6px", color: "#2f382e", fontSize: 18 }}>A few keys to the city.</h2>
            <p style={{ margin: "0 0 14px", fontSize: 13, lineHeight: 1.5, color: "#596152" }}>Keep the music. Take a nice ride. Tap a code to use it in Raffi World.</p>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }}>
              {worldCheats.codes.filter((item) => ["WHIP", "SPORT", "BOARD", "MIXTAPE"].includes(item.code)).map((item) => (
                <button key={item.code} onClick={() => onWorldCheat(item.code)} className="hover:brightness-105 focus-visible:outline focus-visible:outline-2" style={{ minHeight: 64, textAlign: "left", padding: "12px", background: "#f3e8bf", color: "#43381d", border: "1px solid #c5ab60", borderRadius: 7, cursor: "pointer" }}>
                  <strong style={{ display: "block", fontSize: 13 }}>{item.label}</strong>
                  <kbd style={{ fontSize: 11, color: "#796032" }}>{item.code}</kbd>
                </button>
              ))}
            </div>
            <button onClick={() => onWorldCheat(null)} style={{ minHeight: 44, marginTop: 10, width: "100%", background: "#263e35", color: "#fff5cf", border: 0, borderRadius: 7, cursor: "pointer", fontSize: 13 }}>Open the full cheat sheet</button>
          </section>
        )}
      </div>
    </WindowShell>
  )
}
