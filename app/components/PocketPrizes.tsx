"use client"

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react"
import { X } from "lucide-react"
import { readGameStorage, writeGameStorage } from "@/lib/game-utils"
import {
  MACHINES, PRIZES, SHELF_KEY, needleAt, pocketSpin, readPocketShelf, stopPocketSpin,
  type Bank, type Prize, type Shelf,
} from "@/lib/pocket-prizes-engine"

const banks: Bank[] = [0, 1]
const capsuleColors = ["#f47031", "#22afa2", "#ffcd44", "#4380cf", "#ed3b59"]
const ink = "#201c32"
const cream = "#fff4ce"
const brass = "#ffc653"

const charms = {
  token: <>
    <circle cx="50" cy="53" r="40" fill="#bb6121" /><circle cx="50" cy="48" r="40" fill={brass} />
    <circle cx="50" cy="48" r="32" fill="none" stroke="#ffed9a" />
    <path d="M23 59H77M31 32V68M69 32V68M24 39Q32 30 39 44Q50 57 61 44Q68 30 76 39M50 49V59" fill="none" />
  </>,
  cup: <>
    <path d="M25 26H75L68 91H32Z" fill="#368bc9" />
    <path d="M27 40H73M30 79H70" stroke={cream} fill="none" />
    <path d="M19 27L25 13H75L81 27Z" fill={cream} />
    <path d="M50 69C20 50 46 42 50 53C54 42 80 50 50 69Z" fill={brass} />
  </>,
  bird: <>
    <path d="M42 73L36 89H28M61 72L57 89H49" stroke="#fb9948" fill="none" />
    <path d="M94 30L77 20V34Z" fill={brass} />
    <path d="M6 77L32 51L50 43C43 3 91 4 82 31C75 49 93 85 46 80Z" fill="#8e9fbe"/>
    <path d="M51 35Q68 50 80 36L79 46Q74 57 47 46Z" fill="#49c7aa" />
    <path d="M17 68Q38 41 61 54Q58 75 17 68" fill="#565175"/>
    <circle cx="68" cy="24" r="4" fill={brass}/>
  </>,
  tower: <>
    <path d="M32 57L27 90M68 57L73 90M29 66L72 87M71 66L28 87" stroke="#9ba3ae" />
    <path d="M23 30V63Q50 72 77 63V30" fill="#c2683d" />
    <path d="M36 38V60M49 38V61M63 37V60" stroke="#ffae62"/>
    <path d="M22 47H78M14 31L50 8L86 31Q50 38 14 31Z" fill="#4a7691"/>
  </>,
  cat: <>
    <path d="M17 42L15 13L38 27Q48 23 62 27L84 13L82 43C106 102 -8 100 17 42Z" fill="#686581" />
    <path d="M31 53Q27 38 41 46M59 46Q73 38 69 53" fill={brass} stroke={brass}/>
    <path d="M45 59L50 63L55 59Z" fill="#ffac8c" stroke="#ffac8c" />
    <path d="M25 60L8 57M25 67L7 70M75 60L92 57M75 67L93 70" stroke={cream}/>
  </>,
  disc: <>
    <circle cx="50" cy="50" r="42" fill={ink} stroke={cream} />
    <path d="M15 44Q17 25 39 17M85 56Q83 75 61 83M23 46Q25 32 41 25M77 54Q75 68 59 75" stroke="#746f91" fill="none" />
    <circle cx="50" cy="50" r="19" fill="#ff5363" /><circle cx="50" cy="50" r="5" fill={cream} />
  </>,
  tape: <>
    <rect x="5" y="20" width="90" height="62" rx="8" fill="#39bfae" />
    <rect x="12" y="28" width="76" height="36" rx="4" fill={cream} />
    <path d="M15 36H85" stroke="#ee493d" />
    <circle cx="32" cy="49" r="8" fill="#8888bd"/><circle cx="68" cy="49" r="8" fill="#8888bd"/>
    <path d="M24 82L28 71H72L76 82" fill={ink}/>
  </>,
  cans: <>
    <path d="M15 65C-2 -7 102 -7 85 65" stroke={ink} strokeWidth="16" fill="none" />
    <path d="M15 65C-2 -7 102 -7 85 65" stroke={cream} strokeWidth="8" fill="none" />
    <rect x="8" y="47" width="28" height="40" rx="11" fill="#ef4761" />
    <rect x="64" y="47" width="28" height="40" rx="11" fill="#ef4761" />
    <path d="M25 50V84M75 50V84" />
  </>,
  mic: <>
    <path d="M31 78Q46 95 68 88" stroke={cream} fill="none"/>
    <path d="M18 73L53 31L74 51L30 84Z" fill="#3586af"/>
    <circle cx="65" cy="33" r="24" fill={brass}/>
    <path d="M49 16L82 50M40 32L67 57M63 10L88 34M32 58L46 72"/>
  </>,
  keys: <>
    <rect x="7" y="20" width="86" height="60" rx="6" fill="#ab83db" />
    <path d="M17 45H83V72H17Z" fill={cream}/>
    <path d="M29 49V59M42 49V59M67 49V59M18 33H34" strokeWidth="8" />
    <path d="M55 33H56M66 33H67M77 33H78" stroke="#ffdc7d" strokeWidth="6" />
  </>,
}

