/** Board controller. One visit owns the line, one landing owns the payout.
 * The vehicle keeps its street heading while the rider spins in the air. */
import { state, data, bus, device, clamp } from '../engine/state.js'
import { stepVehicle, resolveCircle, clampToBounds } from '../engine/physics.js'
import { boardSupport } from '../engine/ground-support.js'
import {
  stepKickflip, recoverBoard, catchGrind, stepGrind, grindPoints, stepManual,
  airTrick, stepBoardAir, popVelocity, createLine, linkTrick, appendAir, lineTotal, revertPose,
} from './skate-core.js'
import { bankTrick } from './life.js'

export function resetBoard(p, v) {
  p.trick = p.grind = p.skateLanding = p.skatePose = null
  p.trickChain = 0
  p.lastLanding = p.grindLeftAt = -Infinity
  p.skate = {
    line: createLine(), manual: null, revert: null, charge: null, ramp: null,
    flipUntil: -Infinity, manualUntil: -Infinity, brakeAt: -Infinity,
  }
  v.boardAirborne = v.powerslide = v.grinding = false
  v.pushPhase = v.push = v.lean = v.groundPitch = 0
}

function pay(p, points, caption, flips = 1) {
  p.trickScore += points
  const cash = bankTrick(points)
  for (let i = 0; i < flips; i++) bus.emit('kickflip', { points })
  bus.emit('toast', `${caption} · ${p.trickScore} PTS${cash ? ' · +$' + cash : ''}`)
}

function bankLine(p) {
  const { line } = p.skate
  if (!line.base) return
  line.slides?.forEach(grind => recordSlide(p, grind))
  const points = lineTotal(line)
  pay(p, points, `${line.names.slice(-2).join(' / ')} · +${points}`, line.flips)
  p.skate.line = createLine()
}

function fall(p, result, angle = 0) {
  const v = p.vehicle
  const bail = result.grade === 'bail'
  p.trickChain = 0
  p.trick = p.grind = null
  p.skate.line = createLine()
  p.skate.charge = p.skate.manual = p.skate.revert = p.skate.rollout = null
  p.skate.manualUntil = p.skate.flipUntil = p.grindLeftAt = -Infinity
  p.skateLanding = { time: 0, bail, angle, sign: Math.sign(angle || v.lateral || 1) }
  v.speed *= bail ? .08 : .65
  v.angularVel = v.lateral = 0
  bus.emit('toast', `ROUGH LANDING · ${result.reason}`)
  bus.emit('sfx', bail ? 'bump-thud' : 'skate-slide')
}

// The one-button flip keeps its familiar preparation and rollout. The
// impulse helps clear the lip, but never becomes permanent acceleration.
export function quickFlip(p, world) {
  const v = p.vehicle
  if (v?.kind !== 'skateboard') return false
  if (p.grind) { finishGrind(p, world); return true }
  const grace = p.skateLanding?.fromRail && state.time - p.grindLeftAt <= .12
  if (p.trick || (p.skateLanding && !grace) || Math.abs(v.speed) < 1.2) return false
  p.skateLanding = p.skate.charge = null
  p.trick = { name: 'KICKFLIP', t: 0, quick: true, duration: .92, rollSpeed: Math.abs(v.speed) }
  v.speed = Math.sign(v.speed) * Math.min(Math.abs(v.speed) + clamp(Math.abs(v.speed) * .35 - .3, .32, 1.05), v.handling.topSpeed)
  bus.emit('toast', 'KICKFLIP…')
  return true
}

function recordSlide(p, grind) {
  const metres = Math.floor(grind.distance * 10) / 10
  const record = metres > (p.railBests.get(grind.rail.id) || 0)
  if (record) p.railBests.set(grind.rail.id, metres)
  return `CLEAN GRIND · ${metres.toFixed(1)} M${record ? ' BEST' : ''}`
}

