"use client"

import dynamic from "next/dynamic"
import { useEffect, useRef } from "react"
import { Anchor, Disc3, Flag, Goal, RadioTower, Speaker, Triangle } from "lucide-react"
import { ARCADE } from "@/public/world/game/arcade-core"
import type { SprintChallenge, SprintResult } from "@/lib/kart-race"

const cabinets = {
  "borough-gp": { component: dynamic(() => import("./KartGame")), icon: Flag },
  overtime: { component: dynamic(() => import("./OvertimeGame")), icon: Goal },
  "block-party-brawl": { component: dynamic(() => import("./BlockPartyBrawl")), icon: Speaker },
  dockyard: { component: dynamic(() => import("./DockyardGame")), icon: Anchor },
  "signal-lost": { component: dynamic(() => import("./SignalLostGame")), icon: RadioTower },
  "dead-wax": { component: dynamic(() => import("./DeadWaxGame")), icon: Disc3 },
}

export type ArcadeId = keyof typeof cabinets
export function isArcadeId(id: unknown): id is ArcadeId {
  return typeof id === "string" && Object.prototype.hasOwnProperty.call(cabinets, id)
}

interface WorldArcadeProps {
  game: ArcadeId | "menu"
  onPlay: (id: ArcadeId) => void
  /** Tess's challenge from the city, when the race was asked for there. */
  raceChallenge?: SprintChallenge | null
  onRaceResult?: (result: SprintResult) => void
  onExit?: () => void
}

export default function WorldArcade({ game, onPlay, raceChallenge = null, onRaceResult, onExit }: WorldArcadeProps) {
  const surface = useRef<HTMLDivElement>(null)
  useEffect(() => {
    surface.current?.focus({ preventScroll: true })
  }, [game])
  const Game = game !== "menu" && cabinets[game].component
  const Kart = cabinets["borough-gp"].component
  return (
    <div ref={surface} key={game} tabIndex={-1} className="game-surface" style={{
      display: "flex", flexDirection: "column", flex: "1 1 auto", minHeight: 0,
      position: "relative", overflowY: "auto", outline: "none", background: "#10171d", color: "#f9f2df",
    }}>
      {game === "borough-gp" ? <Kart challenge={raceChallenge} onResult={onRaceResult} onExit={onExit} /> : Game ? <Game /> : (
        <section aria-label="Willow Place Arcade" style={{
          flex: 1, display: "grid", alignItems: "center", padding: "clamp(14px, 4vw, 46px)",
          background: "repeating-linear-gradient(0deg, transparent 0 3px, #0a102230 3px 4px),radial-gradient(ellipse at top left, #203443, transparent 68%)",
        }}>
          <div style={{ width: "100%", maxWidth: 940, margin: "0 auto" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 14, color: "#95e6d5", font: "bold 12px monospace", letterSpacing: "0.15em" }}>
              BROOKLYN HEIGHTS <span style={{ flex: 1, height: 4, background: "repeating-linear-gradient(-55deg, #95e6d5aa 0 5px, transparent 5px 9px)" }} /> FREE PLAY
            </div>
            <h2 style={{ fontSize: "clamp(28px, 5vw, 58px)", fontWeight: 900, letterSpacing: "-.05em", margin: "9px 0 4px", lineHeight: 1.08 }}>
              Willow Place Arcade
            </h2>
            <p style={{ fontSize: 14, color: "#bcccd0", marginBottom: 22 }}>Pick a game here or walk up to a cabinet on Willow Place. The city stays paused while you play.</p>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 325px), 1fr))", gap: "8px 22px" }}>
              {ARCADE.map(({ id, name, street, color, description }) => {
                if (!isArcadeId(id)) return null
                const Icon = cabinets[id].icon
                return (
                  <button key={id} type="button" aria-label={`Play ${name}`} onClick={() => onPlay(id)}
                    className="game-touch hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
                    style={{ display: "flex", alignItems: "center", gap: 14, textAlign: "left", padding: "14px 6px", borderTop: "1px solid #eaf9ff40" }}>
                    <span style={{ background: color, color: "#10171d", flexShrink: 0, width: 46, height: 46, display: "grid", placeItems: "center", borderRadius: "50%" }}>
                      <Icon size={24} strokeWidth={2.4} />
                    </span>
                    <span style={{ flex: 1 }}>
                      <span style={{ display: "block", color, font: "bold 11px monospace", letterSpacing: ".09em", textTransform: "uppercase" }}>{street}</span>
                      <strong style={{ fontSize: "clamp(17px, 2vw, 22px)" }}>{name}</strong>
                      <span style={{ display: "block", fontSize: 13, lineHeight: 1.4, color: "#bcccd0" }}>{description}</span>
                    </span>
                    <Triangle size={13} style={{ color, fill: color, transform: "rotate(90deg)" }} />
                  </button>
                )
              })}
            </div>
            <p style={{ color: "#bcccd0", fontSize: 13, borderTop: "1px solid #eaf9ff40", paddingTop: 14, marginTop: 8 }}>
              <strong style={{ color: "#f9f2df" }}>Waterfront pickup</strong> · Use Arcade on your city phone to find Jules for tennis, soccer and boxing.
            </p>
          </div>
        </section>
      )}
    </div>
  )
}
