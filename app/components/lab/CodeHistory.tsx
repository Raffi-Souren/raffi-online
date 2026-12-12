"use client"

import type { CSSProperties } from "react"
import { Terminal } from "lucide-react"
import { CODE_ERAS, getCodeEra, SCREEN_LOOKS, tokens, type CodeEra, type CodeEraId } from "@/lib/code-history"
import ExplodedStory from "./ExplodedStory"

/** What writing the program looked like in this era, as text you can read and copy. */
function EraScreen({ era }: { era: CodeEra }) {
  const look = SCREEN_LOOKS[era.id]
  const cursorRow = era.screen.lines.findIndex((line) => line.includes("|"))
  const tones = Object.fromEntries(Object.entries(look.tones).map(([tone, color]) => [`--tone-${tone}`, color])) as CSSProperties
  return (
    <figure className="era-screen" data-era={era.id} style={{ ...tones, margin: 0, background: look.background }}>
      <figcaption className="era-screen-bar">
        <Terminal size={12} aria-hidden="true" />
        <span>{era.screen.title}</span>
        <span className="era-screen-when">{era.years}</span>
      </figcaption>
      <div style={{ position: "relative" }}>
        <pre aria-label={`${era.label}: adding up 1 to 10`} style={{ margin: 0, textShadow: look.glow ? `0 0 6px ${look.glow}88` : undefined }}>
          {era.screen.lines.map((line, row) => (
            <span key={row} className="era-screen-line">
              {tokens(era.id, line).map((token, index) => token.text === "|"
                ? <span key={index} className="era-caret" aria-hidden="true" />
                : <span key={index} style={{ color: `var(--tone-${token.tone})` }}>{token.text}</span>)}
              {"\n"}
            </span>
          ))}
        </pre>
        {era.screen.popup && cursorRow >= 0 && (
          <ul aria-label="Suggestions" className="era-popup" style={{ top: `calc(${cursorRow + 1} * 1.6em + 12px)`, left: `calc(${era.screen.lines[cursorRow].indexOf("|")} * 1ch + 14px)` }}>
            {era.screen.popup.map((entry, index) => <li key={entry} data-picked={index === era.screen.popup!.length - 1}>{entry}</li>)}
          </ul>
        )}
      </div>
      <p className="era-screen-status">{era.screen.status}</p>
    </figure>
  )
}

/**
 * The art of code: the same small program through five eras, each a machine
 * that comes apart into layers, like the decks in At the controls did.
 */
export default function CodeHistory({ era, onEraChange, active = true, motionPaused = false }: { era: string; onEraChange: (era: string) => void; active?: boolean; motionPaused?: boolean }) {
  return (
    <ExplodedStory<CodeEraId>
      eraId={getCodeEra(era).id}
      onEraChange={onEraChange}
      name="code-history"
      title="The art of code"
      intro="One small job, adding up 1 to 10, written five ways. Break each machine apart to see what changed."
      eras={CODE_ERAS}
      loadScene={loadScene}
      screen={(era) => <EraScreen era={getCodeEra(era.id)} />}
      stageLabel={(era) => `${era.label}: an illustrative machine that comes apart in five layers`}
      booting="Booting the machine…"
      layersLabel="Machine layers"
      footnote="Illustrative models, not museum pieces. Every screen runs the same program."
      active={active}
      motionPaused={motionPaused}
    />
  )
}

const loadScene = () => import("./code-history-scene").then((module) => module.createCodeHistoryScene)
