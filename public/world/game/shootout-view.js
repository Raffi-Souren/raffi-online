/** The Bowl, from the penalty spot. This view never rolls a tell or scores a kick. */
import * as THREE from 'three'
import { bus, state, device, createRng } from '../engine/state.js'
import { cam } from '../engine/camera.js'
import { createSportsActor } from './sports-actors.js'
import { kickPath, shootoutFrame, shootoutPose, strokeLane } from './shootout-view-core.js'

let view = null

function mesh(root, geometry, color, x, y, z, options = {}) {
  const material = new THREE.MeshBasicMaterial({ color, toneMapped: false, ...options })
  const obj = new THREE.Mesh(geometry, material)
  obj.position.set(x, y, z)
  root.add(obj)
  return obj
}

// Paint the upper deck and lights once. A pair of textures keeps the stands
// and striped cut of grass independent of shadow quality and stadium size.
function paint(width, height, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  draw(canvas.getContext('2d'))
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  return map
}

function dressPitch(root) {
  const seats = paint(1024, 256, ctx => {
    const rng = createRng(483)
    ctx.fillStyle = '#101c2d'
    ctx.fillRect(0, 0, 1024, 256)
    for (let i = 0; i < 9; i++) {
      const x = 40 + 118 * i
      ctx.shadowBlur = 13
      ctx.shadowColor = '#9dceff'
      ctx.fillStyle = '#e2f3ff'
      for (let j = 0; j < 7; j++) ctx.fillRect(x + j * 7, 10, 5, 9)
      ctx.shadowBlur = 0
    }
    const jerseys = ['#3e657b', '#904d48', '#2a3854', '#978065', '#858fa4']
    for (let row = 0; row < 12; row++) {
      const y = 36 + 14 * row
      ctx.fillStyle = '#213444'
      ctx.fillRect(0, y, 1024, 2)
      for (let x = 0; x < 1024; x += 10) {
        if (x % 120 < 20 || rng() < .12) continue
        const h = 5 + rng() * 6
        ctx.fillStyle = jerseys[Math.floor(rng() * jerseys.length)]
        ctx.fillRect(x, y - h, 9, h)
        ctx.fillStyle = '#131f31'
        ctx.fillRect(x + 2, y - h - 5, 5, 6)
      }
    }
    ctx.fillStyle = '#ffca74'
    ctx.fillRect(0, 205, 1024, 3)
    ctx.textAlign = 'center'
    ctx.font = 'italic 900 21px sans-serif'
    for (let x = 112; x < 1024; x += 200) ctx.fillText('THE BOWL', x, 237)
  })
  mesh(root, new THREE.PlaneGeometry(42, 10), '#fff', 0, 5, -35, { map: seats })
  const grass = paint(512, 512, ctx => {
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 ? '#2c7859' : '#2e805e'
      ctx.fillRect(0, 64 * i, 512, 64)
    }
    ctx.strokeStyle = '#ddeed8'
    ctx.lineWidth = 2
    ctx.strokeRect(0, 96, 512, 440)
    ctx.strokeRect(111, 96, 290, 88)
    ctx.strokeRect(26, 96, 460, 264)
    ctx.fillStyle = '#ddeed8'
    ctx.beginPath()
    ctx.arc(256, 272, 3, 0, 2 * Math.PI)
    ctx.fill()
  })
  mesh(root, new THREE.PlaneGeometry(32, 32), '#fff', 0, .06, -20, { map: grass }).rotation.x = -Math.PI / 2
  const cords = []
  for (let x = -4.2; x < 4.3; x += .3) cords.push(x, 0, -31.5, x, 3.2, -31.5, x, 3.2, -31.5, x, 3.2, -30)
  for (let y = .2; y <= 3.21; y += .2) cords.push(-4.2, y, -31.5, 4.2, y, -31.5)
  const grid = new THREE.BufferGeometry()
  grid.setAttribute('position', new THREE.Float32BufferAttribute(cords, 3))
  root.add(new THREE.LineSegments(grid, new THREE.LineBasicMaterial({
    color: '#d1e7f1', transparent: true, opacity: .31, depthWrite: false,
  })))
}

