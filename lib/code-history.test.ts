import { test } from "node:test"
import assert from "node:assert/strict"

import { CODE_ERAS, getCodeEra, historyFrame, placeTags, TAG_PIN, tokens } from "./code-history"

test("the story runs assembler, code, completion, IDEs, agents", () => {
  assert.deepEqual(CODE_ERAS.map((era) => era.id), ["assembler", "code", "completion", "ide", "agents"])
  for (const era of CODE_ERAS) {
    assert.equal(era.layers.length, 5, `${era.id} comes apart in five layers`)
    assert.equal(new Set(era.layers.map((layer) => layer.label)).size, 5, era.id)
    assert.ok(era.screen.lines.length >= 5 && era.screen.lines.length <= 11, `${era.id} fits its screen`)
    for (const line of era.screen.lines) assert.ok(line.length <= 46, `${era.id}: "${line}" fits the screen's width`)
  }
  assert.equal(getCodeEra("nope").id, "assembler")
})

test("every era does the same job, and its answer is 55", () => {
  // 55 in decimal, as the PDP-11's front panel showed it in octal.
  assert.equal(parseInt("000067", 8), 55)
  assert.match(getCodeEra("assembler").screen.status, /000067 OCTAL = 55/)
  assert.equal(getCodeEra("code").screen.lines.at(-1), "55")
  assert.match(getCodeEra("ide").screen.status, /total = 55/)
  // The front panel's lamps, as the layer's caption reads them.
  assert.equal((55).toString(2), "110111")
  assert.match(getCodeEra("assembler").layers[2].description, /110111/)
  // The completion list offers what fits after "pr", and the pick is the last entry.
  const { popup, lines } = getCodeEra("completion").screen
  assert.ok(lines.some((line) => line.endsWith(".pr|")))
  assert.ok(popup?.every((entry) => entry.startsWith("pr")))
})

test("highlighting keeps every character and colors the era's keywords", () => {
  for (const era of CODE_ERAS) {
    for (const line of era.screen.lines) assert.equal(tokens(era.id, line).map((token) => token.text).join(""), line)
  }
  assert.deepEqual(tokens("assembler", "LOOP:   ADD   R2, R1").filter((token) => token.tone !== "text").map((token) => [token.text, token.tone]), [["LOOP:", "accent"], ["ADD", "key"]])
  assert.equal(tokens("assembler", "; ADD 1 TO 10.")[0].tone, "dim")
  assert.ok(tokens("agents", "  run   npm test  ✓ 5 passed").some((token) => token.tone === "ok"))
  // A keyword inside a longer word stays plain.
  assert.deepEqual(tokens("completion", "interval").map((token) => token.tone), ["text"])
})

test("pulled-apart tags never cover each other, and a lone tag stays on its pin", () => {
  const bounds = { width: 800, height: 440 }
  const tag = (x: number, y: number, width = 110) => ({ x, y, width, height: 22, visible: true })
  assert.deepEqual(placeTags([tag(400, 200)], bounds, [0]), [{ lift: 0, shift: 0 }])
  // Two tags pinned to nearly the same spot, like a screen floating out of its case.
  const crowded = [tag(400, 200), tag(410, 196), tag(395, 205, 140)]
  const placed = placeTags(crowded, bounds, [0, 1, 2])
  assert.deepEqual(placed[0], { lift: 0, shift: 0 }, "the first tag keeps its spot")
  const boxes = crowded.map((spot, index) => {
    const left = spot.x - spot.width / 2 + placed[index].shift
    const bottom = spot.y - TAG_PIN - placed[index].lift
    return { left, right: left + spot.width, top: bottom - spot.height, bottom }
  })
  for (let a = 0; a < boxes.length; a++) {
    for (let b = a + 1; b < boxes.length; b++) {
      const apart = boxes[a].right <= boxes[b].left || boxes[b].right <= boxes[a].left || boxes[a].bottom <= boxes[b].top || boxes[b].bottom <= boxes[a].top
      assert.ok(apart, `tags ${a} and ${b} overlap`)
    }
  }
  placed.forEach((spot, index) => assert.ok(Math.abs(spot.shift) <= crowded[index].width / 2, "the pin stays under its tag"))
  // Hidden tags take no room, and a tag at the edge slides back onto the stage.
  assert.deepEqual(placeTags([{ ...tag(400, 200), visible: false }, tag(400, 200)], bounds, [0, 1])[1], { lift: 0, shift: 0 })
  const edge = placeTags([tag(20, 200)], bounds, [0])[0]
  assert.ok(20 - 55 + edge.shift >= 4, "the tag is pulled in from the left edge")
})

test("an off-center history assembly fits at every stop without changing its proportions", () => {
  for (const [width, height] of [[830, 440], [364, 290], [304, 290]]) {
    for (const separation of [0, 0.5, 1]) {
      const min = { x: -3.9, y: -1.9 }
      const max = { x: 4.5, y: 2 + 3.5 * separation }
      const { left, right, top, bottom } = historyFrame({ min, max }, width, height, separation)
      const scale = width / (right - left)
      assert.ok(Math.abs(scale - height / (top - bottom)) < 1e-8)
      assert.ok((min.x - left) * scale >= 12 && (right - max.x) * scale >= 12)
      assert.ok((min.y - bottom) * scale >= 12)
      assert.ok((top - max.y) * scale >= (separation ? 2 * 23 + TAG_PIN + 4 : 12))
    }
  }
})

test("a pair of side-by-side tags can slide apart even when they cannot rise", () => {
  const tags = [93, 152].map((x) => ({ x, y: 46, width: 104, height: 22, visible: true }))
  const placed = placeTags(tags, { width: 304, height: 290 }, [0, 1])
  const [left, right] = tags.map(({ x }, index) => x + placed[index].shift)
  assert.ok(placed.every((tag) => !tag.hidden))
  assert.ok(left >= 56 && right <= 248 && right - left >= 108)
})

test("at extreme zoom only the selected tag stays when two share the last free spot", () => {
  const tag = { x: 45, y: 46, width: 90, height: 22, visible: true }
  const placed = placeTags([tag, tag], { width: 304, height: 290 }, [1, 0])
  assert.ok(!placed[1].hidden && placed[1].shift >= 4)
  assert.equal(placed[0].hidden, true)
})
