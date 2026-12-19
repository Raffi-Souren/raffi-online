/** Authored park lines, shared by visible rails, collision and trick capture. */
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
const smooth=v=>{v=clamp(v,0,1);return v*v*(3-2*v)}
const POP = .16, FLIGHT = .68, HEIGHT = .70
const ROUGH_IMPACT = 1.2, BAIL_IMPACT = 3

export function kickflipPose(time,duration=.92){
  const u=clamp(time/duration,0,1),air=clamp((u-POP)/FLIGHT,0,1)
  const arc = 4 * air * (1 - air)
  return {u,boardHop:arc*HEIGHT, riderHop:arc*(HEIGHT+.08),
    flip:Math.PI*2*smooth((u-.25)/.43),pitch:-.22*Math.sin(clamp((u-.13)/.22,0,1)*Math.PI),
    crouch:u<.16?.17*smooth(u/.16):u>.78?.16*Math.sin(clamp((u-.78)/.22,0,1)*Math.PI):.10+.10*Math.sin(air*Math.PI),
    airborne:u>.16&&u<.84,catch:u>.67}
}

// Distinguish a save from a fall. Carrying the same angle faster puts
// more sideways speed into the wheels, even after the board is caught.
export function gradeKickflip({ speed, lateral, yaw, spin, impact, descent, caught }) {
  const direction = Math.atan2(lateral * Math.sign(speed), Math.abs(speed))
  const error = Math.atan2(Math.sin(yaw - direction), Math.cos(yaw - direction))
  const skid = Math.abs(Math.sin(error)) * Math.hypot(speed, lateral)
  const angle = Math.abs(error)
  if (!caught) return { grade: 'bail', reason: 'POP EARLIER' }
  if (impact >= BAIL_IMPACT) return { grade: 'bail', reason: 'CLEAR THE OBSTACLE' }
  if (descent > 6) return { grade: 'bail', reason: 'DROP TOO HIGH' }
  if (angle > .72 || skid > 5.4) return { grade: 'bail', reason: 'LANDED SIDEWAYS' }
  if (Math.abs(speed) < 1.8) return { grade: 'rough', reason: 'BUILD MORE SPEED' }
  if (impact > ROUGH_IMPACT || descent > 4.9) return { grade: 'rough', reason: 'HARD IMPACT' }
  if (angle > .32 || skid > 2.9 || Math.abs(spin) > 1.45) {
    return { grade: 'rough', reason: 'STRAIGHTEN BEFORE LANDING' }
  }
  return { grade: 'clean' }
}

/** The flight stays in launch coordinates while the board can rotate
 * under the rider. The first contact fixes the grade through the rollout. */
export function stepKickflip(trick, ride, steer, ground, dt) {
  trick.t += dt
  trick.impact = Math.max(trick.impact || 0, ride.lastImpact || 0)
  const pose = kickflipPose(trick.t, trick.duration)
  if (pose.u <= POP) return pose
  if (!trick.air) {
    trick.air = { height: ground, yaw: 0, spin: ride.angularVel * .35 }
  }
  const air = trick.air
  if (!trick.contact) {
    const turn = clamp(steer, -1, 1)
    air.spin += (turn * 2.5 - air.spin) * (1 - Math.exp(-12 * dt))
    air.yaw = clamp(air.yaw + air.spin * dt, -1.55, 1.55)
    // Release the stick in time and the catch helps square up the board.
    air.yaw *= Math.exp(-4 * (1 - Math.abs(turn)) * dt)
    const duration = trick.duration * FLIGHT
    const t = (trick.t - trick.duration * POP) / duration
    const height = air.height + 4 * HEIGHT * t * (1 - t) - ground
    if (height > .0001) {
      pose.airborne = true
      pose.riderHop += height - pose.boardHop
      pose.boardHop = height
      pose.yaw = air.yaw
      pose.balance = -air.spin * .2
      return pose
    }
    const limit = trick.rollSpeed ?? Infinity
    pose.rollSpeed = clamp(ride.speed, -limit, limit)
    trick.contact = gradeKickflip({
      speed: pose.rollSpeed, lateral: ride.lateral, yaw: air.yaw, spin: air.spin,
      impact: trick.impact, descent: 4 * HEIGHT * (2 * t - 1) / duration, caught: pose.catch,
    })
    trick.touch = trick.t
  }
  const settle = clamp((trick.t - trick.touch) / .11, 0, 1)
  pose.boardHop = pose.riderHop = 0
  pose.airborne = false
  pose.yaw = air.yaw * (1 - smooth(settle))
  pose.crouch = .15 * Math.sin(settle * Math.PI)
  // A crash during the roll-away still costs the attempt.
  if (trick.impact >= BAIL_IMPACT) trick.contact = { grade: 'bail', reason: 'CLEAR THE OBSTACLE' }
  else if (trick.impact > ROUGH_IMPACT && trick.contact.grade === 'clean') {
    trick.contact = { grade: 'rough', reason: 'HARD IMPACT' }
  }
  if (trick.contact.grade !== 'clean' || (settle === 1 && pose.u === 1)) pose.result = trick.contact
  return pose
}

