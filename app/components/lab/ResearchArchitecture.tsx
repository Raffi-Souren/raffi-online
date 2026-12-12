"use client"

import { useEffect, useId, useRef, useState, type CSSProperties } from "react"
import { ArrowLeft, ArrowRight, Building2, ExternalLink, Minus, Plus, RotateCcw, RotateCw } from "lucide-react"
import { getResearchArchitecture, RESEARCH_ARCHITECTURES, type ResearchArchitecture, type ResearchArchitectureId } from "@/data/research-architectures"
import type { ArchitectureSceneController, ArchitectureSceneState, RoomLabelPoint } from "./architecture-scene"
import { readStudio, studioQuery, type Wing, type StudioView } from "@/lib/studio-location"
import CodeHistory from "./CodeHistory"
import CryptoHistory from "./CryptoHistory"
import MixHistory from "./MixHistory"

const focus = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#225fa5]"
const button: CSSProperties = { display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 36, border: "1px solid #afbecb", background: "#fff", color: "#2b4860", borderRadius: 3, padding: "7px 10px", fontSize: 12, cursor: "pointer" }

function WorkflowDiagram({ architecture, selectedIndex, onEnter }: { architecture: ResearchArchitecture; selectedIndex: number; onEnter: (index: number) => void }) {
  const markerId = useId().replace(/:/g, "")
  return (
    <svg data-testid="architecture-diagram" role="img" aria-label={`${architecture.label} workflow, six connected stations. Use the room directory to enter a station.`} viewBox="0 0 900 420" style={{ display: "block", width: "100%", height: "100%", background: "#edf2f6" }}>
      <defs><marker id={markerId} markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8" fill="#5b85ad" /></marker></defs>
      <text x="40" y="27" fill="#657e94" fontSize="14">{architecture.levels[0]}</text>
      <text x="40" y="252" fill="#657e94" fontSize="14">{architecture.levels[1]}</text>
      {[0, 1, 3, 4].map((index) => {
        const x = 280 + index % 3 * 290
        const y = index < 3 ? 102 : 327
        return <path key={index} d={`M${x},${y} H${x + 44}`} fill="none" stroke="#5b85ad" strokeWidth="2" markerEnd={`url(#${markerId})`} />
      })}
      <path d="M740,150 V195 H160 V268" fill="none" stroke="#5b85ad" strokeWidth="2" markerEnd={`url(#${markerId})`} />
      {architecture.stations.map((station, index) => {
        const x = 40 + index % 3 * 290
        const y = index < 3 ? 52 : 277
        const selected = selectedIndex === index
        return (
          <g key={station.id} onClick={() => onEnter(index)} style={{ cursor: "pointer" }}>
            <rect x={x} y={y} width="240" height="100" rx="3" fill={selected ? "#225fa5" : "#ffffff"} stroke={selected ? "#225fa5" : "#acbdcb"} strokeWidth={selected ? 3 : 1} />
            <text x={x + 14} y={y + 25} fill={selected ? "#cfdef0" : "#658098"} fontSize="13" fontFamily="monospace">{String(index + 1).padStart(2, "0")}</text>
            <text x={x + 14} y={y + 52} fill={selected ? "#ffffff" : "#253e54"} fontSize="18" fontWeight="bold">{station.title}</text>
            <text x={x + 14} y={y + 78} fill={selected ? "#dce8f4" : "#657b8e"} fontSize="12">{station.subtitle}</text>
          </g>
        )
      })}
    </svg>
  )
}

