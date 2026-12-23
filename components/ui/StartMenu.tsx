"use client"

import { useEffect, useRef, type CSSProperties, type MouseEvent } from "react"
import { PawPrint, X, ZoomOut } from "lucide-react"

interface StartMenuProps {
  onZoomOut: () => void
  onFeedback: () => void
  isOpen: boolean
  onClose: () => void
  onOpenWindow: (windowName: string) => void
  onShowWelcome?: () => void
  marniHidden: boolean
  onToggleMarni: () => void
}

export default function StartMenu({ isOpen, onClose, onOpenWindow, onShowWelcome, onZoomOut, onFeedback, marniHidden, onToggleMarni }: StartMenuProps) {
  const firstItemRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!isOpen) return
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const frame = window.requestAnimationFrame(() => firstItemRef.current?.focus({ preventScroll: true }))
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return
      event.preventDefault()
      event.stopPropagation()
      onClose()
    }
    document.addEventListener("keydown", handleEscape, true)
    return () => {
      window.cancelAnimationFrame(frame)
      document.removeEventListener("keydown", handleEscape, true)
      previousFocus?.focus({ preventScroll: true })
    }
  }, [isOpen, onClose])

  if (!isOpen) return null

  // The eight desktop apps sit in a grid up top; the extras that aren't on the
  // desktop get a row each below, with a line on what they are.
  const apps = [
    { icon: "👤", label: "About", description: "Who’s behind this desktop", action: () => onOpenWindow("about") },
    { icon: "📰", label: "News", description: "Today’s edition", action: () => onOpenWindow("news") },
    { icon: "🎧", label: "iPod", description: "Mixes & music", action: () => onOpenWindow("ipod") },
    { icon: "🎮", label: "Games", description: "Raffi World & arcade games", action: () => onOpenWindow("games") },
    { icon: "🧪", label: "Lab", description: "Projects, experiments & papers", action: () => onOpenWindow("lab") },
    { icon: "🌐", label: "Blogroll", description: "Sites and people worth a visit", action: () => onOpenWindow("blogroll") },
    { icon: "📝", label: "Notes", description: "Writing, research & talks", action: () => onOpenWindow("notes") },
    { icon: "💡", label: "RAF OS", description: "Terminal: ask, pitch review", action: () => onOpenWindow("startup") },
  ]
  const extras = [
    { icon: "🖥️", label: "My Computer", description: "System properties & high scores", action: () => onOpenWindow("system") },
    { icon: "🛠️", label: "Projects", description: "In the Lab: things being made", action: () => onOpenWindow("projects") },
    { icon: "⏯️", label: "REPLAY.EXE", description: "Same ending, different path", action: () => onOpenWindow("replay") },
    { icon: "🗒️", label: "CHANGELOG.txt", description: "What’s new on the site", action: () => onOpenWindow("changelog") },
    { icon: "✉️", label: "Send feedback", description: "Report a bug or suggest a feature on GitHub", action: onFeedback },
    ...(onShowWelcome ? [{ icon: "📄", label: "welcome.txt", description: "Today’s card: the mix and the headlines", action: onShowWelcome }] : []),
  ]
  const hover = {
    onMouseEnter: (e: MouseEvent<HTMLButtonElement>) => (e.currentTarget.style.backgroundColor = "#2563eb"),
    onMouseLeave: (e: MouseEvent<HTMLButtonElement>) => (e.currentTarget.style.backgroundColor = "transparent"),
  }
  const sectionLabel: CSSProperties = { margin: "0.25rem 0.5rem 0.25rem", fontSize: 10, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: "#bfd6ff" }
  const itemBase: CSSProperties = {
    color: "white",
    borderRadius: "0.25rem",
    transition: "background-color 0.2s",
    backgroundColor: "transparent",
    border: "none",
    cursor: "pointer",
    WebkitTapHighlightColor: "transparent",
  }

  return (
    <div
      style={{
        position: "fixed",
        bottom: "calc(44px + env(safe-area-inset-bottom, 0px))",
        left: "max(0.5rem, env(safe-area-inset-left, 0px))",
        width: "calc(100vw - 1rem - env(safe-area-inset-left, 0px) - env(safe-area-inset-right, 0px))",
        maxWidth: "19rem",
        maxHeight: "calc(100dvh - 52px - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px))",
        zIndex: 9001,
      }}
      role="menu"
      aria-label="Start menu"
    >
      <div
        style={{
          background: "linear-gradient(to bottom, #3b82f6, #1d4ed8)",
          border: "2px solid #60a5fa",
          borderTopLeftRadius: "0.5rem",
          borderTopRightRadius: "0.5rem",
          boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.5)",
          width: "100%",
          maxHeight: "calc(100dvh - 52px - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px))",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          boxSizing: "border-box",
        }}
      >
        {/* Header */}
        <div
          style={{
            background: "linear-gradient(to right, #2563eb, #1e40af)",
            padding: "0 0.5rem 0 1rem",
            minHeight: "44px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexShrink: 0,
            borderTopLeftRadius: "0.375rem",
            borderTopRightRadius: "0.375rem",
          }}
        >
          <span
            style={{
              color: "white",
              fontWeight: "bold",
              fontSize: "0.875rem",
            }}
          >
            Start Menu
          </span>
          <button type="button" onClick={onZoomOut} style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 5, height: 42, color: "white", fontSize: 12 }}>
            <ZoomOut size={16} aria-hidden /> Zoom Out
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Start menu"
            style={{
              color: "white",
              borderRadius: "0.25rem",
              padding: 0,
              backgroundColor: "transparent",
              border: "none",
              cursor: "pointer",
              transition: "background-color 0.2s",
              width: "44px",
              height: "44px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
              WebkitTapHighlightColor: "transparent",
            }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "#1e40af")}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}
          >
            <X size={16} />
          </button>
        </div>

        {/* Menu Items */}
        <div
          style={{
            padding: "0.5rem",
            overflowY: "auto",
            overscrollBehavior: "contain",
            WebkitOverflowScrolling: "touch",
            minHeight: 0,
            flex: "1 1 auto",
          }}
        >
          <p style={sectionLabel} aria-hidden="true">Apps</p>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 2 }}>
            {apps.map((item, index) => (
              <button
                type="button"
                key={item.label}
                ref={index === 0 ? firstItemRef : undefined}
                role="menuitem"
                aria-label={item.label}
                aria-describedby={`start-app-${index}`}
                title={item.description}
                onClick={item.action}
                {...hover}
                style={{ ...itemBase, display: "grid", justifyItems: "center", alignContent: "center", gap: 3, minHeight: 60, padding: "6px 2px", fontSize: 11, fontWeight: 500 }}
              >
                <span style={{ fontSize: "1.375rem", lineHeight: 1 }} aria-hidden="true">{item.icon}</span>
                <span style={{ maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item.label}</span>
                <span id={`start-app-${index}`} className="sr-only">{item.description}</span>
              </button>
            ))}
          </div>
          <div aria-hidden="true" style={{ height: 1, margin: "0.5rem 0.25rem", background: "rgba(255, 255, 255, 0.25)" }} />
          <p style={sectionLabel} aria-hidden="true">More</p>
          {extras.map((item, index) => (
            <button
              type="button"
              key={item.label}
              role="menuitem"
              aria-label={item.label}
              aria-describedby={`start-extra-${index}`}
              onClick={item.action}
              {...hover}
              style={{ ...itemBase, width: "100%", display: "flex", alignItems: "center", gap: "0.625rem", padding: "0.25rem 0.5rem", textAlign: "left", fontSize: "0.8125rem", fontWeight: 500, minHeight: 44 }}
            >
              <span style={{ fontSize: "1.125rem", width: 22, textAlign: "center" }} aria-hidden="true">{item.icon}</span>
              <span style={{ display: "grid", gap: 1, minWidth: 0 }}>
                <span>{item.label}</span>
                <span id={`start-extra-${index}`} style={{ fontSize: 10, fontWeight: 400, color: "#dce9ff" }}>{item.description}</span>
              </span>
            </button>
          ))}
        </div>

        {/* Footer */}
        <div
          style={{
            backgroundColor: "#1e40af",
            padding: "0 1rem 0 0.5rem",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderBottomLeftRadius: "0.375rem",
            borderBottomRightRadius: "0.375rem",
            flexShrink: 0,
          }}
        >
          <button
            type="button"
            role="menuitem"
            onClick={onToggleMarni}
            {...hover}
            style={{ ...itemBase, display: "flex", alignItems: "center", gap: 6, height: 44, padding: "0 8px", fontSize: 12 }}
          >
            <PawPrint size={15} aria-hidden /> {marniHidden ? "Show Marni" : "Hide Marni"}
          </button>
          <span style={{ color: "white", fontSize: 12 }}>v303</span>
        </div>
      </div>
    </div>
  )
}
