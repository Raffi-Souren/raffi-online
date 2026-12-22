/** Two untimed counter games. Only finished orders and sales are remembered,
 * using the same notebook the regulars already keep. No inventory or payment. */
import { currentHour, data, state } from '../engine/state.js'
import { playSfx } from '../engine/audio.js'
import { gigSnapshot } from './gigs.js'
import { openPanel, panelButton, panelOpen } from './panel.js'
import { noteRegular, registerActivity, regularMemory, scoreRegular, talkToRegular } from './regulars.js'
import { deliOrder, fillings, makeSale, neighborsFree, saleFor, stackLayer } from './bedford-neighbors-core.js'

const ready = () => !panelOpen() && neighborsFree(state, gigSnapshot())
const nameOf = id => data.regulars.people.find(person => person.id === id).name
const titleCase = word => word[0].toUpperCase() + word.slice(1)

export function initNeighbors() {
  registerActivity('sunrise-deli', openDeli, ready)
  registerActivity('stoop-sale', openSale, ready)
}

/** Use the panel's own keyboard, touch and controller handling. Arrows also
 * move between choices, including on the illustrated buttons on the stoop. */
function counter(id, place, title, host) {
  function move(key) {
    const delta = { left: -1, up: -1, right: 1, down: 1 }[key]
    if (!delta) return false
    const buttons = [...panel.root.querySelectorAll('button:enabled')]
    const index = buttons.indexOf(document.activeElement)
    buttons[(index + delta + buttons.length) % buttons.length].focus({ preventScroll: true })
    return true
  }
  const panel = openPanel({
    id, place, title,
    onPad: (key, down) => down && move(key),
    onKey: (event, down) => down && event.key.startsWith('Arrow') && move(event.key.slice(5).toLowerCase()),
  })
  panel.root.classList.add('bedford-counter')
  // Keep their conversation available even when they offer something to do.
  const chat = panelButton({ id: 'neighbor-chat', label: 'Chat', onPress() { panel.close(); talkToRegular(host) } })
  panel.root.querySelector('header').insertBefore(chat, panel.root.querySelector('.panel-exit'))
  return panel
}

function finish(panel, number, line, next, more) {
  playSfx('ui-confirm')
  panel.title(number)
  panel.say('“' + line + '”')
  const actions = panel.buttons([
    { id: 'neighbor-next', label: next, primary: true, onPress: more },
    { id: 'neighbor-done', label: 'Head out', onPress: panel.close },
  ])
  actions['neighbor-next'].focus({ preventScroll: true })
}

function openDeli() {
  if (!ready()) return
  const panel = counter('sunrise-deli', 'Sunrise Deli · Amina', 'Build a roll', 'amina')
  let order
  const draw = () => {
    const layers = order.layers.slice(0, order.stacked)
    const ticket = order.layers.map((name, i) =>
      '<li class="' + (i < order.stacked ? 'packed' : '') + '">' + titleCase(name) + '</li>').join('')
    panel.stage.innerHTML = `
      <article class="deli-ticket">
        <b>${nameOf(order.customer)} · ${order.late ? 'Late shift' : 'Day shift'}</b>
        ${order.request ? '<p>“' + order.request + '”</p>' : '<ol>' + ticket + '</ol>'}
      </article>
      <div class="deli-board" aria-hidden="true">
        <div class="roll-base"></div>
        ${layers.map(name => '<div class="roll-' + name + '"></div>').join('')}
        ${order.done ? '<div class="roll-top"></div>' : ''}
      </div>`
  }

  function add(filling) {
    if (order.done) return
    const next = stackLayer(order, filling)
    if (next === order) {
      panel.say('“Hold the ' + filling + '. ' + titleCase(order.layers[order.stacked]) + ' goes on next.”')
      return
    }
    order = next
    draw()
    if (!order.done) {
      playSfx('ui-blip', { rate: .62 + .12 * order.stacked, gain: .75 })
      panel.say(titleCase(filling) + ' on. ' + (order.layers.length - order.stacked) + ' left on the ticket.')
      return
    }
    const served = scoreRegular('amina', 'orders')
    noteRegular(order.customer, 'sunrise')
    finish(panel, 'Roll #' + served + ' wrapped', order.story, 'Next order', nextOrder)
  }

  function nextOrder() {
    const count = regularMemory('amina').score.orders || 0
    order = deliOrder(count, currentHour())
    panel.title('Build a roll')
    panel.say(order.request ? '“They’re calling it out now. Stack from the bottom up.”' : '“Start with the first ingredient on the ticket. I’ll wrap it.”')
    draw()
    panel.buttons(fillings.map(name => ({ id: 'deli-' + name, label: titleCase(name), onPress: () => add(name) })))
  }
  nextOrder()
}

