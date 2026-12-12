"use client"

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react"
import { ArrowLeft, ArrowRight, ExternalLink, Lock, LockOpen } from "lucide-react"
import { PQC_READING } from "@/data/research-papers"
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
  QUBIT_MARKS,
  remainders,
  roundToLattice,
  RSA_2048_DIGITS,
  searchSeconds,
  shorBases,
  shorSplit,
  SHOR_NUMBERS,
  STATUS_LOOKS,
  superscript,
  trialDivide,
  universeAges,
  type CryptoEra,
  type CryptoToyId,
  type Vec,
} from "@/lib/crypto-history"

const focus = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#225fa5]"
const button: CSSProperties = { display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 36, border: "1px solid #afbecb", background: "#fff", color: "#2b4860", borderRadius: 3, padding: "7px 10px", fontSize: 12, cursor: "pointer", fontFamily: "inherit" }
// The bench is dark, like the stage in The art of code.
const benchButton: CSSProperties = { ...button, background: "#18222d", borderColor: "#3a4c5e", color: "#e6edf3" }
const picked: CSSProperties = { background: "#9cc4ff", borderColor: "#9cc4ff", color: "#0d1218", fontWeight: 700 }
const mono: CSSProperties = { fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace", letterSpacing: "0.04em" }
const dim = "#9fb1c2"
const ok = "#7fd36b"
const bad = "#ff8a80"

function Bench({ title, children, note }: { title: string; children: ReactNode; note?: string }) {
  return (
    <section aria-label={title} style={{ padding: "16px 16px 14px", color: "#e6edf3", fontSize: 12.5, lineHeight: 1.6 }}>
      <p style={{ margin: "0 0 10px", fontSize: 10.5, letterSpacing: "0.12em", textTransform: "uppercase", color: "#9cc4ff", fontWeight: 700 }}>{title}</p>
      {children}
      {note && <p style={{ margin: "12px 0 0", fontSize: 11, color: dim }}>{note}</p>}
    </section>
  )
}

function Slider({ label, value, min, max, onChange, suffix = "" }: { label: string; value: number; min: number; max: number; onChange: (value: number) => void; suffix?: string }) {
  return (
    <label style={{ display: "grid", gap: 4, margin: "8px 0", fontSize: 11.5, color: dim }}>
      <span style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>{label}<output style={{ color: "#e6edf3", fontVariantNumeric: "tabular-nums" }}>{value}{suffix}</output></span>
      <input type="range" min={min} max={max} value={value} onChange={(event) => onChange(Number(event.target.value))} className={focus} style={{ width: "100%", accentColor: "#9cc4ff", minHeight: 24, margin: 0, cursor: "pointer" }} />
    </label>
  )
}

function CaesarToy() {
  const [message, setMessage] = useState(CAESAR_MESSAGE)
  const [shift, setShift] = useState(3)
  const [counted, setCounted] = useState(false)
  const sent = caesar(message, shift)
  const guesses = crackCaesar(sent).slice(0, 3)
  return (
    <Bench title="Break a Caesar shift" note="Short or unusual messages can fool the count. Longer ones almost never do.">
      <label style={{ display: "grid", gap: 4, fontSize: 11.5, color: dim }}>
        Your message
        <input value={message} maxLength={60} onChange={(event) => { setMessage(event.target.value.toUpperCase().replace(/[^A-Z ]/g, "")); setCounted(false) }} className={focus} style={{ ...mono, minHeight: 36, padding: "6px 8px", border: "1px solid #3a4c5e", borderRadius: 3, background: "#18222d", color: "#e6edf3", fontSize: 13 }} />
      </label>
      <Slider label="Secret shift" value={shift} min={1} max={25} onChange={(value) => { setShift(value); setCounted(false) }} />
      <p style={{ margin: "4px 0 10px" }}>Sent: <span data-caesar-sent style={{ ...mono, color: "#ffd894" }}>{sent}</span></p>
      <button type="button" onClick={() => setCounted(true)} className={focus} style={{ ...benchButton, ...picked }}>Count the letters</button>
      {counted && (
        <ol aria-live="polite" data-caesar-guesses style={{ listStyle: "none", margin: "12px 0 0", padding: 0, display: "grid", gap: 4 }}>
          {guesses.map((guess, rank) => (
            <li key={guess.shift} style={{ display: "flex", gap: 10, alignItems: "baseline", color: rank === 0 ? ok : dim }}>
              <span style={{ minWidth: 62, fontVariantNumeric: "tabular-nums" }}>{rank === 0 ? "Best" : `#${rank + 1}`} · {guess.shift}</span>
              <span style={{ ...mono, overflowWrap: "anywhere" }}>{guess.text}</span>
            </li>
          ))}
        </ol>
      )}
      {counted && <p style={{ margin: "8px 0 0", color: dim }}>All 26 shifts tried. The one whose letters look most like English wins: al-Kindi’s trick.</p>}
    </Bench>
  )
}

function CribToy() {
  const last = ENIGMA_CIPHER.length - ENIGMA_CRIB.length
  const [at, setAt] = useState(0)
  const [swept, setSwept] = useState(false)
  const clashes = cribClashes(ENIGMA_CIPHER, ENIGMA_CRIB, at)
  const spots = cribSpots(ENIGMA_CIPHER, ENIGMA_CRIB)
  const cell = (letter: string, index: number, row: "cipher" | "crib") => {
    const clash = row === "crib" ? clashes.includes(at + index) : clashes.includes(index)
    return (
      <span key={`${row}-${index}`} style={{ ...mono, display: "inline-flex", alignItems: "center", justifyContent: "center", width: "1.55em", height: "1.9em", borderRadius: 2, background: clash ? "#5c1f1f" : row === "crib" ? "#24384d" : "transparent", color: clash ? bad : row === "crib" ? "#ffd894" : "#e6edf3", fontWeight: row === "crib" ? 700 : 400 }}>{letter}</span>
    )
  }
  return (
    <Bench title="Slide the crib" note="An illustrative message, not a real intercept. The bombes tested each surviving spot against the rotor settings.">
      <div style={{ overflowX: "auto", paddingBottom: 4 }}>
        <div aria-hidden="true" style={{ fontSize: "clamp(11px, 2.6vw, 14px)", whiteSpace: "nowrap" }}>
          <div>{Array.from(ENIGMA_CIPHER, (letter, index) => cell(letter, index, "cipher"))}</div>
          <div style={{ paddingLeft: `calc(${at} * 1.55em)`, transition: "padding-left 160ms ease" }}>{Array.from(ENIGMA_CRIB, (letter, index) => cell(letter, index, "crib"))}</div>
          {swept && (
            <div>{Array.from({ length: ENIGMA_CIPHER.length }, (_, index) => (
              <span key={index} style={{ ...mono, display: "inline-flex", justifyContent: "center", width: "1.55em", color: index <= last ? (spots.includes(index) ? ok : "#5f6f7f") : "transparent" }}>{index <= last ? (spots.includes(index) ? "●" : "×") : "·"}</span>
            ))}</div>
          )}
        </div>
      </div>
      <Slider label="Crib position" value={at} min={0} max={last} onChange={setAt} />
      <p aria-live="polite" data-crib-verdict style={{ margin: "2px 0 10px", color: clashes.length ? bad : ok }}>
        {clashes.length ? `${ENIGMA_CRIB[clashes[0] - at]} lands on ${ENIGMA_CIPHER[clashes[0]]}. Enigma can’t do that, so this spot is ruled out.` : "No letter lands on itself. The crib could sit here."}
      </p>
      <button type="button" onClick={() => setSwept(true)} className={focus} style={{ ...benchButton, ...picked }}>Rule out every spot</button>
      {swept && <p aria-live="polite" data-crib-spots style={{ margin: "8px 0 0" }}>{last + 1} spots, {last + 1 - spots.length} ruled out. {spots.length} left for the bombe: {spots.map((spot) => spot + 1).join(", ")}.</p>}
    </Bench>
  )
}

function KeyspaceToy() {
  const [bits, setBits] = useState(56)
  const seconds = searchSeconds(bits)
  const ages = universeAges(seconds)
  return (
    <Bench title="Try every key" note={`At Deep Crack’s 1998 speed: about 90 billion keys a second. A real search finds the key halfway through, on average.`}>
      <div role="group" aria-label="Key sizes" style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 6 }}>
        {[[40, "Export, 1990s"], [56, "DES"], [64, "64-bit"], [128, "AES-128"], [256, "AES-256"]].map(([size, name]) => (
          <button key={size} type="button" aria-pressed={bits === size} onClick={() => setBits(Number(size))} className={focus} style={{ ...benchButton, ...(bits === size ? picked : {}) }}>{name}</button>
        ))}
      </div>
      <Slider label="Key length" value={bits} min={8} max={256} suffix=" bits" onChange={setBits} />
      <p style={{ margin: "6px 0 0" }}>Keys to try: <strong style={{ ...mono, color: "#ffd894" }}>2{superscript(bits)}</strong></p>
      <p aria-live="polite" data-keyspace-time style={{ margin: "4px 0 0", fontSize: 18, fontWeight: 700, color: ages >= 1 ? ok : bad }}>{formatDuration(seconds)}</p>
      <p style={{ margin: "2px 0 0", color: dim }}>{ages >= 1 ? `That’s ${ages >= 1e6 ? `10${superscript(Math.floor(Math.log10(ages)))}` : Math.round(ages).toLocaleString("en-US")} times the age of the universe.` : "Short enough to wait for."}</p>
      <p style={{ margin: "10px 0 0", color: dim }}>A quantum computer running Grover’s search needs about <span style={{ ...mono, color: "#e6edf3" }}>2{superscript(Math.ceil(bits / 2))}</span> steps instead, and each step is slow. That’s why the longest-lived secrets move to 256-bit keys.</p>
    </Bench>
  )
}

