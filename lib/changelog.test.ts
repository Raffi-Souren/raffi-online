import { test } from "node:test"
import assert from "node:assert/strict"

import { feedbackLinks, CHANGE_KINDS, CHANGELOG, changeDayLabel } from "../data/changelog"

test("the changelog runs newest day first, one entry per day", () => {
  const dates = CHANGELOG.map((day) => day.date)
  for (const date of dates) assert.match(date, /^\d{4}-\d{2}-\d{2}$/)
  assert.deepEqual([...dates].sort().reverse(), dates)
  assert.equal(new Set(dates).size, dates.length)
})

test("every change says what kind it is, in a line or two", () => {
  for (const day of CHANGELOG) {
    assert.ok(day.changes.length > 0, day.date)
    for (const change of day.changes) {
      assert.ok(change.kind in CHANGE_KINDS, change.text)
      assert.ok(change.text.length > 10 && change.text.length <= 240, change.text)
      assert.doesNotMatch(change.text, /\s$|^\s/, "no stray spaces")
    }
  }
})

test("days read as dates people say", () => {
  assert.equal(changeDayLabel("2026-12-04"), "Friday, December 4, 2026")
  assert.equal(changeDayLabel("2026-11-02"), "Monday, November 2, 2026")
})

test("feedback opens public GitHub drafts containing only blank prompts", () => {
  const [bug, idea, list] = feedbackLinks
  assert.equal(list.href, "https://github.com/Raffi-Souren/raffi-online/issues")
  for (const entry of [bug, idea]) {
    const draft = new URL(entry.href)
    assert.equal(draft.origin + draft.pathname, list.href + "/new")
    assert.deepEqual(Array.from(draft.searchParams.keys()), ["title", "body"])
    assert.match(draft.searchParams.get("body")!, /^### /)
  }
  assert.notEqual(idea.href, bug.href)
})
