/**
 * The Waterfront Boxing Club ring at dusk. sports-boxing-core.js decides
 * everything that happens; this draws it. Flinches, camera kicks and bursts are
 * the view's own and never touch the match clock.
 */
import * as THREE from 'three'
import { createSportsActor } from './sports-actors.js'
import { createKnockdownPose } from '../engine/knockdown-pose.js'
import { cam } from '../engine/camera.js'
import { paintSkyline, sceneryRng } from './sports-scenery.js'
import { BOXERS, PUNCHES, boxerAt, createBoxingMatch, stepBoxing, boxingCue, boxingAdvice, boxingWatchInput, boxingHabit } from './sports-boxing-core.js'

const { clamp, smoothstep, lerp } = THREE.MathUtils
const FLOOR = .21
const v = () => new THREE.Vector3()
const WORDS = { jab: 'JAB', body: 'BODY', hook: 'HOOK', quick: 'QUICK', big: 'BIG ONE', feint: 'FAKE' }

/** Stance, footwork, gloves and flinches on one skinned character. */
function makeBoxer(actor, scene, material, resources) {
  const { group } = actor
  const bone = name => group.getObjectByName(name)
  const arms = ['l', 'r'].map(side => ({ upper: bone('upperarm_' + side), elbow: bone('lowerarm_' + side), hand: bone('hand_' + side) }))
  const pelvis = bone('pelvis'), spine = bone('spine_02'), head = bone('head')
  const pose = createKnockdownPose(group)
  const shell = new THREE.SphereGeometry(1, 16, 12), band = new THREE.CylinderGeometry(.087, .074, .083, 16)
  const tape = new THREE.MeshStandardMaterial({ color: '#fff4d6', roughness: .66 })
  for (const item of [shell, band, tape]) resources.add(item)
  const gloves = arms.map((_, i) => {
    const glove = new THREE.Group(), mitt = new THREE.Mesh(shell, material), thumb = new THREE.Mesh(shell, material), cuff = new THREE.Mesh(band, tape)
    mitt.scale.set(.122, .165, .134); mitt.position.y = .095; mitt.castShadow = true
    thumb.scale.set(.05, .092, .056); thumb.position.set(i ? .098 : -.098, .07, .05); thumb.rotation.z = i ? -.4 : .4
    cuff.position.y = -.039
    glove.add(mitt, thumb, cuff); scene.add(glove)
    return glove
  })
  const hip = pelvis ? group.worldToLocal(pelvis.getWorldPosition(v())).y : .95
  const stood = v(), point = v(), shoulder = v(), elbow = v(), wrist = v(), from = v(), to = v(), target = v(), direction = v(), pole = v(), up = v().set(0, 1, 0)
  const frame = { origin: v(), right: v(), forward: v(), up, hip }
  const turn = new THREE.Quaternion(), facing = new THREE.Quaternion(), parent = new THREE.Quaternion(), local = new THREE.Quaternion(), euler = new THREE.Euler()
  const rotate = (joint, rotation) => {
    joint.parent.getWorldQuaternion(parent)
    local.copy(parent).invert().multiply(rotation).multiply(parent)
    joint.quaternion.premultiply(local)
    joint.updateWorldMatrix(false, true)
  }
  /** A lean, twist and roll in the body's own frame, whatever way it faces. */
  const bend = (joint, lean, twist, roll) => {
    if (!joint) return
    turn.setFromEuler(euler.set(lean, twist, roll)).premultiply(facing).multiply(local.copy(facing).invert())
    rotate(joint, turn)
  }
  // Resolve the elbow on the downward side of the shoulder-to-wrist line.
  // One geometric solve avoids elbows flipping as the walk cycle blends.
  const solve = (arm, goal, side, out) => {
    if (!arm.upper || !arm.elbow || !arm.hand) return false
    arm.upper.getWorldPosition(shoulder); arm.elbow.getWorldPosition(elbow); arm.hand.getWorldPosition(wrist)
    const a = shoulder.distanceTo(elbow), b = elbow.distanceTo(wrist)
    const d = clamp(shoulder.distanceTo(goal), Math.abs(a - b) + .001, a + b - .001)
    direction.subVectors(goal, shoulder).normalize()
    pole.set(side * (.36 + out), -1 + out * .7, -.15).applyQuaternion(group.quaternion)
    pole.addScaledVector(direction, -pole.dot(direction)).normalize()
    const along = (a * a - b * b + d * d) / (2 * d)
    to.copy(direction).multiplyScalar(along).addScaledVector(pole, Math.sqrt(Math.max(0, a * a - along * along)))
    rotate(arm.upper, turn.setFromUnitVectors(from.subVectors(elbow, shoulder).normalize(), to.normalize()))
    arm.elbow.getWorldPosition(elbow); arm.hand.getWorldPosition(wrist)
    to.copy(shoulder).addScaledVector(direction, d).sub(elbow).normalize()
    rotate(arm.elbow, turn.setFromUnitVectors(from.subVectors(wrist, elbow).normalize(), to))
    return true
  }
  let guard = 0, tired = 0, slip = 0, posed = false
  const hit = { age: 9, side: 1, low: false, power: 0 }
  return {
    gloves,
    /** Where a glove aimed at this person lands. */
    spot(low, out) { (low ? spine : head)?.getWorldPosition(out); if (!head) out.copy(group.position).setY(low ? 1.2 : 1.6); if (!low) out.y += .07; return out },
    flinch(side, low, power) { Object.assign(hit, { age: 0, side, low, power }) },
    reset() { if (!posed) return; pose.restore(); if (pelvis) pelvis.position.copy(stood); posed = false },
    update(fighter, time, dt, { beat = 0, winded = false, second = false, high = false, contact = null } = {}) {
      group.updateMatrixWorld(true)
      group.getWorldQuaternion(facing)
      hit.age += dt
      const ease = rate => 1 - Math.exp(-rate * dt)
      guard += ((fighter.guarding ? 1 : 0) - guard) * ease(25)
      tired += ((winded ? 1 : 0) - tired) * ease(7)
      slip += ((fighter.slipUntil > time ? fighter.slipSide : 0) - slip) * ease(fighter.slipUntil > time ? 30 : 9)
      const attack = fighter.attack, kind = attack?.kind
      // Which hand: crosses, hooks and the big one come from the back.
      const lead = !attack ? -1 : kind === 'counter' || kind === 'big' || kind === 'hook' || (kind === 'quick' && second) ? 1 : 0
      const wide = kind === 'hook' ? 1 : kind === 'big' ? .55 : kind === 'body' ? .35 : 0
      const load = kind === 'big' ? 2.1 : kind === 'hook' ? 1.35 : 1
      const t = attack ? attack.elapsed - attack.impactAt : -1
      const rise = attack ? Math.min(.16, attack.impactAt) : .16
      let extension = t < 0 ? smoothstep(t, -rise, 0) : 1 - smoothstep(t, .03, .26)
      if (kind === 'feint') extension *= .38
      const wind = attack && t < 0 ? Math.min(1, attack.elapsed / .3) * (1 - extension) : 0
      const pulse = Math.sin(time * (winded ? 11 : 8.4) + beat)
      const shock = hit.power * Math.exp(-hit.age * 9), recoil = shock * Math.min(1, hit.age * 45)
      const low = kind === 'body'

      // Feet: a bladed, bent-kneed stance that gives way to the walk when moving.
      if (pelvis) {
        posed = true
        stood.copy(pelvis.position)
        const walking = smoothstep(fighter.speed, .3, 1.9)
        const plant = 1 - .9 * walking
        const crouch = (.085 + .035 * guard + .02 * pulse + .07 * Math.abs(slip) + (low ? .17 * (wind + extension) : 0) + .05 * tired + (hit.low ? .09 * recoil : 0)) * plant
        frame.origin.copy(group.position)
        frame.forward.set(0, 0, 1).applyQuaternion(facing)
        frame.right.set(1.75, 0, 0).applyQuaternion(facing)
        pelvis.getWorldPosition(point).addScaledVector(up, -crouch * hip)
          .addScaledVector(frame.forward, .15 * extension - .06 * wind * load - .1 * recoil + .03)
          .addScaledVector(frame.right, .1 * slip)
        pelvis.position.copy(pelvis.parent.worldToLocal(point))
        pose.update({
          arch: -.1 - .1 * guard - (low ? .3 * (wind * .5 + extension) : 0) - .24 * tired - (hit.low ? .5 : -.16) * recoil, nod: .06 + .12 * guard + .22 * tired,
          plant, grip: 0, hands: [[0, 0, 0], [0, 0, 0]],
          feet: [[.23 + .05 * extension, .02], [-.21, .02 + (lead === 1 ? .045 * extension : 0)]],
        }, frame)
      }
      bend(spine, .06 + .1 * extension - .05 * wind * load, (lead === 1 ? 1 : -1) * (lead < 0 ? 0 : .44 * extension - .24 * wind * load) - .2, .03 * pulse - .42 * slip)
      if (!hit.low) bend(head, -.55 * recoil, .75 * hit.side * recoil, .3 * hit.side * recoil)

      for (const [i, arm] of arms.entries()) {
        const side = i === 0 ? 1 : -1, active = lead === i
        const cover = Math.max(guard, high && !attack ? .85 : 0)
        const sweep = active ? wide * (.34 * wind + .24 * Math.sin(Math.PI * Math.min(1, extension))) : 0
        target.set(
          side * (.205 - .085 * cover - (active ? .13 * extension : 0) + sweep),
          1.36 + .025 * pulse + .15 * cover - .2 * tired + (active ? (low ? -.3 : .02 + .1 * wind * (load - 1)) : -.02 * side) - .05 * recoil,
          .33 + side * .05 + .02 * cover - .1 * recoil + (active ? .5 * extension - .13 * wind * load : 0),
        )
        group.localToWorld(target)
        // Follow the last of the punch onto the person it is meant for.
        if (active && contact && extension > 0 && kind !== 'feint') target.lerp(contact, extension * .82)
        const glove = gloves[i]
        if (solve(arm, target, side, active ? sweep * 1.6 : 0)) {
          arm.hand.getWorldPosition(glove.position)
          glove.quaternion.setFromUnitVectors(up, from.subVectors(glove.position, elbow).normalize())
        } else { glove.position.copy(target); glove.quaternion.copy(facing) }
      }
      return extension
    },
    status: arms.map(arm => Boolean(arm.upper && arm.elbow && arm.hand)),
  }
}