function finishGrind(p, world, pop = false) {
  const v = p.vehicle, grind = p.grind
  const points = grindPoints(grind)
  p.grind = null
  v.grinding = false
  p.grindLeftAt = points ? state.time : -Infinity
  v.speed = clamp(v.speed, -grind.rollSpeed, grind.rollSpeed)
  // No hop forward through a thin wall. Separate at the current contact
  // and let the next normal swept step advance the deck.
  if (world) {
    const safe = resolveCircle(overRail(world), v.x, v.z, v.collisionRadius, 4)
    v.x = safe.x
    v.z = safe.z
  }
  if (points) {
    if (pop || !grind.quick) {
      linkTrick(p.skate.line, grind.kind, points)
      if (grind.quick) p.skate.line.flips++
      const bests = p.skate.line.slides ??= new Map()
      if (grind.distance > (bests.get(grind.rail.id)?.distance || 0)) bests.set(grind.rail.id, grind)
    } else {
      pay(p, points, `${recordSlide(p, grind)} · +${points}`)
    }
  } else {
    p.trickChain = 0
    p.skate.line = createLine()
    if (Math.abs(grind.balance) > 1 || grind.speed < 1.2) {
      fall(p, { grade: 'bail', reason: Math.abs(grind.balance) > 1 ? 'LOST BALANCE · STEER BACK SOONER' : 'STALLED · CARRY MORE SPEED' }, grind.balance)
      p.skateLanding.fromRail = true
      return
    }
    bus.emit('toast', 'SHORT GRIND · HOLD FOR 2 M')
  }
  if (pop || !grind.quick) {
    p.trick = airTrick(v.y, pop ? popVelocity(.16, v.speed) : 0)
    p.trick.leftRail = grind.rail.id
    if (pop) bus.emit('sfx', 'skate-pop')
  } else p.skateLanding = { height: v.y, time: 0, fromRail: true }
}
// Give the rider time to read the catch. Warn once and bring the bank
// prompt back after a correction, without announcing every metre.
function cueGrind(grind, padActive) {
  const flip = padActive ? 'B' : device.touch ? 'FLIP' : 'F'
  const lean = Math.abs(grind.balance)
  if (!grind.warned && lean >= .5) {
    grind.warned = true
    grind.bankShown = false
    bus.emit('toast', `STEER ${grind.balance > 0 ? 'LEFT' : 'RIGHT'} · ${flip} TO HOP OFF`)
  } else if (!grind.bankShown && grind.time >= .55 && lean < .3) {
    const points = grindPoints(grind)
    if (!points) return
    grind.bankShown = true
    bus.emit('toast', `${points}+ PTS · ${flip} TO BANK`)
  }
}

// Only bypass skateable edges during flight. Buildings, traffic and
// ordinary walls still resolve against the full movement path.
function overRail(world) {
  return { query(x, z, r, out) {
    return world.query(x, z, r, out).filter(c => c.tag !== 'skate-rail' && !c.skateRailId)
  } }
}

function rideGrind(p, world, input, dt) {
  const grind = p.grind, v = p.vehicle
  const ride = stepGrind(grind, dt, input.move.x, input.brake)
  const safe = resolveCircle(overRail(world), ride.x, ride.z, v.collisionRadius, 4)
  Object.assign(v, { x: safe.x, z: safe.z, y: ride.height, yaw: ride.yaw, speed: grind.speed, groundPitch: ride.pitch })
  const cross = grind.kind === 'BOARDSLIDE'
  const nose = grind.kind === 'NOSEGRIND' || grind.kind === 'CROOKED'
  p.skatePose = {
    crouch: .16, balance: grind.balance, riderHop: 0, boardHop: 0,
    yaw: cross ? Math.PI / 2 : grind.kind === 'CROOKED' ? .45 : 0,
    pitch: ride.pitch + (nose ? .16 : grind.kind === '5-0' ? -.16 : 0),
  }
  if (safe.hit) fall(p, { grade: 'bail', reason: 'CLEAR THE OBSTACLE' })
  else if (ride.done) finishGrind(p, world)
  else cueGrind(grind, input.padActive)
}

function enterManual(p, sign) {
  const s = p.skate
  s.manualUntil = -Infinity
  s.manual = { balance: 0, time: 0, sign }
}

function leaveManual(p) {
  const { manual, line } = p.skate
  if (manual.time >= .25) {
    linkTrick(line, manual.sign > 0 ? 'NOSE MANUAL' : 'MANUAL', Math.min(250, Math.floor(manual.time * 60)))
  }
  p.skate.manual = null
}

