#!/usr/bin/env node
/** Uncut ordinary-input garage drive and walk to the waterfront park; observers never write game state. */
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { chromium } from 'playwright'
import { frameProbe } from './frame-probe.mjs'
async function buildFingerprint() {
 const digest=createHash('sha256'),root=new URL('../',import.meta.url)
 async function visit(relative){
  const entries=await fs.readdir(new URL(relative,root),{withFileTypes:true})
  for(const entry of entries.sort((a,b)=>a.name.localeCompare(b.name))){const name=relative+entry.name;if(entry.isDirectory())await visit(name+'/');else if(entry.isFile()){digest.update(name);digest.update(await fs.readFile(new URL(name,root)))}}
 }
 for(const directory of ['engine/','game/','gen/','data/','vendor/','assets/'])await visit(directory)
 for(const file of ['index.html','style.css']){digest.update(file);digest.update(await fs.readFile(new URL(file,root)))}
 return digest.digest('hex')
}
const contentHash=await buildFingerprint()
const OUT = process.env.RAFFI_SMOKE_OUT || '/tmp/raffi-park-journey'
await fs.mkdir(OUT, { recursive: true })
const url = new URL(process.env.RAFFI_WORLD_URL || 'http://127.0.0.1:3081/world/index.html')
url.searchParams.delete('debug'); url.searchParams.delete('auto'); url.searchParams.set('tier', 'medium'); url.searchParams.set('seed', 'FIXED'); url.searchParams.set('hour', '14')
const mesa = process.env.RAFFI_GPU === 'mesa'
const browser = await chromium.launch({
  headless: !mesa,
  args: ['--no-sandbox', ...(mesa
    ? ['--use-gl=angle', '--use-angle=gl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader']
    : process.env.RAFFI_GPU === 'metal' ? ['--use-angle=metal'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])],
})
const report = { contentHash, errors: [], checks: [], checkpoints: [], districts: [], noDebug: true, fixturePositions: false, realKeyboardDriving: true, realTime: true }
const started = Date.now(); let page, context, keys = new Set(), driven = 0, previousDrive = null
async function observe() {
  return page.evaluate(() => {
    const { state, player, movementBasis, storySnapshot, isDialogueBlocking, data, trafficSnapshot } = window.__LOOP_OBSERVERS__
    const v = player.vehicle
    const traffic = v ? trafficSnapshot().cars.filter(car =>
      car.active && !car.claimed && Math.hypot(car.x - v.x, car.z - v.z) < 25
    ) : []
    return { traffic, time: state.time, heat: state.compliance.heat, frame: state.frame, paused: state.paused, waypoint: state.navigation.waypoint && { ...state.navigation.waypoint }, player: { ...state.player }, ride: v && { x: v.x, z: v.z, yaw: v.yaw, speed: v.speed, angularVel: v.angularVel, impact: v.lastImpact }, basis: movementBasis(), story: storySnapshot(), dialogue: document.querySelector('#subtitle').classList.contains('show'), blocking: isDialogueBlocking(), prompt: document.querySelector('#interaction-prompt').textContent.trim(), districts: data.world.districts.filter((d) => state.player.x >= d.bounds.minX && state.player.x <= d.bounds.maxX && state.player.z >= d.bounds.minZ && state.player.z <= d.bounds.maxZ).map((d) => d.id) }
  })
}
async function setKeys(next) { const wanted = new Set(next); for (const key of keys) if (!wanted.has(key)) await page.keyboard.up(key); for (const key of wanted) if (!keys.has(key)) await page.keyboard.down(key); keys = wanted }
async function hold(next, seconds, since) { await setKeys(next); const time = (since ?? (await observe()).time) + seconds; await page.waitForFunction((time) => window.__LOOP_OBSERVERS__.state.time >= time, time, { timeout: 30000 }); }
async function frames() { const frame = (await observe()).frame + 3; await page.waitForFunction((f) => window.__LOOP_OBSERVERS__.state.frame >= f, frame) }
async function action() { await setKeys([]); await page.keyboard.press('e'); await frames() }
async function finishCall() { for (let i = 0; i < 180 && (await observe()).dialogue; i++) { if ((await observe()).blocking) await action(); else await hold([], 0.25) } assert.equal((await observe()).dialogue, false) }
// Playwright's recorder and a second screenshot can starve one another on
// CPU-only Chromium. Save the next frame from the same uncut recording.
let latest, waiting
function capture({ data }) {
  latest = data
  waiting?.(data)
}
async function checkpoint(label) {
  await setKeys([])
  const sample = await observe()
  report.checkpoints.push({ label, elapsedSeconds: (Date.now() - started) / 1000, drivenMeters: driven, ...sample })
  const nextImage = new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      waiting = null
      reject(new Error('No frame within 30s at ' + label))
    }, 30000)
    waiting = data => {
      clearTimeout(timer)
      waiting = null
      resolve(data)
    }
  })
  // Jules's reply freezes city draws. Focus the field for the next request
  // so Chromium also paints a new frame of the stationary menu.
  if (label === '05-question-to-jules') await page.locator('#sports-intent').focus()
  const image = await nextImage
  assert.ok(image.length > 0)
  await fs.writeFile(OUT + '/' + label + '.jpg', image)
  process.stdout.write(`Core loop: ${label} (${((Date.now() - started) / 1000).toFixed(1)} s)\n`)
}
async function walkTo(x, z, radius = 1) {
  let previous = Infinity, stuck = 0
  for (let i = 0; i < 220; i++) {
    const s = await observe(), dx = x - s.player.x, dz = z - s.player.z, d = Math.hypot(dx, dz)
    if (d <= radius) { await hold([], 0.1); return }
    const h = (dx * s.basis.rx + dz * s.basis.rz) / d, f = (dx * s.basis.fx + dz * s.basis.fz) / d
    await hold([...(h > 0.32 ? ['d'] : h < -0.32 ? ['a'] : []), ...(f > 0.32 ? ['w'] : f < -0.32 ? ['s'] : [])], Math.min(0.2, Math.max(0.05, (d - radius) / 4)), s.time)
    stuck = d >= previous - 0.015 ? stuck + 1 : 0; previous = d
    assert.ok(stuck < 25, `Walk blocked toward ${x},${z}: ${JSON.stringify(s)}`)
  }
  assert.fail(`Walk exhausted ${x},${z}`)
}
const angle = (v) => Math.atan2(Math.sin(v), Math.cos(v))
async function stopCar() { for (let i = 0; i < 100; i++) { const s = await observe(); if (Math.abs(s.ride.speed) < 0.15) break; await hold(s.ride.speed > 0.6 ? ['s'] : s.ride.speed < -0.6 ? ['w'] : [], 0.033) } await hold([], 0.15) }
function dense(points) { const result = [points[0]]; for (let i = 1; i < points.length; i++) { const a = points[i - 1], b = points[i], n = Math.max(1, Math.ceil(Math.hypot(b.x-a.x,b.z-a.z))); for (let j=1;j<=n;j++) result.push({x:a.x+(b.x-a.x)*j/n,z:a.z+(b.z-a.z)*j/n}) } return result }
async function driveRoute(points, label, maxSpeed = 7.2) {
  const route = dense(points); let cursor = 0, stuckAt = null, lastProgress = 0, lastLog = Date.now()
  for (let i = 0; i < 14000; i++) {
    const s = await observe(), v = s.ride
    assert.ok(v, 'Lost entered car')
    if (previousDrive) driven += Math.hypot(v.x-previousDrive.x,v.z-previousDrive.z); previousDrive = {x:v.x,z:v.z}
    for(const d of s.districts) if(!report.districts.includes(d)) report.districts.push(d)
    let nearest = cursor, best = Infinity
    for (let j=cursor;j<Math.min(route.length,cursor+15);j++) {const d=Math.hypot(route[j].x-v.x,route[j].z-v.z); if(d<best){best=d;nearest=j}}
    cursor=nearest
    const final=route.at(-1), remaining=Math.hypot(final.x-v.x,final.z-v.z)
    if(cursor>=route.length-3 && remaining<1.6){await stopCar();return}
    // Follow a point five metres ahead. Turning a stopped car cannot change its
    // heading, so keep rolling through the two corners and lead steering by 250 ms.
    const target=route[Math.min(route.length-1,cursor+5)]
    const diff=angle(Math.atan2(target.x-v.x,target.z-v.z)-v.yaw), predicted=diff-v.angularVel*0.25
    const later=route[Math.min(route.length-1,cursor+18)], upcoming=Math.abs(angle(Math.atan2(later.x-target.x,later.z-target.z)-v.yaw))
    let goal=maxSpeed
    if(upcoming>0.3 || Math.abs(diff)>0.18) goal=4
    if(cursor>route.length-16) goal=Math.min(goal,Math.max(0.4,remaining*0.9))
    // Leave two metres between bumpers. Follow moving traffic through the
    // light and let crossing cars clear the lane before applying gas again.
    for (const car of s.traffic) {
      const dx = car.x - v.x, dz = car.z - v.z
      const ahead = dx * Math.sin(v.yaw) + dz * Math.cos(v.yaw)
      const side = dx * Math.cos(v.yaw) - dz * Math.sin(v.yaw)
      if (ahead <= 0 || Math.abs(side) > 2.2) continue
      const gap = ahead - 2.36 - car.length / 2
      goal = Math.min(goal, Math.max(0, (gap - 2) * 0.9))
    }
    const next=[]
    if(Math.abs(predicted)>0.036) next.push(predicted>0?'a':'d')
    if(v.speed<goal-0.3) next.push('w')
    else if(v.speed>goal+0.5 && v.speed>0.7) next.push('s')
    await hold(next, 0.05, s.time)
    if(cursor>lastProgress){stuckAt=null;lastProgress=cursor}
    else if(!stuckAt) stuckAt=s.time
    assert.ok(!stuckAt||s.time-stuckAt<28,`Driving blocked on ${label} at ${cursor}/${route.length}: ${JSON.stringify(s)} toward ${JSON.stringify(target)}`)
    if(Date.now()-lastLog>12000){process.stdout.write(`Core loop: ${label} ${(cursor/route.length*100).toFixed(0)}%, ${v.speed.toFixed(1)} m/s, ${v.x.toFixed(1)},${v.z.toFixed(1)}\n`);lastLog=Date.now()}
  }
  assert.fail('Drive timeout '+label)
}
async function graphRoute(reverse=false) {
  return page.evaluate((reverse)=>{
    const {network,trafficPath,cfg}=window.__LOOP_OBSERVERS__
    const nodes=['-489|-145','-400|-145','-400|-250','-400|-380','-260|-380']
    if(reverse) nodes.reverse()
    const points=[]
    for(let i=0;i<nodes.length-1;i++){const path=trafficPath(network,nodes[i],nodes[i+1],nodes[i+2]||null,cfg); if(!path)throw new Error('Missing authored connection '+nodes[i]+' to '+nodes[i+1]);points.push(...path.points.map(({x,z})=>({x,z})))}
    return points
  },reverse)
}
try {
  const viewport = { width: 1440, height: 900 }
  context = await browser.newContext({ viewport })
  page = await context.newPage()
  await fs.mkdir(OUT + '/video', { recursive: true })
  report.video = OUT + '/video/park.webm'
  await page.screencast.start({ size: viewport, path: report.video, onFrame: capture })
  page.on('pageerror',e=>report.errors.push(e.message));page.on('console',m=>{if(m.type()==='error')report.errors.push(m.text())})
  await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:120000});await page.locator('#boot-start').waitFor({state:'visible',timeout:120000});assert.equal(await page.evaluate(()=>Boolean(window.RAFFI_WORLD)),false)
  await page.locator('#boot-start').click()
  await page.evaluate(async()=>{const {state,data}=await import('/world/engine/state.js');const{player}=await import('/world/game/player.js');const{movementBasis}=await import('/world/engine/camera.js');const{storySnapshot}=await import('/world/game/story.js');const{isDialogueBlocking}=await import('/world/game/dialogue.js');const{buildRoadGraph}=await import('/world/gen/roads.js');const{trafficNetwork,trafficPath}=await import('/world/game/traffic-core.js');const {trafficSnapshot}=await import('/world/game/traffic.js');window.__LOOP_OBSERVERS__={state,data,player,trafficSnapshot,movementBasis,storySnapshot,isDialogueBlocking,network:trafficNetwork(buildRoadGraph(data.world)),trafficPath,cfg:data.traffic}})
  await frames();await finishCall();await page.keyboard.press('Escape');await page.locator('#pause').waitFor({state:'visible'});assert.match(await page.locator('[data-pause=grade]').textContent(), /AUTO/);await page.locator('[data-pause=resume]').click();await frames();await checkpoint('01-manual-boot')
  const destination=await page.evaluate(async()=>{const {mapPlaces}=await import('/world/game/minimap-details.js');return mapPlaces(window.__LOOP_OBSERVERS__.data.world).find(place=>place.kind==='sports')})
  assert.ok(destination,'Authored map destination missing');await page.keyboard.press('m');await page.locator('#world-map').waitFor({state:'visible'});await page.locator('#world-map-places').getByRole('button',{name:destination.label,exact:true}).click();await page.locator('#world-map-back').click();await page.locator('[data-pause=resume]').click();await frames();assert.equal((await observe()).paused,false);report.mapDestination={x:destination.x,z:destination.z,label:destination.label}
  const assertDestination=async()=>{const waypoint=(await observe()).waypoint;assert.deepEqual(waypoint&&{x:waypoint.x,z:waypoint.z,label:waypoint.label},report.mapDestination,'Explicit map route was replaced')}
  await assertDestination()
  // Read the authored parking bay. The tourer now faces east on the street.
  const bay = await page.evaluate(() => window.__LOOP_OBSERVERS__.data.world.landmarks
    .find(place => place.id === 'crib-garage').rides.find(ride => ride.id === 'crib-car').at)
  await walkTo(bay.x, bay.z - 4.6)
  await walkTo(bay.x, bay.z - 1.9, .45)
  const entry = await frameProbe(page)
  assert.match((await observe()).prompt,/GRAND TOURER|GROVE GT/);await action();await finishCall();assert.equal((await observe()).player.vehicle,'grand-tourer');await assertDestination()
  report.entry = await entry()
  await checkpoint('02-garage-gt')
  const outbound=await graphRoute(),outStart=outbound.findIndex(p=>p.x>bay.x&&p.z<-130),outEnd=outbound.findIndex(p=>p.x>-312&&p.z<-360)
  assert.ok(outStart>=0&&outEnd>outStart)
  const cruise = await frameProbe(page)
  await driveRoute([{x:(await observe()).player.x,z:(await observe()).player.z},...outbound.slice(outStart,outEnd),{x:-314,z:-378.2}],'drive-to-waterfront',8)
  report.cruise = await cruise()
  await checkpoint('03-waterfront-arrival');await action();await finishCall();assert.equal((await observe()).player.vehicle,null)
  // Clear the front bumper before crossing from the driver's side.
  const parked = report.checkpoints.at(-1).ride
  const exitSide = Math.sign((await observe()).player.z - parked.z) || 1
  await walkTo(-310, parked.z + exitSide * 2.5, .7)
  for(const[x,z]of[[-310,-386],[-310,-395],[-310,-403],[-310,-405.5]])await walkTo(x,z,.8)
  await checkpoint('04-real-park-entrance');await assertDestination();assert.match((await observe()).prompt,/Jules|park games/i);await action();await page.locator('#park-sports').waitFor({state:'visible'})
  await page.locator('#sports-intent').fill('How does tennis work?');await page.locator('.sports-form button').click();assert.equal(await page.locator('#sports-view').isVisible(),false);await checkpoint('05-question-to-jules')
  await page.locator('#sports-intent').fill('I want to play tennis');await page.locator('.sports-form button').click();await page.getByRole('button',{name:'Practice',exact:true}).click();await page.locator('#sports-view').waitFor({state:'visible'});await page.waitForFunction(()=>!document.querySelector('.sports-hud').classList.contains('hidden'),null,{timeout:120000});await page.locator('#sports-view').focus()
  await page.keyboard.press('Space')
  await page.waitForFunction(async () => (await import('/world/game/sports.js')).sportsSnapshot().game?.ball?.lastHit === 'player')
  await checkpoint('06-actual-practice-serve')
  await page.keyboard.press('Escape');await frames();assert.equal((await observe()).paused,false);for(const[x,z]of[[-310,-411],[-300,-411],[-294,-411]])await walkTo(x,z,.8);await checkpoint('07-park-bench-spectator');report.park=await page.evaluate(async()=>(await import('/world/game/sports.js')).parkSnapshot());assert.equal(report.park.find(p=>p.id==='park:imani').action,'sit');assert.ok(driven>350);assert.deepEqual(report.errors,[])
  report.checks.push('Explicit map destination chosen by UI survives garage mount and ordinary route arrival','Manual boot and real garage GT mount','Actual keyboard drive north on connected streets and ordinary foot approach through the park gate','Typed tennis question explains without joining; explicit choice opens practice and real Space serves','Escape restores waterfront exploration, followed by a real walk to the seated park spectator')
  process.stdout.write('Normal-input park journey passed\n')
}catch(error){report.failure=error.stack||String(error);try{report.last=await observe();if (latest) await fs.writeFile(OUT + '/failure.jpg', latest)}catch{};console.error(report.failure);process.exitCode=1}
finally{if(page){await setKeys([]);await page.screencast.stop()}report.elapsedSeconds=(Date.now()-started)/1000;report.drivenMeters=driven;await context?.close();await browser.close();report.contentHashAfter=await buildFingerprint();if(report.contentHashAfter!==contentHash){report.failure='Runtime or assets changed during this recording';process.exitCode=1}await fs.writeFile(OUT+'/report.json',JSON.stringify(report,null,2))}
