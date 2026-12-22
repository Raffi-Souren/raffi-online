/** Direct-control waterfront tennis. The park host owns input, saves and returning to the city. */
import * as THREE from 'three'
import { createTennisMatch, stepTennis, tennisCoach, tennisLanding, tennisReach, tennisRead, tennisShotTarget, tennisSetup } from './sports-tennis-core.js'
import { TENNIS_RIVALS } from './sports-tennis-ladder-core.js'
import { createSportsActor } from './sports-actors.js'
import { createKnockdownPose } from '../engine/knockdown-pose.js'
import { makeRng } from '../engine/state.js'
import { cam } from '../engine/camera.js'

// A full-size racquet is 0.69 m, with a head about 0.27 by 0.35 m. Lengths here
// run from the middle of the grip. The ball is drawn at twice life so it reads.
const SWEET_SPOT = .46, HEAD = { x: .135, y: .178 }, BALL = .066
const { clamp, lerp, smoothstep } = THREE.MathUtils

// A fixed baseline view. Raise it on portrait screens so both alleys fit
// without backing the camera away from the players or panning during a rally.
function frameTennisCourt(camera, aspect) {
  const y = lerp(13, 7.4, smoothstep(aspect, .82, 1.66)), z = 18.6
  const near = Math.atan2(y, z - 10), far = Math.atan2(y - 2.6, z + 13)
  const pitch = lerp(far, near, .445)
  const depth = (z - 10) * Math.cos(pitch) + y * Math.sin(pitch)
  camera.position.set(0, y, z)
  camera.rotation.x = -pitch
  camera.aspect = aspect
  camera.fov = 2 * Math.atan(Math.max(Math.tan(near - pitch) / .9, 5.65 / (depth * aspect))) * 180 / Math.PI
  camera.updateProjectionMatrix()
}

// Wear belongs to the surface. The lighter paths are where a pair of
// receivers has been chasing the same crosscourt ball all summer.
function paintCourt(c, rng) {
  c.scale(48, 48)
  c.translate(9, 15)
  c.fillStyle = '#1c5145'
  c.fillRect(-9, -15, 18, 30)
  c.fillStyle = '#32664e'
  c.fillRect(-5.46, -10, 10.92, 20)
  c.fillStyle = '#417b5e'
  c.fillRect(-4.1, -10, 8.2, 20)
  for (let z = -10; z < 10; z += 2.5) {
    c.fillStyle = '#c5cb8810'
    c.fillRect(-5.46, z, 10.92, 1.25)
  }
  for (let i = 0; i < 17000; i++) {
    const wear = i < 10000
    const x = rng.range(-1, 1) * (wear ? 4.8 : 9)
    const z = wear ? rng.pick([-1, 1]) * (9.4 + rng.range(-1, 1) + rng.range(-1, 1)) : rng.range(-15, 15)
    c.fillStyle = rng.pick(wear ? ['#e6c79420', '#efe2ab2b', '#202d2720'] : ['#b9d9a423', '#091a1e22'])
    c.fillRect(x, z, rng.range(.025, wear ? .19 : .065), rng.range(.02, .07))
  }
  // A painted edge shadow under the windscreen, seating and trees.
  for (const side of [-1, 1]) {
    const shade = c.createLinearGradient(side * 5.6, 0, side * 8.4, 0)
    shade.addColorStop(0, '#071e2200')
    shade.addColorStop(1, '#071e2299')
    c.fillStyle = shade
    c.fillRect(side * 5.6, -15, side * 3.4, 30)
  }
}

