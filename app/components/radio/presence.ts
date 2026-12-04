"use client"

import { useEffect, useRef, useState, useSyncExternalStore } from "react"
import { PROGRAMME } from "@/data/on-air"
import { onAirAt, type OnAirMoment } from "@/lib/on-air"
import { clockNow, syncClock } from "@/lib/radio-clock"
import { useAudio } from "../../context/AudioContext"

/**
 * Who's tuned in to RAF RADIO. While this browser listens live it sends a
 * heartbeat every 30 seconds; every reply carries the head count and the
 * server's clock. Anything that shows the count subscribes with
 * `useListening`, and while nobody here is tuned in, the count is polled
 * from the cached GET instead. `null` means the room can't be counted
 * (no database), and then nothing shows a number.
 */

const ENDPOINT = "/api/radio"
const BEAT_MS = 30_000
const POLL_MS = 45_000
// A device clock this far off moves the listener to the right second.
const RETUNE_MS = 3_000
const LISTENER_KEY = "raf-radio:listener"
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

let listening: number | null = null
let checkedAt = 0
let beating = false
let watchers = 0
let pollTimer: number | null = null
let cachedListener: string | null = null
const subscribers = new Set<() => void>()

function publish(next: number | null) {
  checkedAt = Date.now()
  if (next === listening) return
  listening = next
  subscribers.forEach((notify) => notify())
}

const countFrom = (data: unknown) => {
  const value = (data as { listening?: unknown } | null)?.listening
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.floor(value) : null
}

function newListenerId() {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("")
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

/** One id per browser, so two tabs count as one listener. */
function listenerId() {
  if (cachedListener) return cachedListener
  try {
    const saved = localStorage.getItem(LISTENER_KEY)
    if (saved && UUID.test(saved)) return (cachedListener = saved.toLowerCase())
  } catch {
    // Storage is off; this page load gets its own id.
  }
  cachedListener = newListenerId()
  try {
    localStorage.setItem(LISTENER_KEY, cachedListener)
  } catch {
    // Same as above.
  }
  return cachedListener
}

async function poll() {
  if (beating || (typeof document !== "undefined" && document.hidden)) return
  try {
    const response = await fetch(ENDPOINT, { headers: { Accept: "application/json" } })
    if (!response.ok) return
    if (!beating) publish(countFrom(await response.json()))
  } catch {
    // Offline or blocked; keep the last count.
  }
}

function subscribe(notify: () => void) {
  subscribers.add(notify)
  watchers += 1
  if (watchers === 1) {
    if (Date.now() - checkedAt > 15_000) void poll()
    pollTimer = window.setInterval(() => void poll(), POLL_MS)
  }
  return () => {
    subscribers.delete(notify)
    watchers -= 1
    if (watchers === 0 && pollTimer !== null) {
      window.clearInterval(pollTimer)
      pollTimer = null
    }
  }
}

/** How many are tuned in to RAF RADIO right now, or null when it can't be counted. */
export function useListening(): number | null {
  return useSyncExternalStore(subscribe, () => listening, () => null)
}

/**
 * What's on the air now, worked out on the shared clock. It changes as each
 * track ends and the New York clock reading follows the minute, while `active`.
 */
export function useOnAirNow(active = true): OnAirMoment | null {
  const [moment, setMoment] = useState<OnAirMoment | null>(null)
  useEffect(() => {
    if (!active) return
    let timer = 0
    const tick = () => {
      const now = clockNow()
      const next = onAirAt(now, PROGRAMME)
      setMoment(next)
      // Wake at the next track change or the next minute, whichever is first.
      const nextMinute = 60_000 - (now % 60_000)
      const nextTrack = next ? next.endsAt - now : nextMinute
      timer = window.setTimeout(tick, Math.max(250, Math.min(nextMinute, nextTrack) + 50))
    }
    tick()
    return () => window.clearTimeout(timer)
  }, [active])
  return moment
}

const send = (live: boolean, keepalive = false) =>
  fetch(ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ listener: listenerId(), live }),
    cache: "no-store",
    keepalive,
  })

/**
 * The heartbeat, mounted once beside the player. It runs only while this
 * browser is really hearing the live broadcast, says goodbye when it stops,
 * and moves the listener to the right second if this device's clock was off.
 */
export function RadioPresence() {
  const { onAir, isPlaying, needsTap, error, goLive } = useAudio()
  const tunedIn = onAir && isPlaying && !needsTap && !error
  const goLiveRef = useRef(goLive)
  const onAirRef = useRef(onAir)
  useEffect(() => {
    goLiveRef.current = goLive
    onAirRef.current = onAir
  }, [goLive, onAir])

  useEffect(() => {
    if (!tunedIn) return
    let stopped = false
    beating = true
    const beat = async () => {
      const sentAt = Date.now()
      try {
        const response = await send(true)
        const receivedAt = Date.now()
        if (!response.ok || stopped) return
        const data = (await response.json()) as { now?: unknown }
        if (stopped) return
        publish(countFrom(data))
        const moved = typeof data.now === "number" ? syncClock(data.now, sentAt, receivedAt) : 0
        if (Math.abs(moved) > RETUNE_MS && onAirRef.current) goLiveRef.current()
      } catch {
        // A missed beat; the next one counts.
      }
    }
    void beat()
    const timer = window.setInterval(() => void beat(), BEAT_MS)
    // Closing the tab: leave the room now rather than in 75 seconds.
    const leave = () => {
      try {
        navigator.sendBeacon?.(ENDPOINT, JSON.stringify({ listener: listenerId(), live: false }))
      } catch {
        // The room empties on its own.
      }
    }
    window.addEventListener("pagehide", leave)
    return () => {
      stopped = true
      beating = false
      window.clearInterval(timer)
      window.removeEventListener("pagehide", leave)
      send(false, true)
        .then((response) => (response.ok ? response.json() : null))
        .then((data) => {
          if (!beating && data) publish(countFrom(data))
        })
        .catch(() => undefined)
    }
  }, [tunedIn])

  return null
}
