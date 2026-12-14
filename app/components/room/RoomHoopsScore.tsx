"use client"

import { useEffect, useRef } from "react"
import { X } from "lucide-react"
import ScoreEntry from "../ScoreEntry"

// Mounted only after the player chooses High scores. ScoreEntry fetches on
// View leaderboard and posts only on explicit submission of the nickname form.
export default function RoomHoopsScore({ score, onClose }: { score: number; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const panel = dialog.current!
    panel.showModal()
    return () => panel.close()
  }, [])
  useEffect(() => {
    const panel = dialog.current!
    panel.addEventListener("cancel", onClose)
    return () => panel.removeEventListener("cancel", onClose)
  }, [onClose])

  function close() {
    dialog.current?.close()
    onClose()
  }

  return (
    <dialog
      ref={dialog}
      aria-label="Room Hoops high scores"
      onKeyDown={(event) => event.stopPropagation()}
      onKeyUp={(event) => event.stopPropagation()}
      className="backdrop:bg-black/60 max-sm:[&_input]:!text-base"
      style={{
        pointerEvents: "auto",
        position: "fixed",
        inset: 0,
        margin: "auto",
        width: "min(440px, 92vw)",
        maxHeight: "calc(100dvh - 28px - env(safe-area-inset-top) - env(safe-area-inset-bottom))",
        overflowY: "auto",
        overscrollBehavior: "contain",
        padding: "0 16px 16px",
        border: "1px solid #a7b7ba",
        borderRadius: 9,
        background: "#f8f8ef",
        color: "#1f3743",
        textAlign: "left",
        textShadow: "none",
        fontSize: 14,
      }}
    >
      <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", minHeight: 52 }}>
        <h2 style={{ margin: 0, fontWeight: 750, fontSize: 19 }}>Room Hoops</h2>
        <button type="button" aria-label="Close high scores" style={{ width: 44, height: 44 }} onClick={close}>
          <X size={19} />
        </button>
      </header>
      <p>Save your ten-shot score under a public nickname, or just view the leaderboard.</p>
      <ScoreEntry gameName="room-hoops" score={score} />
    </dialog>
  )
}