function FactorToy() {
  const [n, setN] = useState<number>(FACTOR_PRESETS[0])
  const [result, setResult] = useState<ReturnType<typeof trialDivide> | null>(null)
  return (
    <Bench title="Find the two primes" note="Real attacks use the number field sieve, far faster than this. RSA-2048 is still out of reach.">
      <div role="group" aria-label="Numbers to factor" style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        {FACTOR_PRESETS.map((preset) => (
          <button key={preset} type="button" aria-pressed={n === preset} onClick={() => { setN(preset); setResult(null) }} className={focus} style={{ ...benchButton, ...mono, ...(n === preset ? picked : {}) }}>{preset.toLocaleString("en-US")}</button>
        ))}
      </div>
      <p style={{ margin: "12px 0 8px" }}>Multiplying two primes is one step. Getting them back means trying divisors, one by one.</p>
      <button type="button" onClick={() => setResult(trialDivide(n))} className={focus} style={{ ...benchButton, ...picked }}>Factor it</button>
      {result && (
        <p aria-live="polite" data-factor-result style={{ margin: "12px 0 0", fontSize: 15 }}>
          <span style={{ ...mono, color: ok }}>{n.toLocaleString("en-US")} = {result.p.toLocaleString("en-US")} × {result.q.toLocaleString("en-US")}</span>
          <br /><span style={{ fontSize: 12, color: dim }}>{result.tries.toLocaleString("en-US")} divisions tried, for a {String(n).length}-digit number.</span>
        </p>
      )}
      <p style={{ margin: "12px 0 0", color: dim }}>Six more digits cost about a thousand times the tries. RSA-2048 has {RSA_2048_DIGITS} digits: about 10{superscript(308)} tries this way.</p>
    </Bench>
  )
}

