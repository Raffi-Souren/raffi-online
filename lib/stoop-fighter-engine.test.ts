import { test } from "node:test"
import assert from "node:assert/strict"
import {
  STOOP_CAST, STOOP_IDLE, STOOP_MOVES, STOOP_RIVALS, advanceBout, advanceStoop, boutResult, createBout, createStoop, stepStoop,
  STOOP_FINISH_FRAMES, STOOP_LADDER, stoopFinishFrame,
  type StoopInput, type StoopState,
} from "./stoop-fighter-engine"

type Buttons = Partial<StoopInput>
function play(s: StoopState, ticks: number, p: Buttons = {}, cpu: Buttons = {}) {
  for (let i = 0; i < ticks; i++) stepStoop(s, { ...STOOP_IDLE, ...p }, { ...STOOP_IDLE, ...cpu })
}

function bout() {
  const s = createStoop()
  play(s, 90)
  assert.equal(s.phase, "fight")
  s.player.x = 280
  s.cpu.x = 360
  return s
}

test("health just lost stays lit through the combo, then drains to the real bar", () => {
  const s = bout()
  play(s, 7, { punch:true })
  const first = s.cpu.hp
  assert.ok(first < 100)
  assert.equal(s.cpu.worn,100)
  play(s, 15)
  assert.equal(s.cpu.worn,100,"the lost chunk holds while the hit can still be followed up")
  // A second hit adds to the same chunk instead of restarting it.
  s.cpu.x = 360
  play(s, 7, { punch:true })
  assert.ok(s.cpu.hp < first)
  assert.equal(s.cpu.worn,100)
  play(s, 40)
  assert.ok(s.cpu.worn < 100 && s.cpu.worn >= s.cpu.hp)
  play(s, 60)
  assert.equal(s.cpu.worn,s.cpu.hp)
  assert.equal(s.player.worn,100)
})

test("a blocked hit lights nothing, and the knockout chunk drains before the result", () => {
  const guard = bout()
  play(guard, 7, { punch:true }, { guard:true })
  assert.equal(guard.impact?.blocked,true)
  assert.equal(guard.cpu.worn,guard.cpu.hp)
  const s = bout()
  s.cpu.hp = s.cpu.worn = 4
  play(s, 7, { punch:true })
  assert.equal(s.cpu.hp,0)
  assert.equal(stoopFinishFrame(s,6).cpu.worn,4)
  assert.equal(stoopFinishFrame(s,STOOP_FINISH_FRAMES).cpu.worn,0)
  // Time up freezes the match with both standing. Nothing may stay half lit.
  const late = bout()
  late.phaseFrame = 60*60-8
  play(late, 7, { punch:true })
  assert.ok(late.cpu.worn > late.cpu.hp)
  play(late, 1)
  assert.notEqual(late.phase,"fight")
  assert.equal(late.cpu.worn,late.cpu.hp)
})

test("the last punch holds contact, then releases both fighters without advancing the round", () => {
  for (const left of [true, false]) {
    const s = bout()
    const [attacker, target] = left ? ["player","cpu"] as const : ["cpu","player"] as const
    s[target].hp = 4
    play(s, 7, { punch:left }, { punch:!left })
    assert.equal(s.winner,attacker)
    const snapshot = structuredClone(s)
    assert.deepEqual(stoopFinishFrame(s,0),s)
    assert.equal(stoopFinishFrame(s,3)[target].x,s[target].x)
    assert.ok(stoopFinishFrame(s,3).impact)
    const air = stoopFinishFrame(s,18)
    assert.ok(air[target].height > 15)
    assert.ok((air[target].x-s[target].x)*s[attacker].facing > 20)
    assert.equal(air.impact,null)
    const last = stoopFinishFrame(s,STOOP_FINISH_FRAMES)
    assert.equal(last[target].height,0)
    assert.equal(last[target].action,"down")
    assert.equal(last[attacker].action,"idle")
    assert.equal(last.score,s.score)
    assert.equal(last.seconds,s.seconds)
    assert.equal(last.frame,s.frame)
    assert.deepEqual(stoopFinishFrame(s,500),last)
    assert.deepEqual(s,snapshot)
    advanceStoop(s)
    assert.equal(s[target].hp,100)
    assert.equal(s.phaseFrame,0)
  }
})

