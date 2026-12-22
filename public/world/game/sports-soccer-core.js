/** Compact 2v2 pickup: possession, open-space support and continuous ball physics. */
const STEP = 1 / 120
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const toward = (a, b) => { const d = distance(a, b); return d > .001 ? { x: (b.x - a.x) / d, z: (b.z - a.z) / d } : { x: 0, z: 0 } }
export const SOCCER_FIELD = { halfWidth: 8, halfLength: 12, goalHalfWidth: 2.4, goalHeight: 2.2, radius: .18, postRadius: .06 }
const field = SOCCER_FIELD
// Mateo drops into goal when you carry the ball into the box. He sizes you up,
// leans the way you are looking, then dives: a committed keeper cannot get back.
export const KEEPER = { index: 3, zone: -4, range: 7.5, read: .45, lean: .22, dive: .45, down: .6, reach: .85, diveReach: 1.05, react: .15, speed: 3.6, diveSpeed: 6.5 }
const GOAL = { x: 0, z: -12 }
const FIRST_TOUCH = .35
const SNATCH = { wide: .45, straight: .33 }

export function createSoccerMatch({ mode = 'match', duration = 90, target = 3, seed = 27183 } = {}) {
  const s = { mode, phase: 'kickoff', remaining: duration, target, reset: .8, clock: 0, accumulator: 0, pendingPass: false, pendingShot: false, score: [0, 0], completedPasses: 0, shots: 0, tackles: 0, bestChain: 0, chain: 0, lastPasser: null, receiver: null, receiverLock: 0, events: [], status: 'Your ball. Find a passing lane.', actors: [
    { id: 'player', team: 0, x: -2.6, z: 5.4, yaw: Math.PI, cooldown: 0, heldFor: 0, speed: 0 },
    { id: 'nico', team: 0, x: 3.4, z: 2.5, yaw: Math.PI, cooldown: 0, heldFor: 0, speed: 0 },
    { id: 'imani', team: 1, x: -2.4, z: -3, yaw: 0, cooldown: 0, heldFor: 0, speed: 0 },
    { id: 'mateo', team: 1, x: 2.8, z: -7, yaw: 0, cooldown: 0, heldFor: 0, speed: 0 },
  ], ball: { x: -2.6, y: .18, z: 4.7, vx: 0, vy: 0, vz: 0, owner: 0, lastTeam: 0, freeTime: 0 } }
  // Switch the opening flank on a rematch. Nico's wider runs open a new
  // passing lane, with the same speed, reach and first touch on both sides.
  s.seed = seed >>> 0
  s.flank = s.seed % 2 ? 1 : -1
  s.spread = (s.seed >>> 16) / 65536
  s.actors[1].x += s.spread
  for (const actor of s.actors) Object.assign(actor, { x: actor.x * s.flank, vx: 0, vz: 0, stride: 0, protect: 0 })
  s.ball.x = s.actors[0].x
  s.buffer = 0
  s.aim = 0
  s.readAim = 0
  // A tap while your pass is on its way to Nico asks for it straight back.
  s.oneTwo = 0
  s.oneTwos = 0
  s.saves = 0
  s.fakes = 0
  s.hustle = 0
  s.redShots = 0
  s.keeper = { phase: 'out', side: 0, timer: 0, reading: 0, react: 0 }
  return s
}

// Lead the runner by the first touch. Give the human the same target preview
// as the AI, including the cutback when Nico is running toward the byline.
export function passTarget(s, actorIndex = 0) {
  const actor = s.actors[actorIndex], mate = s.actors[actorIndex ^ 1]
  const lead = clamp((distance(actor, mate) - .65) / 14, 0, .55)
  return { x: clamp(mate.x + mate.vx * lead, -7.5, 7.5), z: clamp(mate.z + mate.vz * lead, -11.4, 11.4) }
}

