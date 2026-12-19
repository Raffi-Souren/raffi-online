/** Ambient walkers. Solve the most immediate crossing first, in either
 * direction of travel. A centred walker commits to one side of the car. */
export function streetReflex(person, cars, horn = null) {
  let best = Infinity, burst = null
  for (const car of cars) {
    if (!(Math.abs(car.speed) > 5) || car.width < 1.2 || car.length < 2 || Math.abs(car.y || 0) > 2.2) continue
    const x = person.x - car.x, z = person.z - car.z
    if (x * x + z * z > 149) continue
    const sin = Math.sin(car.yaw), cos = Math.cos(car.yaw)
    const ahead = (x * sin + z * cos) * Math.sign(car.speed)
    const side = x * cos - z * sin
    const time = ahead / Math.abs(car.speed)
    if (ahead <= 0 || ahead >= 12 || Math.abs(side) >= 2.2 || time >= best) continue
    best = time
    const sign = Math.sign(side) || (person.phase < Math.PI ? -1 : 1)
    burst = { target: 'clear-lane', dx: cos * sign, dz: -sin * sign, speed: 4.2, duration: .35 }
  }
  if (burst || !horn) return burst
  const x = person.x - horn.x, z = person.z - horn.z, d = Math.hypot(x, z)
  if (d < .01 || d >= 9 || Math.abs(horn.y || 0) > 2.2) return null
  return { target: 'horn', dx: x / d, dz: z / d, speed: 1.2, duration: .36 }
}
