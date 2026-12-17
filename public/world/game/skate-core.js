/** Authored park lines, shared by visible rails, collision and trick capture. */
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
const smooth=v=>{v=clamp(v,0,1);return v*v*(3-2*v)}
const POP = .16, FLIGHT = .68, HEIGHT = .57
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
export function catchGrind(ride,trick,rails=[]){
  if(!trick||Math.abs(ride.speed)<1.8)return null
  if (trick.contact || trick.impact > ROUGH_IMPACT || Math.abs(trick.air?.yaw || 0) > .45) return null
  const pose=kickflipPose(trick.t,trick.duration)
  if(pose.u<.65||pose.u>.82)return null
  const heading = ride.yaw + (trick.air?.yaw || 0)
  for(const rail of rails){const p=railProjection(rail,ride.x,ride.z),alignment=Math.sin(heading)*p.tx+Math.cos(heading)*p.tz
    if (p.distance < .62 && p.along > .15 && p.along < p.length - .15 && Math.abs(alignment) > .84) {
      return {
        rail, start: p.along, along: p.along, direction: Math.sign(alignment) * Math.sign(ride.speed),
        speed: Math.max(2, Math.abs(ride.speed)), distance: 0, balance: 0, time: 0,
        rollSpeed: trick.rollSpeed ?? Math.abs(ride.speed),
        warned: false, bankShown: false,
      }
    }
  }
  return null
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
  grind.balance=clamp(grind.balance+(steer*.9+Math.sin(grind.time*2.8)*.17)*dt,-1.2,1.2)
  const done=grind.along<=0||grind.along>=p.length||lostGrind(grind)
  return {done,x:grind.rail.x1+p.tx*grind.along,z:grind.rail.z1+p.tz*grind.along,yaw:Math.atan2(p.tx*grind.direction,p.tz*grind.direction),height:grind.rail.height-.055,points:done?grindPoints(grind):0}
}