export function laneClearance(s, index, target) {
  const p = s.actors[index], dx = target.x - p.x, dz = target.z - p.z
  let gap = Infinity
  for (const defender of s.actors) {
    if (defender.team === p.team) continue
    const x = defender.x - p.x, z = defender.z - p.z
    if (x * dx + z * dz < 0) continue
    const t = clamp((x * dx + z * dz) / (dx * dx + dz * dz || 1), 0, 1)
    gap = Math.min(gap, Math.hypot(x - dx * t, z - dz * t))
  }
  return gap
}

function kick(s, actorIndex, target, { shot = false } = {}) {
  const actor = s.actors[actorIndex], b = s.ball
  if (b.owner !== actorIndex || actor.cooldown > 0) return false
  const dir = toward(actor, target), length = distance(actor, target), speed = shot ? 17 : clamp(length * 2.3, 9, 16)
  if (length < .01) return false
  const offset = Math.min(.58, length * .45)
  b.owner = null; b.x = actor.x + dir.x * offset; b.z = actor.z + dir.z * offset; b.y = .19
  b.vx = dir.x * speed; b.vz = dir.z * speed; b.vy = shot ? 2.1 : .35; b.lastTeam = actor.team; b.freeTime = 0; b.shot = shot
  if (shot && actor.team === 0) b.past = ['lean', 'dive', 'down'].includes(s.keeper.phase) && Math.sign(target.x) === -s.keeper.side
  actor.cooldown = shot ? .65 : .5; actor.heldFor = 0
  s.lastPasser = shot ? null : actorIndex
  s.receiver = shot ? null : s.actors.findIndex((p, i) => i !== actorIndex && p.team === actor.team)
  s.receiverLock = shot ? 0 : clamp(length / speed + .2, .5, 1.5)
  s.destination = shot ? null : target
  s.kicker = actorIndex
  s.events.push(shot ? 'shot' : 'pass')
  if (actorIndex === 0 && shot) s.shots++
  s.status = shot ? 'Shot away — follow it in.' : actor.team === 0 ? 'Pass into space. Keep moving for the return.' : 'They are moving it. Close the lane.'
  return true
}

export function passSoccer(s, actorIndex = 0) {
  const actor = s.actors[actorIndex]
  if (!actor) return false
  return kick(s, actorIndex, passTarget(s, actorIndex))
}

export function shootSoccer(s, actorIndex = 0, aim = 0) {
  const actor = s.actors[actorIndex]
  if (!actor) return false
  // Beginner assistance aims inside the posts. Position still controls the angle,
  // defenders intercept the physical ball, and long shots lose height/speed.
  return kick(s, actorIndex, { x: clamp(aim, -1, 1) * 1.9, z: actor.team === 0 ? -12 : 12 }, { shot: true })
}

function claim(s, index) {
  const b = s.ball, actor = s.actors[index]
  if (s.lastPasser !== null && s.lastPasser !== index && s.actors[s.lastPasser].team === actor.team) {
    // A completed pass earns a first touch: a beat before anyone can take it off you.
    actor.protect = FIRST_TOUCH
    if (actor.team === 0) { s.completedPasses++; s.chain++; s.bestChain = Math.max(s.bestChain, s.chain); s.events.push('received') }
  } else if (b.lastTeam !== actor.team) s.chain = 0
  b.owner = index; b.vx = b.vz = b.vy = 0; b.lastTeam = actor.team; actor.heldFor = 0; b.shot = false; b.past = false
  s.lastPasser = null; s.receiver = null; s.receiverLock = 0; s.destination = null
  s.status = index === 0 ? 'Your ball · PASS to Nico or SHOOT toward goal.' : actor.team === 0 ? 'Nico has it. Move beyond the defender.' : 'Win space, then challenge with Space / PRESS.'
  if (actor.team !== 0) s.oneTwo = 0
  if (index === 1 && s.oneTwo > 0) {
    // First time, into the space ahead of your run rather than to your feet,
    // through whichever lane the defender pressing Nico has left open.
    s.oneTwo = 0
    const target = oneTwoTarget(s)
    if (kick(s, 1, target)) { s.oneTwos++; s.events.push('one-two'); s.status = 'Give-and-go · run onto it.' }
  }
}