test("the impact shows the exact health just lost, including trades and blocked hits", () => {
  const s = bout()
  s.player.hp = 4
  s.cpu.hp = 3
  play(s,7,{punch:true},{punch:true})
  assert.equal(s.impact?.playerHp,4)
  assert.equal(s.impact?.cpuHp,3)
  const guard = bout()
  play(guard,7,{punch:true},{guard:true})
  assert.equal(guard.impact?.cpuHp,guard.cpu.hp)
  play(guard,11)
  assert.equal(guard.impact,null)
})

test("a double knockdown respects both corners, airborne winners land and timeouts skip the fall", () => {
  const s = bout()
  s.cpu.hp = s.player.hp = 1
  play(s,7,{punch:true},{punch:true})
  assert.equal(s.winner,"draw")
  s.player.x = 42
  s.cpu.x = 598
  const last = stoopFinishFrame(s,STOOP_FINISH_FRAMES)
  assert.equal(last.player.x,40)
  assert.equal(last.cpu.x,600)
  assert.equal(last.player.action,"down")
  assert.equal(last.cpu.action,"down")
  Object.assign(s.cpu,{hp:1,height:68,action:"airKick",duration:26,depth:24})
  const winner = stoopFinishFrame(s,STOOP_FINISH_FRAMES).cpu
  assert.equal(winner.height,0)
  assert.equal(winner.depth,0)
  assert.equal(winner.action,"idle")
  const timeout = bout()
  timeout.phaseFrame = 3599
  play(timeout,1)
  assert.equal(stoopFinishFrame(timeout,10),timeout)
})

test("the intro holds the clock, a tie replays the round and the lead wins at the bell", () => {
  const s = createStoop()
  play(s, 89, { kick: true, right: true })
  assert.equal(s.phase, "intro")
  assert.equal(s.player.action, "idle")
  assert.equal(s.seconds, 60)
  play(s, 1 + 60 * 60 - 1)
  assert.equal(s.seconds, 1)
  play(s, 1)
  assert.equal(s.winner, "draw")
  assert.equal(s.phase, "round")
  advanceStoop(s)
  assert.equal(s.round, 1)
  play(s, 90)
  s.cpu.hp = 95
  play(s, 60 * 60)
  assert.equal(s.winner, "player")
  assert.equal(s.player.wins, 1)
  advanceStoop(s)
  assert.equal(s.round, 2)
  assert.equal(s.cpu.hp, 100)
})

test("jab lands once during its active frames, countering a kick before it comes out", () => {
  const s = bout()
  play(s, 1, { punch: true }, { kick: true })
  play(s, STOOP_MOVES.jab.start - 1)
  assert.equal(s.cpu.hp, 100)
  play(s, 1)
  const hp = s.cpu.hp
  assert.ok(hp < 100 - STOOP_MOVES.jab.damage)
  assert.ok(s.impact?.counter)
  play(s, 15)
  assert.equal(s.cpu.hp, hp)
  assert.equal(s.player.hp, 100)
})

test("symmetric hits trade and a simultaneous last point is a draw", () => {
  const s = bout()
  s.player.hp = s.cpu.hp = 1
  play(s, 10, { punch: true }, { punch: true })
  assert.equal(s.winner, "draw")
  assert.equal(s.player.hp, 0)
  assert.equal(s.cpu.hp, 0)
  assert.equal(s.cpu.wins + s.player.wins, 0)
})

