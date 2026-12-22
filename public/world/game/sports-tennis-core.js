/** Singles tiebreak with gravity, net, legal bounces, timed shots and an opponent with readable habits. */
import { TENNIS_RIVALS } from './sports-tennis-ladder-core.js'

const clamp = (n, a, b) => Math.max(a, Math.min(b, n))
const gravity = 9.8, floor = .12
const rebound = .7, courtPace = .82
// Jules plants her outside foot when you pull her past this line, then drags back.
export const TENNIS_STRETCH = 2.2
const PLANT = .45, DRAG = 1.5, DRAG_SPEED = 1.9
function random(s) {
  s.seed = (Math.imul(s.seed, 1664525) + 1013904223) >>> 0
  return s.seed / 4294967296
}

export function createTennisMatch({ seed = 27183, target = 3, mode = 'match', rung = 0 } = {}) {
  const level = Number.isInteger(rung) && TENNIS_RIVALS[rung] ? rung : 0
  const rival = TENNIS_RIVALS[level]
  return {
    rung: level, rival: rival.id,
    seed: seed >>> 0, mode, target, cap: target, phase: 'serve', server: 'player', pointTimer: 0, time: 0,
    player: { x: 0, z: 8.2, vx: 0, vz: 0, set: false },
    opponent: { x: 0, z: -8, vx: 0, vz: 0, plant: 0, drag: 0, side: 0, cover: 0, rushing: false },
    ball: null, score: { player: 0, opponent: 0 },
    rally: 0, bestRally: 0, returns: 0, aim: 0, cooldown: 0, pending: null,
    pointerAim: null, steering: 0, heldAim: null,
    // The first two balls Jules plays in a match are friendly feeds.
    feeds: rival.id === 'jules' ? 2 : 0, clean: 0, late: 0, winners: 0, lastShot: null,
    lane: null, repeated: false, lastMiss: null,
    status: 'Your serve · Space or SWING', winner: null, events: [],
  }
}

// Where a shot is meant to land. A clean contact goes where you aim; a late one
// floats short and sprays wide of it, so going for the line on a late ball misses.
export function tennisShotTarget(s, contact, aim = s.aim, lob = false) {
  if (contact === 'serve') return { x: clamp(aim, -1, 1) * 3.4, z: -5.75, flight: lob ? 1.85 : 1.22 }
  const side = Math.sign(aim) || Math.sign(s.player.x) || 1
  if (contact === 'late') {
    const front = s.ball ? s.player.z - s.ball.z : 0, lateness = clamp((.08 - front) / 1, 0, 1)
    return { x: clamp(aim, -1, 1) * 3.4 + side * (.75 + .9 * lateness), z: lob ? -7.4 : -5.7, flight: lob ? 1.85 : 1.5 }
  }
  if (lob) return { x: clamp(aim, -1, 1) * 3.4, z: -7.85, flight: 1.85 }
  return contact === 'drive' ? { x: clamp(aim, -1, 1) * 3.76, z: -7.36, flight: 1.14 } : { x: clamp(aim, -1, 1) * 3.4, z: -6.6, flight: 1.34 }
}

// Aim the arc at the first bounce. A return starts at contact, even on a reach
// to the side, instead of jumping the ball back to the centre of the player.
function launch(s, side, target, { serve = false, shot = 'return' } = {}) {
  const person = s[side]
  const { x, y, z } = serve ? { x: person.x, y: 1.94, z: person.z + (side === 'player' ? -.45 : .45) } : s.ball
  // Practice buys a little time to read each partner without changing the landing.
  const flight = target.flight + (side === 'opponent' && s.mode === 'practice' ? .2 : 0)
  s.ball = {
    hitTime: s.time, hitX: x, hitY: y, hitZ: z,
    x, y, z, vx: (target.x - x) / flight, vz: (target.z - z) / flight,
    vy: .5 * gravity * flight + (floor - y) / flight,
    lastHit: side, bounces: 0, serve, shot,
  }
  // Rosa reads shots already played, never the direction on a player's stick.
  if (side === 'player' && s.rival === 'rosa') {
    const lane = Math.abs(target.x) < 1.3 ? 0 : Math.sign(target.x)
    s.repeated = lane === s.lane
    s.lane = lane
  }
  s.phase = 'rally'
  s.cooldown = .2
  s.pending = null
  if (side === 'player') s.heldAim = null
  s.events.push('hit')
}

const impactSpeed = b => Math.sqrt(b.vy ** 2 + 2 * gravity * Math.max(0, b.y - floor))

