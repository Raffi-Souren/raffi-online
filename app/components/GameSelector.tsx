"use client"

import { useState } from "react"
import dynamic from "next/dynamic"
import { ArrowLeft, ExternalLink, Gamepad2, Search, Trophy, Maximize2, Minimize2 } from "lucide-react"
import WindowShell from "../../components/ui/WindowShell"
import GameShelfNav from "./GameShelfNav"
import Leaderboard from "./Leaderboard"

const GAME_COMPONENTS = {
  overtime: dynamic(() => import("./OvertimeGame")),
  "borough-gp": dynamic(() => import("./KartGame")),
  snake: dynamic(() => import("./SnakeGame")),
  parachute: dynamic(() => import("./ParachuteGame")),
  brickbreaker: dynamic(() => import("./Brickbreaker")),
  minesweeper: dynamic(() => import("./MinesweeperGame")),
  "signal-lost": dynamic(() => import("./SignalLostGame")),
  dockyard: dynamic(() => import("./DockyardGame")),
  "block-party-brawl": dynamic(() => import("./BlockPartyBrawl")),
  "dead-wax": dynamic(() => import("./DeadWaxGame")),
}

type GameId = keyof typeof GAME_COMPONENTS

type GameCategory = "Originals" | "Handhelds" | "Desktop & arcade" | "On the web"

interface Game {
  id: GameId | "world"
  name: string
  device: string
  category: GameCategory
  description: string
  icon: string
  color: string
}

// Classics hosted on other sites. They open in a new tab: the host decides
// whether it can be framed, and the shelf never ships or embeds their code.
interface WebGame extends Omit<Game, "id"> {
  id: string
  url: string
}

interface GameSelectorProps {
  isOpen: boolean
  onClose: () => void
  onOpenWorld?: () => void
}

const GAMES: Game[] = [
  {
    id: "world",
    name: "Raffi World",
    device: "City sandbox",
    category: "Originals",
    description: "GTA-inspired city exploration, neighborhood missions, and a hidden record store.",
    icon: "🌆",
    color: "#bdcedd",
  },
  {
    id: "borough-gp",
    name: "Borough Grand Prix",
    device: "Raffi Racing",
    category: "Originals",
    description: "Mario Kart-inspired racing along the East River. Three laps, five rivals.",
    icon: "🏎️",
    color: "#b7e2e2",
  },
  {
    id: "overtime",
    name: "Overtime",
    device: "Rooftop car soccer",
    category: "Originals",
    description: "Rocket League-inspired car soccer. Boost, jump, and score above the city.",
    icon: "⚽",
    color: "#a7d6df",
  },
  {
    id: "snake",
    name: "Snake",
    device: "Raffi Pocket",
    category: "Handhelds",
    description: "Keep growing. Keep clear of your own tail.",
    icon: "🐍",
    color: "#d0ddb0",
  },
  {
    id: "parachute",
    name: "Parachute",
    device: "Raffi Pocket",
    category: "Handhelds",
    description: "Time your jump. Avoid the helicopters. Stick the landing.",
    icon: "🪂",
    color: "#d4ddea",
  },
  {
    id: "brickbreaker",
    name: "Brick Breaker",
    device: "Raffi Pocket",
    category: "Handhelds",
    description: "BlackBerry-inspired brickbreaking. 34 original boards, capsules, lasers and rockets.",
    icon: "🧱",
    color: "#e8c4b2",
  },
  {
    id: "minesweeper",
    name: "Minesweeper",
    device: "Desktop PC",
    category: "Desktop & arcade",
    description: "Read the numbers. Flag the mines.",
    icon: "💣",
    color: "#d0d2d4",
  },
  {
    id: "block-party-brawl",
    name: "Block Party Brawl",
    device: "Arcade",
    category: "Originals",
    description: "X-Men arcade-inspired street brawling. Clear a Lower East Side block and bring the sound system back.",
    icon: "🥊",
    color: "#e8d49a",
  },
  {
    id: "dockyard",
    name: "Dockyard",
    device: "Harbor strategy",
    category: "Originals",
    description: "Age of Empires-inspired harbor strategy. Salvage, build, and defend your dock.",
    icon: "⚓",
    color: "#d9c6a7",
  },
  {
    id: "signal-lost",
    name: "Signal Lost",
    device: "Pulse blaster",
    category: "Originals",
    description: "Doom-inspired action. Take back an East Side substation from rogue speaker drones.",
    icon: "📡",
    color: "#d9bcc7",
  },
  {
    id: "dead-wax",
    name: "Dead Wax",
    device: "Raffi Pocket",
    category: "Originals",
    description: "Pocket noir in four shades of green. Dive in slow motion through four rainy tracks to win back a stolen test pressing.",
    icon: "💿",
    color: "#c9d9a4",
  },
]

