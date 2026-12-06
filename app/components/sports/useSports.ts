"use client"

import { useCallback, useEffect, useState } from "react"
import { refreshEvery, type ScoresPayload } from "@/lib/sports"

type SportsStatus = "loading" | "ready" | "error"

// One copy for the whole desktop: the welcome card and the SCORES window share it.
let cached: { at: number; payload: ScoresPayload } | null = null
let pending: Promise<ScoresPayload> | null = null

const fresh = (payload: ScoresPayload) => refreshEvery(payload.teams)

function load(force: boolean): Promise<ScoresPayload> {
  if (!force && cached && Date.now() - cached.at < fresh(cached.payload)) return Promise.resolve(cached.payload)
  if (pending) return pending
  pending = fetch("/api/sports", { headers: { accept: "application/json" } })
    .then(async (response) => {
      const payload = (await response.json()) as ScoresPayload
      if (!response.ok || !Array.isArray(payload?.teams) || !payload.teams.length) throw new Error("no scores")
      cached = { at: Date.now(), payload }
      return payload
    })
    .finally(() => {
      pending = null
    })
  return pending
}

/**
 * Raf's teams. `enabled` holds the request until the scores are on screen.
 * While they are, it asks again every minute when a game is on and every five
 * otherwise, and not at all while the tab is in the background.
 */
export function useSports(enabled = true) {
  const [status, setStatus] = useState<SportsStatus>(cached ? "ready" : "loading")
  const [payload, setPayload] = useState<ScoresPayload | null>(cached?.payload ?? null)

  const run = useCallback((force: boolean) => {
    if (!force && cached) {
      setPayload(cached.payload)
      setStatus("ready")
    } else if (!cached) {
      setStatus("loading")
    }
    let live = true
    load(force).then(
      (next) => {
        if (!live) return
        setPayload(next)
        setStatus("ready")
      },
      () => {
        if (!live) return
        setStatus(cached ? "ready" : "error")
      },
    )
    return () => {
      live = false
    }
  }, [])

  useEffect(() => {
    if (!enabled) return
    let cancel = run(false)
    let timer: ReturnType<typeof setTimeout> | undefined
    const schedule = () => {
      clearTimeout(timer)
      const wait = cached ? Math.max(5_000, fresh(cached.payload) - (Date.now() - cached.at)) : 60_000
      timer = setTimeout(() => {
        if (document.visibilityState === "visible") {
          cancel()
          cancel = run(false)
        }
        schedule()
      }, wait)
    }
    schedule()
    const onVisible = () => {
      if (document.visibilityState !== "visible") return
      cancel()
      cancel = run(false)
      schedule()
    }
    document.addEventListener("visibilitychange", onVisible)
    return () => {
      cancel()
      clearTimeout(timer)
      document.removeEventListener("visibilitychange", onVisible)
    }
  }, [enabled, run])

  return { status, payload, retry: () => run(true) }
}