test("check high, duck a jab, guard a sweep low, jump over a low and catch a crouching guard from above", () => {
  const checked = bout()
  play(checked, 8, { guard: true }, { punch: true })
  assert.equal(checked.player.hp, 100)
  assert.equal(checked.impact?.blocked, true)
  const duck = bout()
  play(duck, 9, { down: true }, { punch: true })
  assert.equal(duck.player.hp, 100)
  assert.equal(duck.impact, null)
  const sweep = bout()
  play(sweep, 17, { guard: true }, { down: true, kick: true })
  assert.ok(sweep.player.hp < 100)
  assert.equal(sweep.player.action, "down")
  const low = bout()
  play(low, 17, { down: true, guard: true }, { down: true, kick: true })
  assert.equal(low.player.hp, 100)
  assert.equal(low.impact?.blocked, true)
  const jump = bout()
  play(jump, 20, { up: true }, { kick: true, down: true })
  assert.ok(jump.player.height > 95)
  assert.equal(jump.player.hp, 100)
  const high = bout()
  play(high, 22, { up: true }, { down: true, guard: true })
  play(high, 21, { kick: true }, { down: true, guard: true })
  assert.ok(high.cpu.hp < 100)
})

test("clean jab chains into a launcher and one airborne follow-up, a blocked jab does not", () => {
  const s = bout()
  play(s, 6, { punch: true })
  play(s, 14, { kick: true })
  assert.ok(s.cpu.height > 0)
  assert.equal(s.player.combo, 2)
  play(s, 15, { punch: true })
  assert.equal(s.player.combo, 3)
  assert.ok(s.cpu.hp < 75)
  play(s, 90)
  assert.equal(s.cpu.height, 0)
  assert.equal(s.player.combo, 0)
  const blocked = bout()
  play(blocked, 7, { punch: true }, { guard: true })
  play(blocked, 6, { kick: true }, { guard: true })
  assert.equal(blocked.player.action, "jab")
  assert.equal(blocked.player.combo, 0)
})

test("a sweep that missed leaves time to step in and punish", () => {
  const s = bout()
  s.cpu.x = 420
  play(s, 18, {}, { down: true, kick: true })
  play(s, 9, { right: true })
  play(s, 13, { kick: true })
  assert.ok(s.cpu.hp < 100)
  assert.equal(s.player.hp, 100)
})

test("fighters turn on a jump-over, stay apart on the ground, and cannot walk out of the yard", () => {
  const s = bout()
  play(s, 50, { up: true, right: true })
  assert.equal(s.player.facing, -1)
  assert.equal(s.cpu.facing, 1)
  assert.equal(s.player.height, 0)
  play(s, 300, { left: true }, { left: true })
  assert.ok(s.cpu.x >= 30)
  assert.ok(s.player.x - s.cpu.x >= 48)
})

test("win two rounds to advance, reset after a loss and clear the ladder exactly once", () => {
  const s = createStoop()
  function winRound(won: boolean) {
    play(s, 90)
    s.player.x = 280
    s.cpu.x = 360
    if (won) s.cpu.hp = 1
    else s.player.hp = 1
    play(s, 10, { punch: won }, { punch: !won })
    const frozen = structuredClone(s)
    play(s, 200, { kick: true })
    assert.deepEqual(s, frozen)
  }
  for (let i = 0; i < STOOP_RIVALS.length; i++) {
    const start = s.score
    assert.equal(s.stage, i)
    if (i === 1) {
      for (const won of [true, false, false]) {
        winRound(won)
        if (s.phase !== "lost") advanceStoop(s)
      }
      assert.equal(s.phase, "lost")
      advanceStoop(s)
      assert.equal(s.score, start)
      assert.equal(s.stage, i)
    }
    winRound(true)
    assert.equal(s.phase, "round")
    advanceStoop(s)
    winRound(true)
    assert.ok(s.score > start)
    assert.equal(s.phase, i === STOOP_RIVALS.length - 1 ? "won" : "match")
    advanceStoop(s)
  }
  assert.deepEqual(s, createStoop())
})

