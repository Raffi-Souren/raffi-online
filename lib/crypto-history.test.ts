import { test } from "node:test"
import assert from "node:assert/strict"

import {
  caesar,
  CAESAR_MESSAGE,
  crackCaesar,
  cribClashes,
  cribSpots,
  CRYPTO_ERAS,
  distance,
  ENIGMA_CIPHER,
  ENIGMA_CRIB,
  FACTOR_PRESETS,
  formatDuration,
  getCryptoEra,
  LATTICE_TARGET,
  latticePoints,
  moscaMargin,
  PRIVATE_BASIS,
  PUBLIC_BASIS,
  QUANTUM_SCORECARD,
  remainders,
  roundToLattice,
  searchSeconds,
  shorBases,
  shorSplit,
  SHOR_NUMBERS,
  trialDivide,
  universeAges,
  type Vec,
} from "./crypto-history"
import { PQC_READING } from "../data/research-papers"

test("the story runs from Caesar to the 2035 deadline, one toy a stop", () => {
  assert.deepEqual(CRYPTO_ERAS.map((era) => era.id), ["by-hand", "enigma", "des", "public-key", "shor", "new-locks", "broken-on-the-way", "models", "next"])
  assert.equal(new Set(CRYPTO_ERAS.map((era) => era.toy)).size, CRYPTO_ERAS.length, "every stop has its own toy")
  for (const era of CRYPTO_ERAS) {
    for (const field of [era.label, era.years, era.tagline, era.story, era.lock, era.attack, era.verdict, era.lesson]) assert.ok(field.trim(), era.id)
    assert.ok(era.story.length <= 720, `${era.id}: the story fits beside the bench`)
  }
  assert.equal(getCryptoEra("nope").id, "by-hand")
})

test("every post-quantum paper on the Research shelf has a stop, and every link resolves", () => {
  const shelf = new Set(PQC_READING.map((paper) => paper.id))
  const cited = CRYPTO_ERAS.flatMap((era) => era.papers)
  for (const id of cited) assert.ok(shelf.has(id), `${id} is on the shelf`)
  assert.deepEqual(Array.from(shelf).sort(), Array.from(new Set(cited)).sort())
})

test("the scorecard says what a quantum computer does to today's locks", () => {
  assert.equal(QUANTUM_SCORECARD[0].status, "broken")
  assert.match(QUANTUM_SCORECARD[0].lock, /RSA/)
  assert.ok(QUANTUM_SCORECARD.some((row) => /ML-KEM/.test(row.lock) && row.status === "standing"))
})

test("Caesar: every shift is reversible, and counting letters finds the key", () => {
  assert.equal(caesar("ABC xyz", 3), "DEF ABC")
  assert.equal(caesar(caesar(CAESAR_MESSAGE, 11), -11), CAESAR_MESSAGE)
  for (const shift of [1, 3, 7, 13, 25]) {
    const [best] = crackCaesar(caesar(CAESAR_MESSAGE, shift))
    assert.equal(best.shift, shift, `al-Kindi's count finds shift ${shift}`)
    assert.equal(best.text, CAESAR_MESSAGE)
  }
  assert.equal(crackCaesar("HELLO").length, 26)
})

test("Enigma: the crib rules most spots out, and keeps the real one", () => {
  assert.equal(caesar(ENIGMA_CIPHER, 0), ENIGMA_CIPHER, "letters only")
  const spots = cribSpots(ENIGMA_CIPHER, ENIGMA_CRIB)
  const all = ENIGMA_CIPHER.length - ENIGMA_CRIB.length + 1
  assert.ok(spots.length >= 2 && spots.length <= 4, `a few survivors for the bombe: ${spots}`)
  assert.ok(spots.length < all / 4)
  assert.ok(spots.includes(7))
  assert.deepEqual(cribClashes("WXTTEQ", "WETTER", 0), [0, 2, 3, 4])
  assert.deepEqual(cribClashes(ENIGMA_CIPHER, ENIGMA_CRIB, 7), [])
})

