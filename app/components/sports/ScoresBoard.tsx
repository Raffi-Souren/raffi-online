"use client"

import type { ReactNode } from "react"
import { RotateCw } from "lucide-react"
import { SCORES_TEAMS, boxScore, opponent, playedLabel, scoreLine, spokenScore, whenLabel, type Game, type TeamScores } from "@/lib/sports"
import type { useSports } from "./useSports"

const teamOf = (id: string) => SCORES_TEAMS.find((team) => team.id === id)!
const updated = (at: number) => new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" }).format(new Date(at))
const focus = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"

const RESULT = {
  W: { label: "Won", background: "#1f7a44" },
  L: { label: "Lost", background: "#b42f20" },
  D: { label: "Drew", background: "#5b6470" },
} as const

function Badge({ id }: { id: string }) {
  const team = teamOf(id)
  return (
    <span
      aria-hidden="true"
      style={{ width: 38, height: 38, flexShrink: 0, display: "grid", placeItems: "center", borderRadius: 6, background: team.colors[0], boxShadow: `inset 0 -4px 0 ${team.colors[1]}, inset 0 0 0 1px rgba(0, 0, 0, 0.12)`, color: "#ffffff", fontSize: 11, fontWeight: 800, letterSpacing: ".04em", paddingBottom: 3 }}
    >
      {team.badge}
    </span>
  )
}

function Line({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "36px minmax(0, 1fr)", alignItems: "baseline", gap: 8, minHeight: 22 }}>
      <dt style={{ color: "#6b7280", fontSize: 10, fontWeight: 700, letterSpacing: ".12em" }}>{label}</dt>
      <dd style={{ margin: 0, minWidth: 0, color: "#2a2f36", fontSize: 13, lineHeight: 1.45 }}>{children}</dd>
    </div>
  )
}

const dim = (text: string | null | undefined) => (text ? <span style={{ color: "#6b7280" }}> · {text}</span> : null)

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
      <span style={{ color: "#14181e", fontWeight: 800, fontVariantNumeric: "tabular-nums" }}>{scoreLine(game) || game.status}</span>{" "}
      {opponent(game)}
      {dim(game.competition)}
      {dim(playedLabel(game.at, now))}
    </>
  )
}

function Next({ game, now }: { game: Game; now: number }) {
  return (
    <>
      <span style={{ color: "#14181e", fontWeight: 700 }}>{opponent(game)}</span>
      {dim(whenLabel(game.at, now))}
      {dim(game.competition)}
      {dim(game.tv)}
    </>
  )
}

/** A game on now: a strip of stadium board in the paper. */
function Live({ team, game }: { team: TeamScores; game: Game }) {
  return (
    <div
      data-scores-live="true"
      role="group"
      aria-label={`Live: ${spokenScore(team, game)}`}
      style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "4px 10px", margin: "9px 0 2px", padding: "8px 10px", borderRadius: 5, background: "#14181e" }}
    >
      <span style={{ display: "inline-flex", alignItems: "center", gap: 6, color: "#ff6b57", fontSize: 10.5, fontWeight: 800, letterSpacing: ".14em" }}>
        <span className="scores-live-dot" aria-hidden="true" />
        LIVE
      </span>
      <span style={{ color: "#ffb000", fontSize: 21, lineHeight: 1, fontWeight: 800, fontVariantNumeric: "tabular-nums", letterSpacing: ".02em" }}>{scoreLine(game)}</span>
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
    <article data-scores-team={team.id} data-live={team.live ? "true" : undefined} aria-labelledby={`scores-${team.id}`} style={{ padding: "12px 2px", borderTop: "1px solid #e6e1d6" }}>
      <header style={{ display: "flex", alignItems: "center", gap: 11 }}>
        <Badge id={team.id} />
        <div style={{ minWidth: 0 }}>
          <h4 id={`scores-${team.id}`} style={{ margin: 0, color: "#14181e", fontSize: 15, lineHeight: 1.2, fontWeight: 800 }}>{team.name}</h4>
          <p style={{ margin: "2px 0 0", color: "#6b7280", fontSize: 11.5, lineHeight: 1.35 }}>{subtitle}</p>
        </div>
      </header>
      {team.live && <Live team={team} game={team.live} />}
      {team.ok ? (
        <dl style={{ display: "grid", gap: 2, margin: "8px 0 0 49px" }}>
          <Line label="LAST">{team.last ? <Last game={team.last} now={now} /> : <span style={{ color: "#6b7280" }}>No results yet</span>}</Line>
          {/* While a game is on, a next game shows only once it's known. */}
          {(team.next || !team.live) && (
            <Line label="NEXT">{team.next ? <Next game={team.next} now={now} /> : <span style={{ color: "#6b7280" }}>Nothing scheduled yet</span>}</Line>
          )}
        </dl>
      ) : (
        <p style={{ margin: "8px 0 0 49px", color: "#6b7280", fontSize: 12.5 }}>Didn’t come in this time.</p>
      )}
    </article>
  )
}

/**
 * The Scores section of RAF DAILY: Raf's teams, from New York to Yerevan.
 * It closes the paper after the stories, and has a section chip of its own.
 * Whatever is on now comes first with its score; every team shows its last
 * result and next game.
 */