test("the four deterministic challengers can all close, land hits and take a round", () => {
  const simulate = (stage: number) => {
    const s = createStoop()
    s.stage = stage
    const attacks = new Set<string>()
    for (let i = 0; i < 60 * 60 + 100; i++) {
      stepStoop(s, STOOP_IDLE)
      if (s.cpu.action in STOOP_MOVES) attacks.add(s.cpu.action)
    }
    assert.equal(s.winner, "cpu")
    assert.ok(s.player.hp < 50)
    return { s, attacks: Array.from(attacks) }
  }
  const styles = STOOP_RIVALS.map((_, i) => {
    const first = simulate(i)
    assert.deepEqual(simulate(i), first)
    return first.attacks.join(",")
  })
  assert.equal(new Set(styles).size, STOOP_RIVALS.length)
})

function arcadeRound(pick: number, stage: number) {
  const s = createStoop(pick)
  for (let j = 0; j < stage; j++) {
    s.phase = "match"
    advanceStoop(s)
  }
  return s
}

test("the arcade ladder shortens the time to a knockout for every pick with no health advantage", () => {
  assert.equal(STOOP_LADDER.length, STOOP_RIVALS.length)
  assert.equal(new Set(STOOP_LADDER.map(rung => rung.title)).size, 4)
  for (let i = 0; i < STOOP_CAST.length; i++) {
    let previous = Infinity
    for (const [stage, rung] of Array.from(STOOP_LADDER.entries())) {
      const s = arcadeRound(i, stage)
      assert.equal(s.player.hp, s.cpu.hp)
      for (let t = 0; !s.winner && t < 60 * 60; t++) stepStoop(s, STOOP_IDLE)
      assert.equal(s.winner, "cpu")
      assert.ok(previous - s.frame >= 45, `${STOOP_CAST[i].name} · ${rung.title} · ${previous} to ${s.frame}`)
      previous = s.frame
    }
  }
})

test("a repeated standing kick works in the opener and becomes less effective at each venue", () => {
  const kicks = { ...STOOP_IDLE, kick: true }
  const margins = STOOP_RIVALS.map((_, stage) => {
    // Different picks have armour, reach or faster attacks. Compare the whole cast.
    return STOOP_CAST.reduce((sum, _, pick) => {
      const s = arcadeRound(pick, stage)
      for (let t = 0; !s.winner && t < 62 * 60; t++) stepStoop(s, kicks)
      return sum + s.player.hp - s.cpu.hp
    }, 0)
  })
  assert.ok(margins[0] > 0 && margins[3] < 0)
  for (let i = 1; i < margins.length; i++) assert.ok(margins[i] < margins[i - 1], margins.join(", "))
})

test("later rounds read slow attacks, hold guard through contact and take their turn on recovery", () => {
  const s = bout()
  s.stage = 3
  const kick = { ...STOOP_IDLE, kick: true }
  for (let t = 0; t < 6; t++) {
    stepStoop(s, kick)
    assert.notEqual(s.cpu.action, "guard", "no instant response to an unseen button")
  }
  for (let t = 6; t <= STOOP_MOVES.kick.start; t++) stepStoop(s, kick)
  assert.equal(s.cpu.action, "block")
  assert.equal(s.cpu.hp, 100)
  for (let t = 0; t < 18; t++) stepStoop(s, STOOP_IDLE)
  assert.ok(s.player.hp < 100, "an exposed kick should invite a punish")
  const first = bout()
  for (let i = 0; i < 12; i++) stepStoop(first, kick)
  assert.equal(first.cpu.hp, 100 - STOOP_MOVES.kick.damage)
})

test("the final opponent converts a confirmed jab into a launcher and a juggle, but never on block", () => {
  for (const guard of [false, true]) {
    const s = bout()
    s.stage = 3
    s.aiWait = 0
    s.aiBeat = 2
    let combo = 0
    for (let i = 0; i < 36; i++) {
      stepStoop(s, { ...STOOP_IDLE, guard })
      combo = Math.max(combo, s.cpu.combo)
    }
    assert.equal(combo, guard ? 0 : 3)
    if (guard) assert.equal(s.player.hp, 100)
  }
})

