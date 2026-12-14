"use client"

import { useState, useEffect } from "react"
import QuestionBlock from "@/components/easter/QuestionBlock"
import { ArrowUpRight, CassetteTape, Disc, Gamepad2, House, Minus, User, ZoomOut } from "lucide-react"

interface TaskbarProps {
  onZoomOut: () => void
  showQuestionBlock: boolean
  onStartClick: () => void
  onWindowClick: (windowName: string) => void
  onTaskClick: (windowName: string) => void
  openWindows: Record<string, boolean>
  /** Stateful apps that remain restorable after their visible window is hidden. */
  persistentWindows?: Record<string, boolean>
  /** Open apps whose content is hidden without closing their session. */
  minimizedWindows?: Record<string, boolean>
  minimizedNotice?: string
  /** Current top window, used to distinguish active and background task buttons. */
  activeWindow?: string | null
  /** The radio tuner, opened from the tray. */
  radioOpen?: boolean
  onRadioClick?: () => void
  /** Show desktop, as on XP's Quick Launch: hides every window, and a second press brings them back. */
  onShowDesktop?: () => void
  /** False when there is nothing to hide or bring back. */
  showDesktopReady?: boolean
}

const WINDOW_TITLES: Record<string, string> = {
  about: "ABOUT",
  news: "NEWS",
  games: "GAMES",
  crates: "CRATES",
  blogroll: "BLOGROLL",
  notes: "NOTES",
  ipod: "iPod",
  world: "RAFFI WORLD",
  startup: "RAF OS TERMINAL",
  counter: "BY THE NUMBERS",
  lab: "LAB",
  system: "SYSTEM PROPERTIES",
  replay: "REPLAY.EXE",
  changelog: "CHANGELOG.txt",
}

