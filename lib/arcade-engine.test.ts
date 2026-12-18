import test from "node:test"
import assert from "node:assert/strict"
import { cabinetBest, floorReady, signCabinet } from "./arcade-engine"
import { SPRINT_TRACK } from "./kart-race"

test("the floor opens automatically without waiting for the hidden city to finish", () => {
  assert.equal(floorReady(349, false), false)
  assert.equal(floorReady(350, false), true)
  assert.equal(floorReady(350, true), false)
  assert.equal(floorReady(1249, true), false)
  assert.equal(floorReady(1250, true), true)
})

test("an immediate touch shortcut keeps priority even after the city draws its first frame", () => {
  for (const loading of [true, false]) {
    assert.equal(floorReady(350, loading, true), false)
    assert.equal(floorReady(1249, loading, true), false)
    assert.equal(floorReady(1250, loading, true), true)
  }
  assert.equal(floorReady(350, false, false), true)
})

function device() {
  const records = new Map<string, string>()
  const read = (key: string) => records.get(key) ?? null
  const write = (key: string, value: string) => records.set(key, value)
  return { read, write, get: (id: string) => cabinetBest(id, read) }
}

test("only earned points light a cabinet and a global nickname never claims a local record", () => {
  const { get, write } = device()
  write("player_name", "RAF")
  for (const id of ["dead-wax", "overtime", "signal-lost", "block-party-brawl"]) {
    assert.equal(get(id), null)
    for (const invalid of ["0", "-12", "Infinity", "3.4", "foo"]) {
      write("raffi-best:" + id, invalid)
      assert.equal(get(id), null)
    }
    write("raffi-best:" + id, "1562")
    assert.equal(get(id)?.label, "1,562 pts")
    assert.equal(get(id)?.initials, "")
  }
  write("raffi-best:snake", "21")
  assert.equal(get("snake"), null)
})

test("Borough Grand Prix distinguishes two records and falls back if the sprint is damaged", () => {
  const { get, write } = device()
  write("raffi-borough-gp-best", "107.825")
  write("raffi-borough-sprint:v1", "{")
  assert.equal(get("borough-gp")?.label, "Circuit 1:47.825")
  const raw = { v: 1, track: SPRINT_TRACK.id, time: 31.5, splits: [8, 8, 8, 7.5] }
  write("raffi-borough-sprint:v1", JSON.stringify(raw))
  assert.equal(get("borough-gp")?.label, "Sprint 0:31.500")
  write("raffi-borough-sprint:v1", JSON.stringify({ ...raw, time: 30 }))
  assert.equal(get("borough-gp")?.label, "Circuit 1:47.825")
})

test("the last Dockyard mission cleared gets the marquee, with its time in milliseconds", () => {
  const { get, write } = device()
  write("raffi-best:dockyard-mission-1", "26500")
  write("raffi-best:dockyard-mission-2", "64512")
  write("raffi-best:dockyard-mission-3", "Infinity")
  assert.equal(get("dockyard")?.label, "Mission 2 · 1:04.512")
})

test("signatures are optional, removable and tied to an exact result, with a safe write failure", () => {
  const { get, read, write } = device()
  write("raffi-best:dead-wax", "2100")
  const record = get("dead-wax")!
  assert.equal(signCabinet(record, "ABC", read, () => {}), false)
  assert.equal(signCabinet(record, "ABCD", read, write), false)
  assert.equal(signCabinet(record, "A<>", read, write), false)
  assert.equal(signCabinet(record, "ABC", read, write), true)
  assert.equal(get("dead-wax")?.initials, "ABC")
  assert.equal(signCabinet(record, "", read, write), true)
  assert.equal(get("dead-wax")?.initials, "")
  assert.equal(signCabinet(record, "R2", read, write), true)
  write("raffi-best:dead-wax", "2200")
  assert.equal(get("dead-wax")?.initials, "")
  assert.equal(signCabinet(record, "R2", read, write), false)
  assert.equal(read("raffi-best:dead-wax"), "2200")
})
