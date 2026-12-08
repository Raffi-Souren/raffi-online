/**
 * SCORES: Raf's teams, live, last and next, from ESPN's public site feed.
 * Everything here is pure so it can be tested on saved responses; the route
 * in app/api/sports does the fetching, and only it ever talks to ESPN.
 *
 * The feed is unofficial and undocumented, so every read is defensive: a
 * field that moves or goes missing drops that game or team, never the window.
 */

export type Sport = "basketball" | "baseball" | "football" | "soccer"

export interface ScoresTeam {
  id: string
  name: string
  sport: Sport
  /** ESPN's league path. Soccer uses "all", which covers every competition a club or country plays in. */
  league: string
  espnId: string
  /** What they play in, for the row's subtitle. */
  competition: string
  /** Primary and secondary colour, for the row's badge. */
  colors: readonly [string, string]
  /** Two or three letters on the badge. */
  badge: string
}

/** In the order Raf named them. */
export const SCORES_TEAMS: readonly ScoresTeam[] = [
  { id: "knicks", name: "Knicks", sport: "basketball", league: "nba", espnId: "18", competition: "NBA", colors: ["#006bb6", "#f58426"], badge: "NYK" },
  { id: "mets", name: "Mets", sport: "baseball", league: "mlb", espnId: "21", competition: "MLB", colors: ["#002d72", "#ff5910"], badge: "NYM" },
  { id: "jets", name: "Jets", sport: "football", league: "nfl", espnId: "20", competition: "NFL", colors: ["#125740", "#ffffff"], badge: "NYJ" },
  { id: "inter", name: "Inter", sport: "soccer", league: "all", espnId: "110", competition: "Serie A", colors: ["#0b1f8f", "#111111"], badge: "INT" },
  { id: "liverpool", name: "Liverpool", sport: "soccer", league: "all", espnId: "364", competition: "Premier League", colors: ["#c8102e", "#f6eb61"], badge: "LIV" },
  { id: "usa", name: "USA", sport: "soccer", league: "all", espnId: "660", competition: "Men’s national team", colors: ["#0a3161", "#b31942"], badge: "USA" },
  { id: "armenia", name: "Armenia", sport: "soccer", league: "all", espnId: "579", competition: "Men’s national team", colors: ["#d90012", "#f2a800"], badge: "ARM" },
]

const BASE = "https://site.api.espn.com/apis/site/v2/sports"

/** The team's games this season (soccer: its recent results, every competition) and its page (record, standing, next game). */
export function teamUrls(team: ScoresTeam): { schedule: string; page: string } {
  const root = `${BASE}/${team.sport}/${team.league}/teams/${team.espnId}`
  return { schedule: `${root}/schedule`, page: root }
}

/** A past season's games, for a team between seasons. */
export function seasonUrl(team: ScoresTeam, year: number): string {
  return `${teamUrls(team).schedule}?season=${year}`
}

// ------------------------------------------------------------------ games ---

export type GameState = "pre" | "live" | "final"

export interface GameSide {
  name: string
  abbr: string
  /** Null before the game. */
  score: string | null
  /** Penalties, when a draw went to a shootout. */
  shootout: number | null
}

export interface Game {
  id: string
  at: number
  state: GameState
  /** ESPN's own short status: "Final", "FT", "FT-Pens", "4:14 - 3rd", "67'". */
  status: string
  /** The competition when it's worth saying: the cup or league for soccer, the postseason or spring training elsewhere. */
  competition: string | null
  home: boolean
  us: GameSide
  them: GameSide
  /** For a finished game: won, lost or drew. Null for a postponed or abandoned one. */
  result: "W" | "L" | "D" | null
  venue: string | null
  tv: string | null
}

type Loose = Record<string, unknown>
const obj = (value: unknown): Loose | null => (value && typeof value === "object" && !Array.isArray(value) ? (value as Loose) : null)
const arr = (value: unknown): unknown[] => (Array.isArray(value) ? value : [])
const str = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value.trim() : null)
const num = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) ? value : null)

function side(competitor: Loose): GameSide {
  const team = obj(competitor.team) ?? {}
  const score = competitor.score
  const scored = obj(score)
  return {
    name: str(team.shortDisplayName) ?? str(team.displayName) ?? str(team.location) ?? "TBD",
    abbr: str(team.abbreviation) ?? "",
    score: scored ? str(scored.displayValue) ?? (num(scored.value) !== null ? String(num(scored.value)) : null) : str(score),
    shootout: scored ? num(scored.shootoutScore) : null,
  }
}

const REGULAR = new Set(["regular season", "regular"])