function matchBall(root) {
  const geometry = new THREE.IcosahedronGeometry(.19, 4)
  const normals = geometry.attributes.normal
  const colors = [], ivory = new THREE.Color('#fff9e8'), ink = new THREE.Color('#102644')
  // Alternate dark and bright panels on a single rotating mesh.
  for (let i = 0; i < normals.count; i += 3) {
    const x = normals.getX(i), y = normals.getY(i), z = normals.getZ(i)
    const axis = Math.max(Math.abs(x), Math.abs(y), Math.abs(z))
    const tone = axis > .92 || Math.abs(x) + Math.abs(y) + Math.abs(z) > 1.65 ? ink : ivory
    for (let k = 0; k < 3; k++) colors.push(tone.r, tone.g, tone.b)
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  return mesh(root, geometry, '#fff', 0, .25, -19, { vertexColors: true })
}

function keeperRig(root) {
  const pivot = new THREE.Group()
  root.add(pivot)
  pivot.position.set(0, .94, -28.68)
  // A ready silhouette while the park actor loads, or offline.
  const standIn = new THREE.Group()
  pivot.add(standIn)
  mesh(standIn, new THREE.CapsuleGeometry(.22, .36, 4, 8), '#ff764d', 0, .2, 0)
  mesh(standIn, new THREE.SphereGeometry(.16, 10, 8), '#945c45', 0, .71, 0)
  for (const s of [-1, 1]) {
    mesh(standIn, new THREE.CapsuleGeometry(.1, .67, 4, 8), '#102743', s * .18, -.44, 0).rotation.z = .17 * s
  }
  const arms = [-1, 1].map(s => {
    const glove = mesh(pivot, new THREE.SphereGeometry(.127, 12, 8), '#ffe775', 0, 0, 0)
    const sleeve = mesh(standIn, new THREE.CapsuleGeometry(.09, .51, 3, 6), '#ff764d', s * .36, .26, .08)
    return { s, glove, sleeve }
  })
  // Aim each arm in the keeper's local space so the dive carries his reach.
  const from = new THREE.Vector3(), to = new THREE.Vector3(), origin = new THREE.Vector3()
  const rotation = new THREE.Quaternion(), inverse = new THREE.Quaternion()
  function point(joint, child, x, y, z) {
    joint.parent.getWorldQuaternion(inverse).invert()
    joint.getWorldPosition(origin)
    child.getWorldPosition(from).sub(origin).normalize().applyQuaternion(inverse)
    to.set(x, y, z).transformDirection(pivot.matrixWorld).applyQuaternion(inverse)
    joint.quaternion.premultiply(rotation.setFromUnitVectors(from, to))
  }
  return {
    pivot,
    attach(actor) {
      const find = name => actor.group.getObjectByName(name)
      const joints = arms.map(({ s }) => {
        const side = s < 0 ? 'r' : 'l'
        return [find('upperarm_' + side), find('lowerarm_' + side), find('hand_' + side)]
      })
      if (!joints.flat().every(Boolean)) return
      this.actor = actor
      arms.forEach((arm, i) => { arm.joints = joints[i] })
      standIn.visible = false
      pivot.add(actor.group)
    },
    update(pose, dt) {
      pivot.position.set(pose.keeperX, pose.keeperY, -28.68)
      pivot.rotation.z = pose.tilt
      this.actor?.update(dt, { y: -.88 })
      pivot.updateMatrixWorld(true)
      for (const { s, glove, sleeve, joints } of arms) {
        const lift = s * pose.lead * .42 + .08 * pose.sway + pose.reach
        if (joints) {
          const [shoulder, elbow, hand] = joints
          point(shoulder, elbow, s * (1 - pose.reach * .72 - pose.catch), lift - .42, .3)
          point(elbow, hand, s * (.18 - pose.catch * .66), lift + .33, .61 - pose.reach * .39)
          pivot.worldToLocal(hand.getWorldPosition(glove.position))
        } else {
          glove.position.set(s * (.61 - .47 * pose.catch), .28 + lift * .49, .24)
          sleeve.rotation.z = s * (lift * .69 - Math.PI / 2)
          sleeve.position.y = .28 + lift * .25
        }
      }
    },
  }
}

// The dotted line the bedroom hoop draws, from the ball to the corner you mean.
function aimLine(root) {
  const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(.055, 8, 6), new THREE.MeshBasicMaterial({
    color: '#ffdf90', transparent: true, opacity: .9, depthTest: false, toneMapped: false,
  }), 11)
  dots.frustumCulled = dots.visible = false
  dots.renderOrder = 3
  root.add(dots)
  const matrix = new THREE.Matrix4()
  let drawn = 0
  return lane => {
    dots.visible = !!lane
    if (!lane || lane === drawn) return
    drawn = lane
    for (let i = 0; i < dots.count; i++) {
      const { x, y, z } = kickPath(lane, (i + 1) / dots.count)
      dots.setMatrixAt(i, matrix.makeTranslation(x, y, z))
    }
    dots.instanceMatrix.needsUpdate = true
  }
}

