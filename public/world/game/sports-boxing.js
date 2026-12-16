/** Friendly direct-control park sparring, rendered with the shared human assets. */
import * as THREE from 'three'
import { createSportsActor } from './sports-actors.js'
import { createBoxingMatch, stepBoxing, boxingCue, boxingAdvice, boxingWatchInput, boxingHabit } from './sports-boxing-core.js'

// Character animation supplies footwork; a small two-joint IK overlay keeps
// actual skinned arms and attached gloves at the visible guard/punch targets.
function makeGloves(actor, scene, material, resources) {
  const bones=[];actor.group.traverse(o=>{if(o.isBone)bones.push(o)})
  const normalized=name=>name.toLowerCase().replace(/[^a-z]/g,'')
  const find=(side,roles)=>bones.find(b=>roles.some(role=>normalized(b.name).endsWith(role+side)||normalized(b.name)===(side==='l'?'left':'right')+role))
  const arms=['l','r'].map(side=>({upper:find(side,['upperarm','arm']),elbow:find(side,['lowerarm','forearm']),hand:find(side,['hand','wrist'])}))
  const shell=new THREE.SphereGeometry(1,16,12),band=new THREE.CylinderGeometry(.087,.074,.083,16)
  const tape=new THREE.MeshStandardMaterial({color:'#fff4d6',roughness:.66})
  for(const item of [shell,band,tape])resources.add(item)
  const gloves=arms.map(()=>{
    const glove=new THREE.Group(),mitt=new THREE.Mesh(shell,material),cuff=new THREE.Mesh(band,tape)
    mitt.scale.set(.116,.157,.124);mitt.position.y=.091;mitt.castShadow=true
    cuff.position.y=-.039;glove.add(mitt,cuff);scene.add(glove)
    return glove
  })
  const spine=actor.group.getObjectByName('spine_02')
  const rest=[spine,...arms.flatMap(a=>[a.upper,a.elbow])].filter(Boolean).map(b=>[b,b.quaternion.clone()])
  const v=()=>new THREE.Vector3()
  const shoulder=v(),elbow=v(),wrist=v(),from=v(),to=v(),target=v(),direction=v(),pole=v(),up=v().set(0,1,0)
  const delta=new THREE.Quaternion(),parentRotation=new THREE.Quaternion(),inverseParent=new THREE.Quaternion()
  const rotate=(joint,rotation)=>{
    joint.parent.getWorldQuaternion(parentRotation)
    inverseParent.copy(parentRotation).invert().multiply(rotation).multiply(parentRotation)
    joint.quaternion.premultiply(inverseParent)
    joint.updateWorldMatrix(false,true)
  }
  // Resolve the elbow on the downward side of the shoulder-to-wrist line.
  // One geometric solve avoids elbows flipping as the walk cycle blends.
  const solve=(arm,point,side)=>{
    if(!arm.upper||!arm.elbow||!arm.hand)return false
    arm.upper.getWorldPosition(shoulder);arm.elbow.getWorldPosition(elbow);arm.hand.getWorldPosition(wrist)
    const a=shoulder.distanceTo(elbow),b=elbow.distanceTo(wrist)
    const d=THREE.MathUtils.clamp(shoulder.distanceTo(point),Math.abs(a-b)+.001,a+b-.001)
    direction.subVectors(point,shoulder).normalize()
    pole.set(side*.36,-1,-.15).applyQuaternion(actor.group.quaternion)
    pole.addScaledVector(direction,-pole.dot(direction)).normalize()
    const along=(a*a-b*b+d*d)/(2*d)
    to.copy(direction).multiplyScalar(along).addScaledVector(pole,Math.sqrt(Math.max(0,a*a-along*along)))
    rotate(arm.upper,delta.setFromUnitVectors(from.subVectors(elbow,shoulder).normalize(),to.normalize()))
    arm.elbow.getWorldPosition(elbow);arm.hand.getWorldPosition(wrist)
    to.copy(shoulder).addScaledVector(direction,d).sub(elbow).normalize()
    rotate(arm.elbow,delta.setFromUnitVectors(from.subVectors(wrist,elbow).normalize(),to))
    return true
  }
  let guard=0
  return {
    reset(){for(const[bone,rotation]of rest)bone.quaternion.copy(rotation)},
    update(fighter,time,dt,beat){
      for(const[bone,rotation]of rest)rotation.copy(bone.quaternion)
      actor.group.updateMatrixWorld(true)
      const attack=fighter.attack,back=attack&&attack.kind!=='jab'
      guard+=((fighter.guarding?1:0)-guard)*(1-Math.exp(-25*dt))
      const bob=Math.sin(time*8.4+beat)
      const t=attack?attack.elapsed-attack.impactAt:-1
      const extension=t<0?THREE.MathUtils.smoothstep(t,-.16,0):1-THREE.MathUtils.smoothstep(t,.018,.26)
      const wind=attack&&t<0?Math.min(1,attack.elapsed/.3)*(1-extension):0
      if(spine){
        const lean=.10+.14*guard+.23*extension+.026*bob-.09*wind
        const turn=(back?1:-1)*(.36*extension-.21*wind)-.09
        delta.setFromEuler(new THREE.Euler(lean,turn,.045*bob))
        delta.premultiply(actor.group.quaternion).multiply(parentRotation.copy(actor.group.quaternion).invert())
        rotate(spine,delta)
      }
      for(const[i,arm]of arms.entries()){
        const side=i===0?1:-1,lead=attack&&(back?i===1:i===0)
        const x=side*(.218-.074*guard-(lead?.13*extension:0))
        const y=1.335+.027*bob+.15*guard+(lead?(attack.kind==='body'?-.18:.065)*extension:-.025*side)
        const z=.31+side*.043+(lead?extension*.51-wind*.115:0)
        target.set(x,y,z);actor.group.localToWorld(target)
        const glove=gloves[i]
        if(solve(arm,target,side)){
          arm.hand.getWorldPosition(glove.position)
          glove.quaternion.setFromUnitVectors(up,from.subVectors(glove.position,elbow).normalize())
        }else{glove.position.copy(target);glove.quaternion.copy(actor.group.quaternion)}
      }
    },
    status:arms.map(arm=>Boolean(arm.upper&&arm.elbow&&arm.hand)),
  }
}