function PeriodToy() {
  const [n, setN] = useState<number>(SHOR_NUMBERS[0])
  const [baseIndex, setBaseIndex] = useState(2)
  const bases = shorBases(n)
  const a = bases[baseIndex % bases.length]
  const loop = remainders(a, n)
  const result = shorSplit(a, n)
  return (
    <Bench title="Find the rhythm" note="A quantum computer finds the period of a 617-digit number. This page can only do it for tiny ones, the slow way.">
      <div role="group" aria-label="Numbers to split" style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
        {SHOR_NUMBERS.map((value) => (
          <button key={value} type="button" aria-pressed={n === value} onClick={() => { setN(value); setBaseIndex(value === 15 ? 2 : 0) }} className={focus} style={{ ...benchButton, ...mono, ...(n === value ? picked : {}) }}>N = {value}</button>
        ))}
        <button type="button" onClick={() => setBaseIndex((value) => value + 1)} className={focus} style={benchButton}>Another base</button>
      </div>
      <p style={{ margin: "12px 0 6px" }}>Powers of <strong style={mono}>{a}</strong>, keeping the remainder after dividing by {n}:</p>
      <ol aria-label={`Powers of ${a} mod ${n}`} style={{ listStyle: "none", display: "flex", flexWrap: "wrap", gap: 4, margin: 0, padding: 0 }}>
        {loop.map((value, power) => (
          <li key={power} style={{ ...mono, padding: "3px 6px", borderRadius: 3, border: "1px solid #3a4c5e", background: power === loop.length / 2 && "factors" in result ? "#24384d" : "#18222d" }}>
            <span style={{ color: dim, fontSize: 10 }}>{a}{superscript(power)}</span> {value}
          </li>
        ))}
        <li aria-label="and back to 1" style={{ ...mono, padding: "3px 6px", color: ok }}>↺ 1</li>
      </ol>
      <p aria-live="polite" data-period-result style={{ margin: "12px 0 0" }}>
        {"factors" in result ? (
          <>The loop is <strong>{result.period}</strong> long. Halfway round is {result.half}, so {n} shares a factor with {result.half - 1} and {result.half + 1}: <strong style={{ ...mono, color: ok }}>{n} = {result.factors[0]} × {result.factors[1]}</strong></>
        ) : (
          <span style={{ color: "#ffd894" }}>The loop is {result.period} long, {result.unlucky === "odd" ? "an odd length" : `and halfway round is ${n - 1}`}: an unlucky base. Shor’s algorithm just picks another.</span>
        )}
      </p>
    </Bench>
  )
}