function Charm({ id }: { id: Prize }) {
  return <g stroke={ink} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">{charms[id]}</g>
}

// The cabinet in the room has two glass bins, each five capsules across.
function Machine({ bank, turning }: { bank: Bank; turning: boolean }) {
  const key = useId().replace(/:/g, "")
  const { color } = MACHINES[bank]
  const steel = `url(#${key}metal)`
  return <svg viewBox="0 0 170 276" aria-hidden="true" style={{ width: "100%", height: "100%" }}>
    <defs>
      <linearGradient id={key+"metal"} x2="0" y2="1">
        <stop stopColor="#fff9db"/><stop offset=".45" stopColor="#b9bab5"/>
        <stop offset=".55" stopColor="#616578"/><stop offset="1" stopColor="#e6dacf"/>
      </linearGradient>
      <radialGradient id={key+"shine"} cx=".33" cy=".21" r=".8">
        <stop stopColor="#fff" stopOpacity=".82"/><stop offset=".42" stopColor="white" stopOpacity="0"/>
        <stop offset="1" stopColor="#110a19" stopOpacity=".62"/>
      </radialGradient>
    </defs>
    <rect x="3" y="3" width="164" height="269" rx="9" fill="#141320"/>
    <rect x="5" y="1" width="160" height="227" rx="8" fill={color}/>
    <path d="M11 10H159" stroke="#fff" strokeOpacity=".34" strokeWidth="4"/>
    <rect x="8" y="16" width="154" height="149" fill={steel}/>
    <rect x="15" y="16" width="140" height="149" fill="#241929"/>
    <rect x="17" y="18" width="136" height="80" fill={bank ? "#ffad70" : "#7bcac7"}/>
    <g transform="translate(45 15) scale(.8)"><Charm id={bank ? "disc" : "bird"}/></g>
    {Array.from({length: 15}, (_, i) => {
      const row = Math.floor(i/5)
      const x = 30 + i%5 * 27 + Math.sin(i) * 2
      const y = 149 - row * 27 + Math.cos(i * 2) * 3
      return <g transform={`translate(${x} ${y}) rotate(${Math.sin(i+bank)*43})`} key={i}>
        <circle r="15" fill={capsuleColors[(i*3+row+bank)%5]} stroke={ink}/>
        <path d="M-14 0Q0 5 14 0" stroke={cream} strokeWidth="2" fill="none"/>
        <circle r="15" fill={`url(#${key}shine)`}/>
      </g>
    })}
    <path d="M20 19H42L27 160H20ZM122 19H129L116 160H109Z" fill="#fff" opacity=".17"/>
    <rect x="4" y="164" width="162" height="87" rx="6" fill="#f2deb8" />
    <rect x="11" y="171" width="148" height="72" rx="3" fill="#393442"/>
    <circle cx="56" cy="206" r="32" fill={steel} stroke={ink} strokeWidth="3"/>
    <circle cx="56" cy="206" r="23" fill="#434556" stroke="#fbeacb" strokeWidth="2"/>
    <g className={turning ? "pp-turn" : undefined}>
      <rect x="29" y="198" width="54" height="16" rx="4" fill={color} stroke={ink} strokeWidth="2"/>
      <path d="M33 201H79" stroke="#fff" opacity=".45" strokeWidth="3"/>
    </g>
    <rect x="99" y="178" width="52" height="14" fill={cream}/>
    <text x="125" y="188.5" fill="#a02821" fontSize="9" fontWeight="900" textAnchor="middle">FREE PLAY</text>
    <rect x="101" y="196" width="48" height="39" rx="4" fill="#0d0c13"/>
    <path d="M105 201H145L142 212H108Z" fill="#934136"/>
    <path d="M12 258H158M12 264H158" stroke="#504959" strokeWidth="3"/>
  </svg>
}

