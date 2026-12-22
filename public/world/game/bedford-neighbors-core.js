/** Optional street work. The city stands still at the counter and the stoop.
 * Only completed orders/sales advance the line, in the existing regulars save. */
export function neighborsFree(state, busy) {
  return state.mode === 'foot' && !state.interior && !state.mission.active && !busy && state.compliance.tier === 0
}

export const fillings = ['egg', 'cheese', 'bacon', 'tomato']

// Day and overnight orders. Read each ticket from the bottom of the roll up.
const orders = [
  ['otis', 'egg cheese bacon', 'bacon egg cheese', 'One hand on his roll, one on his tiles.'],
  ['lorna', 'tomato egg cheese', 'cheese egg tomato', 'I’ll run it two doors down before the cheese sets.'],
  ['winston', 'bacon tomato egg', 'egg tomato bacon', 'Two napkins. He’s eating this on the train.'],
  ['bea', 'cheese bacon tomato', 'tomato cheese bacon', 'In a bag for Bea. Record sleeves hate grease.'],
  ['lonnie', 'egg bacon cheese tomato', 'bacon cheese tomato egg', 'That’ll hold him through the second set.'],
]

/** A familiar face changes their order after the first round. */
export function deliOrder(served, hour) {
  const [customer, day, night, story] = orders[served % orders.length]
  const late = hour >= 22 || hour < 6
  const base = (late ? night : day).split(' ')
  const shift = Math.floor(served / orders.length) % base.length
  const layers = [...base.slice(shift), ...base.slice(0, shift)]
  // Amina writes the first two out for you. Then the customers call
  // their own orders, and they don't always say the bottom layer first.
  const [bottom, second, third, top] = layers
  const request = served < 2 ? '' : top
    ? `Start with ${bottom}, finish with ${top}. Put the ${third} on the ${second}.`
    : `Put the ${second} between the ${bottom} and the ${third}. The ${bottom} goes first.`
  return { customer, late, layers, request, story, stacked: 0, done: false }
}

/** Leave the roll exactly as it was on a miss. No timer, discard or charge. */
export function stackLayer(order, filling) {
  if (order.done || filling !== order.layers[order.stacked]) return order
  const stacked = order.stacked + 1
  return { ...order, stacked, done: stacked === order.layers.length }
}

const goods = [
  { item: 'lamp', customer: 'bea', ask: 'I need both hands to read the tiny numbers on a record. That corner gets dark.', story: 'Walt wrote half the songs in this house under that shade.' },
  { item: 'clock', customer: 'otis', ask: 'I keep sleeping through the first bus. Give me something loud with two hands.', story: 'He used to set both bells to ring halfway through Walt’s piano solo.' },
  { item: 'radio', customer: 'winston', ask: 'I miss the late show. I want the whole dial in my coat pocket.', story: 'We heard our first single on that thing. Walt called the station to check.' },
  { item: 'kettle', customer: 'lonnie', ask: 'I want a cup of tea after rehearsal. Something that whistles back at me.', story: 'It still hits the high note. Never could get it to stop.' },
  { item: 'toaster', customer: 'amina', ask: 'Two slices of rye, golden on both sides. I need my griddle free for eggs.', story: 'That one’s outlived two landlords and a marriage. Not mine.' },
]

// A second set of shoppers has a different use for the same kind of find.
const nextSaturday = [
  { item: 'kettle', customer: 'bea', ask: 'Dad made tea every time someone bought a record. What can I put on the stove?', story: 'A bag of mint in the box too. Picked it in Otis’s yard.' },
  { item: 'lamp', customer: 'otis', ask: 'Nobody can tell a five from a six after sunset. What’ll get the table through one more round?', story: 'I’ll throw in a long cord. He can run it right out my window.' },
  { item: 'clock', customer: 'amina', ask: 'Wake me up before the bread truck gets here. I sleep right through the horn.', story: 'You have to wind this one. The whole building used to hear it.' },
  { item: 'toaster', customer: 'winston', ask: 'I’ve got butter, bread, an outlet and four minutes before the train.', story: 'Lower the lever gently. The springs have opinions.' },
  { item: 'radio', customer: 'lonnie', ask: 'They’re playing my song on FM tonight. Can you find me something with an antenna?', story: 'He can keep the batteries. I want to hear that song too.' },
]

/** Each trip through the sale changes the neighbours on either side of a find. */
export function saleFor(sold) {
  const table = Math.floor(sold / goods.length) % 2 ? nextSaturday : goods
  const index = sold % table.length
  const pick = table[index]
  const step = 1 + Math.floor(sold / goods.length) % 2
  const options = [0, 1, 2].map(i => table[(index + ((i + sold + 1) % 3) * step) % table.length].item)
  return { ...pick, options, dollars: pick.item === 'lamp' ? 2 : 1, done: false }
}

export function makeSale(sale, item) {
  if (sale.done || item !== sale.item) return sale
  return { ...sale, done: true }
}
