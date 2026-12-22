import assert from "node:assert/strict"
import { statSync } from "node:fs"
import { test } from "node:test"

import { BADCOMPANY_MIXES, FEATURED_RAFS_CRATE, GRAIL_MIX } from "../data/audio-library"
import { BADCO_FILMS } from "../data/badco-films"
import { ANGST_VIDEOS } from "../data/teenage-angst"
import { deckKey, deckTransport, detailScale, faderOffset, printIds, brooklynLight, mixerVolume, tvFraming, glassSize, petMarni, platterSeconds, roomPan, roomPixelRatio, roomTVSound, rotationDelta, scratchTurn, sleeveGesture, SPINDLE_X, START_STOP, stepChannel, wheelKey, wrap } from "./room-engine"

test("native mute survives a new iframe and a trip through Scores, independently in each room", () => {
  const remote = roomTVSound()
  let mute = true
  const player = { isMuted: () => mute, mute: () => { mute = true }, unMute: () => { mute = false } }
  remote.restore(player)
  assert.equal(mute, false)
  player.mute()
  remote.remember(player)
  remote.remember(null)
  player.unMute()
  remote.restore(player)
  assert.equal(mute, true)
  assert.equal(roomTVSound().muted, false)
  player.unMute()
  remote.remember(player)
  player.mute()
  remote.restore(player)
  assert.equal(mute, false)
})

test("only a full upward pull on the front sleeve loads a record, while swipes browse", () => {
  assert.deepEqual(sleeveGesture(16, -64, true), { lift: 1, flip: 0 })
  assert.deepEqual(sleeveGesture(0, -180, true), { lift: 1, flip: 0 })
  assert.deepEqual(sleeveGesture(0, -32, true), { lift: 0.5, flip: 0 })
  assert.deepEqual(sleeveGesture(0, -96, false), { lift: 0, flip: 0 })
  assert.deepEqual(sleeveGesture(0, 80, true), { lift: 0, flip: 0 })
  assert.deepEqual(sleeveGesture(-120, -80, true), { lift: 0, flip: 1 })
  assert.deepEqual(sleeveGesture(55, 18, false), { lift: 0, flip: -1 })
  assert.deepEqual(sleeveGesture(18, -3, true), { lift: 0, flip: 0 })
})

test("a fast swipe across the spindle cannot seek half a turn, diagonal label pushes reverse cleanly", () => {
  const right = { x: 1, y: 0 }, bottom = { x: 0, y: 1 }
  assert.equal(scratchTurn(right, { x: -1, y: 0 }), 0)
  assert.equal(scratchTurn(right, bottom), Math.PI / 2)
  assert.equal(scratchTurn(bottom, right), -Math.PI / 2)
  const a = { x: 0, y: 0 }, b = { x: 0.5, y: 0.5 }
  for (const axis of ["x", "y"] as const) {
    const turn = scratchTurn(a, b, axis)
    assert.ok(Math.abs(turn) > 0.7)
    assert.equal(turn + scratchTurn(b, a, axis), 0)
  }
})

test("the gold key toggles in place, retries the loaded stream and never rewinds it", () => {
  for (const deck of [0, 1] as const) {
    const other = deck === 0 ? 1 : 0
    assert.equal(deckTransport(deck, null, "rewind", false), null)
    assert.equal(deckTransport(deck, other, "rewind", false), null)
    assert.equal(deckTransport(deck, deck, "rewind", false), "rewind")
    assert.equal(deckTransport(deck, null, "start-stop", false), "load")
    assert.equal(deckTransport(deck, other, "start-stop", false), "load")
    assert.equal(deckTransport(deck, other, "start-stop", true), "load")
    assert.equal(deckTransport(deck, deck, "start-stop", true), "retry")
    assert.equal(deckTransport(deck, deck, "start-stop", false), "toggle")
  }
})

test("grabbing either edge of the mixer knob preserves volume and rail taps still jump", () => {
  for (const level of [0, 25, 50, 80, 100]) {
    for (const edge of [-0.014, 0.014]) {
      const x = (level / 50 - 1) * 0.071 + edge
      const offset = faderOffset(x, level)
      assert.equal(mixerVolume(x - offset), level)
      assert.equal(mixerVolume(x + 0.0355 - offset), Math.min(100, level + 25))
    }
  }
  assert.equal(faderOffset(-0.067, 80), 0)
})

test("Marni flicks his tail before scratching and extra taps cannot extend his break", () => {
  const one = petMarni(undefined, 0)
  const two = petMarni(one, 400)
  const three = petMarni(two, 800)
  const four = petMarni(three, 1200)
  assert.deepEqual([one, two, three, four].map(p => p.mood), ["purr", "purr", "warning", "scratch"])
  assert.equal(petMarni(four, four.until - 1), four)
  assert.deepEqual(petMarni(four, four.until), petMarni(undefined, four.until))
})