/**
 * Drag, swipe or tap anywhere on the pitch. The panel hears the corner
 * buttons too, so a stroke may start or finish on one.
 */
function takeAim(game, shoot, aim) {
  const { panel } = game
  const ready = () => view === game && !game.pending && !state.paused && game.phase === 'aim'
  const kick = lane => {
    if (!ready() || !lane) return
    game.pending = true
    shoot(lane)
  }
  const point = event => {
    const box = panel.getBoundingClientRect(), unit = box.width * game.corner.x
    return { x: (event.clientX - box.left - box.width / 2) / unit, y: (event.clientY - box.top - box.height * game.corner.y) / unit }
  }
  const steer = event => {
    const { from, start } = game.stroke, to = point(event)
    game.stroke.lane = strokeLane(from, to, (event.timeStamp - start) / 1000)
    // A tap above the goal is a tap on the stands.
    if (to.y < -1 && Math.hypot(to.x - from.x, to.y - from.y) < .2) game.stroke.lane = 0
    if (ready()) aim(game.stroke.lane)
  }
  panel.addEventListener('pointerdown', event => {
    if (event.button || game.stroke || !game.corner || !ready()) return
    game.stroke = { id: event.pointerId, from: point(event), start: event.timeStamp, lane: 0 }
    panel.setPointerCapture(event.pointerId)
    steer(event)
  })
  panel.addEventListener('pointermove', event => { if (game.stroke?.id === event.pointerId) steer(event) })
  panel.addEventListener('pointerup', event => {
    if (game.stroke?.id !== event.pointerId) return
    steer(event)
    const { lane } = game.stroke
    game.stroke = null
    kick(lane)
  })
  for (const type of ['pointercancel', 'lostpointercapture']) panel.addEventListener(type, event => {
    if (game.stroke?.id !== event.pointerId) return
    game.stroke = null
    if (ready()) aim(0)
  })
  // Keyboard and screen reader presses arrive without a pointer.
  game.buttons.forEach((button, i) => button.addEventListener('click', () => kick(i ? 1 : -1)))
}

/** `shoot(lane)` takes the kick; `aim(lane)` follows a finger that is still down. */
export function openShootoutView(scene, shoot, aim) {
  closeShootoutView()
  const root = new THREE.Group()
  root.name = 'shootout'
  dressPitch(root)
  const keeper = keeperRig(root)
  const ball = matchBall(root)
  const shadow = size => {
    const spot = mesh(root, new THREE.CircleGeometry(size, 24), '#061725', 0, .07, 0, {
      transparent: true, opacity: .47, depthWrite: false,
    })
    spot.rotation.x = -Math.PI / 2
    return spot
  }
  const panel = document.createElement('section')
  panel.id = 'shootout-view'
  panel.setAttribute('aria-label', 'The Bowl penalty shootout')
  panel.innerHTML = `
    <div id="shot-pad"></div>
    <div id="shot-score"><b>THE BOWL</b><strong></strong><span></span></div>
    <button type="button" id="shot-left" aria-label="Shoot left">LEFT</button>
    <button type="button" id="shot-right" aria-label="Shoot right">RIGHT</button>
    <div id="shot-hint" role="status"><b></b><small></small></div>`
  const buttons = [...panel.querySelectorAll('button')]
  const game = {
    root, keeper, ball, ballShadow: shadow(.22), keeperShadow: shadow(.62),
    camera: new THREE.PerspectiveCamera(45, 1, .1, 90), panel, buttons, clock: 0,
    tally: panel.querySelector('#shot-score strong'), count: panel.querySelector('#shot-score span'),
    hint: panel.querySelector('#shot-hint b'), help: panel.querySelector('#shot-hint small'),
    phase: '', lane: 0, feedback: '', aspect: null, line: aimLine(root), stroke: null, corner: null,
  }
  takeAim(game, shoot, aim)
  document.getElementById('hud').append(panel)
  scene.add(root)
  view = game
  createSportsActor({ id: 'park:mateo' }).then(actor => {
    if (view === game) keeper.attach(actor)
    if (!keeper.actor) actor.dispose()
  }, () => { /* The stand-in can still play every round. */ })
}

