/**
 * Friendly scored sparring. Timing, reach and stamina; no damage or injury model.
 *
 * Defence earns the openings: read the glove, guard it on time, slip it or step
 * away. An opening is where combinations live. Press the next punch as the last
 * one lands and it flows; press early and you have rushed it.
 */
const clamp = (n, a, b) => Math.max(a, Math.min(b, n))
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const timingWindow = .34
// The first two exchanges forgive an early guard, while the cue stays the same.
const forgivingWindow = .55
// Once the gloves light up they have picked their line and stop following you.
const commitAt = punch => punch.heavy ? timingWindow + .1 : timingWindow
const counterReach = 1.23
const jabReach = 1.25
/** How long after a clean punch the next one still flows. */
const chainWindow = .36

/**
 * What comes at you. `wind` is the wind-up, `opening` how long a good answer
 * leaves them open, `answer` the defence the cue calls for.
 *  - a hook swings round a sidestep, so guard it or step back;
 *  - a haymaker goes through any guard, so slip it: nothing leaves them wider;
 *  - a feint never arrives, and an early guard is what it was fishing for.
 */
export const PUNCHES = {
  jab: { wind: .72, answer: 'guard', opening: 0 },
  // The body shot leaves them slowest to recover: the longest counter window.
  body: { wind: .9, answer: 'guard', opening: 1.1 },
  hook: { wind: .88, answer: 'guard', opening: 1, wide: true },
  quick: { wind: .4, answer: 'guard', opening: 0 },
  big: { wind: 1.12, answer: 'slip', opening: 1.55, heavy: true, points: 2 },
  feint: { wind: .52, answer: 'wait', opening: 0 },
}

/** Yours. A cross thrown into an opening is a counter: two points. */
const MINE = {
  jab: { impact: .17, flow: .12, cost: 22, cooldown: .72, range: jabReach },
  counter: { impact: .24, flow: .16, cost: 26, cooldown: .86, range: counterReach },
  body: { impact: .2, flow: .14, cost: 24, cooldown: .8, range: 1.2 },
}

/** Combinations, by the punches in them: j jab, b body, c cross. All need an opening. */
export const COMBOS = [
  { id: 'one-two', keys: 'jc', name: 'ONE-TWO', bonus: 1 },
  { id: 'local-express', keys: 'jjc', name: 'LOCAL, LOCAL, EXPRESS', bonus: 2 },
  { id: 'brooklyn-bridge', keys: 'jbc', name: 'BROOKLYN BRIDGE', bonus: 2 },
  { id: 'basement-party', keys: 'bbc', name: 'BASEMENT PARTY', bonus: 2 },
  { id: 'fire-escape', keys: 'bjc', name: 'FIRE ESCAPE', bonus: 2 },
  { id: 'double-dutch', keys: 'cbc', name: 'DOUBLE DUTCH', bonus: 3 },
]
const letter = { jab: 'j', body: 'b', counter: 'c' }

/**
 * The ladder. Every partner keeps one readable habit, and each asks for
 * something the last one did not. `pattern` is [punch, rest after it].
 */
