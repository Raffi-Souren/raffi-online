import { createCanvas } from "@napi-rs/canvas"; import { writeFileSync } from "fs"
const S=(process.env.STOOP_WORK||".")+"/art/"
export function arc(c, text, x, y, r, mid, spread, flip=false){ const n=text.length; for(let i=0;i<n;i++){ const a=mid+(i-(n-1)/2)*spread*(flip?-1:1); c.save(); c.translate(x+Math.cos(a)*r,y+Math.sin(a)*r); c.rotate(a+(flip?-Math.PI/2:Math.PI/2)); c.fillText(text[i],0,0); c.strokeText(text[i],0,0); c.restore() } }
const W=768,c0=createCanvas(W,W),c=c0.getContext("2d"); const gold="#e3ab45",cream="#f3e7cf",ink="#160f16"
c.translate(W/2,W/2+18)
// rays
c.strokeStyle=gold; c.lineWidth=7; c.lineCap="round"; for(let i=0;i<48;i++){ const a=i/48*Math.PI*2; const r=i%2?232:250; c.beginPath(); c.moveTo(Math.cos(a)*212,Math.sin(a)*212); c.lineTo(Math.cos(a)*r,Math.sin(a)*r); c.stroke() }
c.fillStyle=ink; c.beginPath(); c.arc(0,0,204,0,7); c.fill(); c.strokeStyle=gold; c.lineWidth=9; c.stroke()
c.lineWidth=2.4; for(let r=92;r<198;r+=7){ c.globalAlpha=.55+.45*Math.sin(r); c.beginPath(); c.arc(0,0,r,0,7); c.stroke() } c.globalAlpha=1
// light sweep
c.save(); c.globalAlpha=.5; c.fillStyle=gold; for(const a of [-.8,2.34]){ c.beginPath(); c.moveTo(0,0); c.arc(0,0,198,a-.13,a+.13); c.fill() } c.restore()
c.fillStyle=gold; c.beginPath(); c.arc(0,0,84,0,7); c.fill(); c.fillStyle="#8f1022"; c.beginPath(); c.arc(0,0,74,0,7); c.fill()
c.fillStyle=cream; c.strokeStyle=cream; c.lineWidth=1; c.textAlign="center"; c.textBaseline="middle"; c.font="900 62px Inter Display Black"; c.fillText("WAX",0,-24); c.font="800 17px Inter Display ExtraBold"; c.fillText("33⅓  RPM",0,38); c.fillStyle=ink; c.beginPath(); c.arc(0,14,9,0,7); c.fill()
c.font="900 82px Inter Display Black"; c.fillStyle=cream; c.strokeStyle=gold; c.lineWidth=5; arc(c,"SELECTOR",0,0,306,-Math.PI/2,.262); c.font="900 50px Inter Display Black"; c.lineWidth=3; arc(c,"BROOKLYN",0,0,300,Math.PI/2,.165,true)
for(const s of [-1,1]){ c.save(); c.translate(s*300,48); c.fillStyle=gold; c.beginPath(); for(let i=0;i<10;i++){ const a=-Math.PI/2+i*Math.PI/5,r=i%2?11:27; c.lineTo(Math.cos(a)*r,Math.sin(a)*r) } c.fill(); c.restore() }
writeFileSync(S+"sonny-back.png",c0.toBuffer("image/png"))