test("spaced out strokes and pausing at Marni’s warning let him relax", () => {
  const pause = petMarni(petMarni(petMarni(undefined, 0), 1000), 2200)
  const next = petMarni(pause, pause.until)
  assert.equal(next.mood, "purr")
  assert.equal(petMarni(next, next.until + 1).strokes, 1)
})

test("room detail resolves at Retina density after motion while bounding large buffers", () => {
  assert.equal(roomPixelRatio(633, 725, 2, false), 2.5)
  assert.equal(roomPixelRatio(390, 844, 3, false), 3)
  for (const moving of [true, false]) {
    const ratio = roomPixelRatio(3840, 2160, 2, moving)
    assert.ok(3840 * 2160 * ratio ** 2 <= (moving ? 3000000 : 6400000) + 1)
  }
})

test("the nearest deck corners and poster frames clear the portrait lens limit", () => {
  for (const aspect of [320 / 740, 375 / 812, 390 / 844, 393 / 852, 430 / 932, 9 / 16]) {
    const lens = aspect * Math.tan(47 * Math.PI / 180)
    // Half-width of the view at the front edge of the decks and the artwork.
    const depth = Math.hypot(1.012, 0.94) * detailScale(aspect, 56) - 0.14
    assert.ok(depth * lens > 0.625 * 1.04)
    assert.ok((2.62 * detailScale(aspect, 62) - 0.06) * lens > 1.394 * 1.04)
  }
  for (const aspect of [4 / 3, 16 / 10, 16 / 9]) {
    assert.equal(detailScale(aspect, 56), 1)
    assert.equal(detailScale(aspect, 62), 1)
  }
})

test("room prints have small first views, detailed originals and a complete still tour", () => {
  const prints = [...printIds, "spw", "spw-main-stage", "home-home", "runaway"]
  let bytes = 0
  for (const name of prints) {
    const dir = printIds.some(id => id === name) ? "badco/" : ""
    const size = statSync("public/room/preview/" + name + ".webp").size
    assert.ok(size > 0 && size < statSync("public/room/" + dir + name + ".webp").size)
    bytes += size
  }
  assert.ok(bytes < 400000, "12 print previews should fit within 400 kB")
  const records = statSync("public/room/own-records.webp").size
  assert.ok(records > 0 && records < 200000, "Raffi's own record fronts share one sheet under 200 kB")
  for (const shot of ["overview", "decks", "window", "door", "overview-phone", "decks-phone", "window-phone"]) {
    assert.ok(statSync("public/room/still/" + shot + ".webp").size > 0)
  }
})

test("Brooklyn light changes at 5am, 7am, 5pm and 9pm even on DST change days", () => {
  // These wall-clock hours are all after the switch to EDT in March or EST in November.
  for (const [month, day, offset] of [
    [3, 8, 4],
    [11, 1, 5],
  ]) {
    for (const [hour, before, after] of [
      [5, "midnight", "blue"],
      [7, "blue", "golden"],
      [17, "golden", "blue"],
      [21, "blue", "midnight"],
    ] as const) {
      const time = Date.UTC(2026, month - 1, day, hour + offset)
      assert.equal(brooklynLight(time - 1), before)
      assert.equal(brooklynLight(time), after)
    }
  }
})

test("the desktop fills the viewport at entry and fits the same CRT after the pullback", () => {
  for (const aspect of [16 / 9, 375 / 667]) {
    const entry = { width: 0.32 * aspect, height: 0.32 }
    const glass = { width: 0.426, height: 0.32 }
    assert.deepEqual(glassSize(aspect, -0.001), entry)
    assert.deepEqual(glassSize(aspect, 0), entry)
    assert.deepEqual(glassSize(aspect, 0.09), { width: (entry.width + glass.width) / 2, height: 0.32 })
    assert.deepEqual(glassSize(aspect, 0.18), glass)
    assert.deepEqual(glassSize(aspect, 4), glass)
  }
})

test("flipping through the room’s mixes and records wraps both ways without revealing the hidden tape", () => {
  for (const picks of [BADCOMPANY_MIXES, FEATURED_RAFS_CRATE]) {
    const n = picks.length
    assert.ok(n > 1)
    assert.equal(wrap(-1, n), n - 1)
    assert.equal(wrap(n, n), 0)
    for (let i = 0; i < n; i++) {
      assert.equal(wrap(i - 2 * n, n), i)
      assert.equal(wrap(i + 2 * n, n), i)
      assert.notEqual(picks[i].id, GRAIL_MIX.id)
      assert.notEqual(picks[i].url, GRAIL_MIX.url)
    }
  }
})

