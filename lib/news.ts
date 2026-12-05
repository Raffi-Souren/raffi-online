/**
 * The daily news: public RSS/Atom feeds become three editions a day (10AM, 3PM
 * and 8PM in New York), each a short list of headlines with a quick summary.
 * The last 48 hours of editions stay on file as back issues.
 * Everything here is pure so it can be tested without the network; the route
 * in app/api/news does the fetching.
 */

export type NewsLane = "music" | "world" | "finance" | "style" | "tech" | "nyc"

export interface NewsFeed {
  id: string
  name: string
  lane: NewsLane
  url: string
  /** A beat inside the lane that every edition covers, like the Middle East under World. */
  beat?: string
}

export interface NewsStory {
  id: string
  lane: NewsLane
  title: string
  summary: string
  url: string
  source: string
  publishedAt: number
  beat?: string
}

export interface NewsEdition {
  id: string
  slot: EditionSlot
  /** "Thursday, December 4" in New York. */
  dateLabel: string
  publishedAt: number
  nextSlot: EditionSlot
  nextAt: number
}

export interface NewsSourceStatus {
  id: string
  name: string
  lane: NewsLane
  ok: boolean
  count: number
}

export interface NewsPayload {
  edition: NewsEdition
  stories: NewsStory[]
  sources: NewsSourceStatus[]
  generatedAt: number
  /** Every edition on file, the one on the stands first: what the back issues list offers. */
  editions?: NewsEdition[]
}

export type EditionSlot = "10AM" | "3PM" | "8PM"

/** The sections, in reading order. `picks` is how many stories a section takes in each edition. */
export const NEWS_LANES: ReadonlyArray<{ id: NewsLane; label: string; color: string; picks: number }> = [
  { id: "music", label: "Music", color: "#e8692f", picks: 3 },
  { id: "world", label: "World", color: "#5b4bc4", picks: 5 },
  { id: "finance", label: "Finance", color: "#b8860b", picks: 3 },
  { id: "style", label: "Style", color: "#b0459b", picks: 3 },
  { id: "tech", label: "Tech", color: "#2f7de1", picks: 3 },
  { id: "nyc", label: "NYC", color: "#2a9d5b", picks: 3 },
]

/** No X. Public feeds only, a few per lane so one going quiet doesn't empty it. */
export const NEWS_FEEDS: readonly NewsFeed[] = [
  { id: "ra", name: "Resident Advisor", lane: "music", url: "https://www.residentadvisor.net/xml/rss_news.xml" },
  { id: "pitchfork", name: "Pitchfork", lane: "music", url: "https://pitchfork.com/feed/feed-news/rss" },
  { id: "stereogum", name: "Stereogum", lane: "music", url: "https://www.stereogum.com/feed/" },
  { id: "mixmag", name: "Mixmag", lane: "music", url: "https://mixmag.net/rss-category/music" },
  // World: the big picture, the Middle East, and Armenia and the Caucasus. Every edition has all three.
  { id: "bbc-world", name: "BBC News", lane: "world", beat: "world", url: "https://feeds.bbci.co.uk/news/world/rss.xml" },
  { id: "wsj-world", name: "The Wall Street Journal", lane: "world", beat: "world", url: "https://feeds.content.dowjones.io/public/rss/RSSWorldNews" },
  { id: "aljazeera", name: "Al Jazeera", lane: "world", beat: "world", url: "https://www.aljazeera.com/xml/rss/all.xml" },
  { id: "bbc-middle-east", name: "BBC News", lane: "world", beat: "middle-east", url: "https://feeds.bbci.co.uk/news/world/middle_east/rss.xml" },
  { id: "guardian-middle-east", name: "The Guardian", lane: "world", beat: "middle-east", url: "https://www.theguardian.com/world/middleeast/rss" },
  { id: "armenian-weekly", name: "The Armenian Weekly", lane: "world", beat: "caucasus", url: "https://armenianweekly.com/feed/" },
  { id: "asbarez", name: "Asbarez", lane: "world", beat: "caucasus", url: "https://asbarez.com/feed/" },
  { id: "oc-media", name: "OC Media", lane: "world", beat: "caucasus", url: "https://oc-media.org/feed/" },
  { id: "wsj-markets", name: "The Wall Street Journal", lane: "finance", url: "https://feeds.content.dowjones.io/public/rss/RSSMarketsMain" },
  { id: "economist", name: "The Economist", lane: "finance", url: "https://www.economist.com/finance-and-economics/rss.xml" },
  { id: "ft-markets", name: "Financial Times", lane: "finance", url: "https://www.ft.com/markets?format=rss" },
  { id: "bloomberg", name: "Bloomberg", lane: "finance", url: "https://feeds.bloomberg.com/markets/news.rss" },
  { id: "hypebeast", name: "Hypebeast", lane: "style", url: "https://hypebeast.com/feed" },
  { id: "highsnobiety", name: "Highsnobiety", lane: "style", url: "https://www.highsnobiety.com/feed/" },
  { id: "verge", name: "The Verge", lane: "tech", url: "https://www.theverge.com/rss/index.xml" },
  { id: "techcrunch", name: "TechCrunch", lane: "tech", url: "https://techcrunch.com/feed/" },
  { id: "ars", name: "Ars Technica", lane: "tech", url: "https://feeds.arstechnica.com/arstechnica/index" },
  { id: "gothamist", name: "Gothamist", lane: "nyc", url: "https://gothamist.com/feed" },
  { id: "nytimes-ny", name: "The New York Times", lane: "nyc", url: "https://rss.nytimes.com/services/xml/rss/nyt/NYRegion.xml" },
  { id: "brooklyn-paper", name: "Brooklyn Paper", lane: "nyc", url: "https://www.brooklynpaper.com/feed/" },
]

