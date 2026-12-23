import { inspectIntentLanguage } from './intent-language.js'
import { BOXERS, COMBOS } from './sports-boxing-core.js'
import { canFace, tennisExtras, winTennis } from './sports-tennis-ladder-core.js'
export { tennisLadder } from './sports-tennis-ladder-core.js'
/** Park choices and persistent sports records. No rendering or browser effects. */
export const SPORT_IDS = ['tennis', 'soccer', 'boxing']
// Only completed matches advance this sport's sequence. A restored save,
// practice and watching all give the same opening as the next match.
export function sportSeed(record) {
  return (27183 + Math.imul(record.played, 0x9e3779b9)) >>> 0
}

// Keep the target fixed throughout play. A beaten target becomes a record
// only after settlement, even if the player lost the match.
export function sportChallenge(record, value = 0) {
  const current = Math.min(1000000, Math.max(0, Math.round(value)))
  const previous = record.best
  return {
    previous, current, target: Math.min(1000000, previous + 1),
    improved: current > previous,
    next: Math.min(1000000, Math.max(previous, current) + 1),
  }
}
// Two extras ride on the boxing row once there is something to remember: how far
// up the ladder you are, and which combinations you have found. Saves from
// before the ladder have neither, and a win back then was a win over Jules.
export const boxingLadder = row => Math.min(BOXERS.length, Math.max(row?.ladder || 0, row?.wins > 0 ? 1 : 0))
export const knownCombos = row => COMBOS.filter(combo => row?.combos?.includes(combo.id)).map(combo => combo.id)
function boxingExtras(row) {
  const combos = Array.isArray(row.combos) ? knownCombos(row) : []
  const ladder = Number.isInteger(row.ladder) && row.wins > 0 ? Math.min(BOXERS.length, Math.max(0, row.ladder)) : 0
  return { ...(ladder ? { ladder } : {}), ...(combos.length ? { combos } : {}) }
}
export function emptySportsProgress() { return Object.fromEntries(SPORT_IDS.map(id => [id,{played:0,wins:0,best:0,medal:false,lastWon:null}])) }
export function validateSportsProgress(value) {
  if(value==null)return {ok:true,state:emptySportsProgress()}
  if(typeof value!=='object'||Array.isArray(value))return {ok:false,error:'The saved sports records are damaged.'}
  const result=emptySportsProgress()
  for(const id of SPORT_IDS){
    const row=value[id]
    if(!row||['played','wins','best'].some(key=>!Number.isInteger(row[key])||row[key]<0||row[key]>1000000)||row.wins>row.played||typeof row.medal!=='boolean'||row.medal!==(row.wins>0)||(row.played>0?typeof row.lastWon!=='boolean':row.lastWon!==null))return {ok:false,error:'The saved sports records are inconsistent.'}
    const extras = id === 'boxing' ? boxingExtras(row) : id === 'tennis' ? tennisExtras(row) : {}
    result[id]={played:row.played,wins:row.wins,best:row.best,medal:row.medal,lastWon:row.lastWon,...extras}
  }
  return {ok:true,state:result}
}
export function recordSportResult(progress,id,result){
  const next=structuredClone(progress)
  if(!SPORT_IDS.includes(id)||typeof result?.won!=='boolean'||!Number.isFinite(result.bestMetric))return {state:next,newMedal:false}
  if (id === 'tennis' && result.rung !== undefined && !canFace(progress.tennis, result.rung)) return {state:next,newMedal:false}
  const row=next[id],newMedal=result.won&&!row.medal
  row.played=Math.min(1000000,row.played+1);row.wins=Math.min(row.played,row.wins+(result.won?1:0));row.best=Math.max(row.best,sportChallenge(row,result.bestMetric).current);row.medal||=result.won;row.lastWon=result.won
  if (id === 'tennis' && result.won && result.rung !== undefined) Object.assign(row, winTennis(progress.tennis, result))
  if(id==='boxing'){
    const ladder=result.won&&Number.isInteger(result.rung)?Math.max(boxingLadder(progress.boxing),result.rung+1):row.ladder
    const combos=[...(row.combos||[]),...(Array.isArray(result.combos)?result.combos:[])]
    delete row.ladder;delete row.combos
    Object.assign(row,boxingExtras({wins:row.wins,ladder,combos}))
  }
  return {state:next,newMedal}
}
// Only a finished match, reported once by the game that is still on court,
// goes on the record. Practice, watching, a quit, a stale game or a repeat never do.
export function settleSportResult(progress,session,result){
  const none={accept:false,record:false,state:progress,newMedal:false}
  if(!session||!session.opened||session.ended||session.token!==session.generation)return none
  if(session.mode!=='match'||result?.completed!==true)return {...none,accept:true}
  const saved=recordSportResult(progress,session.id,result)
  if(saved.state[session.id]?.played===progress[session.id]?.played)return {...none,accept:true}
  return {accept:true,record:true,state:saved.state,newMedal:saved.newMedal}
}
export function classifySportIntent(raw){
  const {text,guard}=inspectIntentLanguage(raw)
  const ids=SPORT_IDS.filter(id=>new RegExp(id==='soccer'?'\\b(soccer|football|kickabout)\\b':id==='boxing'?'\\b(boxing|box|spar|sparring)\\b':'\\b(tennis|racket|racquet)\\b').test(text))
  if(guard==='question')return {kind:'question',id:ids.length===1?ids[0]:null}
  if(guard==='refuse'||/\b(leave|walk away|cancel|exit)\b/.test(text))return {kind:'leave'}
  if(guard)return {kind:'clarify'}
  if(ids.length===1)return {kind:/\bwatch\b/.test(text)?'watch':/\bpractice\b/.test(text)?'practice':'play',id:ids[0]}
  return {kind:'clarify'}
}

// Keep the court model and its keyboard cues intact. Touch uses the labels
// on the buttons, including the serve after each point.
export function parkWords(text, touch) {
  if (!touch || !text) return text
  return text.replace('Space or SWING', 'Tap Swing')
    .replace('E / SET', 'Set').replace('Space / SWING', 'Swing').replace('Q / LOB', 'Lob')
    .replace('challenge with Space / PRESS', 'tap Press')
}