const WEB_GAMES: WebGame[] = [
  {
    id: "def-jam-fight-for-ny",
    name: "Def Jam: Fight for NY",
    device: "defjamfightforny.fun",
    category: "On the web",
    description: "The 2004 hip-hop brawler. Underground fights across New York with a rap-legend roster.",
    icon: "🎤",
    color: "#d7c0a6",
    url: "https://defjamfightforny.fun/",
  },
  {
    id: "pes-6",
    name: "Pro Evolution Soccer 6",
    device: "pes6.optijuegos.net",
    category: "On the web",
    description: "PES 6, the 2006 football classic. Still the one people argue about.",
    icon: "🥅",
    color: "#b9d3b4",
    url: "https://pes6.optijuegos.net/",
  },
]

// Canvas games need a definite viewport height. Device-shaped games keep their
// intrinsic height and a top-aligned scroll origin so every control is reachable.
const VIEWPORT_GAMES = new Set<GameId>([
  "signal-lost",
  "dead-wax",
  "block-party-brawl",
  "borough-gp",
  "dockyard",
  "overtime",
  "brickbreaker",
])
const CATEGORIES = ["All games", "Originals", "Handhelds", "Desktop & arcade", "On the web"] as const

function prefersImmersiveGames() {
  return typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches
}

const floatingButton = {
  minHeight: 44,
  minWidth: 44,
  padding: "6px 12px",
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  fontSize: 13,
  fontWeight: 700,
  color: "#f4ecd8",
  background: "rgba(16, 24, 32, 0.78)",
  border: "1px solid rgba(244, 236, 216, 0.35)",
  borderRadius: 999,
  backdropFilter: "blur(6px)",
} as const

// Expanded games float Back/Exit (left) and minimize/close (right) at the top;
// reserve that strip so no game header sits underneath them.
const FLOATING_CHROME_INSET = "calc(env(safe-area-inset-top, 0px) + 60px)"

