/** Direct-control waterfront tennis. Shared park host owns input, saves and world restoration. */
import * as THREE from 'three'
import { createTennisMatch, stepTennis, tennisLanding, tennisReach, tennisRead, tennisShotTarget } from './sports-tennis-core.js'
import { createSportsActor } from './sports-actors.js'

export async function createTennis({aspect=1.6,mode='match',finish,playSound}){
  const scene=new THREE.Scene();scene.background=new THREE.Color('#bce6ff');scene.fog=new THREE.Fog('#bfebff',32,76)
  const camera = new THREE.PerspectiveCamera(40, aspect, .1, 100)
  camera.position.set(0, 10.8, 20.25)
  camera.lookAt(0, .6, 2.4)
  function frameCourt(value) {
    camera.aspect = value
    camera.fov = Math.max(40, 2 * Math.atan(.36 / value) * 180 / Math.PI)
    camera.updateProjectionMatrix()
  }
  frameCourt(aspect)
  const resources=[],material=(color,extra={})=>{const m=new THREE.MeshStandardMaterial({color,roughness:.88,...extra});resources.push(m);return m}
  const court=material('#1765a1'),apron=material('#147761'),line=material('#fffdec'),pole=material('#f9fff6'),fence=material('#1e4550'),racketMaterial=material('#ff863e',{roughness:.45,metalness:.2})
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
  const box=(x,y,z,w,h,d,m)=>{const g=new THREE.BoxGeometry(w,h,d);resources.push(g);const mesh=new THREE.Mesh(g,m);mesh.position.set(x,y,z);mesh.receiveShadow=true;scene.add(mesh);return mesh}
  // The blue singles court sits on a timber pier with water beyond the fence.
  box(0, -.12, 0, 18, .2, 30, apron)
  box(0, 0, 0, 8.2, .035, 20, court)
  box(0, -.38, 0, 22, .45, 33, material('#ab7348'))
  box(0, -.88, 0, 150, .1, 150, material('#42acc7'))
  const glints = []
  for (let i = 0; i < 480; i++) {
    const x = (i * 17.353 % 64) - 32, z = (i * 31.176 % 43) - 34
    glints.push(x, -.81, z, x + .35 + i % 7 * .21, -.81, z)
  }
  const ripples = new THREE.BufferGeometry(), glint = new THREE.LineBasicMaterial({ color: '#bff6ed', transparent: true, opacity: .56 })
  ripples.setAttribute('position', new THREE.Float32BufferAttribute(glints, 3))
  resources.push(ripples, glint)
  const water = new THREE.LineSegments(ripples, glint)
  scene.add(water)
  const alley = material('#185586'), wood = material('#d79954')
  for (const side of [-1, 1]) {
    box(side * 4.78, 0, 0, 1.36, .03, 20, alley)
    box(side * 5.46, .026, 0, .065, .008, 20, line)
    box(0, .029, side * 10, 10.97, .008, .095, line)
    box(0, .03, side * 9.84, .07, .008, .3, line)
    box(side * 9.98, .18, 0, .13, .15, 32, wood)
    for (let z = -16; z < 17; z += 4) box(side * 9.98, -.12, z, .28, 1.16, .28, wood)
    const screen = box(4.47 * side, 1.17, -12.91, 6.91, 2, .03, material('#104553'))
    screen.castShadow = true
    for (let i = 0; i < 3; i++) box(side * (6.41 + i * .28), 1.16, -12.88, .15, .87, .025, i === 2 ? racketMaterial : line).rotation.z = -.35
    box(side * 4.8, .49, 0, .2, 1.04, .18, fence)
  }
  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = 128
  const c = canvas.getContext('2d')
  c.fillStyle = '#fffbeb'
  c.font = '900 italic 87px Arial'
  c.textAlign = 'center'
  c.fillText('WATERFRONT', 384, 98)
  const lettering = new THREE.CanvasTexture(canvas)
  resources.push(lettering)
  const stencil = unlit('#fff7df', { map: lettering, alphaTest: .45 })
  for (const side of [-1, 1]) mesh(new THREE.PlaneGeometry(4.25, .72), stencil).position.set(side * 3.8, 1.19, -12.88)
  for(const x of[-4.1,4.1])box(x,.026,0,.065,.008,20,line)
  for(const z of[-6.4,6.4])box(0,.028,z,8.2,.008,.065,line)
  box(0,.03,0,.06,.008,12.8,line)
  for(const x of[-4.8,4.8])box(x,.55,0,.12,1.1,.12,pole)
  const netVertices=[];for(let x=-4.7;x<=4.7;x+=.24)netVertices.push(x,.08,0,x,1.0,0);for(let y=.08;y<=1;y+=.16)netVertices.push(-4.7,y,0,4.7,y,0)
  const netGeometry=new THREE.BufferGeometry();netGeometry.setAttribute('position',new THREE.Float32BufferAttribute(netVertices,3));resources.push(netGeometry);const netMaterial=new THREE.LineBasicMaterial({color:'#082631',transparent:true,opacity:.78});resources.push(netMaterial);scene.add(new THREE.LineSegments(netGeometry,netMaterial));box(0,1.025,0,9.5,.065,.04,pole)
  for(const z of[-13,13])for(let x=-8;x<=8;x+=2)box(x,1.3,z,.055,2.6,.055,fence)
  for(const x of[-8,8])for(let z=-13;z<=13;z+=2)box(x,1.3,z,.055,2.6,.055,fence)
  const wire=[]
  for(const x of[-8,8]){for(const y of[.2,2.5])box(x,y,0,.035,.04,26,fence);for(let z=-13;z<=13;z+=.3)wire.push(x,.22,z,x,2.48,z);for(let y=.3;y<2.5;y+=.3)wire.push(x,y,-13,x,y,13)}
  for(const z of[-13,13]){for(const y of[.2,2.5]){box(-4.5,y,z,7,.04,.035,fence);box(4.5,y,z,7,.04,.035,fence)}for(let x=-8;x<=8;x+=.3)if(Math.abs(x)>1)wire.push(x,.22,z,x,2.48,z);for(let y=.3;y<2.5;y+=.3){wire.push(-8,y,z,-1,y,z,1,y,z,8,y,z)}}
  const fenceGeometry=new THREE.BufferGeometry();fenceGeometry.setAttribute('position',new THREE.Float32BufferAttribute(wire,3));const wireMaterial=new THREE.LineBasicMaterial({color:'#78917e',transparent:true,opacity:.55});resources.push(fenceGeometry,wireMaterial);scene.add(new THREE.LineSegments(fenceGeometry,wireMaterial))
  for (const side of [-1, 1]) {
    const x = side * 6.74
    for (const z of [4.4, 6.6]) box(x, .22, z, .58, .47, .12, fence)
    for (let j = -1; j <= 1; j++) box(x + j * .23, .52, 5.5, .21, .11, 3.4, wood).castShadow = true
    box(x + side * .33, .84, 5.5, .1, .62, 3.4, wood)
  }
  scene.add(new THREE.HemisphereLight('#f3f6e4','#405449',2.1));const sun=new THREE.DirectionalLight('#fff5de',2.2);sun.position.set(-12,25,10);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:-14,right:14,top:18,bottom:-18,near:1,far:65});sun.shadow.normalBias=.03;scene.add(sun)
  const loaded=await Promise.allSettled([createSportsActor({id:'player'}),createSportsActor({id:'park:jules'})])
  if(loaded.some(item=>item.status==='rejected')){for(const item of loaded)if(item.status==='fulfilled')item.value.dispose();for(const resource of resources)resource.dispose();scene.clear();throw new Error('The tennis players could not load.')}
  const people=loaded.map(item=>item.value);for(const person of people)scene.add(person.group)
  const strings = new THREE.LineBasicMaterial({ color: '#f4faff', transparent: true, opacity: .72 })
  resources.push(strings)
  function makeRacket() {
    const g = new THREE.Group()
    const hoop = mesh(new THREE.TorusGeometry(.32, .032, 6, 32), racketMaterial, g)
    hoop.scale.set(.83, 1.08, 1)
    hoop.position.y = .48
    mesh(new THREE.CylinderGeometry(.028, .04, .43, 8), fence, g)
    const weave = []
    for (let i = -3; i <= 3; i++) {
      const u = i / 4, d = Math.sqrt(1 - u * u)
      weave.push(-d*.26,.48+u*.34,0,d*.26,.48+u*.34,0, u*.26,.48-d*.34,0,u*.26,.48+d*.34,0)
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(weave, 3))
    resources.push(geometry)
    g.add(new THREE.LineSegments(geometry, strings))
    scene.add(g)
    return g
  }
  const rackets = [makeRacket(), makeRacket()]
  const grips = people.map((person, index) => createRacketGrip(person, rackets[index]))
  const ball = mesh(new THREE.SphereGeometry(.16, 18, 12), unlit('#edff24'))
  mesh(new THREE.SphereGeometry(.192, 18, 12), unlit('#183345', { side: THREE.BackSide }), ball)
  mesh(new THREE.SphereGeometry(.057, 8, 6), unlit('#ffffce'), ball).position.set(-.044, .088, .077)
  const shadow = mesh(new THREE.CircleGeometry(.22, 20), unlit('#061537', { transparent: true, opacity: .6, depthWrite: false }))
  shadow.rotation.x = -Math.PI / 2
  const marker = (color, inner, outer) => {
    const m = mesh(new THREE.RingGeometry(inner, outer, 36), unlit(color, { transparent: true, depthWrite: false }))
    m.rotation.x = -Math.PI / 2
    m.visible = false
    return m
  }
  const landing = marker('#faff9b', .48, .56), bounce = marker('#faffbf', .46, .53)
  // Jules's tell: the planted outside foot, and the open court it leaves behind.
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
  let bounceTime = 0
  const trail = Array.from({ length: 7 }, (_, i) => {
    const dot = mesh(new THREE.SphereGeometry(.119 - i * .012, 7, 5),
      unlit('#edf983', { transparent: true, opacity: .7 - i * .09, depthWrite: false }))
    dot.renderOrder = 1
    dot.visible = false
    return dot
  })
  const history = []
  const trailColor = new THREE.Color('#edf983')
  function showBall() {
    const b = model.ball, now = model.time, ready = tennisReach(model), read = tennisRead(model)
    water.position.x = Math.sin(now * .67) * .38
    ball.visible = shadow.visible = !!b
    cue.visible = !!ready
    if (ready) {
      cue.material.color.set(ready === 'drive' ? '#fafe3d' : ready === 'late' ? '#ff9f4a' : '#77ffe7')
      cue.position.set(model.player.x, .06, model.player.z)
    }
    const serving = model.phase === 'serve' && model.server === 'player'
    target.visible = (serving || !!ready) && mode !== 'watch'
    target.material.opacity = .76
    const aimed = serving ? { x: model.aim * 3.4, z: -5.75 } : tennisShotTarget(model, ready || 'drive', model.aim)
    target.position.set(aimed.x, .06, aimed.z)
    target.material.color.set(Math.abs(aimed.x) > 4.1 ? '#ff6b57' : ready === 'late' ? '#ffb15c' : read.open && Math.sign(aimed.x) === read.open ? '#8dffd2' : '#e6feff')
    const o = model.opponent
    foot.visible = read.planted !== 0
    if (foot.visible) {
      foot.position.set(o.x + read.planted * .24, .058, o.z + .05)
      foot.material.opacity = .55 + .35 * Math.sin(now * 18) ** 2
    }
    openCourt.visible = read.open !== 0 && b?.lastHit === 'opponent'
    if (openCourt.visible) {
      openCourt.position.set(read.open * 2.8, .052, -5.6)
      openCourt.material.opacity = .14 + .1 * Math.sin(now * 6) ** 2
    }
    if (model.events.includes('hit') && b) {
      const late = model.events.includes('late'), clean = model.events.includes('clean')
      trailColor.set(b.lastHit !== 'player' ? '#edf983' : late ? '#c98a55' : clean ? '#fff7a8' : '#edf983')
      for (const dot of trail) dot.material.color.copy(trailColor)
      if (b.lastHit === 'player') {
        burstTime = now
        burstClean = !late
        burst.position.set(b.x, b.y, b.z)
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
    landing.visible = b?.lastHit === 'opponent' && !b.bounces
    if (landing.visible) {
      const spot = tennisLanding(b)
      landing.position.set(spot.x, .06, spot.z)
      landing.material.opacity = .88
      landing.scale.setScalar(.8 + Math.min(1, Math.abs(spot.z - b.z) / 11) * .6)
    }
    if (model.events.includes('hit') || !b) history.length = 0
    if (b) {
      ball.position.set(b.x, b.y, b.z)
      // Hold a minimum apparent size even at the far baseline on a phone.
      const scale = Math.max(1, camera.position.distanceTo(ball.position) / 22) * Math.max(1, camera.fov / 40)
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
  const model=createTennisMatch({target:mode==='match'?3:1000000}),last=[{x:0,z:8.2},{x:0,z:-8}],swing=[0,0];let finished=false
  function inReach(){return !!tennisReach(model)}
  function watchInput(){const b=model.ball;let x=0;if(b?.lastHit==='opponent'){const t=Math.max(0,(model.player.z-b.z)/b.vz);x=Math.max(-3.8,Math.min(3.8,b.x+b.vx*t))}return {move:{x:Math.abs(x-model.player.x)>.16?Math.sign(x-model.player.x):0,z:Math.abs(8.2-model.player.z)>.2?Math.sign(8.2-model.player.z):0},primaryPressed:model.phase==='serve'&&model.server==='player'||tennisReach(model)==='drive'||tennisReach(model)==='late',pointerAim:{x:tennisRead(model).open||-(Math.sign(model.player.x)||1)*.85,y:0}}}
  return {
    scene,camera,
    update(dt,input){
      if(finished || dt <= 0)return
      stepTennis(model,dt,mode==='watch'?watchInput():input)
      // A clean strike rings bright; a late one is a dull, low thud.
      const late=model.events.includes('late'),clean=model.events.includes('clean')
      for(const event of model.events){
        const sound=event==='hit'?(late?{id:'tennis-hit',rate:.7,bright:.4,gain:.85}:clean?{id:'tennis-hit',rate:1.12,bright:1.5}:'tennis-hit'):event==='bounce'?'tennis-bounce':event==='point'?'sports-whistle':event==='winner'?'ui-confirm':event==='miss'?'ui-blip':null
        if(sound)playSound?.(sound)
        if(event==='hit')swing[model.ball?.lastHit==='opponent'?1:0]=.3
      }
      for (const [i, p] of [model.player, model.opponent].entries()) {
        const dx = p.x - last[i].x, dz = p.z - last[i].z
        const speed = Math.hypot(dx, dz) / dt
        const facing = i === 0 ? Math.PI : 0
        const look = THREE.MathUtils.clamp(((model.ball?.x ?? 0) - p.x) * .09 + dx / dt * .065, -.6, .6)
        const heading = facing + (i ? look : -look)
        grips[i].reset()
        people[i].update(dt, { x: p.x, z: p.z, y: .02, yaw: heading, speed, state: speed > .2 ? 'run' : 'idle' })
        grips[i].update(swing[i])
        // Planted wide, Jules leans out over her outside foot until she recovers.
        if (i === 1) people[1].group.rotation.z = model.opponent.plant > 0 ? -model.opponent.side * .16 : model.opponent.drag > 0 ? -model.opponent.side * .07 : 0
        swing[i] = Math.max(0, swing[i] - dt)
        last[i] = { x: p.x, z: p.z }
      }
      showBall()
      if(model.phase==='done'&&!finished){finished=true;playSound?.('sports-bell');finish({completed:true,won:model.winner==='player',scoreFor:model.score.player,scoreAgainst:model.score.opponent,bestMetric:model.bestRally,message:model.winner==='player'?'Jules: “Good placement. That one is yours.”':'Jules: “Good rallies. Want another go?”'})}
    },
    hud(){const hit = tennisReach(model); return {title:mode==='watch'?'TENNIS · WATCHING':mode==='practice'?'TENNIS · PRACTICE RALLY':'TENNIS · FIRST TO 3',score:`YOU ${model.score.player} — ${model.score.opponent} JULES`,status:hit === 'drive' ? 'SWING NOW · clean' : hit === 'late' ? 'LATE · it will float wide' : hit ? 'SWING NOW · stretch' : model.status + (model.rally ? ' · Rally ' + model.rally : ''),instruction:'WASD / stick: move to the bounce · Space / SWING: hit it in front for a clean drive · left/right: placement · Q / LOB: high return',primaryLabel:model.phase==='serve'&&model.server==='player'?'SERVE':'SWING',secondaryLabel:'LOB',guardLabel:''}},
    snapshot(){return structuredClone({...model,inReach:!!inReach(),mode,handGrips:grips.map(grip=>grip.valid)})},
    resize: frameCourt,
    dispose(){sun.shadow.map?.dispose();for(const p of people)p.dispose?.();for(const r of resources)r.dispose?.();scene.clear()},
  }
}

/** A small arm overlay keeps the racket grip in the actual authored right hand. */
function createRacketGrip(actor,racket){
  const bones=[];actor.group.traverse(object=>{if(object.isBone)bones.push(object)})
  const find=roles=>bones.find(bone=>{const name=bone.name.toLowerCase().replace(/[^a-z]/g,'');return roles.some(role=>name.endsWith(role+'r')||name==='right'+role)})
  const upper=find(['upperarm','arm']),elbow=find(['lowerarm','forearm']),hand=find(['hand','wrist']),valid=Boolean(upper&&elbow&&hand)
  const rest=new Map([upper,elbow].filter(Boolean).map(bone=>[bone,bone.quaternion.clone()])),jointPosition=new THREE.Vector3(),handPosition=new THREE.Vector3(),from=new THREE.Vector3(),to=new THREE.Vector3(),target=new THREE.Vector3(),rotation=new THREE.Quaternion(),parentRotation=new THREE.Quaternion(),localRotation=new THREE.Quaternion()
  return {valid,reset(){for(const[bone,q]of rest)bone.quaternion.copy(q)},update(remaining){
    actor.group.updateMatrixWorld(true)
    const phase = 1 - Math.max(0, remaining) / .3
    const arc = Math.sin((.34 + phase * .66) * Math.PI)
    target.set(.45-arc*.46,1.02+arc*.2,.26+arc*.45);actor.group.localToWorld(target)
    if(valid){for(let pass=0;pass<4;pass++)for(const joint of [elbow,upper]){joint.getWorldPosition(jointPosition);hand.getWorldPosition(handPosition);from.subVectors(handPosition,jointPosition);to.subVectors(target,jointPosition);if(from.lengthSq()<1e-8||to.lengthSq()<1e-8)continue;rotation.setFromUnitVectors(from.normalize(),to.normalize());joint.parent.getWorldQuaternion(parentRotation);localRotation.copy(parentRotation).invert().multiply(rotation).multiply(parentRotation);joint.quaternion.premultiply(localRotation);joint.updateWorldMatrix(false,true)}hand.getWorldPosition(racket.position)}else racket.position.copy(target)
    racket.quaternion.copy(actor.group.quaternion);racket.rotateY(-arc*.72);racket.rotateZ(-.55+arc*1.51)
  }}
}
