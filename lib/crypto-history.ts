/**
 * Breaking codes: how secrets were locked, how each lock fell, and what a
 * quantum computer changes. Nine stops, from Caesar to the 2035 deadline.
 * Pure data, plus the small working toys the page runs, so each is tested.
 */

export type CryptoEraId = "by-hand" | "enigma" | "des" | "public-key" | "shor" | "new-locks" | "broken-on-the-way" | "models" | "next"

/** broken: fell for good. standing: no practical attack. threatened: waiting on hardware. watched: standing, under new pressure. */
export type LockStatus = "broken" | "standing" | "threatened" | "watched"

export type CryptoToyId = "caesar" | "crib" | "keyspace" | "factor" | "period" | "lattice" | "hybrid" | "qubits" | "mosca"

export interface CryptoEra {
  id: CryptoEraId
  label: string
  years: string
  tagline: string
  story: string
  /** What kept the secret. */
  lock: string
  /** How it fell, or what threatens it. */
  attack: string
  status: LockStatus
  /** The stamp on the lock. */
  verdict: string
  lesson: string
  /** Ids in PQC_READING, the Research shelf's post-quantum collection. */
  papers: readonly string[]
  toy: CryptoToyId
}

export const CRYPTO_ERAS: readonly CryptoEra[] = [
  {
    id: "by-hand",
    label: "By hand",
    years: "50 BC–1800s",
    tagline: "Shift the letters, and hope nobody counts them.",
    story: "Caesar moved every letter three places down the alphabet. There are only 25 other shifts, so anyone patient can try them all. Around 850, al-Kindi wrote down a better trick: count the letters. In any language some letters turn up far more than others, and that pattern survives any swap of one letter for another.",
    lock: "A secret shift, or a secret alphabet.",
    attack: "Try every key, or count the letters: frequency analysis.",
    status: "broken",
    verdict: "Broken by 850",
    lesson: "If the keys can be counted, someone will count them.",
    papers: [],
    toy: "caesar",
  },
  {
    id: "enigma",
    label: "Enigma",
    years: "1926–1945",
    tagline: "Billions of billions of settings, and habits that gave it away.",
    story: "Rotors rewired the alphabet with every key press. Polish mathematicians led by Marian Rejewski were reading Enigma by 1933. At Bletchley Park, the bombes designed by Alan Turing and Gordon Welchman did it at scale, starting from words that had to be in a message, like the morning weather report. One quirk helped: Enigma never turned a letter into itself.",
    lock: "Three rotors from a box of five, their starting positions and a plugboard: about 159 quintillion ways to set up the army machine.",
    attack: "Cribs: slide a guessed word along the message and rule out every spot where a letter lands on itself.",
    status: "broken",
    verdict: "Read 1933–45",
    lesson: "Strong machines leak through the people using them.",
    papers: [],
    toy: "crib",
  },
  {
    id: "des",
    label: "DES",
    years: "1977–1998",
    tagline: "A good lock with a key too short.",
    story: "DES became the US standard in 1977 with a 56-bit key: 72 quadrillion keys. In 1998 the EFF built Deep Crack for under $250,000. It tried about 90 billion keys a second and found the key to RSA’s challenge in 56 hours. AES replaced DES in 2001, with keys of 128 bits and up.",
    lock: "One secret 56-bit key, shared by both ends.",
    attack: "Brute force: try every key, on chips built to do nothing else.",
    status: "broken",
    verdict: "Broken 1998",
    lesson: "Key length is a clock. Computers get faster, so keys have to get longer.",
    papers: [],
    toy: "keyspace",
  },
  {
    id: "public-key",
    label: "Public keys",
    years: "1976–today",
    tagline: "Lock with one key, open with another.",
    story: "In 1976 Whitfield Diffie and Martin Hellman showed how two strangers could agree on a secret in public. A year later Rivest, Shamir and Adleman made RSA: multiplying two big primes is easy, and finding them again is not. Elliptic curves do the same job with shorter keys. Almost every padlock in your browser rests on these problems.",
    lock: "Factoring, and discrete logarithms.",
    attack: "Better factoring math. The record, RSA-250, is 829 bits (2020). Keys today are 2048 bits and up.",
    status: "standing",
    verdict: "Standing, for now",
    lesson: "A hard math problem makes a good lock, until someone finds a shortcut.",
    papers: [],
    toy: "factor",
  },
  {
    id: "shor",
    label: "Shor’s algorithm",
    years: "1994",
    tagline: "A quantum computer could find the primes.",
    story: "Peter Shor showed that a quantum computer could factor big numbers quickly. It doesn’t try divisors. It finds a hidden rhythm: raise a number to higher and higher powers, keep the remainders, and they repeat. The length of that loop gives the factors away. In 2001 a team at IBM ran it on a 7-qubit machine and factored 15.",
    lock: "RSA, Diffie–Hellman and elliptic curves: the public-key layer of the internet.",
    attack: "Period finding, on a large error-corrected quantum computer. None exists yet.",
    status: "threatened",
    verdict: "On notice",
    lesson: "Harvest now, decrypt later. Messages recorded today can be read once the machine exists.",
    papers: ["pqc-shor"],
    toy: "period",
  },
  {
    id: "new-locks",
    label: "New locks",
    years: "2016–2024",
    tagline: "Problems a quantum computer can’t shortcut, as far as anyone knows.",
    story: "In 2016 NIST asked the world for locks that survive Shor’s algorithm. 82 entries came in, and years of public attacks followed. In August 2024 the first three became standards: ML-KEM (from Kyber) for agreeing keys, and ML-DSA (from Dilithium) and SLH-DSA (from SPHINCS+) for signatures. IBM researchers co-designed Kyber and Dilithium. Both are built on lattices.",
    lock: "Lattices: find the nearest point in a grid of hundreds of dimensions. ML-KEM-768 works in 768.",
    attack: "No fast attack is known, classical or quantum, at the standards’ sizes.",
    status: "standing",
    verdict: "Standard 2024",
    lesson: "The private key is a good map of the grid. It makes the hard problem easy for whoever holds it.",
    papers: ["pqc-kyber", "pqc-dilithium"],
    toy: "lattice",
  },
  {
    id: "broken-on-the-way",
    label: "Broken on the way",
    years: "2022",
    tagline: "Two contenders fell to ordinary computers.",
    story: "Rainbow, a signature finalist, fell in February 2022 when Ward Beullens recovered a key over a weekend on a laptop. That July, Wouter Castryck and Thomas Decru broke SIKE, a candidate for key exchange, in about an hour on one processor core; their revised attack took ten minutes. Neither needed a quantum computer. That’s why new locks ship beside old ones for now: since 2024 Chrome has paired X25519 with Kyber, now ML-KEM, so an attacker has to break both.",
    lock: "Multivariate equations (Rainbow) and isogenies between elliptic curves (SIKE).",
    attack: "New math, on the computers we already have.",
    status: "broken",
    verdict: "Broken 2022",
    lesson: "New locks need years of public attack before they’re trusted alone.",
    papers: ["pqc-sidh-break"],
    toy: "hybrid",
  },
  {
    id: "models",
    label: "Models join in",
    years: "2025–2026",
    tagline: "The attack keeps getting cheaper, and AI is doing cryptanalysis.",
    story: "In May 2025 Craig Gidney estimated RSA-2048 could fall to under a million noisy qubits in under a week, down from 20 million in 2019. In July 2026 Anthropic showed a model finding a key-recovery attack on HAWK, a candidate signature scheme. In November an internal Claude model found quantum algorithms for the lattice problems under ML-KEM and ML-DSA that beat every known method as keys grow, with Lean proofs written by AI. They’re galactic: far too costly at the real key sizes. A reply the next day argued no computer in our universe could run them at sizes that matter.",
    lock: "ML-KEM and ML-DSA, and RSA while it lasts.",
    attack: "Cheaper quantum estimates, and models that find attacks.",
    status: "watched",
    verdict: "Standing, watched",
    lesson: "Results like these arrive without warning. Systems have to be able to swap algorithms.",
    papers: ["pqc-gidney-rsa", "pqc-claude-cryptanalysis", "pqc-galactic-lattices", "pqc-thermodynamic-limits"],
    toy: "qubits",
  },
  {
    id: "next",
    label: "What’s next",
    years: "2030–2035",
    tagline: "Deadlines, and one simple sum.",
    story: "NIST’s transition plan, final in October 2026, deprecates RSA and elliptic-curve cryptography after 2030 and disallows them after 2035. The sum that matters is Michele Mosca’s. If a secret has to stay secret for X years, moving to new locks takes Y years, and a big enough quantum computer is Z years away, then you’re already late when X + Y is more than Z.",
    lock: "ML-KEM and ML-DSA for public keys, and AES-256 for the secrets they carry.",
    attack: "Whatever comes next. Plan to swap.",
    status: "standing",
    verdict: "Deadline 2035",
    lesson: "List your keys, move the long-lived secrets first, and keep the ability to swap.",
    papers: [],
    toy: "mosca",
  },
]

