import type { RadioStation } from "@/data/radio-stations"

interface CassetteProps {
  station: Pick<RadioStation, "name" | "look">
  /** How far the tape has run, 0 to 1: the tape winds from the left reel onto the right. */
  progress?: number
  /** The reels turn while the tape plays and stop where they are when it doesn't. */
  spinning?: boolean
  /** Print the station's name on the label (only legible at the larger sizes). */
  named?: boolean
  width?: number
  className?: string
}

const HUB_Y = 21

/** A station's cassette, drawn in its own colors. */
export default function Cassette({ station, progress = 0.08, spinning = false, named = false, width, className }: CassetteProps) {
  const { shell, edge, label, stripe, hub } = station.look
  const run = Math.min(1, Math.max(0, Number.isFinite(progress) ? progress : 0))
  // The tape pack on each reel: full on the left at the start, full on the right at the end.
  const pack = (share: number) => 4.1 + 2.7 * Math.sqrt(share)
  const reel = (cx: number) => (
    <g className="cassette-reel">
      <circle cx={cx} cy={HUB_Y} r={3.6} fill={hub} />
      <circle cx={cx} cy={HUB_Y} r={1.6} fill="#10151b" />
      {[0, 120, 240].map((angle) => (
        <rect key={angle} x={cx - 0.45} y={HUB_Y - 1.8} width={0.9} height={1.2} fill={hub} transform={`rotate(${angle} ${cx} ${HUB_Y})`} />
      ))}
    </g>
  )
  return (
    <svg
      className={`cassette${className ? ` ${className}` : ""}`}
      data-spinning={spinning}
      width={width}
      height={width ? Math.round((width * 48) / 76) : undefined}
      viewBox="0 0 76 48"
      aria-hidden="true"
      focusable="false"
    >
      <rect x={0.5} y={0.5} width={75} height={47} rx={5} fill={shell} stroke={edge} />
      {[[3.5, 3.5], [72.5, 3.5], [3.5, 44.5], [72.5, 44.5]].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r={1.1} fill={edge} />
      ))}
      <rect x={6} y={4} width={64} height={29} rx={2.5} fill={label} />
      {named && (
        <g fill="#1d242c" fontSize={4.4} fontWeight={800}>
          <text x={10} y={9.6} letterSpacing={0.5}>{station.name}</text>
          <text x={66} y={9.6} textAnchor="end" opacity={0.55}>A</text>
        </g>
      )}
      <rect x={6} y={11} width={64} height={2.2} fill={stripe} />
      <rect x={16} y={14} width={44} height={14} rx={7} fill="#10151b" />
      <circle cx={27} cy={HUB_Y} r={pack(1 - run)} fill="#5c3e27" />
      <circle cx={49} cy={HUB_Y} r={pack(run)} fill="#5c3e27" />
      {reel(27)}
      {reel(49)}
      <path d="M17 47.5 L21 37 H55 L59 47.5 Z" fill="#000" fillOpacity={0.2} stroke={edge} strokeWidth={0.6} />
      <circle cx={26} cy={42.5} r={1.6} fill="#10151b" />
      <circle cx={50} cy={42.5} r={1.6} fill="#10151b" />
    </svg>
  )
}
