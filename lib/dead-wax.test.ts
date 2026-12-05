import { test } from "node:test"
import assert from "node:assert/strict"
import {
  DW_CHAPTERS,
  DW_CLIP,
  DW_ENDING,
  DW_HIGH,
  DW_IDLE,
  DW_LOW,
  advanceStory,
  createDeadWax,
  dwAlive,
  loadChapter,
  retryChapter,
  skipStory,
  startDeadWax,
  stepDeadWax,
  type DwEnemyKind,
  type DwInput,
  type DwState,
} from "./dead-wax"

const STEP = 1 / 60

function run(s: DwState, input: Partial<DwInput>, seconds: number) {
  for (let t = 0; t < seconds; t += STEP) stepDeadWax(s, { ...DW_IDLE, ...input }, STEP)
}

/** An empty room with only what a test puts in it. */
function room(crates: number[] = [], enemies: [DwEnemyKind, number][] = []) {
  const s = createDeadWax()
  loadChapter(s, 0)
  s.crates = crates
  s.coffee = []
  s.record = { x: -100, found: false }
  s.enemies = []
  s.length = 900
  for (const [kind, x] of enemies) {
    s.enemies.push({
      id: s.nextId++, kind, x, hp: kind === "heavy" ? 4 : 2, maxHp: 2, facing: -1, mode: kind === "runner" ? "run" : "wait",
      timer: 0, aim: null, burst: 0, left: 0, flash: 0, down: -1, awake: true,
    })
  }
  return s
}

test("a run opens on comic panels, then Track 1 starts at the left of the street", () => {
  const s = createDeadWax()
  startDeadWax(s)
  assert.equal(s.phase, "story")
  assert.equal(s.story, DW_CHAPTERS[0].before)
  for (let i = 1; i < DW_CHAPTERS[0].before.length; i++) {
    advanceStory(s)
    assert.equal(s.phase, "story")
    assert.equal(s.panel, i)
  }
  advanceStory(s)
  assert.equal(s.phase, "playing")
  assert.equal(s.chapter, 0)
  assert.equal(s.x, 24)
  assert.equal(s.enemies.length, DW_CHAPTERS[0].enemies.length)
  const skipped = createDeadWax()
  startDeadWax(skipped)
  skipStory(skipped)
  assert.equal(skipped.phase, "playing")
})

test("crates stop a walk; a dive carries over one and lands clear of it", () => {
  const s = room([60])
  s.x = 30
  run(s, { move: 1 }, 2)
  assert.ok(Math.abs(s.x - 49) < 0.01, `walked into the crate: ${s.x}`)
  stepDeadWax(s, { ...DW_IDLE, dive: true }, STEP)
  assert.equal(s.posture, "dive")
  run(s, {}, 1.5)
  assert.equal(s.posture, "stand")
  assert.ok(s.x > 71, `the dive came down short or inside the crate: ${s.x}`)
})

test("eight rounds, then a reload before the next shot", () => {
  const s = room()
  run(s, { fire: true }, 1.7)
  assert.equal(s.shots, DW_CLIP)
  assert.equal(s.clip, 0)
  assert.ok(s.reload > 0)
  run(s, { fire: true }, 0.3)
  assert.equal(s.shots, DW_CLIP, "fired while reloading")
  run(s, {}, 1.2)
  assert.equal(s.clip, DW_CLIP)
  // An early reload tops up a part-used clip.
  run(s, { fire: true }, 0.25)
  stepDeadWax(s, { ...DW_IDLE, reload: true }, STEP)
  run(s, {}, 1.2)
  assert.equal(s.clip, DW_CLIP)
})

test("a lookout's tell, then one shot at what it sees: crouch behind a crate and it stops in the wood", () => {
  const open = room([], [["lookout", 120]])
  open.x = 40
  run(open, {}, 0.3)
  assert.equal(open.enemies[0].mode, "aim", "no tell before the shot")
  run(open, {}, 2)
  assert.ok(open.health < 100, "a lookout missed someone standing in the open")
  assert.equal(open.bullets.length, 0)

  const covered = room([52], [["lookout", 120]])
  covered.x = 40
  run(covered, { crouch: true }, 2.4)
  assert.equal(covered.health, 100, "the crate did not stop a low shot")
  assert.ok(covered.enemyShots >= 1)
})

test("a lookout fires chest-high at a dive, so the dive goes under it", () => {
  const s = room([], [["lookout", 120]])
  s.x = 40
  s.meter = 0
  run(s, {}, 0.5)
  stepDeadWax(s, { ...DW_IDLE, dive: true, move: -1 }, STEP)
  run(s, {}, 0.3)
  assert.equal(s.enemyShots, 1)
  assert.equal(s.bullets[0]?.y, DW_HIGH)
  run(s, {}, 0.2)
  assert.equal(s.health, 100)
})

test("a heavy's spread catches a dive but not a crouch behind a crate", () => {
  const diving = room([], [["heavy", 100]])
  diving.x = 40
  diving.meter = 0
  run(diving, {}, 0.7)
  stepDeadWax(diving, { ...DW_IDLE, dive: true, move: 1 }, STEP)
  run(diving, {}, 0.5)
  assert.ok(diving.health < 100, "the spread missed a dive")

  const covered = room([60], [["heavy", 100]])
  covered.x = 48
  run(covered, { crouch: true }, 2)
  assert.ok(covered.enemyShots >= 3)
  assert.equal(covered.health, 100)
})

