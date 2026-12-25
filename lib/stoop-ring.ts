import * as THREE from "three"
import { STOOP_MOVES, moveReach, windup, type StoopAttack, type StoopFighter, type StoopState } from "./stoop-fighter-engine"
import { createStoopModel } from "./stoop-model"
import { createStoopVenue } from "./stoop-venue"

const { clamp, lerp, smoothstep } = THREE.MathUtils
const vec = (x=0,y=0,z=0) => new THREE.Vector3(x,y,z)
const down = vec(0,-1,0)
const units = 75
type Model = ReturnType<typeof createStoopModel>

// Anchor a sleeve or trouser leg to the joint above it. Each rigid piece
// has a unit length, so cuffs follow the wrist and ankle through rotations.
function bone(group: THREE.Group, a: THREE.Vector3, b: THREE.Vector3) {
  group.position.copy(a)
  const axis = b.clone().sub(a)
  group.scale.y = axis.length()
  group.quaternion.setFromUnitVectors(down, axis.normalize())
}

function reach(limb: {upper: THREE.Group; lower: THREE.Group},
  a: THREE.Vector3, b: THREE.Vector3, pole: THREE.Vector3, length: number) {
  const axis = b.clone().sub(a)
  const d = axis.length()
  axis.normalize()
  const height = Math.sqrt(Math.max(.0009,length*length - d*d*.25))
  // Project the knee or elbow direction onto the bend plane.
  pole.addScaledVector(axis,-pole.dot(axis)).normalize()
  const joint = a.clone().lerp(b,.5).addScaledVector(pole,height)
  bone(limb.upper,a,joint)
  bone(limb.lower,joint,b)
}

