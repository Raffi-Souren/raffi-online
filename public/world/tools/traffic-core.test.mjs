import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import { parkingPose, trafficEnvelope, trafficNetwork, trafficPath, trafficPose, createTrafficFleet, stepTraffic, claimTrafficCar, shoveTrafficCar, trafficSignal, trafficBodiesOverlap, trafficSummary } from '../game/traffic-core.js'
globalThis.location = { search: '' }; globalThis.matchMedia = () => ({ matches: false }); globalThis.window = { devicePixelRatio: 1 }; globalThis.screen = { width: 1280, height: 720 }
const { buildRoadGraph, isOnRoad } = await import('../gen/roads.js')
const read = (id) => JSON.parse(fs.readFileSync(new URL(`../data/${id}.json`, import.meta.url), 'utf8'))
const cfg = read('traffic'), world = read('world'), graph = buildRoadGraph(world)
function overlap(a, b) {
  for (const yaw of [a.yaw, b.yaw]) {
    for (const [x, z] of [[Math.sin(yaw), Math.cos(yaw)], [Math.cos(yaw), -Math.sin(yaw)]]) {
      const extent = (c) => Math.abs(x * Math.sin(c.yaw) + z * Math.cos(c.yaw)) * c.length / 2 + Math.abs(x * Math.cos(c.yaw) - z * Math.sin(c.yaw)) * c.width / 2
      if (Math.abs((a.x - b.x) * x + (a.z - b.z) * z) >= extent(a) + extent(b) - 0.03) return false
    }
  }
  return true
}

test('parked cars leave the Henry Street approach, opposing turns and both kerbs clear', () => {
  const { parked, archetypes } = read('vehicles')
  const pickup = trafficEnvelope(archetypes, ['pickup'])
  const henry = graph.segments.find(s => s.ax === -400 && s.bx === -400 && Math.min(s.az,s.bz) === -380)
  assert.ok(henry)
  // A pickup here left 17.47m to the turn. No driver could complete a pass.
  for (const z of [-354.83, -255, -400]) {
    assert.equal(parkingPose(henry, { x: -386, z }, pickup, parked), null)
  }
  const berth = parkingPose(henry, { x: -386, z: -315 }, pickup, parked)
  assert.equal(berth.yaw, 0)
  assert.ok(Math.abs(berth.x + pickup.width / 2 - (henry.ax + henry.halfWidth - parked.curbGap)) < 1e-6)
  const gt = trafficEnvelope(archetypes, ['grand-tourer'])
  assert.equal(trafficBodiesOverlap({ ...berth, ...pickup }, { ...gt, x: -398.2, z: -315, yaw: Math.PI }, .2), false)
  const reversed = { horizontal: true, ax: 100, bx: 0, az: 0, bz: 0, halfWidth: 5.2 }
  assert.equal(parkingPose(reversed, { x: 95, z: -10 }, pickup, parked), null)
  const across = parkingPose(reversed, { x: 50, z: -10 }, pickup, parked)
  assert.equal(across.yaw, Math.PI / 2)
  assert.ok(across.z < 0 && across.x === 50)
})

test('lane paths honor the connected local street, authored width and smooth intersection joins', () => {
  const network = trafficNetwork(graph)
  const path = trafficPath(network, '-489|-145', '-400|-145', '-400|-120', cfg)
  assert.ok(path); assert.equal(path.edge.halfWidth, 3.6)
  assert.ok(Math.abs(path.points[0].z + 145) <= path.edge.halfWidth - 0.9)
  const after = trafficPath(network, '-400|-145', '-400|-120', '-260|-120', cfg)
  const exit = trafficPose(path, path.length), enter = trafficPose(after, 0)
  assert.ok(Math.hypot(exit.x - enter.x, exit.z - enter.z) < 0.001)
  for (let t = 0; t < path.length; t += 0.25) { const p = trafficPose(path, t); assert.ok(Number.isFinite(p.yaw)); assert.ok(isOnRoad(graph, p.x, p.z, 0.2), JSON.stringify(p)) }
})