export function oneTwoTarget(s) {
  const p = s.actors[0], nico = s.actors[1]
  let best = null
  for (const lead of [.35, .55, .75, .95]) for (const ahead of [.6, 1.4, 2.2]) {
    const target = { x: clamp(p.x + p.vx * lead, -6.8, 6.8), z: clamp(p.z + p.vz * lead - ahead, -10.8, 10.8) }
    const travel = distance(nico, target) / clamp(distance(nico, target) * 2.3, 9, 16)
    // The ball has to arrive about when you do.
    const meet = Math.abs(travel - lead) < .45
    // Space: how far the nearest defender would still be when the ball arrives.
    const space = Math.min(...s.actors.filter(a => a.team === 1).map(a => distance(a, target) - 4.3 * travel))
    const score = Math.min(1.6, laneClearance(s, 1, target)) + clamp(space, -1, 2) * .6 + (meet ? .4 : 0) + ahead * .05
    if (!best || score > best.score) best = { target, score }
  }
  return best.target
}

export function keeperActive(s) {
  const b = s.ball
  if (s.phase !== 'play') return false
  if (b.owner !== null) return s.actors[b.owner].team === 0 && s.actors[b.owner].z < KEEPER.zone
  return b.lastTeam === 0 && b.z < KEEPER.zone + 1
}

// The keeper's whole read: where he stands, what he has committed to, and the
// half of the goal he can no longer reach.
export function keeperRead(s) {
  const k = s.keeper, committed = ['lean', 'dive', 'down'].includes(k.phase)
  return { active: k.phase !== 'out', phase: k.phase, side: k.side, reading: k.phase === 'set' ? clamp(k.reading / KEEPER.read, 0, 1) : committed ? 1 : 0, open: committed ? -k.side : 0 }
}

function keep(s, dt) {
  const k = s.keeper, g = s.actors[KEEPER.index], b = s.ball
  if (k.phase === 'out') Object.assign(k, { phase: 'set', side: 0, timer: 0, reading: 0, react: 0 })
  k.timer = Math.max(0, k.timer - dt)
  if (k.phase === 'lean' && !k.timer) { k.phase = 'dive'; k.timer = KEEPER.dive; s.events.push('dive') }
  else if (k.phase === 'dive' && !k.timer) { k.phase = 'down'; k.timer = KEEPER.down }
  else if (k.phase === 'down' && !k.timer) Object.assign(k, { phase: 'set', side: 0, reading: 0 })
  const still = () => { g.vx = g.vz = 0; g.speed = 0 }
  if (k.phase === 'dive') { moveActor(g, { x: k.side * 2.3, z: g.z }, KEEPER.diveSpeed, dt); return }
  if (k.phase === 'lean' || k.phase === 'down') { still(); return }
  if (b.owner === null && b.shot && b.lastTeam === 0 && b.vz < 0) {
    // A shot he has not committed to: a short reaction, then a shuffle across.
    k.react += dt
    if (k.react >= KEEPER.react) {
      const t = Math.max(0, (g.z - b.z) / b.vz)
      moveActor(g, { x: clamp(b.x + b.vx * t, -2.3, 2.3), z: g.z }, KEEPER.speed, dt)
    } else still()
    return
  }
  k.react = 0
  const dx = b.x - GOAL.x, dz = b.z - GOAL.z, d = Math.hypot(dx, dz) || 1, step = Math.min(1.5, d * .2)
  moveActor(g, { x: clamp(GOAL.x + dx / d * step, -2.1, 2.1), z: GOAL.z + .4 + dz / d * step }, 4.2, dt)
  const carrier = b.owner === null ? null : s.actors[b.owner]
  if (carrier && distance(carrier, GOAL) < KEEPER.range) {
    // He reads where you are looking; anyone else, the near post.
    const look = b.owner === 0 && Math.abs(s.readAim) > .3 ? Math.sign(s.readAim) : Math.sign(carrier.x) || 1
    if (look !== k.side) { k.side = look; k.reading = Math.min(k.reading, KEEPER.read * .5) }
    k.reading += dt
    if (k.reading >= KEEPER.read) { k.phase = 'lean'; k.timer = KEEPER.lean; s.events.push('keeper-commit'); if (b.owner === 0) s.status = 'Mateo bit · shoot the other side.' }
  } else k.reading = Math.max(0, k.reading - dt)
}

