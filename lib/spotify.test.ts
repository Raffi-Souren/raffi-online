import test from "node:test"
import assert from "node:assert/strict"
import { randomBytes } from "node:crypto"
import { RAF_SPOTIFY_ID, PUBLIC_PLAYLISTS, spotifyLink } from "./spotify"
import { publicShelf, readLibrary, monthlyOrder, seal, unseal } from "./spotify-server"

const playlist = { id: "x".repeat(22), public: true, owner: { id: RAF_SPOTIFY_ID }, name: "Jan 2027" }
test("the public handpicked links are unique and sort in the same order on refresh", () => {
  const links = [...PUBLIC_PLAYLISTS.months, ...PUBLIC_PLAYLISTS.picks]
  assert.equal(new Set(links.map(p => p.url)).size, 15)
  const raw = links.map(({ name, url }) => {
    assert.match(url, /^https:\/\/open\.spotify\.com\/playlist\/[A-Za-z0-9]{22}$/)
    return { ...playlist, name, id: url.split("/").pop() }
  })
  assert.deepEqual(publicShelf(raw.reverse()), PUBLIC_PLAYLISTS)
  assert.equal(monthlyOrder("September 2026"), monthlyOrder("Sept 2026"))
  assert.ok(monthlyOrder("April-May-2026") > monthlyOrder("Apr 2026"))
  assert.equal(monthlyOrder("Sweeterman Dec 2025"), -1)
  assert.equal(monthlyOrder("Jan 2026 client"), -1)
})

test("only explicitly public RAF monthlies and available picks are published", () => {
  const id = PUBLIC_PLAYLISTS.picks[1].url.split("/").pop()
  const shelf = publicShelf([null, playlist, playlist, { ...playlist, id, name: "Renamed" },
    { ...playlist, id: "a".repeat(22), collaborative: true },
    { ...playlist, id: "b".repeat(22), public: false },
    { ...playlist, id: "c".repeat(22), public: undefined },
    { ...playlist, id: "d".repeat(22), owner: { id: "other" } },
    { ...playlist, id: "e".repeat(22), name: "Unrelated" },
    { ...playlist, id: "../bad" },
  ])
  assert.deepEqual(shelf, { months: [{ name: playlist.name, url: spotifyLink(playlist.id) }],
    picks: [{ name: "Renamed", url: PUBLIC_PLAYLISTS.picks[1].url }] })
})

test("pagination sticks to Spotify, ignores extra data, and fails rather than caching partial pages", async () => {
  let calls = 0
  const request: typeof fetch = async (url, options) => {
    assert.equal(url, "https://api.spotify.com/v1/me/playlists?limit=50&offset=" + calls * 50)
    assert.equal(options?.cache, "no-store")
    assert.equal(options?.redirect, "error")
    calls++
    return new Response(JSON.stringify(calls === 1 ? { items: [], next: "https://other.example" } :
      { items: [{ ...playlist, description: "excluded", external_urls: { spotify: "untrusted" } }], next: null }))
  }
  assert.deepEqual(await readLibrary("fixture", request), publicShelf([playlist]))
  assert.equal(calls, 2)
  await assert.rejects(readLibrary("fixture", async () => new Response(null, { status: 429 })))
})

test("refresh rotation uses a different nonce each time and is bound to one connection", () => {
  const key = randomBytes(32)
  const encoded = seal("example", key)
  assert.notEqual(encoded, seal("example", key))
  assert.equal(unseal(encoded, key), "example")
  assert.throws(() => unseal(encoded, randomBytes(32)))
})
