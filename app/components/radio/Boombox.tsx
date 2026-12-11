import type { RadioStation } from "@/data/radio-stations"

/*
 * The radio's boombox, drawn as pixel art: every part sits on a whole-number grid and
 * renders with crisp edges, so it stays blocky at any size. Original drawings; no maker's
 * marks.
 */

type Cell = (x: number, y: number) => boolean

/** The filled cells of a `width` x `height` grid as one path, a run of cells per stroke. */
function cells(fill: Cell, width: number, height: number): string {
  let d = ""
  for (let y = 0; y < height; y++) {
    let x = 0
    while (x < width) {
      if (!fill(x, y)) {
        x++
        continue
      }
      let end = x
      while (end < width && fill(end, y)) end++
      d += `M${x} ${y}h${end - x}v1h${x - end}z`
      x = end
    }
  }
  return d
}

const within = (cx: number, cy: number, r: number): Cell => (x, y) => (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r
const both = (...tests: Cell[]): Cell => (x, y) => tests.every((test) => test(x, y))
const not = (test: Cell): Cell => (x, y) => !test(x, y)

/** A rectangle with stepped corners, `step` cells deep. */
function notched(x: number, y: number, w: number, h: number, step: 1 | 2 = 2) {
  if (step === 1) return `M${x + 1} ${y}H${x + w - 1}v1h1V${y + h - 1}h-1v1H${x + 1}v-1h-1V${y + 1}h1z`
  return `M${x + 2} ${y}H${x + w - 2}v1h1v1h1V${y + h - 2}h-1v1h-1v1H${x + 2}v-1h-1v-1h-1V${y + 2}h1v-1h1z`
}

// What's written on each tape's label, by hand.
const SCRAWL: Record<string, string> = {
  badco: "BADCO mixes, side A",
  crate: "Raf's crate - singles",
  clickwheel: "iPod sets. don't erase",
  grail: "THE GRAIL. don't tape over",
}

const TAPE_W = 64
const TAPE_H = 40
const HUB_Y = 18

/** A reel hub in one of two turns; the deck flips between them while the tape runs. */
function hub(cx: number, turn: 0 | 1, color: string) {
  const angles = turn === 0 ? [-90, 30, 150] : [-30, 90, 210]
  const teeth = angles.map((angle) => {
    const radians = (angle * Math.PI) / 180
    return [Math.floor(cx + 2.2 * Math.cos(radians)), Math.floor(HUB_Y + 2.2 * Math.sin(radians))]
  })
  return (
    <g className={`px-hub px-hub-${turn}`}>
      <path d={cells(within(cx, HUB_Y, 2.6), TAPE_W, TAPE_H)} fill={color} />
      <rect x={cx - 1} y={HUB_Y - 1} width={2} height={2} fill="#10151b" />
      {teeth.map(([x, y]) => <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill="#10151b" />)}
    </g>
  )
}

interface PixelCassetteProps {
  station: Pick<RadioStation, "id" | "name" | "look">
  /** How far the tape has run, 0 to 1: it winds from the left reel onto the right. */
  progress?: number
  /** The reels turn while the tape plays and stop where they are when it doesn't. */
  spinning?: boolean
  /** Write on the label (only legible at twice the size and up). */
  named?: boolean
  /** Drawn at whole multiples of its 64 x 40 grid. */
  scale?: 1 | 2 | 3
}

/** A station's cassette in pixels, in its own colors. */
export function PixelCassette({ station, progress = 0.08, spinning = false, named = false, scale = 1 }: PixelCassetteProps) {
  const { shell, edge, label, stripe, hub: hubColor } = station.look
  const run = Math.min(1, Math.max(0, Number.isFinite(progress) ? progress : 0))
  // The tape pack on each reel: full on the left at the start, full on the right at the end.
  const pack = (share: number) => 2.8 + 2.7 * Math.sqrt(share)
  const scrawl = SCRAWL[station.id] ?? station.name
  return (
    <svg
      className="px-cassette"
      data-spinning={spinning}
      width={TAPE_W * scale}
      height={TAPE_H * scale}
      viewBox={`0 0 ${TAPE_W} ${TAPE_H}`}
      shapeRendering="crispEdges"
      aria-hidden="true"
      focusable="false"
    >
      <path d={notched(0, 0, 64, 40)} fill={edge} />
      <path d={notched(1, 1, 62, 38)} fill={shell} />
      <rect x={3} y={1} width={58} height={1} fill="#ffffff" fillOpacity={0.22} />
      <rect x={3} y={38} width={58} height={1} fill="#000000" fillOpacity={0.25} />
      {[[3, 3], [59, 3], [3, 35], [59, 35]].map(([x, y]) => (
        <g key={`${x}-${y}`}>
          <rect x={x} y={y} width={2} height={2} fill={edge} />
          <rect x={x} y={y} width={1} height={1} fill="#ffffff" fillOpacity={0.35} />
        </g>
      ))}
      <path d={notched(5, 3, 54, 23, 1)} fill={label} />
      <rect x={6} y={25} width={52} height={1} fill="#000000" fillOpacity={0.12} />
      <rect x={5} y={10} width={54} height={2} fill={stripe} />
      {named && (
        <>
          <text className="px-scrawl" x={8} y={8.3} fontSize={5.4} textLength={Math.min(47, scrawl.length * 2.3)} lengthAdjust="spacingAndGlyphs" transform="rotate(-1.5 8 8)">
            {scrawl}
          </text>
          <text className="px-side" x={55} y={23.6} fontSize={4}>A</text>
        </>
      )}
      <path d={notched(13, 12, 38, 12, 1)} fill="#10151b" />
      <rect x={15} y={13} width={7} height={1} fill="#ffffff" fillOpacity={0.18} />
      <path d={cells(within(22, HUB_Y, pack(1 - run)), TAPE_W, TAPE_H)} fill="#5c3e27" />
      <path d={cells(within(42, HUB_Y, pack(run)), TAPE_W, TAPE_H)} fill="#5c3e27" />
      {hub(22, 0, hubColor)}
      {hub(42, 0, hubColor)}
      {hub(22, 1, hubColor)}
      {hub(42, 1, hubColor)}
      {Array.from({ length: 11 }, (_, row) => {
        const lean = Math.floor(row / 3)
        return <rect key={row} x={18 - lean} y={28 + row} width={28 + 2 * lean} height={1} fill="#000000" fillOpacity={0.2} />
      })}
      <rect x={23} y={32} width={2} height={2} fill="#10151b" />
      <rect x={39} y={32} width={2} height={2} fill="#10151b" />
      {Array.from({ length: 5 }, (_, slot) => <rect key={slot} x={28 + slot * 2} y={34} width={1} height={3} fill="#000000" fillOpacity={0.4} />)}
    </svg>
  )
}

const SPEAKER = 30
const ring = within(15, 15, 14)
const cone = within(15, 15, 12)

const SPEAKER_ART = {
  rim: cells(within(15, 15, 15), SPEAKER, SPEAKER),
  chrome: cells(both(ring, not(within(15, 15, 13))), SPEAKER, SPEAKER),
  shine: cells(both(ring, not(within(15, 15, 13)), (x, y) => x + y < 20), SPEAKER, SPEAKER),
  shade: cells(both(within(15, 15, 13), not(cone)), SPEAKER, SPEAKER),
  cone: cells(cone, SPEAKER, SPEAKER),
  mesh: cells(both(within(15, 15, 11.5), (x, y) => x % 2 === 1 && y % 2 === 1, not(within(15, 15, 4.5))), SPEAKER, SPEAKER),
  cap: cells(within(15, 15, 3.6), SPEAKER, SPEAKER),
}

/** A round speaker grille. While the tape plays, the cone thumps. */
export function Speaker({ live }: { live: boolean }) {
  return (
    <svg className="bbx-speaker" data-live={live} viewBox={`0 0 ${SPEAKER} ${SPEAKER}`} shapeRendering="crispEdges" aria-hidden="true" focusable="false">
      <path d={SPEAKER_ART.rim} fill="#2b3138" />
      <path d={SPEAKER_ART.chrome} fill="#c9d0d7" />
      <path d={SPEAKER_ART.shine} fill="#ffffff" />
      <path d={SPEAKER_ART.shade} fill="#7d8690" />
      <g className="bbx-cone">
        <path d={SPEAKER_ART.cone} fill="#222830" />
        <path d={SPEAKER_ART.mesh} fill="#5d6772" />
        <path d={SPEAKER_ART.cap} fill="#3c444e" />
        <rect x={13} y={13} width={2} height={1} fill="#7d8792" />
      </g>
    </svg>
  )
}

const VU_W = 32
const VU_H = 20
const arc = (from: number, to: number): Cell => (x, y) => {
  const dx = x + 0.5 - 16
  const dy = y + 0.5 - 21
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI
  return Math.abs(Math.hypot(dx, dy) - 14) < 0.62 && angle >= from && angle < to
}
const VU_ART = {
  green: cells(arc(-150, -62), VU_W, VU_H),
  red: cells(arc(-62, -30), VU_W, VU_H),
  ticks: cells((x, y) => {
    const dx = x + 0.5 - 16
    const dy = y + 0.5 - 21
    const angle = (Math.atan2(dy, dx) * 180) / Math.PI
    const r = Math.hypot(dx, dy)
    return r > 10 && r < 12 && [-140, -115, -90, -65, -40].some((tick) => Math.abs(angle - tick) < 3.2)
  }, VU_W, VU_H),
}
// The housing over the needle's pivot, a half-dome on the meter's bottom edge.
const VU_DOME = cells(within(16, 21, 4.6), VU_W, VU_H - 1)

/** A level meter. The needle rests on the left and swings while the tape plays. */
export function VuMeter({ live, side }: { live: boolean; side: "left" | "right" }) {
  return (
    <svg className="bbx-vu" data-live={live} data-side={side} viewBox={`0 0 ${VU_W} ${VU_H}`} shapeRendering="crispEdges" aria-hidden="true" focusable="false">
      <rect width={VU_W} height={VU_H} fill="#0b0e12" />
      <rect x={1} y={1} width={VU_W - 2} height={VU_H - 2} fill="#1b2129" />
      <rect x={1} y={1} width={VU_W - 2} height={1} fill="#ffffff" fillOpacity={0.12} />
      <path d={VU_ART.green} fill="#41c46f" />
      <path d={VU_ART.red} fill="#e2453a" />
      <path d={VU_ART.ticks} fill="#e9edf2" />
      <g className="bbx-needle">
        <rect x={15.5} y={6} width={1} height={10} fill="#ff6a52" shapeRendering="geometricPrecision" />
      </g>
      <path d={VU_DOME} fill="#0b0e12" />
      <rect x={15} y={16} width={2} height={1} fill="#ffffff" fillOpacity={0.2} />
    </svg>
  )
}

const KNOB = 14
const KNOB_ART = {
  shadow: cells(within(7, 7, 7), KNOB, KNOB),
  body: cells(within(7, 7, 6), KNOB, KNOB),
  face: cells(within(7, 7, 4.6), KNOB, KNOB),
  grip: cells(both(within(7, 7, 6), not(within(7, 7, 5)), (x, y) => (x + y) % 2 === 0), KNOB, KNOB),
}

/** A knob; `turn` (0 to 1) sets where its mark points, from seven o'clock to five. */
export function Knob({ turn }: { turn: number }) {
  const angle = -135 + 270 * Math.min(1, Math.max(0, turn))
  return (
    <svg className="bbx-knob" viewBox={`0 0 ${KNOB} ${KNOB}`} shapeRendering="crispEdges" aria-hidden="true" focusable="false">
      <path d={KNOB_ART.shadow} fill="#2b3138" />
      <path d={KNOB_ART.body} fill="#e3e7eb" />
      <path d={KNOB_ART.grip} fill="#9aa3ad" />
      <path d={KNOB_ART.face} fill="#c6cdd4" />
      <g transform={`rotate(${Math.round(angle)} 7 7)`}>
        <rect x={6.5} y={2.5} width={1} height={3} fill="#1d242c" />
      </g>
    </svg>
  )
}

// The symbols printed over the piano keys, on a 7-cell-tall grid.
const triangle = (left: number, pointsRight: boolean): Cell => (x, y) => {
  const reach = 3 - Math.abs(y - 3)
  const step = pointsRight ? x - left : left + 3 - x
  return step >= 0 && step <= reach && x >= left && x <= left + 3
}
const GLYPHS = {
  rec: { width: 7, cells: within(3.5, 3.5, 3.1) },
  play: { width: 5, cells: triangle(0, true) },
  rew: { width: 9, cells: (x: number, y: number) => triangle(0, false)(x, y) || triangle(4, false)(x, y) },
  ffwd: { width: 9, cells: (x: number, y: number) => triangle(0, true)(x, y) || triangle(4, true)(x, y) },
  pause: { width: 6, cells: (x: number) => x === 0 || x === 1 || x === 4 || x === 5 },
  eject: {
    width: 11,
    cells: (x: number, y: number) =>
      (x <= 3 && y >= 2 && y <= 5) || (x >= 5 && y <= 2 && Math.abs(x - 8) <= y) || (x >= 5 && y >= 4 && y <= 5),
  },
} satisfies Record<string, { width: number; cells: Cell }>

export function KeyGlyph({ name }: { name: keyof typeof GLYPHS }) {
  const glyph = GLYPHS[name]
  return (
    <svg className="bbx-glyph" data-glyph={name} width={glyph.width} height={7} viewBox={`0 0 ${glyph.width} 7`} shapeRendering="crispEdges" aria-hidden="true" focusable="false">
      <path d={cells(glyph.cells, glyph.width, 7)} fill="currentColor" />
    </svg>
  )
}
