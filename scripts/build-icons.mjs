// Renders the site's icons from public/icon.svg: favicon.ico (16, 32 and 48) and
// apple-icon.png (180, full bleed so iOS rounds it). Run after editing the SVG:
//   node scripts/build-icons.mjs
import { readFileSync, writeFileSync } from "node:fs"
import { chromium } from "playwright"

const svg = readFileSync("public/icon.svg", "utf8")
// iOS masks the home-screen icon itself, so the touch icon has square corners.
const square = svg.replace(/(<rect width="(\d+)" height="\2") rx="[\d.]+"/, '$1 rx="0"')
if (square === svg) throw new Error("icon.svg: could not square off the background for the touch icon")
const uri = (text) => "data:image/svg+xml;base64," + Buffer.from(text).toString("base64")

const browser = await chromium.launch()
const page = await browser.newPage({ deviceScaleFactor: 1 })
async function render(text, size) {
  await page.setViewportSize({ width: size, height: size })
  await page.setContent(`<body style="margin:0;background:transparent"><img src="${uri(text)}" width=${size} height=${size} style="display:block"></body>`)
  await page.locator("img").evaluate((img) => img.decode())
  return page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } })
}

writeFileSync("public/apple-icon.png", await render(square, 180))
const pngs = []
for (const size of [16, 32, 48]) pngs.push([size, await render(svg, size)])
await browser.close()

// An .ico holding PNGs: a 6-byte header, 16 bytes per image, then the images.
const header = Buffer.alloc(6 + 16 * pngs.length)
header.writeUInt16LE(1, 2)
header.writeUInt16LE(pngs.length, 4)
let offset = header.length
pngs.forEach(([size, png], index) => {
  const at = 6 + 16 * index
  header.writeUInt8(size, at)
  header.writeUInt8(size, at + 1)
  header.writeUInt16LE(1, at + 4)
  header.writeUInt16LE(32, at + 6)
  header.writeUInt32LE(png.length, at + 8)
  header.writeUInt32LE(offset, at + 12)
  offset += png.length
})
writeFileSync("public/favicon.ico", Buffer.concat([header, ...pngs.map(([, png]) => png)]))
console.log("wrote public/favicon.ico and public/apple-icon.png")