test("air kicks have a short landing recovery, then both feet can move again", () => {
  const s = bout()
  s.cpu.x = 565
  play(s, 28, { up: true })
  play(s, 1, { kick: true })
  play(s, 23)
  assert.equal(s.player.height, 0)
  const before = s.player.x
  play(s, 10, { right: true })
  assert.ok(s.player.x > before)
  assert.equal(s.player.action, "walk")
})

test("a full hand of held buttons cannot automate the launch combo", () => {
  const s = bout()
  play(s, 26, { punch: true, kick: true })
  assert.equal(s.player.combo, 1)
  assert.equal(s.cpu.height, 0)
})

test("holding the original jab through the launcher still requires a second press to juggle", () => {
  const s = bout()
  play(s, 6, { punch: true })
  play(s, 25, { punch: true, kick: true })
  assert.equal(s.player.combo, 2)
  assert.ok(s.cpu.height > 0)
})

function clearLadder(pick = 0) {
  const s = createStoop(pick)
  let pad = STOOP_IDLE
  let wins = 0
  for (let tick = 0; tick < 60 * 240; tick++) {
    if (s.winner === "player") wins++
    if (s.phase === "won" || s.phase === "lost") break
    if (s.phase === "match" || s.phase === "round") {
      advanceStoop(s)
      pad = STOOP_IDLE
    }
    if (tick % 9 === 0) {
      const { player: p, cpu: d } = s
      const gap = Math.abs(p.x - d.x)
      const strike = STOOP_MOVES[d.action as keyof typeof STOOP_MOVES]
      pad = { ...STOOP_IDLE }
      if (p.action === "jab" && p.contact === "hit") pad.kick = true
      else if (p.launcher && p.contact === "hit") pad.punch = true
      else if (gap < 140 && strike && d.actionFrame < strike.start + strike.active) {
        pad.guard = true
        pad.down = d.crouching
      } else if (gap > 85) {
        pad.left = p.facing < 0
        pad.right = !pad.left
      } else if (d.crouching) pad.down = pad.kick = true
      else pad.punch = true
    }
    stepStoop(s, pad)
  }
  assert.equal(s.phase, "won")
  assert.equal(wins, STOOP_RIVALS.length * 2)
}

test("play through the whole ladder using only buttons, with a decision every 150 ms", () => {
  clearLadder()
})

test("the same 150 ms button-only player can clear all eleven alternate ladders", () => {
  for (let pick = 1; pick < STOOP_CAST.length; pick++) clearLadder(pick)
})

test("each pick keeps its own four opponents through draws and retries without mirrors", () => {
  assert.equal(STOOP_CAST.length, 12)
  assert.equal(new Set(STOOP_CAST.map(c => c.perk)).size, 12)
  assert.ok(STOOP_CAST.every(c => c.perk.length < 35))
  assert.deepEqual(STOOP_CAST.slice(5).map(c => c.name), ["Kit", "Roar", "Stripes", "Jet", "Knox", "Vega", "Circuit"])
  assert.deepEqual(createStoop(-1), createStoop())
  assert.deepEqual(createStoop(12), createStoop())
  assert.deepEqual(createStoop(1.5), createStoop())
  const seen = new Set<number>()
  for (let pick = 0; pick < STOOP_CAST.length; pick++) {
    const s = createStoop(pick)
    const opponents = new Set<number>()
    for (let i = 0; i < 4; i++) {
      const id = s.rival
      assert.notEqual(id, pick)
      assert.ok(STOOP_CAST[id].tip.length)
      if (pick === 0) assert.equal(id, i+1)
      opponents.add(id)
      seen.add(id)
      for (const phase of ["round", "lost"] as const) {
        s.phase = phase
        advanceStoop(s)
        assert.equal(s.pick, pick)
        assert.equal(s.rival, id)
      }
      s.phase = i === 3 ? "won" : "match"
      advanceStoop(s)
    }
    assert.equal(opponents.size, 4)
    if (pick) assert.ok(Array.from(opponents).filter(id => id >= 5).length >= 2)
    assert.deepEqual(s, createStoop(pick))
  }
  assert.equal(seen.size, STOOP_CAST.length)
})

