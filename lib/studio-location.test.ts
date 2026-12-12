import { test } from "node:test"
import assert from "node:assert/strict"
import { readStudio, studioQuery } from "./studio-location"

test("shared Studio links restore a room or era without leaking unrelated state", () => {
  const query = studioQuery("research", "", "output-drift", 3, true)
  assert.deepEqual(readStudio(query), { wing: "research", project: "output-drift", room: 3, entered: true, era: "" })
  assert.equal(studioQuery("mix", "cdj", "grantdrift", 3, true), "wing=mix&era=cdj")
  assert.equal(studioQuery("code", "vinyl", "dfah", 0, false), "wing=code&era=assembler")
  assert.equal(studioQuery("crypto", "", "dfah", 0, false), "wing=crypto&era=by-hand")
  assert.equal(studioQuery("research", "", "dfah", 2, false), "")
  for (const room of ["0", "-1", "10", "NaN", "2.2"]) {
    assert.deepEqual(readStudio("?wing=unknown&project=X&room="+room), readStudio(""))
  }
})