const BOX = { minX: -3, maxX: 23, minY: -2, maxY: 23 }

function LatticeToy() {
  const [basis, setBasis] = useState<"private" | "public">("private")
  const vectors = basis === "private" ? PRIVATE_BASIS : PUBLIC_BASIS
  const found = roundToLattice(vectors, LATTICE_TARGET)
  const nearest = roundToLattice(PRIVATE_BASIS, LATTICE_TARGET)
  const right = found[0] === nearest[0] && found[1] === nearest[1]
  const points = latticePoints(BOX)
  // The y axis points up, as on graph paper.
  const at = ([x, y]: Vec) => [x - BOX.minX, BOX.maxY - y] as const
  const [tx, ty] = at(LATTICE_TARGET), [fx, fy] = at(found), [ox, oy] = at([0, 0])
  return (
    <Bench title="Find the nearest point" note="In two dimensions your eye finds it at once. ML-KEM-768 hides it in 768, where nothing can see.">
      <div role="group" aria-label="Which basis" style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 10 }}>
        <button type="button" aria-pressed={basis === "private"} onClick={() => setBasis("private")} className={focus} style={{ ...benchButton, ...(basis === "private" ? picked : {}) }}>Private key: short arrows</button>
        <button type="button" aria-pressed={basis === "public"} onClick={() => setBasis("public")} className={focus} style={{ ...benchButton, ...(basis === "public" ? picked : {}) }}>Public key: long arrows</button>
      </div>
      <svg viewBox={`-0.5 -0.5 ${BOX.maxX - BOX.minX + 1} ${BOX.maxY - BOX.minY + 1}`} role="img" aria-label={`A grid of points. Rounding with the ${basis} basis lands on (${found.join(", ")}), ${distance(found, LATTICE_TARGET).toFixed(1)} from the target.`} style={{ width: "100%", maxWidth: 360, display: "block", margin: "0 auto", background: "#101820", borderRadius: 4 }}>
        {points.map((point) => { const [x, y] = at(point); return <circle key={point.join()} cx={x} cy={y} r={0.32} fill="#5c7186" /> })}
        {vectors.map((vector) => { const [x, y] = at(vector); return <line key={vector.join()} x1={ox} y1={oy} x2={x} y2={y} stroke="#9cc4ff" strokeWidth={0.22} strokeLinecap="round" /> })}
        <line x1={tx} y1={ty} x2={fx} y2={fy} stroke={right ? ok : bad} strokeWidth={0.18} strokeDasharray="0.5 0.35" />
        <circle cx={fx} cy={fy} r={0.6} fill="none" stroke={right ? ok : bad} strokeWidth={0.22} />
        <path d={`M${tx - 0.55} ${ty - 0.55}L${tx + 0.55} ${ty + 0.55}M${tx + 0.55} ${ty - 0.55}L${tx - 0.55} ${ty + 0.55}`} stroke="#ffd894" strokeWidth={0.24} strokeLinecap="round" />
      </svg>
      <p aria-live="polite" data-lattice-result style={{ margin: "10px 0 0", color: right ? ok : bad }}>
        {right ? `Rounding with the short arrows lands on (${found.join(", ")}), the nearest point: ${distance(found, LATTICE_TARGET).toFixed(1)} away.` : `The long arrows describe the same grid, but rounding with them lands on (${found.join(", ")}), ${distance(found, LATTICE_TARGET).toFixed(1)} away. Wrong point.`}
      </p>
    </Bench>
  )
}

