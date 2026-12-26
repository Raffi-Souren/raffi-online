import * as THREE from "three"
import type { StoopFighter, StoopState } from "./stoop-fighter-engine"
import { createStoopModel, disposeStoopSheets, fetchStoopFile, readStoopSheets, stoopFile, type StoopModel, type StoopSheets } from "./stoop-fighter-model"
import { canUnzip, type StoopFile } from "./stoop-fighter-file"
import { strike, UNITS as units } from "./stoop-pose"
import { COURT_SHEET, COURT_STAMPS, COURT_ZOOM, printCourt, stampCourt } from "./stoop-ball-art"
import { createStoopVenue } from "./stoop-venue"

const { clamp, smoothstep } = THREE.MathUtils
const vec = (x=0,y=0,z=0) => new THREE.Vector3(x,y,z)

// The scenery is painted, but the fighters are lit: each venue has its own
// key light, two rims from behind and a small room of colours to reflect.
const weather = [
  { key:0xffe0b4, power:3.1, rim:0xff8a3c, back:0x7a6cff, sky:[0x6a5a9c,0xffa873,0x5a3547], glow:0xffc27a, exposure:1.02 },
  { key:0xfff4dc, power:3.4, rim:0xffffff, back:0x58c8ff, sky:[0x4d94cc,0xffe9c4,0x3f5f6e], glow:0xfff2d2, exposure:.96 },
  { key:0xffd9c2, power:2.8, rim:0xff5f7e, back:0x6f7dff, sky:[0x443a86,0xff8b72,0x3a2546], glow:0xffb866, exposure:1.05 },
  { key:0xf4dcff, power:2.7, rim:0xffa250, back:0x4f8cff, sky:[0x1b2358,0x8b6196,0x1b1a36], glow:0xffd391, exposure:1.12 },
]

/** What polished leather, gold and visors see: sky, street and studio lamps. */
function reflections(stage: number) {
  const w = weather[stage], room = new THREE.Scene()
  const dome = new THREE.SphereGeometry(20,24,16)
  const [top,mid,low] = w.sky.map(x=>new THREE.Color(x)), at = dome.attributes.position
  const tints = new Float32Array(at.count*3), c = new THREE.Color()
  for (let i=0;i<at.count;i++) {
    const h = at.getY(i)/20
    c.copy(mid).lerp(h>0?top:low,smoothstep(Math.abs(h),.04,.62)).multiplyScalar(h>0?.62:.4).toArray(tints,i*3)
  }
  dome.setAttribute("color",new THREE.BufferAttribute(tints,3))
  room.add(new THREE.Mesh(dome,new THREE.MeshBasicMaterial({ vertexColors:true, side:THREE.BackSide, toneMapped:false })))
  // Long softboxes read as clean streaks along a helmet or a boot.
  const lamps: [number,number,number,number,number,number,number][] = [
    [-7,7,7,4.4,5,w.key,7], [8,4,7,3,6,0xbfd0ff,1.5], [6.5,5,-7,1.6,7,w.rim,8], [-7,4,-7,1.6,7,w.back,7], [0,12,0,7,3,w.glow,2.2],
  ]
  for (const [x,y,z,width,height,color,power] of lamps) {
    const lamp = new THREE.Mesh(new THREE.PlaneGeometry(width,height),
      new THREE.MeshBasicMaterial({ color:new THREE.Color(color).multiplyScalar(power), side:THREE.DoubleSide, toneMapped:false }))
    lamp.position.set(x,y,z)
    lamp.lookAt(0,1,0)
    room.add(lamp)
  }
  return room
}