test('street fleet is bounded, seeded and places distinct cars onto connected directed lanes', () => {
  const first = createTrafficFleet(graph, cfg, 'test'), second = createTrafficFleet(graph, cfg, 'test')
  assert.equal(first.cars.length, cfg.count.desktop)
  assert.deepEqual(trafficSummary(first), trafficSummary(second))
  assert.deepEqual(first.cars.map((c) => [c.x, c.z, c.path.to]), second.cars.map((c) => [c.x, c.z, c.path.to]))
  for (const car of first.cars) assert.ok(first.network.nodes.get(car.path.to).edges.some((e) => e.a === car.path.next || e.b === car.path.next))
  assert.equal(createTrafficFleet({ segments: [] }, cfg).cars.length, 0)
})

test('traffic yields to a pedestrian then resumes when the crossing clears', () => {
  const fleet = createTrafficFleet(graph, cfg, 'yield', 1), car = fleet.cars[0]
  const pedestrian = { id: 'walker', x: car.x + Math.sin(car.yaw) * 9, z: car.z + Math.cos(car.yaw) * 9, radius: 0.45, type: 'pedestrian' }
  for (let i = 0; i < 160; i++) stepTraffic(fleet, cfg, 0.05, [pedestrian])
  assert.equal(car.speed, 0); assert.equal(car.reason, 'pedestrian'); assert.ok(Math.hypot(car.x - pedestrian.x, car.z - pedestrian.z) > car.length / 2)
  const before = { x: car.x, z: car.z }
  for (let i = 0; i < 80; i++) stepTraffic(fleet, cfg, 0.05)
  assert.ok(Math.hypot(car.x - before.x, car.z - before.z) > 3)
})

test('solid street fixtures block vehicle travel without moving through them', () => {
  const fleet = createTrafficFleet(graph, cfg, 'solid', 1), car = fleet.cars[0], initial = { x: car.x, z: car.z }
  for (let i = 0; i < 100; i++) stepTraffic(fleet, cfg, 0.05, [], () => true)
  assert.equal(car.x, initial.x); assert.equal(car.z, initial.z); assert.equal(car.speed, 0); assert.equal(car.reason, 'obstacle')
})

test('claiming a traffic ride relinquishes AI permanently and releases its intersection', () => {
  const fleet = createTrafficFleet(graph, cfg, 'claim', 1), car = fleet.cars[0]
  fleet.reservations.set(car.id, car.path.to)
  assert.equal(claimTrafficCar(fleet, car.id), true); assert.equal(claimTrafficCar(fleet, car.id), false)
  const position = { x: car.x, z: car.z }
  for (let i = 0; i < 100; i++) stepTraffic(fleet, cfg, 0.05)
  assert.equal(car.x, position.x); assert.equal(car.z, position.z); assert.equal(fleet.reservations.size, 0); assert.equal(trafficSummary(fleet).claimed, 1)
})

test('ten minutes of traffic traverse intersections without vehicle overlap, stale grants or global gridlock', () => {
  const fleet = createTrafficFleet(graph, cfg, 'long-run')
  let movingSamples = 0, longestWait = 0
  for (let i = 0; i < 12000; i++) {
    stepTraffic(fleet, cfg, 0.05)
    if (i % 20 !== 0) continue
    const live = fleet.cars.filter((c) => c.active)
    if (live.some((c) => c.speed > 0.5)) movingSamples++
    for (const car of live) longestWait = Math.max(longestWait, car.waiting)
    for (const car of live) { assert.ok(Number.isFinite(car.x + car.z + car.yaw)); assert.ok(car.progress >= 0 && car.progress <= car.path.length + 0.001) }
    for (let a = 0; a < live.length; a++) for (let b = a + 1; b < live.length; b++) assert.equal(overlap(live[a], live[b]), false, `overlap t${fleet.time.toFixed(2)}: ${JSON.stringify([live[a], live[b]])}`)
    // A grant always belongs to a live car still approaching that junction.
    for (const [owner, node] of fleet.reservations) assert.ok(live.some((c) => c.id === owner && c.path.to === node))
  }
  const summary = trafficSummary(fleet)
  assert.ok(summary.junctions > 160, JSON.stringify(summary))
  assert.ok(summary.active >= 8, JSON.stringify(summary))
  assert.ok(movingSamples > 570, String(movingSamples))
  // Routing never strands a car, and no light, queue or junction holds one for long.
  assert.equal(summary.active, cfg.count.desktop, JSON.stringify(summary))
  assert.ok(longestWait < 30, `a car waited ${longestWait.toFixed(0)} s`)
})

