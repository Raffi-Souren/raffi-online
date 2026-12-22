import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'

import {
  compilePursuitRoster,
  reconcileRoster,
  canReachForArrest,
  complianceTuning,
  createContactTracker,
  stepContactTracker,
  stepNoContactDecay,
  approachAngles,
  rosterSummary,
  groundUnitNear,
  leadCar,
  postSpot,
  waitsAtPost,
} from '../game/pursuit-core.js'
import { LOFT } from '../game/loft-layout-core.js'

const npcs = JSON.parse(fs.readFileSync(new URL('../data/npcs.json', import.meta.url), 'utf8'))
const fixture = {
  pursuers: {
    'notification-drone': {
      tier: 1,
      label: 'Slack message',
      kind: 'drone',
      speed: 4.2,
      hoverY: 5.5,
      behaviour: 'follow-only',
      interceptRadius: 0,
      lines: ['pursuer-t1-a'],
    },
    coordinator: {
      tier: 2,
      label: 'Calendar hold',
      kind: 'foot',
      archetype: 'suit',
      speed: 3.5,
      behaviour: 'chase-foot',
      interceptRadius: 2.2,
      lines: ['pursuer-t2-a'],
    },
    'skip-level': {
      tier: 3,
      label: 'Skip level',
      kind: 'vehicle',
      vehicle: 'compliance-sedan',
      count: 1,
      behaviour: 'pull-alongside',
      interceptRadius: 3.0,
      lines: ['pursuer-t3-a'],
    },
    'steering-committee': {
      tier: 4,
      label: 'Steering committee',
      kind: 'vehicle',
      vehicle: 'compliance-sedan',
      count: 3,
      behaviour: 'box-in',
      interceptRadius: 3.2,
      lines: ['pursuer-t4-a'],
    },
    'legal-review': {
      tier: 5,
      label: 'Legal review',
      kind: 'mixed',
      vehicle: 'compliance-sedan',
      count: 4,
      drones: 1,
      behaviour: 'block-intersections',
      interceptRadius: 3.4,
      lines: ['pursuer-t5-a'],
    },
  },
  compliance: {
    decaySecondsPerTier: 28,
    decayRequiresNoContact: 9,
    caughtHoldSeconds: 2.2,
    repaintClearsAll: true,
    spawnDistance: { min: 55, max: 110 },
  },
}

test('street patrols can reach a normal jump but cannot hold contact through an elevated floor', () => {
  for (const tier of [2, 3]) {
    const patrol = compilePursuitRoster(fixture, tier).find(slot => slot.canCatch)
    assert.equal(canReachForArrest(patrol, 0, 0), true)
    assert.equal(canReachForArrest(patrol, 0, 1.17), true)
    for (const { y } of LOFT.surfaces) assert.equal(canReachForArrest(patrol, 0, y), false)
    assert.equal(canReachForArrest(patrol, LOFT.keeper.y, LOFT.keeper.y), true)
  }
  const drone = compilePursuitRoster(fixture, 1)[0]
  assert.equal(canReachForArrest(drone, drone.hoverY, drone.hoverY), false)
})

test('tier-to-pursuer compilation from an independent fixture', () => {
  const t1 = compilePursuitRoster(fixture, 1)
  assert.equal(t1.length, 1)
  assert.equal(t1[0].kind, 'drone')
  assert.equal(t1[0].canCatch, false)

  const t2 = compilePursuitRoster(fixture, 2)
  assert.equal(t2.length, 1)
  assert.equal(t2[0].kind, 'foot')
  assert.equal(t2[0].canCatch, true)

  const t3 = compilePursuitRoster(fixture, 3)
  assert.equal(t3.length, 1)
  assert.equal(t3[0].kind, 'vehicle')
  assert.equal(t3[0].behaviour, 'pull-alongside')

  const t4 = compilePursuitRoster(fixture, 4)
  assert.equal(t4.length, 3)
  assert.ok(t4.every((s) => s.kind === 'vehicle'))

  const t5 = compilePursuitRoster(fixture, 5)
  const summary = rosterSummary(t5)
  assert.equal(summary.kinds.vehicle, 4)
  assert.equal(summary.kinds.drone, 1)
})

