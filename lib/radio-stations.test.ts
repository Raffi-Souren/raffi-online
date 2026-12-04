import { test } from "node:test"
import assert from "node:assert/strict"

import { BADCOMPANY_MIXES, CURATED_MIXES, FEATURED_RAFS_CRATE, GRAIL_MIX, RAFS_CRATE } from "../data/audio-library"
import { GRAIL_STATION, RADIO_STATIONS, stationFor } from "../data/radio-stations"
import { PROGRAMME } from "../data/on-air"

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

test("the grail is on no tape but its own, and never on the air", () => {
  for (const list of [BADCOMPANY_MIXES, CURATED_MIXES, RAFS_CRATE, ...RADIO_STATIONS.map((station) => station.tracks)]) {
    assert.ok(!list.some((track) => track.id === GRAIL_MIX.id || track.url === GRAIL_MIX.url))
  }
  assert.equal(stationFor(GRAIL_MIX).id, "grail")
  assert.deepEqual(GRAIL_STATION.tracks, [GRAIL_MIX])
  assert.ok(!RADIO_STATIONS.some((station) => station.look.stripe === GRAIL_STATION.look.stripe || station.name === GRAIL_STATION.name))
  assert.ok(!JSON.stringify(PROGRAMME.tracks).includes(GRAIL_MIX.url), "the broadcast never plays it")
})