// A soft pool under the body and a tighter one under each shoe ground jumps
// and moving feet, with or without a cast shadow.
function contactShadow() {
  const group = new THREE.Group()
  const geo = new THREE.CircleGeometry(1,28).rotateX(-Math.PI/2)
  const colors = new Float32Array(geo.attributes.position.count*4)
  for (let i=0;i<geo.attributes.position.count;i++) {
    const r = Math.hypot(geo.attributes.position.getX(i),geo.attributes.position.getZ(i))
    colors.set([1,1,1,r<.5?1:0],i*4)
  }
  geo.setAttribute("color",new THREE.BufferAttribute(colors,4))
  for (let i=0;i<3;i++) {
    const blob = new THREE.Mesh(geo,new THREE.MeshBasicMaterial({
      color:0x120a20, transparent:true, depthWrite:false, vertexColors:true, toneMapped:false, opacity:i?.62:.6,
    }))
    blob.position.y = .008+i*.0006
    group.add(blob)
  }
  return group
}

function impactDepth(s: StoopState, x: number) {
  const { player:a, cpu:b } = s
  return (Math.abs(x-a.x) < Math.abs(x-b.x) ? a.depth : b.depth)/units
}

function free(root: THREE.Object3D) {
  const geometries = new Set<THREE.BufferGeometry>()
  const materials = new Set<THREE.Material>()
  root.traverse(obj => {
    if (!(obj instanceof THREE.Mesh || obj instanceof THREE.Line)) return
    geometries.add(obj.geometry)
    if (Array.isArray(obj.material)) obj.material.forEach(m=>materials.add(m))
    else materials.add(obj.material)
  })
  geometries.forEach(g=>g.dispose())
  materials.forEach(m=>{
    if ("map" in m && m.map instanceof THREE.Texture) m.map.dispose()
    m.dispose()
  })
}

// The court belongs to the ring itself. It stays playable when a browser
// hides the separate effects canvas. Six quads share a single texture/draw.
function createCourt(scene: THREE.Scene) {
  const map = typeof document === "undefined" ? null : new THREE.CanvasTexture(printCourt())
  if (map) map.colorSpace = THREE.SRGBColorSpace
  const geometry = new THREE.BufferGeometry()
  const position = new THREE.BufferAttribute(new Float32Array(COURT_STAMPS*12),3)
  const uv = new THREE.BufferAttribute(new Float32Array(COURT_STAMPS*8),2)
  const faces = []
  for (let i=0;i<COURT_STAMPS*4;i+=4) faces.push(i,i+2,i+1,i,i+3,i+2)
  geometry.setIndex(faces)
  geometry.setAttribute("position",position)
  geometry.setAttribute("uv",uv)
  const mesh = new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({
    map, transparent:true, depthWrite:false, depthTest:false, toneMapped:false,
  }))
  mesh.name = "Stoop Ball"
  mesh.renderOrder = 20
  mesh.frustumCulled = false
  scene.add(mesh)
  return (ball: StoopState["ball"]) => {
    mesh.visible = !!ball
    if (!ball) return
    let i = 0
    stampCourt(ball, ([u,v,w,h],x,y,angle,sx,sy) => {
      const cos = Math.cos(angle), sin = Math.sin(angle)
      for (let corner=0;corner<4;corner++) {
        const a = corner===1 || corner===2 ? 1 : 0, b = corner>=2 ? 1 : 0
        const dx = (a-.5)*w*sx, dy = (b-.5)*h*sy
        position.setXYZ(i,(x-320+dx*cos-dy*sin)/units,(300-y-dx*sin-dy*cos)/units,0)
        uv.setXY(i++,(u+a*w)/COURT_SHEET.width,1-(v+b*h)/COURT_SHEET.height)
      }
    })
    geometry.setDrawRange(0,i/4*6)
    position.needsUpdate = uv.needsUpdate = true
  }
}

