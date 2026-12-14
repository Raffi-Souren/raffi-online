import { parseFeed } from "./news"
import { SUBSTACK_ARTICLES, type SubstackArticle } from "./substack"

const PUBLICATION = "https://raf94.substack.com"
const FEED = { id: "raf94", name: "Raf’s Substack", lane: "tech", url: PUBLICATION + "/feed" } as const
const MAX_BYTES = 5 * 1024 * 1024
const month = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "short", year: "numeric" })

// The older hand-entered links include open.substack.com and campaign tags.
// Only public posts on this exact publication make it into Notes.
function postUrl(value: string): string | null {
  try {
    const url = new URL(value)
    if (url.username || url.password) return null
    const slug = url.origin === PUBLICATION
      ? /^\/p\/([a-z0-9-]+)\/?$/i.exec(url.pathname)?.[1]
      : url.origin === "https://open.substack.com"
        ? /^\/pub\/raf94\/p\/([a-z0-9-]+)\/?$/i.exec(url.pathname)?.[1]
        : null
    return slug ? PUBLICATION + "/p/" + slug.toLowerCase() : null
  } catch {
    return null
  }
}

/** Merge by publication date without changing any of the curated titles, links or series numbers. */
export function substackArticles(xml: string): SubstackArticle[] {
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw new Error("Unsupported feed declarations")
  const posts = new Map<string, SubstackArticle>()
  for (const { title, url, publishedAt } of parseFeed(xml, FEED)) {
    const link = postUrl(url)
    if (!link || (posts.get(link)?.publishedAt ?? -Infinity) >= publishedAt) continue
    posts.set(link, { title, url: link, publishedAt, version: month.format(publishedAt) })
  }
  // Never cache a failed or empty pull for the week.
  if (!posts.size) throw new Error("No public posts in the feed")
  const articles = SUBSTACK_ARTICLES.map(article => {
    const link = postUrl(article.url)!
    const publishedAt = posts.get(link)?.publishedAt ?? article.publishedAt
    posts.delete(link)
    return publishedAt === undefined ? article : { ...article, publishedAt }
  })
  // Insert new entries around the known dates. Existing editions keep their
  // relative order even if only some of them are still in the rolling feed.
  const additions = Array.from(posts.values()).sort((a, b) => b.publishedAt! - a.publishedAt!)
  for (const post of additions) {
    const i = articles.findIndex(article => article.publishedAt !== undefined && article.publishedAt < post.publishedAt!)
    articles.splice(i === -1 ? articles.length : i, 0, post)
  }
  return articles
}

export async function readSubstack(fetchFeed: typeof fetch = fetch) {
  const response = await fetchFeed(FEED.url, {
    headers: { accept: "application/rss+xml, application/xml, text/xml", "user-agent": "Mozilla/5.0 (compatible; FeedReader/1.0)" },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(7000),
  })
  if (!response.ok || !response.body) throw new Error("Substack unavailable")
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let bytes = 0
  let xml = ""
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    bytes += value.byteLength
    if (bytes > MAX_BYTES) {
      await reader.cancel()
      throw new Error("Substack feed too large")
    }
    xml += decoder.decode(value, { stream: true })
  }
  return substackArticles(xml + decoder.decode())
}
