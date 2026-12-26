import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { cinematicQuality } from '../engine/quality-core.js'
import { ARCADE } from '../game/arcade-core.js'
import { catalog } from '../../arcade/catalog.js'
import { DRINKS, HOUSE_LIMIT, SIPS, WATER, countAfter, drinkById, pourFor, readGlass } from '../../arcade/drinks.js'
import { RoundedBoxGeometry } from '../../arcade/kit/RoundedBoxGeometry.js'
import '../../arcade/kit/geometry.js'
import '../../arcade/kit/plan.js'
import '../../arcade/kit/shop.js'
import '../../arcade/kit/design.js'
import '../../arcade/kit/stage.js'
import '../../arcade/kit/taps.js'

const { willowBar: bar, willowCounter, arcadeGeometry, nightPlan, cabinetStudio, machineShop } = globalThis
const T = { ...THREE, RoundedBoxGeometry }
const all = [...DRINKS, WATER]
const z = -4.57
const close = (a, b, slack = 1e-6) => Math.abs(a - b) <= slack

/** The real bar in a bare scene. Everything but the graphics card. */
function openBar(tier = 'performance') {
  const quality = cinematicQuality(tier), plan = nightPlan(arcadeGeometry(T, quality)), scene = new THREE.Scene(), heard = []
  const material = new THREE.MeshBasicMaterial()
  const it = bar.make(T, { scene, quality, drinks: DRINKS, z, say: (action, value) => heard.push([action, value]),
    build(name, draw) {
      const group = new THREE.Group()
      for (const part of plan.assemble(draw)) group.add(Object.assign(new THREE.Mesh(plan.expand(part), material), { name: part.key }))
      return group
    } })
  const eye = { x: 0, y: 1.4, z: z - 2.3, yaw: 0 }
  const run = (seconds, reduced = false) => { for (let t = 0; t < seconds; t += 1 / 60) it.step(1 / 60, eye, reduced) }
  const said = action => heard.filter(([a]) => a === action).map(([, value]) => value)
  return { it, scene, heard, said, eye, run }
}

test('three beers, three wines and an egg cream, each strong one paired with its own machine', () => {
  assert.deepEqual(DRINKS.map(d => d.kind), ['beer', 'beer', 'beer', 'wine', 'wine', 'wine', 'soft'])
  for (const key of ['id', 'name', 'short', 'note', 'color']) assert.equal(new Set(all.map(d => d[key])).size, all.length, key)
  const pairs = DRINKS.map(d => d.game).filter(Boolean)
  assert.deepEqual([...pairs].sort(), ARCADE.map(game => game.id).sort())
  assert.deepEqual(DRINKS.filter(d => d.serve === 'tap').map(d => d.tap), [0, 1, 2])
  assert.equal(new Set(DRINKS.filter(d => d.bottle).map(d => d.bottle.x)).size, 3)
  for (const drink of all) {
    assert.ok(bar.GLASSES[drink.glass], drink.name)
    assert.ok(bar.TIMES[drink.serve], drink.name)
    // Short names sit under seven icons on a phone.
    assert.ok(drink.short.length <= 8, drink.short)
    assert.match(drink.note, /^[A-Z].*\.$/)
  }
})

test('the fourth strong drink of a visit is water, which clears the count, and egg creams never count', () => {
  let strong = 0
  const serve = id => {
    const drink = pourFor(id, strong)
    strong = countAfter(drink, strong)
    return drink.id
  }
  assert.equal(HOUSE_LIMIT, 3)
  assert.equal(serve('last-lap-lager'), 'last-lap-lager')
  assert.equal(serve('egg-cream'), 'egg-cream')
  assert.equal(serve('test-pressing'), 'test-pressing')
  assert.equal(serve('stoop-bubbles'), 'stoop-bubbles')
  assert.equal(serve('egg-cream'), 'egg-cream')
  assert.equal(serve('extra-time'), WATER.id)
  assert.equal(serve('extra-time'), 'extra-time')
  assert.equal(strong, 1)
  assert.equal(pourFor('motor-oil', 0), null)
})

test('a glass carried between screens is checked on the way in', () => {
  assert.deepEqual(readGlass({ id: 'last-lap-lager', left: '0.5', at: 'overtime' }), { id: 'last-lap-lager', left: .5, at: 'overtime' })
  assert.deepEqual(readGlass({ id: 'egg-cream' }), { id: 'egg-cream', left: 1, at: 'bar' })
  assert.equal(readGlass({ id: 'egg-cream', left: 7 }).left, 1)
  for (const bad of [null, undefined, {}, { id: 'toString' }, { id: 4 }, 'last-lap-lager']) assert.equal(readGlass(bad), null)
})