export function createRing(stage: number, pick = 0, rival = stage+1) {
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(36,16/9,.05,150)
  const venue = createStoopVenue(stage,scene)
  scene.add(venue)
  const w = weather[stage] ?? weather[0]
  const shadows = [contactShadow(),contactShadow()]
  const key = new THREE.DirectionalLight(w.key,w.power)
  const rims = [new THREE.DirectionalLight(w.rim,3.4),new THREE.DirectionalLight(w.back,2.6)]
  const flash = new THREE.PointLight(0xffd55a,0,2.6,1.4)
  key.shadow.mapSize.set(1536,1536)
  key.shadow.camera.near = 1
  key.shadow.camera.far = 14
  key.shadow.bias = -.0006
  key.shadow.normalBias = .012
  key.shadow.radius = 2.2
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(18,7).rotateX(-Math.PI/2),new THREE.ShadowMaterial({ color:0x120a20, opacity:.42, toneMapped:false }))
  floor.position.set(0,.005,-.6)
  floor.receiveShadow = true
  floor.visible = false
  scene.add(new THREE.HemisphereLight(0xffffff,w.sky[2],.35),key,key.target,...rims,rims[0].target,rims[1].target,flash,floor)
  scene.add(...shadows)

  const ids = [pick,rival]
  const fighters: (StoopModel | null)[] = [null,null]
  const seen = [-1,-1]
  /** Bring somebody into the ring, or clear a side. */
  function join(side: 0 | 1, id: number, file: StoopFile | null, sheets: StoopSheets = []) {
    const old = fighters[side]
    if (old) {
      scene.remove(old.skeleton.root)
      old.dispose()
    }
    ids[side] = id
    seen[side] = -1
    fighters[side] = file ? createStoopModel(id,file,sheets) : null
    const model = fighters[side]
    if (model) {
      model.skeleton.root.name = side ? "rival" : "player"
      scene.add(model.skeleton.root)
    }
    shadows[side].visible = !!model
    return model
  }
  for (const side of [0,1] as const) join(side,ids[side],stoopFile(ids[side]) ?? null)

  /** Cast shadows, or only the soft pools under each fighter. */
  function shade(on: boolean) {
    key.castShadow = floor.visible = on
  }

  function place(side: number, f: StoopFighter, opponent: StoopFighter, s: StoopState, select: boolean, clock: number, perk: number) {
    const model = fighters[side]
    if (!model) return
    const { skeleton } = model, { root } = skeleton
    // They hold a pose on the way in and once the fight is won.
    const finished = s.phase !== "intro" && s.phase !== "fight"
    const show = select ? 1 : s.phase === "intro" ? 1-smoothstep(s.phaseFrame,18,66)
      : finished && f.hp > opponent.hp && f.action === "idle" ? smoothstep(s.phaseFrame,26,52) : 0
    skeleton.place(strike(skeleton,f,opponent,clock,model.id,perk,show),f.facing < 0)
    root.position.set((f.x-320)/units,f.height/units,f.depth/units)
    root.rotation.y = f.facing > 0 ? 0 : Math.PI
    const steps = seen[side] < 0 || clock < seen[side] || clock-seen[side] > 12 ? 0 : clock-seen[side]
    if (steps || seen[side] !== clock) skeleton.swing(steps,clock/60,smoothstep(f.height,0,40)*(f.action === "down" ? 0 : 1))
    seen[side] = clock
    model.look.time.value = clock/60
    // Whatever is lowest rests on the ground: a shoe, a hand, or a back.
    const low = model.sole(f.action === "down")
    const settled = f.action === "down" ? smoothstep(f.actionFrame,0,8)*(1-smoothstep(f.actionFrame,21,32)*(f.hp ? 1 : 0)) : 0
    if (low+root.position.y < 0) root.position.y = -low
    else if (settled) root.position.y -= Math.max(0,low)*settled
  }

  let court: ReturnType<typeof createCourt> | undefined
  function pose(s: StoopState, select = false) {
    if (s.ball) {
      select = false
      court ??= createCourt(scene)
    }
    court?.(s.ball)
    const { player:a, cpu:b } = s
    const clock = s.frame + (s.phase === "intro" || s.phase === "fight" ? 0 : s.phaseFrame)
    place(0,a,b,s,select,clock,s.pick)
    place(1,b,a,s,select,clock,0)
    for (let i=0;i<2;i++) {
      const model = fighters[i]
      if (!model) continue
      const { root } = model.skeleton
      if (select) {
        // A close face-off for selection only. The next pose takes both
        // transforms from the simulation again.
        root.position.x = i ? .8 : -.8
        root.rotation.y += i ? .42 : -.42
      }
      const f = i ? b : a
      const prone = f.action === "down" ? smoothstep(f.actionFrame,0,11)*(1-smoothstep(f.actionFrame,21,32)*(f.hp ? 1 : 0)) : 0
      const height = f.height/units, fade = 1/(1+height*1.6)
      shadows[i].position.set(root.position.x,0,root.position.z)
      shadows[i].rotation.y = root.rotation.y
      const [body,...feet] = shadows[i].children as THREE.Mesh<THREE.BufferGeometry,THREE.MeshBasicMaterial>[]
      body.position.x = -.21*prone
      body.scale.set((.74+.4*prone)*(1-.2*height),1,(.44+.1*prone)*(1-.2*height))
      body.material.opacity = .6*fade
      feet.forEach((shoe,k) => {
        const ankle = root.children[k ? 11 : 5].position
        const clear = Math.max(0,ankle.y+root.position.y-.085)
        shoe.position.x = ankle.x+.02
        shoe.position.z = ankle.z
        shoe.scale.set(.25+clear*.2,1,.13+clear*.15)
        shoe.material.opacity = .62*clamp(1-clear*2.4,0,1)
      })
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
    if (s.ball) {
      // Match the illustrated court exactly at z=0, with the floor at y=300.
      const pixels = units*COURT_ZOOM
      const y = 120/pixels
      camera.position.set(0,y,180/(pixels*Math.tan(camera.fov*Math.PI/360)))
      camera.lookAt(0,y,0)
    } else if (select) {
      camera.position.set(0,1.29,2.48)
      camera.lookAt(0,1.29,0)
    } else {
      camera.position.set(center+orbit*radius,1.13+air*.55-.47*finish,radius)
      camera.lookAt(center,1.03+air*.5-.08*finish,depth*.5)
    }
    // The lamps travel with the fight, so a corner is as well lit as the middle.
    const reach = select ? 1.9 : Math.max(2.3,Math.abs(a.x-b.x)/units*.5+1.6)
    key.target.position.set(center,.9,0)
    key.position.set(center-2.6,5.4,4.6)
    rims.forEach((rim,i) => {
      rim.target.position.set(center,1,0)
      rim.position.set(center+(i ? -3.6 : 3.4),i ? 2.4 : 3.4,-3.6)
    })
    const box = key.shadow.camera
    if (box.right !== reach) {
      box.left = -reach
      box.right = reach
      box.top = 1.75
      box.bottom = -1.75
      box.updateProjectionMatrix()
    }
    if (s.impact) {
      const {x,y,age,blocked} = s.impact
      flash.position.set((x-320)/units,(300-y)/units,.45+impactDepth(s,x))
      flash.color.setHex(blocked ? 0x75f9ff : 0xffc454)
      flash.intensity = Math.max(0,1-age/7)*7
    } else flash.intensity = 0
    camera.updateMatrixWorld()
    scene.updateMatrixWorld()
  }

  function dispose() {
    fighters.forEach(model => {
      if (!model) return
      scene.remove(model.skeleton.root)
      model.dispose()
    })
    key.shadow.map?.dispose()
    free(scene)
    if (scene.background instanceof THREE.Texture) scene.background.dispose()
    // The PMREM target owns both the texture and its framebuffer.
    scene.environment?.renderTarget?.dispose()
  }
  return {scene,camera,pose,join,shade,dispose}
}

