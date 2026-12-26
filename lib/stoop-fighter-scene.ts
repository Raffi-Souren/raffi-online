import { moveReach, rivalFor, windup, STOOP_MOVES, STOOP_CAST, STOOP_LADDER, type StoopAttack, type StoopFighter, type StoopState } from "./stoop-fighter-engine"
import { STOOP_FILES } from "./stoop-fighter-file"

type Canvas = CanvasRenderingContext2D
type Point = [number, number]

const ink = "#18142a"
const cream = "#fff3d8"
const sky = [
  ["#584c95","#ff9967","#ffdc91","#9c5773","#432d53","#764255"],
  ["#26619c","#5db5be","#fff5d4","#3d7394","#233753","#495971"],
  ["#382555","#da567c","#fda370","#894472","#322044","#552f54"],
  ["#111939","#3b3486","#e27391","#493f80","#171939","#453661"],
]
export const VENUES = ["Bedford rooftops", "Red Hook pier", "Fulton tracks", "The Heights"]
function rect(c: Canvas, fill: string, x: number, y: number, w: number, h: number) {
  c.fillStyle = fill
  c.fillRect(x, y, w, h)
}
function shape(c: Canvas, color: string, points: Point[], width = 0) {
  c.beginPath()
  for (const [x,y] of points) c.lineTo(x,y)
  c.closePath()
  c.fillStyle = color
  c.fill()
  if (width) { c.strokeStyle = ink; c.lineWidth = width; c.stroke() }
}
function line(c: Canvas, color: string, width: number, ...points: Point[]) {
  c.beginPath()
  for (const [x,y] of points) c.lineTo(x,y)
  c.strokeStyle = color
  c.lineWidth = width
  c.stroke()
}
function oval(c: Canvas, color: string, x: number, y: number, rx: number, ry = rx) {
  c.beginPath()
  c.ellipse(x,y,rx,ry,0,0,Math.PI*2)
  c.fillStyle = color
  c.fill()
}
function caption(c: Canvas, text: string, x: number, y: number, size: number, fill = cream, align: CanvasTextAlign = "center") {
  c.font = "italic 900 " + size + "px Arial, sans-serif"
  c.textAlign = align
  c.lineWidth = 4
  c.strokeStyle = ink
  c.strokeText(text, x, y)
  c.fillStyle = fill
  c.fillText(text,x,y)
}