function buildTennisCourt(scene, resources) {
  const rng = makeRng('Willow / Pier 2')
  const tile = (w, h, paint) => {
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    paint(canvas.getContext('2d'))
    const map = new THREE.CanvasTexture(canvas)
    map.colorSpace = THREE.SRGBColorSpace
    map.anisotropy = 4
    const material = new THREE.MeshLambertMaterial({ map })
    const geometry = new THREE.PlaneGeometry(w / 48, h / 48)
    const panel = new THREE.Mesh(geometry, material)
    resources.push(map, geometry, material)
    scene.add(panel)
    return panel
  }
  const surface = tile(864, 1440, c => paintCourt(c, rng))
  surface.rotation.x = -Math.PI / 2
  surface.receiveShadow = true
  surface.name = 'Pier 2 · hardcourt'
  const wall = tile(768, 120, c => {
    c.fillStyle = '#0e3830'
    c.fillRect(0, 0, 768, 120)
    c.fillStyle = '#ecedd2'
    c.font = '900 36px system-ui, sans-serif'
    c.textAlign = 'center'
    c.fillText('BROOKLYN', 188, 74)
    c.fillText('PIER   02', 580, 74)
    c.strokeStyle = '#d9ae66'
    c.lineWidth = 4
    for (const x of [32, 720]) for (let i = 0; i < 3; i++) {
      c.beginPath()
      c.moveTo(x - 4, 62 + 10 * i)
      c.quadraticCurveTo(x + 6, 48 + 10 * i, x + 16, 62 + 10 * i)
      c.quadraticCurveTo(x + 26, 76 + 10 * i, x + 36, 62 + 10 * i)
      c.stroke()
    }
  })
  wall.position.set(0, 1.32, -13)
  wall.name = 'Pier 2 · windscreen'

  // Static details use two shared batches regardless of the seat count.
  const boxes = [], rounds = []
  const box = (...fields) => boxes.push(fields)
  const round = (...fields) => rounds.push(fields)
  function batch(geometry, shapes) {
    const material = new THREE.MeshLambertMaterial({ flatShading: true })
    const mesh = new THREE.InstancedMesh(geometry, material, shapes.length)
    const object = new THREE.Object3D()
    shapes.forEach(([x, y, z, w, h, d, color, angle = 0], i) => {
      object.position.set(x, y, z)
      object.scale.set(w, h, d)
      object.rotation.z = angle
      object.updateMatrix()
      mesh.setMatrixAt(i, object.matrix)
      mesh.setColorAt(i, new THREE.Color(color))
    })
    scene.add(mesh)
    resources.push(mesh, geometry, material)
  }
  const lines = (vertices, color, opacity) => {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
    const material = new THREE.LineBasicMaterial({ color, opacity, transparent: true, depthWrite: false })
    resources.push(geometry, material)
    const mesh = new THREE.LineSegments(geometry, material)
    scene.add(mesh)
    return mesh
  }

  const timber = '#a46a43', ink = '#193637', chalk = '#f8f4d9'
  box(0, -.32, 0, 23, .6, 32, timber)
  box(0, -.85, 0, 150, .1, 150, '#43879a')
  const glints = [], chainlink = [], net = [], cables = []
  for (let i = 0; i < 410; i++) {
    const x = rng.range(-35, 35), z = rng.range(-36, 14)
    glints.push(x, -.78, z, x + rng.range(.3, 1.6), -.78, z)
  }
  const water = lines(glints, '#c1e4db', .46)
  box(0, .015, 0, .066, .008, 12.8, chalk)
  for (const side of [-1, 1]) {
    for (const x of [4.1, 5.46]) box(side * x, .014, 0, .075, .008, 20, chalk)
    box(0, .014, side * 6.4, 8.2, .008, .075, chalk)
    box(0, .014, side * 10, 10.99, .008, .11, chalk)
    box(0, .014, side * 9.84, .075, .008, .3, chalk)
    box(side * 4.86, .58, 0, .125, 1.16, .125, ink)
    box(side * 4.86, 1.15, 0, .14, .06, .14, chalk)
    // Keep all wire behind the baseline camera's sight line.
    const x = side * 8
    for (let z = -13; z <= 13; z += 2) box(x, 1.34, z, .065, 2.68, .065, ink)
    for (const y of [.16, 2.62]) box(x, y, 0, .055, .065, 26, ink)
    for (let z = -15.4; z < 13; z += .24) {
      const a = Math.max(-13, z), b = Math.min(13, z + 2.4)
      chainlink.push(x, .2 + a - z, a, x, .2 + b - z, b, x, 2.6 - a + z, a, x, 2.6 - b + z, b)
    }
    box(0, side > 0 ? 2.59 : .06, -13, 16.1, .08, .085, ink)
    for (let i = 0; i < 4; i++) box(side * (i + 1) * 2, 1.3, -13, .054, 2.64, .08, ink)

    // Two low cedar bleachers and a few regulars watching through the fence.
    for (let row = 0; row < 2; row++) {
      const seat = side * (8.7 + row * .79), y = .52 + .48 * row
      box(seat, y, -1.5, .56, .12, 15, '#cd8d58')
      box(seat, y * .5, -1.5, .31, y, 14.9, '#543e35')
      for (let j = 0; j < 15; j++) {
        if (rng.chance(.54)) continue
        const z = j - 8.5 + rng.range(-.14, .14)
        const skin = rng.pick(['#e2ad79', '#985737', '#7a4b3b', '#ca885b'])
        const shirt = rng.pick(['#346576', '#9d4d39', '#d9cbae', '#28465b', '#b99356'])
        round(seat, y + .35, z, .18, .33, .23, shirt)
        round(seat - side * .05, y + .77, z, .123, .15, .125, skin)
        round(seat, y + .85, z, .14, .092, .14, ink)
        for (const knee of [-.12, .12]) {
          box(seat - side * .19, y + .105, z + knee, .5, .15, .14, ink)
          box(seat - side * .395, y - .09, z + knee, .14, .46, .14, '#344b57')
          box(seat - side * .445, y - .3, z + knee, .24, .09, .14, chalk)
          box(seat - side * .12, y + .38, z + knee * 2, .1, .36, .11, shirt, -side * .32)
          box(seat - side * .27, y + .23, z + knee * 2, .25, .09, .09, skin)
        }
      }
    }
    for (let z = -14; z < 11; z += 4) {
      box(side * 10.8, 1.2, z, .24, 2.5, .23, '#523e31')
      for (let i = 0; i < 6; i++) round(side * rng.range(10, 12), rng.range(2.4, 3.9), z + rng.range(-1.5, 1.5),
        1.55, 1.27, 1.5, rng.pick(['#244f44', '#426338', '#76904b', '#637e41']))
    }
    // Twin masonry towers, a catenary and vertical suspenders across the river.
    for (const dx of [-.67, 0, .67]) box(side * 8.5 + dx, 1.48, -22, .33, 5.05, .76, '#927561')
    box(side * 8.5, 3.85, -22, 1.94, .43, .86, '#b69275')
    const height = d => 1.53 + 2.37 * ((d > 8.5 ? 17 - d : d) / 8.5) ** 2
    for (let x = 0; x < 27; x += .5) {
      cables.push(x * side, height(x), -22, (x + .5) * side, height(x + .5), -22,
        x * side, 1.22, -22, x * side, height(x), -22)
    }
  }
  box(0, 1.1, -22, 68, .28, .65, '#6f6560')
  for (let x = -34; x < 35; x += 1.7) {
    const h = rng.range(1.5, 5.4)
    box(x, h / 2 - .9, -36, 1.67, h, 2, rng.pick(['#577482', '#6c7880', '#9a8071']))
    if (rng.chance(.27)) box(x - .36, h - .48, -36, .48, 1, .55, '#425766')
  }
  lines(cables, '#463d40', .88)
  lines(chainlink, '#879c8c', .38)
  for (let i = 0; i <= 80; i++) {
    const x = (i - 40) * .12
    net.push(x, .07, 0, x, 1.01 + (x / 4.8) ** 2 * .08, 0)
  }
  for (let y = .09; y <= 1; y += .105) net.push(-4.8, y, 0, 4.8, y, 0)
  lines(net, '#0d2023', .64)
  for (let x = -4.4; x <= 4.41; x += .8) {
    box(x, 1.025 + (x / 4.8) ** 2 * .08, 0, .81, .063, .05, chalk, x * .007)
  }
  box(0, .52, .025, .047, 1, .032, chalk)
  batch(new THREE.BoxGeometry(), boxes)
  batch(new THREE.IcosahedronGeometry(1, 1), rounds)
  return water
}