/** The deck slides out and the rider braces, then steps back onto it.
 * A rough save takes a short compression instead of a full recovery. */
export function recoverBoard(landing) {
  const u = clamp(landing.time / (landing.bail ? .92 : .3), 0, 1)
  const brace = smooth(u / .28) * (1 - smooth((u - .48) / .52))
  const spill = landing.bail ? brace : 0
  const balance = landing.sign * brace * (landing.bail ? 1 : .42)
  return {
    done: u === 1, spill, balance, crouch: brace * (landing.bail ? .39 : .18),
    slide: landing.sign * spill * .32, yaw: landing.angle * (1 - smooth(u)),
    roll: balance * .24, pitch: -.08 * brace, boardHop: 0, riderHop: 0,
  }
}
export function railProjection(rail,x,z){
  const dx=rail.x2-rail.x1,dz=rail.z2-rail.z1,length=Math.hypot(dx,dz),tx=dx/length,tz=dz/length
  const along=(x-rail.x1)*tx+(z-rail.z1)*tz
  return {along,length,tx,tz,x:rail.x1+tx*clamp(along,0,length),z:rail.z1+tz*clamp(along,0,length),distance:Math.hypot(x-(rail.x1+tx*clamp(along,0,length)),z-(rail.z1+tz*clamp(along,0,length)))}
}
function railTop(rail, along, length) {
  return rail.height + ((rail.height2 ?? rail.height) - rail.height) * along / length
}

/** Choose the nearest catchable rail in three dimensions. Work in the
 * trajectory frame so the board can turn across a rail for a boardslide. */
export function catchGrind(ride, trick, rails = [], controls = {}) {
  if (!trick || trick.contact || trick.impact > ROUGH_IMPACT || Math.abs(ride.speed) < 1.8) return null
  // The one-button flip has a timed arc. Free air carries its own
  // altitude and vertical velocity, including when reaching a lower rail.
  const arc = trick.quick === false ? null : kickflipPose(trick.t, trick.duration)
  if (arc && !arc.airborne) return null
  const falling = arc ? 4 * HEIGHT * (1 - 2 * (arc.u - POP) / FLIGHT) / (trick.duration * FLIGHT) : trick.vy
  if (!(falling < 1) || trick.grabbing || (trick.flip && trick.t - trick.flip.at < .32)) return null
  const deck = arc ? (trick.air?.height ?? ride.y ?? .32) + arc.boardHop : trick.height
  let best = null, nearest = Infinity
  for (const rail of rails) {
    if (rail.id === trick.leftRail ||
        ride.x < Math.min(rail.x1, rail.x2) - .68 || ride.x > Math.max(rail.x1, rail.x2) + .68 ||
        ride.z < Math.min(rail.z1, rail.z2) - .68 || ride.z > Math.max(rail.z1, rail.z2) + .68) continue
    const p = railProjection(rail, ride.x, ride.z)
    const alignment = Math.sin(ride.yaw) * p.tx + Math.cos(ride.yaw) * p.tz
    if (!(p.distance <= .68 && p.along > .15 && p.along < p.length - .15 && Math.abs(alignment) > .84)) continue
    const dy = deck + .055 - railTop(rail, p.along, p.length)
    const distance = p.distance * p.distance + dy * dy
    if (Math.abs(dy) > .35 || distance >= nearest) continue
    nearest = distance
    const kind = controls.y > .45 ? Math.abs(controls.x) > .45 ? 'CROOKED' : 'NOSEGRIND'
      : controls.y < -.45 ? '5-0' : Math.abs(controls.x) > .45 ? 'BOARDSLIDE' : '50–50'
    best = {
      rail, kind, x: p.x, z: p.z, height: railTop(rail, p.along, p.length) - .055,
      start: p.along, along: p.along, direction: Math.sign(alignment) * Math.sign(ride.speed),
      speed: Math.max(2, Math.abs(ride.speed)), distance: 0, balance: 0, time: 0,
      rollSpeed: trick.rollSpeed ?? Math.abs(ride.speed), warned: false, bankShown: false,
    }
  }
  return best
}

