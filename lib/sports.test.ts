import { test } from "node:test"
import assert from "node:assert/strict"

import {
  SCORES_TEAMS,
  anyLive,
  boxScore,
  collectGames,
  opponent,
  parseGame,
  playedLabel,
  refreshEvery,
  scoreLine,
  seasonToLookBack,
  seasonUrl,
  summarizeTeam,
  teamUrls,
  whenLabel,
  type ScoresTeam,
} from "./sports"
import {
  ARMENIA_RESULTS,
  KNICKS_SCHEDULE,
  KNICKS_TEAM,
  LIVERPOOL_RESULTS,
  LIVERPOOL_TEAM,
  METS_SCHEDULE_LAST_SEASON,
  METS_SCHEDULE_NEXT_SEASON,
  METS_TEAM,
  USA_RESULTS,
} from "./sports-fixtures"

const team = (id: string): ScoresTeam => SCORES_TEAMS.find((entry) => entry.id === id)!
const at = (iso: string) => Date.parse(iso)
// Sunday, December 6, 2026, 1:00 PM in New York.
const NOW = at("2026-12-06T18:00:00Z")

interface Status { displayClock: string; period: number; type: { name: string; state: string; completed: boolean; detail: string; shortDetail: string } }
interface Side { team: { abbreviation?: string }; score?: unknown }
interface Event { competitions: Array<{ status: Status; competitors: Side[] }> }

/** A saved upcoming game, now under way: ESPN's in-progress status and plain string scores, as live events carry them. */
function goingOn<T>(response: T, pick: (root: T) => Event, status: Status, scores: Record<string, string>): T {
  const copy = structuredClone(response)
  const competition = pick(copy).competitions[0]
  competition.status = status
  for (const competitor of competition.competitors) competitor.score = scores[competitor.team.abbreviation ?? ""]
  return copy
}
const THIRD_QUARTER: Status = { displayClock: "4:14", period: 3, type: { name: "STATUS_IN_PROGRESS", state: "in", completed: false, detail: "4:14 - 3rd Quarter", shortDetail: "4:14 - 3rd" } }

test("a finished game reads from our side: our score first, home or away, won or lost", () => {
  const bucks = parseGame(KNICKS_SCHEDULE.events[1], "18")!
  assert.equal(bucks.state, "final")
  assert.equal(bucks.status, "Final")
  assert.equal(bucks.home, false)
  assert.equal(bucks.us.name, "Knicks")
  assert.equal(bucks.them.name, "Bucks")
  assert.equal(bucks.result, "L")
  assert.equal(scoreLine(bucks), "103–114")
  assert.equal(opponent(bucks), "at Bucks")
  assert.equal(bucks.competition, null, "a regular-season game doesn't say so")
  assert.equal(bucks.venue, "Fiserv Forum")
})

test("soccer names the competition, and a draw is a draw", () => {
  const [everton, sunderland, chelsea] = LIVERPOOL_RESULTS.events.map((event) => parseGame(event, "364")!)
  assert.equal(chelsea.result, "L")
  assert.equal(scoreLine(chelsea), "0–3")
  assert.equal(opponent(chelsea), "at Chelsea")
  assert.equal(chelsea.competition, "Premier League")
  assert.equal(sunderland.result, "W")
  assert.equal(opponent(sunderland), "vs Sunderland")
  assert.equal(everton.result, "D")
  assert.equal(scoreLine(everton), "1–1")
})

test("a shootout counts: level after 90, won on penalties", () => {
  const costaRica = parseGame(USA_RESULTS.events[0], "660")!
  assert.equal(costaRica.status, "FT-Pens")
  assert.equal(costaRica.result, "W")
  assert.equal(scoreLine(costaRica), "2–2 (4–3 pens)")
  assert.equal(costaRica.competition, "Gold Cup")
})

