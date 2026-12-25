import { createCanvas, GlobalFonts } from "@napi-rs/canvas"; import { writeFileSync } from "fs"
GlobalFonts.registerFromPath("/usr/share/fonts/opentype/inter/InterDisplay-Black.otf","Heavy")
const S=(process.env.STOOP_WORK||".")+"/art/"
{ const c0=createCanvas(640,640), c=c0.getContext("2d"); c.textAlign="center"; c.textBaseline="middle"
  // moon, bridge, cloud bands, claw marks
  c.fillStyle="#ffe9b0"; c.beginPath(); c.arc(320,270,170,0,7); c.fill(); c.fillStyle="#d8242f"; c.beginPath(); c.arc(320,270,152,0,7); c.fill()
  c.save(); c.beginPath(); c.arc(320,270,152,0,7); c.clip(); c.strokeStyle="#ffe9b0"; c.lineWidth=7; c.fillStyle="#ffe9b0"
  for(const x of [220,420]){ c.fillRect(x-15,170,30,220); c.fillRect(x-22,160,44,14); c.fillStyle="#d8242f"; c.beginPath(); c.moveTo(x-7,250); c.lineTo(x-7,205); c.quadraticCurveTo(x,190,x+7,205); c.lineTo(x+7,250); c.fill(); c.fillStyle="#ffe9b0" }
  c.beginPath(); c.moveTo(120,330); c.quadraticCurveTo(180,300,220,176); c.quadraticCurveTo(320,440,420,176); c.quadraticCurveTo(460,300,520,330); c.stroke(); c.fillRect(150,338,340,12); c.lineWidth=2.5; for(let x=232;x<410;x+=16){ const u=(x-220)/200, y=(1-u)*(1-u)*176+2*u*(1-u)*440+u*u*176; c.beginPath(); c.moveTo(x,y); c.lineTo(x,340); c.stroke() } c.restore()
  c.strokeStyle="#f7f7f2"; c.lineCap="round"; for(const [x,y,w] of [[150,395,150],[330,410,190],[210,432,260]]){ c.lineWidth=20; c.beginPath(); c.moveTo(x,y); c.bezierCurveTo(x+w*.3,y-30,x+w*.6,y+26,x+w,y-6); c.stroke() }
  c.font="104px Heavy"; c.lineWidth=16; c.strokeStyle="#0b0c10"; c.strokeText("NEON",320,520); c.fillStyle="#39ffe0"; c.fillText("NEON",320,520); c.font="38px Heavy"; c.fillStyle="#ffe9b0"; c.fillText("BROOKLYN NIGHTS",320,594); writeFileSync(S+"stripes-back.png",c0.toBuffer("image/png")) }
{ const c0=createCanvas(256,256), c=c0.getContext("2d"); c.strokeStyle="#ffe9b0"; c.lineCap="round"; for(let i=0;i<4;i++){ c.lineWidth=20; c.beginPath(); c.moveTo(60+i*44,40+i*6); c.quadraticCurveTo(70+i*44,130,28+i*44,214); c.stroke() } writeFileSync(S+"stripes-claw.png",c0.toBuffer("image/png")) }
