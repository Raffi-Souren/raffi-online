/** Bounded local detours for a sidewalk errand blocked by solid street geometry. */
export function pedestrianDetour(from, goal, clear, { cell = .8, limit = 320 } = {}) {
  const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z)
  if (distance(from,goal)>70 || !clear(goal,goal)) return null
  if (clear(from,goal)) return [goal]
  const start={x:from.x,z:from.z,ix:0,iz:0,g:0,parent:null}, open=[start], best=new Map([['0,0',0]])
  let visited=0
  while(open.length && visited++<limit){
    open.sort((a,b)=>a.g+distance(a,goal)-b.g-distance(b,goal))
    const current=open.shift()
    if(distance(current,goal)<cell*1.5 && clear(current,goal)){
      const path=[goal];for(let n=current;n.parent;n=n.parent)path.unshift({x:n.x,z:n.z})
      return path
    }
    for(const [ix,iz] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]]){
      const next={ix:current.ix+ix,iz:current.iz+iz,parent:current,g:current.g+Math.hypot(ix,iz)*cell}
      next.x=from.x+next.ix*cell;next.z=from.z+next.iz*cell
      const key=next.ix+','+next.iz
      if((best.get(key)??Infinity)<=next.g || !clear(current,next))continue
      best.set(key,next.g);open.push(next)
    }
  }
  return null
}

/**
 * Making room for the police: below `moving` m/s a unit counts as standing
 * still and people want `margin` metres past its reach; one on the move only
 * wants its path clear, `path` metres either side; a step is `least` to `most`.
 */
export const MAKE_ROOM = { moving: 1, margin: 0.8, path: 3.5, least: 1, most: 8 }

/**
 * How clear of a police unit (pursuit-core's nearestPoliceThreat: { x, z,
 * yaw, speed, reach }) someone at `from` is, and how clear they want to be.
 * A unit standing still wants room all round, a little past its reach; one
 * on the move only wants its path clear, `path` metres either side of the
 * way it is heading. `side`: which side of that path they are on.
 */
export function roomFrom(from, unit, { moving = MAKE_ROOM.moving, margin = MAKE_ROOM.margin, path = MAKE_ROOM.path } = {}) {
  const rx = from.x - unit.x, rz = from.z - unit.z
  if (Math.abs(unit.speed || 0) >= moving && Number.isFinite(unit.yaw)) {
    const hx = Math.sin(unit.yaw), hz = Math.cos(unit.yaw), lateral = rx * hz - rz * hx
    return { moving: true, clear: Math.abs(lateral), want: path, side: lateral >= 0 ? 1 : -1, hx, hz }
  }
  return { moving: false, clear: Math.hypot(rx, rz), want: (unit.reach || 0) + margin }
}

/**
 * Where to step to make room for a police unit: straight away from one
 * standing still, square out of the path of one on the move, far enough to
 * be as clear as roomFrom wants (a step of `least` to `most` metres). Where
 * a wall or a parked car is in the way, the nearest turn off that line that
 * gets clearest instead. `walk(from, to)`: where someone heading from → to
 * actually ends up; what comes back is always such a point, so never a goal
 * inside a building.
 */
export function stepAside(from, unit, walk, { least = MAKE_ROOM.least, most = MAKE_ROOM.most, ...room } = {}) {
  const now = roomFrom(from, unit, room)
  let ax, az
  if (now.moving) { ax = now.hz * now.side; az = -now.hx * now.side } else if (now.clear > 1e-3) { ax = (from.x - unit.x) / now.clear; az = (from.z - unit.z) / now.clear } else { ax = 1; az = 0 }
  const step = Math.max(least, Math.min(most, now.want - now.clear))
  // Off a path, never back across it; off a unit standing still, never back toward it.
  const turns = now.moving ? [0, 0.5, -0.5, 1, -1] : [0, 0.5, -0.5, 1, -1, 1.5, -1.5]
  let best = null, bestClear = -Infinity
  for (const turn of turns) {
    const c = Math.cos(turn), s = Math.sin(turn)
    const end = walk(from, { x: from.x + (ax * c - az * s) * step, z: from.z + (ax * s + az * c) * step })
    const clear = roomFrom(end, unit, room).clear
    if (clear >= now.want - 0.05) return { x: end.x, z: end.z }
    if (clear > bestClear + 1e-6) { bestClear = clear; best = end }
  }
  return { x: best.x, z: best.z }
}