function resetAfterGoal(s, scoringTeam) {
  s.score[scoringTeam]++; s.events.push('goal'); s.status = scoringTeam === 0 ? 'Nice finish. Their kickoff.' : 'Reset. Your kickoff.'
  s.chain = 0; s.lastPasser = null; s.receiver = null; s.receiverLock = 0; s.destination = null; s.buffer = 0; s.oneTwo = 0
  Object.assign(s.keeper, { phase: 'out', side: 0, timer: 0, reading: 0, react: 0 })
  if (s.mode === 'match' && s.score[scoringTeam] >= s.target) { s.phase = 'done'; return }
  s.phase = 'kickoff'; s.reset = 1.8
  const restart = s.score[0] + s.score[1]
  const flank = s.flank * (restart % 2 ? -1 : 1)
  for (const [i, p] of s.actors.entries()) {
    const attacking = p.team !== scoringTeam, side = p.team === 0 ? 1 : -1
    const x = i % 2 ? 2.8 + (restart % 3) * .35 : -2.4
    const z = i % 2 ? attacking ? 1.8 : 7 : 4.2
    Object.assign(p, { x: x * flank, z: side * z, cooldown: 0, heldFor: 0, speed: 0, vx: 0, vz: 0, stride: 0, protect: 0, yaw: p.team === 0 ? Math.PI : 0 })
  }
  s.ball.owner = scoringTeam === 0 ? 2 : 0
  s.ball.lastTeam = s.actors[s.ball.owner].team
  s.ball.vx = s.ball.vz = s.ball.vy = 0
  s.ball.x = s.actors[s.ball.owner].x; s.ball.z = s.actors[s.ball.owner].z + (s.ball.lastTeam ? .5 : -.5); s.ball.y = .18
}

function moveActor(p, target, speed, dt) {
  const dir = toward(p, target), desired = Math.min(speed, distance(p, target) * 14)
  const blend = 1 - Math.exp(-(desired ? 21 : 32) * dt)
  const x = p.x, z = p.z
  p.x = clamp(x + (p.vx + (dir.x * desired - p.vx) * blend) * dt, -7.6, 7.6)
  p.z = clamp(z + (p.vz + (dir.z * desired - p.vz) * blend) * dt, -11.5, 11.5)
  p.vx = (p.x - x) / dt; p.vz = (p.z - z) / dt
  p.speed = Math.hypot(p.vx, p.vz)
  p.stride += p.speed * dt * 3.8
  if (p.speed > .1) p.yaw = Math.atan2(p.vx, p.vz)
}

// Nobody scores every time. Hurry red and the shot is snatched: wide off the
// boards or straight at Nico. Leave them alone and they pick the corner.
function finish(s, index, side, pressure) {
  if (s.actors[index].team === 0 || !(s.hustle > 0)) { shootSoccer(s, index, side * .87); return }
  const roll = (Math.imul((s.seed ^ Math.imul(++s.redShots, 0x9e3779b1)) >>> 0, 0x85ebca6b) >>> 8) / 16777216
  const hurried = pressure < 2.6 ? 1 : .6
  if (roll < SNATCH.wide * hurried) kick(s, index, { x: side * 3, z: 12 }, { shot: true })
  else if (roll < (SNATCH.wide + SNATCH.straight) * hurried) shootSoccer(s, index, side * .2)
  else shootSoccer(s, index, side * .87)
}

// Nico gets back while you press, the way Mateo does at the other end. Stand
// still and he stays up the pitch: he covers for you, not instead of you. He goes
// across for a shot; struck early and into the corner, he will not reach it.
function cover(s, p, dt) {
  const b = s.ball
  if (b.owner === null && b.shot && b.vz > 0 && b.z < p.z) {
    const t = (p.z - b.z) / b.vz
    moveActor(p, { x: clamp(b.x + b.vx * t, -2.4, 2.4), z: p.z }, b.freeTime < .1 ? 1 : 4.6, dt)
  } else moveActor(p, { x: clamp(b.x * .24, -1.1, 1.1), z: clamp(b.z + 4, 7.4, 10.3) }, 4.5, dt)
}

