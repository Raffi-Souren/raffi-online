import { NextResponse } from "next/server"
import { unstable_cache } from "next/cache"
import { SCORES_TEAMS, seasonToLookBack, seasonUrl, summarizeTeam, teamUrls, type ScoresPayload, type ScoresTeam, type TeamScores } from "@/lib/sports"

export const dynamic = "force-dynamic"
export const maxDuration = 20

// A generic reader name; ESPN doesn't need to know whose site is asking.
const HEADERS = { "user-agent": "Mozilla/5.0 (compatible; ScoreReader/1.0)", accept: "application/json" }
const MAX_BYTES = 4_000_000

async function readJson(url: string): Promise<unknown> {
  const response = await fetch(url, { headers: HEADERS, cache: "no-store", redirect: "follow", signal: AbortSignal.timeout(7000) })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  const text = await response.text()
  if (text.length > MAX_BYTES) throw new Error("too big")
  return JSON.parse(text)
}

/** One team: this season's games and its page together, and last season's games when this one hasn't started. */
async function readTeam(team: ScoresTeam, now: number): Promise<TeamScores> {
  const urls = teamUrls(team)
  const [schedule, page] = await Promise.allSettled([readJson(urls.schedule), readJson(urls.page)])
  const responses: unknown[] = []
  if (schedule.status === "fulfilled") responses.push(schedule.value)
  if (page.status === "fulfilled") responses.push(page.value)
  const lookBack = schedule.status === "fulfilled" ? seasonToLookBack(schedule.value, team.espnId) : null
  if (lookBack) {
    try {
      responses.push(await readJson(seasonUrl(team, lookBack)))
    } catch {
      // Last season is a nice-to-have; the next game still shows.
    }
  }
  return summarizeTeam(team, responses, now)
}

/**
 * Every team, read once a minute at most however many people have the window
 * open. A team that doesn't come in shows as unavailable; if none come in,
 * nothing is kept, so the next request tries again.
 */
const gather = unstable_cache(
  async (): Promise<ScoresPayload> => {
    const now = Date.now()
    const results = await Promise.allSettled(SCORES_TEAMS.map((team) => readTeam(team, now)))
    const teams = results.map((result, index) =>
      result.status === "fulfilled"
        ? result.value
        : summarizeTeam(SCORES_TEAMS[index], [], now),
    )
    if (!teams.some((team) => team.ok)) throw new Error("no scores")
    return { teams, generatedAt: now }
  },
  ["raffi-sports-v1"],
  { revalidate: 60, tags: ["sports"] },
)

export async function GET() {
  try {
    const payload = await gather()
    return NextResponse.json(payload, { headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=120" } })
  } catch {
    return NextResponse.json(
      { teams: [], generatedAt: Date.now(), error: "The scores didn't come in." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    )
  }
}
