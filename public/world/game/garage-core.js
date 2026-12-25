/** Crib ownership lives with the wallet. An empty parts list is a stock car.
 * The starter is implicit so earlier saves need no migration. */
const STARTER = 'grand-tourer'
export const GARAGE_CARS = [
  { id: 'compact', price: 45 },
  { id: 'pickup', price: 60 },
  { id: 'coupe-sport', price: 100 },
]
export const GARAGE_PARTS = [
  { id: 'intake', name: 'Intake', price: 25, detail: '+10% acceleration', stat: 'accel', factor: 1.10 },
  { id: 'brakes', name: 'Sport brakes', price: 20, detail: '+12% braking', stat: 'brake', factor: 1.12 },
  { id: 'gearing', name: 'Tall gears', price: 35, detail: '+8% top speed', stat: 'topSpeed', factor: 1.08 },
]
const slotIds = [STARTER, ...GARAGE_CARS.map(car => car.id)]

export function garageId(ride) {
  if (ride?.id === 'crib-car') return STARTER
  return GARAGE_CARS.find(car => 'garage-' + car.id === ride?.id)?.id || ''
}

export function readGarage(raw) {
  const garage = {}
  for (const id of slotIds) {
    if (!Array.isArray(raw?.[id])) continue
    garage[id] = GARAGE_PARTS.filter(part => raw[id].includes(part.id)).map(part => part.id)
  }
  return garage
}

export function garageOwns(profile, id) {
  return id === STARTER || (slotIds.includes(id) && Array.isArray(profile?.garage?.[id]))
}

export function garageHas(profile, id, partId) {
  return garageOwns(profile, id) && !!profile?.garage?.[id]?.includes(partId)
}

export function garageOffer(profile, id, partId) {
  if (partId === '') return !garageOwns(profile, id) && GARAGE_CARS.find(car => car.id === id)
  return garageOwns(profile, id) && !garageHas(profile, id, partId) && GARAGE_PARTS.find(part => part.id === partId)
}

/** Start from the archetype every time. Never tune a borrowed ride, change
 * the shared archetype or stack parts again on a second trip to the garage. */
export function garageHandling(profile, id, base) {
  if (!slotIds.includes(id)) return base
  const handling = { ...base }
  // The short compact turns tight, the pickup has mass and the sport coupe
  // trades the starter's launch for more speed on the expressway.
  if (id === 'coupe-sport') handling.topSpeed = 47
  for (const part of GARAGE_PARTS) {
    if (garageHas(profile, id, part.id)) handling[part.stat] *= part.factor
  }
  return handling
}
