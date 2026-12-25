import { createCanvas, GlobalFonts } from "@napi-rs/canvas"; import { writeFileSync } from "fs"
GlobalFonts.registerFromPath("/usr/share/fonts/opentype/inter/InterDisplay-Black.otf","Heavy")
const S=(process.env.STOOP_WORK||".")+"/art/",c0=createCanvas(512,512),c=c0.getContext("2d"); const g="#e3ab45"
c.translate(256,262); c.fillStyle=g; const b=(...p)=>{c.beginPath();c.moveTo(p[0],p[1]);for(let i=2;i<p.length;i+=2)c.lineTo(p[i],p[i+1]);c.closePath();c.fill()}
// a king
b(-80,150,80,150,80,122,-80,122); b(-64,112,64,112,52,84,-52,84); b(-40,76,40,76,30,-30,-30,-30); b(-54,-38,54,-38,54,-56,-54,-56); b(-40,-64,40,-64,66,-128,24,-142,-24,-142,-66,-128); b(-9,-146,9,-146,9,-212,-9,-212); b(-30,-172,30,-172,30,-190,-30,-190)
c.strokeStyle=g; c.lineWidth=7; c.beginPath(); c.arc(0,-20,226,0,7); c.stroke(); c.lineWidth=3; c.beginPath(); c.arc(0,-20,212,0,7); c.stroke()
writeFileSync(S+"dez-back.png",c0.toBuffer("image/png"))
