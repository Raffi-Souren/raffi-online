"use client"

import { useEffect, useRef, useState, type CSSProperties } from "react"
import { ArrowLeft, ArrowRight, Layers, Minus, Plus, RotateCcw, RotateCw, Terminal } from "lucide-react"
import { CODE_ERAS, getCodeEra, placeTags, SCREEN_LOOKS, TAG_PIN, tokens, type CodeEra, type CodeEraId } from "@/lib/code-history"
import type { CodeHistorySceneController, CodeHistorySceneState, LayerLabelPoint } from "./code-history-scene"

const focus = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#225fa5]"
const button: CSSProperties = { display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 36, border: "1px solid #afbecb", background: "#fff", color: "#2b4860", borderRadius: 3, padding: "7px 10px", fontSize: 12, cursor: "pointer", fontFamily: "inherit" }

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
export default function CodeHistory({ active = true, motionPaused = false }: { active?: boolean; motionPaused?: boolean }) {
  const [eraId, setEraId] = useState<CodeEraId>("assembler")
  const [separation, setSeparation] = useState(0)
  const [selectedLayer, setSelectedLayer] = useState(4)
  const [reducedMotion, setReducedMotion] = useState(true)
  const [ready, setReady] = useState(false)
  const [unavailable, setUnavailable] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const hostRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<CodeHistorySceneController | null>(null)
  const labelRefs = useRef<Array<HTMLButtonElement | null>>([])
  const era = getCodeEra(eraId)
  const index = CODE_ERAS.indexOf(era)
  const sceneState: CodeHistorySceneState = { era: eraId, separation, selectedLayer, active, motionPaused: motionPaused || reducedMotion }
  const stateRef = useRef(sceneState)
  stateRef.current = sceneState
  const placeLabels = useRef<(points: LayerLabelPoint[]) => void>(() => {})
  placeLabels.current = (points) => {
    const host = hostRef.current
    if (!host) return
    // Measure every tag first, then move them, so the page lays out once a frame.
    const tags = points.map((point, layer) => {
      const label = labelRefs.current[layer]
      const tag = label?.firstElementChild as HTMLElement | null
      return { ...point, label, tag, width: tag?.offsetWidth ?? 0, height: tag?.offsetHeight ?? 0 }
    })
    // The picked layer keeps its spot; the rest make room, top layer first.
    const order = [selectedLayer, 4, 3, 2, 1, 0].filter((layer, position, all) => all.indexOf(layer) === position)
    const placements = placeTags(tags, { width: host.clientWidth, height: host.clientHeight }, order)
    tags.forEach(({ label, tag, x, y, visible }, layer) => {
      if (!label || !tag) return
      const { lift, shift } = placements[layer]
      label.style.visibility = visible ? "visible" : "hidden"
      label.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`
      tag.style.transform = shift ? `translateX(${shift.toFixed(1)}px)` : ""
      const pin = label.lastElementChild as HTMLElement | null
      if (pin) pin.style.height = `${TAG_PIN + lift}px`
    })
  }

  useEffect(() => {
    const preference = matchMedia("(prefers-reduced-motion: reduce)")
    const sync = () => setReducedMotion(preference.matches)
    sync()
    preference.addEventListener("change", sync)
    return () => preference.removeEventListener("change", sync)
  }, [])

  useEffect(() => {
    let cancelled = false
    setReady(false)
    setUnavailable(false)
    import("./code-history-scene").then(({ createCodeHistoryScene }) => {
      if (cancelled || !hostRef.current) return
      sceneRef.current = createCodeHistoryScene(hostRef.current, stateRef.current, () => { if (!cancelled) setUnavailable(true) }, (points) => placeLabels.current(points))
      setReady(true)
    }).catch(() => { if (!cancelled) setUnavailable(true) })
    return () => {
      cancelled = true
      sceneRef.current?.dispose()
      sceneRef.current = null
    }
  }, [attempt])

  useEffect(() => {
    sceneRef.current?.update({ era: eraId, separation, selectedLayer, active, motionPaused: motionPaused || reducedMotion })
  }, [eraId, separation, selectedLayer, active, motionPaused, reducedMotion])

  const goTo = (next: number) => {
    const target = CODE_ERAS[Math.max(0, Math.min(CODE_ERAS.length - 1, next))]
    setEraId(target.id)
    setSelectedLayer(4)
  }
  // Top layer first, the way you'd lift them off.
  const layerOrder = era.layers.map((layer, layerIndex) => ({ ...layer, layerIndex })).reverse()
  const picked = era.layers[selectedLayer] ?? era.layers[4]

  return (
    <div data-code-history={eraId} data-code-history-apart={separation > 0.5}>
      <div style={{ padding: "14px 18px 12px", borderBottom: "1px solid #c4d0d9" }}>
        <h4 style={{ margin: 0, fontSize: 18, fontWeight: 700, letterSpacing: -0.3 }}>The art of code</h4>
        <p style={{ margin: "5px 0 12px", fontSize: 12, lineHeight: 1.6, color: "#5b7285", maxWidth: 640 }}>One small job, adding up 1 to 10, written five ways. Break each machine apart to see what changed.</p>
        <div role="group" aria-label="Eras" className="era-timeline">
          {CODE_ERAS.map((entry, entryIndex) => (
            <button key={entry.id} type="button" aria-pressed={entry.id === eraId} onClick={() => goTo(entryIndex)} className={`era-stop ${focus}`}>
              <span className="era-stop-years">{entry.years}</span>
              <span className="era-stop-name">{entry.label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="code-history-body">
        <div style={{ minWidth: 0, background: "#0d1218" }}>
          <div style={{ position: "relative", height: "clamp(290px, 50vw, 440px)" }}>
            <div ref={hostRef} data-testid="code-history-stage" role="img" aria-label={`${era.label}: an illustrative machine that comes apart in five layers`} style={{ width: "100%", height: "100%", overflow: "hidden" }} />
            {ready && !unavailable && (
              // Tags for the pulled-apart layers; the layer list beside the stage is the keyboard route.
              <div aria-hidden="true" style={{ position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none" }}>
                {era.layers.map((layer, layerIndex) => (
                  <button
                    key={`${eraId}-${layer.label}`}
                    ref={(node) => { labelRefs.current[layerIndex] = node }}
                    type="button"
                    tabIndex={-1}
                    onClick={() => setSelectedLayer(layerIndex)}
                    className="era-tag"
                    data-selected={layerIndex === selectedLayer}
                    style={{ visibility: "hidden" }}
                  >
                    <span>{String(5 - layerIndex).padStart(2, "0")} {layer.label}</span>
                    <i />
                  </button>
                ))}
              </div>
            )}
            {(!ready || unavailable) && (
              <div role="status" style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 12, padding: 24, textAlign: "center", color: "#c9d6df", fontSize: 13 }}>
                <Layers size={28} color="#9cc4ff" aria-hidden="true" />
                <span>{unavailable ? "The 3D view needs WebGL. The story and the screens below still work." : "Booting the machine…"}</span>
                {unavailable && <button type="button" onClick={() => setAttempt((value) => value + 1)} className={focus} style={button}>Try 3D again</button>}
              </div>
            )}
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, padding: "8px 12px", minHeight: 52, borderTop: "1px solid #24303c", color: "#9fb1c2", fontSize: 10 }}>
            <span>Drag to turn · scroll or pinch to zoom</span>
            <div role="group" aria-label="History camera controls" style={{ display: "flex", gap: 4 }}>
              <button type="button" disabled={!ready || unavailable} aria-label="Turn left" onClick={() => sceneRef.current?.rotate(-1)} className={focus} style={{ ...button, padding: 7 }}><RotateCcw size={13} /></button>
              <button type="button" disabled={!ready || unavailable} aria-label="Turn right" onClick={() => sceneRef.current?.rotate(1)} className={focus} style={{ ...button, padding: 7 }}><RotateCw size={13} /></button>
              <button type="button" disabled={!ready || unavailable} aria-label="Zoom out" onClick={() => sceneRef.current?.zoom(-1)} className={focus} style={{ ...button, padding: 7 }}><Minus size={13} /></button>
              <button type="button" disabled={!ready || unavailable} aria-label="Zoom in" onClick={() => sceneRef.current?.zoom(1)} className={focus} style={{ ...button, padding: 7 }}><Plus size={13} /></button>
              <button type="button" disabled={!ready || unavailable} onClick={() => sceneRef.current?.reset()} className={focus} style={{ ...button, padding: "7px 9px" }}>Reset</button>
            </div>
          </div>
        </div>

        <aside aria-label="This era" style={{ padding: "16px 18px", background: "#ffffff", borderTop: "1px solid #c4d0d9", minWidth: 0 }}>
          <p style={{ margin: "0 0 6px", color: "#6c8397", fontSize: 11 }}>{String(index + 1).padStart(2, "0")} / {era.years}</p>
          <h5 style={{ margin: "0 0 4px", fontSize: 20, lineHeight: 1.2, fontWeight: 700, letterSpacing: -0.4 }}>{era.label}</h5>
          <p style={{ margin: "0 0 8px", fontSize: 12.5, fontWeight: 700, color: "#2b4860" }}>{era.tagline}</p>
          <p aria-live="polite" style={{ margin: "0 0 14px", fontSize: 12, lineHeight: 1.7, color: "#465f73" }}>{era.story}</p>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <button type="button" aria-pressed={separation > 0} onClick={() => setSeparation(separation > 0 ? 0 : 1)} className={focus} style={{ ...button, background: "#225fa5", borderColor: "#225fa5", color: "#fff", fontWeight: 700, minHeight: 40 }}>
              <Layers size={14} aria-hidden="true" />{separation > 0 ? "Put it back together" : "Break it apart"}
            </button>
          </div>
          <label style={{ display: "flex", flexDirection: "column", gap: 6, margin: "12px 0", fontSize: 11, color: "#4f677b" }}>
            <span style={{ display: "flex", justifyContent: "space-between" }}>Layer separation <output>{Math.round(separation * 100)}%</output></span>
            <input type="range" min="0" max="1" step="0.01" value={separation} aria-label="Layer separation" onChange={(event) => setSeparation(Number(event.target.value))} className={focus} style={{ width: "100%", accentColor: "#225fa5", minHeight: 24, margin: 0, cursor: "pointer" }} />
          </label>
          <div role="group" aria-label="Machine layers" style={{ display: "grid", gap: 3 }}>
            {layerOrder.map((layer, position) => (
              <button key={layer.label} type="button" aria-pressed={selectedLayer === layer.layerIndex} onClick={() => setSelectedLayer(layer.layerIndex)} className={focus} style={{ ...button, justifyContent: "flex-start", gap: 8, minHeight: 34, padding: "6px 8px", background: selectedLayer === layer.layerIndex ? "#dbe7f1" : "transparent", borderColor: selectedLayer === layer.layerIndex ? "#6489ad" : "transparent" }}>
                <span style={{ color: "#648098", fontVariantNumeric: "tabular-nums", fontSize: 11 }}>{String(position + 1).padStart(2, "0")}</span>
                {layer.label}
              </button>
            ))}
          </div>
          <p aria-live="polite" style={{ margin: "10px 0 0", minHeight: 40, fontSize: 12, lineHeight: 1.6, color: "#465f73" }}>{picked.description}</p>
        </aside>
      </div>

      <div style={{ padding: "14px 16px 4px", borderTop: "1px solid #c4d0d9" }}>
        <EraScreen era={era} />
      </div>

      <div style={{ padding: "12px 16px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
        <button type="button" disabled={index === 0} onClick={() => goTo(index - 1)} className={`${focus} disabled:opacity-40 disabled:cursor-default`} style={button}><ArrowLeft size={13} aria-hidden="true" />Earlier</button>
        <span aria-live="polite" style={{ fontSize: 11, color: "#5b7489" }}>{index + 1} / {CODE_ERAS.length}{index === CODE_ERAS.length - 1 ? " · Today" : ""}</span>
        <button type="button" disabled={index === CODE_ERAS.length - 1} onClick={() => goTo(index + 1)} className={`${focus} disabled:opacity-40 disabled:cursor-default`} style={button}>Next era <ArrowRight size={13} aria-hidden="true" /></button>
      </div>
      <p style={{ margin: 0, padding: "0 16px 14px", color: "#7c8c99", fontSize: 10, lineHeight: 1.6 }}>Illustrative models, not museum pieces. Every screen runs the same program.</p>

      <style jsx>{`
        .code-history-body { display: grid; grid-template-columns: minmax(0, 1fr); }
        @media (min-width: 900px) {
          .code-history-body { grid-template-columns: minmax(0, 1fr) 280px; }
          .code-history-body > aside { border-top: 0 !important; border-left: 1px solid #c4d0d9; }
        }
      `}</style>
    </div>
  )
}