/** One ESPN event, from our side. Null when it isn't readable or doesn't involve the team. */
export function parseGame(raw: unknown, espnId: string): Game | null {
  const event = obj(raw)
  if (!event) return null
  const id = str(event.id)
  const at = Date.parse(str(event.date) ?? "")
  const competition = obj(arr(event.competitions)[0])
  if (!id || !Number.isFinite(at) || !competition) return null
  const competitors = arr(competition.competitors).map(obj).filter((entry): entry is Loose => entry !== null)
  const ours = competitors.find((entry) => str(entry.id) === espnId || str(obj(entry.team)?.id) === espnId)
  const theirs = competitors.find((entry) => entry !== ours)
  if (!ours || !theirs) return null

  const status = obj(competition.status) ?? {}
  const type = obj(status.type) ?? {}
  const espnState = str(type.state)
  const state: GameState = espnState === "in" ? "live" : espnState === "post" ? "final" : "pre"
  const us = side(ours)
  const them = side(theirs)

  let result: Game["result"] = null
  if (state === "final" && type.completed === true && us.score !== null && them.score !== null) {
    if (ours.winner === true) result = "W"
    else if (theirs.winner === true) result = "L"
    else if (us.shootout !== null && them.shootout !== null && us.shootout !== them.shootout) result = us.shootout > them.shootout ? "W" : "L"
    else {
      const a = Number(us.score), b = Number(them.score)
      result = Number.isFinite(a) && Number.isFinite(b) ? (a > b ? "W" : a < b ? "L" : "D") : null
    }
  }

  const league = obj(event.league)
  const seasonType = str(obj(event.seasonType)?.name)
  const named = str(league?.shortName) ?? str(league?.name)
  const venue = str(obj(competition.venue)?.fullName)
  const tv = str(obj(obj(arr(competition.broadcasts)[0])?.media)?.shortName)
  return {
    id,
    at,
    state,
    status: str(type.shortDetail) ?? str(type.detail) ?? "",
    competition: named ?? (seasonType && !REGULAR.has(seasonType.toLowerCase()) ? seasonType : null),
    home: str(ours.homeAway) === "home",
    us,
    them,
    result,
    venue,
    tv,
  }
}

// ------------------------------------------------------------------ teams ---

export interface TeamScores {
  id: string
  name: string
  competition: string
  /** "12-10", "7-4-3" (W-D-L for soccer, as ESPN gives it). */
  record: string | null
  /** "3rd in Atlantic Division". */
  standing: string | null
  /** The season the record and standing are from: "2026-27", "2026". */
  season: string | null
  /** Between seasons: the record and standing are the last season's. */
  offSeason: boolean
  live: Game | null
  last: Game | null
  next: Game | null
  /** False when nothing about the team came in. */
  ok: boolean
}

const PROGRESS: Record<GameState, number> = { pre: 0, live: 1, final: 2 }

/** Every game in a schedule response and a team page's next event, deduplicated, oldest first. */
export function collectGames(responses: readonly unknown[], espnId: string): Game[] {
  const byId = new Map<string, Game>()
  for (const response of responses) {
    const root = obj(response)
    const events = [...arr(root?.events), ...arr(obj(root?.team)?.nextEvent)]
    for (const raw of events) {
      const game = parseGame(raw, espnId)
      if (!game) continue
      const seen = byId.get(game.id)
      // The same game from two places: keep whichever is further along.
      if (!seen || PROGRESS[game.state] >= PROGRESS[seen.state]) byId.set(game.id, game)
    }
  }
  return Array.from(byId.values()).sort((a, b) => a.at - b.at)
}

/**
 * The season to look back on when this one hasn't started (the Mets in
 * winter): a schedule with no finished games names the year before the one
 * it was asked for. Null when there's no need, or no way to tell.
 */
export function seasonToLookBack(schedule: unknown, espnId: string): number | null {
  const root = obj(schedule)
  if (!root) return null
  if (collectGames([schedule], espnId).some((game) => game.state === "final")) return null
  const requested = num(obj(root.requestedSeason)?.year) ?? num(obj(root.season)?.year)
  return requested ? requested - 1 : null
}

/** A game whose start has passed this long ago without a result is stale, not upcoming. */
const STALE_PRE = 6 * 3_600_000
const DAY = 86_400_000

/** One team's row: whatever is live, the latest result, the next game, and where they stand. */
export function summarizeTeam(team: ScoresTeam, responses: readonly unknown[], now: number): TeamScores {
  const games = collectGames(responses, team.espnId)
  // Both the team page and a schedule describe the team. The page's record is
  // the one in full; a schedule's summary stands in when the page has none.
  const about = responses.map((response) => obj(obj(response)?.team)).filter((entry): entry is Loose => entry !== null)
  const first = (read: (entry: Loose) => string | null) => about.map(read).find((value) => value !== null) ?? null
  const record = first((entry) => str(obj(arr(obj(entry.record)?.items)[0])?.summary)) ?? first((entry) => str(entry.recordSummary))
  const standing = first((entry) => str(entry.standingSummary))
  const live = games.filter((game) => game.state === "live").pop() ?? null
  const last = games.filter((game) => game.state === "final" && game.at <= now).pop() ?? null
  const next = games.find((game) => game.state === "pre" && game.at > now - STALE_PRE && game.id !== live?.id) ?? null
  return {
    id: team.id,
    name: team.name,
    competition: team.competition,
    record,
    standing,
    season: first((entry) => str(entry.seasonSummary)),
    // Six weeks since the last game and a month or more to the next.
    offSeason: !live && last !== null && now - last.at > 42 * DAY && (!next || next.at - now > 30 * DAY),
    live,
    last,
    next,
    ok: games.length > 0 || record !== null || standing !== null,
  }
}