export const BOXERS = [
  {
    id: 'jules', name: 'Jules', actor: 'park:jules', glove: '#ee8d24', target: 15, duration: 80,
    habit: 'Two jabs, then the body',
    tell: 'Guard as the gloves turn green. Every good guard opens her up.',
    pattern: [['jab', 1.2], ['jab', 1.2], ['body', 1.2]],
    lines: {
      ready: 'Touch gloves. Keep it light.', touch: 'Nice and light. Watch the next wind-up.', body: 'Two jabs, then the body. Count them.',
      won: 'Clean touches and good timing. Your round.', lost: 'Good practice. Keep watching the wind-up.', draw: 'Even round. Good work. Touch gloves.',
    },
  },
  {
    id: 'nico', name: 'Nico', actor: 'park:nico', glove: '#d6365a', target: 18, duration: 90,
    habit: 'Hands high, waits for you, then hooks',
    tell: 'Punch his guard and he hooks right back. Go to the body and his hands drop.',
    shell: true, pattern: [['hook', 1.7], ['jab', .5], ['hook', 1.9]],
    lines: {
      ready: 'I’m in no hurry. You start.', touch: 'You knocked. I answered.', body: 'Low road. Both ways.',
      won: 'You found the basement door. Good round.', lost: 'Nobody’s home up top. Try downstairs.', draw: 'Even. I’ll take the elevator, you take the stairs.',
    },
  },
  {
    id: 'imani', name: 'Imani', actor: 'park:imani', glove: '#7a4be0', target: 20, duration: 90,
    habit: 'Three in a row, then she needs air',
    tell: 'Guard each one of the three. When she’s puffing, that’s your turn.',
    speed: 1.55, pattern: [['jab', .1], ['quick', .1], ['quick', 2.1], ['jab', .1], ['quick', .1], ['hook', 2.3]],
    lines: {
      ready: 'Hope you ate breakfast.', touch: 'Keep up, keep up!', body: 'That one was for standing still.',
      won: 'Okay. Okay. You let me tire myself out.', lost: 'That’s cardio, baby.', draw: 'Even? I need water.',
    },
  },
  {
    id: 'mateo', name: 'Mateo', actor: 'park:mateo', glove: '#1e9e8a', target: 18, duration: 90,
    habit: 'Fakes, then the big one',
    tell: 'No guard stops the big one. Slip sideways when the gloves turn blue. Don’t bite on the fake.',
    reach: 1.36, speed: 1.05, pattern: [['big', 1.7], ['feint', .15], ['jab', 1.3], ['feint', .15], ['big', 1.8]],
    lines: {
      ready: 'I’m a goalkeeper. My hands are enormous.', touch: 'You bit. They always bite.', body: 'Low shot. Good save, me.',
      won: 'Sent me the wrong way. Respect.', lost: 'Read you like a penalty.', draw: 'Even. Extra time?',
    },
  },
  {
    id: 'rosa', name: 'Coach Rosa', actor: 'park:rosa', glove: '#c9a227', target: 25, duration: 100,
    habit: 'Everything, and she remembers what you miss',
    tell: 'She keeps count of what gets through. That’s what comes next.',
    speed: 1.45, reach: 1.3, scholar: true, wind: .84,
    pattern: [['jab', .7], ['body', 1.2], ['hook', 1.4], ['feint', .15], ['quick', 1], ['big', 1.7], ['jab', .1], ['quick', 1.6]],
    lines: {
      ready: 'Thirty-one years at this rail. Show me something.', touch: 'I’ll be sending that one again.', body: 'Breathe out. Now watch my elbow.',
      won: 'Well. The club has somebody new to talk about.', lost: 'You know which one kept landing. So do I.', draw: 'Even with me. Go tell somebody.',
    },
  },
]
export const boxerAt = rung => BOXERS[clamp(Math.trunc(rung) || 0, 0, BOXERS.length - 1)]

/** The punch on its way next, for the strip on screen, the coach and the watch demo. */
export function boxingHabit(model) {
  const { pattern } = model.boxer
  const step = model.turn % pattern.length
  return { step, next: nextPunch(model), forgiving: model.turn < 2 }
}

// Rosa repeats whatever has reached you most, every fourth punch.
function nextPunch(model) {
  const { pattern, scholar } = model.boxer
  if (scholar && model.turn % 4 === 3) {
    const [kind, count] = Object.entries(model.taken).reduce((a, b) => b[1] > a[1] ? b : a, ['', 0])
    if (count > 1) return kind
  }
  return pattern[model.turn % pattern.length][0]
}

export function boxingCue(model) {
  const { player: p, opponent: o } = model
  const live = o.attack && !o.attack.resolved
  const wind = live ? o.attack.impactAt - o.attack.elapsed : Infinity
  const counter = p.counterUntil > model.time
  const close = distance(p, o) <= (counter ? counterReach : jabReach)
  const answer = live ? PUNCHES[o.attack.kind].answer : null
  return {
    wind, close, counter, answer, kind: live ? o.attack.kind : null,
    guardNow: wind <= timingWindow && answer === 'guard',
    slipNow: !!live && wind <= commitAt(PUNCHES[o.attack.kind]) && answer === 'slip',
    // The glove has just landed: the next punch flows from here.
    flow: !!p.attack?.resolved && !p.rushed && p.chainUntil > model.time,
  }
}

