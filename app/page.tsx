"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import dynamic from "next/dynamic"
import Image from "next/image"
import DesktopIcon from "../components/ui/DesktopIcon"
import StartMenu from "../components/ui/StartMenu"
import DesktopContextMenu from "../components/ui/DesktopContextMenu"
import KonamiBalloon from "../components/easter/KonamiBalloon"
import Taskbar from "./components/Taskbar"
import RadioTuner from "./components/RadioTuner"
import { LECTURE_EVENT } from "@/lib/lectures"
import { LECTURES, type LectureId } from "@/data/lectures"
import DesktopWelcome from "./components/DesktopWelcome"
import DesktopMarni from "./components/DesktopMarni"
import { WindowActivityProvider } from "../components/ui/WindowShell"
import { DEFAULT_LAB_SLUG, labSlugFromPath, type LabSlug } from "@/data/lab"
import type { NotesTab } from "./components/NotesWindow"
import type { RoomDestination } from "./components/room/RaffiRoom"

const RaffiRoom = dynamic(() => import("./components/room/RaffiRoom"), {
  ssr: false,
  loading: () => <span role="status" style={{ position: "fixed", zIndex: 11000, right: 12, bottom: 52, padding: 10, background: "#fff6ce", color: "#473415" }}>Opening Raffi’s room…</span>,
})

const AboutWindow = dynamic(() => import("./components/AboutWindow"))
const GameSelector = dynamic(() => import("./components/GameSelector"))
const DiggingInTheCrates = dynamic(() => import("./components/DiggingInTheCrates"))
const BlogrollWindow = dynamic(() => import("./components/BlogrollWindow"))
const NotesWindow = dynamic(() => import("./components/NotesWindow"))
const UnderConstructionWindow = dynamic(() => import("./components/UnderConstructionWindow"))
const IPodWindow = dynamic(() => import("./components/IPodWindow"))
const RaffiWorldWindow = dynamic(() => import("./components/RaffiWorldWindow"))
const RafOsTerminal = dynamic(() => import("./components/RafOsTerminal"))
const LabWindow = dynamic(() => import("./components/LabWindow"))
const SystemPropertiesWindow = dynamic(() => import("./components/SystemPropertiesWindow"))
const NewsWindow = dynamic(() => import("./components/NewsWindow"))
const ChangelogWindow = dynamic(() => import("./components/ChangelogWindow"))
const ReplayWindow = dynamic(() => import("./components/ReplayWindow"))

// Column by column on a wide screen: the everyday apps first, then the work.
// The desktop keeps to these eight. Projects live in the Lab; REPLAY.EXE,
// CHANGELOG.txt, My Computer and welcome.txt open from the Start menu.
const DESKTOP_SHORTCUTS = [
  { action: "about", icon: "👤", label: "ABOUT", description: "Who’s behind this desktop" },
  { action: "news", icon: "📰", label: "NEWS", description: "Today’s edition" },
  { action: "ipod", icon: "🎧", label: "iPod", description: "Mixes & music" },
  { action: "games", icon: "🎮", label: "GAMES", description: "Drive Brooklyn in Raffi World or play a quick game" },
  { action: "lab", icon: "🧪", label: "LAB", description: "Projects, experiments & papers" },
  { action: "blogroll", icon: "🌐", label: "BLOGROLL", description: "Sites and people worth a visit" },
  { action: "notes", icon: "📝", label: "NOTES", description: "My writing, papers & talks, plus Night School" },
  { action: "startup", icon: "💡", label: "RAF OS", description: "Terminal: ask, pitch review" },
] as const

// Keep every window in a stable DOM slot. Visual ordering is supplied through
// WindowActivityProvider so bringing the World iframe forward never moves or
// reloads its browsing context.
const WINDOW_SLOTS = [
  "about",
  "news",
  "games",
  "crates",
  "blogroll",
  "notes",
  "ipod",
  "world",
  "startup",
  "counter",
  "lab",
  "system",
  "replay",
  "changelog",
] as const