test("all eleven alternative picks have a distinct, measurable perk", () => {
  function spar(pick: number, frames: number, input: Buttons, cpu: Buttons = {}, gap = 80) {
    const s = createStoop(pick)
    play(s, 90)
    s.cpu.x = s.player.x + gap
    play(s, frames, input, cpu)
    return s
  }
  const jab = { punch: true }, kick = { kick: true }
  assert.equal(spar(1, 7, jab).cpu.hp, spar(0, 7, jab).cpu.hp - 2)
  assert.equal(spar(0, 12, kick, {}, 144).cpu.hp, 100)
  assert.ok(spar(2, 12, kick, {}, 144).cpu.hp < 100)
  const fly = (pick: number) => {
    const s = spar(pick, 22, { up: true })
    play(s, 21, kick)
    return s.cpu.hp
  }
  assert.equal(fly(3), fly(0) - 4)
  assert.equal(spar(4, 7, jab, kick).cpu.hp, spar(0, 7, jab, kick).cpu.hp - 4)
  assert.equal(spar(4, 7, jab).cpu.hp, spar(0, 7, jab).cpu.hp)
  assert.ok(spar(5, 8, { right: true }, {}, 180).player.x > spar(0, 8, { right: true }, {}, 180).player.x + 6)
  assert.equal(spar(6, 14, kick).cpu.hp, spar(0, 14, kick).cpu.hp - 3)
  assert.equal(spar(0, 8, kick).cpu.hp, 100)
  assert.ok(spar(7, 8, kick).cpu.hp < 100)
  assert.equal(spar(7, 14, kick).cpu.hp, spar(0, 14, kick).cpu.hp)
  const drift = (pick: number) => {
    const s = spar(pick, 10, { up: true }, {}, 200)
    play(s, 8, { right: true })
    return s.player.x
  }
  assert.ok(drift(8) > drift(0) + 4)
  assert.equal(spar(9, 14, {}, kick).player.hp, spar(0, 14, {}, kick).player.hp + 2)
  const sweep = { down: true, kick: true }
  assert.equal(spar(10, 16, sweep).cpu.hp, spar(0, 16, sweep).cpu.hp - 5)
  assert.equal(spar(11, 11, { guard: true }, jab).player.action, "guard")
  assert.equal(spar(0, 11, { guard: true }, jab).player.action, "block")
})

test("guard plus up steps off the line, but a sweep tracks and late jabs punish", () => {
  const dodge = { guard: true, up: true }
  const s = bout()
  play(s, 1, dodge, { punch: true })
  play(s, 8)
  assert.equal(s.player.height, 0)
  assert.equal(s.player.action, "sidestep")
  assert.ok(s.player.depth >= 42)
  assert.equal(s.player.hp, 100)
  assert.equal(s.impact, null)
  play(s, 13)
  assert.equal(s.player.depth, 0)
  play(s, 5, {}, { punch: true })
  assert.equal(s.callout, "Punish!")
  assert.ok(s.player.hp < 100)
  const tracked = bout()
  play(tracked, 15, dodge, { down: true, kick: true })
  assert.equal(tracked.player.action, "down")
  assert.ok(tracked.player.hp < 100)
  play(tracked, 36)
  assert.equal(tracked.player.depth, 0)
  const held = bout()
  play(held, 42, dodge)
  assert.equal(held.player.action, "guard")
  assert.equal(held.player.depth, 0)
})