const fighter = z => ({
  x: 0, z, yaw: z > 0 ? Math.PI : 0, stamina: 100, guarding: false, guardTime: 0, attack: null, cooldown: 0, recovery: 0,
  counterUntil: 0, openUntil: 0, speed: 0, slipUntil: 0, slipNext: 0, slipSide: 0,
  chain: '', chainUntil: 0, rushed: false, staggerUntil: 0, coverUntil: 0,
})

export function createBoxingMatch({ mode = 'match', rung = 0, duration = 55, target = 9, seed = 27183 } = {}) {
  // Vary the circling angle and the pauses between exchanges. The punches, the
  // guard cue and the counter windows stay readable on every rematch.
  const orbit = (seed >>> 16) / 65536 * Math.PI * 2
  const boxer = boxerAt(rung)
  return {
    mode, boxer, rung: BOXERS.indexOf(boxer), seed: seed >>> 0, orbit, phase: 'ready', phaseTime: 1.4, time: 0, timeLeft: duration, target,
    player: fighter(1.5), opponent: fighter(-1.5), score: { player: 0, opponent: 0 },
    defenses: 0, perfectGuards: 0, counters: 0, slips: 0, turn: 0, clean: 0, taken: {}, combos: [], bestCombo: 0,
    events: [], status: boxer.lines.ready, statusTime: 1.4, winner: null,
  }
}

function say(model, text, seconds = .8) { model.status = text; model.statusTime = seconds }
const quote = (model, key) => `${model.boxer.name}: “${model.boxer.lines[key]}”`

function finish(model) {
  const { player, opponent } = model.score
  model.phase = 'done'
  model.winner = player === opponent ? 'draw' : player > opponent ? 'player' : 'opponent'
  model.player.attack = model.opponent.attack = null
  model.player.guarding = model.opponent.guarding = false
  model.events.push({ type: 'bell' })
}

/** A good answer leaves them open: this long, and long enough to start a combination. */
function open(model, seconds) {
  const p = model.player
  p.counterUntil = Math.max(p.counterUntil, model.time + seconds)
  p.openUntil = p.counterUntil
}

function begin(model, who, kind, flow = false) {
  const p = model[who]
  if (who === 'opponent') {
    const punch = PUNCHES[kind]
    const pace = model.mode === 'practice' ? 1.0 / .72 : model.boxer.wind || 1
    const impactAt = kind === 'body' && model.mode === 'practice' ? 1.0 : punch.wind * pace
    p.attack = { kind, bonus: false, elapsed: 0, impactAt, duration: impactAt + .34, range: (model.boxer.reach || jabReach) + (punch.heavy ? .1 : punch.wide ? .16 : 0), resolved: false, startDistance: distance(model.player, model.opponent) }
    model.events.push({ type: 'telegraph', who, kind })
    return true
  }
  const mine = MINE[kind]
  if (!flow && (p.cooldown > 0 || p.attack || p.guarding)) return false
  const cost = flow ? 9 : mine.cost
  if (p.stamina < cost) { say(model, 'Low stamina · release guard to recover.'); return false }
  p.stamina -= cost
  // Reward the button press inside the window, even if the glove arrives later.
  const bonus = kind === 'counter' && model.time <= p.counterUntil
  const impactAt = flow ? mine.flow : mine.impact
  p.attack = {
    kind, bonus, flow, elapsed: 0, impactAt, duration: impactAt + .29, range: mine.range, resolved: false,
    open: flow || model.time <= p.openUntil || model.opponent.staggerUntil > model.time,
    startDistance: distance(model.player, model.opponent),
  }
  if (bonus) p.counterUntil = 0
  p.cooldown = mine.cooldown
  p.rushed = false
  if (!flow) p.chain = ''
  model.events.push({ type: 'swing', who, kind, flow })
  return true
}

