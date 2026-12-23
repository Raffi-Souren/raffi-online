"use client"

import { useRef } from "react"
import { CarFront, FileText, FlaskConical, LoaderCircle, Minus, Newspaper, Pause, Play, UserRound, X } from "lucide-react"
import { BADCOMPANY_MIXES } from "@/data/audio-library"
import { RADIO_STATIONS, stationFor } from "@/data/radio-stations"
import { NEWS_LANES, headlines } from "@/lib/news"
import { spokenScore } from "@/lib/sports"
import { useNews } from "./news/useNews"
import { useSports } from "./sports/useSports"
import Cassette from "./radio/Cassette"
import { useListening, useOnAirNow } from "./radio/presence"
import { useAudio } from "../context/AudioContext"
import { useMotionPreference } from "../context/MotionContext"

interface DesktopWelcomeProps {
  collapsed: boolean
  onCollapsedChange: (collapsed: boolean) => void
  onAbout: () => void
  onWorld: () => void
  onResearch: () => void
  /** Opens today's edition, at a story when one was picked. */
  onNews: (storyId?: string) => void
  /** Opens the Scores section of NEWS, from a game that’s on now. */
  onScores: () => void
  onDismiss: () => void
}

const BADCO = RADIO_STATIONS[0]
const laneColor = (lane: string) => NEWS_LANES.find((entry) => entry.id === lane)?.color ?? "#6b7280"
const today = () => new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "long", month: "long", day: "numeric" }).format(new Date())

// The same blue as every window's title bar, so the welcome reads as part of the OS.
const TITLE_BAR = "linear-gradient(180deg, #3b82f6 0%, #2464dd 45%, #1c55c5 100%)"
// Luna's window frame: the blue continues down the sides of the document.
const FRAME = "linear-gradient(180deg, #2a6ae3 0%, #1d55c6 100%)"
// A brushed silver faceplate, like a portable deck from the same years as XP.
const FACEPLATE = "repeating-linear-gradient(90deg, rgba(255, 255, 255, 0.07) 0 1px, transparent 1px 3px), linear-gradient(180deg, #eef1f4 0%, #d3d9df 48%, #b9c1ca 100%)"

/** "12 listening" beside the deck, once the room has been counted. */
function WelcomeListening() {
  const listening = useListening()
  if (!listening) return null
  return <span data-welcome-listening={listening} style={{ marginLeft: "auto", color: "#4b5563", fontSize: 10.5, fontWeight: 600, whiteSpace: "nowrap" }}>{listening} listening</span>
}