test("a team's row: the last result, the next game, the record and the standing", () => {
  const knicks = summarizeTeam(team("knicks"), [KNICKS_SCHEDULE, KNICKS_TEAM], NOW)
  assert.equal(knicks.ok, true)
  assert.equal(knicks.live, null)
  assert.equal(knicks.last?.them.name, "Bucks")
  assert.equal(knicks.next?.them.name, "Wizards")
  assert.equal(knicks.next?.tv, "MNMT")
  assert.equal(whenLabel(knicks.next!.at, NOW), "Today 6:00 PM")
  assert.equal(knicks.record, "12-10")
  assert.equal(knicks.standing, "3rd in Atlantic Division")
  assert.equal(knicks.season, "2026-27")
  assert.equal(knicks.offSeason, false)
  // The schedule comes in first, and still the record is the page's, in full.
  const page = structuredClone(KNICKS_TEAM)
  page.team.record.items[0].summary = "13-10"
  assert.equal(summarizeTeam(team("knicks"), [KNICKS_SCHEDULE, page], NOW).record, "13-10")
  // Without the page, the schedule's summary stands in.
  assert.equal(summarizeTeam(team("knicks"), [KNICKS_SCHEDULE], NOW).record, "12-10")

  const liverpool = summarizeTeam(team("liverpool"), [LIVERPOOL_RESULTS, LIVERPOOL_TEAM], NOW)
  assert.equal(liverpool.last?.them.name, "Chelsea")
  assert.equal(playedLabel(liverpool.last!.at, NOW), "Yesterday")
  assert.equal(liverpool.next?.them.name, "FC Porto")
  assert.equal(liverpool.next?.competition, "UEFA Champions League")
  assert.equal(whenLabel(liverpool.next!.at, NOW), "Wed 3:00 PM")
  assert.equal(liverpool.standing, "3rd in English Premier League")
  assert.equal(liverpool.record, "7-4-3", "wins, draws, losses")
})

test("between seasons the row looks back a season for the last result", () => {
  assert.equal(seasonToLookBack(METS_SCHEDULE_NEXT_SEASON, "21"), 2026)
  assert.equal(seasonToLookBack(METS_SCHEDULE_LAST_SEASON, "21"), null)
  assert.equal(seasonToLookBack(KNICKS_SCHEDULE, "18"), null, "a season under way needs no look back")
  assert.equal(seasonUrl(team("mets"), 2026), "https://site.api.espn.com/apis/site/v2/sports/baseball/mlb/teams/21/schedule?season=2026")

  const mets = summarizeTeam(team("mets"), [METS_SCHEDULE_NEXT_SEASON, METS_SCHEDULE_LAST_SEASON, METS_TEAM], NOW)
  assert.equal(mets.offSeason, true)
  assert.equal(mets.season, "2026")
  // The team page has no record in winter; the schedule's summary is last season's.
  assert.equal(mets.record, "74-88")
  assert.equal(mets.standing, "5th in NL East")
  assert.equal(mets.last?.them.name, "Nationals")
  assert.equal(mets.last?.result, "L")
  assert.equal(scoreLine(mets.last!), "4–6")
  assert.equal(playedLabel(mets.last!.at, NOW), "Sep 27")
  // Spring training comes before Opening Day, and says so.
  assert.equal(mets.next?.competition, "Spring Training")
  assert.equal(whenLabel(mets.next!.at, NOW), "Feb 19, 2027")
})

test("no game scheduled is a row with a result and no next game, not an error", () => {
  const armenia = summarizeTeam(team("armenia"), [ARMENIA_RESULTS], NOW)
  assert.equal(armenia.ok, true)
  assert.equal(armenia.next, null)
  assert.equal(armenia.last?.them.name, "Latvia")
  assert.equal(armenia.last?.result, "D")
  assert.equal(armenia.last?.competition, "UEFA Nations League")
  assert.equal(armenia.standing, null, "a national team has no table")
  assert.equal(armenia.offSeason, false)
})

test("a game under way is live, wins over its upcoming copy, and speeds up the refresh", () => {
  const live = goingOn(KNICKS_TEAM, (root) => root.team.nextEvent[0] as unknown as Event, THIRD_QUARTER, { NY: "78", WSH: "71" })
  const knicks = summarizeTeam(team("knicks"), [KNICKS_SCHEDULE, live], at("2026-12-07T00:10:00Z"))
  assert.equal(knicks.live?.state, "live")
  assert.equal(knicks.live?.status, "4:14 - 3rd")
  assert.equal(scoreLine(knicks.live!), "78–71")
  assert.equal(knicks.live?.result, null)
  assert.notEqual(knicks.next?.id, knicks.live?.id, "the live game isn't also the next one")
  assert.equal(collectGames([KNICKS_SCHEDULE, live], "18").filter((game) => game.id === "401937099").length, 1)
  assert.equal(anyLive([knicks]), true)
  assert.equal(refreshEvery([knicks]), 60_000)
  const quiet = summarizeTeam(team("knicks"), [KNICKS_SCHEDULE, KNICKS_TEAM], NOW)
  assert.equal(refreshEvery([quiet]), 5 * 60_000)
})

