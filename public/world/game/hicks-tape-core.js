// The TV shows the last personal best. The grid can replay any chassis's
// best without reading a campaign slot or loading a second vehicle.
export const HICKS_TAPE = 'raffi-world:hicks:tape:v1'

/** @typedef {{car:string, label:string, time:number, split:number, frames:number[][]}} HicksTape */

// 10 Hz on the simulation clock, plus the exact timing beam. Store integer
// milliseconds, centimetres from the grid, wrapped milliradians and a brake bit.
export function sampleHook(run, car) {
  const { frames, course, elapsed, stage } = run
  const ms = Math.round(elapsed * 1000)
  const last = frames[frames.length - 1][0]
  if (stage !== 'finish' && ms - last < 100) return
  if (ms === last) frames.pop() // finish within half a millisecond of a sample
  const yaw = Math.atan2(Math.sin(car.yaw), Math.cos(car.yaw))
  frames.push([ms, Math.round(100 * (run.x - course.x)), Math.round(100 * (run.z - course.grid)),
    Math.round(1000 * yaw), car.brakePressure > .05 ? 1 : 0])
}

/** @param {string|null} raw
 * @returns {HicksTape|null} */
export function readHicksTape(raw) {
  if (!raw || raw.length > 32768) return null
  try {
    const { car, label, time, split, frames } = JSON.parse(raw)
    if (typeof car !== 'string' || !/^[a-z][a-z0-9-]{0,39}$/.test(car) ||
        typeof label !== 'string' || !label.trim() || label.length > 48 ||
        !Number.isFinite(time) || !Number.isFinite(split) || split <= 0 || split >= time || time > 90 ||
        !Array.isArray(frames) || frames.length < 3 || frames.length > 902) return null
    let previous = -1, farthest = 0
    for (const f of frames) {
      if (!Array.isArray(f) || f.length !== 5 || !f.every(Number.isInteger)) return null
      const [ms, x, z, yaw, brake] = f
      if (ms <= previous || Math.abs(x) > 1700 || z < -100 || z > 9800 ||
          Math.abs(yaw) > 3142 || (brake !== 0 && brake !== 1)) return null
      previous = ms
      farthest = Math.max(farthest, z)
    }
    if (frames[0].some(value => value !== 0) || previous !== Math.round(time * 1000) ||
        frames[frames.length - 1][2] !== 0 || farthest < 8100) return null
    return { car, label, time, split, frames }
  } catch { return null }
}

/** Seek in either direction. Steering across ±π must take the short way.
 * @param {HicksTape} tape
 * @param {number} seconds */
export function tapePose({ frames, time }, seconds) {
  const end = frames[frames.length - 1][0]
  const ms = seconds >= time ? end : Math.max(0, Math.min(seconds * 1000, end))
  let left = 0, right = frames.length - 1
  while (right > left + 1) {
    const mid = (left + right) >> 1
    if (frames[mid][0] <= ms) left = mid
    else right = mid
  }
  const a = frames[left], b = frames[right]
  const t = (ms - a[0]) / (b[0] - a[0])
  const delta = (b[3] - a[3]) / 1000
  return {
    x: (a[1] + (b[1] - a[1]) * t) / 100,
    z: (a[2] + (b[2] - a[2]) * t) / 100,
    yaw: a[3] / 1000 + t * Math.atan2(Math.sin(delta), Math.cos(delta)),
    brake: !!(t === 1 ? b : a)[4],
  }
}
