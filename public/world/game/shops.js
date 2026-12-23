/**
 * RAFFI WORLD — inside the shops: the racks, the consignment corner, Dre's
 * chair and the mirror (each a `spots` entry on the room in world.json).
 * One panel lists what is on offer or what you own; buying pays from the
 * wallet and dresses Raf straight away. A cut at the barber leaves you
 * fresh for a while: gig crowds tip more (gigs.js) and people notice.
 */
import { state, data, bus } from '../engine/state.js'
import { LOOK_SLOTS } from '../engine/player-look-core.js'
import { stockFor, wearableFor, buyPiece, wear, currentLook } from './wardrobe.js'
import { npcActivitySnapshot } from './npc-sim.js'
import { lifeProfile, pay } from './life.js'
import { openRunway, runwayInvite } from './runway.js'
import { toast } from './hud.js'

const SLOT_NAMES = { top: 'Tops', tee: 'Tees', bottom: 'Bottoms', shoes: 'Shoes', cap: 'Hats', glasses: 'Glasses', hair: 'Hair', beard: 'Beard' }
const PANELS = {
  thrift: { title: 'Atlantic Ave Thrift', note: 'The racks. Everything’s been washed. Mostly.' },
  consignment: { title: 'Consignment corner', note: 'Runway pieces off somebody else’s rack, priced like it.' },
  barber: { title: 'Fresh Line Barbers', note: 'Dre’s chair. A cut leaves you fresh: gig crowds tip more for a while.' },
  mirror: { title: 'The mirror', note: 'Change into anything you own.' },
}
const DRE = ['What we doing today?', 'Same as last time, or we switching it up?', 'I can see that line-up from the door, bro. Sit.', 'Hold still. Art takes time.']
let deps = null
let els = {}
let open = null
let nextCompliment = 0
let lines = 0

export function initShops(options) {
  deps = options
  const $ = (id) => document.getElementById(id)
  els = { root: $('shop-menu'), title: $('shop-title'), note: $('shop-note'), result: $('shop-result'), items: $('shop-items'), close: $('shop-close') }
  els.close?.addEventListener('click', () => deps.close())
  els.root?.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') { event.preventDefault(); deps.close() }
  })
}

/** The context action at a shop spot, on foot inside its room. */
export function shopContext() {
  const room = state.interior
  if (!room?.spots?.length || state.mode !== 'foot') return null
  let best = null, bestDistance = Infinity
  for (const spot of room.spots) {
    if (!PANELS[spot.kind]) continue
    const distance = Math.hypot(spot.x - state.player.x, spot.z - state.player.z)
    if (distance <= spot.radius && distance < bestDistance) { best = spot; bestDistance = distance }
  }
  return best && { x: best.x, z: best.z, radius: best.radius, kind: 'shop', key: 'E', label: best.label, prompt: best.prompt, target: best.kind }
}

export function openShop(kind) {
  if (!PANELS[kind] || !els.root) return false
  open = kind
  els.result.textContent = kind === 'barber' ? `DRE: “${DRE[lines++ % DRE.length]}”` : ''
  render()
  els.root.classList.remove('hidden')
  els.close?.focus({ preventScroll: true })
  return true
}

export function hideShop() {
  open = null
  els.root?.classList.add('hidden')
}

export function isShopOpen() {
  return open !== null
}

function row(name, detail, action, { pressed = false, disabled = false } = {}) {
  const button = document.createElement('button')
  button.type = 'button'
  const title = document.createElement('strong')
  title.textContent = name
  const note = document.createElement('span')
  note.textContent = detail
  button.append(title, note)
  if (pressed) button.setAttribute('aria-pressed', 'true')
  button.disabled = disabled
  button.addEventListener('click', action)
  return button
}

function section(label) {
  const heading = document.createElement('h3')
  heading.textContent = label
  els.items.append(heading)
  const grid = document.createElement('div')
  grid.className = 'shop-grid'
  els.items.append(grid)
  return grid
}

