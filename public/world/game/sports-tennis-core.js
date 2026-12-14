/** Singles tiebreak with gravity, net, legal bounces, timed shots and a fallible opponent. */
const clamp = (n, a, b) => Math.max(a, Math.min(b, n))
const gravity = 9.8, floor = .12
function random(s) {
  s.seed = (Math.imul(s.seed, 1664525) + 1013904223) >>> 0
  return s.seed / 4294967296
}

export function createTennisMatch({ seed = 27183, target = 3 } = {}) {
  return {
    seed: seed >>> 0, target, cap: target, phase: 'serve', server: 'player', pointTimer: 0, time: 0,
    player: { x: 0, z: 8.2 }, opponent: { x: 0, z: -8 }, ball: null, score: { player: 0, opponent: 0 },
    rally: 0, bestRally: 0, returns: 0, aim: 0, cooldown: 0, pending: null,
    status: 'Your serve · Space or SWING', winner: null, events: [],
  }
}

// Aim the arc at the first bounce. A return starts at contact, even on a reach
// to the side, instead of jumping the ball back to the centre of the player.
function launch(s, side, aim, { lob = false, serve = false, drive = false, wide = false } = {}) {
  const player = side === 'player', person = s[side], sign = player ? -1 : 1
  const { x, y, z } = serve ? { x: person.x, y: 1.94, z: person.z + sign * .45 } : s.ball
  const targetX = wide ? Math.sign(aim) * 5.5 : clamp(aim, -1, 1) * (drive ? 3.76 : 3.4)
  const targetZ = sign * (serve ? 5.75 : lob ? 7.85 : drive ? 7.36 : 6.6)
  const flight = lob ? 1.85 : drive ? 1.14 : serve ? 1.22 : 1.34
  s.ball = {
    x, y, z, vx: (targetX - x) / flight, vz: (targetZ - z) / flight,
    vy: .5 * gravity * flight + (floor - y) / flight,
    lastHit: side, bounces: 0, serve, shot: serve ? 'serve' : lob ? 'lob' : drive ? 'drive' : 'return',
  }
  s.phase = 'rally'
  s.cooldown = .2
  s.pending = null
  s.events.push('hit')
  s.status = !player ? (lob ? 'Lob · move back' : 'Line up with the bounce')
    : drive ? 'Clean drive!' : lob ? 'Deep lob' : 'Get ready for the return'
}

export function tennisLanding(b) {
  const t = (b.vy + Math.sqrt(b.vy * b.vy + 2 * gravity * Math.max(0, b.y - floor))) / gravity
  return { x: b.x + b.vx * t, z: b.z + b.vz * t }
}

// Keep the court cue, watch mode and actual hit window in sync.
export function tennisReach(s) {
  const b = s.ball
  if (!b || b.lastHit !== 'opponent' || s.cooldown > 0 || (b.serve && !b.bounces)) return null
  const dx = Math.abs(b.x - s.player.x), front = s.player.z - b.z
  if (dx > 1.25 || Math.abs(front) > 1.65 || b.y < .2 || b.y > 2.65) return null
  return dx < .9 && front > -.15 && front < 1.32 && b.y >= .48 && b.y < 1.75 ? 'drive' : 'return'
}

export function swingTennis(s, { aim = s.aim, lob = false } = {}) {
  if (s.phase === 'done' || s.cooldown > 0) return false
  if (s.phase === 'serve' && s.server === 'player') {
    launch(s, 'player', aim, { lob, serve: true })
    return true
  }
  const b = s.ball
  if (s.phase !== 'rally' || !b || b.lastHit !== 'opponent') return false
  const contact = tennisReach(s)
  if (!contact) {
    // A press just ahead of contact starts a short stroke, never an automatic return.
    if (b.z < s.player.z && b.z + b.vz * .095 >= s.player.z - 1.65 && Math.abs(b.x - s.player.x) < 1.6) {
      s.pending = { aim, lob, until: s.time + .095 }
    } else {
      s.cooldown = .18
      s.status = b.z > s.player.z ? 'Late · swing a little sooner' : 'Too early · let it come into reach'
      s.events.push('miss')
    }
    return false
  }
  s.rally++
  s.returns++
  s.bestRally = Math.max(s.bestRally, s.rally)
  launch(s, 'player', aim, { lob, drive: !lob && contact === 'drive' })
  return true
}

function point(s, winner, reason) {
  s.score[winner]++
  s.ball = s.pending = null
  s.phase = 'point'
  s.pointTimer = 1.4
  s.status = (winner === 'player' ? 'Your point' : 'Their point') + ' · ' + reason
  s.events.push(winner === 'player' ? 'point' : 'miss')
  const a = s.score.player, b = s.score.opponent
  if (Math.max(a, b) >= s.target) {
    s.phase = 'done'
    s.winner = a > b ? 'player' : 'opponent'
    s.status = s.winner === 'player' ? 'You won the waterfront tiebreak' : 'Good match · try another tiebreak'
    return
  }
  const total = a + b
  s.server = total % 4 === 0 || total % 4 === 3 ? 'player' : 'opponent'
  s.rally = 0
}