export async function createBoxing({ aspect = 1.6, mode = 'match', seed, rung = 0, champion = false, finish = () => {}, playSound = () => {}, feel = () => {} } = {}) {
  const spec = boxerAt(rung)
  const model = createBoxingMatch({ mode, seed, rung, ...(mode === 'match' ? { duration: spec.duration, target: spec.target } : {}) })
  const scene = new THREE.Scene()
  scene.fog = new THREE.Fog('#c98f7c', 14, 60)
  const camera = new THREE.PerspectiveCamera(40, aspect, .08, 90)
  const viewYaw = 1.08, viewCos = Math.cos(viewYaw), viewSin = Math.sin(viewYaw)
  const resources = new Set()
  const keep = item => { resources.add(item); return item }
  const mat = (color, extra = {}) => keep(new THREE.MeshStandardMaterial({ color, roughness: .87, ...extra }))
  const flat = (extra) => keep(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, ...extra }))
  const texture = (w, h, draw) => {
    const sheet = document.createElement('canvas'); sheet.width = w; sheet.height = h
    draw(sheet.getContext('2d'))
    const map = keep(new THREE.CanvasTexture(sheet)); map.colorSpace = THREE.SRGBColorSpace
    return map
  }
  const rnd = sceneryRng(90210)

  // --- The place: the last of the sun behind Manhattan, bulbs over the ring.
  scene.background = texture(8, 256, c => {
    const sky = c.createLinearGradient(0, 0, 0, 256)
    for (const [at, color] of [[0, '#27406e'], [.34, '#6d6c93'], [.56, '#d98f7e'], [.72, '#ffc28a'], [1, '#e79a74']]) sky.addColorStop(at, color)
    c.fillStyle = sky; c.fillRect(0, 0, 8, 256)
  })
  const skylineMap = texture(2048, 512, c => paintSkyline(c, rnd, { far: '#8c7088', mid: '#54506f', near: '#363a59', lit: .26 }))
  const plane = (w, h, material, x, y, z, yaw = 0, pitch = 0) => {
    const mesh = new THREE.Mesh(keep(new THREE.PlaneGeometry(w, h)), material)
    mesh.position.set(x, y, z); mesh.rotation.set(pitch, yaw, 0, 'YXZ'); scene.add(mesh)
    return mesh
  }
  plane(76, 15, flat({ map: skylineMap, fog: false }), -viewSin * 38, 5.6, -viewCos * 38, viewYaw)
  const river = plane(90, 90, flat({
    transparent: false, depthWrite: true, fog: false, map: texture(512, 512, c => {
      const g = c.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, '#d98c72'); g.addColorStop(1, '#4a5a7c')
      c.fillStyle = g; c.fillRect(0, 0, 512, 512)
      for (let i = 0; i < 900; i++) { c.fillStyle = rnd() < .5 ? '#ffd3a040' : '#2d3f6440'; c.fillRect(rnd() * 512, rnd() * 512, 8 + rnd() * 36, 1.4) }
    }),
  }), -viewSin * 22, -.6, -viewCos * 22, viewYaw, -Math.PI / 2)

  const cloth = texture(1024, 1024, c => {
    const g = c.createRadialGradient(512, 512, 60, 512, 512, 660)
    g.addColorStop(0, '#4d7ea3'); g.addColorStop(1, '#27445f')
    c.fillStyle = g; c.fillRect(0, 0, 1024, 1024)
    // Twenty years of the same footwork.
    for (let i = 0; i < 2600; i++) { const a = rnd() * 7, r = (rnd() + rnd()) * 230; c.fillStyle = rnd() < .5 ? '#d9e6ea14' : '#0c1a2a18'; c.fillRect(512 + Math.cos(a) * r, 512 + Math.sin(a) * r, 5 + rnd() * 26, 2 + rnd() * 4) }
    c.strokeStyle = '#c3d3d8'; c.lineWidth = 3; c.strokeRect(83, 83, 858, 858)
    c.strokeStyle = '#89a4b8'; c.lineWidth = 1.5; c.strokeRect(92, 92, 840, 840)
    c.translate(512, 512); c.rotate(-viewYaw)
    for (const r of [167, 158, 110]) { c.beginPath(); c.arc(0, 0, r, 0, 2 * Math.PI); c.stroke() }
    c.textAlign = 'center'; c.textBaseline = 'middle'
    c.fillStyle = '#b5cddb'; c.font = 'italic 900 101px Georgia'; c.fillText('W', 0, 7)
    c.font = 'bold 22px Arial'
    for (const [word, sign] of [['WATERFRONT', 1], ['BOXING CLUB', -1]]) for (let i = 0; i < word.length; i++) {
      c.save(); c.rotate((i - (word.length - 1) / 2) * .165 * sign); c.fillText(word[i], 0, -133 * sign); c.restore()
    }
    c.fillStyle = '#e9cf8d'
    for (const x of [-134, 134]) { c.beginPath(); c.arc(x, 0, 6, 0, 2 * Math.PI); c.fill() }
  })
  const canvas = mat('#ffffff', { map: cloth }), edge = mat('#20334b'), chalk = mat('#f4eace'), iron = mat('#2e4148'), wood = mat('#8d5a3a'), ground = mat('#6d5f55'), pad = mat('#7d2f35', { roughness: .5 })
  const box = (x, y, z, w, h, d, material) => {
    const mesh = new THREE.Mesh(keep(new THREE.BoxGeometry(w, h, d)), material)
    mesh.position.set(x, y, z); mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh)
    return mesh
  }
  box(0, -.15, 0, 17, .15, 17, ground); box(0, .035, 0, 7.4, .3, 7.4, edge); box(0, .195, 0, 6.8, .025, 6.8, canvas)
  const mineColor = champion ? '#e6b33c' : '#1264c9'
  const cornerPads = [mat(mineColor, { roughness: .44 }), mat(spec.glove, { roughness: .44 })]
  for (const x of [-3.35, 3.35]) for (const z of [-3.35, 3.35]) { box(x, .98, z, .16, 1.56, .16, iron); box(x, 1.13, z, .24, .82, .24, cornerPads[z > 0 ? 0 : 1]) }
  const ropeGeometry = keep(new THREE.CylinderGeometry(.026, .026, 6.7, 7)), nearRope = mat('#faefdf', { transparent: true, opacity: .16, depthWrite: false }), redRope = mat('#c8433f')
  for (const y of [.75, 1.15, 1.55]) for (const side of [-1, 1]) {
    const rope = side === 1 ? nearRope : y === 1.15 ? chalk : redRope
    const across = new THREE.Mesh(ropeGeometry, rope); across.position.set(0, y, side * 3.35); across.rotation.z = Math.PI / 2; scene.add(across)
    const along = new THREE.Mesh(ropeGeometry, rope); along.position.set(side * 3.35, y, 0); along.rotation.x = Math.PI / 2; scene.add(along)
  }
  // A heavy bag on its frame, a bench and the club's banner along the back rail.
  box(-5.9, 1.45, -4.4, .1, 3, .1, iron); box(-5.4, 2.93, -4.4, 1.1, .1, .1, iron)
  const bag = new THREE.Mesh(keep(new THREE.CapsuleGeometry(.23, .85, 4, 12)), pad); bag.position.set(-5, 1.75, -4.4); bag.castShadow = true; scene.add(bag)
  box(-5.7, .42, 1.6, .62, .1, 2.6, wood); for (const z of [.6, 2.6]) box(-5.7, .18, z, .45, .42, .1, iron)
  for (let i = -4; i <= 4; i++) { box(-7.6, .55, i * 1.9, .07, 1.25, .07, iron); box(i * 1.9, .55, -7.6, .07, 1.25, .07, iron) }
  for (const y of [.5, 1.15]) { box(-7.6, y, 0, .05, .05, 15.4, iron); box(0, y, -7.6, 15.4, .05, .05, iron) }
  const banner = texture(1024, 160, c => {
    c.fillStyle = '#7d2f35'; c.fillRect(0, 0, 1024, 160); c.strokeStyle = '#f0dcae'; c.lineWidth = 6; c.strokeRect(12, 12, 1000, 136)
    c.fillStyle = '#f7e8c4'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '900 66px Georgia'; c.fillText('WATERFRONT BOXING CLUB', 512, 70)
    c.font = 'bold 25px Arial'; c.fillText('TOUCH GLOVES  ·  KEEP IT LIGHT  ·  SINCE THE FERRY STOPPED', 512, 124)
  })
  plane(5.6, .88, mat('#ffffff', { map: banner }), -7.5, 1.02, -2.4, Math.PI / 2)
  // String lights: glow does the work of a dozen lamps in one draw.
  const bulbs = [], wire = []
  const strand = (a, b) => {
    const hang = at => [lerp(a[0], b[0], at), lerp(a[1], b[1], at) - Math.sin(Math.PI * at) * .75, lerp(a[2], b[2], at)]
    for (let i = 0; i < 12; i++) {
      wire.push(...hang(i / 12), ...hang((i + 1) / 12))
      if (i) { const [x, y, z] = hang(i / 12); bulbs.push(x, y - .08, z) }
    }
  }
  const masts = [[-4.6, 4.5, 4.6], [-4.6, 4.7, -4.6], [4.6, 4.5, -4.6]]
  for (const [x, y, z] of masts) box(x, y / 2, z, .09, y, .09, iron)
  strand(masts[0], masts[1]); strand(masts[1], masts[2]); strand(masts[0], masts[2])
  const bulbGeometry = keep(new THREE.BufferGeometry()); bulbGeometry.setAttribute('position', new THREE.Float32BufferAttribute(bulbs, 3))
  const halo = texture(64, 64, c => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fffbe8'); g.addColorStop(.16, '#ffe6a8'); g.addColorStop(.4, '#ffb25a55'); g.addColorStop(1, '#ff9a4000'); c.fillStyle = g; c.fillRect(0, 0, 64, 64) })
  scene.add(new THREE.Points(bulbGeometry, keep(new THREE.PointsMaterial({ map: halo, size: .62, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }))))
  const wireGeometry = keep(new THREE.BufferGeometry()); wireGeometry.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3))
  scene.add(new THREE.LineSegments(wireGeometry, keep(new THREE.LineBasicMaterial({ color: '#2a2b38' }))))

  scene.add(new THREE.HemisphereLight('#ffe3c4', '#4a5470', 1.75))
  const sun = new THREE.DirectionalLight('#ffb877', 2.6); sun.position.set(-9, 9, 2); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024)
  Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 30 }); sun.shadow.normalBias = .025; scene.add(sun)
  const fill = new THREE.DirectionalLight('#fff0d8', 1.35); fill.position.set(6, 6, 5); scene.add(fill)

  // --- Everybody: you, the partner, and the rest of the club at the ropes.
  const club = BOXERS.filter(entry => entry.id !== spec.id)
  const cleanup = list => { for (const result of list) if (result.status === 'fulfilled') result.value.dispose() }
  const [loaded, crowd] = await Promise.all([
    Promise.allSettled([createSportsActor({ id: 'player' }), createSportsActor({ id: spec.actor })]),
    Promise.allSettled(club.map(entry => createSportsActor({ id: entry.actor, detail: 'far' }))),
  ])
  if (loaded.some(r => r.status === 'rejected')) {
    cleanup(loaded); cleanup(crowd)
    for (const r of resources) r.dispose()
    scene.clear()
    throw new Error('The park sparring characters could not load.')
  }
  const people = loaded.map(r => r.value)
  for (const person of people) scene.add(person.group)
  const seats = [[-4.05, -1.6], [-4.1, -.2], [-4.02, 1.25], [-1.5, -4.1]]
  // An empty place at the ropes is fine; an empty ring is not.
  const watchers = crowd.flatMap((r, i) => r.status === 'fulfilled' ? [{ actor: r.value, x: seats[i][0], z: seats[i][1], beat: i * 1.7, name: club[i].id }] : [])
  for (const { actor } of watchers) scene.add(actor.group)
  let cheer = 0

  // Gloves get their own materials so they can glow without lighting the corner pads.
  const gloveMaterials = [mat(mineColor, { roughness: .4 }), mat(spec.glove, { roughness: .4 })]
  const boxers = people.map((person, i) => makeBoxer(person, scene, gloveMaterials[i], resources))
  const base = new THREE.Color(spec.glove), spent = base.clone().lerp(new THREE.Color('#5c5148'), .62)
  const windGlow = new THREE.Color('#ff6a00'), guardGlow = new THREE.Color('#3dff8a'), slipGlow = new THREE.Color('#38a8ff')
  const ringGeometry = keep(new THREE.RingGeometry(.43, .475, 36))
  const markers = [0, 1].map(() => { const mesh = new THREE.Mesh(ringGeometry, flat({ side: THREE.DoubleSide, opacity: .9 })); mesh.rotation.x = -Math.PI / 2; scene.add(mesh); return mesh })

  // --- Contact: a burst where the glove lands, and a number that floats off it.
  const burstMap = texture(128, 128, c => {
    c.translate(64, 64); c.fillStyle = '#ffffff'; c.beginPath()
    for (let i = 0; i < 20; i++) { const r = i % 2 ? 22 : 44 + (i * 37 % 19); c.lineTo(Math.cos(i * Math.PI / 10) * r, Math.sin(i * Math.PI / 10) * r) }
    c.fill()
  })
  const bursts = Array.from({ length: 4 }, () => {
    const sprite = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: burstMap, transparent: true, depthTest: false, depthWrite: false })))
    sprite.visible = false; sprite.renderOrder = 6; scene.add(sprite)
    return { sprite, age: 9, size: 1 }
  })
  const digits = new Map()
  const digit = points => {
    if (!digits.has(points)) digits.set(points, texture(128, 96, c => { c.font = '900 72px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 12; c.lineJoin = 'round'; c.strokeStyle = '#102036'; c.strokeText('+' + points, 64, 50); c.fillStyle = '#fff'; c.fillText('+' + points, 64, 50) }))
    return digits.get(points)
  }
  const tallies = Array.from({ length: 3 }, () => {
    const sprite = new THREE.Sprite(keep(new THREE.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false })))
    sprite.visible = false; sprite.renderOrder = 7; scene.add(sprite)
    return { sprite, age: 9 }
  })
  let nextBurst = 0, nextTally = 0
  function burst(at, color, size) {
    const item = bursts[nextBurst++ % bursts.length]
    item.age = 0; item.size = size; item.sprite.position.copy(at); item.sprite.material.color.set(color); item.sprite.material.rotation = rnd() * 6
  }
  function tally(at, points, color) {
    const item = tallies[nextTally++ % tallies.length]
    item.age = 0; item.sprite.material.map = digit(points); item.sprite.material.needsUpdate = true
    item.sprite.position.copy(at); item.sprite.position.y += .22; item.sprite.material.color.set(color)
  }

  // --- The camera follows the pair without orbiting: camera-relative controls never turn.
  const focus = v().set(0, 1.18, 0), kick = { age: 9, power: 0, side: 1 }
  let range = 0, push = 0
  const track = dt => {
    const { player: p, opponent: o } = model
    const blend = dt === 0 ? 1 : 1 - Math.exp(-6 * dt)
    focus.x += ((p.x + o.x) / 2 - focus.x) * blend
    focus.z += ((p.z + o.z) / 2 - focus.z) * blend
    const dx = p.x - o.x, dz = p.z - o.z
    const spread = Math.abs(viewCos * dx - viewSin * dz), depth = Math.abs(viewSin * dx + viewCos * dz)
    const size = Math.max(3.55 + .44 * depth, (spread + 1.5) * 1.42 / camera.aspect + .44 * depth)
    range += (size - range) * (size > range ? Math.min(1, blend * 2.5) || 1 : blend)
    if (dt === 0) range = size
    const still = cam.reducedMotion
    push += ((!still && p.chain.length ? .1 : 0) - push) * blend
    kick.age += dt
    const jolt = still ? 0 : kick.power * Math.exp(-kick.age * 13) * Math.cos(kick.age * 62)
    const near = range * (1 - push) - Math.abs(jolt) * .5
    camera.position.set(focus.x + viewSin * near + viewCos * jolt * kick.side, focus.y + near * .27 + jolt * .3, focus.z + viewCos * near - viewSin * jolt * kick.side)
    camera.lookAt(focus.x, focus.y - .1, focus.z)
    camera.rotation.z += jolt * .12 * kick.side
  }
  const jolt = (side, power) => { kick.age = 0; kick.side = side; kick.power = power }
  const frameCamera = value => { camera.aspect = Math.max(.3, value); camera.updateProjectionMatrix(); track(0) }
  frameCamera(aspect)

  // --- Words. The host paints these over the ring.
  let toast = null, flash = null
  const spot = v()
  function react(cue) {
    const { events } = model
    const combo = events.find(e => e.type === 'combo')
    for (const e of events) {
      if (e.type === 'bell') playSound('sports-bell')
      else if (e.type === 'telegraph') playSound(e.kind === 'big' ? { id: 'ui-blip', rate: .62 } : e.kind === 'hook' ? { id: 'ui-blip', rate: .82 } : 'ui-blip')
      else if (e.type === 'swing' || e.type === 'slip') playSound('boxing-whoosh')
      else if (e.type === 'touch') {
        const mine = e.who === 'player', low = e.kind === 'body', heavy = e.kind === 'counter' || e.kind === 'big' || e.kind === 'hook'
        const power = mine ? .55 + .2 * (e.chain || 1) + (heavy ? .25 : 0) : heavy ? 1.15 : .8
        const side = e.kind === 'counter' || e.kind === 'big' ? 1 : -1
        boxers[mine ? 1 : 0].flinch(side, low, power)
        boxers[mine ? 1 : 0].spot(low, spot)
        burst(spot, mine ? (e.points > 1 ? '#fff2a8' : '#ffffff') : '#ff9a5a', .34 + .26 * power)
        tally(spot, e.points, mine ? '#ffe98a' : '#ffb184')
        jolt(mine ? 1 : -1, .035 + .055 * power)
        playSound({ id: low ? 'boxing-body' : heavy ? 'boxing-cross' : 'boxing-touch', gain: .8 + .3 * power, rate: 1 + .06 * (e.chain || 0) })
        feel(mine ? 14 : 34)
        flash = mine ? null : { text: e.broke ? 'THROUGH THE GUARD' : e.caught ? 'CAUGHT MID-SWING' : null, tone: 'bad', until: model.time + .8 }
      } else if (e.type === 'guard') {
        playSound({ id: 'boxing-guard', rate: e.timed ? 1.5 : 1, bright: e.timed ? 1.8 : 1, gain: e.timed ? 1.3 : 1 })
        if (e.who === 'opponent') { boxers[1].spot(false, spot); burst(spot, '#c9d3dc', .26); flash = { text: 'COVERED', tone: 'plain', until: model.time + .5 } }
        else { boxers[0].spot(false, spot); burst(spot, e.timed ? '#7dffb4' : '#c9d3dc', e.timed ? .5 : .26); jolt(-1, .03); if (!cue.counter) flash = { text: 'BLOCKED', tone: 'plain', until: model.time + .5 }; if (e.timed) feel(10) }
      } else if (e.type === 'evade') flash = { text: e.slip ? 'SLIPPED IT' : 'GOOD FEET', tone: 'good', until: model.time + .45 }
      else if (e.type === 'miss') flash = { text: 'OUT OF REACH', tone: 'plain', until: model.time + .5 }
      else if (e.type === 'feint' && e.bit) flash = { text: 'THAT WAS A FAKE', tone: 'bad', until: model.time + .8 }
      else if (e.type === 'tired') flash = { text: `${spec.name.toUpperCase()} NEEDS AIR`, tone: 'good', until: model.time + 1 }
    }
    if (combo) {
      toast = { text: combo.name, small: (combo.first ? 'New combination · ' : '') + '+' + combo.bonus + ' bonus', until: model.time + 1.35 }
      cheer = 1.25
      playSound('boxing-combo'); playSound({ id: 'crowd-cheer', gain: .35 + .12 * combo.bonus })
    }
    if (model.phase === 'done') { cheer = 3; playSound({ id: 'crowd-cheer', gain: .8 }) }
  }

  const contact = v(), glowColor = new THREE.Color()
  let playerFlash = 0
  function glow(cue, dt) {
    const o = model.opponent, attack = o.attack && !o.attack.resolved ? o.attack : null, theirs = gloveMaterials[1], mine = gloveMaterials[0]
    theirs.color.copy(cue.counter && !attack ? spent : base)
    theirs.emissiveIntensity = 0
    if (attack) {
      const build = Math.min(1, attack.elapsed / attack.impactAt)
      theirs.emissive.copy(cue.guardNow ? guardGlow : cue.slipNow ? slipGlow : windGlow)
      // A fake never lights all the way: that is how you know.
      theirs.emissiveIntensity = cue.guardNow || cue.slipNow ? 1.1 : (.15 + .85 * build) * (attack.kind === 'feint' ? .25 : 1)
    }
    for (const e of model.events) {
      if (e.type === 'guard' && e.timed) { playerFlash = .35; glowColor.set('#3dff8a') } else if (e.type === 'evade') { playerFlash = .35; glowColor.set('#8fd8ff') } else if (e.type === 'combo') { playerFlash = .5; glowColor.set('#fff0a0') }
    }
    playerFlash = Math.max(0, playerFlash - dt)
    mine.emissive.copy(glowColor); mine.emissiveIntensity = playerFlash / .35
  }
  const pose = dt => {
    const cue = boxingCue(model)
    react(cue); glow(cue, dt)
    const fighters = [model.player, model.opponent]
    for (const [i, fighter] of fighters.entries()) {
      if (dt === 0) people[i].group.rotation.y = fighter.yaw
      boxers[i].reset()
      people[i].update(dt, { x: fighter.x, y: FLOOR, z: fighter.z, yaw: fighter.yaw, speed: fighter.speed, state: fighter.speed > .15 ? 'walk' : 'idle' })
    }
    for (const [i, fighter] of fighters.entries()) {
      const aimed = fighter.attack ? boxers[1 - i].spot(fighter.attack.kind === 'body', contact) : null
      if (aimed) { spot.copy(people[i].group.position).setY(aimed.y); aimed.lerp(spot, .13) }
      boxers[i].update(fighter, model.time, dt, {
        beat: i * Math.PI, second: model.turn % 2 === 1, contact: aimed,
        winded: i ? cue.counter && !!model.boxer.speed && model.boxer.id === 'imani' : fighter.stamina < 14, high: i === 1 && fighter.guarding,
      })
      const telegraph = i === 1 && fighter.attack && !fighter.attack.resolved
      markers[i].position.set(fighter.x, FLOOR + .008 + i * .001, fighter.z)
      markers[i].material.color.set(telegraph ? (cue.guardNow ? '#76ffac' : cue.slipNow ? '#62c0ff' : '#ff942e') : fighter.guarding ? '#e7f2ff' : i === 0 ? (cue.counter ? '#76ffac' : '#7bc4ff') : '#ffc267')
      markers[i].scale.setScalar(telegraph ? 1 + .75 * cue.wind / fighter.attack.impactAt : 1)
    }
    for (const item of bursts) { item.age += dt; const t = item.age / .2; item.sprite.visible = t < 1; if (t < 1) { item.sprite.scale.setScalar(item.size * (.7 + t * 1.5)); item.sprite.material.opacity = 1 - t * t } }
    for (const item of tallies) { item.age += dt; const t = item.age / .75; item.sprite.visible = t < 1; if (t < 1) { item.sprite.position.y += dt * .55; item.sprite.scale.set(.46, .345, 1).multiplyScalar(t < .12 ? .6 + t * 4.4 : 1.1); item.sprite.material.opacity = 1 - Math.max(0, t - .55) / .45 } }
    cheer = Math.max(0, cheer - dt)
    for (const watcher of watchers) {
      const { actor, x, z, beat } = watcher
      const hop = cheer > 0 && !cam.reducedMotion ? Math.abs(Math.sin(model.time * 9 + beat)) * .13 * Math.min(1, cheer) : 0
      actor.update(dt, { x, y: -.07 + hop, z, yaw: Math.atan2(focus.x - x, focus.z - z), state: 'talk' })
    }
    bag.rotation.z = cam.reducedMotion ? 0 : Math.sin(model.time * 1.3) * .03
    river.material.map.offset.x = cam.reducedMotion ? 0 : model.time * .004
  }
  pose(0)

  // Jules and the next two let you count along. After that you read the gloves.
  function strip() {
    const { pattern, scholar } = spec, habit = boxingHabit(model)
    if (model.phase !== 'round' || scholar || pattern.length > 6) return null
    const fakes = pattern.some(([kind]) => kind === 'feint')
    return pattern.map(([kind], i) => ({ label: fakes ? '?' : WORDS[kind], on: i === habit.step, hot: PUNCHES[kind].opening > 0 }))
  }
  function cueCard() {
    const cue = boxingCue(model), p = model.player, watch = mode === 'watch', live = model.opponent.attack
    if (model.phase === 'ready') return { text: spec.name.toUpperCase(), small: spec.habit, tone: 'plain' }
    if (cue.slipNow) return { text: watch ? 'SLIP' : 'SLIP NOW', tone: 'slip', fill: cue.wind / .44 }
    if (cue.guardNow) return { text: p.stamina < 12 ? 'MOVE AWAY' : p.guarding ? 'HOLD IT' : watch ? 'TIMED GUARD' : 'GUARD NOW', tone: 'good', fill: cue.wind / .34 }
    if (cue.flow && cue.counter !== undefined && p.chain) return { text: 'NOW', tone: 'gold', fill: (p.chainUntil - model.time) / .36 }
    if (flash?.text && flash.until > model.time) return { text: flash.text, tone: flash.tone }
    if (cue.wind < Infinity) return { text: strip()?.[0]?.label === '?' || spec.scholar ? 'READ THE GLOVES' : WORDS[live.kind] + (live.kind === 'body' ? ', LOW' : ' COMING'), tone: 'warn' }
    if (cue.counter && p.stamina >= 9) return { text: cue.close ? 'YOUR TURN' : 'STEP IN', tone: 'good', fill: Math.min(1, (p.openUntil - model.time) / 1.2) }
    return null
  }
  let finished = false, disposed = false
  return {
    scene, camera,
    update(dt, input = {}) {
      if (finished || disposed || !Number.isFinite(dt) || dt <= 0) return
      const movement = input.move || { x: 0, z: 0 }
      const mx = Number.isFinite(movement.x) ? movement.x : 0, mz = Number.isFinite(movement.z) ? movement.z : 0
      const directed = { ...input, move: { x: mx * viewCos + mz * viewSin, z: -mx * viewSin + mz * viewCos } }
      stepBoxing(model, dt, mode === 'watch' ? boxingWatchInput(model) : directed)
      track(dt); pose(dt)
      const { lines } = spec, said = model.winner === 'draw' ? lines.draw : model.winner === 'player' ? lines.won : lines.lost
      const message = `${spec.name}: “${said}”`
      if (model.phase === 'done') {
        finished = true
        finish({ completed: true, won: model.winner === 'player', scoreFor: model.score.player, scoreAgainst: model.score.opponent, bestMetric: model.defenses + model.counters, message, rung, combos: [...model.combos] })
      }
    },
    /** Keeps the club moving behind the result. */
    idle(dt) { if (finished && !disposed) { model.events = []; model.time += dt; track(dt); pose(dt) } },
    hud() {
      const { player: p, score } = model
      return {
        title: `BOXING · ${mode === 'practice' ? 'PRACTICE' : mode === 'watch' ? 'WATCHING' : 'FIRST TO ' + model.target}`,
        bestMetric: model.defenses + model.counters,
        score: `YOU ${score.player} — ${score.opponent} ${spec.name.toUpperCase()}`,
        status: boxingAdvice(model),
        instruction: 'Move with WASD or the stick. Guard, slip or step away to open them up, then put punches together.',
        keys: [['WASD', 'move · push sideways to slip'], ['E', 'guard'], ['Space / J', 'jab'], ['F / K', 'body'], ['Q / L', 'cross']],
        primaryLabel: 'JAB', secondaryLabel: 'CROSS', specialLabel: 'BODY', guardLabel: 'GUARD',
        board: {
          left: { name: 'YOU', score: score.player, color: mineColor, bar: Math.round(p.stamina), low: p.stamina < 26 },
          right: { name: spec.name.toUpperCase(), score: score.opponent, color: spec.glove },
          clock: mode === 'practice' ? '∞' : String(Math.ceil(model.timeLeft)),
        },
        strip: strip(), cue: cueCard(), toast: toast && toast.until > model.time ? { text: toast.text, small: toast.small } : null,
      }
    },
    snapshot() { return structuredClone({ ...model, mode, watchers: watchers.map(w => w.name), inputBasis: { right: { x: viewCos, z: -viewSin }, forward: { x: -viewSin, z: -viewCos } }, riggedGloves: boxers.map(b => b.status), advice: boxingAdvice(model) }) },
    resize(value) { frameCamera(value) },
    dispose() {
      if (disposed) return
      disposed = true
      for (const person of people) person.dispose()
      for (const { actor } of watchers) actor.dispose()
      for (const resource of resources) resource.dispose()
      sun.shadow.map?.dispose(); sun.shadow.mapPass?.dispose(); scene.clear()
    },
  }
}
