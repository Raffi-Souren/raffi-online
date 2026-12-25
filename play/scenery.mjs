// The new streets in the real renderer: looked at from where a player stands, then walked and driven with keys.
// node play/scenery.mjs <looks|walks|drive> <hour> <tier> [phone] [radio]
import { launch, visitor, DESKTOP, PHONE } from './lib.mjs'
import { openCity, run, walk, drive, shot, say, where, finish } from './city.mjs'
const [part, hour, tier, ...how] = process.argv.slice(2), phone = how.includes('phone')
// Where the player stands, what they turn to look at, and how far down they look.
const LOOKS = {
  'dt-market': [[-26, -372.6], [-26, -350]], 'dt-aisle': [[-39.6, -354], [-38, -330]], 'dt-garage': [[-97.4, -262], [-76, -276]], 'dt-garage-s': [[-100, -300], [-78, -290]],
  'dt-green': [[128, -369], [128, -334]], 'dt-record': [[118, -326], [128, -334], 0.34], 'dt-screen': [[196, -192], [150, -193.4], -0.02], 'dt-booth': [[176, -210], [201, -178]],
  'dt-row-court': [[-96.5, -226], [-84, -240]], 'dt-row-smith': [[216, -304], [207, -322]], 'dt-row-mont': [[110, -384], [124, -396]], 'dt-fulton': [[-62, -252], [0, -250]], 'dt-fulton-e': [[206, -254], [140, -252]],
  'dt-mini': [[121, -103], [140, -96], 0.36], 'dt-hand': [[-148, -99], [-136, -94]], 'dt-dogs': [[-92, -336], [-70, -340]], 'dt-picnic': [[-90, -300], [-70, -322]], 'dt-smith-e': [[227.6, -170], [262, -196]],
  'dt-pigeon': [[-12, -262], [-16, -244], 0.02], 'dt-court-n': [[-97, -160], [-97, -200]], 'dt-mont': [[-60, -372], [40, -376]], 'dt-smith': [[227, -180], [222, -240]],
  'shop-barber': [[-336, -119], [-330, -131]], 'shop-thrift': [[-190, -116], [-180, -131], 0.04], 'shop-station': [[156, -108], [160, -130], 0.02], 'shop-casa': [[-26, 20], [-18, 34], 0.04], 'shop-patio': [[-5.5, 26.4], [-5.5, 38], 0.1], 'shop-cards': [[-36, 30], [-28, 38], 0.02],
  'rh-start': [[362, 40], [400, 44]], 'rh-rails': [[430, 143], [470, 144], 0.25], 'rh-rails-road': [[381, 112], [396, 136], 0.25], 'rh-mural': [[394, 44], [430, 46], 0.04], 'rh-trucks': [[474, 17], [480, 34]], 'rh-canyon': [[512, 70], [470, 40]], 'rh-farm': [[459.5, 205], [460, 236], 0.3], 'rh-silos': [[590, 240], [622, 262], 0.02], 'rh-silos-far': [[545, 190], [640, 270], 0.04], 'rh-piers': [[612, 190], [660, 90], 0.06], 'rh-ship': [[655, 60], [690, 60], 0.02], 'rh-waves': [[578, 236], [640, 268], 0.16], 'rh-seats': [[617, 250], [650, 262], -0.06], 'rh-field': [[448, 6], [490, -36], 0.3], 'rh-bergen': [[430, 25], [500, 25]],
  'md-gate': [[-420, 64], [-420, 121], 0], 'md-doors': [[-420, 113], [-420, 121], 0], 'md-doors-near': [[-420, 118.4], [-420, 121], 0], 'md-walk': [[-420, 32], [-420, 110], 0.08], 'md-pub': [[-430, 28], [-446, 48], 0.06], 'md-court': [[-306, 36], [-289, 60], 0.3], 'md-tail': [[-250, 40], [-222, 76]], 'md-crest': [[-242, 72], [-231, 65], 0.4], 'md-henry': [[-402.6, -20], [-412, 60], 0.06], 'md-ring': [[-535, 130], [-500, 170], 0.02], 'md-clinton': [[-267, 40], [-262, 100]],
}
// Rooms you should be able to stroll through without touching a rail.
const WALKS = {
  market: [[-26, -374], [-39.6, -358], [-39.6, -334], [-26, -322], [-12, -334], [-12, -358], [-26, -374]],
  green: [[128, -371], [120, -350], [115, -334], [116, -345], [140, -345], [141, -334], [136, -350], [128, -371]],
  cinema: [[219, -190], [205, -193.4], [180, -193.4], [160, -193.4]],
  patio: [[-5.5, 21], [-5.5, 30], [-5.5, 36.4], [-9.4, 36.4], [-5.5, 36.4], [-5.5, 28]],
  'red hook': [[420, 25], [470, 25], [480, 28], [512, 40], [512, 70], [508, 110]],
  'match day': [[-420, 24], [-420, 60], [-420, 100], [-420, 112]],
}
// The gold line to each, in a car, as if tapped on the map.
const LEGS = [['montague', -40, -376], ['smith', 222, -330], ['fulton', 60, -250], ['atlantic', 120, -120], ['red-hook', 470, 22], ['silos', 560, 250], ['prospect', 0, 300], ['match-day', -420, 24], ['atlantic-west', -300, -120]]
// Name legs to drive only those: a fresh city, a fresh car and no Heat for each run.
const DRIVES = LEGS.some(([tag]) => how.includes(tag)) ? LEGS.filter(([tag]) => how.includes(tag)) : LEGS
const browser = await launch(), name = ['scenery', part, hour, tier, ...how].join('-'), v = await visitor(browser, name, phone ? PHONE : DESKTOP, { storage: { 'raffi:welcome-dismissed': '1' } })
let c
const cost = async label => { const it = await run(c, () => { const { cost } = __bot, now = { ...cost }; cost.frames = 0; cost.tris = [0]; cost.draws = [0]; return now }); say(c, 'COST', label, tier, it); (v.report.cost ||= {})[label] = it }
const drop = ([x, z]) => run(c, ([x, z]) => { __bot.read(); RAFFI_WORLD.dismissDialogue(); RAFFI_WORLD.teleport(x, z); __bot.frame(20) }, [x, z])
try {
  c = await openCity(v, { every: part === 'drive' ? 3 : 0, tier, hour })
  await run(c, () => { for (let i = 0; i < 10; i++) { __bot.frame(30); __bot.read() } })
  if (how.includes('radio')) say(c, 'radio', await run(c, () => { __bot.tap('KeyR'); __bot.frame(60); return __M.state.radio }))
  await cost('home')
  if (part === 'looks') {
    say(c, 'SHORTCUT: set down in front of each place, then turned to look')
    for (const [tag, [at, to, down = 0.12]] of Object.entries(LOOKS)) {
      if (how.includes('doors') && !tag.startsWith('md-')) continue
      await drop(at)
      const stood = await run(c, async ([to, down]) => {
        const { cam } = await import('/world/engine/camera.js'), p = __M.state.player, yaw = Math.atan2(to[0] - p.x, to[1] - p.z)
        p.yaw = yaw; cam.desiredYaw = cam.currentYaw = yaw + Math.PI; cam.desiredPitch = cam.pitch = down; cam.manualFootLook = true; __bot.frame(50); return __bot.where()
      }, [to, down])
      if (Math.hypot(stood.x - at[0], stood.z - at[1]) > 1) say(c, 'MOVED', tag, at, stood)
      const it = await shot(c, tag); say(c, 'LOOK', tag, { draws: it.draws, tris: it.tris, prompt: it.prompt }); await cost(tag)
    }
    say(c, 'moving', await run(c, () => ({ town: RAFFI_WORLD.downtownSnapshot(), film: RAFFI_WORLD.cinemaSnapshot(), silos: RAFFI_WORLD.harborMeterSnapshot() })))
  }
  if (part === 'walks') for (const [tag, path] of Object.entries(WALKS)) {
    await drop(path[0]); const was = await run(c, () => __bot.m.stuck)
    for (const [i, p] of path.slice(1).entries()) { const r = await walk(c, [p], { near: 1.2, run: false, max: 2400 }); if (r !== 'there') say(c, 'BLOCKED', tag, i, p, r, await where(c)); if (i % 2 === 0) await shot(c, tag.replace(' ', '-')) }
    say(c, 'WALK', tag, 'dodges', (await run(c, () => __bot.m.stuck)) - was); await cost(tag)
  }
  if (part === 'drive') {
    await walk(c, [[-460, -151], [-460, -148.3]], { near: 0.5, max: 1500 }); say(c, 'took', await run(c, () => __bot.board()))
    for (const [tag, x, z] of DRIVES) {
      const was = await run(c, () => ({ ...__bot.m })); let r = '', far = 1e9
      // Heat moves the pin to a repaint shop. Lose them or not, the tour goes on: tap the map again.
      for (let n = 0; n < 4 && far > 14; n++) {
        await run(c, ([x, z]) => { __bot.read(); RAFFI_WORLD.setWaypoint({ x, z }, 'TOUR') }, [x, z])
        r = await drive(c, 'pin', { near: 9, limit: 17, max: 7200 }, tag.replace(' ', '-')); const p = await where(c); far = Math.hypot(p.x - x, p.z - z)
        if (far > 14) say(c, 'again', tag, r, Math.round(far), p)
        if (!(await run(c, () => !!__M.player.vehicle))) say(c, 'back in', await run(c, () => __bot.board()))
      }
      const now = await run(c, () => ({ ...__bot.m }))
      say(c, 'DRIVE', tag, far > 14 ? 'NOT REACHED' : 'reached', r, { metres: Math.round(now.drive - was.drive), knocks: now.hits - was.hits, stuck: now.stuck - was.stuck }, await where(c)); await cost(tag)
      if (far > 14 || (await run(c, () => (__M.player.vehicle?.damage ?? 0) > 0.9))) { say(c, 'SHORTCUT: set down by the start with a fresh car'); await run(c, () => { if (__M.player.vehicle) __bot.leave() }); await drop([-460, -151]); await walk(c, [[-460, -148.3]], { near: 0.5, max: 1500 }); say(c, 'took', await run(c, () => __bot.board())) }
    }
  }
} catch (e) { if (c) say(c, 'STOPPED', e.message.split('\n').slice(0, 3).join(' | ')); v.report.problems.push('stopped: ' + e.message.slice(0, 400)); await v.shot('stopped').catch(() => {}) }
if (c) await finish(c)
say(c || { started: Date.now(), v }, 'PROBLEMS', v.report.problems.slice(0, 6))
await v.close(); await browser.close()