test("anything unreadable is dropped, never thrown", () => {
  for (const junk of [null, undefined, 3, "x", {}, { id: "1" }, { id: "1", date: "2026-12-01T00:00Z", competitions: [{ competitors: [] }] }]) {
    assert.equal(parseGame(junk, "18"), null)
  }
  // A game that doesn't involve the team isn't theirs.
  assert.equal(parseGame(KNICKS_SCHEDULE.events[0], "364"), null)
  const nothing = summarizeTeam(team("inter"), [null, { events: "nope" }, { team: null }], NOW)
  assert.equal(nothing.ok, false)
  assert.equal(nothing.last, null)
  assert.equal(seasonToLookBack(null, "21"), null)
})

test("times are New York times, across midnight UTC too", () => {
  // 8:00 PM Sunday in New York is already Monday in UTC.
  assert.equal(whenLabel(at("2026-12-07T01:00:00Z"), NOW), "Today 8:00 PM")
  assert.equal(whenLabel(at("2026-12-07T20:30:00Z"), NOW), "Tomorrow 3:30 PM")
  assert.equal(whenLabel(at("2026-12-13T20:30:00Z"), NOW), "Dec 13, 3:30 PM")
  assert.equal(playedLabel(at("2026-12-06T03:00:00Z"), NOW), "Yesterday", "10 PM Saturday in New York")
  assert.equal(playedLabel(at("2026-12-03T01:00:00Z"), NOW), "Wed")
})

test("seven teams, each once, every request to ESPN's site feed over https", () => {
  assert.deepEqual(SCORES_TEAMS.map((entry) => entry.name), ["Knicks", "Mets", "Jets", "Inter", "Liverpool", "USA", "Armenia"])
  assert.equal(new Set(SCORES_TEAMS.map((entry) => entry.id)).size, SCORES_TEAMS.length)
  assert.equal(new Set(SCORES_TEAMS.map((entry) => `${entry.sport}/${entry.espnId}`)).size, SCORES_TEAMS.length)
  for (const entry of SCORES_TEAMS) {
    const urls = teamUrls(entry)
    assert.match(urls.schedule, /^https:\/\/site\.api\.espn\.com\/apis\/site\/v2\/sports\/[a-z]+\/[a-z]+\/teams\/\d+\/schedule$/)
    assert.equal(urls.page, urls.schedule.replace(/\/schedule$/, ""))
    if (entry.sport === "soccer") assert.match(urls.page, /\/soccer\/all\//, `${entry.name} covers every competition`)
  }
})

test("the front page's box: live games first, then today's and last night's results, and nothing on a quiet day", () => {
  const knicks = summarizeTeam(team("knicks"), [KNICKS_SCHEDULE, KNICKS_TEAM], NOW)
  const liverpool = summarizeTeam(team("liverpool"), [LIVERPOOL_RESULTS, LIVERPOOL_TEAM], NOW)
  const mets = summarizeTeam(team("mets"), [METS_SCHEDULE_NEXT_SEASON, METS_TEAM, METS_SCHEDULE_LAST_SEASON], NOW)
  const box = boxScore([mets, knicks, liverpool], NOW)
  assert.ok(box.length >= 1)
  assert.ok(box.every((line) => !line.live && ["Today", "Yesterday"].includes(playedLabel(line.game.at, NOW))))
  const pool = box.find((line) => line.teamId === "liverpool")!
  assert.match(pool.text, /^Liverpool (won|lost|drew) \d+–\d+ (vs|at) Chelsea$/)
  assert.equal(box.some((line) => line.teamId === "mets"), false, "last season's final game is not news")
  for (let index = 1; index < box.length; index += 1) assert.ok(box[index - 1].game.at >= box[index].game.at, "newest first")

  // A game on now leads, with the clock.
  const tipoff = at("2026-12-07T00:10:00Z")
  const on = summarizeTeam(team("knicks"), [KNICKS_SCHEDULE, goingOn(KNICKS_TEAM, (root) => root.team.nextEvent[0] as unknown as Event, THIRD_QUARTER, { NY: "78", WSH: "71" })], tipoff)
  const live = boxScore([liverpool, on], tipoff)
  assert.equal(live[0].live, true)
  assert.equal(live[0].text, "Knicks 78–71 vs Wizards, 4:14 - 3rd")

  // A week on, nothing is recent.
  assert.deepEqual(boxScore([mets, knicks, liverpool], NOW + 7 * 86_400_000), [])
})
