import { test } from "node:test"
import assert from "node:assert/strict"

import {
  NEWS_FEEDS,
  NEWS_LANES,
  EDITIONS_ON_FILE,
  buildEdition,
  currentEdition,
  decodeEntities,
  editionDay,
  editionsOnFile,
  headlines,
  parseFeed,
  stripHtml,
  summarize,
  timeAgo,
  type NewsFeed,
  type NewsStory,
} from "./news"

const wordpress: NewsFeed = { id: "wp", name: "Brooklyn Paper", lane: "nyc", url: "https://example.org/feed/" }
const atom: NewsFeed = { id: "atom", name: "The Verge", lane: "tech", url: "https://example.org/rss/index.xml" }

const RSS = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:dc="http://purl.org/dc/elements/1.1/">
<channel><title>Paper</title>
<item>
  <title>Bike lanes &#8217;coming&#8217; to Atlantic Ave &amp; Flatbush</title>
  <link>https://example.org/2026/12/04/bike-lanes/</link>
  <pubDate>Thu, 04 Dec 2026 13:05:00 +0000</pubDate>
  <description><![CDATA[<p>The city will paint protected lanes from Flatbush to Fourth Avenue next spring. Work starts at night.</p><p>The post <a href="https://example.org/x">Bike lanes coming</a> appeared first on Brooklyn Paper.</p>]]></description>
  <content:encoded><![CDATA[<p>Long body that should not be needed.</p>]]></content:encoded>
</item>
<item>
  <title>Undated item</title>
  <link>https://example.org/undated</link>
  <description>No date, so it can't be placed in an edition.</description>
</item>
<item>
  <title>Short dek</title>
  <link>https://example.org/short</link>
  <dc:date>2026-12-04T12:00:00Z</dc:date>
  <description>Short.</description>
  <content:encoded><![CDATA[<p>The full first paragraph is the better summary here, so the parser reaches for it instead.</p>]]></content:encoded>
</item>
</channel></rss>`

const ATOM = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>The Verge</title>
  <entry>
    <title type="html">Apple&#x2019;s new chip, explained</title>
    <link rel="replies" href="https://example.org/comments"/>
    <link rel="alternate" type="text/html" href="https://example.org/2026/12/04/chip"/>
    <id>https://example.org/?p=1</id>
    <updated>2026-12-04T14:10:00-05:00</updated>
    <published>2026-12-04T09:10:00-05:00</published>
    <summary type="html">&lt;p&gt;The chip is faster and cooler. It ships in March. Prices stay the same.&lt;/p&gt;</summary>
  </entry>
</feed>`

test("entities and HTML come out as plain text", () => {
  assert.equal(decodeEntities("Rock &amp; roll &#8217;n&#x2019; &nbsp;more&hellip;"), "Rock & roll ’n’ \u00a0more…")
  assert.equal(stripHtml("<![CDATA[<p>One <b>two</b></p><p>three</p>]]>"), "One two three")
  assert.equal(stripHtml("&lt;p&gt;Escaped &amp;amp; fine&lt;/p&gt;"), "Escaped & fine")
  assert.equal(stripHtml('<figure><img src="x"><figcaption>Photo credit</figcaption></figure><p>Body</p>'), "Body")
})

test("RSS items keep the headline, link, date and a short summary without the boilerplate", () => {
  const stories = parseFeed(RSS, wordpress)
  assert.equal(stories.length, 2, "the undated item is skipped")
  const [first, second] = stories
  assert.equal(first.title, "Bike lanes ’coming’ to Atlantic Ave & Flatbush")
  assert.equal(first.url, "https://example.org/2026/12/04/bike-lanes/")
  assert.equal(first.publishedAt, Date.parse("2026-12-04T13:05:00Z"))
  assert.equal(first.summary, "The city will paint protected lanes from Flatbush to Fourth Avenue next spring. Work starts at night.")
  assert.equal(first.lane, "nyc")
  assert.equal(first.source, "Brooklyn Paper")
  assert.match(second.summary, /^The full first paragraph is the better summary/)
  assert.equal(first.beat, undefined)
  assert.equal(parseFeed(RSS, { ...wordpress, lane: "world", beat: "caucasus" })[0].beat, "caucasus")
})