export async function createTennis({ aspect = 1.6, mode = 'match', seed, rung = 0, finish, playSound }) {
  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#cae3e1')
  scene.fog = new THREE.Fog('#bed9dc', 28, 72)
  const camera = new THREE.PerspectiveCamera(40, aspect, .1, 110)
  const model = createTennisMatch({ mode, seed, rung, target: mode === 'match' ? 3 : 1000000 })
  const rival = TENNIS_RIVALS[model.rung], name = rival.name.toUpperCase()
  const serving = () => model.phase === 'serve' && model.server === 'player'
  // The host reports horizontal taps across the whole viewport. Project the
  // two legal aim ranges once per resize, leaving stretch and late drift intact.
  let serveScale, driveScale
  function frameCourt(value) {
    frameTennisCourt(camera, value)
    camera.updateMatrixWorld()
    const scale = ({ x, z }) => 1 / new THREE.Vector3(x, .06, z).project(camera).x
    serveScale = scale(tennisShotTarget(model, 'serve', 1))
    driveScale = scale(tennisShotTarget(model, 'drive', 1))
  }
  frameCourt(aspect)
  const resources = []
  const water = buildTennisCourt(scene, resources)
  const fence = new THREE.MeshStandardMaterial({ color: '#193c3a' })
  const racketMaterial = new THREE.MeshStandardMaterial({ color: '#ff782e', roughness: .45, metalness: .2 })
  resources.push(fence, racketMaterial)
  const unlit = (color, extra = {}) => {
    const m = new THREE.MeshBasicMaterial({ color, ...extra })
    resources.push(m)
    return m
  }
  const mesh = (g, m, parent = scene) => {
    resources.push(g)
    const item = new THREE.Mesh(g, m)
    parent.add(item)
    return item
  }
  scene.add(new THREE.HemisphereLight('#eff6ed', '#637470', 1.72))
  const sun = new THREE.DirectionalLight('#fff2dc', 2.28)
  sun.position.set(-13, 18, -7)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 14, bottom: -14, near: 1, far: 54 })
  sun.shadow.normalBias = .024
  scene.add(sun)
  const loaded = await Promise.allSettled([createSportsActor({ id: 'player' }), createSportsActor({ id: 'park:' + rival.id })])
  if (loaded.some(item => item.status === 'rejected')) {
    for (const item of loaded) if (item.status === 'fulfilled') item.value.dispose()
    for (const resource of resources) resource.dispose()
    scene.clear()
    throw new Error('The tennis players could not load.')
  }
  const people = loaded.map(item => item.value)
  for (const person of people) scene.add(person.group)
  const strings = new THREE.LineBasicMaterial({ color: '#f4faff', transparent: true, opacity: .72 })
  resources.push(strings)
  function makeRacket(side) {
    const g = new THREE.Group()
    g.name = side + ' racket'
    // One beam, from the grip up round the head and back down: the open throat
    // is the gap between its two arms.
    const beam = []
    for (let i = 0; i <= 20; i++) {
      const a = -Math.PI / 2 + .62 + (Math.PI * 2 - 1.24) * i / 20
      beam.push(new THREE.Vector3(Math.cos(a) * HEAD.x, Math.sin(a) * HEAD.y, 0))
    }
    const heel = .15 - SWEET_SPOT
    beam.unshift(new THREE.Vector3(.012, heel, 0), new THREE.Vector3(.034, heel + .075, 0))
    beam.push(new THREE.Vector3(-.034, heel + .075, 0), new THREE.Vector3(-.012, heel, 0))
    const hoop = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(beam), 44, .0125, 5), racketMaterial, g)
    hoop.name = 'String bed'
    hoop.position.y = SWEET_SPOT
    hoop.castShadow = true
    mesh(new THREE.CylinderGeometry(.0165, .0195, .24, 8), fence, g).position.y = .045
    const weave = []
    for (let i = -3; i <= 3; i++) {
      const u = i / 4, d = Math.sqrt(1 - u * u)
      weave.push(-d * HEAD.x, SWEET_SPOT + u * HEAD.y, 0, d * HEAD.x, SWEET_SPOT + u * HEAD.y, 0,
        u * HEAD.x, SWEET_SPOT - d * HEAD.y, 0, u * HEAD.x, SWEET_SPOT + d * HEAD.y, 0)
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(weave, 3))
    resources.push(geometry)
    g.add(new THREE.LineSegments(geometry, strings))
    scene.add(g)
    return g
  }
  const rackets = [makeRacket('player'), makeRacket('opponent')]
  const grips = people.map(({ group }, i) => {
    group.rotation.y = i ? 0 : Math.PI
    return createTennisStroke(group, rackets[i], i ? 'opponent' : 'player')
  })
  const contacts = people.map(() => {
    const pad = mesh(new THREE.CircleGeometry(.38, 24), unlit('#061e1d', { opacity: .42, transparent: true, depthWrite: false }))
    pad.rotation.x = -Math.PI / 2
    pad.scale.y = .57
    return pad
  })
  const ball = mesh(new THREE.SphereGeometry(BALL, 18, 12), unlit('#edff24'))
  mesh(new THREE.SphereGeometry(BALL * 1.24, 18, 12), unlit('#183345', { side: THREE.BackSide }), ball)
  mesh(new THREE.SphereGeometry(BALL * .36, 8, 6), unlit('#ffffce'), ball).position.set(-BALL * .28, BALL * .55, BALL * .48)
  const shadow = mesh(new THREE.CircleGeometry(.13, 20), unlit('#061537', { transparent: true, opacity: .6, depthWrite: false }))
  shadow.rotation.x = -Math.PI / 2
  const marker = (color, inner, outer) => {
    const m = mesh(new THREE.RingGeometry(inner, outer, 36), unlit(color, { transparent: true, depthWrite: false }))
    m.rotation.x = -Math.PI / 2
    m.visible = false
    return m
  }
  const landing = marker('#fffac4', .31, .37), bounce = marker('#faffbf', .46, .53)
  const setup = [-1, 1].map(side => {
    const shoe = mesh(new THREE.CapsuleGeometry(.09, .17, 3, 8), unlit('#a5ffea', { transparent: true, opacity: .8, depthWrite: false }))
    shoe.rotation.set(Math.PI / 2, 0, side * .12)
    shoe.scale.z = .06
    return shoe
  })
  // A planted outside foot and the open court it leaves behind.
  const foot = mesh(new THREE.CircleGeometry(.2, 20), unlit('#ff8a3d', { transparent: true, depthWrite: false }))
  foot.rotation.x = -Math.PI / 2
  foot.scale.set(1, 1.7, 1)
  foot.visible = false
  const openCourt = mesh(new THREE.PlaneGeometry(2.6, 8.6), unlit('#8dffd2', { transparent: true, opacity: 0, depthWrite: false }))
  openCourt.rotation.x = -Math.PI / 2
  openCourt.visible = false
  // Contact: a bright burst for a clean strike, a small dull puff for a late one.
  const burst = mesh(new THREE.RingGeometry(.18, .3, 28), unlit('#fffbe0', { transparent: true, depthWrite: false, side: THREE.DoubleSide }))
  burst.visible = false
  let burstTime = -1, burstClean = true
  const cue = marker('#7dffda', .57, .65), target = marker('#e6feff', .34, .41)
  target.name = 'tennis aim'
  let bounceTime = 0
  const trail = Array.from({ length: 7 }, (_, i) => {
    const dot = mesh(new THREE.SphereGeometry(BALL * (.8 - i * .08), 7, 5),
      unlit('#edf983', { transparent: true, opacity: .7 - i * .09, depthWrite: false }))
    dot.renderOrder = 1
    dot.visible = false
    return dot
  })
  const history = []
  const trailColor = new THREE.Color('#edf983')
  function showBall() {
    const b = model.ball, now = model.time, ready = tennisReach(model), read = tennisRead(model)
    water.position.x = cam.reducedMotion ? 0 : Math.sin(now * .67) * .38
    ball.visible = shadow.visible = !!b
    cue.visible = !!ready
    if (ready) {
      cue.material.color.set(ready === 'drive' ? '#fafe3d' : ready === 'late' ? '#ff9f4a' : '#77ffe7')
      cue.position.set(model.player.x, .06, model.player.z)
    }
    const placing = (model.player.set || model.heldAim != null) && b?.lastHit === 'opponent'
    target.visible = mode !== 'watch' && (serving() || !!ready || !!model.pending || placing)
    target.material.opacity = .76
    const aimed = tennisShotTarget(model, serving() ? 'serve' : ready || 'drive', model.pending?.aim ?? model.aim, model.pending?.lob)
    target.position.set(aimed.x, .06, aimed.z)
    target.material.color.set(Math.abs(aimed.x) > 4.1 ? '#ff6b57' : ready === 'late' ? '#ffb15c' : read.open && Math.sign(aimed.x) === read.open ? '#8dffd2' : '#e6feff')
    const o = model.opponent
    foot.visible = read.planted !== 0
    if (foot.visible) {
      foot.position.set(o.x + read.planted * .24, .058, o.z + .05)
      foot.material.opacity = cam.reducedMotion ? .8 : .55 + .35 * Math.sin(now * 18) ** 2
    }
    openCourt.visible = read.open !== 0 && b?.lastHit === 'opponent'
    if (openCourt.visible) {
      openCourt.position.set(read.open * 2.8, .052, -5.6)
      openCourt.material.opacity = cam.reducedMotion ? .2 : .14 + .1 * Math.sin(now * 6) ** 2
    }
    if (model.events.includes('hit') && b) {
      const late = model.events.includes('late'), clean = model.events.includes('clean')
      trailColor.set(b.lastHit !== 'player' ? '#edf983' : late ? '#c98a55' : clean ? '#fff7a8' : '#edf983')
      for (const dot of trail) dot.material.color.copy(trailColor)
      if (b.lastHit === 'player') {
        burstTime = now
        burstClean = !late
        burst.position.set(b.hitX, b.hitY, b.hitZ)
        burst.material.color.set(late ? '#d28a4e' : clean ? '#fffbe0' : '#d9fff3')
      }
    }
    const burstAge = (now - burstTime) / (burstClean ? .2 : .32)
    burst.visible = burstTime >= 0 && burstAge < 1
    if (burst.visible) {
      burst.lookAt(camera.position)
      burst.scale.setScalar(burstClean ? .8 + burstAge * 3.2 : .7 + burstAge * 1.1)
      burst.material.opacity = (burstClean ? 1 : .7) * (1 - burstAge)
    }
    const stand = tennisSetup(model)
    for (const [i, shoe] of setup.entries()) {
      shoe.visible = !!stand && mode !== 'watch' && Math.hypot(model.player.x - stand.x, model.player.z - stand.z) > .45
      if (shoe.visible) shoe.position.set(stand.x + (i ? .22 : -.22), .042, stand.z)
    }
    landing.visible = b?.lastHit === 'opponent' && !b.bounces
    if (landing.visible) {
      const spot = tennisLanding(b)
      landing.position.set(spot.x, .06, spot.z)
      landing.material.color.set(stand ? '#fffac4' : '#ff8b55')
      landing.material.opacity = .88
      landing.scale.setScalar(.8 + Math.min(1, Math.abs(spot.z - b.z) / 11) * .6)
    }
    if (model.events.includes('hit') || !b) history.length = 0
    if (b) {
      ball.position.set(b.x, b.y, b.z)
      // Hold a minimum apparent size even at the far baseline on a phone.
      const scale = Math.max(1, camera.position.distanceTo(ball.position) / 15) * Math.max(1, camera.fov / 40)
      ball.scale.setScalar(scale)
      shadow.position.set(b.x, .053, b.z)
      shadow.scale.setScalar(.75 + b.y * .117)
      shadow.material.opacity = .68 / (1 + b.y * .35)
      if (model.events.includes('bounce')) {
        bounceTime = now
        bounce.position.copy(shadow.position)
      }
      history.push({ p: ball.position.clone(), t: now })
      while (history.length > 1 && history[1].t < now - .13) history.shift()
    }
    for (let i = 0; i < trail.length; i++) {
      const dot = trail[i], t = now - .016 * (i + 1)
      const j = history.findIndex(sample => sample.t >= t)
      dot.visible = j > 0
      if (dot.visible) {
        const a = history[j - 1], next = history[j]
        dot.position.lerpVectors(a.p, next.p, (t - a.t) / (next.t - a.t))
        dot.scale.copy(ball.scale)
      }
    }
    const age = (now - bounceTime) / .32
    bounce.visible = bounceTime > 0 && age < 1
    bounce.material.opacity = Math.max(0, 1 - age)
    bounce.scale.setScalar(.5 + age * 1.5)
  }
  let finished = false
  function watchInput() {
    const { ball, player } = model
    const hit = tennisReach(model)
    // Let watchers see a short ball chased down and a lob over the net player.
    const short = ball?.shot === 'drop', depth = short ? 4.3 : 8.2
    let x = 0
    if (ball?.lastHit === 'opponent') {
      const t = Math.max(0, (depth - ball.z) / ball.vz)
      x = clamp(ball.x + ball.vx * t, -3.8, 3.8)
    }
    const swing = hit === 'drive' || hit === 'late'
    return {
      move: {
        x: Math.abs(x - player.x) > .16 ? Math.sign(x - player.x) : 0,
        z: Math.abs(depth - player.z) > .2 ? Math.sign(depth - player.z) : 0,
      },
      primaryPressed: serving() || (swing && !model.opponent.rushing),
      secondaryPressed: swing && model.opponent.rushing,
      pointerAim: { x: tennisRead(model).open || -(Math.sign(player.x) || 1) * .85, y: 0 },
    }
  }
  return {
    scene,camera,
    update(dt,input){
      if(finished || dt <= 0)return
      if (mode === 'watch') stepTennis(model, dt, watchInput())
      else stepTennis(model, dt, input, serving() ? serveScale : driveScale)
      // A clean strike rings bright; a late one is a dull, low thud.
      const late=model.events.includes('late'),clean=model.events.includes('clean')
      for(const event of model.events){
        const sound=event==='hit'?(late?{id:'tennis-hit',rate:.7,bright:.4,gain:.85}:clean?{id:'tennis-hit',rate:1.12,bright:1.5}:'tennis-hit'):event==='bounce'?'tennis-bounce':event==='point'?'sports-whistle':event==='winner'?'ui-confirm':event==='miss'?'ui-blip':null
        if(sound)playSound?.(sound)
      }
      for (const [i, p] of [model.player, model.opponent].entries()) {
        const speed = Math.hypot(p.vx, p.vz || 0)
        const heading = clamp(((model.ball?.x ?? 0) - p.x) * .1 + p.vx * .055, -.53, .53)
        grips[i].reset()
        people[i].update(dt, {
          x: p.x, z: p.z, y: .014, yaw: i ? heading : Math.PI - heading,
          speed, state: speed > .2 ? 'run' : 'idle',
        })
        grips[i].update(model)
        contacts[i].position.set(p.x, .034, p.z)
      }
      showBall()
      if (model.phase === 'done' && !finished) {
        finished = true
        playSound?.('sports-bell')
        const won = model.winner === 'player'
        finish({
          completed: true, won, rung: model.rung, scoreFor: model.score.player, scoreAgainst: model.score.opponent,
          bestMetric: model.bestRally, clean: model.clean, late: model.late, winners: model.winners, coach: tennisCoach(model),
          message: won ? 'You beat ' + rival.name : rival.name + ' takes the match',
        })
      }
    },
    hud() {
      const hit = tennisReach(model)
      const incoming = model.ball?.lastHit === 'opponent'
      const open = incoming && tennisRead(model).open
      const lesson = !incoming ? null : model.ball.shot === 'drop' ? 'MOVE IN'
        : model.ball.shot === 'lob' ? 'MOVE BACK' : model.opponent.rushing ? 'LOB'
          : open ? (open < 0 ? 'AIM LEFT' : 'AIM RIGHT') : model.rally >= 6 ? 'AIM WIDE' : null
      const status = hit === 'drive' ? 'SWING NOW · clean' : hit === 'late' ? 'LATE · it will float wide'
        : hit ? 'SWING NOW · stretch' : model.status + (model.rally ? ' · Rally ' + model.rally : '')
      return {
        title: mode === 'watch' ? 'TENNIS · WATCHING' : mode === 'practice' ? 'TENNIS · PRACTICE RALLY' : 'TENNIS · FIRST TO 3',
        bestMetric: model.bestRally,
        score: `YOU ${model.score.player} — ${model.score.opponent} ${name}`,
        keys: [['WASD', 'move to the footprints'], ['E', 'hold to set, then aim'], ['Space / J', 'swing'], ['Q / L', 'lob']],
        board: {
          left: { name: 'YOU', score: model.score.player, color: '#7dffda' }, right: { name, score: model.score.opponent, color: rival.color },
          clock: model.rally ? '×' + model.rally : '–',
        },
        cue: mode === 'watch' ? null : serving() ? { text: 'YOUR SERVE', tone: 'plain' } : hit === 'late' ? { text: 'LATE', tone: 'bad' }
          : hit ? { text: model.opponent.rushing ? 'LOB NOW' : hit === 'drive' ? 'SWING' : 'STRETCH', tone: 'good' }
            : lesson ? { text: lesson, tone: 'gold' } : null,
        status,
        instruction: mode === 'watch' ? rival.tip
          : 'WASD / stick to footprints · Tap court or hold E / SET + aim · Space / SWING · Q / LOB',
        primaryLabel: serving() ? 'SERVE' : 'SWING',
        secondaryLabel: 'LOB', guardLabel: 'SET',
      }
    },
    snapshot() { return structuredClone({ ...model, inReach: !!tennisReach(model), mode, handGrips: grips.map(grip => grip.valid) }) },
    resize: frameCourt,
    dispose() {
      sun.shadow.dispose()
      for (const person of people) person.dispose()
      for (const resource of resources) resource.dispose()
      scene.clear()
    },
  }
}

