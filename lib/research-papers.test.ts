import { test } from "node:test"
import assert from "node:assert/strict"

import { LAB_RESEARCH_PAPERS, PQC_READING, RESEARCH_PAPERS, RESEARCH_READING } from "../data/research-papers"

test("every paper has a unique id, an https link and someone to credit", () => {
  const all = [...RESEARCH_PAPERS, ...RESEARCH_READING, ...PQC_READING]
  assert.equal(new Set(all.map((paper) => paper.id)).size, all.length, "ids are unique across the shelves")
  for (const paper of all) {
    for (const url of [paper.url, paper.sourceUrl, paper.studyUrl, paper.codeUrl]) if (url) assert.match(url, /^https:\/\//, `${paper.id}: ${url}`)
    assert.ok(paper.title.trim() && paper.date.trim(), paper.id)
  }
  // Other people's work lives in the reading shelves, with its authors named.
  for (const paper of [...RESEARCH_READING, ...PQC_READING]) assert.ok(paper.authors?.trim(), `${paper.id} credits its authors`)
})

test("the post-quantum shelf is its own collection, newest first, and none of it is Raf's", () => {
  const own = new Set(RESEARCH_PAPERS.map((paper) => paper.id))
  for (const paper of PQC_READING) {
    assert.ok(paper.id.startsWith("pqc-"), paper.id)
    assert.ok(!own.has(paper.id))
    assert.ok(paper.summary && paper.summary.length <= 480, `${paper.id} has a short summary`)
  }
  assert.deepEqual(
    LAB_RESEARCH_PAPERS.filter((paper) => paper.collection === "pqc").map((paper) => paper.id),
    PQC_READING.map((paper) => paper.id),
  )
  const year = (date: string) => Number(date.match(/\d{4}/)?.[0])
  const years = PQC_READING.map((paper) => year(paper.date))
  assert.deepEqual(years, [...years].sort((a, b) => b - a), "newest first")
  // The breakthrough and its reply, and the standards IBM co-designed.
  for (const id of ["pqc-galactic-lattices", "pqc-thermodynamic-limits", "pqc-kyber", "pqc-dilithium", "pqc-shor"]) assert.ok(PQC_READING.some((paper) => paper.id === id), id)
})