/** A one- or two-car fleet whose first car starts near the start of a long straight. */
function longStraight(seed, count = 1, config = cfg) {
  for (let i = 0; i < 60; i++) {
    const fleet = createTrafficFleet(graph, config, `${seed}-${i}`, count), car = fleet.cars[0]
    if (!car || car.path.entry < 64) continue
    Object.assign(car, { progress: 4 }, trafficPose(car.path, 4))
    return fleet
  }
  throw new Error('no long straight for ' + seed)
}

test('a car stuck behind a parked car goes round it in the other lane, then returns to its own', () => {
  const fleet = longStraight('pass'), car = fleet.cars[0]
  const at = trafficPose(car.path, car.progress + 11)
  const parked = { id: 'parked', x: at.x, z: at.z, yaw: at.yaw, width: 1.9, length: 4.6, speed: 0 }
  let passedAt = null, widest = 0
  for (let i = 0; i < 800 && passedAt === null; i++) {
    stepTraffic(fleet, cfg, 0.05, [parked])
    assert.equal(trafficBodiesOverlap(car, parked, -0.02), false, `touched the parked car at ${fleet.time.toFixed(2)}`)
    widest = Math.max(widest, car.offset)
    const along = (car.x - parked.x) * Math.sin(parked.yaw) + (car.z - parked.z) * Math.cos(parked.yaw)
    if (along > car.length / 2 + parked.length / 2 + 1) passedAt = fleet.time
  }
  assert.ok(passedAt !== null && passedAt < 30, 'never got round the parked car')
  assert.ok(widest > 2.5, `stayed in its lane (offset ${widest.toFixed(2)})`)
  for (let i = 0; i < 200 && (car.pass || car.offset); i++) stepTraffic(fleet, cfg, 0.05, [parked])
  assert.equal(car.offset, 0); assert.equal(car.pass, null)
})

test('a pass waits for oncoming traffic, and oncoming traffic waits at the edge of a pass under way', () => {
  // 'waits': the oncoming car is close, so the stuck car lets it by first.
  // 'yields': the oncoming car is held far off until the pass begins, then must wait at the edge of the passing stretch.
  for (const [mode, startAhead] of [['waits', 30], ['yields', 70]]) {
    let fleet, a, b
    for (let i = 0; i < 60 && !b; i++) {
      // Any two-way street, not the scripted opening car on its cul-de-sac.
      fleet = longStraight(`oncoming-${mode}-${i}`, 2, { ...cfg, opening: null }); a = fleet.cars[0]
      const node = fleet.network.nodes.get(a.path.from)
      const onward = node.edges.map((edge) => edge.a === a.path.from ? edge.b : edge.a).find((id) => id !== a.path.to && fleet.network.nodes.get(id).edges.length > 1)
      const back = onward && trafficPath(fleet.network, a.path.to, a.path.from, onward, cfg)
      if (!back) continue
      const target = trafficPose(a.path, a.progress + startAhead)
      let bestAt = 0, best = Infinity
      for (let s = 0; s <= back.entry; s += 0.5) { const p = trafficPose(back, s), d = Math.hypot(p.x - target.x, p.z - target.z); if (d < best) { best = d; bestAt = s } }
      if (best > 4) continue
      b = fleet.cars[1]
      Object.assign(b, { path: back, progress: bestAt, speed: mode === 'waits' ? 7 : 0, arrival: null, waiting: 0, reason: null, pass: null, offset: 0 }, trafficPose(back, bestAt))
    }
    assert.ok(b, 'no two-way street found')
    fleet.reservations.clear()
    const at = trafficPose(a.path, a.progress + 11)
    const parked = { id: 'parked', x: at.x, z: at.z, yaw: at.yaw, width: 1.9, length: 4.6, speed: 0 }
    const ahead = trafficPose(b.path, b.progress + b.length / 2 + 1.5)
    const hold = { id: 'hold', x: ahead.x, z: ahead.z, radius: 0.45, type: 'pedestrian' }
    const startB = { x: b.x, z: b.z }
    let passed = false, bMoved = false, passStart = null, bAheadAtStart = null, yielded = false
    for (let i = 0; i < 1600 && !(passed && bMoved); i++) {
      stepTraffic(fleet, cfg, 0.05, mode === 'yields' && !a.pass && passStart === null ? [parked, hold] : [parked])
      if (a.pass && passStart === null) {
        passStart = fleet.time
        const lane = trafficPose(a.path, a.progress)
        bAheadAtStart = (b.x - a.x) * Math.sin(lane.yaw) + (b.z - a.z) * Math.cos(lane.yaw) > 0
      }
      yielded ||= b.reason === 'yield'
      assert.equal(overlap(a, b), false, `head-on at ${fleet.time.toFixed(2)} (${mode})`)
      assert.equal(trafficBodiesOverlap(a, parked, -0.02), false)
      assert.equal(trafficBodiesOverlap(b, parked, -0.02), false)
      const along = (a.x - parked.x) * Math.sin(parked.yaw) + (a.z - parked.z) * Math.cos(parked.yaw)
      passed ||= along > a.length / 2 + parked.length / 2 + 1
      bMoved ||= Math.hypot(b.x - startB.x, b.z - startB.z) > startAhead + 10
    }
    assert.ok(passed, `the stuck car never got by (${mode})`)
    assert.ok(bMoved, `the oncoming car never got by (${mode})`)
    if (mode === 'waits') assert.equal(bAheadAtStart, false, 'pulled out into an oncoming car')
    else assert.ok(yielded, 'the oncoming car drove into a pass under way')
  }
})