function HybridToy() {
  const [quantum, setQuantum] = useState(false)
  const [newMath, setNewMath] = useState(false)
  const open = quantum && newMath
  const lock = (name: string, kind: string, broken: boolean) => (
    <div style={{ flex: "1 1 140px", border: `1px solid ${broken ? "#7a2e2e" : "#2e5a3c"}`, borderRadius: 4, padding: "10px 12px", background: broken ? "#2a1515" : "#13241a" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 700 }}>{broken ? <LockOpen size={14} color={bad} aria-hidden="true" /> : <Lock size={14} color={ok} aria-hidden="true" />}{name}</div>
      <div style={{ fontSize: 11, color: dim }}>{kind} · {broken ? "broken" : "holding"}</div>
    </div>
  )
  return (
    <Bench title="Two locks on one door" note="This is how Chrome and most big sites agree keys today: X25519MLKEM768.">
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {lock("X25519", "elliptic curve", quantum)}
        {lock("ML-KEM-768", "lattice", newMath)}
      </div>
      <div role="group" aria-label="What if" style={{ display: "grid", gap: 6, margin: "12px 0" }}>
        <button type="button" aria-pressed={quantum} onClick={() => setQuantum((value) => !value)} className={focus} style={{ ...benchButton, justifyContent: "flex-start", ...(quantum ? picked : {}) }}>What if a big quantum computer arrives?</button>
        <button type="button" aria-pressed={newMath} onClick={() => setNewMath((value) => !value)} className={focus} style={{ ...benchButton, justifyContent: "flex-start", ...(newMath ? picked : {}) }}>What if ML-KEM goes the way of SIKE?</button>
      </div>
      <p aria-live="polite" data-hybrid-result style={{ margin: 0, fontWeight: 700, color: open ? bad : ok }}>
        {open ? "Both broken: the session key is out." : quantum || newMath ? "One lock broken, and the session key still holds. It’s mixed from both." : "Both holding. The session key is mixed from both locks."}
      </p>
    </Bench>
  )
}

