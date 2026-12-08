import assert from "node:assert/strict"
import { existsSync, readFileSync } from "node:fs"
import { resolve } from "node:path"
import test from "node:test"
import { TALKS, talkPlayUrl, talkUrl } from "../data/talks"
import { askFact } from "./raf-os-ask"

const root = process.cwd()
const read = (path: string) => readFileSync(resolve(root, path), "utf8")

test("every talk in NOTES has its deck, and the /talks page lists it", () => {
  assert.ok(TALKS.length > 0)
  assert.equal(new Set(TALKS.map((talk) => talk.slug)).size, TALKS.length, "duplicate slug")
  const index = read("public/talks/index.html")
  for (const talk of TALKS) {
    // next.config.mjs only rewrites /talks/<slug> for slugs like this one.
    assert.match(talk.slug, /^[a-z0-9-]+$/, talk.slug)
    assert.ok(existsSync(resolve(root, `public/talks/${talk.slug}/index.html`)), `no deck for ${talk.slug}`)
    assert.ok(index.includes(`href="${talkUrl(talk)}"`), `/talks doesn't link ${talk.slug}`)
    assert.ok(index.includes(talk.title), `/talks names ${talk.slug} differently`)
    assert.equal(talkPlayUrl(talk), `/talks/${talk.slug}?play=1&p=1`)
  }
})

test("the /talks page lists no deck NOTES leaves out", () => {
  const linked = Array.from(read("public/talks/index.html").matchAll(/href="\/talks\/([a-z0-9-]+)[?"]/g), (match) => match[1])
  for (const slug of linked) assert.ok(TALKS.some((talk) => talk.slug === slug), `${slug} is on /talks but not in data/talks.ts`)
})

test("next.config.mjs serves /talks and each deck", () => {
  const config = read("next.config.mjs")
  assert.match(config, /source: '\/talks', destination: '\/talks\/index\.html'/)
  assert.match(config, /source: '\/talks\/:slug\(\[a-z0-9-\]\+\)', destination: '\/talks\/:slug\/index\.html'/)
})

test("RAF OS knows the talks and opens NOTES on them", () => {
  const fact = askFact("talks")
  assert.ok(fact)
  assert.equal(fact.open, "notes")
  for (const talk of TALKS) assert.ok(fact.text.includes(talk.title), talk.slug)
})
