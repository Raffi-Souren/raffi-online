import { NextResponse } from "next/server"
import { unstable_cache } from "next/cache"
import {
  NEWS_FEEDS,
  buildEdition,
  currentEdition,
  parseFeed,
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

/**
 * One edition, gathered once and kept for half an hour at a time. An edition
 * only takes stories published before it went out, so refreshing fills in a
 * feed that was down rather than reshuffling the page.
 */
const gather = unstable_cache(
  async (editionId: string): Promise<NewsPayload> => {
    const edition = currentEdition(Date.now())
    // The edition can turn over between the request and this call; use the one asked for.
    if (edition.id !== editionId) throw new Error("edition changed")
    const results = await Promise.allSettled(NEWS_FEEDS.map(readFeed))
    const all: NewsStory[] = []
    const sources: NewsSourceStatus[] = NEWS_FEEDS.map((feed, index) => {
      const result = results[index]
      const stories = result.status === "fulfilled" ? result.value : []
      all.push(...stories)
      return { id: feed.id, name: feed.name, lane: feed.lane, ok: result.status === "fulfilled" && stories.length > 0, count: stories.length }
    })
    const stories = buildEdition(all, edition)
    // Nothing came in: don't keep an empty edition for half an hour.
    if (!stories.length) throw new Error("no stories")
    return { edition, stories, sources, generatedAt: Date.now() }
  },
  ["raffi-news-edition-v1"],
  { revalidate: 1800, tags: ["news"] },
)

export async function GET() {
  const edition = currentEdition(Date.now())
  try {
    const payload = await gather(edition.id)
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