test('every serve moves smoothly, lands in the glass, never spills and ends full on the coaster', () => {
  for (const drink of all) {
    const time = bar.TIMES[drink.serve], glass = bar.GLASSES[drink.glass]
    let last = null
    for (let t = 0; t <= time.end + .5; t += 1 / 60) {
      const s = bar.serveAt(drink, t), pose = s.glass
      if (last) {
        const step = Math.hypot(pose.x - last.glass.x, pose.y - last.glass.y, pose.z - last.glass.z)
        assert.ok(step < .06, `${drink.name} jumps ${step.toFixed(3)} m at ${t.toFixed(2)} s`)
        assert.ok(s.level >= last.level - 1e-9, drink.name + ' loses some')
        if (s.bottle) {
          const reach = Math.hypot(s.bottle.x - last.bottle.x, s.bottle.y - last.bottle.y, s.bottle.z - last.bottle.z)
          assert.ok(reach < .08, `${drink.name} bottle jumps ${reach.toFixed(3)} m at ${t.toFixed(2)} s`)
          assert.ok(Math.abs(s.bottle.angle - last.bottle.angle) < .2)
        }
      }
      assert.ok(s.level >= 0 && s.level <= 1)
      if (s.flow) {
        // Where the stream crosses the height of the rim, measured across the leaning glass.
        const up = { x: -Math.sin(pose.lean), y: Math.cos(pose.lean) }
        const along = (s.from.x - pose.x) * Math.cos(pose.lean) + ((pose.y + glass.rim * up.y) - pose.y) * Math.sin(pose.lean)
        assert.ok(Math.abs(along) < glass.wall.at(-1)[0], `${drink.name} misses the glass by ${along.toFixed(3)} at ${t.toFixed(2)} s`)
        assert.ok(s.from.y > pose.y + glass.rim * up.y, drink.name + ' pours from inside the glass')
        assert.ok(close(s.from.z, pose.z, .006), drink.name)
      }
      // Froth may crown a full beer. The drink itself stays inside.
      const top = bar.depthOf(glass, s.level) + (drink.head || 0) * s.head + .034 * s.surge
      assert.ok(top <= glass.rim + .006, `${drink.name} runs over at ${t.toFixed(2)} s`)
      last = s
    }
    assert.deepEqual([last.glass.x, last.glass.y, last.glass.z, last.glass.lean].map(v => +v.toFixed(6)), [bar.SEAT.x, bar.SEAT.y, bar.SEAT.z, 0])
    assert.ok(last.done && last.over && last.level === 1 && !last.flow && close(last.lever, 0), drink.name)
    if (drink.bottle) {
      assert.deepEqual([last.bottle.x, last.bottle.y, last.bottle.z, last.bottle.angle].map(v => +v.toFixed(6)), [drink.bottle.x, bar.SHELF.y, bar.SHELF.z, 0])
    }
  }
})

test('a bottle clears the tap handles on its way to the glass and back', () => {
  for (const drink of DRINKS.filter(d => d.bottle)) {
    for (let t = 0; t <= bar.TIMES.bottle.end; t += 1 / 120) {
      const { bottle: b } = bar.serveAt(drink, t)
      if (Math.abs(b.z + 3.374) > .09) continue
      for (let tap = 0; tap < 3; tap++) {
        if (Math.abs(b.x - bar.tapX(tap)) < .09) assert.ok(b.y > 1.595, `${drink.name} hits tap ${tap} at ${t.toFixed(2)} s`)
      }
    }
  }
})