type Spin = ReturnType<typeof pocketSpin>
type Round =
  | { stage: "choose" | "shelf" }
  | { stage: "spin" | "miss"; spin: Spin; misses: number }
  | { stage: "win"; id: Prize; foil: boolean; improved: boolean }

export default function PocketPrizes({ onClose, active = true, initialBank = 0 }: { onClose: () => void; active?: boolean; initialBank?: Bank }) {
  const [shelf, setShelf] = useState<Shelf>(() => readPocketShelf(readGameStorage(SHELF_KEY)))
  const [bank, setBank] = useState<Bank>(initialBank)
  const [round, setRound] = useState<Round>({ stage: "choose" })
  const [temporary, setTemporary] = useState(false)
  const root = useRef<HTMLElement>(null)
  const needle = useRef<HTMLSpanElement>(null)
  const elapsed = useRef(0)
  const shown = useRef(0)
  const { stage } = round
  const collected = Object.keys(shelf).length
  const foils = Object.values(shelf).filter(v => v === 2).length
  const machine = MACHINES[bank]

  useEffect(() => {
    if (!active) return
    root.current?.querySelector<HTMLButtonElement>("[data-primary]")?.focus({ preventScroll: true })
  }, [active, stage, bank])

  // Judge the last frame the player saw. There is no wall-clock jump on resume.
  useEffect(() => {
    if (!active || round.stage !== "spin") return
    let last = performance.now()
    function frame(now: number) {
      if (round.stage !== "spin") return
      elapsed.current += Math.max(0, Math.min(50, now - last))
      last = now
      shown.current = needleAt(round.spin, elapsed.current)
      if (needle.current) needle.current.style.left = shown.current * 100 + "%"
      id = requestAnimationFrame(frame)
    }
    let id = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(id)
  }, [active, round])

  function start(index: Bank) {
    const misses = round.stage === "miss" && index === bank ? round.misses : 0
    setBank(index)
    shown.current = elapsed.current = 0
    if (needle.current) needle.current.style.left = "0%"
    setRound({ stage: "spin", misses, spin: pocketSpin(index, shelf, misses) })
  }

  function stop() {
    if (round.stage !== "spin") return
    const win = stopPocketSpin(round.spin, shown.current, shelf)
    if (!win) {
      setRound({ ...round, stage: "miss", misses: round.misses + 1 })
      return
    }
    const raw = JSON.stringify(win.shelf)
    writeGameStorage(SHELF_KEY, raw)
    setTemporary(readGameStorage(SHELF_KEY) !== raw)
    setShelf(win.shelf)
    setRound({ stage: "win", id: win.id, foil: win.foil, improved: shelf[win.id] !== win.shelf[win.id] })
  }

  function keys(event: KeyboardEvent<HTMLElement>) {
    if (!active) return
    event.stopPropagation()
    if (event.key === "Escape") return onClose()
    if (event.key === "Tab") {
      const buttons = root.current?.querySelectorAll<HTMLButtonElement>("button:enabled")
      if (!buttons?.length) return
      const first = buttons[0], last = buttons[buttons.length - 1]
      if (event.target === (event.shiftKey ? first : last)) {
        event.preventDefault()
        ;(event.shiftKey ? last : first).focus()
      }
    }
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault()
      if (stage === "choose") setBank(event.key === "ArrowLeft" ? 0 : 1)
    }
    if ((event.key === " " || event.key === "Enter") && (event.repeat || stage === "spin" && event.currentTarget.querySelector("[data-primary]") === event.target)) {
      event.preventDefault()
      if (!event.repeat) stop()
    }
  }

  const choose = () => setRound({ stage: "choose" })
  return <section ref={root} className="pocket-prizes" role="dialog" aria-modal="true"
    aria-label="Pocket Prizes" onKeyDown={keys} data-active={active}>
    <style>{prizeStyles}</style>
    <header>
      <button onClick={onClose} aria-label="Close Pocket Prizes"><X size={21} /></button>
      <h2>★ Pocket Prizes ★</h2>
      <button data-primary={stage === "shelf" || undefined} onClick={stage === "shelf" ? choose : () => setRound({stage: "shelf"})}>
        {stage === "shelf" ? "Back" : `Shelf ${collected}/10`}
      </button>
    </header>
    {stage === "shelf" ? <div className="pp-shelf">
      {banks.map(i => <div key={i}>
        <h3 style={{ color: i ? "#ff9980" : "#93d9ff" }}>{MACHINES[i].name}</h3>
        <ul>{MACHINES[i].ids.map(id => <li key={id} data-foil={shelf[id] === 2}>
          {shelf[id] ? <>
            <svg aria-hidden="true" viewBox="0 0 100 100"><Charm id={id} /></svg>
            <span>{shelf[id] === 2 && "★ "}{PRIZES[id]}</span>
          </> : <span aria-label="Uncollected">?</span>}
        </li>)}</ul>
      </div>)}
      <p>{temporary ? "Saved for this session only" : `${collected}/10 collected · ${foils} foil · On this device`}</p>
    </div> : <div className="pp-play">
      {round.stage === "win" ? <div className="pp-reveal">
        <svg viewBox="0 0 190 182" aria-hidden="true">
          <g className="pp-pop">
            <circle cx="95" cy="91" r="75" fill={round.foil ? brass : cream} stroke={machine.color} strokeWidth="5" />
            <circle cx="95" cy="91" r="65" fill="none" stroke={machine.color} strokeWidth="2" strokeDasharray="3 5"/>
            <g transform="translate(36 32) scale(1.18)"><Charm id={round.id}/></g>
          </g>
          <path className="pp-lid" d="M15 91A80 80 0 0 1 175 91Z" fill={machine.color} stroke={cream} strokeWidth="5"/>
          <path className="pp-base" d="M15 91A80 80 0 0 0 175 91Z" fill={brass} stroke={cream} strokeWidth="5"/>
        </svg>
      </div> : <div className="pp-machines">
        {banks.map(i => {
          const selected = i === bank
          const spec = MACHINES[i]
          const ids: readonly Prize[] = spec.ids
          const n = ids.reduce<number>((total, id) => total + (shelf[id] ? 1 : 0), 0)
          return <button className="pp-machine" key={i} data-primary={stage === "choose" && selected || undefined}
            disabled={stage !== "choose" && !selected} aria-label={selected && stage === "spin" ? "Stop crank" : `Play ${spec.name}, ${n} of 5 prizes`}
            onClick={stage === "spin" ? stop : () => start(i)}>
            <Machine bank={i} turning={stage === "spin" && selected && active}/>
            <span style={{ background: spec.color }}>{spec.name} · {n}/5</span>
          </button>
        })}
      </div>}
      <div className="pp-controls" role="status">
        {stage === "choose" && <p>Pick a machine. Stop the needle on gold.</p>}
        {(round.stage === "spin" || round.stage === "miss") && <>
          <p>{stage === "miss" ? "Missed it. Try a slower spin." : "Aim for the star to win foil."}</p>
          <div className="pp-track" aria-hidden="true">
            <span className="pp-target" style={{left: (round.spin.center - round.spin.radius) * 100 + "%", width: round.spin.radius * 200 + "%"}}/>
            <span className="pp-star" style={{left: (round.spin.center - round.spin.core) * 100 + "%", width: round.spin.core * 200 + "%"}}>★</span>
            <span className="pp-needle" ref={needle}/>
          </div>
        </>}
        {round.stage === "win" && <p>
          <strong>{round.foil && "★ Foil · "}{PRIZES[round.id]}</strong>
          {foils === 10 ? "Full foil set!" : collected === 10 ? "Full set! Hit the star for foil." :
            round.improved ? `On the shelf · ${collected}/10` : "Already collected. Try for foil."}
          {temporary && " · Session only"}
        </p>}
        {stage !== "choose" && <div className="pp-actions">
          <button data-primary className="pp-action" onClick={stage === "spin" ? stop : () => start(bank)}>
            {stage === "spin" ? "Stop on gold" : stage === "miss" ? "Try again" : "Spin again"}
          </button>
          <button onClick={choose}>Switch</button>
        </div>}
      </div>
    </div>}
  </section>
}

