import { test } from "node:test"
import assert from "node:assert/strict"

import { broadcastDay, newYorkClock, newYorkTime, onAirAt, SHOWS, upNext, type OnAirTrack, type Programme } from "./on-air"

const track = (id: string): OnAirTrack => ({ id, title: id, artist: "raf", url: `https://soundcloud.com/raf/${id}` })
const crate = Array.from({ length: 12 }, (_, index) => track(`single-${index}`))
const badco = Array.from({ length: 4 }, (_, index) => track(`mix-${index}`))
const clickwheel = Array.from({ length: 3 }, (_, index) => track(`set-${index}`))
const seconds: Record<string, number> = {}
crate.forEach((entry, index) => { seconds[entry.url] = 150 + index * 17 })
badco.forEach((entry, index) => { seconds[entry.url] = 3100 + index * 611 })
clickwheel.forEach((entry, index) => { seconds[entry.url] = 4200 + index * 977 })
const programme: Programme = { tracks: { crate, badco, clickwheel }, seconds }

test("New York time follows daylight saving", () => {
  // Summer: 6 AM in New York is 10:00 UTC. Winter: 11:00 UTC.
  assert.equal(new Date(newYorkTime(2026, 7, 4, 6)).toISOString(), "2026-07-04T10:00:00.000Z")
  assert.equal(new Date(newYorkTime(2026, 12, 4, 6)).toISOString(), "2026-12-04T11:00:00.000Z")
  // The broadcast day that springs forward is 23 hours long; the one that falls back, 25.
  const spring = broadcastDay(Date.parse("2026-03-07T20:00:00Z"))
  assert.equal((spring.end - spring.start) / 3_600_000, 23)
  const fall = broadcastDay(Date.parse("2026-10-31T20:00:00Z"))
  assert.equal((fall.end - fall.start) / 3_600_000, 25)
  assert.equal(newYorkClock(Date.parse("2026-12-04T21:05:00Z")), "4:05 PM")
})

test("everyone hears the same track at the same second", () => {
  const time = Date.parse("2026-12-04T21:12:34Z")
  const first = onAirAt(time, programme)
  const second = onAirAt(time, { tracks: { crate: [...crate], badco: [...badco], clickwheel: [...clickwheel] }, seconds: { ...seconds } })
  assert.ok(first && second)
  assert.equal(first.track.id, second.track.id)
  assert.equal(first.startedAt, second.startedAt)
  assert.equal(first.offset, (time - first.startedAt) / 1000)
  // A second later, it's the same track one second further in.
  const later = onAirAt(time + 1000, programme)!
  assert.equal(later.track.id, first.track.id)
  assert.equal(later.offset - first.offset, 1)
})

test("a broadcast day runs its shows in order with no dead air", () => {
  const day = broadcastDay(Date.parse("2026-12-04T15:00:00Z"))
  let time = day.start
  let previous: ReturnType<typeof onAirAt> = null
  const seen: string[] = []
  while (time < day.end) {
    const moment = onAirAt(time, programme)!
    if (previous) {
      assert.equal(moment.startedAt, previous.endsAt, "each track starts as the last one ends")
      assert.notEqual(moment.track.id, previous.track.id, "never the same track twice in a row")
      assert.deepEqual(upNext(previous, programme)?.track, moment.track)
    }
    if (seen.at(-1) !== moment.show.id) {
      seen.push(moment.show.id)
      const billed = day.shows.find((slot) => slot.show.id === moment.show.id)!.startsAt
      assert.ok(moment.startedAt >= billed, `${moment.show.id} starts on or after its billed hour`)
      assert.ok(moment.startedAt - billed < 7_200_000, `${moment.show.id} starts within two hours of its billing`)
    }
    assert.ok(moment.endsAt <= day.end, "the day signs off at 6 AM")
    previous = moment
    time = moment.endsAt
  }
  assert.deepEqual(seen, SHOWS.map((show) => show.id))
})

test("before 6 AM it's still last night's After Hours", () => {
  const moment = onAirAt(Date.parse("2026-12-05T08:30:00Z"), programme)! // 3:30 AM in New York
  assert.equal(moment.show.id, "after-hours")
  assert.equal(moment.day.key, "2026-12-04")
  assert.ok(clickwheel.some((entry) => entry.id === moment.track.id))
})

test("unmeasured tracks and playlists stay off the air, and an empty tape lends its slot", () => {
  const sparse: Programme = {
    tracks: { crate, badco: [{ ...badco[0], url: "https://api.soundcloud.com/playlists/1" }], clickwheel: [track("unmeasured")] },
    seconds,
  }
  const evening = onAirAt(Date.parse("2026-12-05T01:00:00Z"), sparse)! // 8 PM: Night Shift
  assert.equal(evening.show.id, "night-shift")
  assert.ok(crate.some((entry) => entry.id === evening.track.id), "the crate covers a tape with nothing playable")
  assert.equal(onAirAt(Date.now(), { tracks: { crate: [], badco: [], clickwheel: [] }, seconds }), null)
})