function lostGrind(grind) {
  return Math.abs(grind.balance) > 1 || grind.speed < 1.2
}

/** A deliberate hop-off and a full rail use the same landing rule. */
export function grindPoints(grind) {
  return grind.distance >= 2 && !lostGrind(grind) ? Math.floor(grind.distance) * 25 : 0
}

export function stepGrind(grind,dt,steer=0,brake=0){
  if(!Number.isFinite(dt)||dt<=0)return {done:false}
  const p=railProjection(grind.rail,grind.rail.x1,grind.rail.z1)
  grind.time+=dt;grind.speed=Math.max(0,grind.speed-(.5+brake*8)*dt)
  // A fast last step can carry the rider past the end. Only count metal
  // under the board, including when riding the rail in reverse.
  grind.along = clamp(grind.along + grind.speed * dt * grind.direction, 0, p.length)
  grind.distance = Math.abs(grind.along - grind.start)
  // Short park rails are forgiving. Longer city curbs need small
  // corrections once the rider settles into the slide.
  const drift = clamp((grind.time - 2) * .24, 0, .42) * grind.direction
  grind.balance = clamp(grind.balance + (steer * .9 + Math.sin(grind.time * 2.8) * .17 + drift) * dt, -1.2, 1.2)
  const done=grind.along<=0||grind.along>=p.length||lostGrind(grind)
  return {done,x:grind.rail.x1+p.tx*grind.along,z:grind.rail.z1+p.tz*grind.along,yaw:Math.atan2(p.tx*grind.direction,p.tz*grind.direction),height:railTop(grind.rail, grind.along, p.length) - .055,
    pitch: -Math.atan2(grind.direction * ((grind.rail.height2 ?? grind.rail.height) - grind.rail.height), p.length),
    points:done?grindPoints(grind):0}
}

const GRAVITY = 18.5
const FLIPS = [
  ['KICKFLIP', 100, 1, 0, 0], ['HEELFLIP', 100, -1, 0, 0], ['POP SHUVIT', 120, 0, 1, 0],
  ['IMPOSSIBLE', 200, 0, 0, 1], ['360 FLIP', 250, 1, -1, 0],
]
const GRABS = [['INDY', 100], ['MELON', 150], ['METHOD', 180], ['NOSEGRAB', 120], ['TAILGRAB', 120]]

export function boardTrick(kind, x, y) {
  const index = Math.abs(x) > .45 ? (x < 0 ? 1 : 2) : Math.abs(y) > .45 ? (y > 0 ? 3 : 4) : 0
  const [name, points, roll, yaw, pitch] = (kind === 'flip' ? FLIPS : GRABS)[index]
  return { name, points, roll, yaw, pitch }
}

export function popVelocity(chargeSeconds, speed, pitch = 0) {
  return 5.4 + 2.8 * clamp(chargeSeconds / .35, 0, 1) + Math.min(1.6, Math.abs(speed) * .12)
    + Math.max(0, -speed * Math.sin(pitch))
}

/** A half turn lands switch. Snap the final few degrees when the wheels
 * touch. A late grab always spills, even if the rider lined up perfectly. */
export function gradeBoardAir(trick, v, ground) {
  const turns = Math.round(trick.yaw / Math.PI)
  const offset = trick.yaw - turns * Math.PI
  const snapped = Math.abs(offset) <= .25
  // Judge unexpected drops, not the height deliberately gained on a
  // transition. A rail exit can also return to the street below its deck.
  const allowance = trick.ramp ? 2.2 : trick.leftRail ? 1 : 0
  const landed = gradeKickflip({
    speed: v.speed, lateral: v.lateral, yaw: snapped ? 0 : offset, spin: 0,
    impact: trick.impact, descent: Math.sqrt(Math.max(0, 2 * GRAVITY * (trick.launch - ground - allowance))),
    caught: !trick.flip || trick.t - trick.flip.at >= .32,
  })
  if (trick.grabbing) return { grade: 'bail', reason: 'RELEASE THE GRAB' }
  if (landed.grade === 'rough' && landed.reason === 'STRAIGHTEN BEFORE LANDING' &&
      Math.abs(offset) < .35 && Math.abs(v.lateral) < .5) return { grade: 'clean', turns, yaw: offset }
  return { ...landed, turns, yaw: snapped ? 0 : offset }
}