function render() {
  const panel = PANELS[open]
  els.title.textContent = panel.title
  els.note.textContent = `${panel.note} · Wallet $${lifeProfile().cash.toLocaleString('en-US')}`
  els.items.innerHTML = ''
  const look = currentLook()
  if (open === 'thrift' || open === 'consignment') {
    section('After hours').append(row('First Fitting · Fashion show', runwayInvite(), () => openRunway(render)))
  }
  if (open === 'mirror') {
    for (const slot of LOOK_SLOTS) {
      const pieces = wearableFor(slot)
      if (pieces.length < 2) continue
      const grid = section(SLOT_NAMES[slot])
      for (const piece of pieces) {
        const wearing = look[slot] === piece.id
        grid.append(row(piece.name, wearing ? 'Wearing' : 'Put on', () => { wear(slot, piece.id); els.result.textContent = `Changed into: ${piece.name}.`; render() }, { pressed: wearing }))
      }
    }
    return
  }
  const stock = stockFor(open)
  // The barber also does the free basics: back to natural, and the beard.
  if (open === 'barber') {
    for (const slot of ['hair', 'beard']) for (const piece of wearableFor(slot)) if (!stock.some((item) => item.slot === slot && item.id === piece.id)) stock.unshift({ slot, id: piece.id, name: piece.name, price: 0, owned: true })
  }
  const bySlot = new Map()
  for (const item of stock) (bySlot.get(item.slot) || bySlot.set(item.slot, []).get(item.slot)).push(item)
  for (const [slot, list] of bySlot) {
    const grid = section(SLOT_NAMES[slot])
    for (const item of list) {
      const wearing = look[slot] === item.id
      // A cut is paid for every time you sit down.
      const cut = open === 'barber' && slot === 'hair' && item.price
      const detail = cut ? (wearing ? `Wearing · $${item.price} to freshen it` : `$${item.price}`) : wearing ? 'Wearing' : item.owned ? 'Yours · put on' : `$${item.price}`
      grid.append(row(item.name, detail, () => choose(item), { pressed: wearing }))
    }
  }
}

function choose(item) {
  const look = currentLook()
  if (open === 'barber' && item.slot === 'hair' && item.price) {
    // Every cut costs, even one you've had before; every cut leaves you fresh.
    const paid = item.owned ? pay(item.price, item.name) && wear('hair', item.id) : buyPiece('barber', 'hair', item.id)
    if (!paid) { els.result.textContent = `DRE: “That’s $${item.price}, bro. Come back when you’re paid.”`; render(); return }
    freshCut()
    els.result.textContent = `DRE: “${item.name}. Look at you. Go get paid.”`
    render()
    return
  }
  if (look[item.slot] === item.id) return
  const bought = !item.owned
  const shop = open === 'mirror' ? null : open
  if (!(shop && buyPiece(shop, item.slot, item.id)) && !wear(item.slot, item.id)) {
    els.result.textContent = bought ? `Not enough cash for the ${item.name.toLowerCase()} yet. Gigs on your phone pay.` : 'That one isn’t yours yet.'
    render()
    return
  }
  if (open === 'barber') els.result.textContent = `DRE: “${item.name}. Clean.”`
  else els.result.textContent = bought ? `Bought: ${item.name}. Wearing it out.` : `Changed into: ${item.name}.`
  render()
}

function freshCut() {
  const fresh = data.looks?.fresh || { seconds: 600, gigBonus: 0.25 }
  state.freshUntil = state.time + fresh.seconds
  toast(`FRESH CUT · gigs tip ${Math.round(fresh.gigBonus * 100)}% more for ${Math.round(fresh.seconds / 60)} min`, 4)
  bus.emit('sfx', 'pickup')
  bus.emit('fresh', { until: state.freshUntil })
}

export function isFresh() {
  return (state.freshUntil || 0) > state.time
}

/** While fresh, now and then someone passing says so. */
export function updateShops() {
  if (!isFresh() || state.interior || state.mode !== 'foot' || state.time < nextCompliment || state.frame % 30 !== 0) return
  const near = npcActivitySnapshot().find((actor) => actor.visible && Math.hypot(actor.x - state.player.x, actor.z - state.player.z) < 3.5)
  if (!near) return
  const compliments = data.looks?.fresh?.compliments || ['Fresh cut!']
  bus.emit('dialogue', { text: compliments[Math.floor(state.time) % compliments.length], label: 'PASSER-BY', accent: '#E8B07A', duration: 2.2 })
  nextCompliment = state.time + 40
}

/** Read-only, for smokes. */
export function shopsSnapshot() {
  return { open, fresh: isFresh(), freshUntil: state.freshUntil || 0, items: open ? [...els.items.querySelectorAll('button')].map((button) => button.textContent) : [] }
}