function ai(s, index, dt) {
  const inGoal = keeperActive(s)
  if (index === KEEPER.index) {
    if (inGoal) { keep(s, dt); return }
    s.keeper.phase = 'out'
  }
  const p = s.actors[index], b = s.ball, direction = p.team === 0 ? -1 : 1
  if (index === 1 && s.hustle > 0 && b.lastTeam === 1 && b.z > -2.5 && b.z < p.z + 6 && (b.shot || distance(p, b) > 1.6)) { cover(s, p, dt); return }
  const mateIndex = s.actors.findIndex((o, i) => i !== index && o.team === p.team), mate = s.actors[mateIndex]
  const foes = s.actors.filter(o => o.team !== p.team)
  if (b.owner === index) {
    p.heldFor += dt
    const distanceToGoal = Math.abs(direction * 12 - p.z), pressure = Math.min(...foes.map(o => distance(o, p)))
    // Chase red down and they rush their feet: an extra beat before the shot, time for you to get a foot in.
    if (p.heldFor > (p.team && s.hustle > 0 ? 1.15 : .8) && distanceToGoal < 8 && !p.cooldown) {
      const left = laneClearance(s, index, { x: -1.65, z: direction * 12 })
      const right = laneClearance(s, index, { x: 1.65, z: direction * 12 })
      if (Math.max(left, right) > .9 || p.heldFor > (p.team && s.hustle > 0 ? 1.7 : 1.35)) { finish(s, index, left > right ? -1 : 1, pressure); return }
    }
    if (p.heldFor > .85 && !p.cooldown && distance(mate, p) > 3.2 && (pressure < 2.5 || p.team === 0 && mate.z < p.z + 2)
      && laneClearance(s, index, passTarget(s, index)) > .85) { passSoccer(s, index); return }
    const away = foes.reduce((sum, foe) => { const d = Math.max(1, distance(p, foe)); return sum + (p.x - foe.x) / (d * d) }, 0)
    moveActor(p, { x: clamp(p.x * .83 + away * 2, -5.8, 5.8), z: direction * 10 }, 3.5, dt)
  } else if (b.owner !== null && s.actors[b.owner].team === p.team) {
    const owner = s.actors[b.owner]
    const side = owner.x < 0 ? 1 : -1
    // An actual passing lane ahead of the carrier, not a second ball chaser.
    const width = index === 1 ? 4.5 + s.spread : 4.5
    moveActor(p, { x: side * width, z: clamp(owner.z + direction * 4.4, -9, 9) }, 3.9, dt)
  } else if (b.owner === null) {
    const lead = Math.min(.32, distance(p, b) / 18)
    const intercept = { x: b.x + b.vx * lead, z: b.z + b.vz * lead }
    if (s.receiver === index && s.receiverLock > 0) moveActor(p, s.destination, 4.3, dt)
    else if ((inGoal && p.team === 1) || distance(p, intercept) < distance(mate, intercept)) moveActor(p, intercept, 4.3, dt)
    else moveActor(p, { x: -b.x * .5, z: clamp(b.z - direction * 3, -9.8, 9.8) }, 3.4, dt)
  } else {
    const owner = s.actors[b.owner]
    const pressing = inGoal || distance(p, owner) < distance(mate, owner)
    if (pressing && p.cooldown <= .45) moveActor(p, owner, 3.65, dt)
    else moveActor(p, { x: clamp(owner.x * .4, -3, 3), z: clamp(owner.z - direction * 3.6, -10.1, 10.1) }, 3.7, dt)
    if (distance(p, owner) < .94 && distance(p, b) < 1.11 && p.cooldown <= 0 && owner.cooldown <= 0 && !(owner.protect > 0)) {
      p.cooldown = .25; owner.cooldown = 1.05
      claim(s, index); s.events.push('tackle')
    }
  }
}