function fly(s, b, h) {
  const other = b.lastHit === 'player' ? 'opponent' : 'player'
  const crossing = -b.z / b.vz
  if (crossing > 0 && crossing <= h && b.y + b.vy * crossing - .5 * gravity * crossing ** 2 < 1.04) {
    point(s, other, 'net')
    return
  }
  // Resolve impact at the actual time of contact, then use the rest of the
  // step for the rebound. The hard court takes a little pace off each shot.
  if (b.y + b.vy * h - .5 * gravity * h ** 2 <= floor && b.vy < 0) {
    const impact = Math.max(0, (b.vy + Math.sqrt(b.vy ** 2 + 2 * gravity * Math.max(0, b.y - floor))) / gravity)
    b.x += b.vx * impact
    b.z += b.vz * impact
    if (!b.bounces && (Math.abs(b.x) > 4.1 || Math.abs(b.z) > 10)) return point(s, other, 'out')
    b.bounces++
    s.events.push('bounce')
    if (b.bounces >= 2) return point(s, b.lastHit, 'second bounce')
    b.y = floor
    b.vy = -(b.vy - gravity * impact) * .7
    b.vz *= .82
    b.vx *= .82
    h -= impact
  }
  b.x += b.vx * h
  b.z += b.vz * h
  b.y += b.vy * h - .5 * gravity * h ** 2
  b.vy -= gravity * h
  if (Math.abs(b.z) > 12.5 || Math.abs(b.x) > 7) point(s, b.lastHit, 'not returned')
}

export function stepTennis(s, dt, input = {}) {
  if (!Number.isFinite(dt) || dt <= 0 || s.phase === 'done') return s
  s.events = []
  const move = input.move || { x: 0, z: 0 }
  if (Math.abs(move.x) > .15) s.aim = clamp(move.x, -1, 1)
  if (Number.isFinite(input.pointerAim?.x)) s.aim = clamp(input.pointerAim.x, -1, 1)
  if (input.primaryPressed || input.secondaryPressed) swingTennis(s, { aim: s.aim, lob: !!input.secondaryPressed })
  for (let remaining = Math.min(dt, .1); remaining > .00001 && s.phase !== 'done';) {
    const h = Math.min(1 / 120, remaining)
    remaining -= h
    s.time += h
    s.cooldown = Math.max(0, s.cooldown - h)
    s.player.x = clamp(s.player.x + clamp(move.x || 0, -1, 1) * 4.8 * h, -4.1, 4.1)
    s.player.z = clamp(s.player.z + clamp(move.z || 0, -1, 1) * 4.8 * h, 2.8, 9.5)
    if (s.phase === 'point') {
      s.pointTimer -= h
      if (s.pointTimer <= 0) {
        s.phase = 'serve'
        s.player.z = 8.2
        s.opponent.z = -8
        s.status = s.server === 'player' ? 'Your serve · Space or SWING' : 'Opponent serves shortly'
        s.pointTimer = 1.1
      }
      continue
    }
    if (s.phase === 'serve') {
      if (s.server === 'opponent') {
        s.pointTimer -= h
        if (s.pointTimer <= 0) launch(s, 'opponent', (random(s) - .5) * 1.1, { serve: true })
      }
      continue
    }
    const b = s.ball
    if (!b) continue
    fly(s, b, h)
    if (!s.ball) continue
    if (s.pending) {
      if (s.time > s.pending.until) s.pending = null
      else if (tennisReach(s)) swingTennis(s, s.pending)
    }
    const target = b.lastHit === 'player' ? clamp(b.x + b.vx * Math.max(0, (-8 - b.z) / b.vz), -3.9, 3.9) : 0
    s.opponent.x += clamp(target - s.opponent.x, -3.05 * h, 3.05 * h)
    if (b.lastHit === 'player' && b.bounces > 0 && Math.abs(b.z - s.opponent.z) < 1.2 &&
        Math.abs(b.x - s.opponent.x) < 1.05 && b.y > .55 && b.y < 2.7 && s.cooldown <= 0) {
      s.rally++
      s.bestRally = Math.max(s.bestRally, s.rally)
      const wide = random(s) > .9
      const aim = wide ? (random(s) > .5 ? 1 : -1) : clamp((s.player.x + (random(s) - .5) * 4) / 3.4, -.95, .95)
      launch(s, 'opponent', aim, { wide, lob: !wide && s.player.z < 5.5 })
    }
  }
  return s
}
