/** Waterfront 2v2. Direct movement and spatial passing share only the park lifecycle. */
import * as THREE from 'three'
import { createSoccerMatch, stepSoccer, passTarget, laneClearance, keeperRead, oneTwoTarget, KEEPER, SOCCER_FIELD } from './sports-soccer-core.js'
import { createSportsActor } from './sports-actors.js'
import { addRegulars, paintSkyline, sceneryRng } from './sports-scenery.js'

function canvasMap(w, h, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = w; canvas.height = h
  draw(canvas.getContext('2d'))
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  return map
}

// The entire pitch, including the worn goalmouths and chalk, in one draw.
function pitchMap() {
  return canvasMap(768, 1152, c => {
    for (let i = 0; i < 12; i++) {
      c.fillStyle = i % 2 ? '#468263' : '#40785a'
      c.fillRect(0, 96 * i, 768, 96)
    }
    c.translate(384, 576); c.scale(48, 48)
    c.lineWidth = .075; c.fillStyle = c.strokeStyle = '#ececda'
    c.strokeRect(-7.96, -11.96, 15.92, 23.92)
    c.beginPath(); c.moveTo(-8, 0); c.lineTo(8, 0); c.stroke()
    c.beginPath(); c.arc(0, 0, 2.5, 0, Math.PI * 2); c.stroke()
    c.beginPath(); c.arc(0, 0, .13, 0, Math.PI * 2); c.fill()
    for (let i = 0; i < 2; i++) {
      c.rotate(Math.PI)
      c.strokeRect(-4.4, 8, 8.8, 3.96)
      c.strokeRect(-3, 10.55, 6, 1.41)
      c.beginPath(); c.arc(0, 8.9, .11, 0, Math.PI * 2); c.fill()
      c.beginPath(); c.arc(0, 8.9, 2.1, Math.PI + .45, 2 * Math.PI - .45); c.stroke()
      for (const x of [-8, 8]) { c.beginPath(); c.arc(x, 12, .65, 0, Math.PI * 2); c.stroke() }
      const wear = c.createRadialGradient(0, 11.8, 0, 0, 11.8, 2.7)
      wear.addColorStop(0, '#b99b6366'); wear.addColorStop(1, '#b99b6300')
      c.save(); c.scale(1.55, 1); c.fillStyle = wear; c.fillRect(-3, 9, 6, 3); c.restore()
    }
    const pixels = c.getImageData(0, 0, 768, 1152)
    let seed = 235
    for (let i = 0; i < pixels.data.length; i += 4) {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
      const grain = (seed >>> 27) - 16
      for (let k = i; k < i + 3; k++) pixels.data[k] += grain
    }
    c.putImageData(pixels, 0, 0)
  })
}