function fade(c: Canvas, top: number, bottom: number, ...colors: string[]) {
  const g = c.createLinearGradient(0,top,0,bottom)
  colors.forEach((color,i) => g.addColorStop(i/(colors.length-1),color))
  return g
}
// Announcer lettering: it lands big, squashes, then holds.
function slam(c: Canvas, text: string, t: number, size: number, colors: string[]) {
  const k = t<7 ? 2.4-1.5*ease(t,0,7) : 1-.1*(1-ease(t,7,13))
  c.save()
  c.translate(320,176)
  c.scale(k,k)
  c.globalAlpha *= ease(t,-1,4)
  c.font = "italic 900 " + size + "px Arial, sans-serif"
  c.textAlign = "center"
  c.textBaseline = "middle"
  for (const [width,color] of [[size*.3,ink],[size*.16,"#fff"],[size*.07,"#5b0716"]] as const) {
    c.lineWidth = width
    c.strokeStyle = color
    c.strokeText(text,0,0,600)
  }
  c.fillStyle = fade(c,-size*.4,size*.36,...colors)
  c.fillText(text,0,0,600)
  c.restore()
}
// The bars. Health sits against the clock and empties towards the edge of the
// screen, so both fighters are read in one glance at the middle. Red is gone
// for good, yellow is what the last combo took.
function scoreboard(c: Canvas, s: StoopState) {
  const BAR = 272, L = 14, T = 21, H = 17
  const heat = s.phase==="fight" && s.seconds<=10
  for (const left of [true,false]) {
    const f = left ? s.player : s.cpu
    c.save()
    if (!left) { c.translate(640,0); c.scale(-1,1) }
    // Steel rail with a collar at each end
    c.fillStyle = fade(c,T-4,T+H+4,"#f4f7ff","#7e879c","#2f3446","#a9b2c6")
    c.fillRect(L-3,T-3,BAR+6,H+6)
    rect(c,"#0c0a16",L-1,T-1,BAR+2,H+2)
    c.fillStyle = fade(c,T,T+H,"#ff6a4d","#e3182a","#7d0716")
    c.fillRect(L,T,BAR,H)
    const end = L+BAR, health = f.hp/100*BAR, worn = f.worn/100*BAR
    if (worn>health) {
      c.fillStyle = fade(c,T,T+H,"#fffef0","#ffe14a","#e89a12")
      c.fillRect(end-worn,T,worn-health,H)
    }
    if (health>0) {
      // The last quarter breathes, so a match point is felt, not just read.
      const low = f.hp<=25 && Math.sin(s.frame*.16)>0
      c.fillStyle = low ? fade(c,T,T+H,"#ffffff","#c9fff6","#4cc9c4") : fade(c,T,T+H,"#e2fffb","#38dcd0","#0b7f8d")
      c.fillRect(end-health,T,health,H)
      rect(c,"#ffffff",end-health,T,1.6,H)
    }
    rect(c,"#ffffff59",L,T+2,BAR,2.6)
    for (const x of [L-4.5,end+.5]) {
      c.fillStyle = fade(c,T-6,T+H+6,"#ffffff","#98a2b8","#3a4054","#cfd6e6")
      c.fillRect(x,T-5.5,4,H+11)
    }
    // Name plate
    shape(c,left?"#0f8f86":"#c4511d",[[L-4,57],[L+121,57],[L+111,65],[L-4,65]])
    // Rounds are records: black until you win one, gold after
    for (let i=0;i<2;i++) {
      const x = end-13-i*21, won = f.wins>i
      oval(c,"#d6dbe8",x,54,9.2)
      oval(c,won?"#ffcf3f":"#17141f",x,54,7.8)
      oval(c,won?"#c98410":"#3a3548",x,54,5.2)
      oval(c,won?"#ffcf3f":"#17141f",x,54,4.2)
      oval(c,won?"#a3122c":"#6c657d",x,54,2.5)
    }
    c.restore()
    const x = left ? L : 640-L, side = left ? "left" : "right"
    caption(c,STOOP_CAST[left ? s.pick : s.rival].name.toUpperCase(),x,62,19,cream,side)
    caption(c,left ? `STAGE ${s.stage+1}  ${VENUES[s.stage]}`.toUpperCase() : `ROUND ${s.round}  ${STOOP_LADDER[s.stage].title}`.toUpperCase(),x,15,13,left?"#ff9d4d":"#ffd84f",side)
    if (f.combo>1) {
      // Counts itself in on every new hit, then leaves with the combo
      const k = 1+.5*ease(f.comboTime,38,46)
      c.save()
      c.translate(left?22:618,121)
      c.scale(k,k)
      c.globalAlpha *= ease(f.comboTime,0,8)
      caption(c,String(f.combo),0,0,46,"#ffe14a",side)
      caption(c,"HITS",left?32:-32,0,19,cream,side)
      c.restore()
    }
  }
  // The clock is a record on the platter
  oval(c,"#d6dbe8",320,33,30.5)
  oval(c,"#100d18",320,33,28.8)
  c.save()
  c.translate(320,33)
  c.rotate(s.frame*.02)
  for (const r of [26,23,20]) {
    c.beginPath()
    c.ellipse(0,0,r,r,0,0,Math.PI*2)
    c.strokeStyle = "#ffffff1c"
    c.lineWidth = 1
    c.stroke()
  }
  for (const a of [0,Math.PI]) {
    c.beginPath()
    c.ellipse(0,0,24,24,0,a,a+.5)
    c.strokeStyle = "#ffffff3d"
    c.lineWidth = 7
    c.stroke()
  }
  c.restore()
  oval(c,heat?"#8f0d1c":"#2b2340",320,33,18)
  caption(c,String(s.seconds),320,47,40,heat && Math.sin(s.frame*.2)>0?"#ffde4d":"#fff")
}

