import { NextResponse, type NextRequest } from "next/server"
import { unstable_cache } from "next/cache"
import {
  NEWS_FEEDS,
  buildEdition,
  currentEdition,
  editionsOnFile,
  parseFeed,
  type NewsEdition,
  type NewsFeed,
  type NewsPayload,
  type NewsSourceStatus,
  type NewsStory,
} from "@/lib/news"

export const dynamic = "force-dynamic"
export const maxDuration = 20

// A generic reader name; the feeds don't need to know whose site is asking.
const HEADERS = {
  "user-agent": "Mozilla/5.0 (compatible; FeedReader/1.0)",
  accept: "application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.8, */*;q=0.5",
}
const MAX_FEED_BYTES = 3_000_000

async function readFeed(feed: NewsFeed): Promise<NewsStory[]> {
  const response = await fetch(feed.url, { headers: HEADERS, cache: "no-store", redirect: "follow", signal: AbortSignal.timeout(7000) })
  if (!response.ok) throw new Error(`${feed.id}: HTTP ${response.status}`)
  const text = await response.text()
  return parseFeed(text.slice(0, MAX_FEED_BYTES), feed)
}

interface NewsFile {
  /** The edition on the stands first, then the back issues, each with its stories. */
  issues: Array<{ edition: NewsEdition; stories: NewsStory[] }>
  sources: NewsSourceStatus[]
  generatedAt: number
}

/**
 * The paper on file: one pull of the feeds, kept for half an hour at a time,
 * makes the edition on the stands and the back issues from the 48 hours
 * before it. An edition only takes stories published before it went out, so
 * refreshing fills in a feed that was down rather than reshuffling the page,
 * and a back issue reads the way it did when it went out, give or take a
 * story a feed has since dropped.
 */
const gather = unstable_cache(
  async (editionId: string): Promise<NewsFile> => {
    const editions = editionsOnFile(Date.now())
    // The edition can turn over between the request and this call; use the one asked for.
    if (editions[0].id !== editionId) throw new Error("edition changed")
    const results = await Promise.allSettled(NEWS_FEEDS.map(readFeed))
    const all: NewsStory[] = []
    const sources: NewsSourceStatus[] = NEWS_FEEDS.map((feed, index) => {
      const result = results[index]
      const stories = result.status === "fulfilled" ? result.value : []
      all.push(...stories)
      return { id: feed.id, name: feed.name, lane: feed.lane, ok: result.status === "fulfilled" && stories.length > 0, count: stories.length }
    })
    const issues = editions.map((edition) => ({ edition, stories: buildEdition(all, edition) }))
    // Nothing came in: don't keep an empty paper for half an hour.
    if (!issues[0].stories.length) throw new Error("no stories")
    return { issues: issues.filter((issue) => issue.stories.length), sources, generatedAt: Date.now() }
  },
  ["raffi-news-file-v1"],
  { revalidate: 1800, tags: ["news"] },
)

const EDITION_ID = /^\d{4}-\d{2}-\d{2}-(10am|3pm|8pm)$/

/** Today's edition, or with `?edition=2026-12-04-10am` a back issue from the last 48 hours. */
export async function GET(request: NextRequest) {
  const edition = currentEdition(Date.now())
  const asked = request.nextUrl.searchParams.get("edition")
  if (asked !== null && !EDITION_ID.test(asked)) {
    return NextResponse.json({ error: "That's not an edition." }, { status: 400, headers: { "Cache-Control": "no-store" } })
  }
  try {
    const file = await gather(edition.id)
    const issue = asked ? file.issues.find((entry) => entry.edition.id === asked) : file.issues[0]
    if (!issue) {
      return NextResponse.json({ error: "That edition is out of print." }, { status: 404, headers: { "Cache-Control": "public, s-maxage=600" } })
    }
    const payload: NewsPayload = {
      edition: issue.edition,
      stories: issue.stories,
      sources: file.sources,
      generatedAt: file.generatedAt,
      editions: file.issues.map((entry) => entry.edition),
    }
    return NextResponse.json(payload, {
      headers: { "Cache-Control": "public, s-maxage=600, stale-while-revalidate=1800" },
    })
  } catch {
    return NextResponse.json(
      { edition, stories: [], sources: [], generatedAt: Date.now(), error: "The news didn't come in." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    )
  }
}