const prizeStyles = `
.pocket-prizes {
  position:absolute; inset:0; z-index:12; isolation:isolate; container: pocket / size;
  display:flex; flex-direction:column; color:#fff3d1;
  background:radial-gradient(ellipse at 50% 6%,#ffa74350,transparent 74%),
    repeating-linear-gradient(0deg,#261826 0 24px,#341e26 24px 26px);
}
.pocket-prizes button {
  touch-action:manipulation; min-height:44px; min-width:44px; font-size:13px; font-weight:800;
  display:flex; align-items:center; justify-content:center;
  border:1px solid #fff0c45c; border-radius:10px; background:#170f1b; padding:0 10px;
}
.pocket-prizes button:focus-visible {outline:3px solid #fff39d; outline-offset:1px}
.pocket-prizes button:active {transform:translateY(1px)}
.pocket-prizes header {
  display:flex; align-items:center; justify-content:space-between; gap:4px; padding:6px;
  background:linear-gradient(#a3261d,#ce3720 55%,#a31f18); border-block:3px solid #fcc477; flex-shrink:0;
}
.pocket-prizes header h2 {
  text-transform:uppercase; font:900 clamp(14px,4.65cqw,32px)/1 "Arial Narrow",Arial,sans-serif;
  color:#ffe8be; text-align:center; text-shadow:0 2px #831609;
}
.pocket-prizes header button {background:#650f13; font-size:12px; padding:0 8px}
.pp-play {
  display:grid; min-height:0; flex:1; grid-template-rows:minmax(0,1fr) auto; gap:10px;
  padding:clamp(6px,2cqh,20px) 10px;
}
.pp-machines {
  display:flex; justify-content:center; gap:8px; container-type:size; min-height:0;
}
.pocket-prizes .pp-machine {
  display:grid; grid-template-rows:minmax(0,1fr) 36px; height:100%; width:min(48%, 66cqh);
  padding:0; border:none; background:transparent; border-radius:4px;
}
.pp-machine span {
  display:flex; align-items:center; justify-content:center; height:34px;
  line-height:1.1; font-size:clamp(12px,4.8cqw,16px); border:1px solid #ffe5b978;
  border-radius:7px; box-shadow:0 3px 0 #120e1b;
}
.pp-machine:disabled {opacity:.44}
.pp-machine:not(:disabled):hover {filter:brightness(1.1)}
.pp-turn {transform-origin:56px 206px; animation:pp-crank 2s linear infinite}
@keyframes pp-crank { to { transform:rotate(360deg) } }
.pp-controls {
  display:grid; width:min(100%,450px); gap:9px; align-content:center;
  text-align:center; justify-self:center; font-size:clamp(13px,3.5cqw,16px); font-weight:700;
}
.pp-controls p,.pp-shelf p {margin:0; line-height:1.25; text-align:center}
.pp-controls strong {display:block; color:#ffda70; font-size:clamp(19px,5cqw,26px)}
.pp-track {
  position:relative; height:25px; margin:0 3px; background:#111221;
  border:2px solid #dcb780; border-radius:6px;
}
.pp-track span {position:absolute; top:0; bottom:0}
.pp-target {background:#f5a522}
.pp-star {display:grid; place-items:center; background:#ffe18a; color:#58202a; font-size:14px}
.pp-track .pp-needle {
  left:0; transform:translateX(-50%); top:-5px; bottom:-5px; width:6px;
  border-radius:3px; border:1px solid #2c1220; background:#fff; box-shadow:0 0 6px #ffede7;
}
.pp-actions {display:flex; gap:8px}
.pocket-prizes .pp-action {flex:1; background:#ffd66b; color:#211621; font-size:16px}
.pp-reveal {display:grid; min-height:0; justify-items:center; grid-template-rows:minmax(0,1fr); overflow:hidden}
.pp-reveal svg {width:100%; height:100%; max-width:390px}
.pp-lid,.pp-base { animation:pp-crack .55s ease-in forwards }
.pp-base { --open:55% }
.pp-pop { transform-origin:center; animation:pp-pop .36s .2s both }
@keyframes pp-crack {30% {transform:rotate(3deg); transform-origin:center} to {transform:translateY(var(--open,-55%)); opacity:0}}
@keyframes pp-pop {from {transform:scale(.2)} 80% {transform:scale(1.07)} to {transform:scale(1)}}
.pp-shelf {
  display:grid; align-content:safe center; width:min(100%,670px); align-self:center;
  gap:10px; padding:8px; overflow-y:auto; flex:1;
}
.pp-shelf h3 {font-weight:800; font-size:14px; margin:0 0 5px}
.pp-shelf p {font-size:12px}
.pp-shelf ul {display:grid; grid-template-columns:repeat(5,1fr); padding:0; gap:4px}
.pp-shelf li {
  display:grid; grid-template-rows:1fr auto; place-items:center; min-width:0; padding:4px 1px;
  border-radius:6px; background:#201929; box-shadow:inset 0 0 0 1px #ffeab747;
  font-size:clamp(11px,2.8cqw,14px); text-align:center; line-height:1.15;
}
.pp-shelf li[data-foil=true] {box-shadow:inset 0 0 0 2px #ffd773; color:#ffd773; background:#3f2634}
.pp-shelf li span:only-child {font-weight:900; opacity:.5; font-size:19px}
.pp-shelf svg {width:100%; height:min(14cqh,95px)}
@container pocket (height < 360px) and (width > 440px) {
  .pp-play {grid-template-columns:52% minmax(0,1fr); grid-template-rows:minmax(0,1fr)}
  .pp-controls {font-size:13px}
  .pocket-prizes header {padding:1px 8px}
  .pp-shelf {grid-template-columns:1fr 1fr}
  .pp-shelf p {grid-column:1 / -1}
}
@media (prefers-reduced-motion:reduce) {
  .pp-turn,.pp-pop {animation:none}
  .pp-lid,.pp-base {display:none}
}
`
