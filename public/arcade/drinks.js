// What the bar serves. The page and the 3D room read this one list, so what
// you order is what gets poured. Keep the original IDs for carried glasses.
export const DRINKS = [
  { id: 'scrapheap-amber', name: 'Dogfish Head 60 Minute IPA', short: 'Dogfish', kind: 'beer', style: 'India pale ale',
    note: 'Citrus and pine, with a long hop finish.', game: 'dockyard',
    color: '#ff9a55', serve: 'tap', tap: 0, glass: 'pint', liquid: ['#863b09', '#efa230'], foam: '#fff1d0', head: .019, fizz: 24 },
  { id: 'low-signal-haze', name: 'Guinness Draught', short: 'Guinness', kind: 'beer', style: 'Irish stout',
    note: 'Roasted barley under a creamy head.', game: 'signal-lost',
    color: '#ffd481', serve: 'tap', tap: 1, glass: 'pint', liquid: ['#100605', '#38160d'], foam: '#f6e2b9', head: .021, fizz: 4 },
  { id: 'last-lap-lager', name: 'Peroni Nastro Azzurro', short: 'Peroni', kind: 'beer', style: 'Italian lager',
    note: 'Pale gold with a crisp, dry finish.', game: 'borough-gp',
    color: '#8fdc9f', serve: 'tap', tap: 2, glass: 'pint', liquid: ['#ae680c', '#ffce51'], foam: '#fff8e7', head: .017, fizz: 34 },
  { id: 'test-pressing', name: 'Test Pressing', short: 'Red', kind: 'wine', style: 'Red wine',
    note: 'Only a few were made. Hold it by the edges.', game: 'dead-wax',
    color: '#f0637c', serve: 'bottle', glass: 'wine', liquid: ['#1c0208', '#7c0e26'], foam: '#c34a62', head: 0, fizz: 0,
    bottle: { x: -.21, glass: 0x243a2c, foil: 0x8d1f2f } },
  { id: 'extra-time', name: 'Extra Time', short: 'Orange', kind: 'wine', style: 'Orange wine',
    note: 'White grapes that stayed on after the whistle.', game: 'overtime',
    color: '#ffab5e', serve: 'bottle', glass: 'wine', liquid: ['#9a4a10', '#f79a3c'], foam: '#ffd9a0', head: 0, fizz: 0,
    bottle: { x: -.095, glass: 0xa8651f, foil: 0x2d4f8e } },
  { id: 'stoop-bubbles', name: 'Stoop Bubbles', short: 'Bubbles', kind: 'wine', style: 'Sparkling wine',
    note: 'Opens like a block party: a little, then all at once.', game: 'block-party-brawl',
    color: '#ffe59a', serve: 'bottle', glass: 'flute', liquid: ['#c9a04c', '#ffeaa8'], foam: '#fffbea', head: .003, fizz: 46, pops: true,
    bottle: { x: .095, glass: 0x2f5540, foil: 0xe0b65a } },
  { id: 'egg-cream', name: 'The Egg Cream', short: 'Fizz', kind: 'soft', style: 'No alcohol',
    note: 'Chocolate, milk and seltzer. No egg and no cream.', game: null,
    color: '#e9c39a', serve: 'slide', glass: 'soda', liquid: ['#5b2c14', '#c78552'], foam: '#fff3df', head: .024, fizz: 16, straw: true },
]

// Three is the house limit. The next one comes from the sink.
export const HOUSE_LIMIT = 3
export const WATER = { id: 'tap-water', name: 'Tap Water', short: 'Water', kind: 'water', style: 'On the house',
  note: 'Three is plenty for one night. The machines look best one at a time.', game: null,
  color: '#bfe6ef', serve: 'slide', glass: 'soda', liquid: ['#4d7f8c', '#bfe9f0'], foam: '#e9fbff', head: 0, fizz: 0 }

export const SIPS = 4

const every = [...DRINKS, WATER]
export const drinkById = id => every.find(drink => drink.id === id) || null

const isStrong = drink => drink.kind === 'beer' || drink.kind === 'wine'

/** What the bar really pours for an order, after `strong` beers and wines this visit. */
export function pourFor(id, strong = 0) {
  const drink = drinkById(id)
  return drink && isStrong(drink) && strong >= HOUSE_LIMIT ? WATER : drink
}

/** The visit's count once a drink is served. The water wipes it clean. */
export const countAfter = (drink, strong) => drink === WATER ? 0 : strong + (isStrong(drink) ? 1 : 0)

/** A glass carried between screens: which drink, how full, and where it stands. */
export function readGlass(value) {
  const drink = drinkById(value?.id)
  if (!drink) return null
  const left = Number(value.left)
  return { id: drink.id, left: Number.isFinite(left) ? Math.min(1, Math.max(0, left)) : 1,
    at: typeof value.at === 'string' ? value.at : 'bar' }
}
