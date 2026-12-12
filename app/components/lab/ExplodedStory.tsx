"use client"

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react"
import { ArrowLeft, ArrowRight, ExternalLink, Layers, Minus, Plus, RotateCcw, RotateCw } from "lucide-react"
import { placeTags, TAG_PIN } from "@/lib/code-history"
import type { ExplodedSceneController, ExplodedSceneState, LayerLabelPoint } from "./exploded-scene"

const focus = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#225fa5]"
const button: CSSProperties = { display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 36, border: "1px solid #afbecb", background: "#fff", color: "#2b4860", borderRadius: 3, padding: "7px 10px", fontSize: 12, cursor: "pointer", fontFamily: "inherit" }

/** One stop on a history: a machine in five layers, bottom to top. */
export interface StoryEra<Id extends string> {
  id: Id
  label: string
  years: string
  tagline: string
  story: string
  layers: ReadonlyArray<{ label: string; description: string }>
  sources?: ReadonlyArray<{ label: string; url: string }>
}

export type SceneFactory<Id extends string> = (
  host: HTMLDivElement,
  initial: ExplodedSceneState<Id>,
  onContextLost: () => void,
  onLabels: (points: LayerLabelPoint[]) => void,
) => ExplodedSceneController<Id>

interface ExplodedStoryProps<Id extends string> {
  /** Names the story's root attribute and its stage, e.g. "code-history" gives data-code-history and the code-history-stage test id. */
  eraId: Id
  onEraChange: (id: Id) => void
  name: string
  title: string
  intro: string
  eras: ReadonlyArray<StoryEra<Id>>
  loadScene: () => Promise<SceneFactory<Id>>
  /** The era's screen, below the stage: what doing the job looked like then. */
  screen: (era: StoryEra<Id>) => ReactNode
  stageLabel: (era: StoryEra<Id>) => string
  booting: string
  layersLabel: string
  footnote: string
  active?: boolean
  motionPaused?: boolean
}

/**
 * A history told as machines that come apart: a timeline of eras, a 3D stage
 * whose layers lift off with tags on each, the era's story and layer list
 * beside it, and the era's screen below. The art of code and the art of the
 * mix both use it.
 */