function stance(model: Model, f: StoopFighter, opponent: StoopFighter, frame: number, style: number, perk: number, select: boolean) {
  const { root, body, head } = model
  const { action, actionFrame: t, height, facing } = f
  const attack = STOOP_MOVES[action as StoopAttack]
  const kick = action === "kick" || action === "sweep" || action === "airKick"
  const jab = action === "jab" || action === "airPunch" || action === "low"
  const guard = action === "guard" || action === "block"
  const sweep = action === "sweep"
  const low = action === "low"
  const hurt = action === "hurt" ? Math.sin(Math.PI*Math.min(.95,(t+4)/20)) : 0
  const fall = action === "down" ? smoothstep(t+1,0,11) * (f.hp ? 1-smoothstep(t,21,32) : 1) : 0
  const breath = Math.sin(frame * (.114+style*.005) + style*2)
  // At the minimum gap the engine shares movement between fighters. Two
  // equally matched advances (or a corner) should leave both shoes set.
  let pace = action === "walk" && f.x > 40 && f.x < 600 ? f.vx : 0
  if (pace && Math.abs(opponent.x-f.x) <= 56 && opponent.height < 84) {
    pace = opponent.x === 40 || opponent.x === 600 ? 0 : (pace+opponent.vx)*.5
  }
  const walking = pace !== 0
  // Start in mid-stride, probing with the lead foot or retreating with
  // the back one. Kit covers the same distance in fewer frames.
  const beat = perk === 5 ? 6 : 7.5
  const phase = (t/beat + .5) % 2
  const step = phase % 1
  const opening = phase < 1 ? 1 : -1
  const travel = Math.sign(pace*facing)
  const swing = travel*opening
  const lift = walking ? Math.sin(Math.PI*step) : 0
  const transfer = walking ? smoothstep(step,0,1) : 0
  const slip = f.depth / 48
  const dash = action === "backdash" ? 1-smoothstep(t,6,21) : 0
  const recoil = action === "wall" ? (.5+.5*smoothstep(t,0,4))*(1-smoothstep(t,4,14)) : 0
  const slump = action === "wall" ? smoothstep(t,5,14)*(1-smoothstep(t,15,31)) : 0
  const air = smoothstep(height,0,48)
  const crouch = f.crouching ? 1 : 0
  // Chamber, contact and recovery all read the same frame data as the hit test.
  const start = attack ? windup(perk,action as StoopAttack) : 0
  const extend = attack ? smoothstep(t,0,start) *
    (1-smoothstep(t,start+attack.active,attack.duration)) : 0
  const chamber = Math.sin(extend*Math.PI)
  const punching = jab ? extend : 0
  const kicking = kick ? extend : 0
  const wind = action === "block" ? (1 - t/f.duration)*.065 : 0
  const gap = Math.abs(opponent.x-f.x)/units
  const target = attack ? Math.min(moveReach(perk,action as StoopAttack)/units, gap + (f.contact ? .015 : .14)) : 0
  const track = attack && (sweep || attack.level === "overhead")
    ? clamp((opponent.depth-f.depth)/units*facing,-.52,.52) : 0
  // The long kick gets its reach from the supporting leg and hip, rather
  // than stretching the striking leg alone.
  const drive = kick ? Math.max(0,target-1.26)*.8*kicking : Math.max(0,target-1)*.44*punching
  root.position.set((f.x-320)/units,height/units,f.depth/units)
  root.rotation.y = facing === 1 ? 0 : Math.PI

  const hip = vec(.035*breath + .09*punching + .16*kicking - .16*fall,
    .865 + .022*breath - .39*crouch + .06*kicking,0)
  if (walking) {
    // Stay low at full extension and shift weight over the planted leg.
    hip.x = -.01 + .025*travel*lift
    hip.y = .771 + .009*breath - .092*opening*(transfer-.5)
    hip.z -= .041*swing*lift
  }
  hip.x += drive - .09*dash - .08*recoil + .04*slump
  hip.y -= .105*slip + .115*dash + .17*slump
  // Lower the pelvis before rotating the spine onto the mat.
  hip.y = lerp(hip.y,.181,fall)
  const roll = -.105 - .23*punching + (sweep ? .66 : .42)*kicking + .4*hurt + wind
  const lean = roll + .42*recoil - .39*slump - .175*dash - .13*slip
  body.position.copy(hip)
  body.rotation.set(.18*slip*facing, -.43 + .96*punching - .3*kicking - .05*breath + .37*slip*facing, lerp(lean,1.49,fall), "ZYX")
  const onBody = (x: number,y: number,z: number) => vec(x,y,z).applyQuaternion(body.quaternion).add(hip)
  head.position.copy(onBody(.02,.58,0))
  // Tuck the chin so the ponytail and long waves clear the mat.
  if (style === 1 || style === 10) head.position.y += .105*fall
  head.rotation.set(.09*slip*facing,-.08+.04*breath+.47*slip*facing,
    lerp(-.11-.1*punching+.38*hurt+.58*recoil-.44*slump,1.44,fall),"ZYX")
  for (let i=0;i<2;i++) {
    const side = i === 0 ? 1 : -1
    const leg = model.legs[i]
    const thigh = hip.clone().add(vec(0,0,side*.105).applyQuaternion(body.quaternion))
    const stride = side>0 ? .32 : -.34
    const foot = vec(stride+side*.07*crouch,.085+air*(side>0?.43:.18),side*.164)
    foot.x += air*(side>0?.06:-.16) + drive*.78 + side*.055*slump
    if (walking) {
      // Cancel root motion exactly under the planted shoe. Its partner
      // covers both steps in one low arc, easing to rest at contact.
      const distance = Math.abs(pace)*beat/units
      const offset = side === swing ? 2*transfer-step : step
      foot.x += side*(.04 + opening*distance*(offset-.5))
      if (side === swing) foot.y += .068*lift
    }
    // The outside foot initiates the lateral step, then the inside foot
    // catches up. Reverse the order to return to the sparring line.
    if (action === "sidestep") {
      const outside = side === facing
      const out = smoothstep(t,outside ? 0 : 2,outside ? 5 : 9)
      const back = smoothstep(t,outside ? 14 : 11,outside ? 21 : 18)
      foot.z += ((out-back)*48-f.depth)/units*facing
      foot.y += .067*Math.sin(Math.PI*(out-back))
      foot.x += .05*side*slip
    }
    if (action === "backdash") {
      const shuffle = smoothstep(t,i ? 0 : 3,i ? 8 : 12)
      foot.x += dash * (i ? -.15 : .21) * (1-shuffle)
      foot.y += .092*Math.sin(Math.PI*shuffle)
    }
    if (i === 0 && kick) {
      const y = sweep ? .18 : action === "airKick" ? .45 : 1.24
      foot.lerp(vec(Math.max(.54,target-.29),y,.02+track),kicking)
      foot.y += chamber*.42
      foot.x -= chamber*.15
    }
    if (i === 1 && kick) foot.x += .19*kicking
    foot.lerp(vec(.48+side*.16,.09+Math.max(side,0)*.05,side*.13),fall)
    // Fold the knees as the hips turn over, then let the heels come down.
    const tuck = fall*smoothstep(height,0,18)
    foot.y += (i ? .31 : .49)*tuck
    foot.x -= .14*tuck
    const pole = vec(1,.08,.27*side)
    if (kick && i === 0) pole.lerp(vec(.1,1,side*.26),kicking)
    pole.lerp(vec(0,1,side*.25),fall)
    reach(leg,thigh,foot,pole,.454)
    leg.shoe.position.copy(foot)
    leg.shoe.rotation.set(0, i ? .58+.55*kicking : -.12, (i ? -.24*air : .9*kicking)+.76*tuck, "ZYX")

    const arm = model.arms[i]
    const shoulder = onBody(0,.5,side*.19)
    const high = guard ? .19 : style === 4 ? .095 : .045
    const hand = shoulder.clone().add(vec((i ? .275 : .32)+(guard ? -.045 : .03*breath),
      high + side*.04 + .03*breath,-side*.04))
    if (guard) hand.x = head.position.x + (i ? .25 : .16)
    if (select) {
      // Relax the near glove across the chest so the player sees the face.
      hand.y = shoulder.y - (side === facing ? .23 : .11) + .024*breath
      hand.z += side*.055
    }
    if (walking) {
      hand.x += i ? -.07 : .045*swing*lift
      hand.y += i ? .135 : .065
    }
    if (i === 0 && jab) {
      hand.lerp(vec(Math.max(.43,target-.15),low?.56:action==="airPunch"?.74:1.3,.012+track),punching)
    }
    if (i === 0 && kick) hand.lerp(shoulder.clone().add(vec(-.4,-.4,.08)),kicking)
    hand.x -= .09*slip + .06*dash + .19*recoil
    hand.y += .105*slip + .075*dash - hurt*.33 - wind - .34*recoil - .42*slump
    hand.z += side*(.21*recoil+.08*slump)
    hand.lerp(hip.clone().add(vec(-.34,.14,side*.31)),fall)
    const elbow = vec(-.3,-1,side*.4)
    elbow.lerp(vec(-.24,.1,side),fall)
    if (i===0 && kick) elbow.lerp(vec(-1,.1,side*.28),kicking)
    reach(arm,shoulder,hand,elbow,.312)
    arm.fist.position.copy(hand)
    arm.fist.rotation.set(side*.2,side*.28,.53-.58*punching)
  }
}