test('production npcs.json authored tier counts and kinds', () => {
  assert.equal(compilePursuitRoster(npcs, 1).length, 1)
  assert.equal(compilePursuitRoster(npcs, 2)[0].kind, 'foot')
  assert.equal(compilePursuitRoster(npcs, 3).length, 1)
  assert.equal(compilePursuitRoster(npcs, 4).length, 3)
  const t5 = rosterSummary(compilePursuitRoster(npcs, 5))
  assert.equal(t5.kinds.vehicle, 4)
  assert.equal(t5.kinds.drone, 1)
})

test('Tier 1 follow-only never catches even in contact', () => {
  const drone = compilePursuitRoster(fixture, 1)[0]
  assert.equal(drone.canCatch, false)
  let tracker = createContactTracker()
  for (let i = 0; i < 50; i++) {
    tracker = stepContactTracker(tracker, {
      canCatch: drone.canCatch,
      distance: 0.1,
      interceptRadius: drone.interceptRadius,
      dt: 0.1,
      holdSeconds: 2.2,
    })
  }
  assert.equal(tracker.caught, false)
  assert.equal(tracker.hold, 0)
})

test('sustained-contact catch threshold requires full hold', () => {
  const foot = compilePursuitRoster(fixture, 2)[0]
  const holdSeconds = fixture.compliance.caughtHoldSeconds
  let tracker = createContactTracker()
  tracker = stepContactTracker(tracker, {
    canCatch: true,
    distance: 1,
    interceptRadius: foot.interceptRadius,
    dt: holdSeconds - 0.05,
    holdSeconds,
  })
  assert.equal(tracker.caught, false)
  assert.ok(tracker.inContact)
  tracker = stepContactTracker(tracker, {
    canCatch: true,
    distance: 1,
    interceptRadius: foot.interceptRadius,
    dt: 0.1,
    holdSeconds,
  })
  assert.equal(tracker.caught, true)
})

test('contact break resets the catch timer', () => {
  const foot = compilePursuitRoster(fixture, 2)[0]
  let tracker = createContactTracker()
  tracker = stepContactTracker(tracker, {
    canCatch: true,
    distance: 1,
    interceptRadius: foot.interceptRadius,
    dt: 1.5,
    holdSeconds: 2.2,
  })
  assert.ok(tracker.hold > 1)
  tracker = stepContactTracker(tracker, {
    canCatch: true,
    distance: 99,
    interceptRadius: foot.interceptRadius,
    dt: 0.1,
    holdSeconds: 2.2,
  })
  assert.equal(tracker.hold, 0)
  assert.equal(tracker.inContact, false)
  assert.equal(tracker.caught, false)
})

test('no-contact tier decay uses authored thresholds', () => {
  const t = complianceTuning(fixture)
  let s = { noContactSeconds: 0, decaySeconds: 0 }
  // Before decayRequiresNoContact, no burn.
  s = stepNoContactDecay(s, {
    inContactWithAny: false,
    dt: t.decayRequiresNoContact - 0.1,
    decayRequiresNoContact: t.decayRequiresNoContact,
    decaySecondsPerTier: t.decaySecondsPerTier,
    tier: 3,
  })
  assert.equal(s.tier, 3)
  assert.equal(s.decayed, false)

  s = stepNoContactDecay(s, {
    inContactWithAny: false,
    dt: 0.2,
    decayRequiresNoContact: t.decayRequiresNoContact,
    decaySecondsPerTier: t.decaySecondsPerTier,
    tier: 3,
  })
  // Now accumulating decay time but not a full tier yet.
  assert.equal(s.tier, 3)

  s = stepNoContactDecay(s, {
    inContactWithAny: false,
    dt: t.decaySecondsPerTier,
    decayRequiresNoContact: t.decayRequiresNoContact,
    decaySecondsPerTier: t.decaySecondsPerTier,
    tier: 3,
  })
  assert.equal(s.tier, 2)
  assert.equal(s.decayed, true)
})

