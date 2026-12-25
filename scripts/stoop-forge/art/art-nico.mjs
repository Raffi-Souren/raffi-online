import { createCanvas, GlobalFonts } from "@napi-rs/canvas"; import { writeFileSync, readdirSync } from "fs"
const D="/usr/share/fonts/opentype/inter/"; for(const f of readdirSync(D)) if(/Display-(Black|ExtraBold)\.otf$/.test(f)) GlobalFonts.registerFromPath(D+f, f.includes("Black")?"Heavy":"Bold")
const S=(process.env.STOOP_WORK||".")+"/art/"
for(const [name,top,num] of [["front","LOÍZA","7"],["back","CRUZ","7"]]){ const c0=createCanvas(512,512),c=c0.getContext("2d"); c.textAlign="center"; c.textBaseline="middle"; c.lineJoin="round"
 const put=(t,x,y,px,w)=>{ c.font=`${px}px Heavy`; c.lineWidth=w*2.4; c.strokeStyle="#e01c80"; c.strokeText(t,x,y); c.lineWidth=w; c.strokeStyle="#ffc21a"; c.strokeText(t,x,y); c.fillStyle="#b6ff2e"; c.fillText(t,x,y) }
 put(top,256,110,118,12); put(num,256,330,290,20); writeFileSync(S+`nico-${name}.png`,c0.toBuffer("image/png")) }