export default function GameSelector({ isOpen, onClose, onOpenWorld }: GameSelectorProps) {
  const [searchTerm, setSearchTerm] = useState("")
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>("All games")
  const [activeGame, setActiveGame] = useState<GameId | null>(null)
  const [leaderboardGame, setLeaderboardGame] = useState<GameId | null>(null)
  const [expanded, setExpanded] = useState(false)

  if (!isOpen) return null

  if (leaderboardGame) {
    return (
      <WindowShell key="game-scores" title="High scores" onClose={onClose} maxWidth="560px">
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", marginBottom: 14 }}>
          <button
            type="button"
            onClick={() => setLeaderboardGame(null)}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 5,
              minHeight: 44,
              padding: "6px 8px",
              color: "#294b67",
              fontSize: 13,
            }}
            className="hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700"
          >
            <ArrowLeft size={15} /> Game shelf
          </button>
          <select
            aria-label="Leaderboard game"
            value={leaderboardGame}
            onChange={(event) => setLeaderboardGame(event.target.value as GameId)}
            style={{
              flex: "1 1 180px",
              minWidth: 0,
              minHeight: 40,
              padding: "6px 9px",
              color: "#253c50",
              background: "#fff",
              border: "1px solid #a0b0b9",
              borderRadius: 4,
            }}
          >
            {GAMES.filter((game) => game.id !== "world").map((game) => (
              <option key={game.id} value={game.id}>
                {game.name}
              </option>
            ))}
          </select>
        </div>
        <Leaderboard key={leaderboardGame} gameName={leaderboardGame} />
      </WindowShell>
    )
  }

  if (activeGame) {
    const game = GAMES.find((candidate) => candidate.id === activeGame)!
    const GameComponent = GAME_COMPONENTS[activeGame]
    const viewport = VIEWPORT_GAMES.has(activeGame)
    return (
      <WindowShell
        key={`game-${activeGame}`}
        title={`${game.name} — ${game.device}`}
        onClose={onClose}
        closeOnEscape={false}
        fill={viewport}
        fullBleed={viewport}
        compact={viewport}
        immersive={expanded}
        maxWidth={
          activeGame === "borough-gp" || activeGame === "overtime"
            ? "1160px"
            : activeGame === "brickbreaker"
              ? "740px"
              : game.category === "Handhelds"
                ? "560px"
                : "1024px"
        }
      >
        {expanded ? (
          <div
            role="toolbar"
            aria-label="Game controls"
            style={{
              position: "absolute",
              zIndex: 20,
              top: "calc(env(safe-area-inset-top, 0px) + 8px)",
              left: "calc(env(safe-area-inset-left, 0px) + 8px)",
              display: "flex",
              gap: 8,
            }}
          >
            <button
              type="button"
              onClick={() => { setExpanded(false); setActiveGame(null) }}
              style={floatingButton}
              className="focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-300"
            >
              <ArrowLeft size={16} /> Back
            </button>
            <button
              type="button"
              aria-label="Exit expanded view"
              onClick={() => setExpanded(false)}
              style={floatingButton}
              className="focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-300"
            >
              <Minimize2 size={16} />
            </button>
          </div>
        ) : (
          <GameShelfNav onBack={() => { setExpanded(false); setActiveGame(null) }} compact={viewport}>
            <button
              type="button"
              aria-pressed={expanded}
              onClick={() => setExpanded(!expanded)}
              className="hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700"
              style={{ minHeight: 44, padding: "4px 9px", display: "inline-flex", alignItems: "center", gap: 5, color: "#294b67", fontSize: 12, borderRadius: 3 }}
            >
              {expanded ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
              {expanded ? "Exit expanded view" : "Expand game"}
            </button>
          </GameShelfNav>
        )}
        {viewport ? (
          <div
            className="game-surface"
            style={{
              display: "flex",
              flexDirection: "column",
              flex: "1 1 auto",
              minHeight: 0,
              position: "relative",
              overflowY: "auto",
              paddingTop: expanded ? FLOATING_CHROME_INSET : undefined,
            }}
          >
            <GameComponent />
          </div>
        ) : (
          <div
            className="game-surface"
            style={{
              position: "relative",
              display: "flex",
              width: "100%",
              minHeight: 360,
              alignItems: "flex-start",
              justifyContent: "center",
              paddingTop: expanded ? FLOATING_CHROME_INSET : 12,
            }}
          >
            <GameComponent />
          </div>
        )}
      </WindowShell>
    )
  }

  const query = searchTerm.trim().toLowerCase()
  const filtered = [...GAMES, ...WEB_GAMES].filter(
    (game) =>
      (category === "All games" || game.category === category) &&
      `${game.name} ${game.device} ${game.description}`.toLowerCase().includes(query),
  )

  return (
    <WindowShell key="game-picker" title="Games" onClose={onClose} maxWidth="820px">
      <div
        style={{ color: "#34434d", fontFamily: "'Trebuchet MS', Arial, sans-serif", padding: "clamp(4px, 2vw, 12px)" }}
      >
        <header style={{ display: "flex", alignItems: "center", gap: 15, marginBottom: 20 }}>
          <div
            style={{
              position: "relative",
              flexShrink: 0,
              width: 66,
              height: 74,
              borderRadius: "7px 7px 17px 7px",
              background: "#dedfd5",
              boxShadow: "inset 2px 2px 0 #f9f9ed, inset -3px -3px 0 #b1b6b0, 2px 3px 0 #d7d9d6",
              padding: "10px 9px",
            }}
            aria-hidden="true"
          >
            <div
              style={{
                background: "#8f9b70",
                border: "5px solid #657071",
                borderRadius: "3px 3px 7px 3px",
                height: 36,
                display: "grid",
                placeItems: "center",
              }}
            >
              <Gamepad2 size={21} color="#344833" />
            </div>
            <span
              style={{ position: "absolute", bottom: 7, left: 12, fontWeight: 900, color: "#606969", fontSize: 17 }}
            >
              +
            </span>
            <span
              style={{
                position: "absolute",
                bottom: 9,
                right: 10,
                fontWeight: 900,
                letterSpacing: 2,
                color: "#934b70",
                fontSize: 14,
              }}
            >
              ••
            </span>
          </div>
          <div>
            <h2
              style={{
                margin: 0,
                fontSize: "clamp(24px, 5vw, 32px)",
                fontWeight: 900,
                letterSpacing: "-1px",
                lineHeight: 1.05,
              }}
            >
              Pick up and play.
            </h2>
            <p style={{ margin: "7px 0 0", fontSize: 13, color: "#63727a" }}>
              Old favorites. A few experiments. One more round.
            </p>
          </div>
        </header>

        <button
          type="button"
          onClick={() => setLeaderboardGame("snake")}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 7,
            minHeight: 40,
            marginBottom: 14,
            padding: "8px 12px",
            border: "1px solid #b6a26d",
            borderRadius: 4,
            background: "#f3e7bd",
            color: "#574725",
            fontSize: 13,
            fontWeight: 700,
          }}
          className="hover:brightness-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700"
        >
          <Trophy size={17} /> High scores
        </button>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            background: "#f4f5f0",
            border: "1px solid #bbc5c6",
            borderRadius: 5,
            padding: "0 11px",
            marginBottom: 12,
          }}
        >
          <Search size={17} aria-hidden="true" color="#66757b" />
          <input
            type="search"
            aria-label="Search games"
            placeholder="Find a game or device"
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            style={{
              minWidth: 0,
              width: "100%",
              background: "transparent",
              border: 0,
              padding: "11px 0",
              fontSize: 13,
              color: "#34434d",
            }}
            className="focus:outline-none"
          />
        </div>
        <div
          role="group"
          aria-label="Game categories"
          style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 18 }}
        >
          {CATEGORIES.map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={category === item}
              onClick={() => setCategory(item)}
              style={{
                padding: "7px 10px",
                minHeight: 34,
                borderRadius: 4,
                border: `1px solid ${category === item ? "#64766a" : "#c5cbc4"}`,
                background: category === item ? "#d5dfbb" : "#f4f5ef",
                color: category === item ? "#344930" : "#53636c",
                fontSize: 12,
                fontWeight: category === item ? 700 : 400,
                boxShadow: category === item ? "inset 0 1px 2px #51694125" : "0 1px 0 #d7dcd4",
              }}
              className="tap-target hover:brightness-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            >
              {item}
            </button>
          ))}
        </div>

        <div
          style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))", gap: 12 }}
        >
          {filtered.map((game) => {
            const cardStyle = {
              position: "relative",
              display: "flex",
              alignItems: "stretch",
              gap: 0,
              minWidth: 0,
              padding: 7,
              textAlign: "left",
              background: "#e6e7df",
              border: "1px solid #b1bab5",
              borderRadius: "7px 7px 14px 7px",
              boxShadow: "inset 1px 1px 0 #fff, inset -2px -2px 0 #ced2c8, 0 3px 0 #c3c9c0",
            } as const
            const cardClass =
              "hover:brightness-105 active:translate-y-px focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            const body = (
              <>
                <div
                  aria-hidden="true"
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                    width: 65,
                    minHeight: 95,
                    background: game.color,
                    border: "1px solid #89968e70",
                    borderRadius: "3px 0 0 3px",
                    fontSize: 34,
                  }}
                >
                  {game.icon}
                </div>
                <div
                  style={{
                    flex: 1,
                    minWidth: 0,
                    padding: "9px 10px",
                    background: "#f9f8ed",
                    border: "1px solid #bec4b9",
                    borderLeft: 0,
                    borderRadius: "0 3px 6px 0",
                  }}
                >
                  <span
                    style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 10, color: "#687972", marginBottom: 4 }}
                  >
                    {game.device}
                    {"url" in game && <ExternalLink size={11} aria-hidden="true" />}
                  </span>
                  <span
                    style={{
                      display: "block",
                      fontSize: 15,
                      fontWeight: 900,
                      lineHeight: 1.1,
                      color: "#344c55",
                      marginBottom: 5,
                    }}
                  >
                    {game.name}
                  </span>
                  <span style={{ display: "block", fontSize: 11, lineHeight: 1.4, color: "#68747a" }}>
                    {game.description}
                  </span>
                </div>
              </>
            )
            if ("url" in game) {
              return (
                <a
                  key={game.id}
                  href={game.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Play ${game.name} on ${game.device} (opens in a new tab)`}
                  style={{ ...cardStyle, textDecoration: "none" }}
                  className={cardClass}
                >
                  {body}
                </a>
              )
            }
            return (
              <button
                key={game.id}
                type="button"
                onClick={() => {
                  if (game.id === "world") {
                    if (onOpenWorld) onOpenWorld()
                    else window.location.assign("/?app=world")
                  } else {
                    setExpanded(prefersImmersiveGames())
                    setActiveGame(game.id)
                  }
                }}
                aria-label={`Play ${game.name}`}
                style={cardStyle}
                className={cardClass}
              >
                {body}
              </button>
            )
          })}
        </div>
        {filtered.length === 0 && (
          <div role="status" style={{ padding: "30px 12px", textAlign: "center", fontSize: 13 }}>
            No games match. Try another search or choose All games.
          </div>
        )}
      </div>
    </WindowShell>
  )
}