test('a shunted car slides to a stop, then rejoins its lane, or stays parked if knocked too far', () => {
  const fleet = longStraight('shove'), car = fleet.cars[0]
  for (let i = 0; i < 40; i++) stepTraffic(fleet, cfg, 0.05)
  const right = { x: -Math.cos(car.yaw), z: Math.sin(car.yaw) }
  assert.equal(shoveTrafficCar(fleet, car.id, right.x * 3, right.z * 3, 0.3, 'rammer'), true)
  for (let i = 0; i < 40; i++) stepTraffic(fleet, cfg, 0.05)
  assert.equal(car.active, true); assert.equal(car.shove, null)
  assert.ok(car.offset < -0.2, `should ease back from where it stopped (offset ${car.offset})`)
  for (let i = 0; i < 240; i++) stepTraffic(fleet, cfg, 0.05)
  assert.ok(Math.abs(car.offset) < 0.05 && Math.abs(car.yawOffset) < 0.01, 'never settled back into its lane')
  const hardFleet = longStraight('shove-hard'), hard = hardFleet.cars[0]
  shoveTrafficCar(hardFleet, hard.id, 9 * Math.cos(hard.yaw), -9 * Math.sin(hard.yaw), 2, 'rammer')
  for (let i = 0; i < 80; i++) stepTraffic(hardFleet, cfg, 0.05)
  assert.equal(hard.active, false); assert.equal(hard.abandoned, true)
})

test('a left turn waits for oncoming straight traffic at a shared green', () => {
  const network = trafficNetwork(graph)
  let scene = null
  for (const [id, node] of network.nodes) {
    if (scene || node.edges.length < 3) continue
    const ends = node.edges.map((edge) => edge.a === id ? edge.b : edge.a)
    for (const a of ends) for (const c of ends) for (const p of ends) {
      if (scene || a === c || p === a || p === c) continue
      const straight = trafficPath(network, a, id, c, cfg), left = trafficPath(network, c, id, p, cfg)
      if (straight?.turn === 'straight' && left?.turn === 'left' && straight.entry > 30 && left.entry > 30) scene = { node: id, straight, left }
    }
  }
  assert.ok(scene, 'no four-way junction found')
  const fleet = createTrafficFleet(graph, cfg, 'yield-left', 2)
  const [straight, left] = fleet.cars
  for (const [car, path] of [[straight, scene.straight], [left, scene.left]]) Object.assign(car, { path, progress: path.entry - 12, speed: 5, arrival: null, waiting: 0, reason: null, pass: null, offset: 0 }, trafficPose(path, path.entry - 12))
  fleet.reservations.clear()
  const axis = scene.straight.edge.horizontal ? 'horizontal' : 'vertical'
  // Start at the top of a green both directions share.
  while (trafficSignal(fleet, scene.node, cfg) === axis) fleet.time += 0.25
  while (trafficSignal(fleet, scene.node, cfg) !== axis) fleet.time += 0.25
  let straightThrough = null, leftIn = null
  for (let i = 0; i < 1200 && leftIn === null; i++) {
    stepTraffic(fleet, cfg, 0.05)
    if (straightThrough === null && straight.path !== scene.straight) straightThrough = fleet.time
    if (left.path === scene.left && left.progress > scene.left.entry + 1) leftIn ??= fleet.time
    assert.equal(overlap(straight, left), false)
  }
  assert.ok(straightThrough !== null && leftIn !== null, JSON.stringify({ straightThrough, leftIn }))
  assert.ok(leftIn > straightThrough, `the left turn cut across oncoming traffic (${leftIn} vs ${straightThrough})`)
})

