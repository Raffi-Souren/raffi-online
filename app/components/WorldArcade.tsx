"use client"

import dynamic from "next/dynamic"
import { useEffect, useRef, type MutableRefObject } from "react"
import type { SprintChallenge, SprintResult } from "@/lib/kart-race"
import type { BarTab } from "./ArcadeFloor"

const ArcadeFloor = dynamic(() => import("./ArcadeFloor"), { ssr: false })

const cabinets = {
  "borough-gp": dynamic(() => import("./KartGame")),
  overtime: dynamic(() => import("./OvertimeGame")),
  "block-party-brawl": dynamic(() => import("./BlockPartyBrawl")),
  dockyard: dynamic(() => import("./DockyardGame")),
  "signal-lost": dynamic(() => import("./SignalLostGame")),
  "dead-wax": dynamic(() => import("./DeadWaxGame")),
}

export type ArcadeId = keyof typeof cabinets
export interface ArcadeEntry {
  tier: string
  cabinet?: ArcadeId
  cityLoading: boolean
}
export function isArcadeId(id: unknown): id is ArcadeId {
  return typeof id === "string" && Object.prototype.hasOwnProperty.call(cabinets, id)
}

interface WorldArcadeProps {
  active: boolean
  entry: ArcadeEntry
  game: ArcadeId | "menu"
  /** Your glass and your count at the bar, kept while a game is on. */
  tab: MutableRefObject<BarTab>
  onPlay: (id: ArcadeId) => void
  /** Tess's challenge from the city, when the race was asked for there. */
  raceChallenge?: SprintChallenge | null
  onRaceResult?: (result: SprintResult) => void
  onExit?: () => void
  /** Where that way out leads: the street, or the floor this game was started from. */
  exitLabel?: string
}

export default function WorldArcade({ active, entry, game, tab, onPlay, raceChallenge = null, onRaceResult, onExit, exitLabel }: WorldArcadeProps) {
  const surface = useRef<HTMLDivElement>(null)
  useEffect(() => {
    surface.current?.focus({ preventScroll: true })
  }, [game])
  const Game = game !== "menu" && cabinets[game]
  const Kart = cabinets["borough-gp"]
  return (
    <div ref={surface} key={game} tabIndex={-1} className="game-surface" style={{
      display: "flex", flexDirection: "column", flex: "1 1 auto", minHeight: 0,
      position: "relative", overflowY: "auto", outline: "none", background: "#10171d", color: "#f9f2df",
    }}>
      {game === "borough-gp" ? <Kart challenge={raceChallenge} onResult={onRaceResult} onExit={onExit} exitLabel={exitLabel} /> : Game ? <Game /> : (
        <ArcadeFloor active={active} entry={entry} tab={tab} onPlay={onPlay} />
      )}
    </div>
  )
}
