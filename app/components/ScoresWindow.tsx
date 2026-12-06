"use client"

import type { ReactNode } from "react"
import { RotateCw } from "lucide-react"
import WindowShell from "../../components/ui/WindowShell"
import { SCORES_TEAMS, opponent, playedLabel, scoreLine, spokenScore, whenLabel, type Game, type TeamScores } from "@/lib/sports"
import { useSports } from "./sports/useSports"

interface ScoresWindowProps {
  isOpen: boolean
  onClose: () => void
}

const teamOf = (id: string) => SCORES_TEAMS.find((team) => team.id === id)!
const updated = (at: number) => new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" }).format(new Date(at))
const focus = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"

const RESULT = {
  W: { label: "Won", background: "#23854a" },
  L: { label: "Lost", background: "#b93a29" },
  D: { label: "Drew", background: "#5b6470" },
} as const

function Badge({ id }: { id: string }) {
  const team = teamOf(id)
  return (
    <span
      aria-hidden="true"
      className="scores-badge"
      style={{ width: 40, height: 40, flexShrink: 0, display: "grid", placeItems: "center", borderRadius: 7, background: team.colors[0], boxShadow: `inset 0 -4px 0 ${team.colors[1]}, inset 0 0 0 1px rgba(255, 255, 255, 0.16)`, color: "#ffffff", fontSize: 11.5, fontWeight: 800, letterSpacing: ".04em", paddingBottom: 3 }}
    >
      {team.badge}
    </span>
  )
}

function Line({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "38px minmax(0, 1fr)", alignItems: "baseline", gap: 8, minHeight: 22 }}>
      <dt style={{ color: "#8a968f", fontSize: 10, fontWeight: 700, letterSpacing: ".12em" }}>{label}</dt>
      <dd style={{ margin: 0, minWidth: 0, color: "#d9dfd9", fontSize: 13, lineHeight: 1.45 }}>{children}</dd>
    </div>
  )
}

const dim = (text: string | null | undefined) => text ? <span style={{ color: "#8a968f" }}> · {text}</span> : null

