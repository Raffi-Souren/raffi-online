"use client"

import { useSyncExternalStore } from "react"
import { ArrowRight } from "lucide-react"
import { LECTURES, type LectureId } from "@/data/lectures"
import { hasLecture, selectLecture, subscribeLectures } from "@/lib/lectures"

// A way back to the matching exercise, outside active play surfaces.
export default function LectureDoor({ id, onOpen }: { id: LectureId; onOpen: () => void }) {
  const earned = useSyncExternalStore(subscribeLectures, () => hasLecture(id), () => false)
  const card = LECTURES.find(s => s.id === id)
  if (!earned || !card) return null
  return (
    <button type="button" className="hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700"
      style={{ minHeight: 44, display: "flex", alignItems: "center", gap: 8, maxWidth: "100%", padding: "8px 12px", margin: "10px 0", textAlign: "left", color: "#10285a", background: "#fff4c9", borderLeft: "4px solid #ffcf37", fontWeight: 700, fontSize: 13 }}
      onClick={() => { selectLecture(id); onOpen() }}>
      <span>Night School · {card.title}</span><ArrowRight size={16} aria-hidden="true" />
    </button>
  )
}
