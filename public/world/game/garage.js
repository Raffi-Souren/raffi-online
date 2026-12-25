import { data, bus } from '../engine/state.js'
import { paintVehicle } from '../gen/vehicles.js'
import { buyGarage, lifeProfile, pay, walletCash } from './life.js'
import { garageHandling, garageHas, garageId, garageOwns, GARAGE_CARS, GARAGE_PARTS } from './garage-core.js'
import { callCar, fitGarageParts, repairPrice } from './garage-delivery.js'
import { garagePreview } from './garage-preview.js'
import { repairCar } from './car-damage.js'

const roles = {
  'grand-tourer': 'Quick off the line',
  compact: 'Tight turns on side streets',
  pickup: 'Heavyweight for contact',
  'coupe-sport': 'Long straights on the Expressway',
}
const mph = handling => Math.round(handling.topSpeed * 2.237)

// Browse without spawning a car, touching the wallet or repainting the one
// you drove in. The same selected ride leaves the shop or takes the grid.
export function initGarageShop(dialog, world, drive) {
  const get = id => dialog.querySelector('#garage-' + id)
  const note = get('note')
  const preview = get('showroom')
  preview.innerHTML = `
    <div class="garage-counter"><span id="garage-series"></span><strong id="garage-wallet"></strong></div>
    <div class="garage-bay">
      <button id="garage-prev" type="button" aria-label="Previous car">‹</button>
      <div id="garage-art"></div>
      <button id="garage-next" type="button" aria-label="Next car">›</button>
    </div>
    <h3 id="garage-car"></h3>
    <p id="garage-stats"></p>
    <div class="garage-actions">
      <button type="button" id="garage-buy"></button>
      <button type="button" id="garage-drive">Drive out</button>
      <button type="button" id="garage-repair"></button>
    </div>`
  let choices, index, confirm = null
  const choice = () => choices[index]
  const status = text => { note.textContent = text }
  function render(message) {
    const cash = walletCash(), profile = lifeProfile()
    const { id, model, car, price } = choice()
    const owned = garageOwns(profile, id)
    const arch = data.vehicles.archetypes[model]
    const handling = id ? garageHandling(profile, id, arch.handling) : car.handling
    const cost = repairPrice(car?.damage)
    const ready = !id || owned
    const mine = owned ? (id === 'grand-tourer' ? 'Starter' : 'Owned') : id ? 'For sale' : 'Current ride'
    get('series').textContent = (index + 1) + ' / ' + choices.length + '   ·   ' + mine
    get('wallet').textContent = '$' + cash + ' available'
    get('art').innerHTML = garagePreview(model, arch, ...(car?.mesh.userData.paint || []))
    get('car').textContent = car?.label || arch.label
    get('stats').textContent = mph(handling) + ' mph · ' + (roles[id] || 'Visiting the shop')
    get('buy').hidden = ready
    get('buy').disabled = !ready && cash < price
    get('buy').textContent = (confirm === 'car' ? 'Confirm · $' : 'Buy · $') + (price || 0)
    get('drive').hidden = !ready
    get('drive').disabled = car?.damage >= 1
    get('repair').hidden = !cost
    get('repair').disabled = cash < cost
    get('repair').textContent = (confirm === 'repair' ? 'Confirm · $' : 'Repair · $') + cost
    get('parts').hidden = !owned
    get('finish').hidden = !ready
    get('runs').hidden = !ready || car?.damage >= 1
    for (const part of GARAGE_PARTS) {
      const button = get('part-' + part.id)
      const installed = garageHas(profile, id, part.id)
      button.disabled = installed || cash < part.price
      button.querySelector('b').textContent = installed ? 'Fitted' : (confirm === part.id ? 'Confirm $' : '$') + part.price
    }
    status(message || (!ready ? (cash < price ? '$' + (price - cash) + ' short. Win a street race or pick up a gig.' :
      'Buy once and keep this car in the Crib Garage.') :
      cost ? 'Bodywork ' + Math.floor((1 - car.damage) * 100) + '%. Free repairs at the turquoise wrenches.' :
      owned ? 'Parts stay on this car. Paint and street tires last this visit.' : 'Buy a car to keep performance parts.'))
  }
  function select(next) {
    index = (next + choices.length) % choices.length
    confirm = null
    render()
  }
  function purchase(key) {
    const { id, car } = choice()
    const part = GARAGE_PARTS.find(p => p.id === key)
    const label = part?.name || (key === 'repair' ? 'Bodywork' : data.vehicles.archetypes[id].label)
    if (confirm !== key) {
      confirm = key
      return render('Confirm ' + label + ' or choose another option.')
    }
    confirm = null
    if (key === 'repair') {
      const cost = repairPrice(car.damage)
      if (!cost || !pay(cost, 'Repair')) return render()
      repairCar(car)
    } else {
      if (!buyGarage(id, part?.id)) return render()
      if (car) fitGarageParts(car, lifeProfile())
    }
    bus.emit('sfx', 'ui-confirm')
    render(label + (part ? ' fitted.' : key === 'repair' ? ' restored.' : ' is yours. Drive out or pick a race below.'))
  }
  function take(deliver = false) {
    const selected = choice()
    if (selected.id && selected.car) fitGarageParts(selected.car, lifeProfile())
    if (selected.id && (deliver || !selected.car)) {
      const ride = callCar({ ...world, profile: lifeProfile() }, selected.id)
      if (!ride) {
        status('The forecourt is full. Clear a space and try again.')
        return null
      }
      selected.car = ride
    }
    return selected.car
  }
  get('prev').addEventListener('click', () => select(index - 1))
  get('next').addEventListener('click', () => select(index + 1))
  get('buy').addEventListener('click', () => purchase('car'))
  get('repair').addEventListener('click', () => purchase('repair'))
  get('drive').addEventListener('click', () => {
    const car = take(true)
    if (car) drive(car)
  })
  for (const part of GARAGE_PARTS) {
    const button = document.createElement('button')
    button.id = 'garage-part-' + part.id
    button.type = 'button'
    button.innerHTML = '<span>' + part.name + '<small>' + part.detail + '</small></span><b></b>'
    button.addEventListener('click', () => purchase(part.id))
    get('parts').append(button)
  }
  for (const [name, body, roof] of data.world.sideActivities.paints) {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = name
    button.style.borderBottom = '4px solid ' + body
    button.addEventListener('click', () => {
      confirm = null
      const car = take()
      if (!car) return
      paintVehicle(car.mesh, body, roof)
      render(name + ' applied.')
    })
    get('paints').append(button)
  }
  get('tune').addEventListener('click', () => {
    confirm = null
    const car = take()
    if (!car) return
    car.streetTires = true
    fitGarageParts(car, lifeProfile())
    render('Street tires fitted. More grip and steering at speed.')
  })
  return {
    take,
    open(current) {
      choices = [{ id: 'grand-tourer' }, ...GARAGE_CARS].map(({ id, price }) =>
        ({ id, model: id, price, car: world.vehicles.find(v => garageId(v) === id) }))
      if (current && !garageId(current)) choices.unshift({ id: '', model: current.archetypeId, car: current })
      select(Math.max(0, choices.findIndex(item => item.car === current)))
    },
  }
}
