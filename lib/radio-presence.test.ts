import { test } from "node:test"
import assert from "node:assert/strict"

import { PROGRAMME } from "../data/on-air"
import { broadcastDay, onAirAt, playable, SHOWS } from "./on-air"
import { clockNow, clockSynced, syncClock } from "./radio-clock"
import { parseHeartbeat, visitorKey } from "./visitors"

test("a heartbeat names one listener and whether they're live", () => {
  const id = "3F2504E0-4F89-41D3-9A0C-0305E82C3301"
  assert.deepEqual(parseHeartbeat({ listener: id, live: true }), { listener: id.toLowerCase(), live: true })
  assert.deepEqual(parseHeartbeat({ listener: id.toLowerCase(), live: false }), { listener: id.toLowerCase(), live: false })
  const bad: unknown[] = [
    null,
    [],
    "listener",
    { listener: id },
    { listener: id, live: "yes" },
    { listener: "not-a-uuid", live: true },
    { listener: "00000000-0000-0000-0000-000000000000", live: true },
    { listener: `${id}'; DROP TABLE radio_listeners; --`, live: true },
  ]
  for (const body of bad) assert.equal(parseHeartbeat(body), null, JSON.stringify(body))
})

test("a visitor key is stable and anonymous, and only Vercel's address counts", () => {
  const request = (headers: Record<string, string>) => new Request("https://example.test/api/radio", { headers })
  const key = visitorKey(request({ "x-vercel-forwarded-for": "203.0.113.7" }), "secret", true)
  assert.match(key, /^[0-9a-f]{32}$/)
  assert.equal(key, visitorKey(request({ "x-vercel-forwarded-for": "203.0.113.7" }), "secret", true))
  assert.notEqual(key, visitorKey(request({ "x-vercel-forwarded-for": "203.0.113.8" }), "secret", true))
  assert.notEqual(key, visitorKey(request({ "x-vercel-forwarded-for": "203.0.113.7" }), "another secret", true))
  // The first hop of a forwarded chain is the visitor.
  assert.equal(visitorKey(request({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" }), "secret", true), key)
  // Anything that isn't an address, and any header off Vercel, lands in one shared bucket.
  const unknown = visitorKey(request({}), "secret", true)
  assert.equal(visitorKey(request({ "x-vercel-forwarded-for": "not an address" }), "secret", true), unknown)
  assert.equal(visitorKey(request({ "x-forwarded-for": "198.51.100.1" }), "secret", false), visitorKey(request({}), "secret", false))
})

test("the shared clock follows the server, allowing for the trip there and back", () => {
  assert.equal(clockSynced(), false)
  const device = Date.now()
  // The server runs 5 seconds ahead, and the request took 200 ms each way.
  assert.equal(syncClock(device + 200 + 5_000, device, device + 400), 5_000)
  assert.equal(clockSynced(), true)
  assert.ok(Math.abs(clockNow() - Date.now() - 5_000) < 50)
  // Broken replies change nothing.
  assert.equal(syncClock(device, device + 10, device), 0, "answered before it was asked")
  assert.equal(syncClock(device + 2 * 86_400_000, device, device + 100), 0, "a day out")
  assert.equal(syncClock(Number.NaN, device, device + 100), 0)
  assert.ok(Math.abs(clockNow() - Date.now() - 5_000) < 50)
  // Back in step with the device.
  assert.equal(syncClock(device + 50, device, device + 100), -5_000)
})

test("the real programme keeps every show on the air all day", () => {
  for (const show of SHOWS) {
    assert.ok(playable(PROGRAMME.tracks[show.tape], PROGRAMME.seconds).length >= 3, `${show.id} has music to play`)
  }
  const day = broadcastDay(Date.parse("2026-12-04T15:00:00Z"))
  const seen: string[] = []
  let time = day.start
  let tracks = 0
  while (time < day.end) {
    const moment = onAirAt(time, PROGRAMME)
    assert.ok(moment, "something is always on the air")
    if (seen.at(-1) !== moment.show.id) seen.push(moment.show.id)
    assert.ok(moment.endsAt > time)
    time = moment.endsAt
    tracks += 1
  }
  assert.deepEqual(seen, SHOWS.map((show) => show.id))
  assert.ok(tracks > 20, `a full day plays more than ${tracks} tracks`)
})

test("the crate shows play singles, not hour-long tapes", () => {
  const singles = playable(PROGRAMME.tracks.crate, PROGRAMME.seconds)
  for (const track of singles) assert.ok(PROGRAMME.seconds[track.url] <= 15 * 60, track.title)
  assert.ok(singles.length >= 100, "plenty of singles for a morning and a ride home")
})
