"use client"

import { useEffect, useRef, useState } from "react"
import { Disc3 } from "lucide-react"
import { useMotionPreference } from "@/app/context/MotionContext"

interface QuestionBlockProps {
  onClick?: () => void
  active?: boolean
}

export default function QuestionBlock({ onClick, active = true }: QuestionBlockProps) {
  const { reducedMotion } = useMotionPreference()
  const rewardTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [settled, setSettled] = useState(false)
  const [revealing, setRevealing] = useState(false)

  useEffect(() => {
    if (active) return
    if (rewardTimerRef.current) clearTimeout(rewardTimerRef.current)
    setRevealing(false)
  }, [active])
  useEffect(() => () => {
    if (rewardTimerRef.current) clearTimeout(rewardTimerRef.current)
  }, [])

  const revealSurprise = () => {
    if (revealing) return
    if (settled) return onClick?.()
    setSettled(true)
    setRevealing(true)
    rewardTimerRef.current = setTimeout(() => {
      setRevealing(false)
      onClick?.()
    }, reducedMotion ? 250 : 800)
  }

  // Keep the dock's flex item in place when the button hides. The desktop
  // field is fixed, so it still takes no space in the wide taskbar.
  return (
    <div className="mystery-field" data-mystery-chase={active || undefined} data-settled={settled}>
      <button
        hidden={!active}
        type="button"
        aria-label={settled ? "Play the secret level" : "Question block: unlock a secret level"}
        onClick={revealSurprise}
        data-revealing={revealing}
        className="mystery-block focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
      >
        <span
          className={revealing ? "surprise-block" : ""}
          style={{ display: "block", width: "100%", height: "100%", filter: "drop-shadow(0 4px 3px #0006)" }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/icons/question-block.png"
            alt=""
            draggable={false}
            style={{
              display: "block",
              width: "100%",
              height: "100%",
              objectFit: "contain",
              userSelect: "none",
              pointerEvents: "none",
            }}
          />
        </span>
        {revealing && (
          <Disc3
            className="found-record"
            size={38}
            style={{ position: "absolute", top: -12, left: 13, color: "#ffe878", fill: "#243549" }}
          />
        )}
      </button>
      <div
        role="status"
        aria-live="polite"
        style={{
          position: "fixed",
          bottom: "calc(52px + env(safe-area-inset-bottom, 0px))",
          left: "50%",
          transform: "translateX(-50%)",
          maxWidth: "calc(100% - 32px)",
          width: "max-content",
          padding: revealing ? "12px 18px" : 0,
          border: revealing ? "2px solid #ffdf6f" : 0,
          borderRadius: 6,
          background: "#173453",
          color: "#fff7d4",
          fontFamily: "Tahoma, sans-serif",
          textAlign: "center",
          boxShadow: revealing ? "0 5px 0 #0004" : "none",
        }}
      >
        {revealing && (
          <>
            <strong style={{ display: "block", fontSize: 17 }}>Secret level unlocked</strong>
            <span style={{ fontSize: 12 }}>World 1-1 · Downtown Dig</span>
          </>
        )}
      </div>
      <style jsx>{`
        /* A quick-launch item when space is tight. On wide screens the
           wallpaper between both shortcut columns and welcome is free. */
        .mystery-field {
          flex: none;
          width: 32px;
          height: 32px;
          pointer-events: none;
        }
        .mystery-block {
          position: relative;
          width: 100%;
          height: 100%;
          padding: 3px;
          border-radius: 4px;
          pointer-events: auto;
          cursor: pointer;
          touch-action: manipulation;
        }
        @media (min-width: 768px) and (min-height: 501px) {
          .mystery-field {
            position: fixed;
            inset: 1.5rem 374px calc(120px + env(safe-area-inset-bottom, 0px)) 16.5rem;
            width: auto;
            height: auto;
          }
          .mystery-block {
            position: absolute;
            width: 64px;
            height: 64px;
            left: 0;
            top: 0;
            transform: translate(0, 10vh);
          }
        }
        @media (min-width: 768px) and (min-height: 501px) and (prefers-reduced-motion: no-preference) {
          .mystery-block { animation: chase 19s linear infinite; }
          .mystery-block:focus, .mystery-block[data-revealing="true"] { animation-play-state: paused; }
        }
        @keyframes chase {
          0%, 100% { transform: translate(0, 10vh); }
          25% { transform: translate(calc(100vw - 374px - 16.5rem - 64px), 0); }
          50% { transform: translate(0, calc(100dvh - 1.5rem - 184px - env(safe-area-inset-bottom, 0px))); }
          75% { transform: translate(calc(100vw - 374px - 16.5rem - 64px), 45vh); }
        }
        @keyframes surprise-block {
          35% {
            transform: translateY(-14px) rotate(-8deg) scale(1.16);
          }
          70% {
            transform: rotate(6deg);
          }
        }
        @keyframes found-record {
          0% {
            transform: translateY(0) scale(0.5);
            opacity: 0;
          }
          40% {
            opacity: 1;
          }
          100% {
            transform: translateY(-55px) rotate(140deg);
            opacity: 0;
          }
        }
        .surprise-block {
          animation: surprise-block 650ms ease-out;
        }
        :global(.found-record) {
          animation: found-record 800ms ease-out both;
        }
        @media (prefers-reduced-motion: reduce) {
          .surprise-block,
          :global(.found-record) {
            animation: none;
          }
        }
      `}</style>
    </div>
  )
}
