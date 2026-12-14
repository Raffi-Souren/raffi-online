import assert from "node:assert/strict"
import test from "node:test"
import { SUBSTACK_ARTICLES } from "./substack"
import { readSubstack, substackArticles } from "./substack-server"

const base = "https://raf94.substack.com/p/"
const rss = (...items: string[]) => `<rss version="2.0"><channel>${items.join("")}</channel></rss>`
const item = (url: string, title = "A new essay", date = "Mon, 14 Dec 2026 10:00:00 GMT") =>
  `<item><title><![CDATA[${title}]]></title><link>${url}</link><pubDate>${date}</pubDate><description>Text stays on Substack.</description></item>`

test("Notes includes both linked essays offline and deduplicates all hand-entered URLs", () => {
  assert.deepEqual(SUBSTACK_ARTICLES.slice(0, 2).map(a => [a.title, a.url]), [
    ["Outsourcing thinking", base + "outsourcing-thinking"],
    ["Is AI punk?", base + "is-ai-punk"],
  ])
  const items = SUBSTACK_ARTICLES.map(article => {
    const slug = new URL(article.url).pathname.split("/").pop()
    return item(base + slug + "/?utm_source=reader") + item("https://open.substack.com/pub/raf94/p/" + slug)
  })
  const merged = substackArticles(rss(...items))
  assert.deepEqual(merged.map(({ title, version, url }) => ({ title, version, url })),
    SUBSTACK_ARTICLES.map(({ title, version, url }) => ({ title, version, url })))
})

test("weekly feed inserts new essays newest first with one stable public link and plain titles", () => {
  const articles = substackArticles(rss(
    item(base + "between", "Between", "2026-10-01T12:00:00Z"),
    item(base + "another", "Another", "2026-12-13T15:00:00Z"),
    item(base + "new-one?utm_source=email", "Old title", "2026-12-13T15:00:00Z"),
    item("https://open.substack.com/pub/raf94/p/new-one#comments", "<b>New</b> &amp; improved"),
  ))
  assert.deepEqual(articles.slice(0, 5).map(a => a.title), [
    "New & improved", "Another", "Outsourcing thinking", "Between", "Is AI punk?",
  ])
  assert.equal(articles[0].url, base + "new-one")
  assert.equal(articles.length, SUBSTACK_ARTICLES.length + 3)
  assert.ok(!JSON.stringify(articles).includes("Text stays on Substack"))
})

test("foreign publications, non-post paths, unsafe links and missing dates cannot enter Notes", () => {
  const invalid = [
    "javascript:alert(1)", "http://raf94.substack.com/p/no", "https://raf94.substack.com.invalid/p/no",
    "https://open.substack.com/pub/other/p/no", "https://user@raf94.substack.com/p/no",
    "https://raf94.substack.com/subscribe", base + "redirect/path", base + "abc%2Fother",
  ]
  assert.throws(() => substackArticles(rss(...invalid.map(url => item(url)), item(base + "no-date", "No date", ""))))
  assert.throws(() => substackArticles("<!DOCTYPE rss>" + rss(item(base + "one"))))
  assert.throws(() => substackArticles("<html>Temporarily unavailable</html>"))
})

test("reader only requests the fixed feed, refuses redirects, and rejects failure or oversized responses", async () => {
  const articles = await readSubstack(async (url, options) => {
    assert.equal(url, "https://raf94.substack.com/feed")
    assert.equal(options?.redirect, "error")
    assert.ok(options?.signal)
    return new Response(rss(item(base + "read", "Raf’s post")))
  })
  assert.equal(articles[0].title, "Raf’s post")
  await assert.rejects(readSubstack(async () => new Response("Unavailable", { status: 503 })), /unavailable/)
  await assert.rejects(readSubstack(async () => new Response("x".repeat(5 * 1024 * 1024 + 1))), /too large/)
})