test('shared routes include the largest configured truck and all dimension jitter', async () => {
  const {trafficEnvelope,trafficSegmentClear}=await import('../game/traffic-core.js')
  const archetypes=read('vehicles').archetypes, envelope=trafficEnvelope(archetypes,cfg.archetypes)
  for(const id of cfg.archetypes)for(const axis of ['width','length'])assert.ok(envelope[axis]>=archetypes[id].silhouette[axis]*(1+Math.abs(archetypes[id].jitter?.[axis]||0)))
  assert.ok(envelope.length>=5.8*1.02);assert.ok(envelope.width>=2.12*1.015)
  const segment={ax:0,az:0,bx:40,bz:0,length:40,halfWidth:3.6}
  const oldBody={width:1.9,length:4.6}
  // A narrow post beside the south lane clears a sedan but clips the truck's
  // outer body; the old 4.6x1.9 preflight incorrectly admitted this route.
  const post={x:20,z:1.8+1.10}
  const clear=(pose,body)=>Math.abs(pose.x-post.x)>body.length/2+.03 || Math.abs(pose.z-post.z)>body.width/2+.08
  assert.equal(trafficSegmentClear(segment,cfg,oldBody,clear),true)
  assert.equal(trafficSegmentClear(segment,cfg,envelope,clear),false)
  assert.equal(trafficSegmentClear(segment,cfg,envelope,()=>true),true)
  const network=trafficNetwork({segments:[{...segment,a:'0|0',b:'40|0'}]},s=>trafficSegmentClear(s,cfg,envelope,clear))
  assert.equal(network.edges.size,0,'inadmissible edge is excluded from every route and recycle')
})

test('spawn separation checks actual oriented truck bodies beyond the old 6m threshold', async () => {
  const {trafficBodiesOverlap}=await import('../game/traffic-core.js')
  const truck={x:0,z:0,yaw:0,width:2.15,length:5.916}
  const parked={x:0,z:6.2,yaw:0,mesh:{userData:{width:2.3,length:7.2}}}
  assert.ok(Math.hypot(parked.x-truck.x,parked.z-truck.z)>6)
  assert.equal(trafficBodiesOverlap(truck,parked),true)
  assert.equal(trafficBodiesOverlap(truck,{...parked,z:7.4}),false)
  assert.equal(trafficBodiesOverlap(truck,{...parked,x:3.3,z:0}),false,'safe parallel lane is retained')
  assert.equal(trafficBodiesOverlap(truck,{...parked,x:3.3,z:0,yaw:Math.PI/2}),true,'rotated truck extends into the candidate')
})

test('a mixed truck fleet traverses five simulated minutes without body overlap', async () => {
  const {trafficEnvelope,trafficBodiesOverlap}=await import('../game/traffic-core.js')
  const vehicles=read('vehicles').archetypes, fleet=createTrafficFleet(graph,cfg,'larger-truck-regression')
  for(const [i,car] of fleet.cars.entries())Object.assign(car,trafficEnvelope(vehicles,[cfg.archetypes[i%cfg.archetypes.length]]))
  for(let i=0;i<fleet.cars.length;i++)for(let j=i+1;j<fleet.cars.length;j++)assert.equal(trafficBodiesOverlap(fleet.cars[i],fleet.cars[j],0),false)
  for(let i=0;i<6000;i++){
    stepTraffic(fleet,cfg,.05)
    if(i%5)continue
    const live=fleet.cars.filter(c=>c.active)
    for(let a=0;a<live.length;a++)for(let b=a+1;b<live.length;b++)assert.equal(overlap(live[a],live[b]),false,`truck overlap at ${fleet.time}`)
  }
  assert.ok(fleet.traversals>50,JSON.stringify(trafficSummary(fleet)))
})