test('four sips empty any glass, each tipped just far enough for what is left', () => {
  for (const kind of Object.keys(bar.GLASSES)) {
    const glass = bar.GLASSES[kind]
    let left = 1, prior = 0
    for (let i = 0; i < SIPS; i++) {
      const to = left - 1 / SIPS, before = bar.sipAt(0, left, to), after = bar.sipAt(9, left, to)
      assert.equal(before.lift, 0)
      assert.ok(close(before.left, left) && close(after.left, to) && close(after.lift, 0) && after.done)
      assert.equal(bar.sipAt((bar.SIP.up + bar.SIP.hold) / 2, left, to).lift, 1)
      left = to
      const lean = bar.leanFor(glass, left)
      assert.ok(lean > prior && lean < Math.PI / 2 - .1, `${kind} is never tipped past level`)
      prior = lean
    }
    assert.ok(close(left, 0))
    // Tipped that far the drink just reaches your lips, and a little less is not enough.
    for (const share of [1, .75, .5]) {
      const lean = bar.leanFor(glass, share), y = bar.depthOf(glass, share)
      assert.equal(bar.reach(glass, y, Math.tan(lean)), glass.rim, `${kind} ${share}`)
      assert.ok(bar.reach(glass, y, Math.tan(lean * .8)) < glass.rim - .001, `${kind} ${share}`)
    }
  }
})

test('a tipped drink stays flat all the way across, in every glass', () => {
  for (const kind of Object.keys(bar.GLASSES)) {
    const glass = bar.GLASSES[kind]
    for (const share of [1, .75, .5, .25]) for (const slope of [0, .12, .6, 1.6, 3]) {
      const y = bar.depthOf(glass, share)
      for (let i = 0; i < 24; i++) {
        const rise = Math.cos(i / 24 * Math.PI * 2) * slope, at = bar.reach(glass, y, rise)
        assert.ok(at >= glass.floor && at <= glass.rim, kind)
        // Off the plane only where the plane has left the glass, through the base or over the rim.
        const plane = y + bar.bore(glass, at) * rise
        if (at > glass.floor + 1e-9 && at < glass.rim - 1e-9) assert.ok(close(at, plane, 2e-3), `${kind} ${share} ${slope}: ${at} is not on the surface at ${plane}`)
      }
    }
  }
})

test('close up, a glass is round on every tier, and a beer leaves its lacing behind', () => {
  for (const tier of ['performance', 'balanced', 'high', 'ultra']) {
    const { it, scene, run } = openBar(tier)
    const seen = order => { const found = []; scene.traverse(mesh => { if (mesh.isMesh && mesh.renderOrder === order && mesh.visible && mesh.parent.visible) found.push(mesh) }); return found }
    it.pour(drinkById('last-lap-lager'))
    run(6)
    const rim = seen(7).find(mesh => mesh.geometry.type === 'TorusGeometry')
    assert.ok(rim.geometry.parameters.tubularSegments >= 28, tier)
    assert.equal(seen(5).length, 0, 'a full glass is clean above the head')
    it.sip(SIPS)
    run(3)
    const [lace] = seen(5), p = lace.geometry.attributes.position, glass = bar.GLASSES.pint
    assert.ok(lace, 'the first sip leaves a ring')
    const heights = Array.from({ length: p.count }, (_, i) => p.getY(i))
    assert.ok(Math.min(...heights) > bar.depthOf(glass, .75) && Math.max(...heights) < glass.rim, tier)
    it.pour(drinkById('test-pressing'))
    run(6)
    it.sip(SIPS)
    run(3)
    assert.equal(seen(5).length, 0, 'wine leaves none')
    it.pour(drinkById('last-lap-lager'))
    run(6)
    assert.equal(seen(5).length, 0, 'a fresh pint comes in a clean glass')
  }
})

test('the bar pours, sips, carries and clears in order, with the sounds on time', () => {
  const { it, said, run, heard } = openBar()
  assert.equal(it.glass, null)
  assert.equal(it.sip(SIPS), false)
  const beer = drinkById('last-lap-lager')
  it.pour(beer)
  assert.equal(it.sip(SIPS), false, 'no sipping under the tap')
  assert.equal(it.carry('overtime', new THREE.Vector3()), false, 'no walking off mid-pour')
  run(bar.TIMES.tap.end + .2)
  assert.deepEqual(said('drink').map(d => d.state), ['pouring', 'ready'])
  assert.deepEqual(said('sound'), ['glass', 'pour', 'set'])
  assert.deepEqual(it.glass, { id: beer.id, left: 1, at: 'bar', busy: false })
  for (let i = 1; i <= SIPS; i++) {
    assert.equal(it.sip(SIPS), true)
    assert.equal(it.sip(SIPS), false, 'one sip at a time')
    run(bar.SIP.done + .1)
    assert.ok(close(it.glass.left, 1 - i / SIPS))
  }
  assert.equal(said('drink').at(-1).state, 'empty')
  assert.equal(it.sip(SIPS), false, 'nothing left')

  // A new order replaces the old glass, even halfway through a pour.
  it.pour(drinkById('test-pressing'))
  run(1)
  it.pour(drinkById('egg-cream'))
  run(bar.TIMES.slide.end + .2)
  assert.equal(it.glass.id, 'egg-cream')
  assert.equal(said('drink').filter(d => d.id === 'test-pressing' && d.state === 'ready').length, 0)

  const spot = new THREE.Vector3(-1.7, .95, .4)
  assert.equal(it.carry('overtime', spot), true)
  run(2)
  assert.deepEqual(it.glass, { id: 'egg-cream', left: 1, at: 'overtime', busy: false })
  assert.equal(said('drink').at(-1).at, 'overtime')
  it.clear()
  assert.equal(it.glass, null)
  assert.ok(heard.every(([action]) => action === 'drink' || action === 'sound'))
})