export function getCryptoEra(id: string): CryptoEra {
  return CRYPTO_ERAS.find((era) => era.id === id) ?? CRYPTO_ERAS[0]
}

export const STATUS_LOOKS: Record<LockStatus, { label: string; ink: string; paper: string }> = {
  broken: { label: "Broken", ink: "#b3261e", paper: "#fdecea" },
  standing: { label: "Standing", ink: "#1f7a3a", paper: "#e8f5ec" },
  threatened: { label: "On notice", ink: "#9a5b00", paper: "#fff4e0" },
  watched: { label: "Watched", ink: "#1f5fa5", paper: "#e8f0fb" },
}

/** What a big quantum computer does to each lock in use today. */
export const QUANTUM_SCORECARD: readonly { lock: string; effect: string; answer: string; status: LockStatus }[] = [
  { lock: "RSA, Diffie–Hellman, elliptic curves", effect: "Broken outright by Shor’s algorithm.", answer: "ML-KEM for keys; ML-DSA or SLH-DSA for signatures.", status: "broken" },
  { lock: "AES-128", effect: "Grover’s search needs about 2⁶⁴ steps instead of 2¹²⁸, in theory. The steps are slow, and they don’t split well across machines.", answer: "Still approved. AES-256 for the longest-lived secrets.", status: "watched" },
  { lock: "SHA-256, SHA-3", effect: "Little change.", answer: "SLH-DSA builds signatures from hashes alone.", status: "standing" },
  { lock: "ML-KEM, ML-DSA", effect: "No known fast attack at their sizes. The 2026 galactic algorithms only win at sizes far beyond them.", answer: "Keep them, and keep the ability to swap.", status: "standing" },
]