const SLOTS: ReadonlyArray<{ slot: EditionSlot; hour: number }> = [
  { slot: "10AM", hour: 10 },
  { slot: "3PM", hour: 15 },
  { slot: "8PM", hour: 20 },
]
const ZONE = "America/New_York"
const HOUR = 3_600_000

// ---------------------------------------------------------------- text ---

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0", ndash: "–", mdash: "—",
  lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", hellip: "…", bull: "•", middot: "·",
  eacute: "é", egrave: "è", aacute: "á", iacute: "í", oacute: "ó", uacute: "ú", ntilde: "ñ",
  ouml: "ö", uuml: "ü", auml: "ä", ccedil: "ç", copy: "©", reg: "®", trade: "™", euro: "€", pound: "£",
}

/** Decodes the entities feeds use: named ones, &#8217; and &#x2019;. */
export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+\d*);/gi, (match, code: string) => {
    if (code[0] === "#") {
      const value = code[1] === "x" || code[1] === "X" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10)
      return Number.isFinite(value) && value > 0 && value <= 0x10ffff ? String.fromCodePoint(value) : ""
    }
    return NAMED_ENTITIES[code.toLowerCase()] ?? match
  })
}

/** Plain text from a feed field: CDATA unwrapped, tags dropped, entities decoded. */
export function stripHtml(html: string): string {
  let text = html.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
  // Feeds that escape their HTML (&lt;p&gt;) need one decode before the tags can go.
  if (!/<[a-z!/]/i.test(text) && /&lt;\/?[a-z]/i.test(text)) text = decodeEntities(text)
  text = text
    .replace(/<(script|style|figure|figcaption|iframe|svg)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>|<\/(p|div|li|h[1-6])>/gi, " ")
    .replace(/<[^>]*>/g, " ")
  return decodeEntities(text).replace(/\s+/g, " ").trim()
}

// Publisher boilerplate at the end of an excerpt.
const TAILS = [
  /\s*The post .{1,200}? appeared first on .{1,120}?\.?$/i,
  /\s*(Continue reading|Read more|Read the full story|Keep reading)[^.]{0,80}\.{0,3}…?$/i,
  /\s*\[(…|\.\.\.|&hellip;)\]$/,
  /\s*\(more…\)$/i,
]

/**
 * A quick summary: the first sentence or two, up to `max` characters, ending
 * on a full sentence where one fits. Returns "" when there is nothing beyond
 * the headline itself.
 */