export type Ring = ReturnType<typeof createRing>

/** The room is small, so its reflections cost a few milliseconds once per venue. */
export function lightRing(renderer: THREE.WebGLRenderer, ring: Ring, stage: number) {
  const w = weather[stage] ?? weather[0]
  const room = reflections(stage), maker = new THREE.PMREMGenerator(renderer)
  const mapping = renderer.toneMapping
  renderer.toneMapping = THREE.NoToneMapping
  ring.scene.environment = maker.fromScene(room,.02,.1,60,{ size:64 }).texture
  renderer.toneMapping = mapping
  ring.scene.environmentIntensity = .8
  maker.dispose()
  free(room)
  renderer.toneMappingExposure = w.exposure
}

// Sharp where the device keeps up; a slow one drops shadows, then pixels.
const steps = [{ scale:1, shadows:true }, { scale:.8, shadows:true }, { scale:.8, shadows:false }, { scale:.6, shadows:false }]

export function createRingView(surface: HTMLCanvasElement) {
  if (!canUnzip() || !("createImageBitmap" in globalThis)) return null
  const context = surface.getContext("webgl2", { antialias:true, alpha:false, powerPreference:"low-power" })
  if (!context) return null
  const renderer = new THREE.WebGLRenderer({ canvas:surface, context })
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  let arena: Ring | undefined
  let stage = -1, step = 0, slow = 0, last = 0, wide = 0
  const wanted = [-1,-1]
  const requests = [0,0]
  const present = [-1,-1]
  let closed = false, failed: ((reason: unknown) => void) | undefined
  const broken = new Promise<never>((_,reject) => { failed = reject })
  broken.catch(() => {})

  async function seat(side: 0 | 1, id: number) {
    // A quick switch away and back can request the same fighter twice.
    const request = ++requests[side]
    const current = () => !closed && requests[side] === request
    let sheets: StoopSheets | undefined
    try {
      const file = await fetchStoopFile(id)
      if (!current()) return
      sheets = await readStoopSheets(file)
      if (!current() || !arena) return
      sheets.forEach(x => x && renderer.initTexture(x))
      arena.join(side,id,file,sheets)
      sheets = undefined // The seated model now owns its sheets.
      present[side] = id
      view.arrived?.()
    } catch (reason) {
      if (current()) failed?.(reason)
    } finally {
      if (sheets) disposeStoopSheets(sheets)
    }
  }

  function fit() {
    // The picture keeps its shape inside whatever room the window gives it.
    const box = Math.min(surface.clientWidth || surface.width,(surface.clientHeight || surface.height)*16/9)
    const width = Math.round(Math.min(box*Math.min(devicePixelRatio || 1,2),1600)*steps[step].scale/16)*16
    if (width === wide || !width) return
    wide = width
    renderer.setSize(width,width*9/16,false)
  }

  const view = {
    /** Called when somebody has stepped into the ring. */
    arrived: null as (() => void) | null,
    /** Settles only if a fighter cannot be loaded or unpacked. */
    broken,
    ready: (s: StoopState) => present[0] === s.pick && present[1] === s.rival && stage === s.stage,
    paint(s: StoopState, select = false) {
      if (!arena || stage !== s.stage) {
        arena?.dispose()
        stage = s.stage
        arena = createRing(stage,-1,-1)
        lightRing(renderer,arena,stage)
        arena.shade(steps[step].shadows)
        wanted.fill(-1)
        present.fill(-1)
      }
      ;([s.pick,s.rival] as const).forEach((id,i) => {
        const side = i as 0 | 1
        if (wanted[side] === id) return
        wanted[side] = id
        if (present[side] >= 0) arena!.join(side,id,null)
        present[side] = -1
        void seat(side,id)
      })
      // Judge speed on the fight itself, over a second at a time.
      const now = performance.now(), gap = now-last
      last = now
      if (!select && s.phase === "fight" && gap < 200) {
        slow = slow*.97+gap*.03
        if (slow > 25 && step < steps.length-1) {
          step++
          slow = 16
          arena.shade(steps[step].shadows)
        }
      }
      fit()
      arena.pose(s, select)
      renderer.render(arena.scene,arena.camera)
      if (!s.impact) return null
      const point = vec((s.impact.x-320)/units,(300-s.impact.y)/units,s.ball ? 0 : .15+impactDepth(s,s.impact.x)).project(arena.camera)
      return { x:320*(1+point.x), y:180*(1-point.y) }
    },
    dispose() {
      closed = true
      arena?.dispose()
      renderer.dispose()
    },
  }
  return view
}
