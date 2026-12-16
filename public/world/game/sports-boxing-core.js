/** Friendly scored sparring. Timing, reach and stamina; no damage or injury model. */
const clamp = (n,a,b) => Math.max(a,Math.min(b,n))
const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z)
const timingWindow = .34
// The first two exchanges forgive an early guard, while the cue stays the same.
const forgivingWindow = .55
// Her body shot leaves her slowest to recover: the longest counter window.
const bodyOpening = 1.1
const counterReach = 1.23
const jabReach = 1.25
// The same cue drives the ring, coach text, watch demo and scoring.
// Jules's habit: jab, jab, then the body. The next one is always readable.
export function boxingHabit(model) {
  const step = model.turn % 3
  return { step, next: step === 2 ? 'body' : 'jab', forgiving: model.turn < 2 }
}
export function boxingCue(model) {
  const {player:p,opponent:o}=model
  const wind=o.attack&&!o.attack.resolved?o.attack.impactAt-o.attack.elapsed:Infinity
  const counter=p.counterUntil>model.time
  const close=distance(p,o)<=(counter?counterReach:jabReach)
  return {wind,close,counter,guardNow:wind<=timingWindow}
}
const fighter = (z) => ({x:0,z,yaw:z>0?Math.PI:0,stamina:100,guarding:false,guardTime:0,attack:null,cooldown:0,recovery:0,counterUntil:0,speed:0})
export function createBoxingMatch({mode='match',duration=55,target=9,seed=27183}={}) {
  // Vary the circling angle and the pauses between exchanges. Her two jabs,
  // body shot, guard cue and counter windows stay readable on every rematch.
  const orbit = (seed >>> 16) / 65536 * Math.PI * 2
  return {mode,seed:seed>>>0,orbit,phase:'ready',phaseTime:1.4,time:0,timeLeft:duration,target,player:fighter(1.5),opponent:fighter(-1.5),score:{player:0,opponent:0},defenses:0,perfectGuards:0,counters:0,turn:0,events:[],status:'Touch gloves. Keep it light.',statusTime:1.4,winner:null}
}
function say(model,text,seconds=.8){model.status=text;model.statusTime=seconds}
function finish(model){model.phase='done';model.winner=model.score.player===model.score.opponent?'draw':model.score.player>model.score.opponent?'player':'opponent';model.player.attack=model.opponent.attack=null;model.player.guarding=model.opponent.guarding=false;model.events.push({type:'bell'})}
function begin(model,who,kind){
  const p=model[who],opponent=who==='opponent'
  const cost=kind==='counter'?26:22
  if(!opponent&&(p.cooldown>0||p.attack||p.guarding))return false
  if(!opponent&&p.stamina<cost){say(model,'Low stamina · release guard to recover.');return false}
  if(!opponent)p.stamina-=cost
  const impactAt=opponent?(model.mode==='practice'?1.0:kind==='body'?.9:.72):kind==='counter'?.24:.17
  // Reward the button press inside the window, even if the glove arrives later.
  const bonus=kind==='counter'&&model.time<=p.counterUntil
  p.attack={kind,bonus,elapsed:0,impactAt,duration:impactAt+(opponent?.34:.29),range:kind==='counter'?counterReach:jabReach,resolved:false,startDistance:distance(model.player,model.opponent)}
  if(bonus)p.counterUntil=0
  if(!opponent)p.cooldown=kind==='counter'?.86:.72
  model.events.push({type:opponent?'telegraph':'swing',who,kind})
  return true
}
function impact(model,who){
  const p=model[who],other=who==='player'?model.opponent:model.player,attack=p.attack,close=distance(p,other)<=attack.range
  if(who==='opponent'){
    // Jules commits to a line once the gloves start moving. A well-timed
    // sidestep can earn the same opening as moving out of reach.
    const across=(other.x-p.x)*Math.cos(p.yaw)-(other.z-p.z)*Math.sin(p.yaw)
    const opening=attack.kind==='body'?bodyOpening:0
    if(!close||Math.abs(across)>.46){
      model.defenses++;other.counterUntil=model.time+Math.max(.82,opening)
      model.events.push({type:'evade'});say(model,'Good footwork · step in for a counter.')
      return
    }
    if(other.guarding&&other.stamina>=12){
      other.stamina-=12;model.defenses++
      const timed=other.guardTime<=(model.turn<=2?forgivingWindow:timingWindow)+1/120
      if(timed){model.perfectGuards++;other.counterUntil=model.time+Math.max(.85,opening);other.stamina=Math.min(100,other.stamina+5)}
      model.events.push({type:'guard',timed});say(model,timed?'TIMED GUARD · Q for a clean counter.':'Blocked · reset your guard.')
    }else{model.score.opponent++;model.events.push({type:'touch',who,kind:attack.kind});say(model,attack.kind==='body'?'Jules: “Two jabs, then the body. Count them.”':'Jules: “Nice and light. Watch the next wind-up.”',1.2)}
  }else{
    if(!close){model.events.push({type:'miss',who});say(model,'Just out of reach · use your feet.');return}
    const counter=attack.bonus
    if(other.guarding&&!counter){model.events.push({type:'guard',who:'opponent'});say(model,'Jules is covered · wait for the opening.');return}
    const points=counter?2:1
    model.score.player+=points
    if(counter){model.counters++;p.counterUntil=0}
    model.events.push({type:'touch',who,points});say(model,counter?'CLEAN COUNTER · two points.':'Clean touch · one point.')
  }
}
function stepAttack(model,who,dt){
  const p=model[who],a=p.attack
  if(!a)return
  a.elapsed+=dt
  if(!a.resolved&&a.elapsed>=a.impactAt){a.resolved=true;impact(model,who);if(who==='opponent')p.recovery=.8}
  if(a.elapsed>=a.duration){
    p.attack=null
    if(who==='opponent')p.cooldown=model.mode==='practice'?2.0:1.2+.16*Math.sin(model.orbit*model.turn)
  }
}
function move(p,x,z,speed,dt){
  const magnitude=Math.max(1,Math.hypot(x,z)),oldX=p.x,oldZ=p.z
  p.x=clamp(p.x+x/magnitude*speed*dt,-2.7,2.7);p.z=clamp(p.z+z/magnitude*speed*dt,-2.7,2.7)
  p.speed=dt>0?Math.hypot(p.x-oldX,p.z-oldZ)/dt:0
}
export function stepBoxing(model,dt,input={}){
  if(model.phase==='done'||!Number.isFinite(dt)||dt<=0)return model
  model.events=[]
  // A tap just before the gloves return survives a couple of render frames.
  // Holding either button never repeats it.
  if(model.phase==='round'&&(input.primaryPressed||input.secondaryPressed)){
    model.pending={kind:input.secondaryPressed?'counter':'jab',until:model.time+.14}
  }
  for(let remain=Math.min(dt,.25);remain>1e-7;){
    const h=Math.min(1/120,remain);remain-=h;model.time+=h
    if(model.phase==='ready'){model.phaseTime-=h;if(model.phaseTime<=0){model.phase='round';model.events.push({type:'bell'});say(model,'Move into range. Space: jab · E: guard.')}continue}
    const p=model.player,o=model.opponent
    for(const f of [p,o]){f.cooldown=Math.max(0,f.cooldown-h);f.recovery=Math.max(0,f.recovery-h)}
    p.guarding=!!input.guardHeld&&!p.attack&&p.stamina>=12
    p.guardTime=p.guarding?p.guardTime+h:0
    p.stamina=clamp(p.stamina+(input.guardHeld?(p.guarding?-3.5:0):p.attack?1:12)*h,0,100)
    const movement=input.move||{}
    move(p,Number.isFinite(movement.x)?movement.x:0,Number.isFinite(movement.z)?movement.z:0,p.guarding?1.02:p.attack?1.15:p.stamina<18?1.65:2.4,h)
    const gap=distance(p,o)
    if(!o.attack){
      const towards=gap>1.1?1:gap<.92?-.7:0
      const drift=Math.sin(model.time*.7+model.orbit)*.22
      move(o,(p.x-o.x)/Math.max(.01,gap)*towards+drift,(p.z-o.z)/Math.max(.01,gap)*towards,model.mode==='practice'?.95:1.3,h)
      o.guarding=o.cooldown>.5&&model.turn%3===1
      if(o.cooldown<=0&&gap<1.23){begin(model,'opponent',model.turn++%3===2?'body':'jab');o.guarding=false}
    }else{o.speed=0;o.guarding=false}
    const separation=distance(p,o)
    if(separation<.86){const dx=separation?(p.x-o.x)/separation:0,dz=separation?(p.z-o.z)/separation:1,push=(.86-separation)/2;p.x=clamp(p.x+dx*push,-2.7,2.7);p.z=clamp(p.z+dz*push,-2.7,2.7);o.x=clamp(o.x-dx*push,-2.7,2.7);o.z=clamp(o.z-dz*push,-2.7,2.7)}
    p.yaw=Math.atan2(o.x-p.x,o.z-p.z)
    if(!o.attack||o.attack.impactAt-o.attack.elapsed>timingWindow||o.attack.resolved)o.yaw=Math.atan2(p.x-o.x,p.z-o.z)
    if(model.pending){
      if(model.pending.until<model.time)model.pending=null
      else if(!p.guarding&&!p.attack&&p.cooldown<=0){
        begin(model,'player',model.pending.kind)
        model.pending=null
      }
    }
    stepAttack(model,'player',h);stepAttack(model,'opponent',h)
    model.timeLeft=Math.max(0,model.timeLeft-h);model.statusTime=Math.max(0,model.statusTime-h)
    if(model.mode!=='practice'&&(model.timeLeft<=0||Math.max(model.score.player,model.score.opponent)>=model.target)){finish(model);break}
  }
  return model
}
export function boxingAdvice(model){
  if(model.phase==='done')return 'Good round. Touch gloves.'
  if(model.phase==='ready')return model.status
  const p=model.player,o=model.opponent,{wind,close,counter,guardNow}=boxingCue(model)
  if(p.stamina<12)return 'Out of breath · release guard and move away.'
  if(guardNow)return p.guarding?'Guard up · hold until contact.':'Guard now (E) or sidestep.'
  if(wind<Infinity)return o.attack.kind==='body'?'Jules steps in · watch for the green ring.':'Jab coming · guard when the ring turns green.'
  if(counter&&p.stamina>=26)return close?'Release guard and counter (Q) for two points.':'Step closer, then counter (Q).'
  if(model.statusTime>0)return model.status
  if(p.stamina<26)return 'Low stamina · take a step back and release guard.'
  if(o.guarding)return 'Jules is covered · move and wait for the opening.'
  return !close?'Move closer to Jules.':'In range · jab, then protect your space.'
}
export function boxingWatchInput(model){
  const p=model.player,o=model.opponent,gap=distance(p,o),{wind}=boxingCue(model)
  // Cycle through a block, a sidestep and a counter in the demonstration.
  // All three play through the same movement and button inputs as a match.
  const example=model.turn%4
  const side=example===2&&wind<.32&&wind>0
  const guard=!side&&wind<(example===1?.55:.24)&&wind>0
  const counter=example===3&&p.counterUntil>model.time&&!p.attack
  const go=gap>1.07?1:gap<.94?-.7:0
  const x=(o.x-p.x)/Math.max(.01,gap),z=(o.z-p.z)/Math.max(.01,gap)
  return {
    move:side?{x:z,z:-x}:{x:x*go,z:z*go},
    guardHeld:guard,
    secondaryPressed:counter&&!guard&&p.stamina>=26,
    primaryPressed:example===0&&gap<=jabReach&&!o.attack&&!o.guarding&&p.cooldown<=0&&p.stamina>65,
  }
}
