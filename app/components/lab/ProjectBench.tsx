"use client"

import type { CSSProperties } from "react"
import { ArrowRight, ExternalLink, Github, Hammer } from "lucide-react"
import { PROJECTS, type ProjectRoom } from "@/data/projects"

const linkStyle: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: 6,
  minHeight: 44,
  padding: "8px 11px",
  border: "1px solid #7f9db9",
  borderRadius: 3,
  background: "#f5f4ec",
  boxShadow: "inset 0 1px 0 #fff",
  color: "#163f77",
  fontSize: 12,
  textDecoration: "none",
  cursor: "pointer",
  fontFamily: "inherit",
}

const focusClass = "tap-target hover:brightness-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#245dda]"

/**
 * The Lab's Projects room: what's been built, with the code, the live version,
 * and, where a project also lives on the desktop, the way to it.
 */
export default function ProjectBench({ onOpenRoom }: { onOpenRoom?: (room: ProjectRoom) => void }) {
  return (
    <section aria-label="Projects" data-project-bench="true" style={{ padding: "12px clamp(10px, 2vw, 16px) 16px", color: "#1d2c43" }}>
      <div style={{ background: "#ece9d8", border: "1px solid #7f9db9", borderRadius: 2, padding: "0 clamp(10px, 2vw, 16px) 14px", boxShadow: "inset 0 1px 0 #fff" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap", padding: "9px 0", borderBottom: "1px solid #b9c7d9" }}>
          <p style={{ display: "flex", alignItems: "center", gap: 7, margin: 0, color: "#0a246a", fontSize: 13, fontWeight: 700 }}><Hammer size={17} color="#245edb" aria-hidden="true" />On the bench · {PROJECTS.length}</p>
          <a href="https://github.com/Raffi-Souren" target="_blank" rel="noopener noreferrer" className={focusClass} style={{ ...linkStyle, padding: "6px 9px", fontSize: 11 }}><Github size={13} aria-hidden="true" />Everything on GitHub</a>
        </div>
        <ol style={{ listStyle: "none", margin: 0, padding: "12px 0 0", display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 300px), 1fr))", gap: 10 }}>
          {PROJECTS.map((project, index) => (
            <li key={project.name} data-project={project.name} style={{ display: "flex", flexDirection: "column", gap: 8, padding: "13px 14px 12px", border: "1px solid #7f9db9", borderTop: "3px solid #245edb", borderRadius: 1, background: "#fff", minWidth: 0 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8, color: "#58708e", fontSize: 10 }}>
                <span>{String(index + 1).padStart(2, "0")}</span>
                <span>{project.year} · {project.madeWith}</span>
              </div>
              <h3 style={{ margin: 0, color: "#0a246a", fontSize: 16, fontWeight: 700, lineHeight: 1.3 }}>{project.name}</h3>
              <p style={{ margin: 0, flex: 1, fontSize: 12, lineHeight: 1.65, color: "#344b67" }}>{project.description}</p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {project.room && onOpenRoom && <button type="button" onClick={() => onOpenRoom(project.room!.open)} className={focusClass} style={{ ...linkStyle, background: "#dce9fa", borderColor: "#316ac5", fontWeight: 700 }}>{project.room.label}<ArrowRight size={13} aria-hidden="true" /></button>}
                {project.demo && <a href={project.demo} target="_blank" rel="noopener noreferrer" className={focusClass} style={linkStyle}>Live<ExternalLink size={12} aria-hidden="true" /></a>}
                {project.lab && <a href={project.lab} target="_blank" rel="noopener noreferrer" className={focusClass} style={linkStyle}>Results<ExternalLink size={12} aria-hidden="true" /></a>}
                <a href={project.github} target="_blank" rel="noopener noreferrer" className={focusClass} style={linkStyle}><Github size={13} aria-hidden="true" />Code</a>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
