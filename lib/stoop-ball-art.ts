import type { StoopBall } from "./stoop-fighter-engine"

// At the highest lob the top of the ball is still below the clock. The
// court sits on the z=0 plane in the ring and uses this same scale in 2D.
export const COURT_ZOOM = .89
export const COURT_SHEET = { width:256, height:128, scale:2 }
type Tile = [x: number, y: number, width: number, height: number]
type Stamp = (tile: Tile, x: number, y: number, angle: number, sx: number, sy: number) => void
const stripe: Tile = [0,0,96,104], disc: Tile = [98,0,44,44], gloss: Tile = [144,0,44,44]
const target: Tile = [190,0,64,24], pool: Tile = [190,26,64,18]
const cool: Tile = [98,46,104,40], hot: Tile = [98,88,104,40]
const ink = "#141831", gold = "#ffdf57", cream = "#fff9dc", aqua = "#52ffea"

// One local print for both renderers. The panels turn underneath a stationary
// highlight. Separate trail stamps keep hard returns legible on small screens.
export function printCourt() {
  const sheet = document.createElement("canvas")
  const { width,height,scale } = COURT_SHEET
  sheet.width = width*scale
  sheet.height = height*scale
  const c = sheet.getContext("2d")!
  c.scale(scale,scale)
  function paint([x,y,w,h]: Tile, draw: () => void) {
    c.save()
    c.translate(x+w/2,y+h/2)
    draw()
    c.restore()
  }
  function oval(fill: string | CanvasGradient, rx: number, ry = rx) {
    c.beginPath()
    c.ellipse(0,0,rx,ry,0,0,Math.PI*2)
    c.fillStyle = fill
    c.fill()
  }
  paint(stripe, () => {
    c.globalAlpha = .84
    c.beginPath()
    c.moveTo(-2,-50)
    c.lineTo(2,-50)
    c.lineTo(5,51)
    c.lineTo(-5,51)
    c.fillStyle = cream
    c.fill()
    c.translate(0,-14)
    c.strokeStyle = cream
    c.lineWidth = 2
    c.beginPath()
    c.ellipse(0,0,43,10,0,0,Math.PI*2)
    c.stroke()
    oval(ink,26,6)
    oval(gold,11,3)
  })
  paint(pool, () => {
    c.scale(1,.26)
    const shade = c.createRadialGradient(0,0,0,0,0,31)
    shade.addColorStop(0,"#170c25c9")
    shade.addColorStop(1,"#170c2500")
    oval(shade,31)
  })
  paint(target, () => {
    c.beginPath()
    c.ellipse(0,0,24,7,0,0,Math.PI*2)
    c.moveTo(-5,-3)
    c.lineTo(0,1)
    c.lineTo(5,-3)
    for (const [color,width] of [[ink,6],[gold,3]] as const) {
      c.strokeStyle = color
      c.lineWidth = width
      c.stroke()
    }
  })
  for (const tile of [cool,hot]) paint(tile, () => {
    const streak = c.createLinearGradient(-52,0,48,0)
    streak.addColorStop(0,"#ffffff00")
    streak.addColorStop(.55,tile===hot ? "#ff481bbb" : "#0dcfffaa")
    streak.addColorStop(1,tile===hot ? gold : aqua)
    c.fillStyle = streak
    c.beginPath()
    c.moveTo(-52,0)
    c.lineTo(48,-16)
    c.lineTo(48,16)
    c.fill()
    c.fillStyle = cream
    c.beginPath()
    c.moveTo(-26,0)
    c.lineTo(48,-5)
    c.lineTo(48,5)
    c.fill()
  })
  paint(disc, () => {
    oval(cream,20)
    oval(ink,18.5)
    for (const color of [gold,"#ff553a",aqua,cream]) {
      c.fillStyle = color
      c.beginPath()
      c.moveTo(0,0)
      c.quadraticCurveTo(9,-7,17,0)
      c.arc(0,0,17,0,Math.PI/2)
      c.quadraticCurveTo(7,9,0,0)
      c.fill()
      c.rotate(Math.PI/2)
    }
    oval(ink,10.8)
    c.strokeStyle = "#687492"
    c.lineWidth = 1
    for (const a of [0,Math.PI]) {
      c.beginPath()
      c.arc(0,0,9.3,a,a+1.1)
      c.stroke()
    }
  })
  paint(gloss, () => {
    const light = c.createRadialGradient(-6,-8,0,-4,-5,23)
    light.addColorStop(0,"#fffefa77")
    light.addColorStop(.45,"#fffefa00")
    light.addColorStop(1,"#161633aa")
    oval(light,18)
    c.fillStyle = gold
    c.font = "italic 900 12px Arial, sans-serif"
    c.textAlign = "center"
    c.fillText("45",0,4,16)
    c.translate(-8,-11)
    c.rotate(-.66)
    oval("#ffffffd6",5,1.6)
  })
  return sheet
}

export const COURT_STAMPS = 6
export function stampCourt(b: StoopBall, stamp: Stamp) {
  const {x,height,vx,vy,charge,serve,landing} = b
  const y = 300-height, heat = charge/100
  stamp(stripe,320,315,0,1,1.07)
  stamp(pool,x,301,0,.8+height/640,1.2-height/255)
  if (!serve && vx) {
    stamp(target,landing,305,0,1,1)
    const angle = Math.atan2(-vy,vx), length = 42+60*heat
    stamp(charge>=65 ? hot : cool,x-Math.cos(angle)*length/2,y-Math.sin(angle)*length/2,angle,length/104,.64+.64*heat)
  }
  const size = 23/18
  stamp(disc,x,y,serve ? 0 : x/23,size,size)
  stamp(gloss,x,y,0,size,size)
}