function pop(p, vy, ramp = false) {
  const s = p.skate, v = p.vehicle
  if (s.manual) leaveManual(p)
  if (ramp && s.ramp?.transition && Math.cos(v.yaw) < 0) {
    // A rider popping just before the coping also returns down the curve.
    v.yaw = Math.PI - v.yaw
    v.speed *= .65
    v.lateral = v.angularVel = 0
    s.switch = !s.switch
  }
  s.charge = p.skateLanding = null
  p.trick = airTrick(v.y, vy, ramp)
  v.powerslide = false
  v.pushPhase = v.push = 0
  bus.emit('sfx', 'skate-pop')
}

/** Every edge survives until a simulation tick, then belongs to one
 * action. Holding the key used to mount is never an ollie. */
function commands(p, input, world, dt) {
  const s = p.skate, v = p.vehicle
  const keys = input.board || {}
  const { x, y } = input.drive || input.move
  const c = { x, y, grab: keys.grab, grabbing: keys.grabbing, flip: false }
  const now = state.time
  if (keys.cancel) { s.charge = null; s.manualUntil = s.flipUntil = -Infinity }
  if (keys.flip) s.flipUntil = now + .12
  if (y < -.5 && !s.back) s.brakeAt = now
  const tap = y > .5 && now - s.brakeAt <= .22
  s.back = y < -.5
  if (tap) s.brakeAt = -Infinity
  const manual = keys.manual || tap
  const jump = keys.pop
  keys.pop = keys.grab = keys.manual = keys.flip = keys.cancel = false

  if (p.grind) {
    if (jump || now <= s.flipUntil) {
      finishGrind(p, world, jump)
      if (jump && p.trick) c.flip = now <= s.flipUntil
      s.flipUntil = -Infinity
    }
    return c
  }
  if (p.trick && jump && p.trick.leftRail && now - p.grindLeftAt <= .12) {
    p.trick.vy = popVelocity(.12, v.speed)
    p.grindLeftAt = -Infinity
    bus.emit('sfx', 'skate-pop')
  }
  if (p.trick || p.skateLanding) {
    if (manual && p.trick) { s.manualUntil = now + .30; s.manualSign = y > .5 ? 1 : -1 }
    if (p.trick && !p.trick.quick && !p.trick.flip && now <= s.flipUntil) {
      c.flip = true
      s.flipUntil = -Infinity
    }
    if (p.skateLanding?.fromRail && now - p.grindLeftAt <= .12) {
      if (jump) pop(p, popVelocity(.12, v.speed))
      else if (now <= s.flipUntil && quickFlip(p, world)) s.flipUntil = -Infinity
    }
    return c
  }
  if (s.revert) return c
  if (s.rollout) {
    if (jump && s.rollout.ramp && now - s.rollout.at <= .15) {
      s.revert = { time: 0 }
      s.rollout = null
      return c
    }
    if ((manual || now <= s.manualUntil) && Math.abs(v.speed) >= 1.2) {
      s.rollout = null
      enterManual(p, manual ? (y > .5 ? 1 : -1) : s.manualSign)
      return c
    }
    if (now - s.rollout.at >= .15 || jump || now <= s.flipUntil) {
      s.rollout = null
      bankLine(p)
    } else return c
  }
  if (manual && Math.abs(v.speed) > 1.2) {
    if (s.manual) { leaveManual(p); bankLine(p) }
    else enterManual(p, y > .5 ? 1 : -1)
  }
  if (jump) s.charge = 0
  if (s.charge !== null) {
    if (keys.hold) s.charge = Math.min(.35, s.charge + dt)
    else pop(p, popVelocity(s.charge, v.speed, v.groundPitch), !!s.ramp)
  }
  if (now <= s.flipUntil && Math.abs(v.speed) >= 1.2 && s.charge === null) {
    s.flipUntil = -Infinity
    if (!p.trick && !s.manual && Math.hypot(x, y) < .45) quickFlip(p, world)
    else {
      if (!p.trick) pop(p, popVelocity(.12, v.speed, v.groundPitch), !!s.ramp)
      c.flip = true
    }
  }
  return c
}

