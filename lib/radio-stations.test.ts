import { test } from "node:test"
import assert from "node:assert/strict"

import { BADCOMPANY_MIXES, CURATED_MIXES, FEATURED_RAFS_CRATE } from "../data/audio-library"
import { RADIO_STATIONS, stationFor } from "../data/radio-stations"

test("the deck holds three tapes, each with its own name and cassette", () => {
  assert.deepEqual(RADIO_STATIONS.map((station) => station.id), ["badco", "crate", "clickwheel"])
  assert.equal(new Set(RADIO_STATIONS.map((station) => station.name)).size, 3)
  assert.equal(new Set(RADIO_STATIONS.map((station) => station.look.stripe)).size, 3)
  for (const station of RADIO_STATIONS) {
    assert.ok(station.tracks.length > 0, station.id)
    assert.doesNotMatch(station.name, /\bFM\b/, "a tape, not an FM station")
  }
})

test("every track plays on the tape it came from", () => {
  for (const track of BADCOMPANY_MIXES) assert.equal(stationFor(track).id, "badco", track.id)
  for (const track of CURATED_MIXES) assert.equal(stationFor(track).id, "clickwheel", track.id)
  for (const track of FEATURED_RAFS_CRATE) assert.equal(stationFor(track).id, "crate", track.id)
  assert.equal(stationFor(null).id, "badco", "nothing loaded: the deck rests on BADCO")
})