function defended(model, attack, type, extra = {}) {
  const punch = PUNCHES[attack.kind]
  model.defenses++
  // Hold off a whole flurry and they have to stop for breath.
  if (attack.last) { open(model, 1.5); model.events.push({ type: 'tired' }) }
  model.events.push({ type, kind: attack.kind, ...extra })
  return punch
}

function opponentLands(model) {
  const p = model.opponent, other = model.player, attack = p.attack, punch = PUNCHES[attack.kind]
  const close = distance(p, other) <= attack.range
  if (attack.kind === 'feint') {
    model.events.push({ type: 'feint', bit: other.guarding })
    if (other.guarding) say(model, `A fake · ${model.boxer.name} wanted that guard up.`)
    return
  }
  // They commit to a line once the gloves start moving. A well-timed sidestep
  // earns the same opening as moving out of reach, unless the punch swings wide.
  const across = Math.abs((other.x - p.x) * Math.cos(p.yaw) - (other.z - p.z) * Math.sin(p.yaw))
  const slipped = close && !punch.wide && across > .46
  if (!close || slipped) {
    defended(model, attack, 'evade', { slip: slipped })
    if (slipped) model.slips++
    open(model, Math.max(.82, punch.opening))
    say(model, punch.heavy ? 'He’s wide open · take your time and pour it on.' : 'Good footwork · step in for a counter.')
    return
  }
  if (other.guarding && !punch.heavy && other.stamina >= 12) {
    other.stamina -= 12
    const timed = other.guardTime <= (model.turn <= 2 ? forgivingWindow : timingWindow) + 1 / 120
    defended(model, attack, 'guard', { timed })
    if (timed) {
      model.perfectGuards++
      open(model, Math.max(.85, punch.opening))
      other.stamina = Math.min(100, other.stamina + 5)
    }
    say(model, timed ? 'TIMED GUARD · now it’s your turn.' : 'Blocked · reset your guard.')
    return
  }
  // After Jules, swinging into a punch costs double: read first, then go.
  const caught = model.rung > 0 && !!other.attack && !other.attack.resolved
  const points = (punch.points || 1) + (caught ? 1 : 0)
  model.score.opponent += points
  model.taken[attack.kind] = (model.taken[attack.kind] || 0) + 1
  other.chain = ''
  if (punch.heavy && other.guarding) other.stamina = Math.max(0, other.stamina - 25)
  model.events.push({ type: 'touch', who: 'opponent', kind: attack.kind, points, broke: !!punch.heavy && other.guarding, caught })
  say(model, punch.heavy && other.guarding ? 'Straight through the guard · slip that one.' : caught ? 'Caught mid-swing · let that one go by first.' : quote(model, attack.kind === 'body' ? 'body' : 'touch'), 1.2)
}