test('reduced motion serves and sips at once', () => {
  const { it, said, run } = openBar()
  it.pour(drinkById('stoop-bubbles'))
  run(1 / 60, true)
  assert.deepEqual(said('drink').map(d => d.state), ['pouring', 'ready'])
  assert.equal(it.glass.busy, false)
  it.sip(SIPS)
  run(1 / 60, true)
  assert.equal(it.glass.left, .75)
  assert.deepEqual(said('sound'), ['set', 'sip'])
})

test('a poured glass settles, so a quiet room can stop drawing', () => {
  for (const tier of ['performance', 'ultra']) {
    const { it, eye, run } = openBar(tier)
    assert.equal(it.step(1 / 60, eye, false), true)
    assert.equal(it.step(1 / 60, eye, false), false)
    it.pour(drinkById('stoop-bubbles'))
    run(bar.TIMES.bottle.end + 8)
    assert.equal(it.step(1 / 60, eye, false), false, tier)
  }
})

test('every vertex the bar draws is a real number, and the drink stays inside its glass', () => {
  const { it, scene, run, eye } = openBar('high')
  for (const drink of all) {
    const glass = bar.GLASSES[drink.glass]
    it.pour(drink)
    for (let t = 0; t < 7; t += 1 / 20) {
      if (t > 5) it.sip(SIPS)
      it.step(1 / 20, eye, false)
      scene.traverse(mesh => {
        const p = mesh.geometry?.attributes.position
        if (!p || !mesh.visible || !mesh.frustumCulled === false) return
        for (let i = 0; i < p.count * 3; i++) assert.ok(Number.isFinite(p.array[i]), drink.name)
        if (mesh.material.vertexColors && !mesh.isPoints && mesh.renderOrder === 2) {
          for (let i = 0; i < p.count; i++) {
            assert.ok(p.getY(i) >= glass.floor - 1e-6 && p.getY(i) < glass.rim, drink.name)
            assert.ok(Math.hypot(p.getX(i), p.getZ(i)) <= bar.bore(glass, p.getY(i)) + 1e-6, drink.name)
          }
        }
      })
    }
    run(2)
  }
})

test('a tap on a lever, a house bottle or an egg cream orders that drink, and a tap on your glass sips it', () => {
  const { it, run } = openBar()
  const ray = (x, y, depth) => {
    const from = new THREE.Vector3(0, 1.4, z - 2.3)
    return new THREE.Ray(from, new THREE.Vector3(x, y, depth + z).sub(from).normalize())
  }
  const at = { bar: 'bar' }
  for (const drink of DRINKS) {
    const aim = drink.serve === 'tap' ? [bar.tapX(drink.tap), 1.54, -3.374] : drink.bottle ? [drink.bottle.x, 1.66, bar.SHELF.z] : [.481, 1.08, -3.3]
    assert.deepEqual(it.hit(ray(...aim), at.bar), { order: drink.id }, drink.name)
    assert.equal(it.hit(ray(...aim), 'overtime'), null)
    assert.equal(it.hit(ray(...aim), null), null)
  }
  assert.equal(it.hit(ray(.9, 1.6, -4.1), at.bar), null)
  it.pour(drinkById('extra-time'))
  assert.notDeepEqual(it.hit(ray(0, 1.08, bar.SEAT.z), at.bar), { sip: true })
  run(6)
  assert.deepEqual(it.hit(ray(0, 1.08, bar.SEAT.z), at.bar), { sip: true })
  assert.equal(it.hit(ray(0, 1.08, bar.SEAT.z), 'overtime'), null)
})