export default function ResearchArchitecture({ active = true, motionPaused = false, initialProject = "dfah", onLinkChange, onOpenResearch }: { active?: boolean; motionPaused?: boolean; initialProject?: ResearchArchitectureId; onLinkChange: (query: string) => void; onOpenResearch?: () => void }) {
  const [initial] = useState(() => readStudio(window.location.search, initialProject))
  const [projectId, setProjectId] = useState<ResearchArchitectureId>(initial.project)
  const [wing, setWing] = useState<Wing>(initial.wing)
  const [era, setEra] = useState(initial.era)
  const [selectedIndex, setSelectedIndex] = useState(initial.room)
  const [camera, setCamera] = useState<StudioView>(initial.entered ? "room" : "mall")
  const entered = camera === "room"
  const top = camera === "top"
  const query = studioQuery(wing, era, projectId, selectedIndex, entered)
  useEffect(() => {
    onLinkChange(query)
    const url = new URL(window.location.href)
    if (url.pathname !== "/lab/architecture-studio") return
    for (const key of ["wing", "era", "project", "room"]) url.searchParams.delete(key)
    new URLSearchParams(query).forEach((value, key) => url.searchParams.set(key, value))
    if (url.href !== window.location.href) window.history.replaceState(window.history.state, "", url)
  }, [query, onLinkChange])

  const [view, setView] = useState<"3d" | "2d">("3d")
  const [reducedMotion, setReducedMotion] = useState(true)
  const [ready, setReady] = useState(false)
  const [unavailable, setUnavailable] = useState(false)
  const hostRef = useRef<HTMLDivElement>(null)
  const controllerRef = useRef<ArchitectureSceneController | null>(null)
  const architecture = getResearchArchitecture(projectId)
  const station = architecture.stations[selectedIndex]
  const sceneState = { architecture, selectedIndex, entered, top, active, motionPaused: motionPaused || reducedMotion }
  const stateRef = useRef<ArchitectureSceneState>(sceneState)
  stateRef.current = sceneState
  const selectRef = useRef<(index: number) => void>(() => {})
  const enterRef = useRef<(index: number) => void>(() => {})
  selectRef.current = (index) => setSelectedIndex(index)
  enterRef.current = (index) => { setSelectedIndex(index); setCamera("room") }
  const stageRef = useRef<HTMLDivElement>(null)
  const labelRefs = useRef<Array<HTMLButtonElement | null>>([])
  const placeLabelsRef = useRef<(points: RoomLabelPoint[]) => void>(() => {})
  // Narrow stages show numbers only, except for the selected room.
  const [compactLabels, setCompactLabels] = useState(false)
  // The scene calls this every frame it draws; labels move without a React render.
  placeLabelsRef.current = (points) => {
    const stageWidth = stageRef.current?.clientWidth ?? 0
    points.forEach((point, index) => {
      const label = labelRefs.current[index]
      if (!label) return
      label.style.visibility = point.visible ? "visible" : "hidden"
      label.style.transform = `translate(${point.x.toFixed(1)}px, ${point.y.toFixed(1)}px) translate(-50%, -100%)`
      label.style.zIndex = String(index === selectedIndex ? 100 : Math.round(50 - point.depth * 40))
      // The pin stays on the room; only its card slides to stay on the stage.
      const card = label.firstElementChild as HTMLElement | null
      if (!card || !stageWidth) return
      const half = card.offsetWidth / 2 + 6
      const shift = Math.min(Math.max(point.x, half), Math.max(half, stageWidth - half)) - point.x
      card.style.transform = shift ? `translateX(${shift.toFixed(1)}px)` : ""
    })
  }

  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return
    const observer = new ResizeObserver(([entry]) => setCompactLabels(entry.contentRect.width < 700))
    observer.observe(stage)
    return () => observer.disconnect()
  }, [wing])

  // Labels mount after the scene's first frame, and change width in compact
  // mode; ask for one more frame so they are placed and kept on the stage.
  useEffect(() => {
    if (ready) controllerRef.current?.update(stateRef.current)
  }, [ready, compactLabels])

  useEffect(() => {
    const preference = matchMedia("(prefers-reduced-motion: reduce)")
    const sync = () => setReducedMotion(preference.matches)
    sync()
    preference.addEventListener("change", sync)
    return () => preference.removeEventListener("change", sync)
  }, [])

  useEffect(() => {
    if (view !== "3d" || wing !== "research") return
    let cancelled = false
    setReady(false)
    setUnavailable(false)
    const fallback = () => {
      if (cancelled) return
      setUnavailable(true)
      setCamera(previous => previous === "top" ? "mall" : previous)
      setView("2d")
    }
    import("./architecture-scene").then(({ createArchitectureScene }) => {
      if (cancelled || !hostRef.current) return
      controllerRef.current = createArchitectureScene(
        hostRef.current,
        stateRef.current,
        (index) => selectRef.current(index),
        (index) => enterRef.current(index),
        fallback,
        (points) => placeLabelsRef.current(points),
      )
      setReady(true)
    }).catch(fallback)
    return () => {
      cancelled = true
      controllerRef.current?.dispose()
      controllerRef.current = null
    }
  }, [view, wing])

  useEffect(() => {
    controllerRef.current?.update({ architecture, selectedIndex, entered, top, active, motionPaused: motionPaused || reducedMotion })
  }, [architecture, selectedIndex, entered, top, active, motionPaused, reducedMotion])

  const enter = (index: number) => { setSelectedIndex(index); setCamera("room") }
  const overview = () => { if (camera === "mall") controllerRef.current?.overview(); setCamera("mall") }
  const changeProject = (id: ResearchArchitectureId) => { setProjectId(id); setSelectedIndex(0); setCamera("mall") }

  return (
    <section data-lab-experiment="architecture-studio" data-architecture-wing={wing} data-architecture-project={projectId} data-architecture-mode={camera} style={{ background: "#f6f8f9", color: "#263f53", border: "1px solid #b7c5cf" }}>
      <header className="studio-head">
        <div role="group" aria-label="Studio wings" className="studio-wings">
          {([{ id: "research", label: "Research rooms" }, { id: "code", label: "The art of code" }, { id: "crypto", label: "Breaking codes" }, { id: "mix", label: "The art of the mix" }] as const).map((entry) => (
            <button key={entry.id} type="button" aria-pressed={wing === entry.id} onClick={() => {
              if (entry.id !== wing) { setWing(entry.id); setEra("") }
            }} className={focus}>{entry.label}</button>
          ))}
        </div>
        {wing === "research" && <select aria-label="Research project" value={projectId}
          onChange={event => changeProject(event.target.value as ResearchArchitectureId)}
          className={focus} style={{ ...button, fontWeight: 600 }}>
          {RESEARCH_ARCHITECTURES.map(project => <option key={project.id} value={project.id}>{project.label}</option>)}
        </select>}
      </header>

      {wing === "code" ? <CodeHistory era={era} onEraChange={setEra} active={active} motionPaused={motionPaused} /> : wing === "crypto" ? <CryptoHistory eraId={era} onEraChange={setEra} /> : wing === "mix" ? <MixHistory era={era} onEraChange={setEra} active={active} motionPaused={motionPaused} /> : <>

      <div style={{ padding: "7px 12px", borderBottom: "1px solid #c4d0d9", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, background: "#eef3f6" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: 12 }}>
          <button type="button" onClick={overview} className={focus} style={button}><ArrowLeft size={13} aria-hidden="true" />{entered ? "Back to mall" : "Overview"}</button>
          <span style={{ color: "#567084" }}>{entered ? `Inside room ${String(selectedIndex + 1).padStart(2, "0")}` : top ? "Top view" : "Six connected rooms"}</span>
          {architecture.preview && <span style={{ border: "1px solid #b5a176", color: "#715f37", padding: "3px 6px", borderRadius: 2, fontSize: 10 }}>Research preview</span>}
        </div>
        <div role="group" aria-label="Architecture view" style={{ display: "flex", gap: 4 }}>
          <button type="button" aria-pressed={view === "3d"} onClick={() => setView("3d")} className={focus} style={{ ...button, background: view === "3d" ? "#dbe7f1" : "#fff" }}>{unavailable ? "Retry 3D" : "3D mall"}</button>
          <button type="button" aria-pressed={view === "2d"} onClick={() => { if (top) setCamera("mall"); setView("2d") }} className={focus} style={{ ...button, background: view === "2d" ? "#dbe7f1" : "#fff" }}>2D diagram</button>
        </div>
      </div>

      <div className="research-architecture-body" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)" }}>
        <div style={{ minWidth: 0, background: "#dde5ec" }}>
          <div ref={stageRef} style={{ position: "relative", height: view === "2d" ? "clamp(165px, min(46vw, 100dvh - 360px), 405px)" : "clamp(300px, min(50vw, 100dvh - 340px), 460px)", minWidth: 0 }}>
            {view === "3d" ? <>
              <div ref={hostRef} data-testid="architecture-stage" role="img" aria-label={`${architecture.label}, six connected rooms in a cutaway research mall`} style={{ width: "100%", height: "100%", overflow: "hidden" }} />
              {ready && !unavailable && (
                // Visual twins of the room directory below, which is the keyboard and screen-reader route.
                <div aria-hidden="true" style={{ position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none" }}>
                  {architecture.stations.map((entry, index) => {
                    const selected = index === selectedIndex
                    const inside = selected && entered
                    const titled = selected || (!compactLabels && !entered)
                    const tone = selected ? "#1f5b9e" : "#7d95aa"
                    return (
                      <button
                        key={`${architecture.id}-${entry.id}`}
                        ref={(node) => { labelRefs.current[index] = node }}
                        type="button"
                        tabIndex={-1}
                        data-room-label={index + 1}
                        onClick={() => enter(index)}
                        className="hover:brightness-110"
                        style={{ position: "absolute", left: 0, top: 0, visibility: "hidden", pointerEvents: "auto", display: "flex", flexDirection: "column", alignItems: "center", padding: 0, border: 0, background: "none", cursor: "pointer", opacity: entered && !selected ? 0.5 : 1, transition: "opacity 160ms ease-out" }}
                      >
                        <span style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 2, whiteSpace: "nowrap", padding: inside ? "8px 12px 9px" : "5px 9px", background: selected ? "#1f5b9e" : "#ffffff", color: selected ? "#ffffff" : "#1b3044", border: `1px solid ${selected ? "#17497f" : "#90a7ba"}`, borderRadius: 3, boxShadow: "0 1px 0 rgba(27, 48, 68, 0.2), 0 6px 14px rgba(27, 48, 68, 0.16)", fontSize: inside ? 15 : 12.5, fontWeight: 700, lineHeight: 1.2, textAlign: "left" }}>
                          <span style={{ display: "flex", alignItems: "baseline", gap: 7 }}>
                            <span style={{ fontFamily: "'IBM Plex Mono', ui-monospace, monospace", fontSize: inside ? 12 : 11, color: selected ? "#cde0f6" : "#225fa5" }}>{String(index + 1).padStart(2, "0")}</span>
                            {titled && <span>{entry.title}</span>}
                          </span>
                          {inside && <span style={{ fontSize: 12, fontWeight: 400, color: "#dce9f7" }}>{entry.subtitle}</span>}
                        </span>
                        <span style={{ width: 2, height: inside ? 14 : 10, background: tone }} />
                        <span style={{ width: 8, height: 8, marginTop: -1, borderRadius: "50%", background: tone, boxShadow: "0 0 0 2px #ffffff" }} />
                      </button>
                    )
                  })}
                </div>
              )}
              {!ready && <div role="status" style={{ position: "absolute", inset: 0, display: "grid", placeContent: "center", gap: 10, justifyItems: "center", color: "#405c7d", fontSize: 13 }}>
                <Building2 size={30} aria-hidden="true" /> Opening the architecture studio…
              </div>}
            </> : <WorkflowDiagram architecture={architecture} selectedIndex={selectedIndex} onEnter={enter} />}
          </div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 9, padding: "8px 12px", minHeight: 52, borderTop: "1px solid #c3ced8", fontSize: 10, color: "#61798d" }}>
            <span>{view === "3d" ? "Drag to orbit · pinch or use +/− to zoom · tap a room’s label to step inside" : unavailable ? "3D is unavailable. Select a room on the diagram." : "Select a room on the diagram."}</span>
            {view === "3d" && <div role="group" aria-label="Studio camera controls" style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
              <button type="button" disabled={!ready || unavailable} aria-label="Rotate studio left" onClick={() => controllerRef.current?.rotate(-1)} className={focus} style={{ ...button, padding: 7 }}><RotateCcw size={13} /></button>
              <button type="button" disabled={!ready || unavailable} aria-label="Rotate studio right" onClick={() => controllerRef.current?.rotate(1)} className={focus} style={{ ...button, padding: 7 }}><RotateCw size={13} /></button>
              <button type="button" disabled={!ready || unavailable} aria-label="Zoom studio out" onClick={() => controllerRef.current?.zoom(-1)} className={focus} style={{ ...button, padding: 7 }}><Minus size={13} /></button>
              <button type="button" disabled={!ready || unavailable} aria-label="Zoom studio in" onClick={() => controllerRef.current?.zoom(1)} className={focus} style={{ ...button, padding: 7 }}><Plus size={13} /></button>
              <button type="button" disabled={!ready || unavailable} aria-pressed={top} onClick={() => { if (top) controllerRef.current?.overview(true); setCamera("top") }} className={focus} style={{ ...button, padding: "7px 9px" }}>Top view</button>
            </div>}
          </div>
        </div>

        <aside aria-label="Selected room" data-testid="architecture-inspector" style={{ padding: "18px 18px 15px", background: "#ffffff", borderTop: "1px solid #c4d0d9", minWidth: 0 }}>
          <p style={{ margin: "0 0 8px", color: "#6c8397", fontSize: 11 }}>{architecture.label} / Room {String(selectedIndex + 1).padStart(2, "0")}</p>
          <h4 style={{ margin: "0 0 6px", fontSize: 21, lineHeight: 1.2, letterSpacing: -0.5, fontWeight: 700 }}>{station.title}</h4>
          <p style={{ margin: "0 0 13px", fontSize: 12, color: "#638098" }}>{station.subtitle}</p>
          <p aria-live="polite" style={{ margin: "0 0 14px", fontSize: 12, color: "#465f73", lineHeight: 1.8 }}>{station.description}</p>
          {!entered && <button type="button" onClick={() => enter(selectedIndex)} className={focus} style={{ ...button, background: "#225fa5", color: "#fff", borderColor: "#225fa5", fontWeight: 700 }}>Enter room <ArrowRight size={13} aria-hidden="true" /></button>}
          {station.sourceUrl ? <a href={station.sourceUrl} target="_blank" rel="noopener noreferrer" className={`${focus} hover:underline`} style={{ display: "flex", gap: 5, alignItems: "center", color: "#225fa5", padding: "12px 0 0", fontSize: 11, lineHeight: 1.6 }}><ExternalLink size={12} aria-hidden="true" />{station.sourceLabel}</a> : <p style={{ margin: "12px 0 0", color: "#7a705b", fontSize: 11, lineHeight: 1.6 }}>{station.sourceLabel}. No private materials are included.</p>}
        </aside>
      </div>

      <div style={{ padding: "12px 16px", borderTop: "1px solid #c4d0d9", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, background: "#eef3f6" }}>
        <button type="button" disabled={selectedIndex === 0} onClick={() => enter(selectedIndex - 1)} className={`${focus} disabled:opacity-40 disabled:cursor-default`} style={button}><ArrowLeft size={13} aria-hidden="true" />Previous</button>
        <span aria-live="polite" style={{ fontSize: 11, color: "#5b7489", textAlign: "center" }}>{selectedIndex + 1} / {architecture.stations.length}{selectedIndex === architecture.stations.length - 1 ? " · End of route" : ""}</span>
        <button type="button" disabled={selectedIndex === architecture.stations.length - 1} onClick={() => enter(selectedIndex + 1)} className={`${focus} disabled:opacity-40 disabled:cursor-default`} style={button}>Next stop <ArrowRight size={13} aria-hidden="true" /></button>
      </div>

      <div style={{ padding: "15px 16px 17px", borderTop: "1px solid #c4d0d9" }}>
        <h4 style={{ margin: "0 0 10px", fontSize: 13, fontWeight: 700 }}>Room directory</h4>
        <div role="group" aria-label="Room directory" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(175px, 1fr))", gap: 5 }}>
          {architecture.stations.map((entry, index) => <button type="button" key={entry.id} aria-label={`Enter room ${index + 1}: ${entry.title}`} aria-pressed={selectedIndex === index} onClick={() => enter(index)} className={focus} style={{ ...button, justifyContent: "flex-start", textAlign: "left", background: selectedIndex === index ? "#dbe7f1" : "#ffffff", borderColor: selectedIndex === index ? "#6489ad" : "#c4d0d9", gap: 9 }}><span style={{ color: "#648098", fontFamily: "monospace", fontSize: 11 }}>{String(index + 1).padStart(2, "0")}</span>{entry.title}</button>)}
        </div>
        <p style={{ margin: "13px 0 0", color: "#657c8f", fontSize: 11, lineHeight: 1.65 }}>{architecture.question}</p>
        <p style={{ margin: "8px 0 0", color: "#7c8c99", fontSize: 10, lineHeight: 1.6 }}>A spatial reading guide, rather than a deployment topology. Camera movement follows your actions; motion preferences remain respected.</p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 16, marginTop: 10 }}>
          {architecture.paperUrl && <a href={architecture.paperUrl} target="_blank" rel="noopener noreferrer" className={`${focus} hover:underline`} style={{ color: "#225fa5", fontSize: 11, padding: "5px 0" }}>Read the paper</a>}
          {architecture.sourceUrl && <a href={architecture.sourceUrl} target="_blank" rel="noopener noreferrer" className={`${focus} hover:underline`} style={{ color: "#225fa5", fontSize: 11, padding: "5px 0" }}>Public repository</a>}
          {onOpenResearch && <button type="button" onClick={onOpenResearch} className={`${focus} hover:underline`} style={{ color: "#225fa5", fontSize: 11, padding: "5px 0" }}>More research</button>}
        </div>
      </div>
      </>}
      <style jsx>{`
        .studio-head { display: flex; align-items: center; flex-wrap: wrap; justify-content: space-between; gap: 6px; padding: 8px 12px; background: #fff; border-bottom: 1px solid #c4d0d9; }
        .studio-wings { display: grid; grid-template-columns: repeat(4, auto); gap: 3px; }
        .studio-wings button { min-height: 38px; padding: 6px 12px; font-size: 12px; color: #354f6a; border-radius: 3px; border: 1px solid transparent; }
        .studio-wings button:hover { background: #edf3fa; }
        .studio-wings button[aria-pressed="true"] { background: #225fa5; color: #fff; border-color: #164376; font-weight: 700; }
        @media (max-width: 580px) {
          .studio-wings { width: 100%; grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .studio-wings button { padding: 6px 3px; }
        }
        @media (min-width: 900px) {
          .research-architecture-body { grid-template-columns: minmax(0, 1fr) 270px !important; }
          .research-architecture-body > aside { border-top: 0 !important; border-left: 1px solid #c4d0d9; }
        }
      `}</style>
    </section>
  )
}