export default function DesktopWelcome({ collapsed, onCollapsedChange: setCollapsed, onAbout, onWorld, onResearch, onNews, onScores, onDismiss }: DesktopWelcomeProps) {
  const titleRef = useRef<HTMLButtonElement>(null)
  const { currentTrack, isPlaying, isLoading, needsTap, error, setPlaylist, playTrack, togglePlay, onAir, goLive, retryTrack } = useAudio()
  const { reducedMotion } = useMotionPreference()
  const news = useNews(!collapsed)
  const leads = news.payload ? headlines(news.payload.stories, 3) : []
  const edition = news.payload?.edition
  // A game on now gets a line; otherwise the card says nothing about sports.
  const sports = useSports(!collapsed)
  const onNow = (sports.payload?.teams ?? []).filter((team) => team.live).slice(0, 2)
  // The deck is the way in to RAF RADIO, and it shows whatever the radio holds.
  const moment = useOnAirNow(!collapsed && !currentTrack)
  const loaded = Boolean(currentTrack)
  const loading = loaded && isLoading && !needsTap
  const deck = loaded && error ? "error" : loading ? "loading" : loaded && isPlaying && !needsTap ? "playing" : "idle"
  const label = loaded && error
    ? "Try again"
    : loaded && needsTap
      ? "Tap to play"
      : loading
        ? "Cueing…"
        : deck === "playing"
          ? "Pause"
          : loaded
            ? onAir ? "Back to live" : "Resume"
            : moment ? "Tune in live" : "Play a mix"
  const station = currentTrack ? stationFor(currentTrack) : RADIO_STATIONS.find((entry) => entry.id === moment?.show.tape) ?? BADCO
  const display = currentTrack
    ? onAir ? `RAF RADIO · Live · ${currentTrack.title}` : `${station.name} · ${currentTrack.title}`
    : moment ? `On air · ${moment.show.name} · ${moment.track.title}` : `${BADCO.name} · ${BADCOMPANY_MIXES[0].title}`

  const press = () => {
    if (loaded) {
      if (error) retryTrack()
      else togglePlay()
      return
    }
    if (goLive()) return
    setPlaylist(BADCOMPANY_MIXES)
    playTrack(BADCOMPANY_MIXES[0], "welcome")
  }

  const linkStyle = {
    display: "inline-flex",
    alignItems: "center",
    flexDirection: "column",
    justifyContent: "center",
    flex: 1,
    gap: 2,
    minHeight: 44,
    border: 0,
    padding: "0 2px",
    background: "transparent",
    color: "#21487f",
    cursor: "pointer",
    fontSize: 12,
    fontFamily: "inherit",
  } as const
  const linkClass = "hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
  const chromeFocus = "focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white"

  return (
    <section
      className="welcome-card"
      data-desktop-welcome="true"
      data-collapsed={collapsed}
      data-motion-paused={reducedMotion}
      aria-label="Welcome"
      style={{
        border: "1px solid #0a3ea5",
        borderRadius: "8px 8px 4px 4px",
        background: FRAME,
        color: "#252b35",
        boxShadow: "0 6px 20px rgba(12, 32, 64, 0.28), inset 0 0 0 1px rgba(255, 255, 255, 0.18)",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          minHeight: 44,
          // Rounded here rather than clipping the card: a clipped grid item may shrink below its content on phones.
          borderRadius: collapsed ? 6 : "6px 6px 0 0",
          background: TITLE_BAR,
          color: "white",
          borderBottom: collapsed ? 0 : "1px solid #17449f",
          boxShadow: "inset 0 1px 0 rgba(255, 255, 255, 0.28)",
        }}
      >
        {!collapsed && (
          <button
            type="button"
            aria-label="Minimize welcome"
            title="Minimize"
            onClick={() => { setCollapsed(true); titleRef.current?.focus() }}
            className={`group ${chromeFocus}`}
            style={{ width: 44, height: 44, flexShrink: 0, display: "grid", placeItems: "center", border: 0, padding: 0, background: "transparent", cursor: "pointer" }}
          >
            <span style={{ width: 20, height: 20, borderRadius: 3, display: "grid", placeItems: "center", background: "linear-gradient(135deg, #85baff, #246ae4)", border: "1px solid #b9d8ff", color: "#ffffff" }}>
              <Minus size={12} strokeWidth={2.5} aria-hidden="true" />
            </span>
          </button>
        )}
        <button
          ref={titleRef}
          type="button"
          aria-expanded={!collapsed}
          aria-controls="desktop-welcome-content"
          onClick={() => setCollapsed(!collapsed)}
          className={chromeFocus}
          style={{
            flex: 1,
            minWidth: 0,
            minHeight: 44,
            display: "flex",
            alignItems: "center",
            justifyContent: "flex-start",
            gap: 7,
            padding: collapsed ? "0 12px" : 0,
            border: 0,
            background: "transparent",
            color: "white",
            cursor: "pointer",
            // The title bar is window chrome, in the same face as every other window's.
            fontFamily: "Tahoma, Verdana, sans-serif",
            fontSize: 12,
            fontWeight: 700,
            letterSpacing: ".01em",
            textShadow: "0 1px 1px rgba(10, 30, 80, 0.45)",
          }}
        >
          <FileText size={14} aria-hidden="true" />
          welcome.txt
          {collapsed && <span style={{ marginLeft: "auto", color: "#d5e4ff", fontSize: 11, fontWeight: 400 }}>open</span>}
        </button>
        <button
          type="button"
          aria-label="Dismiss welcome"
          title="Dismiss welcome"
          onClick={onDismiss}
          className={chromeFocus}
          style={{ width: 44, height: 44, flexShrink: 0, display: "grid", placeItems: "center", border: 0, padding: 0, background: "transparent", cursor: "pointer" }}
        >
          <span style={{ width: 20, height: 20, borderRadius: 3, display: "grid", placeItems: "center", background: "linear-gradient(135deg, #ef9c86, #d6371e)", border: "1px solid #ffc5b5", color: "#ffffff" }}>
            <X size={12} strokeWidth={2.5} aria-hidden="true" />
          </span>
        </button>
      </div>

      <div id="desktop-welcome-content" hidden={collapsed} style={{ margin: "0 3px 3px", border: "1px solid #7f9db9", borderRadius: "0 0 2px 2px", background: "#ffffff", overflow: "hidden" }}>
        <div style={{ padding: "10px 11px 11px" }}>
        {/* The day and the edition: what's new here since yesterday. */}
        <p data-welcome-dateline="true" style={{ display: "flex", justifyContent: "space-between", gap: 8, margin: "0 0 8px", color: "#4b5563", fontSize: 10, fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase" }}>
          <span>{edition?.dateLabel ?? today()}</span>
          {edition && <span style={{ color: "#8a6d1f" }}>{edition.slot} edition</span>}
        </p>

        <button
          type="button"
          onClick={press}
          data-deck={deck}
          data-on-air={onAir}
          aria-label={loaded && error ? "Try again" : deck === "playing" && onAir ? "Pause live radio" : label}
          className="welcome-deck focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          style={{
            position: "relative",
            width: "100%",
            minHeight: 60,
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "7px 8px 7px 7px",
            border: "1px solid #6d7782",
            borderRadius: 6,
            background: FACEPLATE,
            color: "#1d242c",
            cursor: "pointer",
            textAlign: "left",
            fontFamily: "inherit",
            boxShadow: "inset 0 1px 0 rgba(255, 255, 255, 0.9), inset 0 -1px 0 rgba(0, 0, 0, 0.12), 0 2px 0 rgba(20, 30, 45, 0.16)",
          }}
        >
          {/* Faceplate screws. */}
          {[{ left: 3, top: 3 }, { right: 3, top: 3 }, { left: 3, bottom: 3 }, { right: 3, bottom: 3 }].map((spot, index) => (
            <span key={index} aria-hidden="true" style={{ position: "absolute", ...spot, width: 4, height: 4, borderRadius: "50%", background: "radial-gradient(circle at 35% 30%, #f4f6f8, #7b858f)", boxShadow: "0 0 0 0.5px #5d6670" }} />
          ))}
          {/* The cassette sits behind a smoked window in the deck. */}
          <span aria-hidden="true" className="welcome-cassette" style={{ flexShrink: 0, padding: 3, borderRadius: 5, background: "linear-gradient(180deg, #11161c, #262d35)", boxShadow: "inset 0 2px 4px rgba(0, 0, 0, 0.7), 0 1px 0 rgba(255, 255, 255, 0.7)" }}>
            <Cassette station={station} spinning={deck === "playing"} width={64} />
          </span>
          <span style={{ flex: 1, minWidth: 0, display: "grid", gap: 4 }}>
            {/* A small backlit display, like the counter window on a deck. */}
            <span className="welcome-lcd" style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0, padding: "2px 5px", borderRadius: 2, background: "linear-gradient(180deg, #b9c9a3, #a7ba8e)", boxShadow: "inset 0 1px 2px rgba(0, 0, 0, 0.35)", color: "#24301c", fontSize: 9.5, fontWeight: 700, letterSpacing: ".05em", textTransform: "uppercase" }}>
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{display}</span>
              {deck === "playing" && (
                <span className="welcome-eq" aria-hidden="true">
                  <span /><span /><span /><span />
                </span>
              )}
            </span>
            <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 700 }}>
              <span className="welcome-led" aria-hidden="true" />
              {label}
              {!collapsed && (!loaded || onAir) && <WelcomeListening />}
            </span>
          </span>
          {/* A raised play key that sits down while the tape runs. */}
          <span
            aria-hidden="true"
            className="welcome-key"
            style={{ width: 32, height: 32, flexShrink: 0, display: "grid", placeItems: "center", borderRadius: 5, color: "#1b2027" }}
          >
            {deck === "loading" ? (
              <LoaderCircle size={14} className={reducedMotion ? undefined : "motion-safe:animate-spin"} />
            ) : deck === "playing" ? (
              <Pause size={14} fill="currentColor" />
            ) : (
              <Play size={14} fill="currentColor" style={{ marginLeft: 2 }} />
            )}
          </span>
        </button>
        {loaded && error && <p role="status" style={{ fontSize: 11, lineHeight: 1.5, color: "#92400e", margin: "8px 0 0" }}>{onAir ? "The radio didn’t come in." : "That didn’t start."} Tap to try again.</p>}

        {/* Raf's teams, while one of them is playing. */}
        {onNow.length > 0 && (
          <ul aria-label="On now" data-welcome-scores={onNow.length} style={{ listStyle: "none", margin: "10px 0 0", padding: 0, display: "grid", gap: 4 }}>
            {onNow.map((team) => {
              const game = team.live!
              return (
                <li key={team.id}>
                  <button
                    type="button"
                    onClick={onScores}
                    aria-label={`Live: ${spokenScore(team, game)}. Open the scores`}
                    className="focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                    style={{ width: "100%", minHeight: 44, display: "flex", alignItems: "center", gap: 7, padding: "6px 9px", borderRadius: 5, border: "1px solid #26302a", background: "#0e1311", color: "#f4f1e8", textAlign: "left", cursor: "pointer", fontFamily: "inherit" }}
                  >
                    <span className="scores-live-dot" aria-hidden="true" style={{ flexShrink: 0 }} />
                    <span aria-hidden="true" style={{ color: "#ff6b57", fontSize: 9.5, fontWeight: 800, letterSpacing: ".14em" }}>LIVE</span>
                    <span aria-hidden="true" style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 12, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>
                      {team.name} <span style={{ color: "#ffb000" }}>{game.us.score ?? 0}</span>, {game.them.name} <span style={{ color: "#ffb000" }}>{game.them.score ?? 0}</span>
                    </span>
                    <span aria-hidden="true" style={{ marginLeft: "auto", flexShrink: 0, color: "#ffd27a", fontSize: 10.5, fontWeight: 700, whiteSpace: "nowrap" }}>{game.status}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}

        {/* Today's top headlines. Nothing shows if the news is down. */}
        {news.status !== "error" && (
          <section aria-label="Today’s headlines" data-welcome-headlines={news.status} style={{ marginTop: 10 }}>
            {news.status === "loading" && !leads.length ? (
              <div aria-hidden="true" className="news-skeleton" style={{ display: "grid", gap: 9, padding: "4px 0" }}>
                {[88, 74, 81].map((width) => <span key={width} style={{ display: "block", height: 11, width: `${width}%`, borderRadius: 3 }} />)}
              </div>
            ) : (
              <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
                {leads.map((story) => (
                  <li key={story.id} style={{ borderTop: "1px solid #ece9e1" }}>
                    <button
                      type="button"
                      onClick={() => onNews(story.id)}
                      className="welcome-headline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                      style={{ display: "flex", alignItems: "flex-start", gap: 7, width: "100%", minHeight: 44, padding: "6px 0", border: 0, background: "transparent", textAlign: "left", cursor: "pointer", fontFamily: "inherit" }}
                    >
                      <span aria-hidden="true" style={{ width: 7, height: 7, marginTop: 5, borderRadius: "50%", flexShrink: 0, background: laneColor(story.lane) }} />
                      <span style={{ minWidth: 0 }}>
                        <span className="welcome-headline-title" style={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", color: "#1b2330", fontSize: 12, fontWeight: 600, lineHeight: 1.35 }}>{story.title}</span>
                        <span style={{ display: "block", marginTop: 1, color: "#6b7280", fontSize: 10 }}>{story.source}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        </div>
        {/* Status bar, as at the foot of any XP window. */}
        <div className="welcome-shortcuts" style={{ display: "flex", alignItems: "stretch", borderTop: "1px solid #d4d0c8", background: "linear-gradient(180deg, #f4f2ea, #e6e3d8)", boxShadow: "inset 0 1px 0 #ffffff" }}>
          <button
            type="button"
            onClick={onWorld}
            aria-label="Drive Brooklyn in Raffi World"
            title="Explore Brooklyn on foot or by car"
            className={linkClass}
            style={{ ...linkStyle, flex: "0 0 37%", flexDirection: "row", gap: 5, color: "#18471b", background: "linear-gradient(#f6fff0, #cce7b9)", boxShadow: "inset 0 1px #fff, inset -1px 0 #a7bc96" }}
          >
            <CarFront size={18} aria-hidden="true" />
            <span style={{ display: "grid", gap: 2, textAlign: "left", lineHeight: 1.1 }}>
              <strong>Raffi World</strong>
              <span style={{ fontSize: 10.5 }}>Drive Brooklyn</span>
            </span>
          </button>
          <button type="button" onClick={() => onNews()} className={linkClass} style={linkStyle}>
            <Newspaper size={14} aria-hidden="true" />
            News
          </button>
          <span aria-hidden="true" style={{ width: 1, margin: "8px 0", background: "#b9b5aa", boxShadow: "1px 0 0 #ffffff" }} />
          <button type="button" onClick={() => { setCollapsed(true); onResearch() }} className={linkClass} style={linkStyle}>
            <FlaskConical size={14} aria-hidden="true" />
            Research
          </button>
          <span aria-hidden="true" style={{ width: 1, margin: "8px 0", background: "#b9b5aa", boxShadow: "1px 0 0 #ffffff" }} />
          <button type="button" onClick={onAbout} className={linkClass} style={linkStyle}>
            <UserRound size={14} aria-hidden="true" />
            About
          </button>
        </div>
      </div>
    </section>
  )
}