export async function createSoccer({ aspect = 1.6, mode = 'match', seed, finish, playSound }) {
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#bfdcea'); scene.fog = new THREE.Fog('#bfdcea', 46, 110)
  const camera = new THREE.PerspectiveCamera(44, aspect, .1, 130)
  // Down behind the play, looking at the goal you attack. It leans with the ball
  // and never turns, so up on the stick is always up the pitch.
  const model = createSoccerMatch({ mode, seed }), eye = { x: 0, z: 3 }
  function follow(dt) {
    const p = model.actors[0], b = model.ball, blend = dt ? 1 - Math.exp(-3.4 * dt) : 1
    const back = 1 + Math.max(0, .95 - camera.aspect) * 1.15
    const x = THREE.MathUtils.clamp((p.x * .55 + b.x * .45) * .62, -4, 4), z = THREE.MathUtils.clamp(p.z * .5 + b.z * .5, -8.4, 9)
    eye.x += (x - eye.x) * blend; eye.z += (z - eye.z) * blend
    camera.position.set(eye.x, 9.4 * back, eye.z + 12.2 * back); camera.lookAt(eye.x, 0, eye.z - 1.9)
  }
  function resize(value) { camera.aspect = value; camera.updateProjectionMatrix(); follow(0) }
  resize(aspect)
  const resources = [], material = (color, extra = {}) => { const m = new THREE.MeshStandardMaterial({ color, roughness: .9, ...extra }); resources.push(m); return m }
  const pitch = pitchMap(); resources.push(pitch)
  const turf = material('#ffffff', { map: pitch }), white = material('#eeeade'), asphalt = material('#616b67'), fence = material('#27453f'), wood = material('#a7774b'), blue = material('#62cafa'), red = material('#f68169')
  function box(x, y, z, w, h, d, m) { const g = new THREE.BoxGeometry(w, h, d); resources.push(g); const mesh = new THREE.Mesh(g, m); mesh.position.set(x, y, z); mesh.receiveShadow = true; scene.add(mesh); return mesh }
  box(0, -.17, 0, 26, .3, 35, asphalt); box(0, 0, 0, 16, .035, 24, turf)
  for (const x of [-8.07, 8.07]) {
    box(x, .18, 0, .14, .36, 24.25, fence)
    box(x, .37, 0, .15, .055, 24.25, wood)
  }
  const netLines = []
  for (const end of [-1, 1]) {
    for (const x of [-2.4, 2.4]) { box(x, 1.1, end * 12.1, .12, 2.2, .12, white).castShadow = true; box(x, 2.15, end * 12.7, .07, .07, 1.2, white) }
    box(0, 2.2, end * 12.1, 4.9, .12, .12, white).castShadow = true
    for (let x = -2.4; x <= 2.4; x += .3) netLines.push(x, .05, end * 13.3, x, 2.2, end * 13.3, x, 2.2, end * 13.3, x, 2.2, end * 12.1)
    for (let y = .1; y <= 2.2; y += .3) netLines.push(-2.4, y, end * 13.3, 2.4, y, end * 13.3)
    for (const x of [-2.4, 2.4]) {
      box(x, 1.1, end * 13.3, .065, 2.2, .065, white)
      for (let y = .1; y <= 2.2; y += .3) netLines.push(x, y, end * 12.1, x, y, end * 13.3)
      for (let z = 12.4; z < 13.25; z += .3) netLines.push(x, .05, end * z, x, 2.2, end * z)
      box(Math.sign(x) * 5.3, .18, end * 12.13, 5.42, .36, .14, fence)
      box(Math.sign(x) * 5.3, .37, end * 12.13, 5.42, .055, .15, end < 0 ? blue : red)
    }
    for (let z = 12.4; z < 13.35; z += .3) netLines.push(-2.4, 2.2, end * z, 2.4, 2.2, end * z)
  }
  const netGeo = new THREE.BufferGeometry(); netGeo.setAttribute('position', new THREE.Float32BufferAttribute(netLines, 3)); resources.push(netGeo)
  const netMat = new THREE.LineBasicMaterial({ color: '#e8e5d5', transparent: true, opacity: .62 }); resources.push(netMat); scene.add(new THREE.LineSegments(netGeo, netMat))
  for (const x of [-9, 9]) {
    for (let z = -14; z <= 14; z += 2) box(x, .65, z, .06, 1.3, .06, fence)
    for (const y of [.35, 1.25]) box(x, y, 0, .045, .045, 28, fence)
    for (const z of [-4, 5]) {
      for (const t of [-1, 1]) box(x * 1.2, .25, z + t * 1.15, .5, .5, .1, fence)
      box(x * 1.2, .52, z, .65, .16, 3, wood); box(x * 1.23, .85, z, .12, .7, 3, wood)
    }
  }
  // Brooklyn Bridge Park on a clear afternoon: river, skyline, planes in leaf.
  const rnd = sceneryRng(1883)
  const skyline = canvasMap(2048, 512, c => paintSkyline(c, rnd, { far: '#a9c0cf', mid: '#8aa3b5', near: '#6f8a9c' })); resources.push(skyline)
  const card = (w, h, m, x, y, z, flat) => { const g = new THREE.PlaneGeometry(w, h); resources.push(g, m); const mesh = new THREE.Mesh(g, m); mesh.position.set(x, y, z); if (flat) mesh.rotation.x = -Math.PI / 2; scene.add(mesh) }
  card(150, 27, new THREE.MeshBasicMaterial({ map: skyline, transparent: true, depthWrite: false, fog: false }), 0, 9, -74)
  card(190, 120, new THREE.MeshLambertMaterial({ color: '#5f98ad' }), 0, -.7, -62, true)
  card(60, 62, new THREE.MeshLambertMaterial({ color: '#7f9a63' }), 0, -.34, 6, true)
  for (let x = -29; x <= 29; x += 2) box(x, .3, -24.6, .07, 1.3, .07, fence)
  for (const y of [.35, .9]) box(0, y, -24.6, 58, .06, .06, fence)
  const seats = []
  for (const side of [-1, 1]) for (const row of [0, 1]) {
    const x = side * (12.1 + row * .8), y = .5 + .46 * row
    box(x, y, 0, .56, .1, 15, wood); box(x, y / 2 - .05, 0, .3, y, 14.9, fence)
    for (let z = -7; z <= 7; z++) if (rnd() < .46) seats.push([x, y, z + (rnd() - .5) * .3, side])
  }
  addRegulars(scene, resources, { rnd, seats, trees: [[-15.5, -17, 1.25], [-11.5, -20, 1.4], [-18, -10], [-17.5, 1, 1.1], [-17, 10], [15, -18, 1.35], [11, -21, 1.2], [18, -9], [17.5, 3, 1.15], [17, 12], [-5, -22.5, 1.1], [5.5, -22.8, 1.25]] })
  scene.add(new THREE.HemisphereLight('#f4f5e9', '#5a7a52', 2.0))
  const sun = new THREE.DirectionalLight('#fff5df', 2.2); sun.position.set(-15, 30, 12); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 20, bottom: -20, near: 1, far: 70 }); sun.shadow.normalBias = .025; scene.add(sun)
  const loaded = await Promise.allSettled(['player', 'park:nico', 'park:imani', 'park:mateo'].map(id => createSportsActor({ id })))
  const failed = loaded.find(result => result.status === 'rejected')
  if (failed) { for (const result of loaded) if (result.status === 'fulfilled') result.value.dispose(); for (const resource of resources) resource.dispose(); scene.clear(); throw failed.reason }
  const actors = loaded.map(result => result.value)
  actors.forEach(a => scene.add(a.group))
  const ringGeo = new THREE.RingGeometry(.42, .51, 24); resources.push(ringGeo)
  const markers = actors.map((_, i) => { const mesh = new THREE.Mesh(ringGeo, i < 2 ? blue : red); mesh.rotation.x = -Math.PI / 2; scene.add(mesh); return mesh })
  const possessionGeo = new THREE.ConeGeometry(.12, .22, 4); resources.push(possessionGeo); const possession = new THREE.Mesh(possessionGeo, white); possession.rotation.z = Math.PI; scene.add(possession)
  const passGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]); resources.push(passGeo)
  const passMat = new THREE.LineDashedMaterial({ color: '#b9ddf0', dashSize: .28, gapSize: .22, transparent: true, opacity: .65 }); resources.push(passMat); const passLine = new THREE.Line(passGeo, passMat); scene.add(passLine)
  // The keeper's read: a ring that fills while he sizes you up, an arrow on the
  // line once he commits, and the half of the goal he can no longer reach.
  const flat = (geometry, color, opacity) => { const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }); resources.push(geometry, m); const mesh = new THREE.Mesh(geometry, m); mesh.visible = false; scene.add(mesh); return mesh }
  const readRing = flat(new THREE.RingGeometry(.58, .7, 32, 1, 0, Math.PI * 2), '#ffd35a', .9); readRing.rotation.x = -Math.PI / 2
  const commitArrow = flat(new THREE.ConeGeometry(.32, .8, 3), '#ff8a3d', .95); commitArrow.rotation.x = -Math.PI / 2
  const openHalf = flat(new THREE.PlaneGeometry(2.3, 2.1), '#8dffd2', .32)
  const returnGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]); resources.push(returnGeo)
  const returnMat = new THREE.LineDashedMaterial({ color: '#8dffd2', dashSize: .22, gapSize: .16, transparent: true, opacity: .8 }); resources.push(returnMat)
  const returnLine = new THREE.Line(returnGeo, returnMat); returnLine.visible = false; scene.add(returnLine)
  const shade = canvasMap(64, 64, c => {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32)
    g.addColorStop(0, '#0a1d1ae0'); g.addColorStop(.55, '#0a1d1a6a'); g.addColorStop(1, '#0a1d1a00')
    c.fillStyle = g; c.fillRect(0, 0, 64, 64)
  })
  const ground = new THREE.PlaneGeometry(1, 1)
  const shadeMat = new THREE.MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false })
  const ballShade = shadeMat.clone()
  resources.push(shade, ground, shadeMat, ballShade)
  const shadows = [...actors, null].map(actor => {
    const mesh = new THREE.Mesh(ground, actor ? shadeMat : ballShade)
    mesh.rotation.x = -Math.PI / 2; scene.add(mesh); return mesh
  })
  const ballGeo = new THREE.IcosahedronGeometry(SOCCER_FIELD.radius, 3); resources.push(ballGeo)
  const ballMat = material('#f3ede0', { roughness: .6 }), ball = new THREE.Mesh(ballGeo, ballMat); ball.castShadow = true; scene.add(ball)
  // Dark pentagonal spots keep spin and scale readable without another texture download.
  const panels = [], phi = (1 + Math.sqrt(5)) / 2
  for (const a of [-1, 1]) for (const b of [-phi, phi]) {
    for (const v of [[0, a, b], [a, b, 0], [b, 0, a]]) panels.push(new THREE.Vector3(...v).normalize())
  }
  const patches = []
  for (const axis of panels) {
    const u = new THREE.Vector3().crossVectors(axis, new THREE.Vector3(0, 1, 0)).normalize()
    const v = new THREE.Vector3().crossVectors(axis, u)
    const angle = p => Math.atan2(p.dot(v), p.dot(u))
    const edges = panels.filter(p => axis.dot(p) > .4 && axis.dot(p) < .5).sort((a, b) => angle(a) - angle(b))
      .map(p => axis.clone().lerp(p, 1 / 3).normalize())
    edges.forEach((a, i) => {
      const b = edges[(i + 1) % 5], mid = a.clone().add(b).normalize()
      const u = axis.clone().add(a).normalize(), v = axis.clone().add(b).normalize()
      for (const point of [axis, u, v, u, a, mid, mid, b, v, u, mid, v]) patches.push(...point.toArray())
    })
  }
  const patchesGeo = new THREE.BufferGeometry()
  patchesGeo.setAttribute('position', new THREE.Float32BufferAttribute(patches, 3))
  patchesGeo.setAttribute('normal', new THREE.Float32BufferAttribute(patches, 3))
  patchesGeo.scale(.182, .182, .182)
  resources.push(patchesGeo)
  ball.add(new THREE.Mesh(patchesGeo, material('#192937')))
  const spinAxis = new THREE.Vector3()
  const kickTime = [0, 0, 0, 0]; let finished = false, toast = null
  return {
    scene, camera,
    update(dt, input) {
      if (finished) return
      const { x: oldX, z: oldZ } = model.ball
      stepSoccer(model, dt, input)
      follow(dt)
      const sounds = { goal: 'sports-whistle', shot: 'tennis-hit', pass: 'tennis-hit', received: 'ui-blip', tackle: 'ui-blip', call: 'ui-blip', board: 'tennis-bounce', save: 'boxing-guard', dive: { id: 'body-fall', gain: .45 } }
      if (model.events.includes('goal')) {
        const ours = model.score[0] + model.score[1] > 0 && model.ball.lastTeam === 1 || model.phase === 'done' && model.score[0] >= model.target
        toast = { text: ours ? 'GOAL' : 'THEY SCORE', small: ours ? model.oneTwos ? 'Give-and-go football' : model.score[0] + ' – ' + model.score[1] : 'Your kickoff', until: model.clock + 1.6 }
        if (ours) playSound?.({ id: 'crowd-cheer', gain: .8 })
      } else if (model.events.includes('one-two')) toast = { text: 'GIVE AND GO', small: 'Run onto it', until: model.clock + .9 }
      for (const event of model.events) { if (sounds[event]) playSound?.(sounds[event]); if (event === 'shot' || event === 'pass') kickTime[model.kicker] = .25 }
      const read = keeperRead(model)
      model.actors.forEach((p, i) => {
        kickTime[i] = Math.max(0, kickTime[i] - dt)
        actors[i].update(dt, { ...p, y: i === KEEPER.index && read.phase === 'down' ? -.12 : 0, state: kickTime[i] > 0 ? 'interact' : p.speed > .2 ? 'run' : 'idle' })
        markers[i].position.set(p.x, .045, p.z)
      })
      // Mateo leans the way he reads you, then dives and lies there: visible commitment.
      const keeperTilt = read.phase === 'lean' ? .3 : read.phase === 'dive' ? 1.15 : read.phase === 'down' ? 1.35 : 0
      const keeperGroup = actors[KEEPER.index].group
      keeperGroup.rotation.z += (-read.side * keeperTilt - keeperGroup.rotation.z) * (1 - Math.exp(-18 * dt))
      const g = model.actors[KEEPER.index]
      readRing.visible = mode !== 'watch' && read.phase === 'set' && read.reading > .05
      if (readRing.visible) { readRing.position.set(g.x, .05, g.z); readRing.scale.setScalar(1.25 - .25 * read.reading); readRing.material.opacity = .35 + .6 * read.reading }
      commitArrow.visible = read.open !== 0
      if (commitArrow.visible) { commitArrow.position.set(read.side * 1.2, .06, -11.2); commitArrow.rotation.z = read.side > 0 ? -Math.PI / 2 : Math.PI / 2 }
      openHalf.visible = read.open !== 0 && mode !== 'watch'
      if (openHalf.visible) { openHalf.position.set(read.open * 1.2, 1.08, -12.05); openHalf.material.opacity = .18 + .16 * Math.sin(model.clock * 9) ** 2 }
      returnLine.visible = mode !== 'watch' && model.oneTwo > 0 && model.ball.owner === null && model.receiver === 1
      if (returnLine.visible) {
        const from = model.destination || model.actors[1], to = oneTwoTarget(model), positions = returnGeo.attributes.position
        positions.setXYZ(0, from.x, .1, from.z); positions.setXYZ(1, to.x, .1, to.z)
        positions.needsUpdate = true; returnLine.computeLineDistances(); returnGeo.computeBoundingSphere()
      }
      const b = model.ball
      ball.position.set(b.x, b.y + .018, b.z)
      if (model.phase === 'play') {
        spinAxis.set(b.z - oldZ, 0, oldX - b.x)
        const travel = spinAxis.length()
        if (travel > .0001) ball.rotateOnWorldAxis(spinAxis.normalize(), travel / SOCCER_FIELD.radius)
      }
      model.actors.forEach((p, i) => shadows[i].position.set(p.x, .028, p.z))
      const altitude = Math.max(0, b.y - SOCCER_FIELD.radius)
      shadows[4].position.set(b.x + altitude * .32, .03, b.z - altitude * .22)
      shadows[4].scale.setScalar(.55 + altitude * .5)
      ballShade.opacity = 1 / (1 + altitude * 2)
      possession.visible = b.owner !== null
      if (b.owner !== null) { const p = model.actors[b.owner]; possession.position.set(p.x, 2.15, p.z) }
      passLine.visible = mode !== 'watch' && (b.owner === 0 || b.owner === 1)
      if (passLine.visible) {
        const target = passTarget(model, b.owner)
        passMat.color.set(laneClearance(model, b.owner, target) < .85 ? '#ffc461' : '#c2eeff')
        const positions = passGeo.attributes.position
        positions.setXYZ(0, b.x, .09, b.z); positions.setXYZ(1, target.x, .09, target.z)
        positions.needsUpdate = true; passLine.computeLineDistances(); passGeo.computeBoundingSphere()
      }
      if (model.phase === 'done') { finished = true; playSound?.('sports-bell'); finish({ completed: true, won: model.score[0] > model.score[1], scoreFor: model.score[0], scoreAgainst: model.score[1], bestMetric: model.completedPasses, message: model.score[0] > model.score[1] ? 'Nico: “That give-and-go worked. Same team next time?”' : model.score[0] === model.score[1] ? 'Imani: “Even game. We’ll settle it next time.”' : 'Nico: “Good run. We found a few lanes. Another one?”' }) }
    },
    hud() {
      const owner = model.ball.owner, watch = mode === 'watch'
      const blocked = owner !== null && owner < 2 && laneClearance(model, owner, passTarget(model, owner)) < .85
      const keeper = keeperRead(model), armed = owner === null && model.receiver === 1 && model.lastPasser === 0
      return {
        title: watch ? 'PICKUP SOCCER · WATCHING' : mode === 'practice' ? 'PICKUP SOCCER · PRACTICE' : 'PICKUP SOCCER · 2v2',
        bestMetric: model.completedPasses,
        score: `YOU + NICO ${model.score[0]} — ${model.score[1]} IMANI + MATEO${mode === 'match' ? ` · ${Math.ceil(model.remaining)}s` : ''}`,
        status: watch ? owner === null ? 'Ball in play' : owner < 2 ? 'Blue in possession' : 'Red in possession'
          : keeper.open && owner === 0 ? 'Mateo committed · shoot the open side.'
            : keeper.reading > .4 && owner === 0 ? 'Mateo is reading where you look · show him a side.'
              : armed && !model.oneTwo ? 'Tap PASS again now for a first-time return.'
                : blocked && model.phase === 'play' ? 'Amber line · defender in the lane. Move for a clearer pass.' : model.status,
        keys: [['WASD', 'move'], ['E', 'sprint'], ['Space / J', 'pass, press again for the return'], ['Q / L', 'shoot where you steer']],
        board: {
          left: { name: 'YOU + NICO', score: model.score[0], color: '#62cafa' }, right: { name: 'IMANI + MATEO', score: model.score[1], color: '#f68169' },
          clock: mode === 'match' ? String(Math.ceil(model.remaining)) : '∞',
        },
        cue: watch ? null : keeper.open && owner === 0 ? { text: keeper.open < 0 ? 'SHOOT LEFT' : 'SHOOT RIGHT', tone: 'good' } : armed && !model.oneTwo ? { text: 'PASS AGAIN', tone: 'gold' } : owner >= 2 && model.phase === 'play' && Math.hypot(model.actors[0].x - model.actors[owner].x, model.actors[0].z - model.actors[owner].z) < 1.6 ? { text: 'PRESS', tone: 'warn' } : null,
        toast: toast && toast.until > model.clock ? toast : null,
        instruction: watch ? 'Blue attacks the far goal · Red attacks the near goal'
          : 'WASD / stick: move · Space: pass, then again for the return · Q: shoot · E: sprint · attack the far goal',
        primaryLabel: watch ? '' : armed ? 'ONE-TWO' : owner === 0 || owner === null ? 'PASS' : owner === 1 ? 'CALL' : 'PRESS',
        secondaryLabel: watch ? '' : 'SHOOT', guardLabel: watch ? '' : 'SPRINT',
      }
    },
    snapshot: () => structuredClone(model),
    resize,
    dispose() { for (const actor of actors) actor.dispose(); for (const resource of resources) resource.dispose(); scene.clear() },
  }
}