test("Atom entries use the alternate link and the published date", () => {
  const [story] = parseFeed(ATOM, atom)
  assert.equal(story.title, "Apple’s new chip, explained")
  assert.equal(story.url, "https://example.org/2026/12/04/chip")
  assert.equal(story.publishedAt, Date.parse("2026-12-04T14:10:00Z"))
  assert.equal(story.summary, "The chip is faster and cooler. It ships in March. Prices stay the same.")
})

test("summaries end on a sentence, drop a repeated headline, and cut long ones at a word", () => {
  assert.equal(summarize("Short one. Second sentence is here. Third.", "", 240), "Short one. Second sentence is here. Third.")
  assert.equal(summarize("Knicks win the title in six games: the city goes wild on Seventh Avenue.", "Knicks win the title in six games"), "the city goes wild on Seventh Avenue.")
  assert.equal(summarize("Same as the headline", "Same as the headline"), "")
  const long = summarize("word ".repeat(120).trim(), "", 100)
  assert.ok(long.length <= 100 && long.endsWith("…"), long)
  assert.equal(summarize("Read more…"), "")
})

test("editions go out at 10AM, 3PM and 8PM New York time", () => {
  // 10:30AM EST.
  const morning = currentEdition(Date.parse("2026-12-04T15:30:00Z"))
  assert.equal(morning.id, "2026-12-04-10am")
  assert.equal(morning.slot, "10AM")
  assert.equal(morning.publishedAt, Date.parse("2026-12-04T15:00:00Z"))
  assert.equal(morning.nextSlot, "3PM")
  assert.equal(morning.nextAt, Date.parse("2026-12-04T20:00:00Z"))
  assert.equal(morning.dateLabel, "Friday, December 4")
  // 8AM: last night's 8PM edition is still the latest.
  const early = currentEdition(Date.parse("2026-12-04T13:00:00Z"))
  assert.equal(early.id, "2026-12-03-8pm")
  assert.equal(early.publishedAt, Date.parse("2026-12-04T01:00:00Z"))
  assert.equal(early.nextAt, Date.parse("2026-12-04T15:00:00Z"))
  // 8:30PM rolls into tomorrow's 10AM next.
  const night = currentEdition(Date.parse("2026-12-05T01:30:00Z"))
  assert.equal(night.id, "2026-12-04-8pm")
  assert.equal(night.nextAt, Date.parse("2026-12-05T15:00:00Z"))
  // Across the spring-forward change: EDT after, EST the night before.
  assert.equal(currentEdition(Date.parse("2026-03-08T16:00:00Z")).publishedAt, Date.parse("2026-03-08T14:00:00Z"))
  assert.equal(currentEdition(Date.parse("2026-03-08T12:00:00Z")).publishedAt, Date.parse("2026-03-08T01:00:00Z"))
})