test("slow motion: the meter drains, the street crawls, and a kill in it scores double", () => {
  const s = room([], [["lookout", 150]])
  s.x = 30
  s.enemies[0].timer = 10
  s.bullets.push({ x: 140, y: DW_LOW, vx: -100, owner: "enemy", damage: 1, life: 5 })
  run(s, { slow: true }, 0.5)
  assert.ok(s.meter < 90 && s.meter > 80, `meter ${s.meter}`)
  assert.ok(Math.abs(s.bullets[0].x - (140 - 100 * 0.5 * 0.3)) < 1, "the world did not slow")
  s.bullets = []
  run(s, { slow: true, fire: true }, 1)
  assert.equal(dwAlive(s).length, 0)
  assert.equal(s.styleKills, 1)
  assert.equal(s.score, 200)
  const meter = s.meter
  run(s, {}, 1)
  assert.ok(s.meter > meter, "the meter never refills")
})

test("coffee heals to a cap; a lost 45 pays once", () => {
  const s = room()
  s.health = 80
  s.coffee = [{ x: 40, taken: false }, { x: 60, taken: false }]
  s.record = { x: 70, found: false }
  s.x = 30
  run(s, { move: 1 }, 1.4)
  assert.equal(s.health, 100)
  assert.equal(s.coffee[1].taken, false, "a second coffee went to someone at full health")
  assert.equal(s.score, 300)
  assert.equal(s.records[0], true)
  run(s, { move: -1 }, 0.5)
  run(s, { move: 1 }, 0.5)
  assert.equal(s.score, 300)
})

test("the door stays shut while anyone's standing; clearing pays and turns the page", () => {
  const s = room([], [["lookout", 870]])
  s.enemies[0].awake = false
  s.enemies[0].timer = 99
  s.length = 900
  s.x = 886
  s.messageTime = 0
  run(s, {}, 0.1)
  assert.equal(s.phase, "playing")
  assert.equal(s.message, "NOT WHILE THEY'RE WATCHING")
  s.enemies[0].down = 0
  s.health = 70
  run(s, {}, 0.1)
  assert.equal(s.phase, "cleared")
  assert.equal(s.score, 500 + 70 * 5)
  run(s, {}, 2)
  assert.equal(s.phase, "story")
  assert.equal(s.chapter, 1)
  assert.equal(s.story, DW_CHAPTERS[1].before)
  skipStory(s)
  assert.equal(s.phase, "playing")
  assert.equal(s.checkpoint.score, 850)
})

test("going down slows to a stop; a retry goes back to the track's start at full health", () => {
  const s = room()
  s.score = 1200
  s.checkpoint = { score: 400, kills: 3, styleKills: 1, records: s.records.map(() => false) }
  s.health = 10
  s.bullets.push({ x: s.x + 10, y: DW_HIGH, vx: -100, owner: "enemy", damage: 20, life: 2 })
  run(s, {}, 0.3)
  assert.equal(s.phase, "dying")
  run(s, {}, 1.5)
  assert.equal(s.phase, "lost")
  retryChapter(s)
  assert.equal(s.phase, "playing")
  assert.equal(s.health, 100)
  assert.equal(s.score, 400)
  assert.equal(s.kills, 3)
})

test("every track can be finished, and the ending plays before the credits", () => {
  const s = createDeadWax()
  startDeadWax(s)
  skipStory(s)
  let guard = 0
  while (s.phase !== "won" && guard++ < 60 * 60 * 12) {
    if (s.phase === "story") {
      if (s.storyEnds === "won") assert.equal(s.story, DW_ENDING)
      advanceStory(s)
      continue
    }
    s.health = 100
    const alive = dwAlive(s)
    const nearest = alive.reduce<(typeof alive)[number] | undefined>(
      (best, enemy) => (!best || Math.abs(enemy.x - s.x) < Math.abs(best.x - s.x) ? enemy : best),
      undefined,
    )
    const input: DwInput = { ...DW_IDLE }
    const crateAhead = s.crates.some((crate) => crate - s.x > 0 && crate - s.x < 13)
    if (nearest && Math.abs(nearest.x - s.x) < 120) {
      const toward = Math.sign(nearest.x - s.x) || 1
      input.fire = true
      // Turn to face them; close the gap when a crate is in the line of fire.
      const blocked = s.crates.some((crate) => (crate - s.x) * toward > 0 && (crate - s.x) * toward < Math.abs(nearest.x - s.x))
      if (toward !== s.facing || (blocked && s.posture === "stand")) input.move = toward
      if (blocked && crateAhead && toward > 0) input.dive = true
    } else {
      input.move = 1
      if (crateAhead) input.dive = true
    }
    stepDeadWax(s, input, STEP)
  }
  assert.equal(s.phase, "won", `stuck in ${s.phase} on track ${s.chapter + 1} at x=${s.x.toFixed(1)} with ${dwAlive(s).length} left`)
  assert.ok(s.kills >= DW_CHAPTERS.reduce((sum, chapter) => sum + chapter.enemies.length, 0))
})