test("room swipes cross the back wall and keep turning after lifting the finger in either direction", () => {
  for (const width of [320, 390, 1366]) {
    const homeYaw = width < 768 ? Math.atan2(-2.61, 3.32) : Math.atan2(-1.25, 3.92)
    for (const direction of [-1, 1]) {
      const start = direction * (Math.PI - 0.01)
      const dx = -direction * Math.max(width, 440) / 4
      const first = roomPan(start, dx, width, homeYaw)
      const next = roomPan(first.yaw, dx, width, homeYaw)
      const continuous = roomPan(start, 2 * dx, width, homeYaw)
      assert.ok(Math.abs(rotationDelta(start, first.yaw) - direction * 2.55 / 4) < 1e-10)
      assert.ok(Math.abs(rotationDelta(first.yaw, next.yaw) - direction * 2.55 / 4) < 1e-10)
      assert.ok(Math.abs(next.lateral - continuous.lateral) < 1e-10)
      assert.ok(Math.abs(next.depth - continuous.depth) < 1e-10)
    }
  }
})

test("the camera stays continuous at the jersey and fireplace and comes home after a full turn", () => {
  const homeYaw = Math.atan2(-2.61, 3.32)
  const before = roomPan(Math.PI - 0.0001, 0, 390, homeYaw)
  const after = roomPan(-Math.PI + 0.0001, 0, 390, homeYaw)
  assert.ok(Math.abs(before.lateral - after.lateral) < 0.001)
  assert.equal(before.depth, after.depth)
  for (const direction of [-1, 1]) {
    let yaw = homeYaw
    for (let i = 0; i < 8; i++) {
      const shot = roomPan(yaw, direction * Math.PI / 4 * 440 / 2.55, 390, homeYaw)
      assert.ok(shot.lateral >= 0 && shot.lateral <= 1 && shot.depth >= 0 && shot.depth <= 1)
      yaw = shot.yaw
    }
    const home = roomPan(yaw, 0, 390, homeYaw)
    assert.ok(Math.abs(yaw - homeYaw) < 1e-10)
    assert.ok(home.lateral < 1e-10 && home.depth < 1e-10)
  }
})

test("dragging a record across the angle boundary preserves the short turn in either direction", () => {
  const edge = Math.PI - 0.08
  for (const [from, to, expected] of [
    [0.6, 0.6, 0],
    [-0.25, 0.5, 0.75],
    [0.5, -0.25, -0.75],
    [edge, -edge, 0.16],
    [-edge, edge, -0.16],
    [-Math.PI, Math.PI, 0],
  ]) {
    assert.ok(Math.abs(rotationDelta(from, to) - expected) < 1e-10, `turn from ${from} to ${to}`)
  }
})

test("the single Start/Stop target covers the gold cap and all four corners of its face", () => {
  assert.equal(deckKey(-0.150, 0.155), "start-stop")
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    assert.equal(deckKey(START_STOP.x - SPINDLE_X + x * START_STOP.width / 2,
      START_STOP.z + z * START_STOP.depth / 2), "start-stop")
  }
  assert.equal(deckKey(-0.227, 0.197), "start-stop")
  assert.equal(deckKey(-0.229, 0.197), undefined)
  assert.equal(deckKey(-0.124, 0.155), undefined)
  assert.equal(deckKey(-0.15, 0.128), undefined)
  assert.equal(deckKey(-0.15, 0.199), undefined)
})

test("the old front keys, power dial, speed switches, platter and mixer never trigger Start/Stop", () => {
  assert.equal(deckKey(-0.075, 0.21), undefined)
  assert.equal(deckKey(0.025, 0.21), undefined)
  assert.equal(deckKey(-0.0251, 0.205), undefined)
  assert.equal(deckKey(-0.0249, 0.205), undefined)
  assert.equal(deckKey(0, 0.158), undefined)
  assert.equal(deckKey(0.2, 0.21), undefined)
  assert.equal(deckKey(0, 0.3), undefined)
  for (const x of [-0.161, -0.135]) assert.equal(deckKey(x - SPINDLE_X, 0.167), undefined)
  assert.equal(deckKey(-0.209 - SPINDLE_X, 0.107), undefined)
  for (let i = 0; i < 360; i++) {
    const angle = i * Math.PI / 180
    assert.equal(deckKey(0.158 * Math.cos(angle), 0.158 * Math.sin(angle)), undefined)
  }
  for (const deck of [-0.392, 0.392]) {
    for (const x of [-0.1, 0, 0.1]) assert.equal(deckKey(x - deck - SPINDLE_X, 0.187), undefined)
  }
})