export async function createBoxing({aspect=1.6,mode='match',seed,finish=()=>{},playSound=()=>{}}={}) {
  const scene=new THREE.Scene();scene.background=new THREE.Color('#c3dde2');scene.fog=new THREE.Fog('#c3dde2',12,47)
  const camera=new THREE.PerspectiveCamera(42,aspect,.08,80)
  const viewYaw=1.08,viewCos=Math.cos(viewYaw),viewSin=Math.sin(viewYaw)
  const model=createBoxingMatch({mode,seed})
  const focus=new THREE.Vector3(0,1.12,0)
  let range=0
  // Track the pair without orbiting: camera-relative controls never turn.
  const track=dt=>{
    const {player:p,opponent:o}=model
    const blend=dt===0?1:1-Math.exp(-6*dt)
    focus.x+=((p.x+o.x)/2-focus.x)*blend
    focus.z+=((p.z+o.z)/2-focus.z)*blend
    const dx=p.x-o.x,dz=p.z-o.z
    const spread=Math.abs(viewCos*dx-viewSin*dz),depth=Math.abs(viewSin*dx+viewCos*dz)
    const size=Math.max(4.8+.48*depth,(spread+1.75)*1.39/camera.aspect+.44*depth)
    range+= (size-range)*(size>range?1:blend)
    camera.position.set(focus.x+viewSin*range,focus.y+range*.47,focus.z+viewCos*range)
    camera.lookAt(focus)
  }
  const frameCamera=value=>{camera.aspect=Math.max(.3,value);camera.updateProjectionMatrix();track(0)}
  frameCamera(aspect)
  const resources=new Set(),mat=(color,extra={})=>{const m=new THREE.MeshStandardMaterial({color,roughness:.87,...extra});resources.add(m);return m}
  const texture=(w,h,draw)=>{
    const sheet=document.createElement('canvas');sheet.width=w;sheet.height=h
    draw(sheet.getContext('2d'))
    const map=new THREE.CanvasTexture(sheet);map.colorSpace=THREE.SRGBColorSpace
    resources.add(map);return map
  }
  const cloth=texture(1024,1024,c=>{
    c.fillStyle='#315675';c.fillRect(0,0,1024,1024)
    c.strokeStyle='#b3c6cd';c.lineWidth=3;c.strokeRect(83,83,858,858)
    c.strokeStyle='#7892a6';c.lineWidth=1.5;c.strokeRect(92,92,840,840)
    c.translate(512,512);c.rotate(-viewYaw)
    for(const r of [167,158,110]){
      c.beginPath();c.arc(0,0,r,0,2*Math.PI);c.stroke()
    }
    c.textAlign='center';c.textBaseline='middle'
    c.fillStyle='#91afc1';c.font='italic 900 101px Georgia';c.fillText('W',0,7)
    c.font='bold 22px Arial'
    for(const [word,sign]of [['WATERFRONT',1],['BOXING CLUB',-1]]){
      for(let i=0;i<word.length;i++){
        c.save();c.rotate((i-(word.length-1)/2)*.165*sign)
        c.fillText(word[i],0,-133*sign);c.restore()
      }
    }
    c.fillStyle='#ddca95'
    for(const x of [-134,134]){c.beginPath();c.arc(x,0,6,0,2*Math.PI);c.fill()}
  })
  const canvas=mat('#ffffff',{map:cloth}),edge=mat('#20334b'),chalk=mat('#f4eace'),iron=mat('#354f55'),wood=mat('#9c6943'),grass=mat('#789368')
  const blue=mat('#1264c9',{roughness:.44}),gold=mat('#ee8d24',{roughness:.44})
  const nearRope=mat('#faefdf',{transparent:true,opacity:.22,depthWrite:false})
  const box=(x,y,z,w,h,d,material)=>{const g=new THREE.BoxGeometry(w,h,d);resources.add(g);const mesh=new THREE.Mesh(g,material);mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;scene.add(mesh);return mesh}
  box(0,-.15,0,16,.15,16,grass);box(0,.035,0,7.4,.3,7.4,edge);box(0,.195,0,6.8,.025,6.8,canvas)
  // East River and the distant waterfront beyond the park fence.
  box(0,-.38,0,76,.08,76,mat('#6299ac',{roughness:.35}))
  const skyline=new THREE.InstancedMesh(new THREE.BoxGeometry(),mat('#71899b'),38)
  resources.add(skyline.geometry);resources.add(skyline)
  const transform=new THREE.Matrix4()
  for(let i=0;i<38;i++){
    const height=2.2+Math.sin(i*74)**4*7
    transform.makeScale(1.4, height, 1.7).setPosition(-21+(i%3)*1.6,height/2-.4,12-i*1.45)
    skyline.setMatrixAt(i,transform)
  }
  scene.add(skyline)
  for(const x of[-3.35,3.35])for(const z of[-3.35,3.35]){box(x,.98,z,.16,1.56,.16,iron);box(x,1.13,z,.24,.82,.24,z>0?blue:gold)}
  const ropeGeometry=new THREE.CylinderGeometry(.024,.024,6.7,7);resources.add(ropeGeometry)
  for(const y of[.75,1.15,1.55])for(const side of[-1,1]){
    const horizontal=new THREE.Mesh(ropeGeometry,side===1?nearRope:chalk);horizontal.position.set(0,y,side*3.35);horizontal.rotation.z=Math.PI/2;scene.add(horizontal)
    const vertical=new THREE.Mesh(ropeGeometry,side===1?nearRope:chalk);vertical.position.set(side*3.35,y,0);vertical.rotation.x=Math.PI/2;scene.add(vertical)
  }
  for(const z of[-4,2]){box(-5.7,.48,z,.72,.12,3.0,wood);box(-6,.85,z,.1,.55,3,wood);for(const end of[-1.1,1.1])box(-5.7,.2,z+end,.45,.45,.1,iron)}
  for(let z=-8;z<=8;z+=2)box(-7.8,.6,z,.07,1.32,.07,iron)
  for(const y of[.45,1.24])box(-7.8,y,0,.055,.055,16,iron)
  scene.add(new THREE.HemisphereLight('#f1f5e6','#586a56',2.0))
  const sun=new THREE.DirectionalLight('#fff3db',2.2);sun.position.set(-8,15,9);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:-8,right:8,top:8,bottom:-8,near:1,far:35});sun.shadow.normalBias=.025;scene.add(sun)
  const loaded=await Promise.allSettled([createSportsActor({id:'player'}),createSportsActor({id:'park:jules'})])
  if(loaded.some(r=>r.status==='rejected')){
    for(const r of loaded)if(r.status==='fulfilled')r.value.dispose()
    for(const r of resources)r.dispose();scene.clear()
    throw new Error('The park sparring characters could not load.')
  }
  const people=loaded.map(r=>r.value);for(const person of people)scene.add(person.group)
  // Gloves get their own materials so they can glow without lighting the corner pads.
  const gloveMaterials=[mat('#1264c9',{roughness:.44}),mat('#ee8d24',{roughness:.44})]
  const gloves=people.map((person,i)=>makeGloves(person,scene,gloveMaterials[i],resources))
  const julesBase=new THREE.Color('#ee8d24'),julesDown=new THREE.Color('#8a6a4c'),windGlow=new THREE.Color('#ff6a00'),guardGlow=new THREE.Color('#3dff8a'),black=new THREE.Color('#000000')
  let playerFlash=0,playerFlashColor='#3dff8a'
  // Her habit, always on screen: jab, jab, body, with the next one lit.
  const rhythmMap=texture(384,64,()=>{})
  const rhythm=new THREE.Sprite(new THREE.SpriteMaterial({map:rhythmMap,depthTest:false,depthWrite:false,transparent:true}))
  resources.add(rhythm.material);camera.add(rhythm);rhythm.renderOrder=10
  let rhythmKey=''
  const ringGeometry=new THREE.RingGeometry(.43,.47,32);resources.add(ringGeometry)
  const markers=[blue,gold].map((_,i)=>{const material=new THREE.MeshBasicMaterial({color:i===0?'#81afe0':'#e4bd71',side:THREE.DoubleSide});resources.add(material);const mesh=new THREE.Mesh(ringGeometry,material);mesh.rotation.x=-Math.PI/2;mesh.position.y=.216;scene.add(mesh);return mesh})
  // One reusable card in camera space. Only repaint the texture when a
  // message changes; the small timer underneath is scaled geometrically.
  const cardMap=texture(512,104,()=>{})
  const card=new THREE.Sprite(new THREE.SpriteMaterial({map:cardMap,depthTest:false,depthWrite:false}))
  const meter=new THREE.Mesh(new THREE.PlaneGeometry(),new THREE.MeshBasicMaterial({depthTest:false,depthWrite:false,transparent:true}))
  resources.add(card.material);resources.add(meter.geometry);resources.add(meter.material)
  scene.add(camera);camera.add(card,meter);card.renderOrder=10;meter.renderOrder=11
  let previous='',flash='',until=0,flashColor=''
  const feedback=cue=>{
    const p=model.player,watch=mode==='watch'
    for(const e of model.events){
      if(e.type==='touch'){
        flash=e.who==='opponent'?'JULES  +1':e.points===2?'COUNTER  +2':'CLEAN TOUCH  +1'
        flashColor=e.who==='opponent'?'#ffc582':'#a9dbff';until=model.time+.72
      }else if(e.type==='guard'||e.type==='evade'||e.type==='miss'){
        flash=e.type==='miss'?'OUT OF REACH':e.type==='evade'?'GOOD FOOTWORK':e.timed?'GREAT TIMING':'BLOCKED'
        flashColor=e.timed?'#87f7bd':'#ffdf9a';until=model.time+(cue.counter?.18:.55)
      }
    }
    let label='',color='#f4f3eb',progress=0
    if(model.phase==='ready')label='BLUE   /   YOU'
    else if(cue.guardNow){
      label=p.stamina<12?'MOVE AWAY':p.guarding?'GUARD UP':watch?'TIMED GUARD':'GUARD NOW'
      color='#87f7bd';progress=cue.wind/.34
    }else if(cue.wind<Infinity){
      label=model.opponent.attack.kind==='body'?'LOW TOUCH':'JAB COMING';color='#ffd298'
    }else if(until>model.time){label=flash;color=flashColor}
    else if(cue.counter&&p.stamina>=26){
      label=cue.close?'COUNTER NOW':'STEP IN';color='#87f7bd';progress=(p.counterUntil-model.time)/.85
    }
    card.visible=!!label;meter.visible=progress>0
    if(!label)return
    if(previous!==label+color){
      const c=cardMap.image.getContext('2d')
      c.fillStyle='#112338';c.fillRect(0,0,512,104)
      c.fillStyle=color;c.font='900 53px Arial';c.textAlign='center';c.textBaseline='middle'
      c.fillText(label,256,53,466);previous=label+color;cardMap.needsUpdate=true
    }
    const half=Math.tan(camera.fov*Math.PI/360),width=Math.min(.45,half*camera.aspect*1.22)
    card.position.set(0,half-width*.155,-1);card.scale.set(width,width*104/512,1)
    meter.material.color.set(color)
    meter.position.set((progress-1)*width/2,card.position.y-width*.10,-1)
    meter.scale.set(width*progress,width*.019,1)
  }
  let finished=false,disposed=false
  const glow=(cue,dt)=>{
    const o=model.opponent,attack=o.attack&&!o.attack.resolved?o.attack:null,julesGlove=gloveMaterials[1]
    if(attack){
      const build=Math.min(1,attack.elapsed/attack.impactAt)
      julesGlove.color.copy(julesBase);julesGlove.emissive.copy(cue.guardNow?guardGlow:windGlow);julesGlove.emissiveIntensity=cue.guardNow?1:.15+.85*build
    }else if(cue.counter){julesGlove.color.copy(julesDown);julesGlove.emissive.copy(black)}
    else{julesGlove.color.copy(julesBase);julesGlove.emissive.copy(black)}
    for(const e of model.events){
      if(e.type==='guard'&&e.timed){playerFlash=.35;playerFlashColor='#3dff8a'}
      else if(e.type==='evade'){playerFlash=.35;playerFlashColor='#8fd8ff'}
      else if(e.type==='touch'&&e.who==='player'&&e.points===2){playerFlash=.4;playerFlashColor='#ffffff'}
    }
    playerFlash=Math.max(0,playerFlash-dt)
    const mine=gloveMaterials[0]
    mine.emissive.set(playerFlash>0?playerFlashColor:'#000000');mine.emissiveIntensity=playerFlash/.35
    const habit=boxingHabit(model),key=model.phase+habit.step
    rhythm.visible=model.phase==='round'
    if(rhythm.visible&&key!==rhythmKey){
      rhythmKey=key
      const c=rhythmMap.image.getContext('2d')
      c.clearRect(0,0,384,64);c.textAlign='center';c.textBaseline='middle';c.font='900 25px Arial'
      ;['JAB','JAB','BODY'].forEach((word,i)=>{
        const lit=i===habit.step,x=64+i*128
        c.fillStyle=lit?(i===2?'#ffb15c':'#ffd298'):'#11233899';c.beginPath();if(c.roundRect)c.roundRect(x-56,10,112,44,22);else c.rect(x-56,10,112,44);c.fill()
        c.fillStyle=lit?'#112338':'#c9d6df';c.fillText(word,x,33)
      })
      rhythmMap.needsUpdate=true
    }
    const half=Math.tan(camera.fov*Math.PI/360),width=Math.min(.3,half*camera.aspect*.8)
    rhythm.position.set(0,-half+width*.12,-1);rhythm.scale.set(width,width*64/384,1)
  }
  const pose=dt=>{
    const cue=boxingCue(model)
    feedback(cue)
    glow(cue,dt)
    for(const[i,fighter]of[model.player,model.opponent].entries()){
      if(dt===0)people[i].group.rotation.y=fighter.yaw
      gloves[i].reset();people[i].update(dt,{x:fighter.x,y:.21,z:fighter.z,yaw:fighter.yaw,speed:fighter.speed,state:fighter.speed>.15?'walk':'idle'});gloves[i].update(fighter,model.time,dt,i*Math.PI)
      markers[i].position.set(fighter.x,.216+i*.001,fighter.z)
      const telegraph=i===1&&fighter.attack&&!fighter.attack.resolved
      markers[i].material.color.set(telegraph?(cue.guardNow?'#76ffac':'#ff942e'):fighter.guarding?'#e7f2ff':i===0?(cue.counter?'#76ffac':'#7bc4ff'):'#ffc267')
      markers[i].scale.setScalar(telegraph?1+.65*cue.wind/fighter.attack.impactAt:1)
    }
  }
  pose(0)
  return {
    scene,camera,
    update(dt,input={}){
      if(finished||disposed||!Number.isFinite(dt)||dt<=0)return
      const movement=input.move||{x:0,z:0}
      const mx=Number.isFinite(movement.x)?movement.x:0,mz=Number.isFinite(movement.z)?movement.z:0
      const directed={...input,move:{x:mx*viewCos+mz*viewSin,z:-mx*viewSin+mz*viewCos}}
      stepBoxing(model,dt,mode==='watch'?boxingWatchInput(model):directed)
      for(const event of model.events){if(event.type==='bell')playSound('sports-bell');else if(event.type==='touch')playSound('boxing-touch');else if(event.type==='guard')playSound('boxing-guard');else if(event.type==='telegraph')playSound('ui-blip')}
      track(dt);pose(dt)
      if(model.phase==='done'){
        finished=true
        finish({completed:true,won:model.winner==='player',scoreFor:model.score.player,scoreAgainst:model.score.opponent,bestMetric:model.defenses+model.counters,message:model.winner==='draw'?'Jules: “Even round. Good work — touch gloves.”':model.winner==='player'?'Jules: “Clean touches and good timing. Your round.”':'Jules: “Good practice. Keep watching the wind-up.”'})
      }
    },
    hud(){return {
      title:mode==='practice'?'BOXING · FRIENDLY PRACTICE':mode==='watch'?'BOXING · WATCH THE TIMING':'BOXING · FIRST TO 9',
      bestMetric:model.defenses+model.counters,
      score:`YOU ${model.score.player} — ${model.score.opponent} JULES · ${mode==='practice'?'PRACTICE':Math.ceil(model.timeLeft)+'s'} · STAMINA ${Math.round(model.player.stamina)}%`,
      status:boxingAdvice(model),instruction:'Move with WASD or stick · Space to jab · E to guard · Q to counter after a timed guard or dodge.',
      primaryLabel:'JAB',secondaryLabel:'COUNTER',guardLabel:'GUARD',
    }},
    snapshot(){return structuredClone({...model,mode,inputBasis:{right:{x:viewCos,z:-viewSin},forward:{x:-viewSin,z:-viewCos}},riggedGloves:gloves.map(g=>g.status),advice:boxingAdvice(model)})},
    resize(value){frameCamera(value)},
    dispose(){if(disposed)return;disposed=true;for(const person of people)person.dispose();for(const resource of resources)resource.dispose();sun.shadow.map?.dispose();sun.shadow.mapPass?.dispose();scene.clear()},
  }
}