// ─── By hand: Caesar, and al-Kindi's letter count ─────────────────────────

const A = 65

export function caesar(text: string, shift: number): string {
  const s = ((shift % 26) + 26) % 26
  return text.toUpperCase().replace(/[A-Z]/g, (letter) => String.fromCharCode(((letter.charCodeAt(0) - A + s) % 26) + A))
}

/** How often each letter turns up in English, A to Z, in percent. */
const ENGLISH = [8.2, 1.5, 2.8, 4.3, 12.7, 2.2, 2.0, 6.1, 7.0, 0.15, 0.77, 4.0, 2.4, 6.7, 7.5, 1.9, 0.095, 6.0, 6.3, 9.1, 2.8, 0.98, 2.4, 0.15, 2.0, 0.074]

/** Every possible shift, best English first: lower score reads more like English. */
export function crackCaesar(cipher: string): { shift: number; text: string; score: number }[] {
  return Array.from({ length: 26 }, (_, shift) => {
    const text = caesar(cipher, -shift)
    const counts = new Array(26).fill(0)
    for (const letter of text) if (letter >= "A" && letter <= "Z") counts[letter.charCodeAt(0) - A]++
    const total = counts.reduce((sum, count) => sum + count, 0) || 1
    const score = counts.reduce((sum, count, index) => {
      const expected = (ENGLISH[index] / 100) * total
      return sum + (count - expected) ** 2 / expected
    }, 0)
    return { shift, text, score }
  }).sort((a, b) => a.score - b.score)
}

