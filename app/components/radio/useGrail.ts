"use client"

import { useSyncExternalStore } from "react"
import { GRAIL_EVENT, GRAIL_KEY, hasGrail } from "@/lib/grail"

function subscribe(notify: () => void) {
  const fromStorage = (event: StorageEvent) => { if (event.key === GRAIL_KEY) notify() }
  window.addEventListener(GRAIL_EVENT, notify)
  window.addEventListener("storage", fromStorage)
  return () => {
    window.removeEventListener(GRAIL_EVENT, notify)
    window.removeEventListener("storage", fromStorage)
  }
}

/** Whether this browser has pulled the grail. False on the server and before hydration. */
export function useGrail(): boolean {
  return useSyncExternalStore(subscribe, () => hasGrail(), () => false)
}