export function shootoutCamera(aspect) {
  if (!view) return null
  const camera = view.camera
  if (aspect > 0 && aspect !== view.aspect) {
    view.aspect = aspect
    const frame = shootoutFrame(aspect)
    camera.aspect = aspect
    camera.fov = frame.fov
    camera.position.set(0, frame.height, -12)
    camera.lookAt(0, frame.targetY, -30)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld(true)
    for (const [i, button] of view.buttons.entries()) {
      const p = new THREE.Vector3(i ? 3.08 : -3.08, 1.4, -30).project(camera)
      button.style.left = (1 + p.x) * 50 + '%'
      button.style.top = (1 - p.y) * 50 + '%'
      // How far a corner is from the middle of the goal, and how far down, as shares of the panel.
      if (i) view.corner = { x: p.x / 2, y: (1 - p.y) / 2 }
    }
  }
  return camera
}

export function updateShootoutView(shoot, aimLane, dt = 0) {
  if (!view || !shoot) return
  const v = view
  const aiming = shoot.phase === 'aim'
  if (aiming || v.phase !== shoot.phase) v.lane = aimLane
  if (v.phase !== shoot.phase) {
    v.phase = shoot.phase
    v.pending = false
    v.stroke = null
    v.feedback = ''
    if (!aiming) bus.emit('sfx', 'tennis-hit')
    for (const button of v.buttons) button.disabled = !aiming
  }
  const time = cam.reducedMotion ? 0 : dt
  v.clock += time
  const pose = shootoutPose(shoot, v.lane, v.clock)
  v.keeper.update(pose, time)
  v.ball.position.set(pose.x, pose.y, pose.z)
  v.ball.rotation.x = pose.rotation
  v.ballShadow.position.set(pose.x, .07, pose.z)
  v.ballShadow.material.opacity = .55 - pose.y * .18
  v.keeperShadow.position.set(pose.keeperX, .07, -28.68)
  v.keeperShadow.scale.set(1 + pose.reach * .72, .55, 1)
  if (pose.result && !v.feedback) {
    v.feedback = pose.result
    bus.emit('sfx', pose.result === 'goal' ? 'crowd-cheer' : 'boxing-guard')
  }
  v.line(aiming ? v.lane : 0)
  const held = !!v.stroke
  if (v.shownTaken === shoot.taken && v.shownLane === v.lane && v.shownHeld === held &&
      v.shownPhase === v.phase && v.shownResult === v.feedback) return
  v.shownTaken = shoot.taken
  v.shownLane = v.lane
  v.shownHeld = held
  v.shownPhase = v.phase
  v.shownResult = v.feedback
  v.panel.dataset.phase = v.phase
  v.panel.dataset.feedback = pose.result
  v.buttons.forEach((button, i) => button.classList.toggle('aim', v.lane === (i ? 1 : -1)))
  // Leave the last verdict visible during the next read. The shot clock
  // gives less than a third of a second between the save and the next round.
  if (pose.result) v.lastVerdict = pose.result === 'goal' ? 'Goal' : 'Saved'
  v.count.textContent = (aiming && v.lastVerdict ? v.lastVerdict + ' · ' : '') +
    'Kick ' + (shoot.taken + Number(aiming)) + '/' + shoot.rounds
  if (aiming || pose.result) v.tally.textContent = shoot.scored + '/' + shoot.winAt + ' goals'
  if (aiming) {
    v.hint.textContent = 'Leaning ' + (shoot.tell < 0 ? 'left' : 'right') + ' · He can bluff'
    v.help.textContent = held ? v.lane ? 'Let go to shoot ' + (v.lane < 0 ? 'left' : 'right') : 'Slide left or right'
      : device.touch ? 'Swipe or tap left or right' : 'Drag or click a side, or aim with ← → and press E'
  } else {
    v.hint.textContent = !pose.result ? 'Shot away' : pose.result === 'goal' ? 'Goal!' : 'Saved!'
    v.help.textContent = !pose.result ? '' : !v.lane ? 'Pick a corner' : shoot.honest ? 'He followed the lean' : 'He bluffed'
  }
}

export function closeShootoutView() {
  if (!view) return
  view.panel.remove()
  view.keeper.actor?.dispose()
  view.root.removeFromParent()
  view.root.traverse(item => {
    item.geometry?.dispose()
    item.material?.map?.dispose()
    item.material?.dispose()
  })
  view = null
}
