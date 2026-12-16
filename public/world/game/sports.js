/** Optional park encounter and shared sports lifecycle. World state never moves into a match. */
import * as THREE from 'three'
import { state, data, bus } from '../engine/state.js'
import { resetInput } from '../engine/input.js'
import { unlockAudio, setAudioActive, updateAudio } from '../engine/audio.js'
import { makePed, animatePed } from '../gen/peds.js'
import { MeshBuilder } from '../gen/builder.js'
import { PARK_FENCES, PARK_BENCHES, PARK_LOCALS, parkColliders, createParkLocal, stepParkLocal } from './park-core.js'
import { classifySportIntent, emptySportsProgress, settleSportResult, sportChallenge, sportSeed, validateSportsProgress } from './sports-core.js'

const adapters=new Map()
let deps,root,menu,brief,stage,canvas,hud,reply,entry,choices,resultBox,controls,renderer,game=null,selected=null,mode='match',opened=false,generation=0,ended=false,lastClock=0,hostActive=true
let progress=emptySportsProgress(),lastResult=null,matchPaused=false,pauseButton,pauseOverlay
const touchButtons={primary:false,secondary:false,guard:false}
const touchOwners={primary:new Set(),secondary:new Set(),guard:new Set()}
let stickKnob
let lastHudSignature=''
const parkLocals=[]
const held=new Set(),input={move:{x:0,z:0},primaryPressed:false,primaryHeld:false,secondaryPressed:false,secondaryHeld:false,guardHeld:false,pointerAim:null},stick={id:null,x:0,z:0}
const cfg=()=>data.sports
const el=(tag,className,text)=>{const node=document.createElement(tag);if(className)node.className=className;if(text)node.textContent=text;return node}
const button=(text,fn)=>{const b=el('button','',text);b.type='button';b.addEventListener('click',fn);return b}
function resetControls(){held.clear();for(const owners of Object.values(touchOwners))owners.clear();touchButtons.primary=touchButtons.secondary=touchButtons.guard=false;stick.id=null;stick.x=0;stick.z=0;if(stickKnob)stickKnob.style.transform='translate(0, 0)';input.move={x:0,z:0};input.primaryPressed=input.primaryHeld=input.secondaryPressed=input.secondaryHeld=input.guardHeld=false;input.pointerAim=null;resetInput()}
export function registerSport(id,factory){adapters.set(id,factory);if(root)refreshChoices()}
export function initSports(options){
  deps=options
  state.sportsPlayingSound=false
  if(!document.querySelector('link[data-park-sports]')){const css=document.createElement('link');css.rel='stylesheet';css.href=new URL('./sports.css',import.meta.url).href;css.dataset.parkSports='';document.head.append(css)}
  buildUI();buildPark();lastClock=performance.now()
  document.addEventListener('visibilitychange',()=>{lastClock=performance.now();resetControls();if(opened)setAudioActive(hostActive&&!document.hidden&&state.sportsPlayingSound)})
  window.addEventListener('blur',resetControls)
  window.addEventListener('resize',resetControls)
  window.addEventListener('message',event=>{const m=event.data;if(event.source===window.parent&&event.origin===location.origin&&m&&Object.keys(m).length===2&&m.type==='raffi-world:activity'&&typeof m.active==='boolean'){hostActive=m.active;lastClock=performance.now();resetControls();if(opened)setAudioActive(hostActive&&!document.hidden&&state.sportsPlayingSound)}})
}
function buildUI(){
  root=el('section','park-sports hidden');root.id='park-sports';root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');root.setAttribute('aria-labelledby','park-sports-title')
  const card=el('div','sports-card'),top=el('header','sports-top'),title=el('h2','',cfg().title);title.id='park-sports-title';pauseButton=button('Pause · P',toggleSportPause);pauseButton.id='sports-pause';pauseButton.hidden=true;top.append(title,pauseButton,button('Back to the park ×',closeSports));card.append(top)
  menu=el('div','sports-menu');reply=el('p','sports-reply',cfg().offer);reply.setAttribute('aria-live','polite');choices=el('div','sports-choices');const form=el('form','sports-form'),label=el('label','','Talk to Jules');label.htmlFor='sports-intent';entry=el('input');entry.id='sports-intent';entry.maxLength=300;entry.autocomplete='off';entry.placeholder='Tennis, soccer, boxing — or ask a question';const send=el('button','','Say it');send.type='submit';form.append(label,entry,send);form.addEventListener('submit',event=>{event.preventDefault();chooseFromText(entry.value);entry.value=''});menu.append(el('p','sports-kicker','JULES · YOUR PARK REGULAR'),reply,choices,form)
  brief=el('div','sports-brief hidden');stage=el('div','sports-stage hidden');canvas=el('canvas');canvas.id='sports-view';canvas.tabIndex=0;canvas.setAttribute('aria-label','Park sports court.');stage.append(canvas);pauseOverlay=el('div','sports-pause-overlay hidden');pauseOverlay.append(el('strong','','MATCH PAUSED'),button('Resume match',toggleSportPause));stage.append(pauseOverlay)
  hud=el('div','sports-hud hidden');resultBox=el('div','sports-result hidden');controls=el('div','sports-controls hidden');const zone=el('div','sports-stick');zone.setAttribute('aria-label','Analog stick: drag to move sports player');stickKnob=el('span','sports-stick-knob','MOVE');zone.append(stickKnob)
  resultBox.setAttribute('aria-live', 'polite')
  const canControl=()=>opened&&game&&!ended&&!matchPaused&&mode!=='watch'&&hostActive&&!document.hidden
  const moveStick=event=>{
    const box=zone.getBoundingClientRect(),radius=box.width*.38
    let x=(event.clientX-box.x-box.width/2)/radius,z=(event.clientY-box.y-box.height/2)/radius
    const length=Math.hypot(x,z),amount=Math.max(0,(Math.min(length,1)-.12)/.88)
    stick.x=length?x/length*amount:0;stick.z=length?z/length*amount:0
    stickKnob.style.transform=`translate(${stick.x*radius}px, ${stick.z*radius}px)`
  }
  zone.addEventListener('pointerdown',event=>{event.preventDefault();if(!canControl()||stick.id!==null||event.button!==0)return;stick.id=event.pointerId;zone.setPointerCapture(event.pointerId);moveStick(event)})
  zone.addEventListener('pointermove',event=>{if(event.pointerId===stick.id&&canControl())moveStick(event)})
  const release=event=>{if(event.pointerId!==stick.id)return;stick.id=null;stick.x=0;stick.z=0;stickKnob.style.transform='translate(0, 0)'}
  for(const name of ['pointerup','pointercancel','lostpointercapture'])zone.addEventListener(name,release)
  const actions=el('div','sports-actions')
  for(const [id,label]of[['primary','PLAY'],['secondary','SECOND'],['guard','GUARD']]){
    const b=el('button','',label);b.type='button';b.dataset.sportControl=id
    b.addEventListener('pointerdown',event=>{event.preventDefault();if(!canControl()||event.button!==0)return;b.setPointerCapture(event.pointerId);if(!touchOwners[id].size&&id!=='guard')input[id+'Pressed']=true;touchOwners[id].add(event.pointerId);touchButtons[id]=true;void unlockAudio()})
    const off=event=>{touchOwners[id].delete(event.pointerId);touchButtons[id]=touchOwners[id].size>0}
    for(const name of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(name,off)
    actions.append(b)
  }
  controls.append(zone,actions)
  const foot=el('div','sports-footer');foot.append(button('Choose another game',showMenu));card.append(menu,brief,hud,stage,controls,resultBox,foot);root.append(card);document.body.append(root)
  canvas.addEventListener('pointerdown',event=>{const box=canvas.getBoundingClientRect();input.pointerAim={x:(event.clientX-box.x)/box.width*2-1,y:(event.clientY-box.y)/box.height*2-1};canvas.focus();void unlockAudio()})
  root.addEventListener('keydown',event=>{if(event.key!=='Tab')return;const list=[...root.querySelectorAll('button:not([disabled]),input,canvas')].filter(n=>n.getClientRects().length),i=list.indexOf(document.activeElement);if(event.shiftKey&&i<=0){event.preventDefault();list.at(-1)?.focus()}else if(!event.shiftKey&&i===list.length-1){event.preventDefault();list[0]?.focus()}})
  window.addEventListener('keydown',event=>{if(!opened)return;if(event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();closeSports();return}if(event.code==='KeyP'&&!['INPUT','TEXTAREA'].includes(event.target?.tagName)&&game&&!ended){event.preventDefault();event.stopImmediatePropagation();toggleSportPause();return}if(['INPUT','TEXTAREA','SELECT'].includes(event.target?.tagName))return;if(!game||ended||matchPaused)return;const key=event.code;if(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','KeyQ','KeyE'].includes(key)){event.preventDefault();event.stopImmediatePropagation();if(!event.repeat){if(key==='Space')input.primaryPressed=true;if(key==='KeyQ')input.secondaryPressed=true}held.add(key)}},true)
  window.addEventListener('keyup',event=>held.delete(event.code),true)
  new ResizeObserver(resize).observe(stage);refreshChoices()
}
function refreshChoices(){choices.replaceChildren();for(const[id,spec]of Object.entries(cfg()?.sports||{}))if(adapters.has(id))choices.append(button(spec.label,()=>showBriefing(id)));choices.append(button('Not today · leave',closeSports))}
function chooseFromText(text){const intent=classifySportIntent(text);if(intent.kind==='leave'){closeSports();return}if(intent.kind==='question'){reply.textContent=intent.id?cfg().sports[intent.id].description:cfg().offer;return}if(['play','practice','watch'].includes(intent.kind)&&adapters.has(intent.id)){showBriefing(intent.id,intent.kind==='play'?null:intent.kind);return}reply.textContent='Which one do you mean: tennis, soccer or boxing? Asking about a game does not start it.'}
function disposeGame(){generation++;matchPaused=false;pauseButton.hidden=true;pauseOverlay.classList.add('hidden');game?.dispose?.();game=null;ended=false;lastResult=null;lastHudSignature='';resetControls();state.sportsPlayingSound=false;if(opened)setAudioActive(false)}
function showMenu(){disposeGame();menu.classList.remove('hidden');brief.classList.add('hidden');stage.classList.add('hidden');hud.classList.add('hidden');controls.classList.add('hidden');resultBox.classList.add('hidden');reply.textContent=cfg().offer;refreshChoices();entry.focus()}
function showBriefing(id, preferred = null) {
  disposeGame()
  selected = id
  menu.classList.add('hidden')
  brief.classList.remove('hidden')
  for (const panel of [stage, hud, controls, resultBox]) panel.classList.add('hidden')
  const spec = cfg().sports[id], record = progress[id]
  const { previous, target } = sportChallenge(record)
  const best = record.played ? `Best ${previous} · ` : ''
  brief.replaceChildren(el('h3', '', spec.label), el('p', '', spec.description),
    el('p', 'sports-target', `${spec.metric} · ${best}Aim for ${target}`))
  if (record.played) brief.append(el('p', 'sports-memory', record.lastWon
    ? 'Jules remembers your last win. “Ready for another?”'
    : 'Jules remembers the last match. “Want a practice round first?”'))
  const row = el('div', 'sports-choices')
  for (const [kind, label] of [['practice', 'Practice'], ['match', 'Play short match'], ['watch', 'Watch first']]) {
    row.append(button(label, () => startSport(id, kind)))
  }
  row.append(button('Not now', showMenu))
  brief.append(row, el('p', 'sports-note', 'Only finished matches count toward your record. Leave anytime.'))
  row.querySelector('button')?.focus()
  if (preferred) void startSport(id, preferred)
}

async function startSport(id, kind) {
  disposeGame()
  selected = id
  mode = kind
  const token = generation
  brief.classList.remove('hidden')
  brief.replaceChildren(el('p', '', 'Setting up the court…'))
  for (const panel of [menu, resultBox, hud, controls]) panel.classList.add('hidden')
  stage.classList.remove('hidden')
  try {
    if (!renderer) {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
      renderer.setPixelRatio(Math.min(1.5, devicePixelRatio || 1))
      renderer.outputColorSpace = THREE.SRGBColorSpace
      renderer.shadowMap.enabled = true
      renderer.shadowMap.type = THREE.PCFSoftShadowMap
    }
    resize()
    const loaded = await adapters.get(id)({
      aspect: stage.clientWidth / Math.max(1, stage.clientHeight), mode: kind, seed: sportSeed(progress[id]),
      finish: result => finishSport(token, id, result),
      playSound: name => { if (token === generation && opened) bus.emit('sfx', name) },
    })
    if (token !== generation || !opened) { loaded?.dispose?.(); return }
    game = loaded
    pauseButton.hidden = false
    pauseButton.textContent = 'Pause · P'
    brief.classList.add('hidden')
    hud.classList.remove('hidden')
    controls.classList.toggle('hidden', kind === 'watch')
    const view = game.hud()
    refreshHud(view)
    const help = kind === 'watch' ? 'Watching' : view.instruction
    canvas.setAttribute('aria-label', `${cfg().sports[id].label}. ${help}. P to pause. Escape to leave.`)
    state.sportsPlayingSound = true
    setAudioActive(hostActive && !document.hidden)
    lastClock = performance.now()
    resize()
    void unlockAudio()
    root.querySelector('.sports-card').scrollTop = 0
    canvas.focus({ preventScroll: true })
    if (kind !== 'match') {
      const b = button(kind === 'watch' ? 'Join the match' : 'Start a match', () => startSport(id, 'match'))
      b.dataset.sportJoin = ''
      resultBox.replaceChildren(b)
      resultBox.classList.remove('hidden')
    }
  } catch {
    if (token === generation) {
      disposeGame()
      brief.classList.remove('hidden')
      stage.classList.add('hidden')
      brief.replaceChildren(el('p', '', 'That court could not open. Your city progress is safe.'), button('Choose another game', showMenu))
    }
  }
}

function finishSport(token, id, result) {
  const settled = settleSportResult(progress,{token,generation,opened,ended,mode,id},result)
  if (!settled.accept) return
  ended = true
  pauseButton.hidden = true
  lastResult = { ...result }
  resetControls()
  controls.classList.add('hidden')
  hud.classList.add('hidden')
  resultBox.replaceChildren(el('h3', '', result.message || 'Good game'),
    el('p', 'sports-score', `${result.scoreFor ?? 0} — ${result.scoreAgainst ?? 0}`))
  if (settled.record) {
    const goal = sportChallenge(progress[id], result.bestMetric)
    const mark = goal.improved ? 'New best · ' : ''
    const previous = progress[id].played ? ` · Previous best ${goal.previous}` : ''
    resultBox.append(el('p', 'sports-target', `${mark}${cfg().sports[id].metric} ${goal.current}${previous} · Aim for ${goal.next} next time`))
    progress = settled.state
    if (settled.newMedal) resultBox.append(el('p', 'sports-medal', 'FIRST WIN · PARK MEDAL EARNED'))
    bus.emit('sports-checkpoint', { id, won: result.won })
  }
  resultBox.append(button('Rematch', () => startSport(id, mode)), button('Back to Jules', () => showBriefing(id)), button('Return to the park', closeSports))
  resultBox.classList.remove('hidden')
  resultBox.querySelector('button')?.focus()
}
export function toggleSportPause(){if(!game||ended)return;matchPaused=!matchPaused;resetControls();lastClock=performance.now();pauseOverlay.classList.toggle('hidden',!matchPaused);pauseButton.textContent=matchPaused?'Resume · P':'Pause · P';state.sportsPlayingSound=!matchPaused;setAudioActive(!matchPaused&&hostActive&&!document.hidden);if(matchPaused)pauseOverlay.querySelector('button').focus();else canvas.focus()}
function resize(){if(!renderer||!stage)return;const w=Math.max(1,stage.clientWidth),h=Math.max(1,stage.clientHeight);renderer.setSize(w,h,false);game?.resize?.(w/h);if(game&&matchPaused)renderer.render(game.scene,game.camera)}
export function sportsContext(){if(!deps||opened||state.mode==='vehicle'||state.interior||state.mission.active)return null;const host=cfg().host;if(Math.hypot(state.player.x-host.at.x,state.player.z-host.at.z)>host.radius)return null;return {x:host.at.x,z:host.at.z,radius:host.radius,label:'PLAY',prompt:'Talk to Jules · park games',kind:'sports',key:'E',target:host}}
export function openSports(){if(!sportsContext())return false;opened=true;deps.onOpen?.();root.classList.remove('hidden');showMenu();lastClock=performance.now();return true}
export function closeSports(){if(!opened)return;opened=false;disposeGame();root.classList.add('hidden');deps.onClose?.();document.getElementById('view')?.focus({preventScroll:true})}
export const isSportsOpen=()=>opened
function refreshHud(view = game.hud()) {
  const signature = JSON.stringify(view)
  if (signature === lastHudSignature) return
  lastHudSignature = signature
  hud.replaceChildren(el('strong', '', view.title), el('span', 'sports-score', view.score))
  if (mode === 'match') {
    const { current, target, improved } = sportChallenge(progress[selected], view.bestMetric)
    const pace = improved ? 'Goal met' : 'Aim for ' + target
    hud.append(el('span', 'sports-target', `${cfg().sports[selected].metric} ${current} · ${pace}`))
  }
  hud.append(el('p', '', view.status), el('small', '', view.instruction))
  for (const id of ['primary', 'secondary', 'guard']) {
    const b = controls.querySelector(`[data-sport-control=${id}]`), label = view[id + 'Label']
    b.textContent = label || ''
    b.hidden = !label
  }
}

export function updateSports() {
  const now = performance.now(), dt = Math.min(.05, Math.max(0, (now - lastClock) / 1000))
  lastClock = now
  if (!state.paused && !document.hidden && hostActive) updateParkLocals(dt)
  if (opened && game) updateAudio()
  if (!opened || !game || !hostActive || document.hidden || matchPaused) return
  if (!ended) {
    const x = stick.x + (held.has('KeyD') || held.has('ArrowRight') ? 1 : 0) - (held.has('KeyA') || held.has('ArrowLeft') ? 1 : 0)
    const z = stick.z + (held.has('KeyS') || held.has('ArrowDown') ? 1 : 0) - (held.has('KeyW') || held.has('ArrowUp') ? 1 : 0)
    const length = Math.max(1, Math.hypot(x, z))
    input.move = { x: x / length, z: z / length }
    input.primaryHeld = held.has('Space') || touchButtons.primary
    input.secondaryHeld = held.has('KeyQ') || touchButtons.secondary
    input.guardHeld = held.has('KeyE') || touchButtons.guard
    game.update(dt, input)
    input.primaryPressed = input.secondaryPressed = false
    if (!ended) refreshHud()
  }
  renderer.render(game.scene, game.camera)
}
export const sportsProgressSnapshot=()=>structuredClone(progress)
export function restoreSportsProgress(value){const valid=validateSportsProgress(value);if(valid.ok){closeSports();progress=valid.state}return valid.ok}
export function sportsSnapshot(){return {open:opened,selected,mode,ended,paused:matchPaused,progress:sportsProgressSnapshot(),result:lastResult,game:game?.snapshot?.()||null,graphics:renderer?{...renderer.info.memory,programs:renderer.info.programs?.length||0}:null}}

function buildPark(){
  if(!deps.scene||!deps.materials||!deps.atlas)return
  const b=new MeshBuilder(data.blocks.vertexLighting,deps.atlas),white=deps.atlas.uv('white')
  const box=o=>b.box({...o,rect:white}),plane=o=>b.plane({...o,rect:white})
  plane({x:-350,y:.32,z:-421,w:12,d:25,color:'#39715a'});plane({x:-350,y:.325,z:-421,w:8.2,d:20,color:'#477e9b'})
  for(const x of [-354.1,-350,-345.9])box({x,y:.334,z:-421,w:.06,h:.01,d:20,color:'#f1eee2'})
  for(const z of [-431,-427,-421,-415,-411])box({x:-350,y:.335,z,w:8.2,h:.01,d:.06,color:'#f1eee2'})
  for(const x of [-354.8,-345.2])box({x,y:.85,z:-421,w:.12,h:1.1,d:.12,color:'#d4d2c8'})
  for(let x=-354.5;x<=-345.5;x+=.35)box({x,y:.74,z:-421,w:.015,h:.85,d:.015,color:'#33443b'})
  plane({x:-310,y:.323,z:-422,w:30,d:22,color:'#547b4c'});for(const x of [-325,-295])box({x,y:.336,z:-422,w:.08,h:.01,d:22,color:'#e9e9da'});for(const z of [-433,-411])box({x:-310,y:.336,z,w:30,h:.01,d:.08,color:'#e9e9da'});box({x:-310,y:.34,z:-422,w:.06,h:.01,d:22,color:'#e9e9da'})
  for(const x of [-325,-295]){for(const z of [-425,-419])box({x,y:1.2,z,w:.14,h:2.1,d:.14,color:'#e0e2d9'});box({x,y:2.25,z:-422,w:.14,h:.14,d:6,color:'#e0e2d9'})}
  plane({x:-280,y:.34,z:-420,w:7,d:7,color:'#647f89'});for(const x of [-283.5,-276.5])for(const z of [-423.5,-416.5])box({x,y:1.05,z,w:.17,h:1.4,d:.17,color:'#465769'})
  const fenceLines=[]
  for(const f of PARK_FENCES){
    const dx=f.x2-f.x1,dz=f.z2-f.z1,length=Math.hypot(dx,dz),count=Math.ceil(length/3)
    for(let i=0;i<=count;i++){const t=i/count;box({x:f.x1+dx*t,y:1.13,z:f.z1+dz*t,w:.085,h:1.6,d:.085,color:'#586b5b'})}
    for(const y of [.4,1.87])box({x:(f.x1+f.x2)/2,y,z:(f.z1+f.z2)/2,w:Math.abs(dx)||.045,h:.045,d:Math.abs(dz)||.045,color:'#6e8173'})
    const cells=Math.ceil(length/.25)
    for(let i=0;i<=cells;i++){const t=i/cells,x=f.x1+dx*t,z=f.z1+dz*t;fenceLines.push(x,.43,z,x,1.83,z)}
    for(let y=.45;y<1.84;y+=.25)fenceLines.push(f.x1,y,f.z1,f.x2,y,f.z2)
  }
  for(const{x,z}of PARK_BENCHES){box({x,y:.72,z,w:3.1,h:.15,d:.7,color:'#7b6248'});box({x,y:1.05,z:z+.32,w:3.1,h:.65,d:.1,color:'#7b6248'});for(const dx of [-1.12,1.12])box({x:x+dx,y:.49,z,w:.12,h:.4,d:.56,color:'#4b5549'})}
  const wireGeometry=new THREE.BufferGeometry();wireGeometry.setAttribute('position',new THREE.Float32BufferAttribute(fenceLines,3));const wire=new THREE.LineSegments(wireGeometry,new THREE.LineBasicMaterial({color:'#71816f',transparent:true,opacity:.55}));wire.name='park-fence-wire';deps.scene.add(wire)
  deps.collision?.addAll(parkColliders())
  const mesh=new THREE.Mesh(b.build(),deps.materials.opaque);mesh.name='park-sports-courts';mesh.receiveShadow=true;deps.scene.add(mesh)
  const actorScene=deps.actorScene||deps.scene.parent||deps.scene
  const host=makePed(data.npcs,'commuter',state.seed+':park:jules',deps.materials.actor,deps.atlas,data.blocks.vertexLighting);host.position.set(cfg().host.at.x,.32,cfg().host.at.z);Object.assign(host.userData,{npcId:cfg().host.id,appearanceId:'june',activityRole:'park-host',locomotionStyle:'relaxed',conversationCharacter:true});host.name='ped:park-jules';actorScene.add(host)
  for(const spec of PARK_LOCALS){const ped=makePed(data.npcs,spec.archetype,state.seed+':'+spec.id,deps.materials.actor,deps.atlas,data.blocks.vertexLighting);const run=createParkLocal(spec);Object.assign(ped.userData,{npcId:spec.id,appearanceId:spec.appearanceId,activityRole:spec.role,locomotionStyle:spec.locomotionStyle});ped.name='ped:'+spec.id;ped.position.set(run.x,.34,run.z);ped.rotation.y=run.yaw;actorScene.add(ped);parkLocals.push({ped,spec,run})}
  const signCanvas=document.createElement('canvas');signCanvas.width=768;signCanvas.height=256;const paint=signCanvas.getContext('2d');paint.fillStyle='#234939';paint.fillRect(0,0,768,256);paint.strokeStyle='#cfddc6';paint.lineWidth=8;paint.strokeRect(10,10,748,236);paint.fillStyle='#f0eedb';paint.textAlign='center';paint.font='600 40px system-ui';paint.fillText('WATERFRONT PICKUP',384,76);paint.font='27px system-ui';paint.fillText('TENNIS    •    SOCCER    •    FRIENDLY SPARRING',384,133);paint.font='25px system-ui';paint.fillText('All levels welcome · Talk to Jules',384,194);const texture=new THREE.CanvasTexture(signCanvas);texture.colorSpace=THREE.SRGBColorSpace;const sign=new THREE.Mesh(new THREE.PlaneGeometry(5.4,1.8),new THREE.MeshBasicMaterial({map:texture,side:THREE.DoubleSide}));sign.position.set(-318.3,2.2,-405.9);sign.name='park-welcome-sign';deps.scene.add(sign)
}
function updateParkLocals(dt){for(const local of parkLocals){const{ped,spec,run}=local;stepParkLocal(run,spec,dt);ped.position.set(run.x,.34,run.z);ped.rotation.y=run.yaw;animatePed(ped,data.npcs,run.action,dt,run.speed)}}
export const parkSnapshot=()=>parkLocals.map(({ped,spec,run})=>({id:spec.id,appearanceId:ped.userData.appearanceId,role:spec.role,...run}))
