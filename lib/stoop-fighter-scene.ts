import { moveReach, rivalFor, windup, STOOP_MOVES, STOOP_CAST, STOOP_LADDER, type StoopAttack, type StoopFighter, type StoopState } from "./stoop-fighter-engine"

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
const cast = [
  // Skin, shade, hair, jacket, sleeve, trousers, trim, glove
  ["#ffb184","#b25a4d","#302032","#d43039","#f8dbaa","#303555","#ffbd34","#3675be"],
  ["#f0a17b","#a55958","#312137","#13bba9","#f0a17b","#174a67","#ffedab","#e7fbf6"],
  ["#c4744f","#803f3d","#261932","#343848","#383952","#383954","#ceeb50","#ced545"],
  ["#9e5346","#613040","#271622","#9253d3","#b587f9","#f3d3a1","#ff709b","#42204b"],
  ["#955143","#5e2c32","#241625","#164149","#955143","#0b5459","#ffbe34","#ef9c35"],
  ["#955337","#593140","#18212f","#2372b7","#ff7318","#273149","#81fdd6","#ff752d"],
  ["#d59548","#713222","#793920","#482874","#c78139","#341655","#ffc43d","#592054"],
  ["#f68839","#9a4626","#24192b","#167073","#dc742e","#242336","#f8efdd","#169f9a"],
  ["#425479","#17223d","#181d32","#253d69","#5182ae","#182e52","#ffbc37","#ff9925"],
  ["#89869b","#564e67","#26233a","#852c45","#89869b","#2b2b3c","#ffdf85","#9d2238"],
  ["#e08b64","#9e4845","#b1123c","#381b34","#b92b41","#271832","#ffc651","#d02b3e"],
  ["#384566","#182036","#182036","#182036","#384566","#242c48","#36ffcf","#414d72"],
]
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
function joint(a: Point, b: Point, length: number, side: number): Point {
  const dx = b[0]-a[0], dy = b[1]-a[1]
  const distance = Math.hypot(dx,dy) || 1
  const k = side * Math.sqrt(Math.max(0,length*length-distance*distance*.25)) / distance
  return [(a[0]+b[0])*.5 + dy*k,(a[1]+b[1])*.5 - dx*k]
}
function limb(c: Canvas, a: Point, b: Point, d: Point, color: string, size: number, stripe?: string) {
  line(c,ink,size+4,a,b,d)
  line(c,color,size,a,b,d)
  line(c,"#110d293f",size*.42,[a[0]-size*.24,a[1]],[b[0]-size*.24,b[1]],[d[0]-size*.24,d[1]])
  if(stripe) line(c,stripe,2.5,[a[0]+3,a[1]],[b[0]+3,b[1]],[d[0]+3,d[1]])
}
// Keep the 3D roster's silhouettes at the small size of a fallback portrait.
function drawGuest(c: Canvas, id: number, bob: number) {
  const [skin,shade,hair,,,,trim] = cast[id]
  if (id===8) {
    // Jet's hood, cheek stripe and hooked bill.
    shape(c,"#192750",[[-20,-21],[6,-15],[15,-7],[8,12],[-5,15],[-21,12],[-16,4],[-22,1],[-14,-4],[-22,-12],[-13,-11]],2)
    shape(c,"#427cdc",[[-20,-20],[1,-15],[6,-10]])
    shape(c,cream,[[-14,8],[-6,0],[10,-3],[11,10],[3,14],[-5,10]])
    shape(c,ink,[[-4,-10],[10,-8],[0,12]])
    oval(c,trim,7,-4,6)
    oval(c,ink,9,-4,4)
    oval(c,cream,10,-5,1)
    line(c,hair,3,[0,-11],[12,-7])
    shape(c,trim,[[11,-2],[17,-2],[23,4],[21,10],[18,6],[8,5]],1.6)
    line(c,"#d36b0c",2,[9,7],[16,8])
  } else if (id===9) {
    // Knox's paired horns, square upper lip and folded ear.
    shape(c,"#657fa1",[[-16,-10],[-6,-15],[10,-13],[15,-5],[19,9],[12,13],[-9,14],[-18,5]],2)
    shape(c,shade,[[-10,-7],[-19,-13],[-15,-21],[-8,-17],[-6,-10]],1.5)
    shape(c,"#829dbf",[[4,2],[13,-5],[21,-1],[24,6],[21,13],[6,13],[-2,8]],1.8)
    line(c,ink,2,[6,9],[22,9])
    oval(c,ink,18,3,3,2)
    shape(c,"#c8b297",[[9,-7],[9,-16],[15,-7]])
    shape(c,"#e9d7b6",[[11,-3],[21,-22],[21,-4]],1.4)
    oval(c,cream,3,-4,4,3)
    oval(c,ink,5,-4,2)
    line(c,shade,4,[-6,-11],[8,-7])
  } else if (id===10) {
    // Vega's red wave and gold hoop.
    shape(c,skin,[[-8,-9],[10,-9],[12,1],[14,5],[9,13],[0,11],[-8,5]],1.8)
    shape(c,hair,[[13,-8],[9,-15],[0,-19],[-13,-14],[-17,0],[-23,10+bob],[-29,27+bob*4],[-10,14],[-4,4],[0,-5]],2)
    line(c,"#ff4149",3,[7,-13],[-4,-14],[-12,-7],[-15,6],[-21,13+bob])
    oval(c,trim,-2,6,3,4)
    oval(c,hair,-2,6,1.5,2.5)
    oval(c,cream,8,1,3,2)
    oval(c,"#16786c",9,1,1.5)
    line(c,ink,1.8,[4,-3],[11,-1])
    line(c,hair,1.8,[7,8],[11,8])
  } else {
    // Circuit's projecting chin guard and luminous visor.
    shape(c,skin,[[-20,-13],[-4,-18],[10,-14],[16,-7],[17,11],[8,14],[-10,9],[-16,-2],[-12,-9]],2)
    shape(c,shade,[[-11,-8],[17,-8],[18,6],[6,7]])
    line(c,trim,4,[-2,-4],[11,0],[18,0])
    line(c,cream,1,[0,-4],[12,0],[18,0])
    oval(c,shade,-6,-2,7)
    oval(c,trim,-6,-2,4)
    oval(c,shade,-6,-2,2)
    line(c,trim,2,[-18,-13],[-4,-17],[7,-14])
    for (const x of [6,10,14]) line(c,ink,2,[x,8],[x-2,11])
  }
}

