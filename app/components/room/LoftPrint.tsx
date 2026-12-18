"use client"

import { useRef, useState } from "react"
import { Image as PrintIcon, X } from "lucide-react"
import { paintPrint, shelfPrint } from "./loft-print"

export default function LoftPrint() {
  const [print] = useState(shelfPrint)
  const panel = useRef<HTMLDialogElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  if (!print) return null
  function inspect() {
    const ctx = canvas.current?.getContext("2d")
    if (ctx && print) paintPrint(ctx, print)
    panel.current?.showModal()
  }
  return (
    <>
      <button type="button" onClick={inspect} aria-haspopup="dialog"><PrintIcon size={17} /> Blue Loft print</button>
      <dialog ref={panel} aria-label="Blue Loft print" className="backdrop:bg-black/65"
        onKeyDown={event => event.stopPropagation()} onKeyUp={event => event.stopPropagation()}
        style={{
          pointerEvents: "auto", position: "fixed", inset: 0, margin: "auto", border: 0, padding: 0,
          width: "min(370px, 88vw, 80dvh)", background: "transparent", color: "#fff7df",
        }}>
        <canvas ref={canvas} width={352} height={316} role="img" aria-label="Blue Loft, Willow Place, Brooklyn Heights"
          style={{ display: "block", width: "100%", transform: "rotate(-1deg) scale(.975)" }} />
        <button type="button" style={{ width: "100%" }} onClick={() => panel.current?.close()}>
          <X size={17} /> Put back
        </button>
      </dialog>
    </>
  )
}
