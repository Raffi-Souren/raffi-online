"use client"

import { useEffect, useRef } from "react"
import { useMotionPreference } from "@/app/context/MotionContext"
import { marniFrames, marniPath, type MarniAction, type MarniPath } from "@/lib/desktop-marni-engine"

export default function DesktopMarni() {
  const button = useRef<HTMLButtonElement>(null)
  const { reducedMotion } = useMotionPreference()
  useEffect(() => {
    const cat = button.current!
    const strip = cat.parentElement!
    const obstacles = Array.from(document.querySelectorAll("[data-desktop-app], [data-desktop-welcome]"))
    let path: MarniPath | null = null
    let frames: ReturnType<typeof marniFrames>
    let x = 0, lastTap = -Infinity, timer = 0

    function draw() {
      window.clearTimeout(timer)
      if (!path || document.hidden) return
      const next = frames.next()
      if (next.done) return
      const { frame, ms, up, left } = next.value
      x = next.value.x
      cat.style.backgroundPositionX = `-${frame * path.size}px`
      cat.style.transform = `translate(${path.left + x}px, ${-up}px) scaleX(${left ? -1 : 1})`
      if (ms) timer = window.setTimeout(draw, ms)
    }
    function start(action: MarniAction) {
      if (!path) return
      frames = marniFrames(path, x, action, reducedMotion)
      draw()
    }
    function measure() {
      const next = marniPath(strip.getBoundingClientRect(), obstacles.map(el => el.getBoundingClientRect()), window.innerWidth < 768)
      if (next) {
        x = Math.round(next.travel * (path?.travel ? x / path.travel : 0.66))
        cat.style.width = `${next.size}px`
        cat.style.height = `${next.size * 0.75}px`
      }
      path = next
      cat.hidden = !path
      window.clearTimeout(timer)
      start("settle")
    }
    function pet() {
      const now = performance.now()
      const dash = now - lastTap < 420
      lastTap = dash ? -Infinity : now
      start(dash ? "dash" : "pet")
    }
    const observer = new ResizeObserver(measure)
    // Changing only the window height moves the desktop floor, even when
    // neither the strip nor the icons themselves have changed size.
    for (const el of [strip.parentElement!, strip, ...obstacles]) observer.observe(el)
    cat.addEventListener("click", pet)
    document.addEventListener("visibilitychange", draw)
    return () => {
      observer.disconnect()
      cat.removeEventListener("click", pet)
      document.removeEventListener("visibilitychange", draw)
      window.clearTimeout(timer)
    }
  }, [reducedMotion])

  return (
    <div className="marni-path">
      <button
        ref={button}
        hidden
        type="button"
        aria-label="Pet Marni"
        title={reducedMotion ? "Pet Marni" : "Pet Marni · Tap twice for a pounce"}
        onPointerDown={event => event.currentTarget.setPointerCapture(event.pointerId)}
        className="focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
        style={{
          position: "absolute", bottom: 0, left: 0, pointerEvents: "auto", touchAction: "manipulation",
          backgroundImage: "url(/room/marni.png)", backgroundSize: "3200% 100%", imageRendering: "pixelated",
          cursor: "pointer", filter: "drop-shadow(0 2px 2px #10275359)",
        }}
      />
      <style jsx>{`
        .marni-path {
          pointer-events: none;
          position: absolute;
          bottom: calc(40px + env(safe-area-inset-bottom, 0px));
          height: 118px;
          left: 8px;
          right: 8px;
        }
        @media (min-width: 768px) {
          :global(body:has([data-radio-tuner])) .marni-path {
            right: calc(410px + env(safe-area-inset-right, 0px));
          }
        }
        @media (max-width: 767px) {
          .marni-path {
            grid-row: 1 / 3;
            grid-column: 1 / -1;
            inset: 0;
            height: auto;
          }
        }
      `}</style>
    </div>
  )
}