test("backdash needs two fresh taps away, escapes by distance and has no invulnerable frames", () => {
  const back = { left: true }
  const s = bout()
  play(s, 1, back)
  play(s, 2)
  const before = s.player.x
  play(s, 12, back, { kick: true })
  assert.equal(s.player.action, "backdash")
  assert.ok(before - s.player.x > 60)
  assert.equal(s.player.hp, 100)
  play(s, 20, back)
  assert.equal(s.player.action, "walk")
  const late = bout()
  play(late, 1, back)
  play(late, 14)
  play(late, 1, back)
  assert.equal(late.player.action, "walk")
  const pinned = bout()
  pinned.player.x = 40
  pinned.cpu.x = 120
  play(pinned, 1, back)
  play(pinned, 1)
  play(pinned, 12, back, { kick: true })
  assert.ok(pinned.player.x >= 40)
  assert.ok(pinned.player.hp < 100)
  const right = bout()
  right.player.x = 360
  right.cpu.x = 280
  play(right, 1)
  play(right, 1, { right: true })
  play(right, 1)
  play(right, 1, { right: true })
  assert.equal(right.player.action, "backdash")
  assert.ok(right.player.vx > 0)
})

test("a grounded kick must actually reach the wall to stagger, opening one follow-up", () => {
  const s = bout()
  s.player.x = 503
  s.cpu.x = 584
  play(s, 10, { kick: true })
  assert.equal(s.cpu.action, "hurt")
  play(s, 5)
  assert.equal(s.cpu.action, "wall")
  assert.ok(s.cpu.x <= 600 && s.cpu.vx < 0)
  assert.equal(s.callout, "Wall stagger!")
  play(s, 28, { kick: true })
  assert.equal(s.player.combo, 2)
  assert.equal(s.cpu.action, "hurt")
  play(s, 11)
  assert.notEqual(s.cpu.action, "wall")
  const open = bout()
  play(open, 19, { kick: true })
  assert.equal(open.cpu.action, "hurt")
  const guarded = bout()
  guarded.player.x = 505
  guarded.cpu.x = 600
  play(guarded, 18, { kick: true }, { guard: true })
  assert.equal(guarded.cpu.action, "block")
  assert.equal(guarded.cpu.hp, 100)
})

test("a timed punch on the return step can punish a missed standing kick", () => {
  const s = bout()
  play(s, 1, { up: true, guard: true }, { kick: true })
  play(s, 19)
  assert.equal(s.player.action, "sidestep")
  assert.equal(s.player.hp, 100)
  play(s, 5, { punch: true })
  assert.equal(s.player.action, "jab")
  assert.equal(s.player.depth, 0)
  assert.equal(s.callout, "Punish!")
  assert.equal(s.cpu.hp, 100 - STOOP_MOVES.jab.damage - 2)
})

test("a bout from the roof is Sonny against somebody else, and one round settles it", () => {
  const rivals = new Set<number>()
  for (let seed=0;seed<40;seed++) {
    const s = createBout(seed)
    assert.equal(s.pick,0)
    assert.ok(s.rival > 0 && s.rival < STOOP_CAST.length)
    rivals.add(s.rival)
    assert.equal(boutResult(s),null)
  }
  assert.equal(rivals.size,STOOP_CAST.length-1)
  const s = createBout(7)
  s.phase = "fight"
  s.player.x = 280
  s.cpu.x = 350
  s.cpu.hp = 1
  for (let i=0;i<7;i++) stepStoop(s,{...STOOP_IDLE,punch:true},STOOP_IDLE)
  assert.equal(boutResult(s),"won")
  s.winner = "cpu"
  assert.equal(boutResult(s),"lost")
  s.winner = "draw"
  assert.equal(boutResult(s),null)
  const { rival, stage } = s
  advanceBout(s)
  assert.deepEqual([s.phase,s.rival,s.stage,s.player.wins,s.cpu.wins],["intro",rival,stage,0,0])
})