export interface ScoresPayload {
  teams: TeamScores[]
  generatedAt: number
}

export function anyLive(teams: readonly TeamScores[]): boolean {
  return teams.some((team) => team.live)
}

/** How often the window asks again: every minute while a game is on, every five otherwise. */
export function refreshEvery(teams: readonly TeamScores[]): number {
  return anyLive(teams) ? 60_000 : 5 * 60_000
}

// -------------------------------------------------------------- display ---

const ZONE = "America/New_York"

function dayKey(at: number): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(at))
}

const clock = (at: number) => new Intl.DateTimeFormat("en-US", { timeZone: ZONE, hour: "numeric", minute: "2-digit" }).format(new Date(at))

/** "Today 6:00 PM", "Tomorrow 3:30 PM", "Wed 3:00 PM", "Dec 13, 3:30 PM", "Mar 25, 2027". New York time. */
export function whenLabel(at: number, now: number): string {
  const days = Math.round((Date.parse(dayKey(at)) - Date.parse(dayKey(now))) / 86_400_000)
  if (days === 0) return `Today ${clock(at)}`
  if (days === 1) return `Tomorrow ${clock(at)}`
  if (days > 1 && days < 7) return `${new Intl.DateTimeFormat("en-US", { timeZone: ZONE, weekday: "short" }).format(new Date(at))} ${clock(at)}`
  const sameYear = dayKey(at).slice(0, 4) === dayKey(now).slice(0, 4)
  if (days > 0 && sameYear) return `${new Intl.DateTimeFormat("en-US", { timeZone: ZONE, month: "short", day: "numeric" }).format(new Date(at))}, ${clock(at)}`
  return new Intl.DateTimeFormat("en-US", { timeZone: ZONE, month: "short", day: "numeric", ...(sameYear ? {} : { year: "numeric" }) }).format(new Date(at))
}

/** "Yesterday", "Wed", "Sep 27": when a finished game was played. */
export function playedLabel(at: number, now: number): string {
  const days = Math.round((Date.parse(dayKey(now)) - Date.parse(dayKey(at))) / 86_400_000)
  if (days <= 0) return "Today"
  if (days === 1) return "Yesterday"
  if (days < 7) return new Intl.DateTimeFormat("en-US", { timeZone: ZONE, weekday: "short" }).format(new Date(at))
  const sameYear = dayKey(at).slice(0, 4) === dayKey(now).slice(0, 4)
  return new Intl.DateTimeFormat("en-US", { timeZone: ZONE, month: "short", day: "numeric", ...(sameYear ? {} : { year: "numeric" }) }).format(new Date(at))
}

/** "vs Wizards" at home, "at Bucks" away. */
export function opponent(game: Game): string {
  return `${game.home ? "vs" : "at"} ${game.them.name}`
}

/** Our score first: "103–114", "2–2 (4–3 pens)". */
export function scoreLine(game: Game): string {
  if (game.us.score === null || game.them.score === null) return ""
  const pens = game.us.shootout !== null && game.them.shootout !== null ? ` (${game.us.shootout}–${game.them.shootout} pens)` : ""
  return `${game.us.score}–${game.them.score}${pens}`
}

/** For a screen reader and the welcome card: "Knicks 78, Wizards 71, 4:14 - 3rd". */
export function spokenScore(team: Pick<ScoresTeam, "name">, game: Game): string {
  return `${team.name} ${game.us.score ?? 0}, ${game.them.name} ${game.them.score ?? 0}, ${game.status}`
}

// ------------------------------------------------------------ the box ---

export interface BoxLine {
  teamId: string
  team: string
  game: Game
  live: boolean
  /** "Knicks lost 103–114 at Bucks", "Inter 2–1 vs Milan, 67'". */
  text: string
}

const VERB = { W: "won", L: "lost", D: "drew" } as const

/**
 * The front page's box: games on now, then anything finished today or last
 * night (New York days). Empty on a quiet day, and the paper leaves it out.
 */
export function boxScore(teams: readonly TeamScores[], now: number): BoxLine[] {
  const lines: BoxLine[] = []
  for (const team of teams) {
    if (team.live) {
      lines.push({ teamId: team.id, team: team.name, game: team.live, live: true, text: `${team.name} ${scoreLine(team.live)} ${opponent(team.live)}, ${team.live.status}` })
    }
  }
  const finals: BoxLine[] = []
  for (const team of teams) {
    const game = team.last
    if (!game || team.live?.id === game.id || !scoreLine(game)) continue
    const played = playedLabel(game.at, now)
    if (played !== "Today" && played !== "Yesterday") continue
    const verb = game.result ? VERB[game.result] : "played"
    finals.push({ teamId: team.id, team: team.name, game, live: false, text: `${team.name} ${verb} ${scoreLine(game)} ${opponent(game)}` })
  }
  finals.sort((a, b) => b.game.at - a.game.at)
  return [...lines, ...finals]
}