export function airTrick(height, vy, ramp = false) {
  return { quick: false, t: 0, launch: height, height, vy, yaw: 0, impact: 0, ramp, held: 0 }
}

export function stepBoardAir(trick, v, controls, ground, dt) {
  trick.t += dt
  trick.impact = Math.max(trick.impact, v.lastImpact || 0)
  const { x = 0, y = 0, flip, grab, grabbing } = controls
  if (flip && !trick.flip && !trick.grab) trick.flip = { ...boardTrick('flip', x, y), at: trick.t }
  const progress = trick.flip ? clamp((trick.t - trick.flip.at) / .32, 0, 1) : 1
  if ((grab || grabbing) && !trick.grab && progress === 1) trick.grab = boardTrick('grab', x, y)
  trick.grabbing = !!(trick.grab && grabbing)
  if (trick.grabbing) trick.held += dt
  trick.yaw -= x * 4.8 * dt
  trick.height += trick.vy * dt - .5 * GRAVITY * dt * dt
  trick.vy -= GRAVITY * dt
  const hop = Math.max(0, trick.height - ground)
  const turn = progress === 1 ? 0 : smooth(progress) * Math.PI * 2
  const pose = {
    airborne: true, catch: progress === 1, yaw: trick.yaw,
    crouch: trick.grabbing ? .32 : .11 + .06 * Math.min(1, hop),
    grab: trick.grabbing ? trick.grab.name : null,
    boardHop: hop, riderHop: hop + .06 * Math.sin(progress * Math.PI),
    flip: (trick.flip?.roll || 0) * turn, deckYaw: (trick.flip?.yaw || 0) * turn,
    pitch: (trick.flip?.pitch || 0) * turn - clamp(trick.vy * .024, -.24, .28),
    balance: x * .45,
  }
  if (trick.impact >= BAIL_IMPACT || (trick.vy <= 0 && hop <= .001)) {
    pose.result = gradeBoardAir(trick, v, ground)
  }
  return pose
}

export function createLine() {
  return { names: [], base: 0, multiplier: 0, flips: 0 }
}

/** Diminishing credit inside one unbanked line. Repeating the same move
 * still requires another landing, and never multiplies the wallet twice. */
export function linkTrick(line, name, points, turns = 0) {
  const stale = line.names.includes(name) ? .75 : 1
  line.base += Math.floor(points * stale)
  line.multiplier = Math.min(20, line.multiplier + 1 + Math.min(3, Math.abs(turns)) * .5)
  line.names.push(name)
  if (line.names.length > 20) line.names.shift()
}

/** A half-turn adds half a multiplier, even when the same jump has both
 * a flip and a grab. The readout and the actual catch use this same rule. */
export function appendAir(line, trick) {
  const turns = Math.round(trick.yaw / Math.PI)
  const spin = Math.abs(turns) * 180 + '°'
  if (trick.flip) {
    linkTrick(line, trick.flip.name, trick.flip.points, turns)
    line.flips++
  }
  if (trick.grab) {
    const points = trick.grab.points + Math.floor(trick.held * 50)
    linkTrick(line, trick.grab.name, points, trick.flip ? 0 : turns)
  }
  if (turns) {
    if (!trick.flip && !trick.grab) linkTrick(line, spin, 50, turns)
    else {
      line.names.push(spin)
      if (line.names.length > 20) line.names.shift()
    }
  }
}

export function lineTotal(line) {
  return Math.floor(line.base * line.multiplier)
}

/** Gravity pulls away from centre. Tiny, deterministic shifts keep the
 * rider adjusting even on a long straight, without using a random seed. */
export function stepManual(manual, vertical, dt) {
  manual.time += dt
  const wobble = Math.sin(manual.time * 3.6) * .33 + .12 * manual.sign
  manual.balance += (wobble + manual.balance * .75 - vertical * 1.65) * dt
  return Math.abs(manual.balance) > 1
}

export function revertPose(seconds) {
  const u = clamp(seconds / .32, 0, 1)
  return { yaw: Math.PI * smooth(u), balance: Math.sin(Math.PI * u), crouch: .13, done: u === 1 }
}