function playerLands(model) {
  const p = model.player, other = model.opponent, attack = p.attack
  if (distance(p, other) > attack.range) {
    p.chain = ''
    model.events.push({ type: 'miss', who: 'player' })
    say(model, 'Just out of reach · use your feet.')
    return
  }
  const low = attack.kind === 'body'
  if (other.guarding && !attack.bonus && !(low && model.boxer.shell)) {
    p.chain = ''
    model.events.push({ type: 'guard', who: 'opponent' })
    // Knock on a high guard and the answer comes straight back.
    if (model.boxer.shell) { other.cooldown = Math.min(other.cooldown, .1); say(model, `${model.boxer.name} was waiting for that · go to the body.`) }
    else say(model, `${model.boxer.name} is covered · wait for the opening.`)
    return
  }
  if (attack.bonus) model.counters++
  // Under a high guard: the hands come down and everything is there.
  const dropped = low && other.guarding
  if (dropped) open(model, 1.05)
  const flowing = attack.open || dropped
  p.chain = attack.flow || flowing ? p.chain + letter[attack.kind] : letter[attack.kind]
  let points = attack.bonus ? 2 : 1
  const combo = flowing ? COMBOS.find(entry => entry.keys === p.chain) : null
  if (combo) {
    points += combo.bonus
    const first = !model.combos.includes(combo.id)
    if (first) model.combos.push(combo.id)
    model.events.push({ type: 'combo', id: combo.id, name: combo.name, bonus: combo.bonus, first })
  }
  model.clean++
  model.score.player += points
  model.bestCombo = Math.max(model.bestCombo, p.chain.length)
  model.events.push({ type: 'touch', who: 'player', kind: attack.kind, points, chain: p.chain.length, dropped })
  if (flowing && p.chain.length < 3) {
    p.chainUntil = model.time + chainWindow
    other.staggerUntil = model.time + chainWindow + .12
    say(model, p.chain.length > 1 ? `${p.chain.length} clean · one more.` : attack.bonus ? 'CLEAN COUNTER · press again as it lands.' : 'Clean · press again as it lands.')
  } else {
    // Three is a full combination: they tie you up, step off and cover.
    p.chainUntil = 0
    other.staggerUntil = 0
    other.coverUntil = model.time + (flowing ? .95 : .7)
    other.cooldown = Math.max(other.cooldown, flowing ? .8 : .35)
    if (flowing) { p.openUntil = p.counterUntil = 0; model.events.push({ type: 'break' }) }
    say(model, combo ? `${combo.name} · ${points} points.` : flowing ? 'Three clean · good work.' : 'Clean touch · one point.')
  }
}

function stepAttack(model, who, dt) {
  const p = model[who], a = p.attack
  if (!a) return
  a.elapsed += dt
  if (!a.resolved && a.elapsed >= a.impactAt) {
    a.resolved = true
    if (who === 'opponent') { opponentLands(model); p.recovery = .8 } else playerLands(model)
  }
  if (a.elapsed < a.duration) return
  p.attack = null
  if (who === 'opponent') p.cooldown = model.mode === 'practice' ? (a.rest > .6 ? 2 : .4) : a.rest + (a.rest > .6 ? .16 * Math.sin(model.orbit * model.turn) : 0)
}

function throwNext(model) {
  const { pattern } = model.boxer, o = model.opponent
  const step = model.turn % pattern.length, kind = nextPunch(model), rest = pattern[step][1]
  begin(model, 'opponent', kind)
  o.attack.rest = rest
  // The last of a flurry: two or more thrown on the heels of each other.
  const before = pattern[(step + pattern.length - 1) % pattern.length][1]
  o.attack.last = model.turn > 0 && before <= .2 && rest > 1.5 && kind !== 'big'
  o.guarding = false
  model.turn++
}

function move(p, x, z, speed, dt) {
  const magnitude = Math.max(1, Math.hypot(x, z)), oldX = p.x, oldZ = p.z
  p.x = clamp(p.x + x / magnitude * speed * dt, -2.7, 2.7)
  p.z = clamp(p.z + z / magnitude * speed * dt, -2.7, 2.7)
  p.speed = dt > 0 ? Math.hypot(p.x - oldX, p.z - oldZ) / dt : 0
}

// Push sideways while a punch is on its way and your feet do it for you: one
// quick slip off the line, then hold there until it has gone by.
function footwork(model, input, dt) {
  const p = model.player, o = model.opponent
  const raw = input.move || {}
  let x = Number.isFinite(raw.x) ? raw.x : 0, z = Number.isFinite(raw.z) ? raw.z : 0
  let speed = p.guarding ? 1.02 : p.attack ? 1.15 : p.stamina < 18 ? 1.65 : 2.4
  const gap = distance(p, o) || 1
  const side = { x: (o.z - p.z) / gap, z: -(o.x - p.x) / gap }
  const lateral = x * side.x + z * side.z
  const threat = o.attack && !o.attack.resolved && o.attack.impactAt - o.attack.elapsed <= commitAt(PUNCHES[o.attack.kind])
  if (threat && !p.guarding && !p.attack && Math.abs(lateral) > .55 && model.time >= p.slipNext) {
    p.slipSide = Math.sign(lateral)
    p.slipUntil = model.time + .125
    p.slipNext = model.time + .62
    model.events.push({ type: 'slip', side: p.slipSide })
  }
  if (p.slipUntil > model.time) { x = side.x * p.slipSide; z = side.z * p.slipSide; speed = 4.3 }
  else if (threat && p.slipNext > model.time) { x -= side.x * lateral; z -= side.z * lateral }
  move(p, x, z, speed, dt)
}