// Backspin bites on the first bounce. The shoes and the actual bounce agree.
const paceAfterBounce = b => b.shot === 'drop' ? .44 : courtPace

export function tennisLanding(b) {
  const t = (b.vy + impactSpeed(b)) / gravity
  return { x: b.x + b.vx * t, z: b.z + b.vz * t }
}

// The bounce is too low to hit. Stand behind the rising ball, allowing for the
// sideways kick on a crosscourt shot. Do not encourage chasing an out ball.
export function tennisSetup(s) {
  const b = s.ball
  if (!b || b.lastHit !== 'opponent' || b.bounces) return null
  const land = tennisLanding(b)
  if (Math.abs(land.x) > 4.1 || Math.abs(land.z) > 10) return null
  const up = impactSpeed(b) * rebound
  const rise = (up - Math.sqrt(Math.max(0, up ** 2 - 2 * gravity * (.58 - floor)))) / gravity
  // In practice, set up a little deeper for a longer look after the bounce.
  const space = s.mode === 'practice' ? 1.35 : 1.1
  return {
    x: clamp(land.x + b.vx * paceAfterBounce(b) * rise, -4.1, 4.1),
    z: clamp(land.z + b.vz * paceAfterBounce(b) * rise + space, 2.8, 9.5),
  }
}

// Keep the court cue, watch mode and actual hit window in sync. A ball in front
// of you at a comfortable height is a clean drive; one level with or behind you
// is late; anything else in reach is a stretch.
export function tennisReach(s) {
  const b = s.ball
  if (!b || b.lastHit !== 'opponent' || s.cooldown > 0 || (b.serve && !b.bounces)) return null
  const dx = Math.abs(b.x - s.player.x), front = s.player.z - b.z
  if (dx > 1.25 || Math.abs(front) > 1.65 || b.y < .2 || b.y > 2.65) return null
  if (front < .08) return 'late'
  return dx < .95 && front < 1.4 && b.y >= .45 && b.y < 1.8 ? 'drive' : 'return'
}

// Watch for a planted foot or a move across the court to cover one side.
export function tennisRead(s) {
  const o = s.opponent
  const committed = o.plant > 0 || o.drag > 0 || o.x * o.cover > 0
  const open = committed && Math.abs(o.x) > 1.1 ? -Math.sign(o.x) : 0
  return { planted: o.plant > 0 ? o.side : 0, open, feed: s.feeds > 0 }
}