function QubitsToy() {
  const max = Math.log10(1e8)
  return (
    <Bench title="Qubits built, and qubits needed" note="Counts of noisy physical qubits, on a log scale. Error rates and speed matter as much as the count. IBM’s roadmap aims for Starling, 200 error-corrected qubits, by 2029.">
      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 12 }}>
        {QUBIT_MARKS.map((mark) => (
          <li key={mark.label}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 11.5 }}><span>{mark.label}</span><strong style={{ ...mono, whiteSpace: "nowrap", color: mark.kind === "built" ? "#9cc4ff" : "#ffd894" }}>{mark.qubits.toLocaleString("en-US")}</strong></div>
            <div aria-hidden="true" style={{ height: 10, marginTop: 4, borderRadius: 5, background: "#18222d", overflow: "hidden" }}>
              <div style={{ width: `${(Math.log10(mark.qubits) / max) * 100}%`, height: "100%", background: mark.kind === "built" ? "#9cc4ff" : "#ffb23e" }} />
            </div>
          </li>
        ))}
      </ul>
      <p style={{ margin: "14px 0 0" }}>The estimate fell twentyfold in six years. The gap is closing from both ends.</p>
    </Bench>
  )
}

function MoscaToy() {
  const [shelfLife, setShelfLife] = useState(10)
  const [migration, setMigration] = useState(5)
  const [quantumYears, setQuantumYears] = useState(15)
  const margin = moscaMargin(shelfLife, migration, quantumYears)
  const span = Math.max(shelfLife + migration, quantumYears, 1)
  return (
    <Bench title="Mosca’s sum" note="Nobody knows Z. That’s the point: pick your own guess, and see whether you can afford to be wrong.">
      <div role="group" aria-label="Examples" style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        {[["A chat", 1], ["Tax records", 7], ["A mortgage", 30], ["Health records", 50]].map(([name, years]) => (
          <button key={name} type="button" aria-pressed={shelfLife === years} onClick={() => setShelfLife(Number(years))} className={focus} style={{ ...benchButton, ...(shelfLife === years ? picked : {}) }}>{name}</button>
        ))}
      </div>
      <Slider label="X · how long it must stay secret" value={shelfLife} min={0} max={50} suffix=" yrs" onChange={setShelfLife} />
      <Slider label="Y · how long moving to new locks takes" value={migration} min={0} max={15} suffix=" yrs" onChange={setMigration} />
      <Slider label="Z · years to a big quantum computer" value={quantumYears} min={1} max={40} suffix=" yrs" onChange={setQuantumYears} />
      <div aria-hidden="true" style={{ position: "relative", height: 26, margin: "10px 0 6px", borderRadius: 3, background: "#18222d", overflow: "hidden" }}>
        <div style={{ position: "absolute", inset: "0 auto 0 0", width: `${(migration / span) * 100}%`, background: "#3a6ea5" }} />
        <div style={{ position: "absolute", top: 0, bottom: 0, left: `${(migration / span) * 100}%`, width: `${(shelfLife / span) * 100}%`, background: "#ffb23e" }} />
        <div style={{ position: "absolute", top: -2, bottom: -2, left: `calc(${(quantumYears / span) * 100}% - 1px)`, width: 2, background: "#ffffff" }} />
      </div>
      <p style={{ margin: 0, fontSize: 11, color: dim }}><span style={{ color: "#7fb0e6" }}>■</span> moving · <span style={{ color: "#ffb23e" }}>■</span> still secret · <span style={{ color: "#fff" }}>|</span> quantum computer</p>
      <p aria-live="polite" data-mosca-result style={{ margin: "10px 0 0", fontSize: 15, fontWeight: 700, color: margin >= 0 ? ok : bad }}>
        {margin >= 0 ? `${margin} ${margin === 1 ? "year" : "years"} to spare.` : `Late by ${-margin} ${margin === -1 ? "year" : "years"}. Anything recorded today could still matter when it’s read.`}
      </p>
    </Bench>
  )
}

const TOYS: Record<CryptoToyId, () => JSX.Element> = {
  caesar: CaesarToy,
  crib: CribToy,
  keyspace: KeyspaceToy,
  factor: FactorToy,
  period: PeriodToy,
  lattice: LatticeToy,
  hybrid: HybridToy,
  qubits: QubitsToy,
  mosca: MoscaToy,
}

