// The street board and the phone read the same edition, including when the
// phone opens while the kiosk is waiting for the wire.
export const daily = { at: 0, news: null, sports: null }
const nextRead = { news: 0, sports: 0 }
let pending = null

async function read(path) {
  try {
    const response = await fetch(path, { headers: { accept: 'application/json' } })
    return response.ok ? await response.json() : null
  } catch {
    return null
  }
}

async function refresh(feed) {
  if (Date.now() < nextRead[feed]) return
  const payload = await read('/api/' + feed)
  const now = Date.now()
  if (!Array.isArray(feed === 'news' ? payload?.stories : payload?.teams)) {
    nextRead[feed] = now + 30_000
    // Keep yesterday's final and paper when the wire is down. A live score
    // from the previous read can no longer be called live.
    if (feed === 'sports' && daily.sports?.teams.some((team) => team?.live)) {
      daily.sports = { ...daily.sports, teams: daily.sports.teams.map((team) => team?.live ? { ...team, live: null } : team) }
    }
    return
  }
  daily[feed] = payload
  daily.at = now
  const live = feed === 'sports' && payload.teams.some((team) => team?.live)
  nextRead[feed] = now + (live ? 60_000 : 300_000)
}

export function readDaily() {
  if (!pending) {
    pending = Promise.all([refresh('news'), refresh('sports')])
      .then(() => daily).finally(() => { pending = null })
  }
  return pending
}
