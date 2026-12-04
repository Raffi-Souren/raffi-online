/**
 * The radio's shared clock. Every listener works out what's on the air from
 * the time, so a device whose clock runs fast or slow would hear a different
 * moment. The server's clock corrects it: `syncClock` takes the time a server
 * answered with, and `clockNow` is this device's time plus that correction.
 */

let skew = 0
let synced = false

/** Milliseconds since the epoch, on the shared clock. */
export function clockNow() {
  return Date.now() + skew
}

export function clockSynced() {
  return synced
}

/**
 * Corrects the clock from a server's reply. `serverNow` is the server's time
 * when it answered; `sentAt` and `receivedAt` are this device's times around
 * the request, so half the round trip covers the time on the wire. Returns
 * how far the correction moved, in milliseconds.
 */
export function syncClock(serverNow: number, sentAt: number, receivedAt: number): number {
  if (!Number.isFinite(serverNow) || !Number.isFinite(sentAt) || !Number.isFinite(receivedAt) || receivedAt < sentAt) return 0
  const next = serverNow + (receivedAt - sentAt) / 2 - receivedAt
  // A day out is a broken reply, not a clock.
  if (Math.abs(next) > 86_400_000) return 0
  const moved = next - skew
  skew = next
  synced = true
  return moved
}