// A ball glancing off the upright keeps its tangential momentum. Resolve this
// before the goal test so a clipped post can still deflect a shot into goal.
function goalFrame(s) {
  const b = s.ball
  const end = Math.sign(b.z), dz = b.z - end * 12.1
  const reach = field.radius + field.postRadius
  if (Math.abs(dz) > reach) return
  const dx = b.x - (b.x < 0 ? -field.goalHalfWidth : field.goalHalfWidth)
  const overhang = b.x - clamp(b.x, -field.goalHalfWidth, field.goalHalfWidth)
  const dy = b.y - field.goalHeight
  for (const [x, y] of [[dx, Math.max(0, dy)], [overhang, dy]]) {
    const d = Math.hypot(x, y, dz)
    if (d >= reach || !d) continue
    const normal = (b.vx * x + b.vy * y + b.vz * dz) / d
    if (normal >= 0) continue
    const impulse = -1.72 * normal / d
    b.vx += x * impulse; b.vy += y * impulse; b.vz += dz * impulse
    b.x += x * (reach / d - 1); b.y += y * (reach / d - 1); b.z += dz * (reach / d - 1)
    s.events.push('board')
    break
  }
}

function frame(s, dt, input) {
  s.clock += dt; s.receiverLock = Math.max(0, s.receiverLock - dt)
  for (const p of s.actors) { p.cooldown = Math.max(0, p.cooldown - dt); p.protect = Math.max(0, (p.protect || 0) - dt) }
  if (s.phase === 'kickoff') { s.reset -= dt; if (s.reset <= 0) s.phase = 'play'; return }
  if (s.mode === 'match') { s.remaining = Math.max(0, s.remaining - dt); if (s.remaining === 0) { s.phase = 'done'; s.status = s.score[0] === s.score[1] ? 'All square. Good run.' : 'Full time. Good game.'; return } }
  s.oneTwo = Math.max(0, s.oneTwo - dt)
  const p = s.actors[0], move = input.move || { x: 0, z: 0 }, length = Math.max(1, Math.hypot(move.x || 0, move.z || 0))
  s.hustle = s.mode === 'watch' ? 0 : p.speed > 1.5 ? 1.5 : Math.max(0, s.hustle - dt)
  s.readAim = Number.isFinite(input.pointerAim?.x) ? input.pointerAim.x : Number.isFinite(move.x) ? move.x : 0
  if (s.mode === 'watch') ai(s, 0, dt)
  else {
    const magnitude = Math.min(1, Math.hypot(move.x || 0, move.z || 0))
    moveActor(p, { x: p.x + (move.x || 0) / length, z: p.z + (move.z || 0) / length }, (input.guardHeld ? 5.4 : 4.5) * magnitude, dt)
    if (s.pendingShot || s.pendingPass) {
      s.buffer = .18
      s.action = s.pendingShot ? 'shoot' : s.ball.owner === 1 ? 'call' : s.ball.owner >= 2 ? 'press'
        : s.ball.owner === null && s.receiver === 1 && s.lastPasser === 0 ? 'go' : 'pass'
    }
    if (s.buffer > 0) {
      s.buffer -= dt
      if (s.action === 'shoot' && shootSoccer(s, 0, s.aim)) s.buffer = 0
      if (s.action === 'pass' && passSoccer(s)) s.buffer = 0
      if (s.action === 'press' && s.ball.owner >= 2 && distance(p, s.actors[s.ball.owner]) < 1.6 && p.cooldown <= 0 && !(s.actors[s.ball.owner].protect > 0)) {
        s.actors[s.ball.owner].cooldown = .7; claim(s, 0); p.cooldown = .2; s.tackles++; s.events.push('tackle'); s.buffer = 0
      }
      if (s.action === 'call' && passSoccer(s, 1)) { s.status = 'Called for it — meet the pass.'; s.buffer = 0 }
      if (s.action === 'go') { s.oneTwo = 2.2; s.buffer = 0; s.events.push('call'); s.status = 'Nico plays it first time · keep running.' }
    }
  }
  s.pendingPass = s.pendingShot = false
  for (let i = 1; i < 4; i++) ai(s, i, dt)
  for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) {
    const a = s.actors[i], b = s.actors[j], d = distance(a, b)
    if (d < .8 && d > .001) { const k = (.8 - d) / d * .5, x = (a.x - b.x) * k, z = (a.z - b.z) * k; a.x = clamp(a.x + x, -7.6, 7.6); a.z = clamp(a.z + z, -11.5, 11.5); b.x = clamp(b.x - x, -7.6, 7.6); b.z = clamp(b.z - z, -11.5, 11.5) }
  }
  const b = s.ball
  if (b.owner !== null) {
    const owner = s.actors[b.owner], motion = Math.min(1, owner.speed / 4)
    const touch = .51 + .12 * motion * Math.sin(owner.stride)
    const blend = 1 - Math.exp(-23 * dt)
    b.x += (clamp(owner.x + Math.sin(owner.yaw) * touch, -7.8, 7.8) - b.x) * blend
    b.z += (clamp(owner.z + Math.cos(owner.yaw) * touch, -11.8, 11.8) - b.z) * blend
    b.y = field.radius + Math.abs(Math.sin(owner.stride)) * motion * .04
    return
  }
  b.freeTime += dt; b.x += b.vx * dt; b.z += b.vz * dt; b.y += b.vy * dt; b.vy -= 9.8 * dt
  if (b.y < .18) { b.y = .18; b.vy = Math.abs(b.vy) > .5 ? -b.vy * .32 : 0 }
  const friction = Math.exp(-(b.y < .2 ? .62 : .06) * dt); b.vx *= friction; b.vz *= friction
  goalFrame(s)
  if (s.keeper.phase !== 'out' && s.keeper.phase !== 'down' && b.shot && b.lastTeam === 0) {
    const g = s.actors[KEEPER.index], reach = s.keeper.phase === 'dive' ? KEEPER.diveReach : KEEPER.reach
    if (Math.hypot(b.x - g.x, b.z - g.z) < reach && b.y < 1.9) {
      claim(s, KEEPER.index); s.saves++; s.events.push('save'); s.status = 'Saved · he read it. Show him one side, shoot the other.'
      Object.assign(s.keeper, { phase: 'set', side: 0, reading: 0, timer: 0 })
      return
    }
  }
  if (Math.abs(b.z) >= 12) {
    if (Math.abs(b.x) < SOCCER_FIELD.goalHalfWidth && b.y < SOCCER_FIELD.goalHeight) { if (b.z < 0 && b.past) s.fakes++; resetAfterGoal(s, b.z < 0 ? 0 : 1); return }
    b.z = Math.sign(b.z) * 11.98; b.vz *= -.55; s.events.push('board')
  }
  if (Math.abs(b.x) >= field.halfWidth - field.radius) { b.x = Math.sign(b.x) * (field.halfWidth - field.radius); b.vx = -Math.sign(b.x) * Math.abs(b.vx) * .62; s.events.push('board') }
  if (s.events.at(-1) === 'board') s.receiverLock = 0
  if (b.y < 1.05) {
    const candidates = s.actors.map((actor, index) => ({ actor, index, d: distance(actor, b) })).filter(({ actor, index, d }) => d < .8 && actor.cooldown <= 0 && !(index === s.lastPasser && s.receiverLock > 0)).sort((a, c) => a.d - c.d)
    if (candidates.length) claim(s, candidates[0].index)
  }
}

export function stepSoccer(s, dt, input = {}) {
  if (!Number.isFinite(dt) || dt <= 0 || s.phase === 'done') return
  s.events = []
  if (input.secondaryPressed) s.aim = input.pointerAim?.x ?? input.move?.x ?? 0
  s.pendingPass ||= !!input.primaryPressed; s.pendingShot ||= !!input.secondaryPressed
  s.accumulator += Math.min(.1, dt)
  while (s.accumulator + 1e-10 >= STEP && s.phase !== 'done') { frame(s, STEP, input); s.accumulator -= STEP }
}