function ease(t: number, start: number, end: number) {
  const p = Math.max(0, Math.min(1, (t-start)/(end-start)))
  return p*p*(3-2*p)
}

function drawFighter(c: Canvas, f: StoopFighter, opponent: StoopFighter, id: number, frame: number, perk: number) {
  const [skin,shade,hair,shirt,sleeve,pants,trim,glove] = cast[id]
  const act = f.action, t=f.actionFrame
  const hit = act === "hurt", covering = act === "guard" || act === "block"
  const attack = act as StoopAttack
  const move = STOOP_MOVES[attack]
  const start = move ? windup(perk,attack) : 0
  const gap = Math.abs(f.x-opponent.x)
  const reach = move ? Math.min(moveReach(perk,attack),gap+(f.contact?1:10)) : 0
  const stretch = move ? ease(t,0,start)*(1-ease(t,start+move.active,move.duration)) : 0
  const track = act==="sweep" || move?.level==="overhead" ? (opponent.depth-f.depth)*.35 : 0
  const step = f.depth/48
  const dash = act==="backdash" ? 1-ease(t,6,21) : 0
  const wall = act==="wall" ? (.5+.5*ease(t,0,4))*(1-ease(t,4,14)) : 0
  const slump = act==="wall" ? ease(t,5,14)*(1-ease(t,15,31)) : 0
  const recoil = act==="block" ? 1-t/f.duration : 0
  const heavy = id===6 || id===9
  const striped = id===2 || id===8 || id===11
  const kick = act==="kick" || act==="sweep" || act==="airKick"
  const low = f.crouching
  const falling = act==="down" ? (f.hp ? Math.min(1,t/7,(32-t)/7) : Math.min(1,t/11)) : 0
  const pace = t*.23*(perk===5?1.25:1)
  const walk = act==="walk" ? Math.sin(pace)*Math.sign(f.vx*f.facing) : 0
  const bob = Math.sin(frame*.126+id*3)
  const hop = Math.min(1,f.height/38)
  const drive = (kick ? Math.max(0,reach-94)*.8 : Math.max(0,reach-75)*.44)*stretch
  const hip: Point = [
    (kick?12:6)*stretch+drive-7*dash-6*wall+3*slump,
    -65+(low?34:0)+bob*2+5*Math.abs(walk)+8*step+9*dash+13*slump,
  ]
  const lean = hit ? -22 : kick ? -21*stretch
    : (low?13:5)+stretch*20+walk*2+7*dash-17*wall+16*slump+6*step-3*recoil
  const chest: Point = [hip[0]+lean, hip[1]+(low?-26:-39)+(kick?12*stretch:0)]
  const [x,y] = chest
  c.save()
  c.translate(f.x,300-f.height+f.depth*.35)
  c.scale(f.facing*(1+.09*step),1+.09*step)
  if(falling>0) {
    c.translate(0,-12*falling)
    c.rotate(-falling*1.45)
  }
  function leg(front: boolean) {
    const side = front?1:-1
    const base: Point=[hip[0]+side*7,hip[1]]
    const foot: Point = [side*(low?32:24)+side*walk*18, -6-Math.max(0,side*Math.cos(pace))*Math.abs(walk)*21-hop*(front?36:18)]
    foot[0]+=drive*.78+side*(step*4+slump*4)
    if(act==="sidestep") {
      const outside = side===f.facing
      const travel = outside ? ease(t,0,5)-ease(t,14,21) : ease(t,2,9)-ease(t,11,18)
      foot[1]+=(travel-step)*48*.35-5*Math.sin(Math.PI*travel)
    }
    if(act==="backdash") {
      const shift = front ? ease(t,3,12) : ease(t,0,8)
      foot[0]+=side*dash*12*(1-shift)
      foot[1]-=7*Math.sin(Math.PI*shift)
    }
    if(kick && front) {
      foot[0]+=(Math.max(32,reach-24)-foot[0])*stretch
      foot[1]+=((act==="sweep"?-21:act==="airKick"?-53:-96)+track-foot[1])*stretch
    } else if (kick) foot[0]+=14*stretch
    const knee = joint(base,foot,34,1)
    if(kick && front) knee[1]-=Math.sin(Math.PI*stretch)*20
    limb(c,base,knee,foot,id===4||heavy?skin:pants,id===3||heavy?18:15,striped?trim:undefined)
    if(id===4||heavy) line(c,pants,heavy?22:19,base,[(base[0]+knee[0])*.5,(base[1]+knee[1])*.5])
    if(id===3) rect(c,"#ad7655",knee[0]-9,knee[1]-11,13,9)
    c.save()
    c.translate(...foot)
    if(kick && front) c.rotate(-stretch*.7)
    shape(c,front?cream:trim,[[-9,-7],[6,-7],[14,-2],[16,4],[-8,4]],2)
    rect(c,shirt,-7,-6,7,8)
    rect(c,ink,-8,3,24,3)
    line(c,trim,2,[-3,1],[5,-3])
    c.restore()
  }
  function arm(front: boolean) {
    const handX = covering ? 23 : 36
    const fist: Point = [x+(front ? 19 : handX)+bob*2,y+(front?-1:-9)+(covering?-12:0)]
    const shoulder: Point=[x+(front?-10:10),y+3]
    const throwHand = !!move && !kick && !front
    if(throwHand) {
      fist[0]+=(reach-18-fist[0])*stretch
      fist[1]+=((act==="low"?-42:act==="airPunch"?-55:-96)+track-fist[1])*stretch
    }
    if(kick && front) {
      fist[0]-=stretch*53
      fist[1]+=stretch*31
    }
    fist[1]+=(hit?18:0)+wall*24+slump*15-step*6+dash*4+recoil*5
    const elbow = joint(shoulder,fist,24,fist[0] < shoulder[0] ? 1 : -1)
    limb(c,shoulder,elbow,fist,sleeve,id===4||heavy?16:13,striped?trim:undefined)
    line(c,trim,14,[fist[0]*.65+elbow[0]*.35,fist[1]*.65+elbow[1]*.35],fist)
    oval(c,ink,...fist,10,10)
    oval(c,glove,...fist,8,8)
    line(c,"#ffffff95",2,[fist[0]-4,fist[1]-4],[fist[0]+2,fist[1]-5])
  }
  leg(false)
  arm(false)
  leg(true)
  shape(c,shirt,[[x-17,y-4],[x+8,y-9],[x+19,y+4],[hip[0]+14,hip[1]+3],[hip[0]-15,hip[1]+5],[x-14,y+18]],2.6)
  shape(c,"#110d294f",[[x-14,y],[x+2,y+15],[hip[0]+9,hip[1]],[hip[0]-14,hip[1]]])
  line(c,trim,4,[hip[0]-13,hip[1]],[hip[0]+12,hip[1]-2])
  if(id===0 || striped) {
    line(c,cream,2,[x+10,y-4],[hip[0]+7,hip[1]-3])
    if (!id) {
      rect(c,trim,x+1,y+5,5,8)
      line(c,cream,2,[x-7,y+14],[x-10,y+25])
    }
  }
  if(id===3 || id===10) line(c,trim,6,[x-9,y+6],[x+9,y+15],[x+16,y+8])
  c.save()
  c.translate(x+(hit?-6:5),y-18)
  c.rotate(hit ? -.4 : .08-wall*.58+slump*.44)
  if(id===1) {
    line(c,ink,10,[-6,-8],[-21,-15],[-30,-5],[-35,10+bob*6])
    oval(c,trim,-11,-11,4)
  }
  rect(c,shade,-9,7,14,15)
  if (id>=8) drawGuest(c,id,bob)
  else {
    shape(c,skin,[[-12,-8],[9,-9],[12,-1],[15,5],[12,6],[9,14],[-1,14],[-11,5]],2)
    shape(c,shade,[[-10,-3],[-1,10],[9,13],[0,14],[-11,6]])
    oval(c,hair,-3,-6,14,10)
    rect(c,hair,-14,-6,7,12)
    if(!id || id===3) for(let j=0;j<5;j++) {
      const px = -12+j*5
      oval(c,hair,px,-11+Math.sin(j*3.7)*2,5.5)
      if(id===3 && j<3) line(c,trim,3,[px-3,1],[px-7,12+j*3+bob*2])
    }
    if(id===2) line(c,trim,4,[-28,-2+bob*5],[-13,-5],[10,-5])
    if(!id) {
      line(c,ink,2,[-8,0],[13,0])
      oval(c,ink,7,2,5)
      oval(c,"#997072",7,2,3.2)
      line(c,hair,2,[-4,10],[1,13],[9,12])
    }
    if (id===5) {
      oval(c,shirt,-3,-9,17,12)
      line(c,trim,3,[-15,-4],[19,-4])
    }
    if (id>=6) {
      if (id===6) for(let i=0;i<8;i++) oval(c,hair,-5+Math.cos(i*.65+1)*15,Math.sin(i*.65+1)*18,7)
      for(const j of [-1,1]) oval(c,skin,j*10,-16,6)
      oval(c,skin,0,-4,15,16)
      oval(c,cream,11,7,9,6)
      oval(c,ink,16,4,3)
      if (id===7) for (const j of [-10,-4,2]) line(c,ink,2,[-13,j],[-4,j+3])
      line(c,ink,2,[3,-3],[13,-5])
    }
    rect(c,ink,7,1,3,3)
    rect(c,ink,7,8,5,1.5)
  }
  c.restore()
  arm(true)
  c.restore()
}

export function createStoopScene(canvas: HTMLCanvasElement) {
  const c = canvas.getContext("2d")!
  const yard = document.createElement("canvas")
  yard.width = canvas.width
  yard.height = canvas.height
  const bg = yard.getContext("2d")!
  bg.scale(canvas.width/640,canvas.height/360)
  let venue = -1
  return function draw(s: StoopState, ready = false, ring?: { impact: {x: number; y: number} | null }) {
    c.save()
    c.lineCap = c.lineJoin = "round"
    c.clearRect(0,0,canvas.width,canvas.height)
    if (!ring) {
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
        if(f===a) drawFighter(c,a,b,s.pick,s.frame,s.pick)
        else drawFighter(c,b,a,s.rival,s.frame,0)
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
      STOOP_LADDER.forEach((_,i) => {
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