test("back issues cover the 48 hours behind the edition on the stands", () => {
  // 7:30PM EST Friday: the 3PM edition is out, the 8PM one isn't yet.
  const now = Date.parse("2026-12-05T00:30:00Z")
  const editions = editionsOnFile(now)
  assert.equal(editions.length, EDITIONS_ON_FILE)
  assert.deepEqual(editions.map((edition) => edition.id), [
    "2026-12-04-3pm", "2026-12-04-10am", "2026-12-03-8pm", "2026-12-03-3pm", "2026-12-03-10am", "2026-12-02-8pm",
  ])
  // Newest first, each one the edition that went out before the last, two days in all.
  for (let index = 1; index < editions.length; index++) {
    assert.ok(editions[index].publishedAt < editions[index - 1].publishedAt)
    assert.equal(editions[index].nextAt, editions[index - 1].publishedAt)
  }
  assert.ok(now - editions[editions.length - 1].publishedAt <= 48 * 3_600_000)
  assert.deepEqual(editions.map((edition) => editionDay(edition, now)), ["Today", "Today", "Yesterday", "Yesterday", "Yesterday", "Wednesday"])
  // Before 10AM the paper on the stands is last night's, and it still reads as yesterday's.
  const early = editionsOnFile(Date.parse("2026-12-04T13:00:00Z"))
  assert.equal(early[0].id, "2026-12-03-8pm")
  assert.equal(editionDay(early[0], Date.parse("2026-12-04T13:00:00Z")), "Yesterday")
  // The spring-forward night still steps back one edition at a time.
  const spring = editionsOnFile(Date.parse("2026-03-08T16:00:00Z"))
  assert.deepEqual(spring.map((edition) => edition.id), [
    "2026-03-08-10am", "2026-03-07-8pm", "2026-03-07-3pm", "2026-03-07-10am", "2026-03-06-8pm", "2026-03-06-3pm",
  ])
})

test("a back issue holds only the news that was out when it went to press", () => {
  const editions = editionsOnFile(Date.parse("2026-12-05T00:30:00Z"))
  const threePm = Date.parse("2026-12-04T20:00:00Z")
  const pool = [
    story("music", "Pitchfork", "Afternoon", 1, threePm),
    story("music", "Pitchfork", "Morning", 6, threePm),
    story("music", "Stereogum", "Last night", 20, threePm),
  ]
  const titles = (index: number) => buildEdition(pool, editions[index]).map((entry) => entry.title)
  assert.deepEqual(titles(0), ["Afternoon", "Morning", "Last night"])
  // The 10AM edition went out before the afternoon story was published.
  assert.deepEqual(titles(1), ["Morning", "Last night"])
  // Thursday's 8PM edition only had last night's story.
  assert.deepEqual(titles(2), ["Last night"])
})

function story(lane: NewsStory["lane"], source: string, title: string, hoursBefore: number, edition = Date.parse("2026-12-04T20:00:00Z")): NewsStory {
  return { id: title, lane, title, summary: `${title} summary.`, url: `https://example.org/${encodeURIComponent(title)}`, source, publishedAt: edition - hoursBefore * 3_600_000 }
}

test("an edition takes a few stories per lane, mixes sources, and leaves out repeats and later news", () => {
  const edition = currentEdition(Date.parse("2026-12-04T20:30:00Z"))
  const pool = [
    story("music", "Pitchfork", "P1", 1), story("music", "Pitchfork", "P2", 2), story("music", "Pitchfork", "P3", 3),
    story("music", "Resident Advisor", "RA1", 4),
    story("music", "Stereogum", "P1 ", 5), // same headline as P1, once normalized
    story("tech", "The Verge", "V1", 1), story("tech", "The Verge", "Future", -2),
    story("nyc", "Gothamist", "G1", 6), story("nyc", "Gothamist", "Old", 80),
    story("style", "Hypebeast", "H1", 2),
  ]
  // Three per lane: Pitchfork's third story gives way to Resident Advisor. The
  // repeated headline, the story after 3PM and the one from days ago stay out.
  const tight = buildEdition(pool, edition, { perLane: 3, total: 6 }).map((entry) => entry.title)
  assert.deepEqual(tight, ["P1", "P2", "RA1", "H1", "V1", "G1"])
  // With room to spare, the busiest lane fills it.
  const roomy = buildEdition(pool, edition, { perLane: 3, total: 12 }).map((entry) => entry.title)
  assert.deepEqual(roomy, ["P1", "P2", "P3", "RA1", "H1", "V1", "G1"])
})