function land(p, pose) {
  const trick = p.trick, s = p.skate, v = p.vehicle
  p.trick = null
  const result = pose.result
  const plain = !trick.quick && !trick.flip && !trick.grab && !s.line.base
  if (result.grade !== 'clean' && !(plain && result.reason === 'BUILD MORE SPEED')) {
    fall(p, result, pose.yaw)
    return
  }
  bus.emit('sfx', 'skate-land')
  if (trick.quick) {
    if (state.time <= s.manualUntil) {
      linkTrick(s.line, trick.name, 100)
      s.line.flips++
      enterManual(p, s.manualSign)
    } else {
      p.trickChain = state.time - p.lastLanding < 3 ? Math.min(5, p.trickChain + 1) : 1
      p.lastLanding = state.time
      const points = 100 * p.trickChain
      pay(p, points, `KICKFLIP LANDED · +${points} · CHAIN ${p.trickChain}`)
    }
  } else {
    if (result.turns % 2) s.switch = !s.switch
    if (Math.abs(v.speed) >= 1.8) appendAir(s.line, trick)
    if (state.time <= s.manualUntil && Math.abs(v.speed) >= 1.2) enterManual(p, s.manualSign)
    else s.rollout = { ramp: trick.ramp || !!s.ramp, at: state.time }
    if ((trick.ramp || s.line.multiplier >= 2) && v.speed > 2) {
      // Pump a clean transition or linked line, capped above push speed.
      v.speed = Math.min(v.handling.topSpeed, v.speed + (trick.ramp ? 1 : .6))
    }
  }
}

function rideAir(p, c, world, ground, dt) {
  const v = p.vehicle, trick = p.trick
  const pose = trick.quick ? stepKickflip(trick, v, -c.x, ground, dt) : stepBoardAir(trick, v, c, ground, dt)
  if (trick.quick && trick.air && !trick.popped) {
    trick.popped = true
    bus.emit('sfx', 'skate-pop')
  }
  if (pose.rollSpeed != null) v.speed = pose.rollSpeed
  const grind = !pose.result && (catchGrind(v, trick, data.world.skatePark?.rails, c) ||
    (world.skateRails && catchGrind(v, trick, world.skateRails, c)))
  if (grind) {
    p.grind = grind
    v.x = grind.x
    v.z = grind.z
    v.y = grind.height
    p.skatePose = { crouch: .21 }
    grind.quick = trick.quick
    if (!trick.quick) appendAir(p.skate.line, trick)
    v.angularVel = v.lateral = 0
    p.trick = null
    const best = p.railBests.get(grind.rail.id)
    bus.emit('toast', `${grind.kind} · ${best ? `BEAT ${best.toFixed(1)} M` : '2 M TO SCORE'} · STEER TO BALANCE`)
    return
  }
  if (pose.result) land(p, pose)
  else {
    p.skatePose = pose
    v.y = ground + pose.boardHop
  }
}

function rideGround(p, c, dt) {
  const s = p.skate, v = p.vehicle
  if ((s.rollout && v.lastImpact > 1.2) || v.lastImpact >= 3) {
    fall(p, { grade: v.lastImpact >= 3 ? 'bail' : 'rough', reason: 'CLEAR THE OBSTACLE' })
    return
  }
  if (s.manual) {
    if (stepManual(s.manual, c.y, dt) || Math.abs(v.speed) < 1) {
      fall(p, { grade: 'bail', reason: 'LOST THE MANUAL' }, s.manual.balance)
      return
    }
    p.skatePose = { pitch: .22 * s.manual.sign, balance: .32 * s.manual.balance, crouch: .10 }
  } else if (s.revert) {
    s.revert.time += dt
    const pose = revertPose(s.revert.time)
    if (pose.done) {
      s.switch = !s.switch
      s.revert = null
      linkTrick(s.line, 'REVERT', 50)
      enterManual(p, -1)
    } else p.skatePose = pose
  } else if (s.charge !== null) {
    p.skatePose = { crouch: .28 * s.charge / .35 }
  } else if (s.rollout) {
    p.skatePose = { crouch: .15 * Math.sin(Math.PI * (state.time - s.rollout.at) / .15) }
  } else {
    p.skatePose = { push: v.push, carve: v.powerslide ? undefined : v.lean,
      crouch: v.powerslide ? .17 : .05 * Math.abs(v.push) + .18 * Math.abs(v.lean),
      yaw: v.powerslide ? -.5 * Math.sign(v.angularVel || v.lateral) : 0 }
  }
}

