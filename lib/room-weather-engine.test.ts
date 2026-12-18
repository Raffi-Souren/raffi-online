import assert from "node:assert/strict"
import { test } from "node:test"
import { centralParkRain, passingLight } from "./room-weather-engine"

const now = Date.parse("2026-12-18T03:05:00Z")
const observation = { icaoId: "KNYC", obsTime: 1797562260, wxString: "RA" }

test("the window follows observed New York rain, including drizzle and mixed showers", () => {
  for (const wxString of ["RA", "-DZ BR", "+TSRAGS", "FZDZ", "-SHRA", "SNRA", "BR RASN"]) {
    assert.equal(centralParkRain([{ ...observation, wxString }], now), true, wxString)
  }
  for (const wxString of ["", "VCSH", "VCTSRA", "MIFG", "-SN BR", "RABBIT", null]) {
    assert.equal(centralParkRain([{ ...observation, wxString }], now), false)
  }
})

test("the window stays clear on missing, invalid, remote, stale or future reports", () => {
  for (const report of [undefined, null, [], [null], [{}], [42], [observation.wxString],
    [{ ...observation, obsTime: null }], [{ ...observation, icaoId: "KJFK" }]]) {
    assert.equal(centralParkRain(report, now), false)
  }
  assert.equal(centralParkRain([observation], now + 7_200_000), false)
  assert.equal(centralParkRain([observation], now - 3_600_000), false)
})

test("approaching lights fade smoothly at the arch and never flash on traffic wrap", () => {
  assert.equal(passingLight(0), 0)
  assert.equal(passingLight(1), 0)
  assert.equal(passingLight(0.5), 1)
  assert.ok(passingLight(0.48) > passingLight(0.47))
  assert.equal(passingLight(0.48), passingLight(0.52))
})
