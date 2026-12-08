/**
 * RAFFI WORLD — RAF DAILY on Raf's phone and the Atlantic Avenue newsstand.
 * Pure shaping of the site's news wire and scores, with no DOM or network.
 */

const text = (value) => (typeof value === 'string' ? value.trim() : '')

/** The front page for a small screen: the lead story of each section first, then the next ones, in the paper's order. */
export function dailyHeadlines(payload, limit = 6) {
  const stories = (Array.isArray(payload?.stories) ? payload.stories : [])
    .filter((story) => text(story?.title) && /^https:\/\//.test(text(story?.url)))
  const leads = [], rest = [], seen = new Set()
  for (const story of stories) {
    const lane = text(story.lane) || 'news'
    if (seen.has(lane)) rest.push(story)
    else { seen.add(lane); leads.push(story) }
  }
  return [...leads, ...rest].slice(0, Math.max(0, limit)).map((story) => ({
    title: text(story.title),
    detail: [text(story.lane).toUpperCase(), text(story.source)].filter(Boolean).join(' · '),
    url: text(story.url),
  }))
}

/** "Saturday, December 5 · 8PM edition", or '' when the feed has no edition. */
export function dailyEdition(payload) {
  const edition = payload?.edition
  return [text(edition?.dateLabel), text(edition?.slot) && `${text(edition.slot)} edition`].filter(Boolean).join(' · ')
}

function side(game) {
  return `${game.home ? 'vs' : 'at'} ${text(game.them?.name) || 'TBD'}`
}

function score(game) {
  const us = text(game.us?.score), them = text(game.them?.score)
  return us && them ? `${us}–${them}` : ''
}

const RESULT = { W: 'Won', L: 'Lost', D: 'Drew' }

/** One line per team, games on now first: the live score, or the last result and the next opponent. */
export function dailyScores(payload) {
  const teams = (Array.isArray(payload?.teams) ? payload.teams : []).filter((team) => text(team?.name))
  const line = (team) => {
    if (team.live) {
      return { label: `${text(team.name)} · LIVE`, detail: [score(team.live), side(team.live), text(team.live.status)].filter(Boolean).join(' · '), live: true }
    }
    const parts = []
    if (team.last && score(team.last)) parts.push(`${RESULT[team.last.result] || 'Played'} ${score(team.last)} ${side(team.last)}`)
    if (team.next) parts.push(`next ${side(team.next)}`)
    return { label: text(team.name), detail: parts.join(' · ') || 'Nothing scheduled yet', live: false }
  }
  const lines = teams.map(line)
  return [...lines.filter((entry) => entry.live), ...lines.filter((entry) => !entry.live)]
}

/** The newsstand carries the paper's lead and one score: live first, otherwise the latest final. */
export function standBoard(paper, sports) {
  const headline = dailyHeadlines(paper, 1)[0]?.title || ''
  const teams = Array.isArray(sports?.teams) ? sports.teams : []
  let latestAt = -Infinity, latestScore = ''
  for (const team of teams) {
    const name = text(team?.name)
    if (!name) continue
    if (team.live && score(team.live)) {
      return { headline, score: `${name} ${score(team.live)} ${side(team.live)} · LIVE` }
    }
    const game = team.last
    if (game && RESULT[game.result] && Number.isFinite(game.at) && game.at > latestAt && score(game)) {
      latestAt = game.at
      latestScore = `${name} ${score(game)} ${side(game)} · Final`
    }
  }
  return { headline, score: latestScore }
}

/** Fit whole words when possible, breaking an oversized word only when it needs its own line. */
export function wrapLines(value, fits, rows) {
  let remaining = text(value).replace(/\s+/gu, ' ')
  const lines = []
  const limit = Math.floor(rows)
  while (remaining && lines.length < limit) {
    let line = ''
    for (const character of remaining) {
      if (!fits(line + character)) break
      line += character
    }
    if (line === remaining) {
      lines.push(line)
      break
    }
    const space = line.lastIndexOf(' ')
    if (space > 0 && remaining[line.length] !== ' ') line = line.slice(0, space)
    if (!line || lines.length + 1 === limit) {
      if (fits('…')) {
        const letters = Array.from(line.trimEnd())
        while (letters.length && !fits(letters.join('') + '…')) letters.pop()
        lines.push(letters.join('').trimEnd() + '…')
      } else if (line) lines.push(line.trimEnd())
      break
    }
    lines.push(line.trimEnd())
    remaining = remaining.slice(line.length).trimStart()
  }
  return lines
}