test("the master fader reaches mute, centre and full volume and clamps drags off the rail", () => {
  assert.deepEqual([-1, -0.071, -0.0355, 0, 0.0355, 0.071, 1].map(mixerVolume), [0, 0, 25, 50, 75, 100, 100])
})

test("a 33⅓ rpm platter scrubs 1.8 seconds per turn and stops just short of track end", () => {
  const turn = 2 * Math.PI
  assert.ok(Math.abs(platterSeconds(10, turn, 60) - 11.8) < 1e-10)
  assert.ok(Math.abs(platterSeconds(10, -turn / 4, 60) - 9.55) < 1e-10)
  assert.equal(platterSeconds(10, 0, 60), 10)
  assert.equal(platterSeconds(0.3, -turn, 60), 0)
  assert.equal(platterSeconds(59, turn, 60), 59.95)
  for (const duration of [0, 0.03, 0.05]) assert.equal(platterSeconds(0, turn, duration), 0)
})

test("the iPod wheel uses screen coordinates and includes the center and outer rim boundaries", () => {
  assert.equal(wheelKey(0, 0), "center")
  assert.equal(wheelKey(-0.37, 0), "center")
  assert.equal(wheelKey(0, -0.371), "menu")
  assert.equal(wheelKey(-0.8, 0.2), "prev")
  assert.equal(wheelKey(0.8, -0.2), "next")
  assert.equal(wheelKey(0.1, 0.8), "play")
  assert.equal(wheelKey(0, 1.1), "play")
  assert.equal(wheelKey(1.101, 0), undefined)
  assert.equal(wheelKey(-0.85, -0.85), undefined)
})

test("MTV BADCO runs the verified films from Hard Rock NYE to the Williamsburg rooftop and wraps both ways", () => {
  assert.deepEqual(BADCO_FILMS.map(film => film.id), [
    "hf3IWIgO7ZU", "_sjZ29CDky0", "13iyqbTlqY0",
    "LGVn5ROH68w", "2rnSR-WNIZA",
  ])
  assert.equal(BADCO_FILMS[wrap(-1, BADCO_FILMS.length)].title, "Williamsburg Hotel Rooftop · 9/29")
  assert.equal(BADCO_FILMS[wrap(BADCO_FILMS.length, BADCO_FILMS.length)].title, "Hard Rock New Year’s Eve")
})

test("the TV dial runs Scores, MTV BADCO and MTV Teenage Angst and wraps both ways", () => {
  assert.equal(stepChannel("scores", 1), "badco")
  assert.equal(stepChannel("badco", 1), "angst")
  assert.equal(stepChannel("angst", 1), "scores")
  assert.equal(stepChannel("scores", -1), "angst")
  assert.equal(stepChannel("angst", -1), "badco")
})

test("MTV Teenage Angst opens on I'm Just a Kid and lists each YouTube video once", () => {
  assert.deepEqual([ANGST_VIDEOS[0].artist, ANGST_VIDEOS[0].title], ["Simple Plan", "I’m Just a Kid"])
  const ids: string[] = ANGST_VIDEOS.map(video => video.id)
  assert.equal(new Set(ids).size, ids.length)
  for (const video of ANGST_VIDEOS) {
    assert.match(video.id, /^[\w-]{11}$/, `${video.title} needs an 11-character YouTube id`)
    assert.ok(video.artist && video.title)
  }
  for (const film of BADCO_FILMS) assert.ok(!ids.includes(film.id), `${film.title} belongs on MTV BADCO only`)
})

test("a recorded cassette stays above the TV and below the top controls", () => {
  for (const [width, height] of [[320, 568], [390, 844], [1280, 800], [1920, 1080]]) {
    const { distance, glass } = tvFraming(width, height, true)
    const top = height / 2 - .4 * glass / .576 * distance / (distance + .19)
    assert.ok(top >= 20, String(width))
    assert.ok(glass >= 268)
  }
})

test("the TV film surface matches the projected glass on phones and laptops", () => {
  for (const [w, h] of [[390, 844], [320, 568], [568, 320], [844, 390], [1366, 768], [1920, 1080]]) {
    const { fov, glass, distance } = tvFraming(w, h)
    const projected = h * 0.576 / (2 * distance * Math.tan(fov * Math.PI / 360))
    assert.ok(Math.abs(projected - glass) < 0.01)
    assert.ok(glass < w && glass * 0.75 <= h - 100)
  }
})