test("DES: Deep Crack's full search takes days, and AES's would outlast the universe", () => {
  const des = searchSeconds(56)
  assert.ok(des / 86400 > 9 && des / 86400 < 9.5, "every 56-bit key in about 9 days at 90 billion a second")
  assert.equal(formatDuration(des), "9.3 days")
  assert.equal(formatDuration(searchSeconds(40)), "12 seconds")
  assert.ok(universeAges(searchSeconds(128)) > 1e9)
  assert.match(formatDuration(searchSeconds(128)), /^about 10²⁰ years$/)
  assert.equal(formatDuration(0.2), "under a second")
  assert.equal(formatDuration(1), "1 second")
  assert.equal(formatDuration(3 * 3600), "3 hours")
})

test("public keys: trial division finds both primes, and the search grows with the number", () => {
  const expected = [[53, 61], [1009, 1013], [999_979, 999_983]]
  let previous = 0
  FACTOR_PRESETS.forEach((n, index) => {
    const { p, q, tries } = trialDivide(n)
    assert.deepEqual([p, q].sort((a, b) => a - b), expected[index])
    assert.equal(p * q, n)
    assert.ok(tries > previous * 10, `${n} takes many more tries`)
    previous = tries
  })
  assert.deepEqual(trialDivide(13), { p: 13, q: 1, tries: 2 })
})

test("Shor: the period gives the factors away, for every lucky base", () => {
  assert.deepEqual(remainders(7, 15), [1, 7, 4, 13])
  assert.deepEqual(shorSplit(7, 15), { period: 4, half: 4, factors: [3, 5] })
  assert.deepEqual(shorSplit(2, 21), { period: 6, half: 8, factors: [3, 7] })
  assert.deepEqual(shorSplit(14, 15), { period: 2, unlucky: "minus-one" })
  for (const n of SHOR_NUMBERS) {
    const bases = shorBases(n)
    assert.ok(bases.length > 3)
    let lucky = 0
    for (const a of bases) {
      const result = shorSplit(a, n)
      assert.ok(remainders(a, n).length === result.period)
      if ("factors" in result) {
        lucky++
        assert.equal(result.factors[0] * result.factors[1], n, `${a} mod ${n}`)
        assert.ok(result.factors[0] > 1)
      }
    }
    assert.ok(lucky >= bases.length / 2, `most bases work for ${n}`)
  }
})

test("lattices: the private basis rounds to the nearest point, and the public one misses", () => {
  const det = ([[a, b], [c, d]]: readonly [Vec, Vec]) => a * d - b * c
  assert.equal(Math.abs(det(PRIVATE_BASIS)), Math.abs(det(PUBLIC_BASIS)), "the same grid")
  const points = latticePoints({ minX: -20, maxX: 40, minY: -20, maxY: 40 })
  const onGrid = (p: Vec) => points.some((q) => q[0] === p[0] && q[1] === p[1])
  for (const vector of PUBLIC_BASIS) assert.ok(onGrid(vector), "the public vectors are grid points")
  const nearest = points.reduce((best, point) => (distance(point, LATTICE_TARGET) < distance(best, LATTICE_TARGET) ? point : best))
  const good = roundToLattice(PRIVATE_BASIS, LATTICE_TARGET)
  const bad = roundToLattice(PUBLIC_BASIS, LATTICE_TARGET)
  assert.deepEqual(good, nearest)
  assert.ok(onGrid(bad))
  assert.ok(distance(bad, LATTICE_TARGET) > 3 * distance(good, LATTICE_TARGET), `${bad} misses`)
})

test("Mosca's sum: late when the secret outlives the time left", () => {
  assert.equal(moscaMargin(10, 5, 20), 5)
  assert.equal(moscaMargin(25, 5, 15), -15)
})