function opponentFeet(model, dt) {
  const { player: p, opponent: o, boxer } = model
  const gap = distance(p, o), staggered = o.staggerUntil > model.time, covering = o.coverUntil > model.time
  const reach = (boxer.reach || jabReach) - .02
  if (o.attack) { o.speed = 0; o.guarding = false; return }
  if (staggered) { o.speed = 0; o.guarding = false; o.cooldown = Math.max(o.cooldown, .3); return }
  const towards = covering ? -1 : gap > reach - .13 ? 1 : gap < .92 ? -.7 : 0
  const drift = Math.sin(model.time * .7 + model.orbit) * .22
  const speed = model.mode === 'practice' ? .95 : covering ? 1.5 : boxer.speed || 1.3
  move(o, (p.x - o.x) / Math.max(.01, gap) * towards + drift, (p.z - o.z) / Math.max(.01, gap) * towards, speed, dt)
  const opening = p.openUntil > model.time
  o.guarding = covering || (boxer.shell ? !opening && o.cooldown > .12 : o.cooldown > .5 && model.turn % 3 === 1)
  if (o.cooldown <= 0 && gap < reach && !covering) throwNext(model)
}

export function stepBoxing(model, dt, input = {}) {
  if (model.phase === 'done' || !Number.isFinite(dt) || dt <= 0) return model
  model.events = []
  // A tap just before the gloves return survives a couple of render frames.
  // Holding any button never repeats it.
  if (model.phase === 'round' && (input.primaryPressed || input.secondaryPressed || input.specialPressed)) {
    model.pending = { kind: input.secondaryPressed ? 'counter' : input.specialPressed ? 'body' : 'jab', until: model.time + .14 }
    // Mashing never flows: a press while the glove is still travelling rushes it.
    const a = model.player.attack
    if (a && !a.resolved && a.impactAt - a.elapsed > .055) model.player.rushed = true
  }
  for (let remain = Math.min(dt, .25); remain > 1e-7;) {
    const h = Math.min(1 / 120, remain)
    remain -= h
    model.time += h
    if (model.phase === 'ready') {
      model.phaseTime -= h
      if (model.phaseTime <= 0) { model.phase = 'round'; model.events.push({ type: 'bell' }); say(model, 'Move into range and read the gloves.') }
      continue
    }
    const p = model.player, o = model.opponent
    for (const f of [p, o]) { f.cooldown = Math.max(0, f.cooldown - h); f.recovery = Math.max(0, f.recovery - h) }
    p.guarding = !!input.guardHeld && !p.attack && p.stamina >= 12
    p.guardTime = p.guarding ? p.guardTime + h : 0
    p.stamina = clamp(p.stamina + (input.guardHeld ? (p.guarding ? -3.5 : 0) : p.attack ? 1 : 12) * h, 0, 100)
    footwork(model, input, h)
    opponentFeet(model, h)
    const separation = distance(p, o)
    if (separation < .86) {
      const dx = separation ? (p.x - o.x) / separation : 0, dz = separation ? (p.z - o.z) / separation : 1, push = (.86 - separation) / 2
      p.x = clamp(p.x + dx * push, -2.7, 2.7); p.z = clamp(p.z + dz * push, -2.7, 2.7)
      o.x = clamp(o.x - dx * push, -2.7, 2.7); o.z = clamp(o.z - dz * push, -2.7, 2.7)
    }
    p.yaw = Math.atan2(o.x - p.x, o.z - p.z)
    if (!o.attack || o.attack.impactAt - o.attack.elapsed > commitAt(PUNCHES[o.attack.kind]) || o.attack.resolved) o.yaw = Math.atan2(p.x - o.x, p.z - o.z)
    if (model.pending) {
      const flow = boxingCue(model).flow
      if (model.pending.until < model.time) model.pending = null
      else if (flow || (!p.guarding && !p.attack && p.cooldown <= 0)) {
        begin(model, 'player', model.pending.kind, flow)
        model.pending = null
      }
    }
    stepAttack(model, 'player', h)
    stepAttack(model, 'opponent', h)
    if (p.chain && !p.attack && p.chainUntil <= model.time) p.chain = ''
    model.timeLeft = Math.max(0, model.timeLeft - h)
    model.statusTime = Math.max(0, model.statusTime - h)
    if (model.mode !== 'practice' && (model.timeLeft <= 0 || Math.max(model.score.player, model.score.opponent) >= model.target)) { finish(model); break }
  }
  return model
}

