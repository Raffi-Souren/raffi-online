/**
 * RAFFI WORLD — a shoulder-check some people won't let go. Pure rules, no DOM.
 *
 * Most people flinch and step off when you run into them (bump-core). Some
 * shout. A few square up: they turn, put their hands up, say something, and
 * trade jabs until one side has had enough or you walk away. Nobody gets
 * hurt: a hit staggers and shoves, it never knocks anyone down.
 */

export const SCRAP = {
  tough: 0.22, // share of people who square up
  mouthy: 0.3, // share who only have words
  reach: 1.2, // a jab lands inside this, square on
  keep: 1.1, // the distance they hold, about arm's length
  squareSeconds: 0.7, // turn, hands up, a word
  windup: 0.38, // the telegraph you can read and step back from
  strike: 0.12, // the moment it lands or misses
  recover: 0.55,
  gaps: [0.7, 1.15, 0.9, 1.4], // between swings, in turn
  wins: 3, // three clean hits ends it, either way
  leaveDistance: 7,
  leaveSeconds: 1.5,
  maxSeconds: 20,
}

export const SCRAP_LINES = {
  square: ['You got a problem?', 'Watch where you’re going.', 'Oh, you want some?', 'Run into me again. Go on.'],
  mouthy: ['Hey! Eyes up!', 'Unbelievable.', 'Watch it!', 'Sidewalk’s big enough, man.'],
  beaten: ['Alright, alright. We’re good.', 'Okay! Okay. My bad.'],
  won: ['Yeah. Keep walking.', 'That’s what I thought.'],
  walked: ['Yeah, keep moving.', 'Next time, look up.'],
}

function hash(text) {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619) }
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15
  return (h >>> 0) / 4294967296
}

/** Fixed per person, so the same stranger always reacts the same way. */
export function temperament(id, policy = {}, shares = SCRAP) {
  if (policy?.fights === false) return policy?.mouthy === false ? 'timid' : 'mouthy'
  const roll = hash(String(id) + ':temper')
  return roll < shares.tough ? 'tough' : roll < shares.tough + shares.mouthy ? 'mouthy' : 'timid'
}

/** A line for the moment, fixed per person and per scrap so it never flickers. */
export function scrapLine(kind, id, salt = 0) {
  const lines = SCRAP_LINES[kind] || []
  return lines.length ? lines[Math.floor(hash(String(id) + ':' + kind + ':' + salt) * lines.length)] : ''
}

/** Who reacts how: a tough one squares up to a jog or sprint into them, or a jab. */
export function bumpReaction(temper, { tier = 0, jabbed = false } = {}) {
  if (temper === 'tough' && (jabbed || tier >= 2)) return 'square'
  if (temper === 'mouthy' || (temper === 'tough' && tier >= 1)) return 'shout'
  return 'flinch'
}

export function startScrap(now, by = 'bump') {
  return { phase: 'square', since: now, start: now, by, landed: 0, taken: 0, swings: 0, nextSwing: now + SCRAP.squareSeconds + SCRAP.gaps[0], awaySince: null, lead: 'r', ended: null }
}

/**
 * Advances a scrap. `distance` and `facing` (cosine between their facing and
 * the direction to you) are measured this step. Returns the events that
 * happened: 'guard', 'swing', 'hit', 'miss', or { end: reason }.
 */
export function stepScrap(scrap, now, { distance = Infinity, facing = 1 } = {}, cfg = SCRAP) {
  const events = []
  if (scrap.ended) return events
  const end = (reason) => { scrap.ended = reason; scrap.phase = 'done'; scrap.since = now; events.push({ end: reason }) }
  if (scrap.landed >= cfg.wins) { end('beaten'); return events }
  if (scrap.taken >= cfg.wins) { end('won'); return events }
  if (distance > cfg.leaveDistance) {
    scrap.awaySince ??= now
    if (now - scrap.awaySince >= cfg.leaveSeconds) { end('walked'); return events }
  } else scrap.awaySince = null
  if (now - scrap.start > cfg.maxSeconds) { end('timeout'); return events }
  const elapsed = now - scrap.since
  if (scrap.phase === 'square' && elapsed >= cfg.squareSeconds) { scrap.phase = 'guard'; scrap.since = now; events.push('guard') }
  else if (scrap.phase === 'guard' && now >= scrap.nextSwing && distance < cfg.reach + 0.6) {
    scrap.phase = 'windup'; scrap.since = now; scrap.lead = scrap.swings % 3 === 2 ? 'l' : 'r'; events.push('swing')
  } else if (scrap.phase === 'windup' && elapsed >= cfg.windup) {
    // It lands only if you are still in reach and in front of them.
    const lands = distance <= cfg.reach && facing > 0.6
    scrap.phase = 'strike'; scrap.since = now
    if (lands) scrap.taken++
    events.push(lands ? 'hit' : 'miss')
  } else if (scrap.phase === 'strike' && elapsed >= cfg.strike) { scrap.phase = 'recover'; scrap.since = now }
  else if (scrap.phase === 'recover' && elapsed >= cfg.recover) {
    scrap.swings++
    scrap.phase = 'guard'; scrap.since = now
    scrap.nextSwing = now + cfg.gaps[scrap.swings % cfg.gaps.length]
  }
  return events
}

/** Your jab lands on them; a jab on the chin breaks the swing they were winding up. */
export function landJab(scrap, now) {
  if (scrap.ended) return
  scrap.landed++
  if (scrap.phase === 'windup') { scrap.phase = 'recover'; scrap.since = now }
}

/** How far their hands are up (0..1) and their lead hand is out (-0.3 pulled back .. 1 thrown), for the pose. */
export function scrapPose(scrap, now, cfg = SCRAP) {
  if (!scrap) return { guard: 0, punch: 0, lead: 'r' }
  const elapsed = now - scrap.since
  const ease = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t) }
  if (scrap.phase === 'done') return { guard: 1 - ease(elapsed / 0.4), punch: 0, lead: scrap.lead }
  const guard = scrap.phase === 'square' ? ease(elapsed / 0.3) : 1
  let punch = 0
  if (scrap.phase === 'windup') punch = -0.3 * ease(elapsed / cfg.windup)
  else if (scrap.phase === 'strike') punch = -0.3 + 1.3 * ease(elapsed / cfg.strike)
  else if (scrap.phase === 'recover') punch = 1 - ease(elapsed / cfg.recover)
  return { guard, punch, lead: scrap.lead }
}