// A handful of pieces from Walt and Lorna's apartment. Each is drawn
// directly on its button, so the object and the tap target are the same.
const ink = {
  lamp: '<path fill="#447b68" d="M42 41h6v29h16v6H26v-6h16z"/><path fill="#ed9445" d="M26 9h38l12 35H14z"/><path d="M57 44v15M35 13l-5 27M46 13v27M56 13l6 27"/>',
  radio: '<path d="M26 31L71 5"/><rect fill="#409486" x="6" y="26" width="78" height="45" rx="7"/><circle fill="#fbe1ad" cx="31" cy="49" r="16"/><path d="M23 40v18m8-21v24m8-21v18M55 37h21M60 34v6"/><circle fill="#f6b254" cx="65" cy="55" r="8"/>',
  kettle: '<path fill="none" stroke-width="6" d="M28 38Q46 -15 69 38"/><path fill="#d95740" d="M34 30h28q15 15 11 40H25L8 35h11l9 10z"/><path d="M31 31h34m-17 0v-6M27 62h43"/>',
  clock: '<path d="M30 61l-7 13m37-13 7 13"/><path fill="#c35e4a" d="M10 27Q7 4 32 11zm70 0Q83 4 58 11z"/><circle fill="#f9e9bf" cx="45" cy="42" r="26"/><path d="M45 23v4m15 15h4m-19 15v4M26 42h4m15-11v11l-8 5"/>',
  toaster: '<path fill="#e7ad5b" d="M21 40V24Q9 8 39 10q22-1 14 14v16z"/><rect x="10" y="32" width="68" height="40" rx="9" fill="#90b4c8"/><path d="M19 40h26m18 0v23m-6-16h12M19 72v5m48-5v5"/>',
}
function openSale() {
  if (!ready()) return
  const panel = counter('stoop-sale', 'Stoop sale · Lorna', 'Find a match', 'lorna')
  let sale
  function pick(item) {
    if (sale.done) return
    const next = makeSale(sale, item)
    if (next === sale) {
      panel.say('“Keep the ' + item + ' on the table. Try a different piece.”')
      return
    }
    sale = next
    const sold = scoreRegular('lorna', 'sales')
    noteRegular(sale.customer, 'stoop-' + item)
    for (const button of panel.stage.querySelectorAll('button')) {
      button.disabled = true
      button.classList.toggle('sold', button.id === 'sale-' + item)
    }
    finish(panel, 'Sale #' + sold + ' · $' + sale.dollars + ' for Lorna', sale.story, 'Next shopper', nextShopper)
  }

  function nextShopper() {
    sale = saleFor(regularMemory('lorna').score.sales || 0)
    panel.title('Find a match')
    panel.say('“Which one should I put aside?”')
    panel.stage.innerHTML = `<p><b>${nameOf(sale.customer)}</b> “${sale.ask}”</p><div class="sale-table"></div>`
    const table = panel.stage.querySelector('.sale-table')
    for (const item of sale.options) {
      const name = titleCase(item) + (item === 'lamp' ? ' $2' : ' $1')
      table.append(panelButton({
        id: 'sale-' + item, label: name,
        html: '<svg aria-hidden="true" viewBox="0 0 90 82">' + ink[item] + '</svg><span>' + name + '</span>',
        onPress: () => pick(item),
      }))
    }
    panel.buttons([])
    table.firstElementChild.focus({ preventScroll: true })
  }
  nextShopper()
}