test("World covers the big picture, the Middle East and the Caucasus before a second story from any", () => {
  const edition = currentEdition(Date.parse("2026-12-04T20:30:00Z"))
  const beat = (name: string, source: string, title: string, hoursBefore: number) => ({ ...story("world", source, title, hoursBefore), beat: name })
  const pool = [
    beat("world", "BBC News", "W1", 1), beat("world", "BBC News", "W2", 2), beat("world", "Al Jazeera", "W3", 3), beat("world", "BBC News", "W4", 4),
    beat("middle-east", "The Guardian", "ME1", 5), beat("middle-east", "BBC News", "ME2", 6),
    // Quiet for a day: the beat's latest from the past three days stands in.
    beat("caucasus", "The Armenian Weekly", "AM1", 40), beat("caucasus", "Asbarez", "AM-old", 90),
    story("music", "Pitchfork", "P1", 1), story("music", "Stereogum", "S1", 2), story("music", "Mixmag", "M1", 3),
    story("tech", "The Verge", "V1", 1), story("tech", "Ars Technica", "A1", 2), story("nyc", "Gothamist", "G1", 3),
  ]
  // No spare room, so World shows only its own five picks.
  const world = buildEdition(pool, edition, { total: 11 }).filter((entry) => entry.lane === "world").map((entry) => entry.title)
  // One from each beat first (the newest beat leading), then a second round; BBC can't take every world slot.
  assert.deepEqual(world.slice().sort(), ["AM1", "ME1", "ME2", "W1", "W3"].sort())
  assert.equal(world[0], "W1")
  assert.ok(!world.includes("AM-old"), "a story older than three days stays out")
})

test("each section takes its own number of stories, and the edition holds them all", () => {
  const edition = currentEdition(Date.parse("2026-12-04T20:30:00Z"))
  const pool = NEWS_LANES.flatMap((lane) => Array.from({ length: 8 }, (_, index) => story(lane.id, `${lane.id}-source-${index % 3}`, `${lane.id}-${index}`, index + 1)))
  const picked = buildEdition(pool, edition)
  for (const lane of NEWS_LANES) assert.equal(picked.filter((entry) => entry.lane === lane.id).length, lane.picks, lane.id)
  assert.equal(picked.length, NEWS_LANES.reduce((sum, lane) => sum + lane.picks, 0))
  assert.deepEqual(Array.from(new Set(picked.map((entry) => entry.lane))), NEWS_LANES.map((lane) => lane.id))
})

test("the welcome card leads with each lane's top story, newest first", () => {
  const stories = [story("music", "Pitchfork", "M", 3), story("music", "Pitchfork", "M2", 4), story("tech", "The Verge", "T", 1), story("nyc", "Gothamist", "N", 2)]
  assert.deepEqual(headlines(stories).map((entry) => entry.title), ["T", "N", "M"])
})

test("time ago reads like a wire", () => {
  const now = Date.parse("2026-12-04T20:00:00Z")
  assert.equal(timeAgo(now - 30_000, now), "just now")
  assert.equal(timeAgo(now - 35 * 60_000, now), "35m ago")
  assert.equal(timeAgo(now - 5 * 3_600_000, now), "5h ago")
})

test("every feed is https, has a lane, and no lane or beat relies on a single source", () => {
  const lanes = new Set(NEWS_LANES.map((lane) => lane.id))
  for (const feed of NEWS_FEEDS) {
    assert.match(feed.url, /^https:\/\//)
    assert.ok(lanes.has(feed.lane), feed.id)
    assert.doesNotMatch(feed.url, /(^|\.)(x|twitter)\.com\//, "no X")
  }
  for (const lane of Array.from(lanes)) assert.ok(NEWS_FEEDS.filter((feed) => feed.lane === lane).length >= 2, lane)
  // A beat is promised every edition, so it can't hang on one feed either.
  for (const beat of Array.from(new Set(NEWS_FEEDS.flatMap((feed) => (feed.beat ? [feed.beat] : []))))) {
    assert.ok(NEWS_FEEDS.filter((feed) => feed.beat === beat).length >= 2, beat)
  }
  assert.equal(new Set(NEWS_FEEDS.map((feed) => feed.id)).size, NEWS_FEEDS.length)
})