function Last({ game, now }: { game: Game; now: number }) {
  const result = game.result ? RESULT[game.result] : null
  return (
    <>
      {result && (
        <span title={result.label} style={{ display: "inline-grid", placeItems: "center", width: 18, height: 18, marginRight: 7, borderRadius: 4, background: result.background, color: "#ffffff", fontSize: 10.5, fontWeight: 800, verticalAlign: 1 }}>
          <span aria-hidden="true">{game.result}</span>
          <span className="sr-only">{result.label}</span>
        </span>
      )}
      <span style={{ color: "#ffffff", fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{scoreLine(game) || game.status}</span>{" "}
      {opponent(game)}
      {dim(game.competition)}
      {dim(playedLabel(game.at, now))}
    </>
  )
}

function Next({ game, now }: { game: Game; now: number }) {
  return (
    <>
      <span style={{ color: "#ffffff", fontWeight: 700 }}>{opponent(game)}</span>
      {dim(whenLabel(game.at, now))}
      {dim(game.competition)}
      {dim(game.tv)}
    </>
  )
}

function Live({ team, game }: { team: TeamScores; game: Game }) {
  return (
    <div
      data-scores-live="true"
      aria-label={`Live: ${spokenScore(team, game)}`}
      role="group"
      style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "4px 10px", margin: "9px 0 2px", padding: "8px 10px", borderRadius: 6, background: "#1b211d", boxShadow: "inset 0 0 0 1px #3a2f12" }}
    >
      <span style={{ display: "inline-flex", alignItems: "center", gap: 6, color: "#ff6b57", fontSize: 10.5, fontWeight: 800, letterSpacing: ".14em" }}>
        <span className="scores-live-dot" aria-hidden="true" />
        LIVE
      </span>
      <span style={{ color: "#ffb000", fontSize: 22, lineHeight: 1, fontWeight: 800, fontVariantNumeric: "tabular-nums", letterSpacing: ".02em" }}>{scoreLine(game)}</span>
      <span style={{ color: "#f4f1e8", fontSize: 13, fontWeight: 700 }}>{opponent(game)}</span>
      <span style={{ marginLeft: "auto", color: "#ffd27a", fontSize: 12, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{game.status}</span>
    </div>
  )
}

function TeamRow({ team, now }: { team: TeamScores; now: number }) {
  const about = [team.standing ?? team.competition, team.record].filter(Boolean).join(" · ")
  // In winter the Mets' record is last season's, and says so.
  const subtitle = team.offSeason && team.season && (team.standing || team.record) ? `${team.season} season: ${about}` : about
  return (
    <article data-scores-team={team.id} data-live={team.live ? "true" : undefined} aria-labelledby={`scores-${team.id}`} style={{ padding: "12px 4px 12px", borderTop: "1px solid #253029" }}>
      <header style={{ display: "flex", alignItems: "center", gap: 11 }}>
        <Badge id={team.id} />
        <div style={{ minWidth: 0 }}>
          <h3 id={`scores-${team.id}`} style={{ margin: 0, color: "#f4f1e8", fontSize: 15.5, lineHeight: 1.2, fontWeight: 800 }}>{team.name}</h3>
          <p style={{ margin: "2px 0 0", color: "#9aa59f", fontSize: 11.5, lineHeight: 1.35 }}>{subtitle}</p>
        </div>
      </header>
      {team.live && <Live team={team} game={team.live} />}
      {team.ok ? (
        <dl style={{ display: "grid", gap: 2, margin: "8px 0 0 51px" }}>
          <Line label="LAST">{team.last ? <Last game={team.last} now={now} /> : <span style={{ color: "#8a968f" }}>No results yet</span>}</Line>
          {/* While a game is on, a next game shows only once it's known. */}
          {(team.next || !team.live) && (
            <Line label="NEXT">{team.next ? <Next game={team.next} now={now} /> : <span style={{ color: "#8a968f" }}>Nothing scheduled yet</span>}</Line>
          )}
        </dl>
      ) : (
        <p style={{ margin: "8px 0 0 51px", color: "#8a968f", fontSize: 12.5 }}>Didn’t come in this time.</p>
      )}
    </article>
  )
}

/**
 * SCORES: Raf's teams, from New York to Yerevan. Whatever is on now sits at
 * the top with its score; every team shows its last result and next game.
 */
export default function ScoresWindow({ isOpen, onClose }: ScoresWindowProps) {
  const { status, payload, retry } = useSports(isOpen)
  if (!isOpen) return null

  const now = Date.now()
  const teams = payload?.teams ?? []
  // Games on now come first; otherwise the teams keep Raf's order.
  const ordered = [...teams.filter((team) => team.live), ...teams.filter((team) => !team.live)]
  const liveCount = teams.filter((team) => team.live).length

  return (
    <WindowShell title="SCORES" onClose={onClose} maxWidth="560px">
      {/* The board runs edge to edge, under the window's usual padding. */}
      <div data-scores-window="true" data-scores-status={status} style={{ margin: "-1rem", background: "#0e1311", color: "#d9dfd9", padding: "0 12px 12px" }}>
        <header className="scores-board" style={{ display: "flex", alignItems: "center", gap: 10, margin: "0 -12px", padding: "14px 16px 12px", borderBottom: "2px solid #ffb000" }}>
          <div style={{ minWidth: 0 }}>
            <h2 style={{ margin: 0, color: "#ffb000", fontSize: 22, lineHeight: 1, fontWeight: 800, letterSpacing: ".18em" }}>SCORES</h2>
            <p style={{ margin: "6px 0 0", color: "#9aa59f", fontSize: 10.5, fontWeight: 700, letterSpacing: ".1em", textTransform: "uppercase" }}>
              {liveCount ? <span style={{ color: "#ff6b57" }}>{liveCount} on now</span> : "Raf’s teams"}
              {payload && <span> · Updated {updated(payload.generatedAt)}</span>}
            </p>
          </div>
          <button
            type="button"
            onClick={retry}
            aria-label="Refresh scores"
            title="Refresh"
            className={focus}
            style={{ marginLeft: "auto", width: 40, height: 40, flexShrink: 0, display: "grid", placeItems: "center", borderRadius: 6, border: "1px solid #3a463f", background: "#18201b", color: "#d9dfd9", cursor: "pointer" }}
          >
            <RotateCw size={15} aria-hidden="true" />
          </button>
        </header>

        {status === "loading" && !teams.length && (
          <div aria-busy="true" aria-label="Loading scores" className="scores-skeleton">
            {SCORES_TEAMS.map((team) => (
              <div key={team.id} style={{ display: "flex", gap: 11, padding: "13px 4px", borderTop: "1px solid #253029" }}>
                <span style={{ width: 40, height: 40, borderRadius: 7, flexShrink: 0 }} />
                <div style={{ flex: 1, display: "grid", gap: 8, alignContent: "center" }}>
                  <span style={{ height: 13, width: "38%", borderRadius: 3 }} />
                  <span style={{ height: 10, width: "70%", borderRadius: 3 }} />
                </div>
              </div>
            ))}
          </div>
        )}

        {status === "error" && !teams.length && (
          <div role="status" style={{ padding: "30px 8px", textAlign: "center", color: "#c4ccc6", fontSize: 13, lineHeight: 1.5 }}>
            <p style={{ margin: 0 }}>The scores didn’t come in. Try again in a bit.</p>
            <button
              type="button"
              onClick={retry}
              className={focus}
              style={{ marginTop: 12, display: "inline-flex", alignItems: "center", gap: 6, minHeight: 40, padding: "0 14px", borderRadius: 6, border: "1px solid #3a463f", background: "#18201b", color: "#ffb000", fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}
            >
              <RotateCw size={13} aria-hidden="true" />
              Try again
            </button>
          </div>
        )}

        {ordered.map((team) => <TeamRow key={team.id} team={team} now={now} />)}

        <footer style={{ marginTop: 4, paddingTop: 10, borderTop: "1px solid #253029", color: "#8a968f", fontSize: 10.5, lineHeight: 1.55 }}>
          Scores from ESPN. Times are New York time. Updates every minute while a game is on.
        </footer>
      </div>
    </WindowShell>
  )
}