test('the coaster clears the order card and the taps stay in view on every shape of screen', () => {
  for (const [width, height] of [[1230, 590], [1398, 720], [1000, 520], [768, 800], [390, 650], [375, 480], [430, 780], [844, 298], [932, 338], [2400, 900]]) {
    const ratio = width / height
    let fov = Math.min(78, Math.max(54, (2 * Math.atan(.802 / ratio) * 180) / Math.PI))
    if (ratio < .94) fov = Math.min(98, Math.max(65, (2 * Math.atan(.503 / ratio) * 180) / Math.PI))
    const card = -1 + 2 * (height < 384 ? 80 : 181) / height
    for (const near of [false, true]) {
      const pose = willowCounter(width, height, fov, near), eye = new THREE.PerspectiveCamera(fov, ratio, .047, 35)
      eye.position.set(pose.x, pose.y, pose.z)
      eye.rotation.set(pose.pitch, pose.yaw, 0, 'YXZ')
      eye.updateMatrixWorld(true)
      const see = (x, y, depth) => new THREE.Vector3(x, y, depth).project(eye)
      const size = `${width}x${height} ${near ? 'close' : 'pouring'}`
      const foot = see(0, bar.SEAT.y, bar.SEAT.z).y
      assert.ok(foot > card && foot < card + .12, `${size}: foot ${foot.toFixed(2)}, card ${card.toFixed(2)}`)
      const brim = see(0, bar.SEAT.y + .222, bar.SEAT.z).y
      assert.ok(brim < .7 && brim - foot > (near ? .45 : .2), `${size}: brim ${brim.toFixed(2)}, foot ${foot.toFixed(2)}`)
      if (!near) for (let tap = 0; tap < 3; tap++) {
        const knob = see(bar.tapX(tap), 1.594, -3.374)
        assert.ok(knob.y < 1 && Math.abs(knob.x) < .9, `${size}: tap ${tap} at ${knob.x.toFixed(2)}, ${knob.y.toFixed(2)}`)
      }
      // In front of the counter's edge, and never back in the aisle.
      assert.ok(pose.z > -3.111 + .3 && pose.z < -1.5, `${size}: stands at ${pose.z}`)
    }
  }
})

test('all six control decks have a flat, empty corner for a glass', () => {
  const kit = arcadeGeometry(T, cinematicQuality('performance')), plan = nightPlan(kit)
  const [x, y, depth] = bar.LEDGE
  for (const project of catalog.projects) {
    const design = cabinetStudio.design(project), { model } = design
    const hardware = ['wheel', 'keys', 'sticks'].includes(design.controls)
    const home = new THREE.Matrix4().makeRotationY(plan.angles[model])
      .setPosition(plan.locations[model][0], 0, plan.locations[model][1]).invert()
    const meshes = plan.spaces['slot' + model].filter(p => p.section !== 'pattern' && (hardware || p.section !== 'gear'))
      .map(part => new THREE.Mesh(plan.expand(part).applyMatrix4(home)))
    meshes.push(...machineShop(kit, plan, design).map(part => new THREE.Mesh(plan.expand(part))))
    const ray = new THREE.Raycaster()
    for (let i = 0; i < 9; i++) {
      const r = i ? .034 : 0, a = i * Math.PI / 4
      ray.set(new THREE.Vector3(x + Math.cos(a) * r, y + .27, depth + Math.sin(a) * r), new THREE.Vector3(0, -1, 0))
      const deck = ray.intersectObjects(meshes, false)[0]?.point.y
      assert.ok(deck <= y && deck > y - .012, `${project.id}: ${deck} under the glass`)
    }
  }
})

test('the tap board, orders and carried pints use the same three beers in tap order', () => {
  const taps = DRINKS.filter(d => d.serve === 'tap')
  assert.deepEqual(taps.map(d => d.name), ['Dogfish Head 60 Minute IPA', 'Guinness Draught', 'Peroni Nastro Azzurro'])
  assert.deepEqual(taps.map(d => d.short), ['Dogfish', 'Guinness', 'Peroni'])
  for (const [index, drink] of taps.entries()) {
    assert.equal(drink.tap, index)
    assert.equal(pourFor(drink.id), drink)
    assert.equal(drinkById(readGlass({ id: drink.id }).id).name, drink.name)
  }
  assert.equal(drinkById('last-lap-lager').name, 'Peroni Nastro Azzurro')
  assert.ok(taps[1].head > taps[2].head && taps[1].fizz < taps[2].fizz)
})