test('data mutations alter counts, speeds, radii, and timing', () => {
  const mutated = structuredClone(fixture)
  mutated.pursuers['steering-committee'].count = 5
  mutated.pursuers.coordinator.speed = 9
  mutated.pursuers.coordinator.interceptRadius = 5
  mutated.compliance.caughtHoldSeconds = 0.5

  assert.equal(compilePursuitRoster(mutated, 4).length, 5)
  assert.equal(compilePursuitRoster(mutated, 2)[0].speed, 9)
  assert.equal(compilePursuitRoster(mutated, 2)[0].interceptRadius, 5)

  const hold = complianceTuning(mutated).caughtHoldSeconds
  let tracker = createContactTracker()
  tracker = stepContactTracker(tracker, {
    canCatch: true,
    distance: 0.5,
    interceptRadius: 5,
    dt: 0.4,
    holdSeconds: hold,
  })
  assert.equal(tracker.caught, false)
  tracker = stepContactTracker(tracker, {
    canCatch: true,
    distance: 0.5,
    interceptRadius: 5,
    dt: 0.2,
    holdSeconds: hold,
  })
  assert.equal(tracker.caught, true)
})

// At Heat 4 and 5 every car held a place in the ring, 11 m or more out, so
// someone standing still in the middle of it was never arrested.
test('once you stop, one car of the surround pulls up beside you and the rest hold the ring', () => {
  const cars = [{ x: 40, z: 0 }, { x: 0, z: 12 }, { x: -30, z: 0 }]
  assert.equal(leadCar(cars, 0, 0, true), cars[1])
  assert.equal(leadCar(cars, 0, 0, false), null, 'moving, they all go for the ring')
  assert.equal(leadCar([], 0, 0, true), null)
  assert.equal(leadCar([{ x: 5, z: 0 }, { x: -5, z: 0 }], 0, 0, true).x, 5, 'a tie goes to the first called')
})

test('approachAngles spreads multi-unit box attempts', () => {
  const a = approachAngles(3)
  assert.equal(a.length, 3)
  assert.ok(Math.abs(a[1] - a[0] - (Math.PI * 2) / 3) < 1e-9)
})

test('repaint-cancel contract is pure-clear of contact hold', () => {
  // Simulates cancelPursuit resetting contact after repaint.
  let tracker = createContactTracker()
  tracker = stepContactTracker(tracker, {
    canCatch: true,
    distance: 0.5,
    interceptRadius: 2,
    dt: 2,
    holdSeconds: 2.2,
  })
  assert.ok(tracker.hold > 0)
  tracker = createContactTracker()
  assert.equal(tracker.hold, 0)
  assert.equal(tracker.caught, false)
})

test('bystanders see officers and patrol cars near them, not drones or units driving off', () => {
  const at = (kind, x, z, extra = {}) => ({ kind, x, z, active: true, leaving: false, ...extra })
  assert.equal(groundUnitNear([], 0, 0, 7), false)
  assert.equal(groundUnitNear([at('foot', 3, 4)], 0, 0, 7), true)
  assert.equal(groundUnitNear([at('vehicle', 0, 6.9)], 0, 0, 7), true)
  assert.equal(groundUnitNear([at('vehicle', 0, 7.1)], 0, 0, 7), false)
  assert.equal(groundUnitNear([at('drone', 1, 1)], 0, 0, 7), false)
  assert.equal(groundUnitNear([at('foot', 1, 1, { leaving: true })], 0, 0, 7), false)
  assert.equal(groundUnitNear([at('foot', 1, 1, { active: false })], 0, 0, 7), false)
  assert.equal(groundUnitNear([at('drone', 1, 1), at('foot', 40, 40), at('vehicle', -2, 0)], 0, 0, 7), true)
})

