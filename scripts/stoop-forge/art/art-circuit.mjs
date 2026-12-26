import { createCanvas, GlobalFonts } from "@napi-rs/canvas"; import { writeFileSync } from "fs"
GlobalFonts.registerFromPath("/usr/share/fonts/opentype/inter/InterDisplay-Black.otf","Heavy")
const S=(process.env.STOOP_WORK||".")+"/art/", c0=createCanvas(512,512), c=c0.getContext("2d")
c.textAlign="center"; c.textBaseline="middle"; c.setTransform(1,0,-.16,1,40,0); c.fillStyle="#0c0d11"; c.font="250px Heavy"; c.fillText("11",250,190); c.fillStyle="#ff2380"; c.fillRect(60,318,390,18); c.fillStyle="#0c0d11"; c.font="82px Heavy"; c.fillText("REDLINE",256,392); writeFileSync(S+"circuit-back.png",c0.toBuffer("image/png"))