// Static print behind the moving fighters. Cached once per venue, at the same
// resolution as the ring, so a combo costs no more skyline work than an idle.
function paintYard(c: Canvas, stage: number) {
  const [top, mid, light, far, dark, floor] = sky[stage]
  const g = c.createLinearGradient(0,0,0,246)
  g.addColorStop(0,top)
  g.addColorStop(.62,mid)
  g.addColorStop(1,light)
  c.fillStyle = g
  c.fillRect(0,0,640,360)
  const sx = stage % 2 ? 410 : 261
  oval(c, light+"22", sx, 133, 78)
  oval(c, light+"45", sx, 133, 53)
  oval(c, stage === 3 ? cream : "#fff0bb", sx, 133, 39)
  for (let j = 0; j < 26; j++) rect(c, "#ffdbd044",(j*137)%640,58+j*5,29+(j*31)%80,1+j%3)
  for (let i = 0; i < 39; i++) {
    const x = i * 17
    const h = (i * 91 + stage * 23) % 61 + 27
    rect(c,far,x,239-h,19,h)
    rect(c,far,x+4,235-h,9,5)
    for(let j=0;j<h-4;j+=8) rect(c, "#ffd49b77", x+2+(j+i)%3*4,242-h+j,3,3)
  }
  // The bridge, with twin arches and suspended roadway.
  for (const x of [93,471]) {
    rect(c,far,x,108,33,133)
    rect(c,far,x+4,101,25,10)
    for (const dx of [4,18]) {
      rect(c,mid,x+dx,126,10,31)
      shape(c,mid,[[x+dx,127],[x+dx+5,118],[x+dx+10,127]])
    }
    for(let i=-190;i<190;i+=12) {
      const y=183-72*((190-Math.abs(i))/190)**2
      line(c,far,1,[x+16+i,y],[x+16+i,194])
      line(c,far,2,[x+16+i,y],[x+28+i,183-72*((190-Math.abs(i+12))/190)**2])
    }
  }
  rect(c,far,0,192,640,6)
  rect(c,mid,0,226,640,29)
  for (let i=0;i<60;i++) rect(c,light+"77",i*83%640,228+i%21,4+i%14,1)
  if (stage === 1) {
    for (const x of [37, 532]) {
      line(c,dark,8,[x-25,231],[x,144],[x+35,231])
      line(c,dark,6,[x-75,148],[x+93,124])
      line(c,dark,2,[x+73,127],[x+73,185])
      rect(c,dark,x-17,139,35,20)
    }
  } else if (stage === 2) {
    rect(c,dark,0,105,640,9)
    for(let i=-15;i<640;i+=123) {
      rect(c,far,i,74,120,31)
      rect(c,light,i,98,120,2)
      for(let j=0;j<7;j++) rect(c,dark,i+7+j*16,81,12,11)
      line(c,dark,6,[i,112],[i+60,131],[i+120,112])
    }
    for(const x of [36,600]) rect(c,dark,x,110,13,150)
  } else {
    for (const x of [-22,556]) {
      rect(c,dark,x,170,115,100)
      rect(c,dark,x-8,165,127,7)
      for(let i=0;i<4;i++) {
        rect(c,floor,x+7+i*27,179,17,33)
        rect(c,i%2?light:far,x+7+i*27,180,13,19)
        rect(c,dark,x+12+i*27,179,2,24)
      }
      line(c,dark,5,[x+25,166],[x+70,137],[x+27,137],[x+70,166])
      rect(c,dark,x+18,93,62,45)
      for(let i=0;i<10;i++) rect(c,floor,x+20+i*4,95,2,40)
      shape(c,dark,[[x+10,94],[x+50,73],[x+87,94]])
      rect(c,dark,x+18,119,63,3)
    }
  }
  for(let i=0;i<=640;i+=6) {
    const y = 59+41*Math.sin(i/205)
    rect(c,dark,i,y,6.5,1.6)
    if(i%36===0) {
      oval(c,light+"44",i,y+5,7)
      oval(c,"#ffe5aa",i,y+4,2.6,3.3)
    }
  }
  rect(c,dark,0,254,640,20)
  for(let i=0;i<645;i+=24) rect(c,dark,i,213,2,44)
  rect(c,dark,0,210,640,5)
  rect(c,light,0,210,640,1)
  rect(c, floor,0,267,640,93)
  for (let i = -320; i < 1000; i+=53) line(c,dark,1,[i,267],[320+(i-320)*1.8,360])
  for (const y of [267,274,287,314,351]) {
    rect(c,dark,0,y,640,2)
    rect(c,light+"44",0,y+2,640,1)
  }
  oval(c,dark,320,303,138,22)
  for(let i=0;i<3;i++) oval(c,i===1?dark:floor,320,303,122-i*8,18-i)
  oval(c,dark,320,303,96,15)
  oval(c,mid,320,303,52,8)
  oval(c,dark,320,303,10,2)
}