function Stamp({ era }: { era: CryptoEra }) {
  const look = STATUS_LOOKS[era.status]
  return (
    <p data-crypto-status={era.status} style={{ display: "inline-block", margin: "0 0 12px", padding: "3px 9px", border: `2px solid ${look.ink}`, borderRadius: 3, color: look.ink, background: look.paper, fontSize: 11, fontWeight: 800, letterSpacing: "0.1em", textTransform: "uppercase", transform: "rotate(-2deg)" }}>
      <span className="sr-only">Status: </span>{era.verdict}
    </p>
  )
}

/**
 * Breaking codes: nine stops from Caesar to the post-quantum deadline. Each
 * one has a lock, the way it fell or the threat to it, and a toy to try.
 */
export default function CryptoHistory({ eraId: requested, onEraChange }: { eraId: string; onEraChange: (id: string) => void }) {
  const era = getCryptoEra(requested)
  const eraId = era.id
  const index = CRYPTO_ERAS.indexOf(era)
  const Toy = TOYS[era.toy]
  const papers = era.papers.map((id) => PQC_READING.find((paper) => paper.id === id)).filter((paper): paper is NonNullable<typeof paper> => paper !== undefined)
  const goTo = (next: number) => onEraChange(CRYPTO_ERAS[Math.max(0, Math.min(CRYPTO_ERAS.length - 1, next))].id)
  const stripRef = useRef<HTMLDivElement>(null)

  // Keep the current stop in view on a narrow strip, without moving the page.
  useEffect(() => {
    const strip = stripRef.current
    const stop = strip?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (!strip || !stop) return
    const box = strip.getBoundingClientRect(), at = stop.getBoundingClientRect()
    if (at.left < box.left) strip.scrollLeft -= box.left - at.left + 8
    else if (at.right > box.right) strip.scrollLeft += at.right - box.right + 8
  }, [eraId])

  return (
    <div data-crypto-history={eraId}>
      <div style={{ padding: "14px 18px 12px", borderBottom: "1px solid #c4d0d9" }}>
        <h4 style={{ margin: 0, fontSize: 18, fontWeight: 700, letterSpacing: -0.3 }}>Breaking codes</h4>
        <p style={{ margin: "5px 0 12px", fontSize: 12, lineHeight: 1.6, color: "#5b7285", maxWidth: 640 }}>How secrets were locked, how every lock fell, and what a quantum computer changes. Each stop has something to break.</p>
        <div ref={stripRef} role="group" aria-label="Stops" className="era-timeline">
          {CRYPTO_ERAS.map((entry, entryIndex) => (
            <button key={entry.id} type="button" aria-pressed={entry.id === eraId} onClick={() => goTo(entryIndex)} className={`era-stop ${focus}`}>
              <span className="era-stop-years">{entry.years}</span>
              <span className="era-stop-name"><span aria-hidden="true" style={{ display: "inline-block", width: 7, height: 7, marginRight: 5, borderRadius: "50%", background: STATUS_LOOKS[entry.status].ink, verticalAlign: 1 }} />{entry.label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="crypto-body">
        <div data-crypto-bench={era.toy} style={{ minWidth: 0, background: "#0d1218", minHeight: 300 }}>
          <Toy key={era.id} />
        </div>
        <aside aria-label="This stop" style={{ padding: "16px 18px", background: "#ffffff", borderTop: "1px solid #c4d0d9", minWidth: 0 }}>
          <p style={{ margin: "0 0 6px", color: "#6c8397", fontSize: 11 }}>{String(index + 1).padStart(2, "0")} / {era.years}</p>
          <h5 style={{ margin: "0 0 4px", fontSize: 20, lineHeight: 1.2, fontWeight: 700, letterSpacing: -0.4 }}>{era.label}</h5>
          <p style={{ margin: "0 0 10px", fontSize: 12.5, fontWeight: 700, color: "#2b4860" }}>{era.tagline}</p>
          <Stamp era={era} />
          <p aria-live="polite" style={{ margin: "0 0 12px", fontSize: 12, lineHeight: 1.7, color: "#465f73" }}>{era.story}</p>
          <dl style={{ margin: 0, display: "grid", gap: 8, fontSize: 12, lineHeight: 1.55 }}>
            {([["The lock", era.lock], ["The attack", era.attack], ["The lesson", era.lesson]] as const).map(([term, text]) => (
              <div key={term}>
                <dt style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: "#6c8397" }}>{term}</dt>
                <dd style={{ margin: 0, color: "#2b4860" }}>{text}</dd>
              </div>
            ))}
          </dl>
          {papers.length > 0 && (
            <div style={{ marginTop: 14 }}>
              <p style={{ margin: "0 0 6px", fontSize: 10.5, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: "#6c8397" }}>Read the papers</p>
              <ul data-crypto-papers style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 6 }}>
                {papers.map((paper) => (
                  <li key={paper.id}>
                    <a href={paper.url} target="_blank" rel="noopener noreferrer" className={focus} style={{ display: "inline-flex", gap: 5, alignItems: "baseline", color: "#1f5fa5", fontSize: 12, lineHeight: 1.45, textDecoration: "underline", textUnderlineOffset: 2 }}>
                      <span>{paper.title}</span><ExternalLink size={11} aria-hidden="true" style={{ flexShrink: 0 }} />
                    </a>
                    <span style={{ display: "block", fontSize: 10.5, color: "#6c8397" }}>{paper.date}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>

      <div style={{ padding: "12px 16px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, borderTop: "1px solid #c4d0d9" }}>
        <button type="button" disabled={index === 0} onClick={() => goTo(index - 1)} className={`${focus} disabled:opacity-40 disabled:cursor-default`} style={button}><ArrowLeft size={13} aria-hidden="true" />Earlier</button>
        <span aria-live="polite" style={{ fontSize: 11, color: "#5b7489" }}>{index + 1} / {CRYPTO_ERAS.length}{index === CRYPTO_ERAS.length - 1 ? " · Ahead" : ""}</span>
        <button type="button" disabled={index === CRYPTO_ERAS.length - 1} onClick={() => goTo(index + 1)} className={`${focus} disabled:opacity-40 disabled:cursor-default`} style={button}>Next stop <ArrowRight size={13} aria-hidden="true" /></button>
      </div>

      <section aria-label="The quantum scorecard" style={{ padding: "4px 16px 14px" }}>
        <h5 style={{ margin: "0 0 8px", fontSize: 14, fontWeight: 700 }}>What a big quantum computer does to today’s locks</h5>
        <div role="table" aria-label="The quantum scorecard" className="crypto-scorecard">
          {QUANTUM_SCORECARD.map((row) => (
            <div role="row" key={row.lock} style={{ borderLeft: `3px solid ${STATUS_LOOKS[row.status].ink}` }}>
              <div role="rowheader" style={{ fontWeight: 700, color: "#173f6d" }}>{row.lock}</div>
              <div role="cell">{row.effect}</div>
              <div role="cell" style={{ color: "#1f5a36" }}>{row.answer}</div>
            </div>
          ))}
        </div>
        <p style={{ margin: "10px 0 0", color: "#7c8c99", fontSize: 10, lineHeight: 1.6 }}>The toys run in your browser on small numbers. The Enigma message is made up for the demo. Dates and figures are from the papers linked here.</p>
      </section>

      <style jsx>{`
        .crypto-body { display: grid; grid-template-columns: minmax(0, 1fr); }
        .crypto-scorecard { display: grid; gap: 6px; font-size: 12px; line-height: 1.5; color: #465f73; }
        .crypto-scorecard > div { display: grid; grid-template-columns: minmax(0, 1fr); gap: 2px; padding: 8px 10px; background: #f5f8fb; border-radius: 3px; }
        @media (min-width: 900px) {
          .crypto-body { grid-template-columns: minmax(0, 1fr) 300px; }
          .crypto-body > aside { border-top: 0 !important; border-left: 1px solid #c4d0d9; }
          .crypto-scorecard > div { grid-template-columns: 180px minmax(0, 1fr) minmax(0, 1fr); gap: 12px; }
        }
      `}</style>
    </div>
  )
}