export default function ScoresBoard({ sports, closing = false }: {
  sports: ReturnType<typeof useSports>
  /** At the end of the whole paper, after the stories, rather than a section on its own. */
  closing?: boolean
}) {
  const { status, payload, retry } = sports
  const now = Date.now()
  const teams = payload?.teams ?? []
  // Games on now come first; otherwise the teams keep Raf's order.
  const ordered = [...teams.filter((team) => team.live), ...teams.filter((team) => !team.live)]
  const liveCount = teams.filter((team) => team.live).length

  return (
    <section aria-labelledby="news-scores" data-scores-board={status} data-scores-closing={closing || undefined} style={closing ? { marginTop: 18, paddingTop: 4, borderTop: "3px double #2a2f36" } : { marginTop: 8 }}>
      <h3 id="news-scores" style={{ margin: "6px 0 0", display: "flex", alignItems: "center", gap: 7, minHeight: 32, fontSize: 10.5, letterSpacing: ".12em", textTransform: "uppercase", color: "#14181e" }}>
        <span aria-hidden="true" style={{ width: 9, height: 9, borderRadius: 2, background: "#e09a00" }} />
        Scores
        {liveCount > 0 && <span style={{ color: "#c2410c" }}>· {liveCount} on now</span>}
        {payload && <span style={{ fontWeight: 400, color: "#6b7280", letterSpacing: ".06em" }}>· Updated {updated(payload.generatedAt)}</span>}
        <button
          type="button"
          onClick={retry}
          aria-label="Refresh scores"
          title="Refresh"
          className={focus}
          style={{ marginLeft: "auto", width: 32, height: 32, flexShrink: 0, display: "grid", placeItems: "center", borderRadius: 4, border: "1px solid #d6d0c2", background: "#ffffff", color: "#2a2f36", cursor: "pointer" }}
        >
          <RotateCw size={13} aria-hidden="true" />
        </button>
      </h3>

      {status === "loading" && !teams.length && (
        <div aria-busy="true" aria-label="Loading scores" className="news-skeleton">
          {SCORES_TEAMS.map((team) => (
            <div key={team.id} style={{ display: "flex", gap: 11, padding: "13px 2px", borderTop: "1px solid #e6e1d6" }}>
              <span style={{ display: "block", width: 38, height: 38, borderRadius: 6, flexShrink: 0 }} />
              <div style={{ flex: 1, display: "grid", gap: 8, alignContent: "center" }}>
                <span style={{ display: "block", height: 13, width: "38%", borderRadius: 3 }} />
                <span style={{ display: "block", height: 10, width: "70%", borderRadius: 3 }} />
              </div>
            </div>
          ))}
        </div>
      )}

      {status === "error" && !teams.length && (
        <div role="status" style={{ padding: "28px 8px", textAlign: "center", color: "#3c4450", fontSize: 13, lineHeight: 1.5 }}>
          <p style={{ margin: 0 }}>The scores didn’t come in. Try again in a bit.</p>
          <button
            type="button"
            onClick={retry}
            className={focus}
            style={{ marginTop: 12, display: "inline-flex", alignItems: "center", gap: 6, minHeight: 40, padding: "0 14px", borderRadius: 3, border: "1px solid #7f9db9", background: "#f5f4ec", color: "#163f77", fontSize: 12, cursor: "pointer", fontFamily: "inherit" }}
          >
            <RotateCw size={13} aria-hidden="true" />
            Try again
          </button>
        </div>
      )}

      {ordered.map((team) => <TeamRow key={team.id} team={team} now={now} />)}
    </section>
  )
}

/**
 * The box on the front page: what's on now and last night's results, one line
 * a game. A quiet day has no box. The whole strip opens the Scores section.
 */
export function BoxScore({ sports, onOpen }: { sports: ReturnType<typeof useSports>; onOpen: () => void }) {
  const lines = boxScore(sports.payload?.teams ?? [], Date.now())
  if (!lines.length) return null
  return (
    <button
      type="button"
      data-news-box={lines.length}
      onClick={onOpen}
      aria-label={`Scores: ${lines.map((line) => line.text).join(". ")}. Open the scores.`}
      className={focus}
      style={{ display: "flex", alignItems: "baseline", flexWrap: "wrap", gap: "4px 14px", width: "100%", margin: "10px 0 2px", padding: "9px 12px", borderRadius: 5, border: "none", background: "#14181e", color: "#f4f1e8", fontFamily: "inherit", fontSize: 12.5, lineHeight: 1.45, textAlign: "left", cursor: "pointer" }}
    >
      <span style={{ color: "#ffb000", fontSize: 10, fontWeight: 800, letterSpacing: ".14em" }}>THE BOX</span>
      {lines.map((line) => (
        <span key={`${line.teamId}-${line.game.id}`} style={{ display: "inline-flex", alignItems: "center", gap: 6, fontWeight: 700 }}>
          {line.live && <span className="scores-live-dot" aria-hidden="true" />}
          <span>
            {line.team} <span style={{ color: line.live ? "#ffb000" : line.game.result === "W" ? "#7fd69b" : line.game.result === "L" ? "#ff9a8a" : "#d5dae2", fontVariantNumeric: "tabular-nums" }}>{scoreLine(line.game)}</span>{" "}
            <span style={{ fontWeight: 400, color: "#d5dae2" }}>{opponent(line.game)}{line.live ? ` · ${line.game.status}` : ""}</span>
          </span>
        </span>
      ))}
      <span aria-hidden="true" style={{ marginLeft: "auto", color: "#ffd27a", fontSize: 11 }}>All scores →</span>
    </button>
  )
}