export default function ExplodedStory<Id extends string>({ eraId, onEraChange, name, title, intro, eras, loadScene, screen, stageLabel, booting, layersLabel, footnote, active = true, motionPaused = false }: ExplodedStoryProps<Id>) {
  const [separation, setSeparation] = useState(0)
  const [selectedLayer, setSelectedLayer] = useState(4)
  const [reducedMotion, setReducedMotion] = useState(true)
  const [ready, setReady] = useState(false)
  const [unavailable, setUnavailable] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const hostRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<ExplodedSceneController<Id> | null>(null)
  const labelRefs = useRef<Array<HTMLButtonElement | null>>([])
  const era = eras.find((entry) => entry.id === eraId) ?? eras[0]
  const index = eras.indexOf(era)
  const sceneState: ExplodedSceneState<Id> = { era: eraId, separation, selectedLayer, active, motionPaused: motionPaused || reducedMotion }
  const stateRef = useRef(sceneState)
  stateRef.current = sceneState
  const loadRef = useRef(loadScene)
  loadRef.current = loadScene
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
      label.style.visibility = visible && !placements[layer].hidden ? "visible" : "hidden"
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
    loadRef.current().then((createScene) => {
      if (cancelled || !hostRef.current) return
      sceneRef.current = createScene(hostRef.current, stateRef.current, () => { if (!cancelled) setUnavailable(true) }, (points) => placeLabels.current(points))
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
  }, [eraId, separation, selectedLayer, active, motionPaused, reducedMotion, ready])

  const strip = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const timeline = strip.current
    const current = timeline?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (!timeline || !current) return
    const rect = current.getBoundingClientRect()
    const viewport = timeline.getBoundingClientRect()
    if (rect.left < viewport.left) timeline.scrollLeft -= viewport.left - rect.left + 2
    if (rect.right > viewport.right) timeline.scrollLeft += rect.right - viewport.right + 2
  }, [eraId])

  const goTo = (next: number) => {
    const target = eras[Math.max(0, Math.min(eras.length - 1, next))]
    onEraChange(target.id)
    setSelectedLayer(4)
  }
  // Top layer first, the way you'd lift them off.
  const layerOrder = era.layers.map((layer, layerIndex) => ({ ...layer, layerIndex })).reverse()
  const picked = era.layers[selectedLayer] ?? era.layers[4]
  const root = { [`data-${name}`]: eraId, [`data-${name}-apart`]: separation > 0.5 }
  const last = index === eras.length - 1

  return (
    <div {...root} data-exploded-story={name}>
      <div style={{ padding: "7px 12px", borderBottom: "1px solid #c4d0d9" }}>
        <h4 className="sr-only">{title}</h4>
        <div ref={strip} role="group" aria-label="Eras" className="era-timeline">
          {eras.map((entry, entryIndex) => (
            <button key={entry.id} type="button" aria-pressed={entry.id === eraId} onClick={() => goTo(entryIndex)} className={`era-stop ${focus}`}>
              <span className="era-stop-years">{entry.years}</span>
              <span className="era-stop-name">{entry.label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="exploded-story-body">
        <div style={{ minWidth: 0, background: "#0d1218", alignSelf: "start" }}>
          {/* Leave room for the Lab title bar, navigation and era strip on short laptops. */}
          <div style={{ position: "relative", height: "clamp(290px, min(50vw, 100dvh - 360px), 440px)" }}>
            <div ref={hostRef} aria-hidden={unavailable} data-testid={`${name}-stage`} role="img" aria-label={stageLabel(era)} style={{ width: "100%", height: "100%", overflow: "hidden" }} />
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
            {unavailable ? (
              <Cutaway era={era} apart={separation > 0} layer={selectedLayer} />
            ) : !ready && (
              <div role="status" style={{ position: "absolute", inset: 0, display: "grid", placeContent: "center", gap: 12, justifyItems: "center", color: "#c9d6df", fontSize: 13 }}>
                <Layers size={28} color="#9cc4ff" aria-hidden="true" />{booting}
              </div>
            )}
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, padding: "8px 12px", minHeight: 52, borderTop: "1px solid #324557", background: "#142130", color: "#c2d2e1", fontSize: 11 }}>
            {unavailable ? <>
              <span role="status">Illustration · 3D requires WebGL</span>
              <button type="button" onClick={() => setAttempt(value => value + 1)} className={focus} style={button}>Retry 3D</button>
            </> : <>
            <span>Drag to turn · pinch or use +/− to zoom</span>
            <div role="group" aria-label="History camera controls" style={{ display: "flex", gap: 4 }}>
              <button type="button" disabled={!ready || unavailable} aria-label="Turn left" onClick={() => sceneRef.current?.rotate(-1)} className={focus} style={{ ...button, padding: 7 }}><RotateCcw size={13} /></button>
              <button type="button" disabled={!ready || unavailable} aria-label="Turn right" onClick={() => sceneRef.current?.rotate(1)} className={focus} style={{ ...button, padding: 7 }}><RotateCw size={13} /></button>
              <button type="button" disabled={!ready || unavailable} aria-label="Zoom out" onClick={() => sceneRef.current?.zoom(-1)} className={focus} style={{ ...button, padding: 7 }}><Minus size={13} /></button>
              <button type="button" disabled={!ready || unavailable} aria-label="Zoom in" onClick={() => sceneRef.current?.zoom(1)} className={focus} style={{ ...button, padding: 7 }}><Plus size={13} /></button>
              <button type="button" disabled={!ready || unavailable} onClick={() => sceneRef.current?.reset()} className={focus} style={{ ...button, padding: "7px 9px" }}>Reset</button>
            </div>
            </>}
          </div>
        </div>

        <aside aria-label="This era" style={{ padding: "16px 18px", background: "#ffffff", borderTop: "1px solid #c4d0d9", minWidth: 0 }}>
          <p style={{ margin: "0 0 6px", color: "#6c8397", fontSize: 11 }}>{String(index + 1).padStart(2, "0")} / {era.years}</p>
          <h5 style={{ margin: "0 0 4px", fontSize: 20, lineHeight: 1.2, fontWeight: 700, letterSpacing: -0.4 }}>{era.label}</h5>
          <p style={{ margin: "0 0 8px", fontSize: 12.5, fontWeight: 700, color: "#2b4860" }}>{era.tagline}</p>
          <p aria-live="polite" style={{ margin: "0 0 14px", fontSize: 12, lineHeight: 1.7, color: "#465f73" }}>{era.story}</p>
          {era.sources && (
            <ul aria-label="Sources" data-era-sources style={{ listStyle: "none", margin: "-4px 0 14px", padding: 0, display: "grid", gap: 2 }}>
              {era.sources.map((source) => (
                <li key={source.url}><a href={source.url} target="_blank" rel="noopener noreferrer" className={`${focus} hover:underline`} style={{ display: "inline-flex", alignItems: "center", gap: 5, minHeight: 28, color: "#225fa5", fontSize: 11 }}><ExternalLink size={11} aria-hidden="true" />{source.label}</a></li>
              ))}
            </ul>
          )}
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <button type="button" aria-pressed={separation > 0} onClick={() => setSeparation(separation > 0 ? 0 : 1)} className={focus} style={{ ...button, background: "#225fa5", borderColor: "#225fa5", color: "#fff", fontWeight: 700, minHeight: 40 }}>
              <Layers size={14} aria-hidden="true" />{separation > 0 ? "Put it back together" : "Break it apart"}
            </button>
          </div>
          {!unavailable && <label style={{ display: "flex", flexDirection: "column", gap: 6, margin: "12px 0", fontSize: 11, color: "#4f677b" }}>
            <span style={{ display: "flex", justifyContent: "space-between" }}>Layer separation <output>{Math.round(separation * 100)}%</output></span>
            <input type="range" min="0" max="1" step="0.01" value={separation} aria-label="Layer separation" onChange={(event) => setSeparation(Number(event.target.value))} className={focus} style={{ width: "100%", accentColor: "#225fa5", minHeight: 24, margin: 0, cursor: "pointer" }} />
          </label>}
          <div role="group" aria-label={layersLabel} style={{ display: "grid", gap: 3, marginTop: 10 }}>
            {layerOrder.map((layer, position) => (
              <button key={layer.label} type="button" aria-pressed={selectedLayer === layer.layerIndex} onClick={() => { setSelectedLayer(layer.layerIndex); if (unavailable) setSeparation(1) }} className={focus} style={{ ...button, justifyContent: "flex-start", gap: 8, minHeight: 34, padding: "6px 8px", background: selectedLayer === layer.layerIndex ? "#dbe7f1" : "transparent", borderColor: selectedLayer === layer.layerIndex ? "#6489ad" : "transparent" }}>
                <span style={{ color: "#648098", fontVariantNumeric: "tabular-nums", fontSize: 11 }}>{String(position + 1).padStart(2, "0")}</span>
                {layer.label}
              </button>
            ))}
          </div>
          <p aria-live="polite" style={{ margin: "10px 0 0", minHeight: 40, fontSize: 12, lineHeight: 1.6, color: "#465f73" }}>{picked.description}</p>
        </aside>
      </div>

      <div style={{ padding: "14px 16px 4px", borderTop: "1px solid #c4d0d9" }}>
        <p style={{ margin: "0 0 12px", fontSize: 12, lineHeight: 1.6, color: "#475d70" }}>{intro}</p>
        {screen(era)}
      </div>

      <div style={{ padding: "12px 16px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
        <button type="button" disabled={index === 0} onClick={() => goTo(index - 1)} className={`${focus} disabled:opacity-40 disabled:cursor-default`} style={button}><ArrowLeft size={13} aria-hidden="true" />Earlier</button>
        <span aria-live="polite" style={{ fontSize: 11, color: "#5b7489" }}>{index + 1} / {eras.length}{last ? " · Today" : ""}</span>
        <button type="button" disabled={last} onClick={() => goTo(index + 1)} className={`${focus} disabled:opacity-40 disabled:cursor-default`} style={button}>Next era <ArrowRight size={13} aria-hidden="true" /></button>
      </div>
      <p style={{ margin: 0, padding: "0 16px 14px", color: "#7c8c99", fontSize: 10, lineHeight: 1.6 }}>{footnote}</p>

      <style jsx>{`
        .exploded-story-body { display: grid; grid-template-columns: minmax(0, 1fr); }
        @media (min-width: 900px) {
          .exploded-story-body { grid-template-columns: minmax(0, 1fr) 280px; }
          .exploded-story-body > aside { border-top: 0 !important; border-left: 1px solid #c4d0d9; }
        }
      `}</style>
    </div>
  )
}


// Projected anchors on the 640 × 460 illustrations, in assembly order.
const anchors: Record<string, number[][]> = {
  assembler: [[234.9, 84.8], [364.3, 254.5], [335.5, 175.8], [489.3, 256.7], [440.7, 44.4]],
  code: [[528.2, 282.5], [528.2, 199.3], [213, 237.1], [287.3, 56.9], [211, 71.9]],
  completion: [[489.1, 237.9], [489.1, 126.7], [252.3, 245.3], [326.6, 53.4], [271.3, 114.7]],
  ide: [[395.5, 372.1], [192.8, 314.5], [313, 109.5], [522.7, 177.9], [420.7, 86.5]],
  agents: [[137.7, 274], [157.3, 211.5], [381.3, 212.7], [384, 25.9], [294.7, 74]],
  vinyl: [[124.7, 243.9], [174.2, 167.6], [303.3, 170.5], [492.2, 145.8], [190.9, 43.3]],
  timecode: [[95.6, 243], [156.5, 158], [295.8, 153.4], [424.5, 75.9], [376.1, 34.5]],
  cdj: [[109.1, 277.3], [314.5, 188.3], [145.1, 188.9], [184.8, 137.6], [467, 115.4]],
  standalone: [[128.6, 266.2], [394, 228.1], [302.1, 192.8], [200.6, 121.3], [369.6, 39.4]],
  open: [[228.6, 285.7], [315.5, 181.9], [316.6, 167.8], [361.5, 35.5], [428.2, 232.2]],
}

function Cutaway({ era, apart, layer }: { era: StoryEra<string>; apart: boolean; layer: number }) {
  const [x, y] = anchors[era.id][layer]
  const left = x < 320
  const label = era.layers[layer].label
  const textY = Math.max(28, y - 42)
  return (
    <svg data-cutaway={era.id} viewBox="0 0 640 460" role="img"
      aria-label={apart ? `${era.label} apart, showing ${label}` : `${era.label} assembled`}
      style={{ position: "absolute", inset: 0, width: "100%", height: "100%", background: "radial-gradient(ellipse at 48% 45%, #354960, #152334 68%, #101c2c)" }}>
      <image width="640" height="460" href={`/lab/cutaways/${era.id}${apart ? "-open" : ""}.webp`} />
      {apart && <g>
        <path d={`M${x} ${y} V${textY} H${left ? 18 : 622}`} fill="none" stroke="#acd8ff" strokeWidth="2" />
        <circle cx={x} cy={y} r="5" stroke="#183148" strokeWidth="2" fill="#9cd7ff" />
        <text x={left ? 18 : 622} y={textY - 6} textAnchor={left ? "start" : "end"} fontSize="17" fontWeight="bold" fill="white" paintOrder="stroke" stroke="#152334" strokeWidth="4">
          {String(5 - layer).padStart(2, "0")} {label}
        </text>
      </g>}
    </svg>
  )
}
