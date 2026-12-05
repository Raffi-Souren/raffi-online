"use client"

import { useCallback, useEffect, useState } from "react"
import type { NewsPayload } from "@/lib/news"

type NewsStatus = "loading" | "ready" | "error"

// One copy for the whole desktop: the welcome card and the News window share it.
let cached: { at: number; payload: NewsPayload } | null = null
let pending: Promise<NewsPayload> | null = null
const FRESH_MS = 10 * 60_000

function load(force: boolean): Promise<NewsPayload> {
  if (!force && cached && Date.now() - cached.at < FRESH_MS && Date.now() < cached.payload.edition.nextAt) {
    return Promise.resolve(cached.payload)
  }
  if (pending) return pending
  pending = fetch("/api/news", { headers: { accept: "application/json" } })
    .then(async (response) => {
      const payload = (await response.json()) as NewsPayload
      if (!response.ok || !Array.isArray(payload?.stories) || !payload.stories.length) throw new Error("no news")
      cached = { at: Date.now(), payload }
      return payload
    })
    .finally(() => {
      pending = null
    })
  return pending
}

/** Today's edition. `enabled` holds the request until the news is on screen. */
export function useNews(enabled = true) {
  const [status, setStatus] = useState<NewsStatus>("loading")
  const [payload, setPayload] = useState<NewsPayload | null>(null)

  const run = useCallback((force: boolean) => {
    if (!force && cached) {
      setPayload(cached.payload)
      setStatus("ready")
    } else {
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
        setStatus((previous) => (cached ? "ready" : previous === "ready" ? "ready" : "error"))
      },
    )
    return () => {
      live = false
    }
  }, [])

  useEffect(() => {
    if (!enabled) return
    return run(false)
  }, [enabled, run])

  return { status, payload, retry: () => run(true) }
}

// Back issues, one copy each, fetched when one is picked.
const issues = new Map<string, { at: number; payload: NewsPayload }>()
const issuesPending = new Map<string, Promise<NewsPayload>>()

function loadIssue(id: string): Promise<NewsPayload> {
  const hit = issues.get(id)
  if (hit && Date.now() - hit.at < FRESH_MS) return Promise.resolve(hit.payload)
  const waiting = issuesPending.get(id)
  if (waiting) return waiting
  const request = fetch(`/api/news?edition=${encodeURIComponent(id)}`, { headers: { accept: "application/json" } })
    .then(async (response) => {
      const payload = (await response.json()) as NewsPayload
      if (!response.ok || !Array.isArray(payload?.stories) || !payload.stories.length) throw new Error("out of print")
      issues.set(id, { at: Date.now(), payload })
      return payload
    })
    .finally(() => {
      issuesPending.delete(id)
    })
  issuesPending.set(id, request)
  return request
}

/** A back issue from the last 48 hours. `null` is the edition on the stands, which `useNews` has. */
export function useBackIssue(id: string | null) {
  const [state, setState] = useState<{ id: string | null; status: NewsStatus; payload: NewsPayload | null }>({ id: null, status: "ready", payload: null })

  useEffect(() => {
    if (!id) {
      setState({ id: null, status: "ready", payload: null })
      return
    }
    const hit = issues.get(id)
    setState({ id, status: hit ? "ready" : "loading", payload: hit?.payload ?? null })
    let live = true
    loadIssue(id).then(
      (payload) => {
        if (live) setState({ id, status: "ready", payload })
      },
      () => {
        if (live) setState({ id, status: "error", payload: null })
      },
    )
    return () => {
      live = false
    }
  }, [id])

  // Until the effect catches up with a new pick, don't show the last one's pages.
  return state.id === id ? state : { id, status: (id ? "loading" : "ready") as NewsStatus, payload: null }
}