export const CAESAR_MESSAGE = "MEET ME AT THE RECORD STORE AT NOON"

// ─── Enigma: the crib ──────────────────────────────────────────────────────

/** “Weather”: the morning report started the same way every day. */
export const ENIGMA_CRIB = "WETTER"
/** Illustrative, not a real intercept: built so most spots clash. */
export const ENIGMA_CIPHER = "MKHTWSEJRIMXYEEERTAOEE"

/** Where the crib's letters land on themselves, at this spot. Any clash rules the spot out. */
export function cribClashes(cipher: string, crib: string, at: number): number[] {
  return Array.from(crib).flatMap((letter, index) => (cipher[at + index] === letter ? [at + index] : []))
}

/** The spots the crib could sit at: no letter lands on itself. */
export function cribSpots(cipher: string, crib: string): number[] {
  return Array.from({ length: cipher.length - crib.length + 1 }, (_, at) => at).filter((at) => cribClashes(cipher, crib, at).length === 0)
}

// ─── DES: the key space ────────────────────────────────────────────────────

/** Deep Crack, 1998: about 90 billion keys a second. */
export const DEEP_CRACK_KEYS_PER_SECOND = 9e10
const SECONDS_PER_YEAR = 365.25 * 24 * 3600
const UNIVERSE_YEARS = 1.38e10

/** Seconds to try every key of this length at this rate. */
export function searchSeconds(bits: number, keysPerSecond = DEEP_CRACK_KEYS_PER_SECOND): number {
  return 2 ** bits / keysPerSecond
}

function round(value: number): string {
  return value >= 10 ? Math.round(value).toLocaleString("en-US") : value.toFixed(1).replace(/\.0$/, "")
}

function plural(value: string, unit: string): string {
  return `${value} ${unit}${value === "1" ? "" : "s"}`
}

/** A duration a person can read: “9.3 days”, “about 10²⁰ years”. */
export function formatDuration(seconds: number): string {
  if (seconds < 1) return "under a second"
  if (seconds < 120) return plural(round(seconds), "second")
  if (seconds < 7200) return plural(round(seconds / 60), "minute")
  if (seconds < 3 * 86400) return plural(round(seconds / 3600), "hour")
  if (seconds < 2 * SECONDS_PER_YEAR) return plural(round(seconds / 86400), "day")
  const years = seconds / SECONDS_PER_YEAR
  if (years < 1e6) return plural(round(years), "year")
  return `about 10${superscript(Math.floor(Math.log10(years)))} years`
}

/** How many times the age of the universe, when it's at least once. */
export function universeAges(seconds: number): number {
  return seconds / SECONDS_PER_YEAR / UNIVERSE_YEARS
}

export function superscript(value: number): string {
  const digits = "⁰¹²³⁴⁵⁶⁷⁸⁹"
  return String(value).replace(/\d/g, (digit) => digits[Number(digit)]).replace("-", "⁻")
}

// ─── Public keys: factoring by hand ────────────────────────────────────────

/** Two primes multiplied: the bigger they get, the longer the search. */
export const FACTOR_PRESETS = [3233, 1_022_117, 999_962_000_357] as const
export const RSA_2048_DIGITS = 617

/** Trial division: try 2, then every odd number up to the square root. */
export function trialDivide(n: number): { p: number; q: number; tries: number } {
  if (n % 2 === 0) return { p: 2, q: n / 2, tries: 1 }
  let tries = 1
  for (let d = 3; d * d <= n; d += 2) {
    tries++
    if (n % d === 0) return { p: d, q: n / d, tries }
  }
  return { p: n, q: 1, tries }
}