export function swingTennis(s, { aim = s.aim, lob = false } = {}) {
  if (s.phase === 'done' || s.cooldown > 0) return false
  if (s.phase === 'serve' && s.server === 'player') {
    launch(s, 'player', tennisShotTarget(s, 'serve', aim, lob), { serve: true, shot: 'serve' })
    s.lastShot = { quality: 'serve', line: 'middle' }
    s.status = 'Get ready for the return'
    return true
  }
  const b = s.ball
  if (s.phase !== 'rally' || !b || b.lastHit !== 'opponent') return false
  const contact = tennisReach(s)
  const buffer = s.mode === 'practice' ? .21 : .16
  // If a tap coincides with the bounce, let the racket meet the rising ball.
  // Take a low stretch immediately if the ball won't rise in front of us.
  if (contact === 'return' && !s.pending && b.bounces && b.vy > 0 && Math.abs(b.x - s.player.x) < .95) {
    const wait = Math.min(buffer, (s.player.z - b.z - .08) / b.vz, b.vy / gravity)
    if (wait > 0 && b.y + b.vy * wait - .5 * gravity * wait ** 2 >= .45) {
      s.pending = { aim, lob, until: s.time + buffer }
      return false
    }
  }
  if (!contact) {
    // A press just ahead of contact starts a short stroke, never an automatic return.
    if (b.z < s.player.z && b.z + b.vz * buffer >= s.player.z - 1.65 && Math.abs(b.x - s.player.x) < 1.6) {
      s.pending = { aim, lob, until: s.time + buffer }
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
  const target = tennisShotTarget(s, contact, aim, lob)
  const across = Math.abs(s.player.x) > 1.1 && Math.abs(target.x) > 1.4
  const line = !across ? 'middle' : Math.sign(target.x) === Math.sign(s.player.x) ? 'line' : 'cross'
  launch(s, 'player', target, { shot: lob ? 'lob' : contact === 'late' ? 'float' : contact === 'drive' ? 'drive' : 'return' })
  s.lastShot = { quality: contact === 'drive' ? 'clean' : contact === 'late' ? 'late' : 'stretch', line, open: tennisRead(s).open * target.x > 0 }
  if (contact === 'drive') { s.clean++; s.events.push('clean') }
  if (contact === 'late') { s.late++; s.events.push('late') }
  s.status = contact === 'late' ? 'Late · it floated wide of your aim'
    : s.lastShot.open && contact === 'drive' ? (line === 'line' ? 'Clean · down the line, into the open court' : 'Clean · into the open court')
      : lob ? 'Deep lob' : contact === 'drive' ? (line === 'cross' ? 'Clean crosscourt · pull them wide' : 'Clean drive') : 'Stretch return'
  return true
}

function point(s, winner, reason) {
  const b = s.ball
  if (winner === 'opponent') s.lastMiss = b.lastHit === 'player' ? reason : b.shot
  if (winner === 'player' && b?.lastHit === 'player' && reason !== 'out' && reason !== 'net') {
    s.winners++
    s.events.push('winner')
    reason = s.lastShot?.line === 'line' ? 'winner down the line' : 'winner'
  }
  s.score[winner]++
  s.ball = s.pending = s.heldAim = null
  s.phase = 'point'
  s.pointTimer = 1.4
  Object.assign(s.opponent, { plant: 0, drag: 0, side: 0, vx: 0, vz: 0, cover: 0, rushing: false })
  s.status = (winner === 'player' ? 'Your point' : 'Their point') + ' · ' + reason
  s.events.push(winner === 'player' ? 'point' : 'miss')
  const a = s.score.player, c = s.score.opponent
  if (Math.max(a, c) >= s.target) {
    s.phase = 'done'
    s.winner = a > c ? 'player' : 'opponent'
    s.status = s.winner === 'player' ? 'You won the waterfront tiebreak' : 'Good match · try another tiebreak'
    return
  }
  const total = a + c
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
    const impact = Math.max(0, (b.vy + impactSpeed(b)) / gravity)
    b.x += b.vx * impact
    b.z += b.vz * impact
    if (!b.bounces && (Math.abs(b.x) > 4.1 || Math.abs(b.z) > 10)) return point(s, other, 'out')
    b.bounces++
    s.events.push('bounce')
    if (b.bounces >= 2) return point(s, b.lastHit, 'second bounce')
    b.y = floor
    b.vy = -(b.vy - gravity * impact) * rebound
    b.vz *= paceAfterBounce(b)
    b.vx *= paceAfterBounce(b)
    h -= impact
  }
  b.x += b.vx * h
  b.z += b.vz * h
  b.y += b.vy * h - .5 * gravity * h ** 2
  b.vy -= gravity * h
  if (Math.abs(b.z) > 12.5 || Math.abs(b.x) > 7) point(s, b.lastHit, 'not returned')
}

// Jules's habits, in order: two friendly feeds to open a match; a late floater
// sits up and she attacks the angle away from you; pulled past the stretch line
// she plants her outside foot and can only go crosscourt; at the net she lobs.
function julesShot(s) {
  const o = s.opponent, p = s.player, shot = s.ball.shot
  if (s.feeds > 0) {
    s.feeds--
    s.status = s.feeds ? 'Jules feeds you one · find a clean contact' : 'Last feed · the rally is live after this'
    return { target: { x: clamp(p.x, -2.4, 2.4), z: 6.2, flight: 1.55 }, shot: 'feed' }
  }
  // A late floater gives her time to get set, so it is attacked, not stretched for.
  if (shot === 'float') {
    s.status = 'Your floater sat up · she attacks the angle'
    return { target: { x: -(Math.sign(p.x) || 1) * 3.7, z: 7.2, flight: 1.05 }, shot: 'attack' }
  }
  if (Math.abs(o.x) >= TENNIS_STRETCH) {
    o.side = Math.sign(o.x)
    o.plant = PLANT
    o.drag = DRAG
    s.events.push('plant')
    // Under pressure from a clean ball, at full stretch she sometimes misses wide.
    const error = s.lastShot?.quality === 'clean' && Math.abs(o.x) > 3.05 && random(s) < .3
    s.status = error ? 'Jules is at full stretch' : 'She planted wide · her ball goes crosscourt, the line is open'
    return { target: error ? { x: -o.side * 4.7, z: 6.4, flight: 1.3 } : { x: -o.side * 2.65, z: 6.6, flight: 1.34 }, shot: 'cross' }
  }
  if (p.z < 5.5) {
    s.status = 'Lob · move back'
    return { target: { x: clamp(-p.x, -3, 3), z: 7.85, flight: 1.85 }, shot: 'lob' }
  }
  s.status = 'Line up with the bounce'
  // From the middle she is steady: a small spread around you, rarely an error.
  const wide = random(s) > .96
  const aim = wide ? (random(s) > .5 ? 1 : -1) : clamp((p.x + (random(s) - .5) * 4) / 3.4, -.95, .95)
  return { target: wide ? { x: Math.sign(aim) * 5.5, z: 6.6, flight: 1.34 } : { x: aim * 3.4, z: 6.6, flight: 1.34 }, shot: 'rally' }
}

// Each habit has a visible cost. A partner committed to one lane leaves the
// other open. Rushing the net cuts off a drive but leaves space for a lob.
function partnerShot(s) {
  if (s.rival === 'jules') return julesShot(s)
  const o = s.opponent, p = s.player
  const away = -(Math.sign(p.x) || (random(s) < .5 ? -1 : 1))
  switch (s.rival) {
    case 'nico': {
      const cross = -Math.sign(o.x) || away
      o.cover = cross * 1.9
      s.status = 'Nico crosses · hit behind him'
      return { shot: 'cross', target: { x: cross * (2.4 + random(s) * .65), z: 6.4, flight: 1.38 } }
    }
    case 'imani':
      // Judge the depth of the player's contact. A quick recovery to the
      // baseline after chasing a drop should give them time for the lob.
      if (s.ball.hitZ > 5.6) {
        s.status = 'Drop shot · move in'
        return { shot: 'drop', target: { x: away * (1.2 + random(s) * .55), z: 2.85, flight: 1.42 } }
      }
      if (Math.abs(o.x) >= TENNIS_STRETCH) {
        o.side = Math.sign(o.x)
        o.plant = PLANT
        o.drag = DRAG + .4
      }
      s.status = 'Lob · move back'
      return { shot: 'lob', target: { x: away * 2.7, z: 7.85, flight: 1.85 } }
    case 'mateo': {
      const volley = o.rushing && !s.ball.bounces
      o.rushing = true
      s.status = volley ? 'Volley · watch the angle' : 'Mateo rushes · lob over him'
      return { shot: volley ? 'volley' : 'approach', target: { x: away * (volley ? 3.2 : 1.8 + random(s) * .6), z: 6.1, flight: volley ? 1.06 : 1.35 } }
    }
    case 'rosa': {
      o.cover = s.repeated ? s.lane * 2.55 : 0
      s.status = s.repeated ? 'Rosa read it · switch lanes' : 'Recover to center'
      return { shot: s.repeated ? 'attack' : 'rally', target: { x: away * (s.repeated ? 3.4 : 2.3 + random(s) * .6), z: 6.7, flight: s.repeated ? 1.1 : 1.3 } }
    }
  }
}

/** The most recent lost point tells you what to work on in the rematch. */
export function tennisCoach(s) {
  if (s.lastMiss === 'drop') return 'Move up as soon as the drop leaves Imani’s strings.'
  if (s.lastMiss === 'lob') return 'Back up for the lob. The ball has to come down before you swing.'
  if (s.lastMiss === 'net') return 'Try a lob for more room over the net.'
  if (s.lastMiss === 'serve') return 'Wait for the serve to bounce, then swing as it rises.'
  if (s.lastMiss === 'out' || s.late > s.clean) return 'Swing in front of your shoes. Late shots float wide.'
  return TENNIS_RIVALS[s.rung].tip
}

// The host gives each tap a fresh object. Keep that placement or a SET choice
// until the shot or a new direction, so touch players can release before SWING.
function readAim(s, input, move, pointerScale) {
  const pointer = input.pointerAim
  const axis = Math.abs(move.x) > .15 ? clamp(move.x, -1, 1) : 0
  const steering = Math.sign(axis)
  if (Number.isFinite(pointer?.x) && pointer !== s.pointerAim) {
    s.heldAim = clamp(pointer.x * pointerScale, -1, 1)
  } else if (input.guardHeld && axis) {
    s.heldAim = axis
  } else if ((axis && steering !== s.steering) || (!pointer && s.pointerAim) || (input.guardHeld && !s.player.set)) {
    s.heldAim = null
  }
  s.aim = s.heldAim ?? axis
  s.pointerAim = pointer ?? null
  s.steering = steering
  s.player.set = !!input.guardHeld
}

// A short push off each foot smooths reversals. SET makes an immediate stop
// so players can choose a line with the same stick they use to get there.
function footwork(p, move, h) {
  const vx = clamp(move.x || 0, -1, 1) * 4.8, vz = clamp(move.z || 0, -1, 1) * 4.8
  p.vx = p.set ? 0 : p.vx + clamp(vx - p.vx, -64 * h, 64 * h)
  p.vz = p.set ? 0 : p.vz + clamp(vz - p.vz, -64 * h, 64 * h)
  p.x = clamp(p.x + p.vx * h, -4.1, 4.1)
  p.z = clamp(p.z + p.vz * h, 2.8, 9.5)
  if (Math.abs(p.x) === 4.1) p.vx = 0
  if (p.z === 2.8 || p.z === 9.5) p.vz = 0
}

export function stepTennis(s, dt, input = {}, pointerScale = 1) {
  if (!Number.isFinite(dt) || dt <= 0 || s.phase === 'done') return s
  s.events = []
  const move = input.move || { x: 0, z: 0 }
  readAim(s, input, move, pointerScale)
  if (input.primaryPressed || input.secondaryPressed) swingTennis(s, { aim: s.aim, lob: !!input.secondaryPressed })
  for (let remaining = Math.min(dt, .1); remaining > .00001 && s.phase !== 'done';) {
    const h = Math.min(1 / 120, remaining)
    remaining -= h
    s.time += h
    s.cooldown = Math.max(0, s.cooldown - h)
    footwork(s.player, move, h)
    if (s.phase === 'point') {
      // Walk back from a volley during the break between points.
      const o = s.opponent
      o.vz = -Math.min(3.2, (o.z + 8) / h)
      o.z += o.vz * h
      s.pointTimer -= h
      if (s.pointTimer <= 0) {
        s.phase = 'serve'
        s.player.z = 8.2
        o.z = -8
        o.vz = 0
        s.status = s.server === 'player' ? 'Your serve · Space or SWING' : 'Opponent serves shortly'
        s.pointTimer = 1.1
      }
      continue
    }
    if (s.phase === 'serve') {
      if (s.server === 'opponent') {
        s.pointTimer -= h
        if (s.pointTimer <= 0) {
          launch(s, 'opponent', { x: (random(s) - .5) * 1.1 * 3.4, z: 5.75, flight: 1.22 }, { serve: true, shot: 'serve' })
          s.opponent.rushing = s.rival === 'mateo'
          s.status = s.opponent.rushing ? 'Serve and volley · try a lob' : 'Line up with the bounce'
        }
      }
      continue
    }
    if (!s.ball) continue
    fly(s, s.ball, h)
    if (!s.ball) continue
    if (s.pending) {
      // A press just before the clean window waits for it, then takes what is there.
      const reach = tennisReach(s), b = s.ball
      const lastChance = s.time + h > s.pending.until || b.z + b.vz * h >= s.player.z - .08 ||
        Math.abs(b.x + b.vx * h - s.player.x) > 1.25
      if (reach === 'drive' || reach === 'late' || (reach && lastChance)) swingTennis(s, s.pending)
      else if (s.time > s.pending.until) s.pending = null
    }
    const o = s.opponent, b = s.ball, previousX = o.x, previousZ = o.z
    if (o.rushing) {
      const chasingLob = b.lastHit === 'player' && b.shot === 'lob'
      const depth = chasingLob ? -8 : -3.7
      const stride = (chasingLob ? 1.45 : 3.2) * h
      o.z += clamp(depth - o.z, -stride, stride)
    }
    o.vz = (o.z - previousZ) / h
    if (o.plant > 0) o.plant = Math.max(0, o.plant - h)
    else {
      o.drag = Math.max(0, o.drag - h)
      const target = b.lastHit === 'player' ? clamp(b.x + b.vx * Math.max(0, (o.z - b.z) / b.vz), -3.9, 3.9) : o.cover
      // Give a sustained rally a finish. As the regular tires there is time
      // to take a corner. A ball straight up the middle still comes back.
      const legs = s.rung ? clamp(1 - (s.rally - 4) * .07, .56, 1) : 1
      const speed = o.drag > 0 ? DRAG_SPEED : TENNIS_RIVALS[s.rung].speed * legs
      o.x += clamp(target - o.x, -speed * h, speed * h)
    }
    o.vx = (o.x - previousX) / h
    const canVolley = o.rushing && !b.serve && o.z > -5.5
    if (b.lastHit === 'player' && (b.bounces > 0 || canVolley) && Math.abs(b.z - o.z) < 1.2 &&
        Math.abs(b.x - o.x) < 1.05 && b.y > .55 && b.y < 2.7 && s.cooldown <= 0) {
      s.rally++
      s.bestRally = Math.max(s.bestRally, s.rally)
      const reply = partnerShot(s)
      launch(s, 'opponent', reply.target, { shot: reply.shot })
    }
  }
  return s
}
