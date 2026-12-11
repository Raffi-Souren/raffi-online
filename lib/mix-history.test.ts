import { test } from "node:test"
import assert from "node:assert/strict"

import { getMixEra, MIX_ERAS, MIX_LOOKS, mixTokens, NEXT_RECORD_BPM, NOW_PLAYING_BPM, pitchFor, tempoAt } from "./mix-history"

test("the story runs turntables, timecode, CDJs, all-in-ones, open decks", () => {
  assert.deepEqual(MIX_ERAS.map((era) => era.id), ["vinyl", "timecode", "cdj", "standalone", "open"])
  for (const era of MIX_ERAS) {
    assert.equal(era.layers.length, 5, `${era.id} comes apart in five layers`)
    assert.equal(new Set(era.layers.map((layer) => layer.label)).size, 5, era.id)
    assert.equal(era.screen.lines.length, 5, `${era.id} fits its screen`)
    for (const line of era.screen.lines) assert.ok(line.length <= 40, `${era.id}: "${line}" fits the screen's width`)
    assert.ok(MIX_LOOKS[era.id], `${era.id} has a look`)
  }
  assert.equal(getMixEra("nope").id, "vinyl")
  assert.equal(MIX_ERAS.at(-1)?.years, "Today")
})

test("every era does the same mix: B at 121 comes up to A at 124", () => {
  const pitch = pitchFor(NEXT_RECORD_BPM, NOW_PLAYING_BPM)
  assert.equal(pitch.toFixed(2), "2.48")
  // By ear and on a pitch fader, you land on +2.5; the CDJ shows where that leaves the record.
  assert.equal(tempoAt(NEXT_RECORD_BPM, 2.5).toFixed(1), "124.0")
  for (const era of MIX_ERAS) {
    const screen = [...era.screen.lines, era.screen.status].join("\n")
    assert.match(screen, /121/, `${era.id} shows track B's tempo`)
    assert.match(screen, /124/, `${era.id} shows where it lands`)
  }
  assert.match(getMixEra("cdj").screen.lines.join("\n"), /▶ 124\.0\b/)
  // Software syncs exactly; hands round.
  assert.match(getMixEra("open").screen.lines.join("\n"), /\+2\.48%/)
  assert.match(getMixEra("vinyl").screen.lines.join("\n"), /\+2\.5\b/)
})

test("today's stop cites where its news comes from", () => {
  const open = getMixEra("open")
  assert.ok(open.sources && open.sources.length >= 3)
  for (const source of open.sources ?? []) assert.match(source.url, /^https:\/\//)
  assert.match(open.story, /prototype/, "ANIMA is described as the prototype it is")
})

test("the screens light up tempos and the sync, and keep every character", () => {
  for (const era of MIX_ERAS) {
    for (const line of era.screen.lines) assert.equal(mixTokens(line).map((token) => token.text).join(""), line)
  }
  assert.deepEqual(mixTokens("B  121.0 → 124.0   SYNC ●").filter((token) => token.tone === "accent").map((token) => token.text), ["→ 124.0", "SYNC ●"])
  assert.deepEqual(mixTokens("$ git clone mixxx").map((token) => token.tone), ["accent", "text"])
  assert.deepEqual(mixTokens("cue: first kick").map((token) => token.tone), ["text"])
})