// ─── Shor: finding the period ──────────────────────────────────────────────

export function gcd(a: number, b: number): number {
  while (b) [a, b] = [b, a % b]
  return Math.abs(a)
}

/** a⁰, a¹, a², … mod n, until the loop comes back to 1. Its length is the period. */
export function remainders(a: number, n: number): number[] {
  const seen = [1]
  for (let value = a % n; value !== 1 && seen.length < n; value = (value * a) % n) seen.push(value)
  return seen
}

export type ShorResult = { period: number; half: number; factors: [number, number] } | { period: number; unlucky: "odd" | "minus-one" }

/** The classical half of Shor's algorithm: from the period to the factors. */
export function shorSplit(a: number, n: number): ShorResult {
  const period = remainders(a, n).length
  if (period % 2) return { period, unlucky: "odd" }
  const half = remainders(a, n)[period / 2]
  if (half === n - 1) return { period, unlucky: "minus-one" }
  const factors = [gcd(half - 1, n), gcd(half + 1, n)].sort((x, y) => x - y) as [number, number]
  return { period, half, factors }
}

/** The bases worth trying: share no factor with n. */
export function shorBases(n: number): number[] {
  return Array.from({ length: n - 3 }, (_, index) => index + 2).filter((a) => gcd(a, n) === 1)
}

export const SHOR_NUMBERS = [15, 21, 35] as const

// ─── New locks: the nearest point on a lattice ─────────────────────────────

export type Vec = readonly [number, number]

/** Short and nearly square: the private key. */
export const PRIVATE_BASIS: readonly [Vec, Vec] = [[5, 1], [-1, 4]]
/** The same grid of points, described by long, skewed vectors: the public key. */
export const PUBLIC_BASIS: readonly [Vec, Vec] = [[17, 16], [21, 21]]
export const LATTICE_TARGET: Vec = [5.5, 13.5]

/** Babai's rounding: write the target in the basis, round, and step back out. */
export function roundToLattice(basis: readonly [Vec, Vec], target: Vec): Vec {
  const [[a, b], [c, d]] = basis
  const det = a * d - b * c
  const x = Math.round((d * target[0] - c * target[1]) / det)
  const y = Math.round((-b * target[0] + a * target[1]) / det)
  return [x * a + y * c, x * b + y * d]
}

/** Every grid point in a box, from the private basis. */
export function latticePoints(box: { minX: number; maxX: number; minY: number; maxY: number }): Vec[] {
  const [[a, b], [c, d]] = PRIVATE_BASIS
  const points: Vec[] = []
  for (let i = -12; i <= 12; i++) for (let j = -12; j <= 12; j++) {
    const x = i * a + j * c, y = i * b + j * d
    if (x >= box.minX && x <= box.maxX && y >= box.minY && y <= box.maxY) points.push([x, y])
  }
  return points
}

export function distance(p: Vec, q: Vec): number {
  return Math.hypot(p[0] - q[0], p[1] - q[1])
}

// ─── Models join in: qubits built and needed ───────────────────────────────

export const QUBIT_MARKS: readonly { label: string; qubits: number; kind: "built" | "needed" }[] = [
  { label: "IBM Condor, one chip, built 2023", qubits: 1_121, kind: "built" },
  { label: "RSA-2048 in under a week: Gidney, 2025", qubits: 1_000_000, kind: "needed" },
  { label: "RSA-2048 in 8 hours: Gidney and Ekerå, 2019", qubits: 20_000_000, kind: "needed" },
]

// ─── What's next: Mosca's sum ──────────────────────────────────────────────

/** Years to spare: negative means late. Shelf life + migration time against the years until a quantum computer. */
export function moscaMargin(shelfLife: number, migration: number, quantumYears: number): number {
  return quantumYears - (shelfLife + migration)
}
