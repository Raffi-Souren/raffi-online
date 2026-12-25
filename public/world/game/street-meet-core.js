export function raceFormat(event) {
  return event.cars + ' cars · ' + (event.laps > 1 ? event.laps + ' laps' : 'Sprint') + ' · $' + event.prize
}

export function nearestMeet(events, position) {
  let near = null, limit = 130 * 130
  for (const event of events) {
    const d2 = (position.x - event.at.x) ** 2 + (position.z - event.at.z) ** 2
    if (d2 < limit) {
      near = event
      limit = d2
    }
  }
  return near
}

export function canLineUp(distance, current, home) {
  const car = current || home
  return distance <= (current ? 26 : 14) && car?.kind === 'car' && !car.missionId && !(car.damage >= 1) &&
    (!!current || (!car.occupied && !car.traffic))
}
