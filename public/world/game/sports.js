/** Optional park encounter and shared sports lifecycle. World state never moves into a match. */
import * as THREE from 'three'
import { state, data, bus, device } from '../engine/state.js'
import { courtBuffer } from '../engine/quality-core.js'
import { resetInput } from '../engine/input.js'
import { unlockAudio, setAudioActive, updateAudio } from '../engine/audio.js'
import { makePed, animatePed } from '../gen/peds.js'
import { MeshBuilder } from '../gen/builder.js'
import { PARK_FENCES, PARK_BENCHES, PARK_LOCALS, parkColliders, createParkLocal, stepParkLocal } from './park-core.js'
import { parkWords, boxingLadder, classifySportIntent, emptySportsProgress, knownCombos, settleSportResult, sportChallenge, sportSeed, validateSportsProgress } from './sports-core.js'
import { BOXERS, COMBOS } from './sports-boxing-core.js'
import { TENNIS_RIVALS, tennisLadder } from './sports-tennis-ladder-core.js'

const adapters=new Map()
let deps,root,menu,brief,stage,canvas,hud,reply,entry,choices,resultBox,controls,renderer,game=null,selected=null,mode='match',opened=false,generation=0,ended=false,lastClock=0,hostActive=true
let progress=emptySportsProgress(),lastResult=null,matchPaused=false,pauseButton,pauseOverlay
const touchButtons={primary:false,secondary:false,special:false,guard:false}
const touchOwners={primary:new Set(),secondary:new Set(),special:new Set(),guard:new Set()}
let rung=null,board,legend,again
let tennisRung = null
let stickKnob
let lastHudSignature=''
const parkLocals=[]
const held=new Set(),input={move:{x:0,z:0},primaryPressed:false,primaryHeld:false,secondaryPressed:false,secondaryHeld:false,specialPressed:false,guardHeld:false,pointerAim:null},stick={id:null,x:0,z:0}
const cfg=()=>data.sports
const el=(tag,className,text)=>{const node=document.createElement(tag);if(className)node.className=className;if(text)node.textContent=text;return node}
const button=(text,fn)=>{const b=el('button','',text);b.type='button';b.addEventListener('click',fn);return b}
function resetControls(){held.clear();for(const owners of Object.values(touchOwners))owners.clear();touchButtons.primary=touchButtons.secondary=touchButtons.special=touchButtons.guard=false;stick.id=null;stick.x=0;stick.z=0;if(stickKnob)stickKnob.style.transform='translate(0, 0)';input.move={x:0,z:0};input.primaryPressed=input.primaryHeld=input.secondaryPressed=input.secondaryHeld=input.specialPressed=input.guardHeld=false;input.pointerAim=null;resetInput()}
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
  const card=el('div','sports-card'),top=el('header','sports-top'),title=el('h2','',cfg().title);title.id='park-sports-title';pauseButton=button(device.touch ? 'Pause' : 'Pause · P',toggleSportPause);pauseButton.id='sports-pause';pauseButton.hidden=true;again=button('Choose another game',showMenu);again.hidden=true;top.append(title,again,pauseButton,button('Back to the park ×',closeSports));card.append(top)
  menu=el('div','sports-menu');reply=el('p','sports-reply',cfg().offer);reply.setAttribute('aria-live','polite');choices=el('div','sports-choices');const form=el('form','sports-form'),label=el('label','','Talk to Jules');label.htmlFor='sports-intent';entry=el('input');entry.id='sports-intent';entry.maxLength=300;entry.autocomplete='off';entry.placeholder='Tennis, soccer, boxing — or ask a question';const send=el('button','','Say it');send.type='submit';form.append(label,entry,send);form.addEventListener('submit',event=>{event.preventDefault();chooseFromText(entry.value);entry.value=''});menu.append(el('p','sports-kicker','JULES · YOUR PARK REGULAR'),reply,choices,form)
  brief=el('div','sports-brief hidden');stage=el('div','sports-stage hidden');canvas=el('canvas');canvas.id='sports-view';canvas.tabIndex=0;canvas.setAttribute('aria-label','Park sports court.');stage.append(canvas);pauseOverlay=el('div','sports-pause-overlay hidden');pauseOverlay.append(el('strong','','MATCH PAUSED'),button('Resume match',toggleSportPause));stage.append(pauseOverlay)
  hud=el('div','sports-hud hidden');stage.append(hud);buildBoard();legend=el('div','sports-keys hidden');resultBox=el('div','sports-result hidden');controls=el('div','sports-controls hidden');const zone=el('div','sports-stick');zone.setAttribute('aria-label','Analog stick: drag to move sports player');stickKnob=el('span','sports-stick-knob','MOVE');zone.append(stickKnob)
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
  for(const [id,label]of[['guard','GUARD'],['primary','PLAY'],['special','THIRD'],['secondary','SECOND']]){
    const b=el('button','',label);b.type='button';b.dataset.sportControl=id
    b.addEventListener('pointerdown',event=>{event.preventDefault();if(!canControl()||event.button!==0)return;b.setPointerCapture(event.pointerId);if(!touchOwners[id].size&&id!=='guard')input[id+'Pressed']=true;touchOwners[id].add(event.pointerId);touchButtons[id]=true;void unlockAudio()})
    const off=event=>{touchOwners[id].delete(event.pointerId);touchButtons[id]=touchOwners[id].size>0}
    for(const name of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(name,off)
    actions.append(b)
  }
  controls.append(zone,actions)
  card.append(menu,brief,stage,legend,controls,resultBox);root.append(card);document.body.append(root)
  canvas.addEventListener('pointerdown',event=>{const box=canvas.getBoundingClientRect();input.pointerAim={x:(event.clientX-box.x)/box.width*2-1,y:(event.clientY-box.y)/box.height*2-1};canvas.focus();void unlockAudio()})
  root.addEventListener('keydown',event=>{if(event.key!=='Tab')return;const list=[...root.querySelectorAll('button:not([disabled]),input,canvas')].filter(n=>n.getClientRects().length),i=list.indexOf(document.activeElement);if(event.shiftKey&&i<=0){event.preventDefault();list.at(-1)?.focus()}else if(!event.shiftKey&&i===list.length-1){event.preventDefault();list[0]?.focus()}})
  window.addEventListener('keydown',event=>{if(!opened)return;if(event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();closeSports();return}if(event.code==='KeyP'&&!['INPUT','TEXTAREA'].includes(event.target?.tagName)&&game&&!ended){event.preventDefault();event.stopImmediatePropagation();toggleSportPause();return}if(['INPUT','TEXTAREA','SELECT'].includes(event.target?.tagName))return;if(!game||ended||matchPaused)return;const key=event.code;if(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','KeyQ','KeyE','KeyF','KeyJ','KeyK','KeyL'].includes(key)){event.preventDefault();event.stopImmediatePropagation();if(!event.repeat){if(key==='Space'||key==='KeyJ')input.primaryPressed=true;if(key==='KeyQ'||key==='KeyL')input.secondaryPressed=true;if(key==='KeyF'||key==='KeyK')input.specialPressed=true}held.add(key)}},true)
  window.addEventListener('keyup',event=>held.delete(event.code),true)
  new ResizeObserver(resize).observe(stage);refreshChoices()
}
function refreshChoices(){choices.replaceChildren();for(const[id,spec]of Object.entries(cfg()?.sports||{}))if(adapters.has(id))choices.append(button(spec.label,()=>showBriefing(id)));choices.append(button('Not today · leave',closeSports))}
function chooseFromText(text){const intent=classifySportIntent(text);if(intent.kind==='leave'){closeSports();return}if(intent.kind==='question'){reply.textContent=intent.id?cfg().sports[intent.id].description:cfg().offer;return}if(['play','practice','watch'].includes(intent.kind)&&adapters.has(intent.id)){showBriefing(intent.id,intent.kind==='play'?null:intent.kind);return}reply.textContent='Which one do you mean: tennis, soccer or boxing? Asking about a game does not start it.'}
function playing(on,done=false){const card=root.querySelector('.sports-card');card.classList.toggle('playing',on);card.classList.toggle('done',done);again.hidden=!on;if(!on)legend.classList.add('hidden')}
function disposeGame(){playing(false);generation++;matchPaused=false;pauseButton.hidden=true;pauseOverlay.classList.add('hidden');game?.dispose?.();game=null;ended=false;lastResult=null;lastHudSignature='';resetControls();state.sportsPlayingSound=false;if(opened)setAudioActive(false)}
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
  brief.replaceChildren(el('h3', '', spec.label), el('p', '', parkWords(spec.description, device.touch)),
    el('p', 'sports-target', `${spec.metric} · ${best}Aim for ${target}`))
  if (id === 'boxing') brief.append(partnerPicker(record), comboBook(record))
  if (id === 'tennis') brief.append(tennisPicker(record))
  if (record.played) brief.append(el('p', 'sports-memory', record.lastWon
    ? 'Jules remembers your last win. “Ready for another?”'
    : 'Jules remembers the last match. “Want a practice round first?”'))
  const row = el('div', 'sports-choices')
  for (const [kind, label] of [['practice', 'Practice'], ['match', 'Play short match'], ['watch', 'Watch first']]) {
    row.append(button(label, () => startSport(id, kind)))
  }
  row.append(button('Not now', showMenu))
  brief.append(row, el('p', 'sports-note', 'Only finished matches count toward your record. Leave anytime.'))
  row.querySelector('button')?.focus({ preventScroll: true })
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
      renderer.outputColorSpace = THREE.SRGBColorSpace
      renderer.shadowMap.type = THREE.PCFSoftShadowMap
    }
    resize()
    const loaded = await adapters.get(id)({
      aspect: stage.clientWidth / Math.max(1, stage.clientHeight), mode: kind, seed: sportSeed(progress[id]),
      ...(id === 'boxing' ? { rung, champion: boxingLadder(progress.boxing) >= BOXERS.length } : {}),
      ...(id === 'tennis' ? { rung: tennisRung } : {}),
      feel,
      finish: result => finishSport(token, id, result),
      playSound: name => { if (token === generation && opened) bus.emit('sfx', name) },
    })
    if (token !== generation || !opened) { loaded?.dispose?.(); return }
    game = loaded
    pauseButton.hidden = false
    pauseButton.textContent = device.touch ? 'Pause' : 'Pause · P'
    brief.classList.add('hidden')
    stage.dataset.sport = id
    playing(true)
    hud.classList.remove('hidden')
    legend.classList.toggle('hidden', device.touch || kind === 'watch')
    controls.classList.toggle('hidden', kind === 'watch')
    const view = game.hud()
    legend.replaceChildren(...(view.keys || []).map(([key, what]) => { const item = el('span'); item.append(el('kbd', '', key), document.createTextNode(' ' + what)); return item }))
    refreshHud(view)
    const help = kind === 'watch' ? 'Watching' : view.instruction
    const sport = cfg().sports[id]
    canvas.setAttribute('aria-label', device.touch
      ? `${sport.label}. ${kind === 'watch' ? 'Watching' : parkWords(sport.description, true)}`
      : `${sport.label}. ${help}. P to pause. Escape to leave.`)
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
  legend.classList.add('hidden')
  playing(true, true)
  resultBox.replaceChildren(el('h3', '', result.message || 'Good game'),
    el('p', 'sports-score', `${result.scoreFor ?? 0} — ${result.scoreAgainst ?? 0}`))
  if (settled.record) {
    const prior = progress[id]
    const goal = sportChallenge(progress[id], result.bestMetric)
    const mark = goal.improved ? 'New best · ' : ''
    const previous = progress[id].played ? ` · Previous best ${goal.previous}` : ''
    resultBox.append(el('p', 'sports-target', `${mark}${cfg().sports[id].metric} ${goal.current}${previous} · Aim for ${goal.next} next time`))
    progress = settled.state
    if (id === 'boxing') resultBox.append(...boxingNews(prior, progress.boxing, result))
    if (id === 'tennis') tennisNews(prior, progress.tennis, result)
    if (settled.newMedal) resultBox.append(el('p', 'sports-medal', 'FIRST WIN · PARK MEDAL EARNED'))
    bus.emit('sports-checkpoint', { id, won: result.won })
  }
  const beaten = id === 'boxing' && mode === 'match' && result.won && BOXERS[result.rung + 1]
  if (beaten) resultBox.append(button(`Next: ${beaten.name}`, () => { rung = result.rung + 1; showBriefing(id) }))
  resultBox.append(button('Rematch', () => startSport(id, mode)), button('Back to Jules', () => showBriefing(id)), button('Return to the park', closeSports))
  resultBox.classList.remove('hidden')
  resultBox.querySelector('button')?.focus()
}
export function toggleSportPause(){if(!game||ended)return;matchPaused=!matchPaused;resetControls();lastClock=performance.now();pauseOverlay.classList.toggle('hidden',!matchPaused);pauseButton.textContent=(matchPaused?'Resume':'Pause')+(device.touch?'':' · P');state.sportsPlayingSound=!matchPaused;setAudioActive(!matchPaused&&hostActive&&!document.hidden);if(matchPaused)pauseOverlay.querySelector('button').focus();else canvas.focus()}
function resize() {
  if (!renderer || !stage) return
  const w = stage.clientWidth, h = stage.clientHeight
  if (!w || !h) return
  const buffer = courtBuffer(w, h, window.devicePixelRatio || 1, deps.getQuality())
  // Tennis and soccer retain their ground contact marks without a second
  // pass over the scene. Court lines still use antialiasing on every tier.
  renderer.shadowMap.enabled = buffer.shadows
  if (canvas.width !== buffer.width || canvas.height !== buffer.height) {
    renderer.setSize(buffer.width, buffer.height, false)
  }
  // Keep the camera and touch placement in the same CSS coordinate system.
  game?.resize?.(w / h)
  if (game && matchPaused) renderer.render(game.scene, game.camera)
}
export function sportsContext(){if(!deps||opened||state.mode==='vehicle'||state.interior||state.mission.active)return null;const host=cfg().host;if(Math.hypot(state.player.x-host.at.x,state.player.z-host.at.z)>host.radius)return null;return {x:host.at.x,z:host.at.z,radius:host.radius,label:'PLAY',prompt:'Talk to Jules · park games',kind:'sports',key:'E',target:host}}
export function openSports(){if(!sportsContext())return false;opened=true;deps.onOpen?.();root.classList.remove('hidden');showMenu();lastClock=performance.now();return true}
export function closeSports(){if(!opened)return;opened=false;disposeGame();root.classList.add('hidden');deps.onClose?.();document.getElementById('view')?.focus({preventScroll:true})}
export const isSportsOpen=()=>opened
// The scoreboard sits on the picture. Its parts are built once and only written
// to when something on them changes.
function buildBoard() {
  const side = name => {
    const box = el('div', 'sports-side ' + name), who = el('span', 'sports-name'), score = el('strong', 'sports-points')
    const bar = el('span', 'sports-bar'), fill = el('i')
    bar.append(fill); box.append(who, score, bar)
    return { box, who, score, bar, fill }
  }
  board = {
    row: el('div', 'sports-board'), left: side('left'), right: side('right'), clock: el('span', 'sports-clock'),
    strip: el('div', 'sports-strip'), toast: el('div', 'sports-toast'), cue: el('div', 'sports-cue'), cueText: el('strong'), cueSmall: el('small'), cueBar: el('i'),
    foot: el('div', 'sports-foot'), status: el('p', 'sports-status'), target: el('span', 'sports-target'), plain: el('span', 'sports-score'), keep: {},
  }
  board.row.append(board.left.box, board.clock, board.right.box)
  board.cue.append(board.cueText, board.cueSmall, board.cueBar)
  board.foot.append(board.status, board.target)
  hud.append(board.row, board.plain, board.strip, board.toast, board.cue, board.foot)
}
const changed = (key, value) => board.keep[key] !== value && (board.keep[key] = value, true)
function write(node, key, value) { if (changed(key, value)) node.textContent = value }
function refreshHud(view = game.hud()) {
  const signature = JSON.stringify(view)
  if (signature === lastHudSignature) return
  lastHudSignature = signature
  const { left, right, clock } = view.board || {}
  for (const [name, value] of [['left', left], ['right', right]]) {
    const part = board[name]
    if (!value) continue
    write(part.who, name + 'who', value.name); write(part.score, name + 'score', String(value.score))
    if (changed(name + 'color', value.color || '')) part.box.style.setProperty('--side', value.color || '#9fc7b4')
    part.bar.hidden = value.bar == null
    if (value.bar != null && changed(name + 'bar', value.bar)) part.fill.style.transform = `scaleX(${value.bar / 100})`
    part.bar.classList.toggle('low', !!value.low)
  }
  write(board.plain, 'plain', view.score)
  board.clock.hidden = !clock; write(board.clock, 'clock', clock || '')
  if (changed('strip', JSON.stringify(view.strip || null))) {
    board.strip.replaceChildren(...(view.strip || []).map(item => el('span', (item.on ? 'on ' : '') + (item.hot ? 'hot' : ''), item.label)))
  }
  const { cue, toast } = view
  board.cue.hidden = !cue
  if (cue) {
    write(board.cueText, 'cue', cue.text); write(board.cueSmall, 'cuesmall', cue.small || '')
    if (changed('tone', cue.tone)) board.cue.dataset.tone = cue.tone
    board.cueBar.hidden = !(cue.fill > 0)
    if (cue.fill > 0) board.cueBar.style.transform = `scaleX(${Math.min(1, cue.fill).toFixed(3)})`
  }
  board.toast.hidden = !toast
  if (changed('toast', toast ? toast.text + toast.small : '') && toast) board.toast.replaceChildren(el('strong', '', toast.text), el('small', '', toast.small))
  write(board.status, 'status', parkWords(view.status, device.touch))
  if (mode === 'match') {
    const { current, target, improved } = sportChallenge(progress[selected], view.bestMetric)
    write(board.target, 'target', `${cfg().sports[selected].metric} ${current} · ${improved ? 'Goal met' : 'Aim for ' + target}`)
  } else write(board.target, 'target', view.title)
  for (const id of ['primary', 'secondary', 'special', 'guard']) {
    const b = controls.querySelector(`[data-sport-control=${id}]`), label = view[id + 'Label'] || ''
    if (b.textContent !== label) b.textContent = label
    b.hidden = !label
  }
}

/** A tick you can feel, on phones that have one and only once they have been touched. */
function feel(ms) {
  if (matchMedia('(pointer: coarse)').matches && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(ms)
}

function tennisPicker(record) {
  const beaten = tennisLadder(record), open = Math.min(beaten, TENNIS_RIVALS.length - 1)
  tennisRung = Math.min(tennisRung ?? open, open)
  const box = el('div', 'sports-tennis-ladder')
  const list = el('div', 'sports-partners sports-tennis-pick')
  const tip = el('p', 'sports-tell')
  tip.setAttribute('aria-live', 'polite')
  list.setAttribute('role', 'radiogroup')
  list.setAttribute('aria-label', 'Tennis partner')
  function select(index) {
    tennisRung = index
    for (const [i, b] of [...list.children].entries()) {
      b.setAttribute('aria-checked', String(i === index))
      b.tabIndex = i === index ? 0 : -1
    }
    tip.textContent = TENNIS_RIVALS[index].tip
  }
  for (const [i, rival] of TENNIS_RIVALS.entries()) {
    const b = button('', () => select(i))
    const sweep = record.sweeps?.includes(rival.id)
    const mark = sweep ? ' 3–0' : i < beaten ? ' ✓' : ''
    b.setAttribute('role', 'radio')
    b.dataset.tennisRung = String(i)
    b.disabled = i > open
    b.style.setProperty('--glove', rival.color)
    b.append(el('strong', '', rival.name + mark), el('small', '', b.disabled ? 'Beat ' + TENNIS_RIVALS[i - 1].name : rival.style))
    list.append(b)
  }
  list.addEventListener('keydown', event => {
    const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 }[event.key]
    if (!delta) return
    event.preventDefault()
    select((tennisRung + delta + open + 1) % (open + 1))
    list.children[tennisRung].focus()
  })
  select(tennisRung)
  const goal = beaten === TENNIS_RIVALS.length ? 'Court won' : 'Next up · ' + TENNIS_RIVALS[beaten].name
  box.append(el('strong', 'sports-tennis-record', goal + ' · ' + (record.sweeps?.length || 0) + ' of ' + TENNIS_RIVALS.length + ' sweeps'), list, tip)
  return box
}

function tennisNews(before, after, result) {
  const now = tennisLadder(after), next = TENNIS_RIVALS[now]
  const stats = `${result.clean} clean · ${result.late} late · ${result.winners} winner${result.winners === 1 ? '' : 's'}`
  resultBox.append(el('p', 'sports-tennis-stats', stats))
  if (!result.won) resultBox.append(el('p', 'sports-tell', 'Jules · ' + result.coach))
  if (after.sweeps?.length > (before.sweeps?.length || 0)) {
    resultBox.append(el('p', 'sports-medal', '3–0 SWEEP · ' + TENNIS_RIVALS[result.rung].name.toUpperCase()))
  }
  if (now <= tennisLadder(before)) return
  if (next) resultBox.append(button('Next: ' + next.name, () => { tennisRung = now; showBriefing('tennis') }))
  else resultBox.append(el('p', 'sports-medal', 'WATERFRONT CHAMPION · You beat all five'))
}

function partnerPicker(record) {
  const beaten = boxingLadder(record), open = Math.min(beaten, BOXERS.length - 1)
  // Whoever is waiting for you next, unless you picked somebody else.
  rung = Math.min(rung ?? open, open)
  const list = el('div', 'sports-partners'), tell = el('p', 'sports-tell')
  list.setAttribute('role', 'radiogroup'); list.setAttribute('aria-label', 'Sparring partner')
  const paint = () => {
    for (const [i, b] of [...list.children].entries()) b.setAttribute('aria-checked', String(i === rung))
    const boxer = BOXERS[rung]
    tell.textContent = `${boxer.name}: ${boxer.tell} First to ${boxer.target}.`
  }
  for (const [i, boxer] of BOXERS.entries()) {
    const b = button('', () => { rung = i; paint() }), locked = i > open
    b.setAttribute('role', 'radio'); b.disabled = locked; b.style.setProperty('--glove', boxer.glove)
    b.append(el('strong', '', boxer.name + (i < beaten ? ' ✓' : '')), el('small', '', locked ? `Beat ${BOXERS[i - 1].name} first` : boxer.habit))
    list.append(b)
  }
  paint()
  const box = el('div'); box.append(list, tell)
  return box
}
function comboBook(record) {
  const known = knownCombos(record), book = el('div', 'sports-combos')
  book.append(el('strong', '', `Combinations found ${known.length} of ${COMBOS.length}`))
  const words = { j: 'jab', b: 'body', c: 'cross' }
  for (const combo of COMBOS) if (known.includes(combo.id)) book.append(el('span', 'found', `${combo.name}: ${[...combo.keys].map(key => words[key]).join(', ')}`))
  if (known.length < COMBOS.length) book.append(el('span', '', `${COMBOS.length - known.length} ${known.length ? 'more ' : ''}to find`))
  book.append(el('small', '', 'Open them up first. Then press the next punch just as the last one lands.'))
  return book
}
function boxingNews(before, after, result) {
  const lines = [], was = boxingLadder(before), now = boxingLadder(after)
  const fresh = knownCombos(after).filter(id => !knownCombos(before).includes(id)).map(id => COMBOS.find(combo => combo.id === id).name)
  if (fresh.length) lines.push(el('p', 'sports-target', 'New in your book: ' + fresh.join(' · ')))
  if (now > was) lines.push(el('p', 'sports-medal', now >= BOXERS.length ? 'YOU BEAT THE WHOLE CLUB · Rosa hands you her gold gloves' : `${BOXERS[now].name.toUpperCase()} WANTS A ROUND · New partner`))
  return lines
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
    input.primaryHeld = held.has('Space') || held.has('KeyJ') || touchButtons.primary
    input.secondaryHeld = held.has('KeyQ') || held.has('KeyL') || touchButtons.secondary
    input.guardHeld = held.has('KeyE') || touchButtons.guard
    game.update(dt, input)
    input.primaryPressed = input.secondaryPressed = input.specialPressed = false
    if (!ended) refreshHud()
  } else game.idle?.(dt)
  renderer.render(game.scene, game.camera)
}
export const sportsProgressSnapshot=()=>structuredClone(progress)
export function restoreSportsProgress(value){const valid=validateSportsProgress(value);if(valid.ok){closeSports();progress=valid.state;rung=tennisRung=null}return valid.ok}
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