// Several soft bands underneath each fighter ground jumps and moving feet.
// No shadow-map pass or readback on the phone.
function contactShadow() {
  const group = new THREE.Group()
  const geo = new THREE.CircleGeometry(1,28)
  geo.rotateX(-Math.PI/2)
  for (let i=0;i<4;i++) {
    const blob = new THREE.Mesh(geo,new THREE.MeshBasicMaterial({
      color:0x160e28, transparent:true, depthWrite:false, opacity:.15,
    }))
    blob.scale.set(.69-i*.087,1,.26-i*.04)
    blob.position.y = .008+i*.0005
    group.add(blob)
  }
  return group
}

function impactDepth(s: StoopState, x: number) {
  const { player:a, cpu:b } = s
  return (Math.abs(x-a.x) < Math.abs(x-b.x) ? a.depth : b.depth)/units
}

export function createRing(stage: number, pick = 0, rival = stage+1) {
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(36,16/9,.05,150)
  const venue = createStoopVenue(stage,scene)
  scene.add(venue)
  const models = [createStoopModel(pick),createStoopModel(rival)]
  models[0].root.name = "player"
  models[1].root.name = "rival"
  const shadows = [contactShadow(),contactShadow()]
  const key = new THREE.DirectionalLight(stage===3?0xffdfda:0xffe4bc,2.35)
  key.position.set(-3,6,4)
  const rim = new THREE.DirectionalLight([0xff9f61,0xbdefff,0xff778c,0x8baaff][stage],3.25)
  rim.position.set(1,3,-4)
  const flash = new THREE.PointLight(0xffd55a,0,1.8)
  scene.add(new THREE.HemisphereLight(0xfffaff,0xefaaa1,1.5),key,rim,flash)
  for(let i=0;i<2;i++) scene.add(shadows[i],models[i].root)

  function pose(s: StoopState, select = false) {
    const { player:a, cpu:b } = s
    stance(models[0],a,b,s.frame,pick,s.pick,select)
    stance(models[1],b,a,s.frame,rival,0,select)
    if (select) {
      // A close face-off for selection only. Stance resets both transforms
      // from the simulation as soon as the first round starts.
      models[0].root.position.x = -.8
      models[1].root.position.x = .8
      models[0].root.rotation.y -= .86
      models[1].root.rotation.y += .86
    }
    for(let i=0;i<2;i++) {
      const pos = models[i].root.position
      const fighter = i ? b : a
      const prone = fighter.action === "down" ? smoothstep(fighter.actionFrame,0,11)*(1-smoothstep(fighter.actionFrame,21,32)) : 0
      shadows[i].position.set(pos.x-.21*prone*fighter.facing,0,pos.z)
      const size = 1-.26*pos.y
      shadows[i].scale.set(size*(1+.52*prone),1,size*(1+.18*prone))
    }
    // Frame both players, even when one crosses over the other. A gentle
    // oblique view reveals the leading foot without hiding a low attack.
    // Follow a live jump up. Once a fighter rolls onto their back, track
    // the landing instead of zooming out for their raised feet.
    const finish = s.winner && (!a.hp || !b.hp) ? smoothstep(s.phaseFrame,4,35) : 0
    // The fallen head extends farther than a standing fighter's guard.
    const follow = finish*(a.hp ? a.facing : b.hp ? b.facing : 0)
    const center = (a.x+b.x-640)/(2*units) + .17*follow
    const air = Math.max(0, a.height/units-(a.hp ? 0 : finish), b.height/units-(b.hp ? 0 : finish))
    const depth = Math.max(a.depth,b.depth)/units
    const radius = Math.max(4.22+air*1.84-.32*finish, (Math.abs(a.x-b.x)/units+2.33)*.934) + depth*.65
    const orbit = .115*Math.sin(s.frame/270+stage) - .06 + .23*follow
    if (select) {
      camera.position.set(0,1.29,2.48)
      camera.lookAt(0,1.29,0)
    } else {
      camera.position.set(center+orbit*radius,1.13+air*.55-.47*finish,radius)
      camera.lookAt(center,1.03+air*.5-.08*finish,depth*.5)
    }
    if (s.impact) {
      const {x,y,age,blocked} = s.impact
      flash.position.set((x-320)/units,(300-y)/units,.4+impactDepth(s,x))
      flash.color.setHex(blocked ? 0x75f9ff : 0xffc454)
      flash.intensity = Math.max(0,1-age/7)*1.25
    } else flash.intensity = 0
    camera.updateMatrixWorld()
    scene.updateMatrixWorld()
  }

  function dispose() {
    const geometries = new Set<THREE.BufferGeometry>()
    const materials = new Set<THREE.Material>()
    scene.traverse(obj => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Line) {
        geometries.add(obj.geometry)
        if (Array.isArray(obj.material)) obj.material.forEach(m=>materials.add(m))
        else materials.add(obj.material)
        if (obj instanceof THREE.InstancedMesh) obj.dispose()
      }
    })
    geometries.forEach(g=>g.dispose())
    materials.forEach(m=>{
      if ("map" in m && m.map instanceof THREE.Texture) m.map.dispose()
      m.dispose()
    })
    if (scene.background instanceof THREE.Texture) scene.background.dispose()
  }
  return {scene,camera,pose,dispose}
}

export function createRingView(surface: HTMLCanvasElement) {
  const context = surface.getContext("webgl2", { antialias:true, alpha:false, powerPreference:"low-power" })
  if (!context) return null
  const renderer = new THREE.WebGLRenderer({ canvas:surface, context })
  let arena: ReturnType<typeof createRing> | undefined
  let stage = -1, pick = -1, rival = -1
  return {
    paint(s: StoopState, select = false) {
      if (!arena || stage !== s.stage || pick !== s.pick || rival !== s.rival) {
        arena?.dispose()
        stage = s.stage
        pick = s.pick
        rival = s.rival
        arena = createRing(stage,pick,rival)
      }
      arena.pose(s, select)
      renderer.render(arena.scene,arena.camera)
      if (!s.impact) return null
      const point = vec((s.impact.x-320)/units,(300-s.impact.y)/units,.15+impactDepth(s,s.impact.x)).project(arena.camera)
      return { x:320*(1+point.x), y:180*(1-point.y) }
    },
    dispose() {
      arena?.dispose()
      renderer.dispose()
    },
  }
}
