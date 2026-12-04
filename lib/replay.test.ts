import { test } from "node:test"
import assert from "node:assert/strict"

import { agreement, alignRuns, describeSplit, samePath, splitAt, type ReplayRun, type ReplayStep } from "./replay"
import { AGENT_CASE, MIX_TAKES } from "../data/replay"

const step = (id: string): ReplayStep => ({ id, label: id })
const path = (...ids: string[]) => ids.map(step)
const run = (id: string, outcome: string, ...ids: string[]): ReplayRun => ({ id, label: id, outcome, steps: path(...ids) })

test("identical paths line up row for row and never split", () => {
  const rows = alignRuns(path("a", "b", "c"), path("a", "b", "c"))
  assert.deepEqual(rows.map((row) => row.kind), ["same", "same", "same"])
  assert.equal(splitAt(rows), -1)
})

test("the split names what each run did there", () => {
  const rows = alignRuns(path("cue", "blend", "echo"), path("cue", "cut", "echo"))
  assert.deepEqual(describeSplit(rows), { step: 2, a: step("blend"), b: step("cut"), at: undefined })
  const skipped = describeSplit(alignRuns(path("customer", "history", "limits"), path("customer", "limits")))
  assert.equal(skipped?.step, 2)
  assert.equal(skipped?.a?.id, "history")
  assert.equal(skipped?.b, null)
  assert.equal(describeSplit(alignRuns(path("a"), path("a"))), null)
})

test("a skipped step shows as a gap on the side that skipped it", () => {
  const rows = alignRuns(path("customer", "history", "sanctions", "limits"), path("customer", "limits"))
  assert.deepEqual(rows.map((row) => [row.kind, row.a?.id ?? "-", row.b?.id ?? "-"]), [
    ["same", "customer", "customer"],
    ["only-a", "history", "-"],
    ["only-a", "sanctions", "-"],
    ["same", "limits", "limits"],
  ])
  assert.equal(splitAt(rows), 1)
})

test("different moves at the same point sit opposite each other", () => {
  const rows = alignRuns(path("cue", "blend", "echo", "land"), path("cue", "cut", "echo", "land"))
  assert.deepEqual(rows.map((row) => row.kind), ["same", "changed", "same", "same"])
  assert.equal(splitAt(rows), 1)
})

test("a reordered pair still keeps every step on the page", () => {
  const a = path("customer", "history", "sanctions", "limits")
  const b = path("customer", "sanctions", "history", "limits")
  const rows = alignRuns(a, b)
  assert.equal(rows.filter((row) => row.a).length, a.length)
  assert.equal(rows.filter((row) => row.b).length, b.length)
  assert.equal(splitAt(rows), 1)
})

test("agreement counts decisions and exact paths separately", () => {
  const runs = [
    run("1", "HOLD", "c", "h", "s", "l"),
    run("2", "HOLD", "c", "h", "s", "l"),
    run("3", "HOLD", "c", "l"),
    run("4", "HOLD", "c", "h", "s", "l"),
    run("5", "HOLD", "c", "s", "h", "l"),
  ]
  const result = agreement(runs)
  assert.deepEqual(result.outcome, { value: "HOLD", runs: 5 })
  assert.equal(result.path.runs, 3)
  assert.ok(samePath(result.path.model, runs[0]))
  assert.equal(result.total, 5)
  assert.throws(() => agreement([]))
})

test("the replays on show make the point: same ending, different paths", () => {
  const agent = agreement(AGENT_CASE.runs)
  assert.equal(agent.outcome.runs, agent.total, "every agent run reaches the same decision")
  assert.ok(agent.path.runs < agent.total, "but not every run takes the same path")
  const [takeA, takeB] = MIX_TAKES.runs
  assert.equal(takeA.outcome, takeB.outcome, "both takes land on the same track")
  assert.ok(!samePath(takeA, takeB), "by different moves")
  for (const replay of [AGENT_CASE, MIX_TAKES]) {
    const ids = new Set(replay.runs.map((entry) => entry.id))
    assert.equal(ids.size, replay.runs.length, `${replay.id}: run ids are unique`)
    assert.ok(replay.illustrative, `${replay.id} says it is illustrative`)
  }
})