// Outrun once, patrol cars trailed 100 m behind for the rest of BLACKOUT.
test('a car sent ahead waits near the place, out of sight and apart, until you turn up', () => {
  const post = { id: 'strip', x: 0, z: 0 }
  const spots = [{ x: 5, z: 0 }, { x: 0, z: 20 }, { x: 24, z: 0 }, { x: 50, z: 0 }, { x: 90, z: 0 }]
  assert.equal(postSpot(spots, post), spots[1], 'the nearest that leaves the place itself clear')
  assert.equal(postSpot(spots, post, { taken: [{ x: 0, z: 24 }] }), spots[2])
  assert.equal(postSpot(spots, post, { seen: (spot) => spot !== spots[3] }), spots[3])
  assert.equal(postSpot([spots[0], spots[4]], post), null)
  const car = { x: 50, z: 0, post }
  assert.equal(waitsAtPost(car, -200, 0), true)
  assert.equal(waitsAtPost(car, 120, 0), true)
  assert.equal(waitsAtPost(car, 85, 0), false, 'you drove past it')
  assert.equal(waitsAtPost(car, 0, -55), false, 'you are at the relay')
  assert.equal(waitsAtPost({ ...car, post: null }, -200, 0), false)
})

test('replacement calls keep the earliest outstanding deadline only while a vehicle slot remains vacant', () => {
  const three = compilePursuitRoster(npcs, 3)
  const four = compilePursuitRoster(npcs, 4)
  const pending = [{ slot: four[0], at: 12 }, { slot: four[2], at: 9 }]
  const plan = reconcileRoster([], three, pending)
  assert.deepEqual(plan.spawn, [])
  assert.deepEqual(plan.refills, [{ slot: three[0], at: 9 }])
  assert.deepEqual(reconcileRoster([{ id: 'a', kind: 'vehicle' }], three, pending).refills, [])
  const foot = reconcileRoster([], compilePursuitRoster(npcs, 2), pending)
  assert.deepEqual(foot.refills, [])
  assert.equal(foot.spawn[0].kind, 'foot')
  assert.deepEqual(reconcileRoster([], [], pending).refills, [])
  assert.deepEqual(pending.map(call => call.at), [12, 9])
})

test('nobody rams a car that is stopping, sits ahead or has only been noticed', async () => {
  const { RAM, ramPoint, chasePace } = await import('../game/pursuit-core.js')
  const you = { x: 0, z: 0, yaw: 0, speed: 20 }
  const behind = { x: .5, z: -9 }
  const go = (unit, target = you, tier = 3, time = 10) => ramPoint(unit, target, { tier, time })
  assert.equal(go(behind, you, RAM.tier - 1), null, 'low Heat only follows')
  assert.equal(go(behind, { ...you, speed: 3 }), null, 'pull over and they pull in behind')
  assert.equal(go({ x: 0, z: 8 }), null, 'one that got ahead waits to be passed')
  assert.equal(go({ x: 0, z: -40 }), null, 'too far back')
  assert.equal(go({ ...behind, ramAt: 12 }), null, 'one try at a time')
  const left = go(behind), right = go({ x: -2, z: -4 })
  assert.ok(left.x > 0 && right.x < 0, 'they go for the corner on their own side')
  assert.ok(left.z > 0 && left.z < 4, 'aimed at the rear quarter you are about to have there')
  // Turned a quarter: same place on the car, in the street's terms.
  const turned = ramPoint({ x: -9, z: -.5 }, { ...you, yaw: Math.PI / 2 }, { tier: 3, time: 10 })
  assert.ok(Math.abs(turned.x - left.z) < 1e-9 && Math.abs(turned.z + left.x) < 1e-9)
  assert.equal(chasePace(18, 10, 30), 18, 'close in, nobody has a secret gear')
  assert.equal(chasePace(18, 80, 8), 18)
  assert.ok(chasePace(18, 80, 20) > 20 && chasePace(18, 80, 60) <= 18 * 1.3)
})