// Knee and elbow: solve the two segments for a planted foot or a target fist.
// Limiting the bend keeps windups articulated even as feet cross in a step.
function ease(t: number, start: number, end: number) {
  const p = Math.max(0, Math.min(1, (t-start)/(end-start)))
  return p*p*(3-2*p)
}

// Without 3D the same twelve fighters are printed poses, four to a row, drawn
// at 150 pixels to the metre with the fighter standing a metre from the left.
const POSES = ["idle","idle","walk","walk","crouch","guard","jump","jab","low","kick","sweep","hurt","down","airKick","airPunch","show"]
const TILE = [384,320] as const
function drawFighter(c: Canvas, sheet: HTMLImageElement, f: StoopFighter, frame: number, perk: number, show: boolean) {
  const { action, actionFrame:t, height } = f
  const attack = STOOP_MOVES[action as StoopAttack]
  let pose: string = action
  if (attack) {
    // Hold the blow through its own contact window, then come back to guard.
    const start = windup(perk,action as StoopAttack)
    if (t < start-3 || t > start+attack.active+4) pose = height ? "jump" : f.crouching ? "crouch" : "idle"
  } else if (action === "block") pose = "guard"
  else if (action === "wall") pose = "hurt"
  else if (action === "down") pose = t < 7 ? "hurt" : f.hp && t > 26 ? "crouch" : "down"
  else if (f.crouching) pose = "crouch"
  else if (height) pose = "jump"
  else if (show) pose = "show"
  let i = POSES.indexOf(pose)
  if (i < 0) i = 0
  if (i === 0) i = Math.floor(frame/16)%2
  if (i === 2) i += Math.floor(t/8)%2
  const [w,h] = TILE, scale = .5
  c.save()
  c.translate(f.x,300-height+f.depth*.35)
  c.scale(f.facing*scale,scale)
  if (pose === "hurt" && action === "down") c.rotate(-t*.12)
  c.drawImage(sheet,i%4*w,Math.floor(i/4)*h,w,h,-150-(pose === "down" ? 60 : 0),-307,w,h)
  c.restore()
}

export type StoopPictures = { pick: number; rival: number; player: HTMLImageElement; cpu: HTMLImageElement }

// A late sheet from a previous choice must never repaint the current pairing.
export function loadStoopPictures(pick: number, rival: number, loaded: (pair: StoopPictures) => void, failed: () => void) {
  const player = new Image(), cpu = new Image()
  let pending = 2
  const deadline = setTimeout(fail, 15_000)
  function dispose() {
    clearTimeout(deadline)
    player.onload = cpu.onload = player.onerror = cpu.onerror = null
  }
  function fail() {
    dispose()
    failed()
  }
  player.onerror = cpu.onerror = fail
  player.onload = cpu.onload = () => {
    if (--pending) return
    dispose()
    loaded({ pick, rival, player, cpu })
  }
  player.src = `/arcade/stoop/${STOOP_FILES[pick]}.webp`
  cpu.src = `/arcade/stoop/${STOOP_FILES[rival]}.webp`
  return dispose
}