test('a car shunted into another hands on what speed it had left, once', () => {
  const fleet = longStraight('pile-up'), car = fleet.cars[0]
  for (let i = 0; i < 40; i++) stepTraffic(fleet, cfg, 0.05)
  const fx = Math.sin(car.yaw), fz = Math.cos(car.yaw)
  const parked = { id: 'parked', x: car.x + fx * 7, z: car.z + fz * 7, yaw: car.yaw, width: 1.9, length: 4.6 }
  shoveTrafficCar(fleet, car.id, fx * 12, fz * 12, 0, 'rammer')
  for (let i = 0; i < 20; i++) stepTraffic(fleet, cfg, 0.05, [parked])
  assert.equal(fleet.knocks.length, 1)
  const [knock] = fleet.knocks
  assert.equal(knock.car, car); assert.equal(knock.other, parked)
  assert.ok(knock.vx * fx + knock.vz * fz > 3, 'still moving when it got there')
  assert.equal(overlap(car, parked), false)
})

test('a second shove adds to the first instead of replacing it', () => {
  const fleet = longStraight('twice'), car = fleet.cars[0]
  for (let i = 0; i < 40; i++) stepTraffic(fleet, cfg, 0.05)
  shoveTrafficCar(fleet, car.id, 3, 0, 1, 'a')
  const before = { ...car.shove }
  shoveTrafficCar(fleet, car.id, 2, 1, 9, 'b')
  assert.ok(Math.abs(car.shove.vx - before.vx - 2) < 1e-9 && Math.abs(car.shove.vz - before.vz - 1) < 1e-9)
  assert.equal(car.shove.spin, 3)
})

test('a beaten car limps along, and a wrecked one stays where it stopped', () => {
  const settle = (limp) => {
    const fleet = longStraight('limp'), car = fleet.cars[0]
    car.limp = limp
    let top = 0
    for (let i = 0; i < 100; i++) { stepTraffic(fleet, cfg, 0.05); top = Math.max(top, car.speed) }
    return { fleet, car, top }
  }
  const well = settle(undefined), hurt = settle(.55)
  assert.ok(hurt.top > 1 && hurt.top < well.top * .8, `${hurt.top} against ${well.top}`)
  const { fleet, car } = settle(.55)
  car.limp = 0
  shoveTrafficCar(fleet, car.id, .8, 0, 0, 'rammer')
  for (let i = 0; i < 80; i++) stepTraffic(fleet, cfg, 0.05)
  assert.deepEqual([car.active, car.abandoned, car.speed], [false, true, 0])
})

test('a stopped car leaned on at walking pace rolls while you push, then carries on', () => {
  const fleet = longStraight('lean'), car = fleet.cars[0]
  const ahead = { id: 'walker', x: car.x + Math.sin(car.yaw) * 9, z: car.z + Math.cos(car.yaw) * 9, radius: 0.45, type: 'pedestrian' }
  for (let i = 0; i < 200; i++) stepTraffic(fleet, cfg, 0.05, [ahead])
  assert.equal(car.speed, 0, 'waiting for somebody to cross')
  const from = { x: car.x, z: car.z }, side = { x: Math.cos(car.yaw), z: -Math.sin(car.yaw) }
  // What crashes.js asks for on each tick of a long push (leanOnCar).
  for (let i = 0; i < 180; i++) {
    const going = car.shove ? car.shove.vx * side.x + car.shove.vz * side.z : 0
    if (going < 1.18) shoveTrafficCar(fleet, car.id, side.x * (1.2 - going), side.z * (1.2 - going), 0, 'you')
    stepTraffic(fleet, cfg, 1 / 60, [ahead])
  }
  const moved = Math.hypot(car.x - from.x, car.z - from.z)
  assert.ok(moved > 2.5 && moved < 4, `it moved ${moved.toFixed(2)} m`)
  assert.ok(!fleet.knocks?.length, 'a push damages nothing')
  for (let i = 0; i < 40; i++) stepTraffic(fleet, cfg, 0.05, [ahead])
  assert.ok(!car.shove, 'and it settles')
})