// Reuse the city's two-bone solver. Overlay the split, plant and swing on
// each live clip, restoring every joint before the next animation sample.
function createTennisStroke(group, racket, side) {
  const joints = createKnockdownPose(group)
  const joint = name => group.getObjectByName(name)
  const pelvis = joint('pelvis'), hand = joint('hand_r'), chest = joint('spine_02')
  const valid = Boolean(pelvis && chest && hand && joint('lowerarm_r') && joint('upperarm_r'))
  const point = new THREE.Vector3(), wrist = new THREE.Vector3(), impact = new THREE.Vector3()
  const axis = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0)
  const rotation = new THREE.Quaternion(), parent = new THREE.Quaternion(), shoulders = new THREE.Quaternion()
  const stance = new THREE.Vector3()
  const frame = { origin: new THREE.Vector3(), right: new THREE.Vector3(), forward: new THREE.Vector3(), up, hip: 1 }
  const ankles = ['foot_l', 'foot_r'].map(joint).filter(Boolean).map(bone => ({
    bone, clip: new THREE.Quaternion(),
    rest: group.getWorldQuaternion(rotation).invert().clone().multiply(bone.getWorldQuaternion(parent)),
  }))
  const near = side === 'player'
  const hip = valid ? group.worldToLocal(pelvis.getWorldPosition(point)).y : 1
  let applied = false
  function reset() {
    if (!applied) return
    joints.restore()
    pelvis.position.copy(stance)
    chest.quaternion.copy(shoulders)
    for (const ankle of ankles) ankle.bone.quaternion.copy(ankle.clip)
    applied = false
  }
  function update(model) {
    const p = model[side], b = model.ball
    const age = b ? model.time - b.hitTime : Infinity
    const taking = b && b.lastHit !== side
    const serving = model.phase === 'serve' && model.server === side
    const sinceHit = taking ? Infinity : age
    const eta = taking ? Math.max(0, (p.z + (near ? -1 : 1) - b.z) / b.vz) : Infinity
    const load = 1 - smoothstep(eta, .04, .53)
    const follow = smoothstep(sinceHit, .02, .22) * (1 - smoothstep(sinceHit, .23, .56))
    const contact = 1 - smoothstep(sinceHit, .025, .21)
    const jump = taking && age < .16 ? Math.sin(Math.PI * age / .16) : 0
    const split = taking ? 1 - smoothstep(Math.abs(age - .19), .018, .12) : 0
    const planted = p.plant > 0 ? 1 : p.set ? .75 : 0
    const speed = Math.hypot(p.vx, p.vz || 0)
    const run = smoothstep(speed, .12, 2.8)
    const low = contact && b.hitY < .83 ? 1 - b.hitY : 0
    const drive = contact + .6 * follow
    const plant = 1 - .92 * run * (1 - Math.max(split, planted, contact))
    const crouch = (.106 + split * .091 + .053 * load + .064 * planted + .23 * low * contact - .053 * drive - .10 * jump) * plant
    if (b) {
      if (taking) impact.set(b.x + b.vx * eta, b.y, b.z + b.vz * eta)
      else impact.set(b.hitX, b.hitY, b.hitZ)
      group.worldToLocal(impact)
    }
    // In both rigs local -X is the right hand. Wind up on the incoming
    // side, meet the real contact point, then finish across the shoulder.
    const forehand = impact.x < .21 ? -1 : 1
    const sweep = contact || (taking ? .72 * (1 - smoothstep(eta, .01, .15)) : 0)
    // Transfer weight onto the front foot, or step back for a late ball.
    // The overhead serve uses the tall stance instead.
    const lunge = impact.y > 1.6 ? 0 : sweep * clamp((impact.z - .94) * .62, -.35, .26)
    wrist.set(-.18, 1.11, .4)
    axis.set(-.38, .86, .26).normalize()
    if (serving) {
      wrist.set(-.44, 1.45, .05)
      axis.set(-.54, .84, -.08).normalize()
    } else {
      wrist.lerp(point.set(forehand * .51, .98, .1), load)
      axis.lerp(point.set(forehand * .86, .36, -.24), load)
      wrist.lerp(point.set(-forehand * .24, 1.36, .37), follow)
      axis.lerp(point.set(-forehand * .82, .58, -.14), follow)
    }
    wrist.multiplyScalar(hip)
    if (sweep) {
      const approach = point.set(-.18, 1.37 - crouch, .24).multiplyScalar(hip)
      approach.z += lunge
      approach.subVectors(impact, approach).normalize()
      wrist.lerp(approach.multiplyScalar(-SWEET_SPOT).add(impact), sweep)
    }

    if (valid) {
      applied = true
      stance.copy(pelvis.position)
      shoulders.copy(chest.quaternion)
      chest.rotateY(forehand * (.43 * load - .58 * follow) + .28 * contact)
      for (const ankle of ankles) ankle.clip.copy(ankle.bone.quaternion)
      group.getWorldPosition(frame.origin)
      group.getWorldQuaternion(rotation)
      frame.forward.set(0, 0, 1).applyQuaternion(rotation)
      // Widen the foot targets for a receiving stance. Divide lateral
      // hand coordinates by the same factor to keep the reach in metres.
      const width = 2.04 + .48 * split + .35 * planted + .26 * load
      frame.right.set(width, 0, 0).applyQuaternion(rotation)
      frame.hip = hip
      const shift = clamp((near ? -1 : 1) * p.vx * .017 + forehand * (.079 * load + .094 * contact - .036 * follow), -.16, .16)
      pelvis.getWorldPosition(point).addScaledVector(up, -crouch * hip)
        .addScaledVector(frame.right, shift / width).addScaledVector(frame.forward, .12 * drive - .047 * load + lunge)
      pelvis.position.copy(pelvis.parent.worldToLocal(point))
      const shoe = (.068 + .064 * jump) / hip - .06
      const stride = forehand * (.09 * load + .13 * drive) + .038
      joints.update({
        arch: -.17 - .22 * contact - .10 * load, nod: .11, plant, grip: 1,
        feet: [[-stride + .6 * lunge, shoe], [stride + .6 * lunge, shoe]],
        hands: [
          [(.22 - forehand * .25 * load) / width, serving ? 1.67 : 1.13 + .08 * split, .32 - .23 * follow],
          [-wrist.x / (width * hip), wrist.y / hip, wrist.z / hip],
        ],
      }, frame)
      for (const { bone, rest } of ankles) {
        bone.parent.getWorldQuaternion(parent)
        bone.quaternion.slerp(parent.invert().multiply(rotation).multiply(rest), plant)
      }
      hand.getWorldPosition(racket.position)
    } else {
      racket.position.copy(group.localToWorld(wrist))
    }
    if (sweep) {
      group.worldToLocal(point.copy(racket.position))
      axis.lerp(point.subVectors(impact, point).normalize(), sweep)
    }
    racket.quaternion.copy(group.quaternion).multiply(rotation.setFromUnitVectors(up, axis.normalize()))
  }
  return { valid, reset, update }
}
