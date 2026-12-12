"use client"

import type { CSSProperties } from "react"
import { Disc3 } from "lucide-react"
import { getMixEra, MIX_ERAS, MIX_LOOKS, mixTokens, type MixEra, type MixEraId } from "@/lib/mix-history"
import ExplodedStory from "./ExplodedStory"

/** How the same mix looked to the DJ in this era: a sleeve in pencil, then screens. Text you can read and copy. */
function MixScreen({ era }: { era: MixEra }) {
  const look = MIX_LOOKS[era.id]
  const tones = Object.fromEntries(Object.entries(look.tones).map(([tone, color]) => [`--tone-${tone}`, color])) as CSSProperties
  const handwritten = look.font !== "mono"
  return (
    <figure className="era-screen" data-era={era.id} style={{ ...tones, margin: 0, background: look.background }}>
      <figcaption className="era-screen-bar">
        <Disc3 size={12} aria-hidden="true" />
        <span>{era.screen.title}</span>
        <span className="era-screen-when">{era.years}</span>
      </figcaption>
      <pre aria-label={`${era.label}: bringing track B in at 124`} style={handwritten ? { fontFamily: look.font, fontSize: 15, lineHeight: 1.75 } : undefined}>
        {era.screen.lines.map((line, row) => (
          <span key={row} className="era-screen-line">
            {mixTokens(line).map((token, index) => <span key={index} style={{ color: `var(--tone-${token.tone})` }}>{token.text}</span>)}
            {"\n"}
          </span>
        ))}
      </pre>
      <p className="era-screen-status" style={handwritten ? { fontFamily: look.font } : undefined}>{era.screen.status}</p>
    </figure>
  )
}

/**
 * The art of the mix: bringing the next record in on the beat, from two
 * turntables to open decks. Each setup comes apart into layers.
 */
export default function MixHistory({ era, onEraChange, active = true, motionPaused = false }: { era: string; onEraChange: (era: string) => void; active?: boolean; motionPaused?: boolean }) {
  return (
    <ExplodedStory<MixEraId>
      eraId={getMixEra(era).id}
      onEraChange={onEraChange}
      name="mix-history"
      title="The art of the mix"
      intro="One job, bringing the next record in on the beat, done five ways: from two turntables to decks you can build and code yourself. Break each setup apart to see what changed."
      eras={MIX_ERAS}
      loadScene={loadScene}
      screen={(era) => <MixScreen era={getMixEra(era.id)} />}
      stageLabel={(era) => `${era.label}: an illustrative DJ setup that comes apart in five layers`}
      booting="Warming up the decks…"
      layersLabel="Setup layers"
      footnote="Illustrative models, unbranded. Track A plays at 124 BPM; every era brings track B, cut at 121, up to meet it."
      active={active}
      motionPaused={motionPaused}
    />
  )
}

const loadScene = () => import("./mix-history-scene").then((module) => module.createMixHistoryScene)