export function summarize(text: string, title = "", max = 240): string {
  let body = text
  for (const tail of TAILS) body = body.replace(tail, "")
  body = body.trim()
  if (!body) return ""
  const comparable = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, "")
  // Some feeds open the description with the headline again.
  if (title && comparable(body).startsWith(comparable(title)) && comparable(title).length > 12) {
    const words = title.trim().split(/\s+/).length
    body = body.split(/\s+/).slice(words).join(" ").replace(/^[\s:–—-]+/, "")
  }
  if (!body || comparable(body) === comparable(title)) return ""
  const sentences = body.match(/[^.!?…]+(?:[.!?…]+["”’)\]]*|$)/g)?.map((sentence) => sentence.trim()).filter(Boolean) ?? [body]
  let summary = ""
  for (const sentence of sentences) {
    const next = summary ? `${summary} ${sentence}` : sentence
    if (next.length > max) break
    summary = next
    if (summary.length >= 110) break
  }
  if (!summary) {
    // One long sentence: cut it at a word.
    const cut = body.slice(0, max - 1)
    summary = `${cut.slice(0, Math.max(cut.lastIndexOf(" "), max * 0.6)).replace(/[\s,;:–—-]+$/, "")}…`
  }
  return summary
}

// ---------------------------------------------------------------- feeds ---

function field(block: string, names: readonly string[]): string {
  for (const name of names) {
    const escaped = name.replace(":", "\\:")
    const match = block.match(new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)</${escaped}>`, "i"))
    if (match && match[1].trim()) return match[1].trim()
  }
  return ""
}

function attribute(tag: string, name: string): string {
  const match = tag.match(new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, "i"))
  return match ? decodeEntities(match[2] ?? match[3] ?? "").trim() : ""
}

function linkOf(block: string): string {
  // Atom: <link rel="alternate" href="…"/> (or no rel at all).
  const links = block.match(/<link\b[^>]*>/gi) ?? []
  for (const tag of links) {
    const href = attribute(tag, "href")
    const rel = attribute(tag, "rel")
    if (href && (!rel || rel === "alternate")) return href
  }
  const text = stripHtml(field(block, ["link", "feedburner:origLink"]))
  if (/^https?:\/\//i.test(text)) return text
  const guid = block.match(/<guid\b([^>]*)>([\s\S]*?)<\/guid>/i)
  if (guid && !/isPermaLink\s*=\s*["']false/i.test(guid[1])) {
    const value = stripHtml(guid[2])
    if (/^https?:\/\//i.test(value)) return value
  }
  return ""
}

/** Short, stable id for a story, from its link. */
export function storyId(url: string): string {
  let hash = 2166136261
  for (let index = 0; index < url.length; index++) {
    hash ^= url.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0).toString(36)
}

/** The stories in one RSS 2.0, RSS 1.0 (RDF) or Atom document. Undated or unlinked items are skipped. */
export function parseFeed(xml: string, feed: NewsFeed): NewsStory[] {
  const blocks = xml.match(/<item\b[^>]*>[\s\S]*?<\/item>/gi) ?? xml.match(/<entry\b[^>]*>[\s\S]*?<\/entry>/gi) ?? []
  const stories: NewsStory[] = []
  for (const block of blocks) {
    const title = stripHtml(field(block, ["title"]))
    const url = linkOf(block)
    const date = stripHtml(field(block, ["pubDate", "dc:date", "published", "updated", "a10:updated"]))
    const publishedAt = Date.parse(date)
    if (!title || !/^https?:\/\//i.test(url) || !Number.isFinite(publishedAt)) continue
    let text = stripHtml(field(block, ["description", "summary", "media:description"]))
    if (text.length < 60) {
      const content = stripHtml(field(block, ["content:encoded", "content"]))
      if (content.length > text.length) text = content
    }
    stories.push({
      id: storyId(url),
      lane: feed.lane,
      title: title.length > 200 ? `${title.slice(0, 199)}…` : title,
      summary: summarize(text, title),
      url,
      source: feed.name,
      publishedAt,
      ...(feed.beat ? { beat: feed.beat } : {}),
    })
  }
  return stories
}

// ------------------------------------------------------------ editions ---

interface ZonedParts { year: number; month: number; day: number; hour: number; minute: number }

function zonedParts(at: number): ZonedParts {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: ZONE, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date(at))
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0)
  return { year: get("year"), month: get("month"), day: get("day"), hour: get("hour") % 24, minute: get("minute") }
}

/** The instant that New York wall-clock time (y, m, d, hour:00) happens. */
function zonedInstant(year: number, month: number, day: number, hour: number): number {
  const wall = Date.UTC(year, month - 1, day, hour)
  let guess = wall
  // Two passes settle the offset, including across a daylight-saving change.
  for (let pass = 0; pass < 2; pass++) {
    const seen = zonedParts(guess)
    guess += wall - Date.UTC(seen.year, seen.month - 1, seen.day, seen.hour, seen.minute)
  }
  return guess
}

function dateLabel(at: number): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: ZONE, weekday: "long", month: "long", day: "numeric" }).format(new Date(at))
}

/** The edition on the stands at `now`: the latest of 10AM, 3PM and 8PM New York time. */
export function currentEdition(now: number): NewsEdition {
  const today = zonedParts(now)
  let base = { year: today.year, month: today.month, day: today.day }
  let index = -1
  for (let slot = SLOTS.length - 1; slot >= 0; slot--) {
    if (today.hour >= SLOTS[slot].hour) { index = slot; break }
  }
  if (index < 0) {
    // Before 10AM: last night's 8PM edition is still the latest.
    const yesterday = zonedParts(zonedInstant(today.year, today.month, today.day, 12) - 24 * HOUR)
    base = { year: yesterday.year, month: yesterday.month, day: yesterday.day }
    index = SLOTS.length - 1
  }
  const publishedAt = zonedInstant(base.year, base.month, base.day, SLOTS[index].hour)
  const nextIndex = (index + 1) % SLOTS.length
  let nextAt: number
  if (nextIndex === 0) {
    const tomorrow = zonedParts(zonedInstant(base.year, base.month, base.day, 12) + 24 * HOUR)
    nextAt = zonedInstant(tomorrow.year, tomorrow.month, tomorrow.day, SLOTS[0].hour)
  } else {
    nextAt = zonedInstant(base.year, base.month, base.day, SLOTS[nextIndex].hour)
  }
  const pad = (value: number) => String(value).padStart(2, "0")
  return {
    id: `${base.year}-${pad(base.month)}-${pad(base.day)}-${SLOTS[index].slot.toLowerCase()}`,
    slot: SLOTS[index].slot,
    dateLabel: dateLabel(publishedAt),
    publishedAt,
    nextSlot: SLOTS[nextIndex].slot,
    nextAt,
  }
}

/** Two days of three editions: the one on the stands and the back issues behind it. */
export const EDITIONS_ON_FILE = 6

/** The edition that went out before this one. */
export function previousEdition(edition: NewsEdition): NewsEdition {
  return currentEdition(edition.publishedAt - 60_000)
}

/** The edition on the stands at `now`, then the back issues from the 48 hours before it, newest first. */
export function editionsOnFile(now: number, count = EDITIONS_ON_FILE): NewsEdition[] {
  const editions = [currentEdition(now)]
  while (editions.length < count) editions.push(previousEdition(editions[editions.length - 1]))
  return editions
}

/** "Today", "Yesterday" or the weekday an edition went out, in New York, as seen at `now`. */
export function editionDay(edition: NewsEdition, now: number): string {
  const day = (at: number) => {
    const parts = zonedParts(at)
    return Date.UTC(parts.year, parts.month - 1, parts.day)
  }
  const days = Math.round((day(now) - day(edition.publishedAt)) / (24 * HOUR))
  if (days <= 0) return "Today"
  if (days === 1) return "Yesterday"
  return new Intl.DateTimeFormat("en-US", { timeZone: ZONE, weekday: "long" }).format(new Date(edition.publishedAt))
}

const normalizedTitle = (title: string) => title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().slice(0, 70)
const normalizedUrl = (url: string) => url.replace(/[?#].*$/, "").replace(/\/+$/, "").replace(/^https?:\/\/(www\.)?/i, "").toLowerCase()

/** Groups stories (already newest first) by a key, keeping that order inside each group. */
function groupBy(stories: readonly NewsStory[], key: (story: NewsStory) => string): Map<string, NewsStory[]> {
  const groups = new Map<string, NewsStory[]>()
  for (const story of stories) {
    const list = groups.get(key(story)) ?? []
    list.push(story)
    groups.set(key(story), list)
  }
  return groups
}

/** One from each queue in turn, the queue with the newest story first. */
function interleave(queues: NewsStory[][]): NewsStory[] {
  const sorted = queues.filter((queue) => queue.length).sort((a, b) => b[0].publishedAt - a[0].publishedAt)
  const mixed: NewsStory[] = []
  for (let round = 0; sorted.some((queue) => queue.length > round); round++) {
    for (const queue of sorted) if (queue[round]) mixed.push(queue[round])
  }
  return mixed
}

/**
 * Picks an edition's stories: published before the edition went out and within
 * the day before it, no repeats, a few per lane with the sources mixed, lanes
 * in a fixed order. A lane with beats takes one story from each beat before a
 * second from any. A quiet day widens the window rather than coming up empty,
 * and a beat that was quiet all day still gets its latest from the past three.
 */
export function buildEdition(all: readonly NewsStory[], edition: NewsEdition, options: { perLane?: number; total?: number } = {}): NewsStory[] {
  const picksFor = (lane: (typeof NEWS_LANES)[number]) => options.perLane ?? lane.picks
  const total = options.total ?? NEWS_LANES.reduce((sum, lane) => sum + picksFor(lane), 0)
  const seenTitles = new Set<string>()
  const seenUrls = new Set<string>()
  const unique = [...all]
    .sort((a, b) => b.publishedAt - a.publishedAt || (b.summary.length - a.summary.length))
    .filter((story) => {
      const title = normalizedTitle(story.title)
      const url = normalizedUrl(story.url)
      if (seenTitles.has(title) || seenUrls.has(url)) return false
      seenTitles.add(title)
      seenUrls.add(url)
      return true
    })
  // A few minutes of grace for feeds whose clocks run fast.
  const cutoff = edition.publishedAt + 5 * 60_000
  const within = (hours: number) => unique.filter((story) => story.publishedAt <= cutoff && story.publishedAt > edition.publishedAt - hours * HOUR)
  const wide = within(72)
  let pool = within(30)
  if (pool.length < 8) pool = wide

  const picks: NewsStory[] = []
  const leftovers: NewsStory[] = []
  for (const lane of NEWS_LANES) {
    const beats = groupBy(pool.filter((story) => story.lane === lane.id), (story) => story.beat ?? "")
    for (const [beat, stories] of Array.from(groupBy(wide.filter((story) => story.lane === lane.id && story.beat), (story) => story.beat!))) {
      if (!beats.has(beat)) beats.set(beat, [stories[0]])
    }
    // Newest first, alternating sources so one outlet can't take a beat or the whole lane.
    const mixed = interleave(Array.from(beats.values()).map((stories) => interleave(Array.from(groupBy(stories, (story) => story.source).values()))))
    picks.push(...mixed.slice(0, picksFor(lane)))
    leftovers.push(...mixed.slice(picksFor(lane)))
  }
  // Lanes that came up short leave room for the busiest ones.
  leftovers.sort((a, b) => b.publishedAt - a.publishedAt)
  for (const story of leftovers) {
    if (picks.length >= total) break
    picks.push(story)
  }
  const order = new Map(NEWS_LANES.map((lane, index) => [lane.id, index]))
  return picks
    .slice(0, total)
    .sort((a, b) => (order.get(a.lane)! - order.get(b.lane)!) || b.publishedAt - a.publishedAt)
}

/** The lead story of each lane, newest first: what the welcome card shows. */
export function headlines(stories: readonly NewsStory[], count = 3): NewsStory[] {
  const leads = new Map<NewsLane, NewsStory>()
  for (const story of stories) if (!leads.has(story.lane)) leads.set(story.lane, story)
  return Array.from(leads.values()).sort((a, b) => b.publishedAt - a.publishedAt).slice(0, count)
}

/** "2h ago", "35m ago", "just now". */
export function timeAgo(at: number, now: number): string {
  const minutes = Math.max(0, Math.round((now - at) / 60_000))
  if (minutes < 2) return "just now"
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.round(minutes / 60)
  if (hours < 48) return `${hours}h ago`
  return `${Math.round(hours / 24)}d ago`
}