export function boxingAdvice(model) {
  if (model.phase === 'done') return 'Good round. Touch gloves.'
  if (model.phase === 'ready') return model.status
  const p = model.player, o = model.opponent, { name } = model.boxer
  const { wind, close, counter, guardNow, slipNow, kind, flow } = boxingCue(model)
  if (p.stamina < 12) return 'Out of breath · release guard and move away.'
  if (slipNow) return 'Slip it now: step left or right.'
  if (guardNow) return p.guarding ? 'Guard up · hold until contact.' : kind === 'hook' ? 'Guard now, or step back.' : 'Guard now, or slip sideways.'
  if (wind < Infinity) {
    return kind === 'big' ? 'The big one · no guard stops it. Get ready to slip.' : kind === 'hook' ? 'Hook coming · it swings round a sidestep.'
      : kind === 'feint' ? 'Watch the gloves · they haven’t lit up.' : kind === 'body' ? `${name} steps in · watch for the green ring.`
        : 'Jab coming · guard when the ring turns green.'
  }
  if (flow) return 'Now: next punch as it lands.'
  if (counter && p.stamina >= 26) return close ? 'Open · a cross scores two, or start a combination.' : 'Step in, then counter.'
  if (model.statusTime > 0) return model.status
  if (p.stamina < 26) return 'Low stamina · take a step back and release guard.'
  if (o.guarding) return model.boxer.shell ? `${name}’s hands are high · go to the body.` : `${name} is covered · move and wait for the opening.`
  return !close ? `Move closer to ${name}.` : 'In range · jab, then protect your space.'
}

export function boxingWatchInput(model) {
  const p = model.player, o = model.opponent, gap = distance(p, o), cue = boxingCue(model), { wind, answer } = cue
  // Cycle through a block, a sidestep and a counter in the demonstration.
  // All of it plays through the same movement and button inputs as a match.
  const example = model.turn % 4
  const slip = answer === 'slip' ? wind < .42 : example === 2 && cue.kind !== 'hook' && wind < .32
  const side = slip && wind > 0
  const guard = !side && answer === 'guard' && wind < (example === 1 ? .55 : .24) && wind > 0
  const go = gap > 1.07 ? 1 : gap < .94 ? -.7 : 0
  const x = (o.x - p.x) / Math.max(.01, gap), z = (o.z - p.z) / Math.max(.01, gap)
  const opening = p.openUntil > model.time && !p.attack && p.cooldown <= 0 && gap <= 1.18 && p.stamina >= 26 && !guard
  const flow = cue.flow
  // Jab, body, cross: the combination named after the way home.
  const next = p.chain === 'j' ? 'b' : p.chain.length >= 1 ? 'c' : example === 3 ? 'c' : 'j'
  return {
    move: side ? { x: z, z: -x } : { x: x * go, z: z * go },
    guardHeld: guard,
    secondaryPressed: (flow || opening) && next === 'c',
    specialPressed: (flow && next === 'b') || (!!model.boxer.shell && o.guarding && !o.attack && gap <= 1.15 && !p.attack && p.cooldown <= 0 && p.stamina > 50),
    primaryPressed: (opening && next === 'j') || (example === 0 && !model.boxer.shell && gap <= jabReach && !o.attack && !o.guarding && !p.attack && p.cooldown <= 0 && p.stamina > 65),
  }
}