function recover(p, ground, dt) {
  const v = p.vehicle, landing = p.skateLanding
  landing.time += dt
  if (landing.fromRail && !landing.bail) {
    const f = Math.min(1, landing.time / .38)
    const hop = Math.max(0, landing.height - ground) * (1 - f) + Math.sin(f * Math.PI) * .09
    p.skatePose = { crouch: .13 * Math.sin(f * Math.PI), boardHop: hop, riderHop: hop, done: f === 1 }
    v.y = ground + hop
  } else p.skatePose = recoverBoard(landing)
  if (p.skatePose.done) p.skateLanding = p.skatePose = null
}

function streetStep(p, world, bodies, input, c, dt) {
  const v = p.vehicle, s = p.skate, trick = p.trick
  const air = trick && (!trick.quick || trick.air && !trick.contact)
  const preparing = trick?.quick && !trick.air
  const balanced = s.manual || s.revert
  const held = p.skateLanding || trick || balanced || s.charge !== null
  // Keep the original axes for tricks, balance and brake-to-slide.
  const slide = !held && (input.run || input.brake > .15)
  const turn = trick || balanced || slide ? c.x : input.board?.carve ?? c.x
  const drive = {
    throttle: !held || preparing ? input.throttle : 0, brake: held ? 0 : input.brake,
    steer: p.skateLanding || air || s.revert ? 0 : -turn * (preparing ? .35 : 1),
    handbrake: !held && input.run, boardAirborne: air,
  }
  if (preparing && v.speed > 0) trick.rollSpeed += input.throttle * v.handling.accel * dt
  const sliding = v.powerslide
  const solids = trick && !trick.contact || p.skateLanding?.fromRail ? overRail(world) : world
  stepVehicle(v, v.handling, drive, dt, solids, bodies)
  if (v.powerslide && !sliding) bus.emit('sfx', 'skate-slide')
  const bounded = clampToBounds(v.x, v.z, data.world.bounds, 6)
  if (bounded.x !== v.x || bounded.z !== v.z) {
    v.lastImpact = Math.max(v.lastImpact, Math.hypot(v.x - bounded.x, v.z - bounded.z) / dt)
    v.x = bounded.x
    v.z = bounded.z
  }

  const surface = boardSupport(v, world)
  // At a lip the front truck is unsupported. Use the last up-slope,
  // before the contact probe can pitch the nose towards open air.
  const lip = s.ramp && s.ramp.vy > 1.1 && (!surface.ramp || !surface.uphill || s.ramp.quarter)
  if (lip && !trick && !p.skateLanding && !s.revert) {
    v.y = Math.max(surface.height, s.ramp.top)
    const impulse = s.charge === null ? 0 : popVelocity(s.charge, v.speed)
    pop(p, s.ramp.vy + impulse, true)
  }
  v.y = v.boardGround = surface.height
  v.groundPitch = surface.pitch
  s.ramp = surface.ramp && !p.trick ? {
    vy: v.speed * Math.sin(surface.uphill), top: surface.height,
    quarter: surface.quarter, transition: surface.transition,
  } : null
  if (p.trick) rideAir(p, c, world, surface.height, dt)
  else if (!p.skateLanding) rideGround(p, c, dt)
  if (p.skateLanding) recover(p, surface.height, dt)
}

export function stepSkating(p, world, bodies, input, dt) {
  if (!(dt > 0)) return
  const v = p.vehicle
  p.skatePose = null
  const c = commands(p, input, world, dt)
  if (p.grind) rideGrind(p, world, input, dt)
  else streetStep(p, world, bodies, input, c, dt)
  v.grinding = !!p.grind
  v.boardAirborne = !!(p.skatePose?.airborne || p.skateLanding?.fromRail && !p.skateLanding.bail)
  const pose = p.skatePose ||= {}
  if (!v.boardAirborne && !v.grinding) pose.pitch = (pose.pitch || 0) + v.groundPitch
  if (p.skate.switch) {
    pose.yaw = (pose.yaw || 0) + Math.PI
    // Once the tail leads, a positive slope lifts the other ankle.
    pose.pitch = -(pose.pitch || 0)
    if (pose.carve != null) pose.carve = -pose.carve
  }
  const slide = pose.slide || 0
  v.mesh.position.set(v.x + slide * Math.cos(v.yaw), v.y, v.z - slide * Math.sin(v.yaw))
  const roll = pose.flip || pose.roll || .32 * (pose.carve || 0)
  v.mesh.rotation.set(pose.pitch || 0, v.yaw + (pose.yaw || 0) + (pose.deckYaw || 0), roll, 'YXZ')
}