export default function Taskbar({
  onZoomOut,
  showQuestionBlock,
  onStartClick,
  onWindowClick,
  onTaskClick,
  openWindows,
  persistentWindows = {},
  minimizedWindows = {},
  minimizedNotice,
  activeWindow = null,
  radioOpen = false,
  onRadioClick,
  onShowDesktop,
  showDesktopReady = false,
}: TaskbarProps) {
  const [currentTime, setCurrentTime] = useState("12:00 AM")

  const taskbarWindowNames = Array.from(
    new Set([...Object.keys(openWindows), ...Object.keys(persistentWindows)]),
  ).filter((name) => openWindows[name] || persistentWindows[name])

  useEffect(() => {
    let timeoutId: ReturnType<typeof setTimeout>

    const updateTime = () => {
      const now = new Date()
      setCurrentTime(
        now.toLocaleTimeString("en-US", {
          hour: "numeric",
          minute: "2-digit",
          hour12: true,
        }),
      )
      // Self-correcting: schedule the next tick for the top of the next minute
      // instead of polling every second.
      const msUntilNextMinute = (60 - now.getSeconds()) * 1000 - now.getMilliseconds()
      timeoutId = setTimeout(updateTime, msUntilNextMinute)
    }

    updateTime()
    return () => clearTimeout(timeoutId)
  }, [])

  useEffect(() => {
    if (!activeWindow) return
    document.querySelector(`[data-window-task="${activeWindow}"]`)?.scrollIntoView({
      block: "nearest",
      inline: "nearest",
    })
  }, [activeWindow])

  return (
    <>
    {minimizedNotice && (
      <div
        role="status"
        style={{
          position: "fixed",
          bottom: "calc(50px + env(safe-area-inset-bottom, 0px))",
          left: "max(12px, env(safe-area-inset-left, 0px))",
          right: "max(12px, env(safe-area-inset-right, 0px))",
          margin: "0 auto",
          width: "fit-content",
          maxWidth: "calc(100% - 24px)",
          padding: "7px 10px 7px 14px",
          background: "#fff6ce",
          color: "#513c13",
          border: "1px solid #c59621",
          borderRadius: 7,
          boxShadow: "0 4px 18px #152c5040",
          zIndex: 10000,
          display: "flex",
          alignItems: "center",
          gap: 12,
          fontFamily: "Tahoma, Verdana, sans-serif",
          fontSize: 12,
        }}
      >
        <span>{WINDOW_TITLES[minimizedNotice] || minimizedNotice} minimized to the taskbar.</span>
        <button
          type="button"
          onClick={() => onWindowClick(minimizedNotice)}
          className="hover:bg-[#f9e9ad] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#795800]"
          style={{ minHeight: 36, padding: "5px 8px", borderRadius: 4, fontWeight: 700, flexShrink: 0 }}
        >
          Restore
        </button>
      </div>
    )}
    <div
      role="region"
      aria-label="Desktop taskbar"
      className="shadow-md select-none"
      style={{
        position: "fixed",
        bottom: 0,
        left: 0,
        right: 0,
        width: "100%",
        height: "calc(40px + env(safe-area-inset-bottom, 0px))",
        zIndex: 9999,
        backgroundColor: "#245DDA",
        borderTop: "2px solid #3E80F1",
        display: "flex",
        alignItems: "center",
        boxSizing: "border-box",
        paddingBottom: "env(safe-area-inset-bottom, 0px)",
        paddingLeft: "max(4px, env(safe-area-inset-left, 0px))",
        paddingRight: "max(4px, env(safe-area-inset-right, 0px))",
        justifyContent: "space-between",
        overflow: "hidden",
      }}
    >
      {/* Tighten spacing on narrow screens to keep one full task in view beside the reserved block. */}
      <div className="gap-1 min-[600px]:gap-2" style={{ display: "flex", alignItems: "center", flex: 1, minWidth: 0, overflow: "hidden", paddingBlock: "4px" }}>
        <button
          type="button"
          onClick={onStartClick}
          className="tap-bar transition-[filter,transform] active:translate-y-px hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-white"
          aria-label="Start menu"
          style={{
            background: "linear-gradient(to bottom, #3E9C4D 0%, #236F30 100%)",
            boxShadow: "inset 1px 1px 0px rgba(255,255,255,0.4), 2px 2px 3px rgba(0,0,0,0.3)",
            border: "none",
            borderRadius: "8px",
            flexShrink: 0,
            color: "white",
            paddingRight: "8px",
            paddingLeft: "6px",
            height: "32px",
            minWidth: "76px",
            display: "flex",
            alignItems: "center",
            gap: "6px",
            cursor: "pointer",
          }}
        >
          <div>
            <svg
              width="18"
              height="18"
              viewBox="0 0 88 88"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              style={{ filter: "drop-shadow(0 1px 1px rgba(0,0,0,0.3))" }}
            >
              <path
                d="M0 12.402L35.454 7.613V41.89H0V12.402ZM46.567 5.99L88 0V41.804H46.567V5.99ZM0 49.938H35.454V84.134L0 79.433V49.938ZM46.567 49.938H88V88L46.567 82.093V49.938Z"
                fill="white"
              />
            </svg>
          </div>
          <span
            style={{
              textShadow: "0 1px 1px rgba(0,0,0,0.4)",
              fontStyle: "italic",
              fontWeight: "bold",
              fontSize: "17px",
              lineHeight: "1",
              display: "inline-block",
            }}
          >
            Start
          </span>
        </button>

        <div
          className="hidden min-[520px]:block shadow-[1px_0px_0px_rgba(255,255,255,0.2)]"
          style={{
            width: "2px",
            height: "28px",
            backgroundColor: "#1846A0",
            marginLeft: "8px",
            marginRight: "8px",
            flexShrink: 0,
          }}
        ></div>

        {/* Quick Launch section with pinned apps (Crates, Games, About) */}
        <div
          className="gap-1 min-[600px]:gap-4 min-[600px]:mr-1 min-[600px]:pr-1 shadow-[1px_0px_0px_rgba(255,255,255,0.2)]"
          style={{
            display: "flex",
            alignItems: "center",
            borderRight: "1px solid #1846A0",
            flexShrink: 0,
          }}
        >
          {onShowDesktop && (
            <button
              type="button"
              onClick={onShowDesktop}
              className="tap-bar hover:bg-[#3E80F1] rounded transition-colors"
              data-show-desktop
              aria-disabled={showDesktopReady ? undefined : true}
              style={{
                backgroundColor: "transparent",
                border: "none",
                cursor: showDesktopReady ? "pointer" : "default",
                width: "32px",
                height: "32px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                padding: "4px",
                opacity: showDesktopReady ? 1 : 0.55,
              }}
              title="Show desktop"
              aria-label="Show desktop"
            >
              <House size={19} className="text-white drop-shadow-md" />
            </button>
          )}
          <button
            type="button"
            onClick={() => onWindowClick("crates")}
            className="tap-bar hover:bg-[#3E80F1] rounded transition-colors"
            style={{
              backgroundColor: "transparent",
              border: "none",
              cursor: "pointer",
              width: "32px",
              height: "32px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: "4px",
            }}
            title="Digging in the Crates"
            aria-label="Digging in the Crates"
          >
            <Disc size={20} className="text-white drop-shadow-md" />
          </button>
          <button
            type="button"
            onClick={() => onWindowClick("games")}
            className="hidden min-[520px]:flex hover:bg-[#3E80F1] rounded transition-colors"
            style={{
              backgroundColor: "transparent",
              border: "none",
              cursor: "pointer",
              width: "32px",
              height: "32px",
              alignItems: "center",
              justifyContent: "center",
              padding: "4px",
            }}
            title="Games"
            aria-label="Games"
          >
            <Gamepad2 size={20} className="text-white drop-shadow-md" />
          </button>
          <button
            type="button"
            onClick={() => onWindowClick("about")}
            className="hidden min-[520px]:flex hover:bg-[#3E80F1] rounded transition-colors"
            style={{
              backgroundColor: "transparent",
              border: "none",
              cursor: "pointer",
              width: "32px",
              height: "32px",
              alignItems: "center",
              justifyContent: "center",
              padding: "4px",
            }}
            title="About"
            aria-label="About"
          >
            <User size={20} className="text-white drop-shadow-md" />
          </button>
          <QuestionBlock active={showQuestionBlock} onClick={() => onWindowClick("crates")} />
        </div>

        {taskbarWindowNames.length > 0 && (
          <div
            role="group"
            aria-label="Open windows"
            className="flex min-[600px]:mr-2"
            style={{
              gap: "4px",
              overflowX: "auto",
              flex: "1 1 auto",
              minWidth: 0,
            }}
          >
            {taskbarWindowNames.map((name) => {
              const minimized =
                Boolean(minimizedWindows[name]) || (!openWindows[name] && Boolean(persistentWindows[name]))
              const active = !minimized && activeWindow === name
              const title = WINDOW_TITLES[name] || name.toUpperCase()
              return (
                <button
                  key={name}
                  data-window-task={name}
                  data-window-state={minimized ? "minimized" : active ? "active" : "background"}
                  type="button"
                  onClick={() => onTaskClick(name)}
                  className="tap-bar hover:bg-[#2860D6] shadow-[inset_1px_1px_0px_rgba(255,255,255,0.2)] transition-colors"
                  title={minimized ? `${title} is minimized. Click to restore.` : active ? `Minimize ${title}` : `Switch to ${title}`}
                  aria-label={minimized ? `Restore ${title} window` : active ? `Minimize ${title} window` : `Switch to ${title} window`}
                  aria-pressed={active}
                  style={{
                    padding: "4px 8px",
                    minHeight: 32,
                    backgroundColor: minimized ? "#173D8F" : active ? "#153885" : "#1F50B8",
                    color: "white",
                    fontSize: "12px",
                    borderRadius: "4px",
                    cursor: "pointer",
                    minWidth: "min(100%, clamp(72px, 22vw, 100px))",
                    maxWidth: "min(160px, 100%)",
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    border: "none",
                    borderBottom: minimized ? "2px solid #ffbd2e" : active ? "2px solid #8AB4FF" : "2px solid #153885",
                    display: "flex",
                    alignItems: "center",
                    textAlign: "left",
                    gap: 6,
                    flexShrink: 0,
                  }}
                >
                  {minimized && <Minus size={13} color="#ffbd2e" strokeWidth={3} aria-hidden="true" style={{ flexShrink: 0 }} />}
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", minWidth: 0 }}>{title}</span>
                  {minimized && <ArrowUpRight size={12} aria-hidden="true" style={{ flexShrink: 0, marginLeft: "auto" }} />}
                </button>
              )
            })}
          </div>
        )}
      </div>

      <button type="button" onClick={onZoomOut} title="Zoom Out to Raffi’s room" aria-label="Zoom Out"
        className="tap-bar hover:brightness-110 focus-visible:outline focus-visible:outline-white"
        style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6, flexShrink: 0,
          minWidth: 34, height: 32, marginLeft: 3, padding: "0 7px", borderRadius: 4, background: "#1661c5",
          boxShadow: "inset 1px 1px 1px #ffffff75, inset -1px -1px 1px #003988", color: "white", fontSize: 12 }}>
        <ZoomOut size={17} aria-hidden />
        <span className="hidden min-[700px]:inline">Zoom Out</span>
      </button>

      {/* The tray's radio opens the tape deck, playing or not. */}
      {onRadioClick && (
        <button
          type="button"
          data-radio-toggle="true"
          onClick={onRadioClick}
          aria-label="Radio"
          aria-expanded={radioOpen}
          title="Radio"
          className="tap-bar focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: 34,
            height: 32,
            flexShrink: 0,
            marginLeft: 4,
            border: "1px solid #0B76A8",
            borderRadius: 4,
            background: radioOpen ? "#0B76A8" : "#0F9DDE",
            color: "white",
            cursor: "pointer",
            boxShadow: "inset 2px 2px 4px rgba(0,0,0,0.2)",
          }}
        >
          <CassetteTape size={17} aria-hidden="true" />
        </button>
      )}

      {/* Time display. Under 400px a phone's own status bar shows the time, so the taskbar keeps its room for windows. */}
      <div
        className="hidden min-[400px]:flex shadow-[inset_2px_2px_4px_rgba(0,0,0,0.2)] font-sans"
        style={{
          alignItems: "center",
          backgroundColor: "#0F9DDE",
          padding: "4px 6px",
          borderRadius: "4px",
          border: "1px solid #0B76A8",
          color: "white",
          fontSize: "12px",
          flexShrink: 0,
          marginLeft: "4px",
          whiteSpace: "nowrap",
          minWidth: "68px",
          justifyContent: "center",
        }}
        suppressHydrationWarning
      >
        <span style={{ minWidth: "56px", textAlign: "center" }}>{currentTime}</span>
      </div>
    </div>
    </>
  )
}
