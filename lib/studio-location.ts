import { RESEARCH_ARCHITECTURES, type ResearchArchitectureId } from "../data/research-architectures"
import { getCodeEra } from "./code-history"
import { getCryptoEra } from "./crypto-history"
import { getMixEra } from "./mix-history"

export type Wing = "research" | "code" | "crypto" | "mix"
export type StudioView = "room" | "mall" | "top"

export function readStudio(search: string, fallback: ResearchArchitectureId = "dfah") {
  const params = new URLSearchParams(search)
  const id = params.get("wing")
  const wing: Wing = id === "mix" || id === "code" || id === "crypto" ? id : "research"
  const project = RESEARCH_ARCHITECTURES.find(p => p.id === params.get("project"))
    ?? RESEARCH_ARCHITECTURES.find(p => p.id === fallback)!
  const room = Number(params.get("room")) - 1
  const entered = Number.isInteger(room) && Boolean(project.stations[room])
  return { wing, project: project.id, room: entered ? room : 0, entered, era: params.get("era") ?? "" }
}

// Only the active wing belongs in the link. Never copy desktop state or tracking parameters.
export function studioQuery(wing: Wing, era: string, project: ResearchArchitectureId, room: number, entered: boolean) {
  const params = new URLSearchParams()
  if (wing === "research") {
    if (project !== "dfah") params.set("project", project)
    if (entered) params.set("room", String(room + 1))
  } else {
    params.set("wing", wing)
    params.set("era", (wing === "mix" ? getMixEra(era) : wing === "crypto" ? getCryptoEra(era) : getCodeEra(era)).id)
  }
  return params.toString()
}