export function createStoopScene(canvas: HTMLCanvasElement, pictures: StoopPictures | null) {
  const c = canvas.getContext("2d")!
  const yard = document.createElement("canvas")
  yard.width = canvas.width
  yard.height = canvas.height
  const bg = yard.getContext("2d")!
  bg.scale(canvas.width/640,canvas.height/360)
  let venue = -1
  return function draw(s: StoopState, ready: boolean | "bout" = false, ring?: { impact: {x: number; y: number} | null }) {
    c.save()
    c.lineCap = c.lineJoin = "round"
    c.clearRect(0,0,canvas.width,canvas.height)
    if (!ring && pictures) {
      if (s.stage !== venue) {
        paintYard(bg,s.stage)
        venue=s.stage
      }
      c.drawImage(yard,0,0)
      c.scale(canvas.width/640,canvas.height/360)
      c.save()
      const a = s.player, b = s.cpu
      const zoom = Math.min(1.3,Math.max(1,510/(Math.abs(a.x-b.x)+105)),238/(149+Math.max(a.height,b.height)))
      const mid = zoom<=1 ? 320 : Math.max(320/zoom,Math.min(640-320/zoom,(a.x+b.x)*.5))
      c.translate(320,300)
      c.scale(zoom,zoom)
      c.translate(-mid,-300)
      // Draw the stepping fighter in front. A tracking sweep can interrupt
      // the step, so the pose and shadow follow depth until it reaches zero.
      const order = b.depth > a.depth ? [a,b] : [b,a]
      for(const f of order) oval(c,"#180c2d99",f.x,301+f.depth*.35,37-f.height*.1,6)
      for(const f of order) {
        const show = !!ready || s.phase==="intro" && s.phaseFrame<50 || s.phase!=="fight" && s.phaseFrame>30 && f.hp>(f===a ? b : a).hp
        drawFighter(c,f===a ? pictures.player : pictures.cpu,f,s.frame+(f===a ? 0 : 9),f===a ? s.pick : 0,show)
      }
    } else {
      c.scale(canvas.width/640,canvas.height/360)
      c.save()
    }
    if (s.impact) {
      const { x,y } = ring?.impact ?? s.impact
      const { blocked,counter,age } = s.impact
      const size = (counter?47:32)*(1-age/12)
      for(let j=0;j<10;j++) {
        const angle = j*.628 + age*.08
        const dx = Math.cos(angle), dy = Math.sin(angle)
        const r = size * (j%2?.66:1)
        shape(c,blocked?"#8cffff":j%2?"#ff7629":"#ffe777",[[x+dy*6,y-dx*6],[x+dx*r,y+dy*r],[x-dy*6,y+dx*6]])
      }
      oval(c,cream,x,y,size*.33)
    }
    c.restore()
    if (ready) {
      // Keep the route on the face-off card. Only health, rounds and the
      // clock stay on screen once the bell rings.
      shape(c,"#131029da",[[0,261],[640,261],[640,360],[0,360]])
      shape(c,"#6be7c4",[[0,259],[298,259],[295,264],[0,264]])
      shape(c,"#ff995e",[[342,259],[640,259],[640,264],[339,264]])
      caption(c,STOOP_CAST[s.pick].name.toUpperCase(),157,299,34,"#92ffe8")
      caption(c,STOOP_CAST[s.rival].name.toUpperCase(),483,299,34,"#ffb776")
      caption(c,"VS",320,292,43,"#ffe378")
      if (ready === "bout") caption(c,"ONE ROUND  /  BACK TO THE ROOF",320,340,21,cream)
      else STOOP_LADDER.forEach((_,i) => {
        const x = 160*i
        shape(c,i===0?"#ffd078":"#514462",[[x+12,313],[x+157,313],[x+148,350],[x+3,350]])
        const name = STOOP_CAST[rivalFor(s.pick,i)].name
        caption(c,`${i+1}  ${name}`,x+80,339,21,cream)
      })
    } else {
      scoreboard(c,s)
      if(s.phase==="intro") {
        const t = s.phaseFrame < 60 ? s.phaseFrame : s.phaseFrame-60
        slam(c,s.prompt.toUpperCase(),t,s.phaseFrame < 60 ? 58 : 82,["#fff9d8","#ffc93d","#e2701c"])
      }
      else if(s.winner && (!s.player.hp || !s.cpu.hp) && s.phaseFrame>=5 && s.phaseFrame<55) {
        slam(c,s.winner==="draw" ? "DOUBLE K.O." : "K.O.",s.phaseFrame-5,s.winner==="draw" ? 74 : 108,["#ffd2a0","#ff3b2b","#9c0719"])
        const winner = s.winner==="player" ? s.player : s.cpu
        if (s.winner!=="draw" && winner.hp===100 && s.phaseFrame>=22) caption(c,"PERFECT",320,249,30,"#ffe36f")
      }
      else if(s.callout && s.calloutTime>0) caption(c,s.callout,320,339,23,"#ffef96")
    }
    c.restore()
  }
}