const WELCOME_COLLAPSED_KEY = "raffi:welcome-collapsed"
const WELCOME_DISMISSED_KEY = "raffi:welcome-dismissed"
const MARNI_HIDDEN_KEY = "raffi:marni-hidden"

function clearStudioView(url: URL) {
  for (const key of ["wing", "era", "project", "room"]) url.searchParams.delete(key)
}

export default function Home() {
  const desktop = useRef<HTMLDivElement>(null)
  const [roomEntry, setRoomEntry] = useState<"desktop" | "world" | null>(null)
  const inRoom = roomEntry !== null
  const zoomOut = (from: "desktop" | "world" = "desktop") => {
    setShowStartMenu(false)
    setRadioOpen(false)
    setRoomEntry(from)
  }
  const [showStartMenu, setShowStartMenu] = useState(false)
  const [radioOpen, setRadioOpen] = useState(false)
  // A headline picked on the welcome card, for the News window to bring into view.
  const [newsFocus, setNewsFocus] = useState<{ id: string; request: number } | null>(null)
  // A game picked on the welcome card: News opens on its Scores section.
  const [scoresRequest, setScoresRequest] = useState<number | null>(null)
  const clearScoresRequest = useCallback(() => setScoresRequest(null), [])
  const [welcomeCollapsed, setWelcomeCollapsed] = useState(false)
  const [welcomeDismissed, setWelcomeDismissed] = useState(false)
  const [marniHidden, setMarniHidden] = useState(false)
  const [welcomeReady, setWelcomeReady] = useState(false)
  // First-time visitors still get to meet the "?" block once, even with welcome.txt open.
  const [blockPeek, setBlockPeek] = useState(false)
  const previousActiveWindowRef = useRef<string | null>(null)
  const [openWindows, setOpenWindows] = useState<Record<string, boolean>>({
    about: false,
    news: false,
    games: false,
    crates: false,
    blogroll: false,
    notes: false,
    startup: false,
    counter: false,
    ipod: false,
    world: false,
    lab: false,
    system: false,
    replay: false,
    changelog: false,
  })
  const [labSlug, setLabSlug] = useState<LabSlug>(DEFAULT_LAB_SLUG)
  const [notesTab, setNotesTab] = useState<NotesTab | undefined>(undefined)
  const [feedbackRequest, setFeedbackRequest] = useState(0)
  const [notesTabRequest, setNotesTabRequest] = useState(0)
  // Keep World and terminal sessions in stable slots, including after closing.
  // A close removes their taskbar entry; a minimize keeps it available to restore.
  const [worldLaunched, setWorldLaunched] = useState(false)
  const [worldFromWindow, setWorldFromWindow] = useState(false)
  const [hicksRequest, setHicksRequest] = useState(0)
  const [arcadeRequest, setArcadeRequest] = useState(0)
  const [firstCard, setFirstCard] = useState<LectureId>()
  const [cardRequest, setCardRequest] = useState<{ id: LectureId }>()
  const [worldCheatRequest, setWorldCheatRequest] = useState<{ id: number; code: string | null } | null>(null)
  // Closing the terminal ends its request, while its mounted session survives.
  // Minimizing only hides the shell, so a running request can still finish.
  const [terminalLaunched, setTerminalLaunched] = useState(false)
  const [minimizedWindows, setMinimizedWindows] = useState<Record<string, boolean>>({})
  const [windowNotice, setWindowNotice] = useState<{ name: string; sequence: number } | null>(null)
  const [closedWindow, setClosedWindow] = useState<string | null>(null)
  // Oldest to newest. WindowShell consumes the derived layer through context;
  // taskbar, quick-launch, Start-menu, and desktop launches all use this path.
  const [windowOrder, setWindowOrder] = useState<string[]>([])

  useEffect(() => {
    // Projects moved into the Lab; old ?app=projects links open its Projects room.
    const askedForProjects = new URLSearchParams(window.location.search).get("app") === "projects"
    const initialLabSlug = askedForProjects ? "projects" : labSlugFromPath(window.location.pathname)
    if (initialLabSlug) setLabSlug(initialLabSlug)
    if (askedForProjects) window.history.replaceState(window.history.state, "", "/lab/projects")
    const requestedApp = askedForProjects ? "lab" : new URLSearchParams(window.location.search).get("app")
    if (requestedApp === "room") setRoomEntry("desktop")
    const app = requestedApp && WINDOW_SLOTS.some((name) => name === requestedApp) ? requestedApp : initialLabSlug ? "lab" : null
    if (app && WINDOW_SLOTS.some((name) => name === app)) {
      setOpenWindows((previous) => ({ ...previous, ...(initialLabSlug ? { lab: true } : {}), [app]: true }))
      setWindowOrder(initialLabSlug && app !== "lab" ? ["lab", app] : [app])
      if (app === "world") setWorldLaunched(true)
      if (app === "startup") setTerminalLaunched(true)
    }

    // Deep-linked apps participate in Back/Forward without disturbing other
    // open windows or reloading their sessions.
    const syncDesktopLocation = () => {
      setRoomEntry(new URLSearchParams(window.location.search).get("app") === "room" ? "desktop" : null)
      const terminalOpen = new URLSearchParams(window.location.search).get("app") === "startup"
      const locationSlug = labSlugFromPath(window.location.pathname)
      const labOpen = Boolean(locationSlug) || new URLSearchParams(window.location.search).get("app") === "lab"
      if (locationSlug) setLabSlug(locationSlug)
      setOpenWindows((previous) => ({ ...previous, startup: terminalOpen, lab: labOpen }))
      setMinimizedWindows((previous) => ({ ...previous, startup: false, lab: false }))
      setWindowOrder((previous) => {
        const others = previous.filter((name) => name !== "startup" && name !== "lab")
        return [...others, ...(labOpen ? ["lab"] : []), ...(terminalOpen ? ["startup"] : [])]
      })
      if (terminalOpen) {
        setTerminalLaunched(true)
        setShowStartMenu(false)
      }
      if (labOpen) setShowStartMenu(false)
    }
    window.addEventListener("popstate", syncDesktopLocation)
    return () => window.removeEventListener("popstate", syncDesktopLocation)
  }, [])

  const bringToFront = (windowName: string) => {
    setWindowOrder((prev) => {
      if (prev[prev.length - 1] === windowName) return prev
      return [...prev.filter((name) => name !== windowName), windowName]
    })
  }

  const openWindow = (windowName: string, requestedLabSlug?: LabSlug): void => {
    // Projects is a room in the Lab now; RAF OS, the context menu and old links still ask for it by name.
    if (windowName === "projects") return openWindow("lab", "projects")
    setMinimizedWindows((previous) => ({ ...previous, [windowName]: false }))
    setWindowNotice(null)
    if (windowName === "world") setWorldLaunched(true)
    if (windowName === "lab") {
      const targetSlug = requestedLabSlug ?? labSlug
      if (requestedLabSlug) setLabSlug(requestedLabSlug)
      const url = new URL(window.location.href)
      if (url.pathname === "/lab/architecture-studio" && targetSlug !== "architecture-studio") clearStudioView(url)
      url.pathname = `/lab/${targetSlug}`
      url.searchParams.delete("app")
      if (url.pathname !== window.location.pathname || url.search !== window.location.search) {
        window.history.pushState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`)
      }
    }
    if (windowName === "startup") {
      setTerminalLaunched(true)
      const url = new URL(window.location.href)
      if (url.searchParams.get("app") !== "startup") {
        url.searchParams.set("app", "startup")
        window.history.pushState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`)
      }
    }
    setOpenWindows((prev) => ({ ...prev, [windowName]: true }))
    bringToFront(windowName)
    setShowStartMenu(false)
  }

  const closeWindow = (windowName: string) => {
    setClosedWindow(windowName)
    if (windowName === "changelog") setFeedbackRequest(0)
    if (windowName === "news") setNewsFocus(null)
    setOpenWindows((prev) => ({ ...prev, [windowName]: false }))
    setMinimizedWindows((previous) => ({ ...previous, [windowName]: false }))
    setWindowNotice(null)
    if (windowName === "startup") {
      const url = new URL(window.location.href)
      if (url.searchParams.get("app") === "startup") {
        url.searchParams.delete("app")
        window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`)
      }
    }
    if (windowName === "lab") {
      const url = new URL(window.location.href)
      if (url.pathname === "/lab/architecture-studio") clearStudioView(url)
      if (labSlugFromPath(url.pathname)) url.pathname = "/"
      if (url.searchParams.get("app") === "lab") url.searchParams.delete("app")
      window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`)
    }
    setWindowOrder((prev) => prev.filter((name) => name !== windowName))
  }

  const selectLabPost = (slug: LabSlug) => {
    setLabSlug(slug)
    const url = new URL(window.location.href)
    if (url.pathname === "/lab/architecture-studio" && slug !== "architecture-studio") clearStudioView(url)
    url.pathname = `/lab/${slug}`
    url.searchParams.delete("app")
    if (url.pathname !== window.location.pathname || url.search !== window.location.search) {
      window.history.pushState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`)
    }
  }

  const minimizeWindow = (windowName: string) => {
    setMinimizedWindows((previous) => ({ ...previous, [windowName]: true }))
    setWindowNotice((previous) => ({ name: windowName, sequence: (previous?.sequence ?? 0) + 1 }))
    setShowStartMenu(false)
  }

  // Show desktop: the windows it hid, so a second press brings them back.
  const [hiddenByShowDesktop, setHiddenByShowDesktop] = useState<string[]>([])
  const visibleWindows = WINDOW_SLOTS.filter((name) => openWindows[name] && !minimizedWindows[name])
  const showDesktopBack = hiddenByShowDesktop.filter((name) => openWindows[name] && minimizedWindows[name])
  const showDesktop = () => {
    setShowStartMenu(false)
    if (visibleWindows.length) {
      setHiddenByShowDesktop(visibleWindows)
      setMinimizedWindows((previous) => ({ ...previous, ...Object.fromEntries(visibleWindows.map((name) => [name, true])) }))
      return
    }
    setHiddenByShowDesktop([])
    // Back in the order they were stacked, so the one on top before is on top again.
    for (const name of [...showDesktopBack].sort((a, b) => windowOrder.indexOf(a) - windowOrder.indexOf(b))) openWindow(name)
  }

  let activeWindow: string | null = null
  for (let index = windowOrder.length - 1; index >= 0; index--) {
    const name = windowOrder[index]
    if (openWindows[name] && !minimizedWindows[name]) {
      activeWindow = name
      break
    }
  }

  useEffect(() => {
    try {
      if (window.localStorage.getItem(WELCOME_COLLAPSED_KEY) === "1") setWelcomeCollapsed(true)
      if (window.localStorage.getItem(WELCOME_DISMISSED_KEY) === "1") setWelcomeDismissed(true)
      if (window.localStorage.getItem(MARNI_HIDDEN_KEY) === "1") setMarniHidden(true)
    } catch {
      // Storage can be unavailable; the controls still work for this visit.
    }
    setWelcomeReady(true)
    const peek = setTimeout(() => setBlockPeek(true), 10_000)
    return () => clearTimeout(peek)
  }, [])

  useEffect(() => {
    if (previousActiveWindowRef.current && activeWindow === null) setBlockPeek(true)
    previousActiveWindowRef.current = activeWindow
  }, [activeWindow])

  const changeWelcomeCollapsed = (collapsed: boolean) => {
    setWelcomeCollapsed(collapsed)
    try {
      window.localStorage.setItem(WELCOME_COLLAPSED_KEY, collapsed ? "1" : "0")
    } catch {
      // Not persisting is fine; the choice still applies for this visit.
    }
  }

  const dismissWelcome = () => {
    setWelcomeDismissed(true)
    try { window.localStorage.setItem(WELCOME_DISMISSED_KEY, "1") } catch { /* Visit-only dismissal. */ }
    document.querySelector<HTMLButtonElement>('button[aria-label="Start menu"]')?.focus({ preventScroll: true })
  }

  const showWelcome = () => {
    setWelcomeDismissed(false)
    changeWelcomeCollapsed(false)
    setShowStartMenu(false)
    setWindowNotice(null)
    setMinimizedWindows((previous) => {
      const next = { ...previous }
      for (const name of WINDOW_SLOTS) if (openWindows[name]) next[name] = true
      return next
    })
    try { window.localStorage.removeItem(WELCOME_DISMISSED_KEY) } catch { /* Visit-only restore. */ }
    document.querySelector('[data-desktop-icons="true"]')?.scrollTo({ top: 0, behavior: "auto" })
    window.requestAnimationFrame(() => {
      document.querySelector<HTMLButtonElement>('[data-desktop-welcome] button[aria-controls="desktop-welcome-content"]')?.focus({ preventScroll: true })
    })
  }

  useEffect(() => {
    if (!windowNotice) return
    const frame = requestAnimationFrame(() => {
      const task = document.querySelector<HTMLButtonElement>(`[data-window-task="${windowNotice.name}"]`)
      task?.scrollIntoView({ block: "nearest", inline: "nearest" })
      if (!activeWindow) task?.focus({ preventScroll: true })
    })
    const timer = window.setTimeout(() => setWindowNotice(null), 4000)
    return () => {
      cancelAnimationFrame(frame)
      window.clearTimeout(timer)
    }
  }, [windowNotice, activeWindow])

  useEffect(() => {
    if (!closedWindow) return
    if (activeWindow) {
      setClosedWindow(null)
      return
    }
    const frame = requestAnimationFrame(() => {
      const launcher = document.querySelector<HTMLButtonElement>(`[data-desktop-app="${closedWindow}"] button`)
      const start = document.querySelector<HTMLButtonElement>('[aria-label="Desktop taskbar"] [aria-label="Start menu"]')
      ;(launcher ?? start)?.focus({ preventScroll: true })
      setClosedWindow(null)
    })
    return () => cancelAnimationFrame(frame)
  }, [closedWindow, activeWindow])

  const renderWindow = (windowName: (typeof WINDOW_SLOTS)[number]) => {
    switch (windowName) {
      case "about":
        return <AboutWindow isOpen={openWindows.about} onClose={() => closeWindow("about")} />
      case "news":
        return <NewsWindow isOpen={openWindows.news} onClose={() => closeWindow("news")} focusStory={newsFocus} scoresRequest={scoresRequest} onScoresShown={clearScoresRequest} />
      case "games":
        return (
          <GameSelector
            onOpenLectures={() => openNotesOn("lectures")}
            isOpen={openWindows.games}
            onClose={() => closeWindow("games")}
            onOpenWorld={() => openWindow("world")}
          />
        )
      case "crates":
        return <DiggingInTheCrates onOpenLectures={() => openNotesOn("lectures")} isOpen={openWindows.crates} onClose={() => closeWindow("crates")} onWorldCheat={(code) => {
          setWorldCheatRequest((previous) => ({ id: (previous?.id ?? 0) + 1, code }))
          openWindow("world")
        }} />
      case "blogroll":
        return <BlogrollWindow isOpen={openWindows.blogroll} onClose={() => closeWindow("blogroll")} onOpenLectures={() => openNotesOn("lectures")} />
      case "notes":
        return <NotesWindow isOpen={openWindows.notes} onClose={() => closeWindow("notes")} initialTab={notesTab} tabRequest={notesTabRequest}
          onVisit={(app, id) => {
            if (LECTURES.some(s => s.id === id && s.app === "world")) {
              if (worldLaunched) setCardRequest({ id })
              else setFirstCard(id)
            }
            openWindow(app, app === "lab" ? "architecture-studio" : undefined)
          }} onOpenLabResearch={() => {
          openWindow("lab", "research")
        }} />
      case "ipod":
        return <IPodWindow isOpen={openWindows.ipod} onClose={() => closeWindow("ipod")} />
      case "world":
        return (
          <RaffiWorldWindow
            firstCard={firstCard}
            cardRequest={cardRequest}
            fromWindow={worldFromWindow}
            hicksRequest={hicksRequest}
            arcadeRequest={arcadeRequest}
            inRoom={inRoom}
            onOpenApartment={() => zoomOut("world")}
            isOpen={openWindows.world}
            cheatRequest={worldCheatRequest}
            onClose={() => closeWindow("world")}
            onOpenLab={(slug) => openWindow("lab", slug)}
            onOpenLectures={() => openNotesOn("lectures")}
            onOpenShelf={() => {
              minimizeWindow("world")
              openWindow("games")
            }}
          />
        )
      case "startup":
        return (
          <RafOsTerminal
            isOpen={openWindows.startup}
            isMinimized={Boolean(minimizedWindows.startup)}
            onClose={() => closeWindow("startup")}
            onMinimize={() => minimizeWindow("startup")}
            onOpen={(link, fact) => {
              if (link === "radio") return setRadioOpen(true)
              if (link === "lab") return openWindow("lab", (fact?.startsWith("lab-") && labSlugFromPath(`/lab/${fact.slice(4)}`)) || undefined)
              if (link === "notes") {
                setNotesTab(fact === "writing" ? "articles" : fact === "talks" ? "talks" : "research")
                setNotesTabRequest((request) => request + 1)
              }
              openWindow(link)
            }}
          />
        )
      case "system":
        return (
          <SystemPropertiesWindow
            isOpen={openWindows.system}
            onClose={() => closeWindow("system")}
            onOpenWindow={openWindow}
            openCount={WINDOW_SLOTS.filter((name) => openWindows[name]).length}
          />
        )
      case "counter":
        return (
          <UnderConstructionWindow
            isOpen={openWindows.counter}
            onClose={() => closeWindow("counter")}
            title="By the Numbers"
          />
        )
      case "replay":
        return <ReplayWindow onOpenLectures={() => openNotesOn("lectures")} isOpen={openWindows.replay} onClose={() => closeWindow("replay")} />
      case "changelog":
        return (
          <ChangelogWindow
            isOpen={openWindows.changelog}
            feedbackRequest={feedbackRequest}
            onClose={() => closeWindow("changelog")}
            onOpen={(link) => {
              if (link === "room") return zoomOut()
              if (link === "radio") return setRadioOpen(true)
              if (link === "studio") return openWindow("lab", "architecture-studio")
              if (link === "scores") return openScores()
              if (link === "articles" || link === "talks" || link === "lectures") return openNotesOn(link)
              openWindow(link)
            }}
          />
        )
      case "lab":
        return <LabWindow onOpenLectures={() => openNotesOn("lectures")} isOpen={openWindows.lab} active={!inRoom && activeWindow === "lab" && !showStartMenu && !radioOpen} slug={labSlug} onClose={() => closeWindow("lab")} onSelect={selectLabPost} onOpenWindow={(name) => openWindow(name)} onOpenNotes={() => {
          setNotesTab("research")
          setNotesTabRequest((request) => request + 1)
          minimizeWindow("lab")
          openWindow("notes")
        }} />
    }
  }

  const handleIconClick = (action: string) => {
    if (action === "email") {
      try {
        const email = "raffi@notgoodcompany.com"
        const subject = "Contact from Website"
        const mailtoUrl = `mailto:${email}?subject=${encodeURIComponent(subject)}`
        window.location.href = mailtoUrl
      } catch {
        alert("Email: raffi@notgoodcompany.com")
      }
    } else {
      openWindow(action)
    }
  }

  const openScores = () => {
    setScoresRequest(Date.now())
    openWindow("news")
  }

  const openNotesOn = (tab: NotesTab) => {
    setNotesTab(tab)
    setNotesTabRequest((request) => request + 1)
    openWindow("notes")
  }

  const handleStartMenuToggle = () => {
    setWindowNotice(null)
    setShowStartMenu(!showStartMenu)
  }

  const leaveRoom = (to: RoomDestination, fromWindow = false) => {
    setRoomEntry(null)
    if (to === "world" && !worldLaunched) setWorldFromWindow(fromWindow)
    const url = new URL(window.location.href)
    if (url.searchParams.get("app") === "room") {
      url.searchParams.delete("app")
      window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash)
    }
    if (to === "desktop") return
    if (to === "hicks") {
      setHicksRequest(id => id + 1)
      return openWindow("world")
    }
    if (to === "arcade") {
      setArcadeRequest(id => id + 1)
      return openWindow("world")
    }
    if (to === "scores") return openScores()
    if (to === "studio") return openWindow("lab", "architecture-studio")
    if (to === "research" || to === "articles") return openNotesOn(to)
    if (to === "radio") return setRadioOpen(true)
    openWindow(to)
  }

  return (
    <>
    <div
      ref={desktop}
      className="relative overflow-hidden"
      style={{
        minHeight: "100dvh",
        height: "100dvh",
      }}
    >
      {/* Background - behind everything */}
      <div
        data-desktop-bg="true"
        style={{ position: "fixed", inset: 0, zIndex: -10, height: "100dvh", width: "100vw" }}
      >
        <Image
          src="/windows-bg.jpg"
          alt="Windows XP Background"
          fill
          priority
          sizes="100vw"
          quality={85}
          style={{ objectFit: "cover", width: "100%", height: "100%" }}
        />
      </div>

      {/* Desktop Context Menu */}
      <DesktopContextMenu onOpenWindow={openWindow} />

      <div data-desktop-icons="true" className="desktop-shortcuts">
        {welcomeReady && !marniHidden && !inRoom && !showStartMenu && !radioOpen && !visibleWindows.length && !windowNotice && (
          <DesktopMarni key={welcomeDismissed ? "bare" : "welcome"} />
        )}
        {welcomeReady && !welcomeDismissed && (
          <div className="desktop-welcome">
            <DesktopWelcome
              collapsed={welcomeCollapsed}
              onCollapsedChange={changeWelcomeCollapsed}
              onDismiss={dismissWelcome}
              onAbout={() => openWindow("about")}
              onWorld={() => openWindow("world")}
              onResearch={() => openWindow("lab", "architecture-studio")}
              onNews={(storyId) => {
                if (storyId) setNewsFocus((previous) => ({ id: storyId, request: (previous?.request ?? 0) + 1 }))
                openWindow("news")
              }}
              onScores={openScores}
            />
          </div>
        )}
        {DESKTOP_SHORTCUTS.map((shortcut) => (
          <div key={shortcut.action} data-desktop-app={shortcut.action} className={`desktop-shortcut desktop-shortcut-${shortcut.action}`}>
            <DesktopIcon label={shortcut.label} description={shortcut.description} icon={shortcut.icon} onClick={() => handleIconClick(shortcut.action)} />
          </div>
        ))}
      </div>

      {/* One radio for every player on the site. */}
      <RadioTuner open={radioOpen} onOpenChange={setRadioOpen} />
      <LectureNotice />

      <KonamiBalloon enabled={!inRoom && !showStartMenu && !radioOpen && activeWindow !== "games" && activeWindow !== "world" && activeWindow !== "startup"} />

      {/* Taskbar - z-50 */}
      <Taskbar
        onZoomOut={() => zoomOut()}
        showQuestionBlock={(welcomeDismissed || welcomeCollapsed || blockPeek) && activeWindow === null && !showStartMenu && !radioOpen}
        onStartClick={handleStartMenuToggle}
        onWindowClick={openWindow}
        onTaskClick={(name) => (activeWindow === name ? minimizeWindow(name) : openWindow(name))}
        openWindows={openWindows}
        minimizedWindows={minimizedWindows}
        minimizedNotice={windowNotice?.name}
        activeWindow={activeWindow}
        radioOpen={radioOpen}
        onRadioClick={() => setRadioOpen((open) => !open)}
        onShowDesktop={showDesktop}
        showDesktopReady={visibleWindows.length > 0 || showDesktopBack.length > 0}
      />

      {showStartMenu && (
        <>
          <div
            style={{ position: "fixed", inset: 0, zIndex: 9000, backgroundColor: "transparent" }}
            onClick={() => setShowStartMenu(false)}
          />
          <StartMenu isOpen={showStartMenu} onClose={() => setShowStartMenu(false)} onOpenWindow={openWindow} onShowWelcome={showWelcome} onZoomOut={() => zoomOut()}
            marniHidden={marniHidden}
            onToggleMarni={() => {
              setMarniHidden(!marniHidden)
              setShowStartMenu(false)
              try { window.localStorage.setItem(MARNI_HIDDEN_KEY, marniHidden ? "0" : "1") } catch { /* Visit only. */ }
            }}
            onFeedback={() => {
              setFeedbackRequest(n => n + 1)
              openWindow("changelog")
            }}
          />
        </>
      )}

      {/* Stable window slots; their context layer implements foreground order. */}
      {WINDOW_SLOTS.map((windowName) => {
        const keepWorldMounted = windowName === "world" && worldLaunched
        const keepTerminalMounted = windowName === "startup" && terminalLaunched
        if (!openWindows[windowName] && !keepWorldMounted && !keepTerminalMounted) return null
        const orderIndex = Math.max(windowOrder.indexOf(windowName), 0)
        return (
          <WindowActivityProvider
            key={windowName}
            active={!inRoom && !showStartMenu && !radioOpen && activeWindow === windowName}
            minimized={Boolean(minimizedWindows[windowName]) || !openWindows[windowName]}
            windowId={windowName}
            layer={100 + orderIndex * 2}
            onActivate={() => bringToFront(windowName)}
            onMinimize={() => minimizeWindow(windowName)}
          >
            {renderWindow(windowName)}
          </WindowActivityProvider>
        )
      })}
    </div>
    {inRoom && <RaffiRoom desktop={desktop} onLeave={leaveRoom} fromWorld={roomEntry === "world"} />}
    </>
  )
}

// A first find should never take focus from the game or intercept a tap.
function LectureNotice() {
  const [title, setTitle] = useState("")
  useEffect(() => {
    let timer: number
    const found = (event: Event) => {
      if (!(event instanceof CustomEvent) || !event.detail?.announce) return
      setTitle(LECTURES.find(s => s.id === event.detail.id)?.title ?? "Night School")
      window.clearTimeout(timer)
      timer = window.setTimeout(() => setTitle(""), 4200)
    }
    window.addEventListener(LECTURE_EVENT, found)
    return () => {
      window.removeEventListener(LECTURE_EVENT, found)
      window.clearTimeout(timer)
    }
  }, [])
  return title ? <div role="status" style={{ position: "fixed", right: 10, bottom: "calc(54px + env(safe-area-inset-bottom))", maxWidth: "calc(100vw - 20px)", zIndex: 10100, pointerEvents: "none", border: "1px solid #896e21", borderRadius: 5, padding: "8px 12px", background: "#fff2b8", color: "#10285a", fontSize: 13 }}>
    <strong>{title}</strong><br /><span>Study card collected</span> · NOTES → Night School
  </div> : null
}
