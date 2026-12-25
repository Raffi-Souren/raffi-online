// The rifle, gloves and sights are painted just twice per cabinet. All motion
// follows the existing shot clock, independent of render rate and input device.
export function blasterPose(shot: number) {
  const kick = Math.min(1, shot * 10)
  return { kick, flash: Math.max(0, 2 * kick - 1) }
}

export function paintBlaster(hot: boolean) {
  const art = document.createElement("canvas")
  art.width = 376
  art.height = 230
  const c = art.getContext("2d")!
  c.translate(110, 202)
  c.lineJoin = "round"
  const dark = "#0b1020", blue = "#243044", metal = "#617586", glint = "#b4c3c3"
  const orange = "#e99445", glow = hot ? "#ff6241" : "#60ffe7"
  function plate(path: string, fill: string, edge = 0) {
    const p = new Path2D(path)
    if (edge) {
      c.strokeStyle = dark
      c.lineWidth = edge
      c.stroke(p)
    }
    c.fillStyle = fill
    c.fill(p)
  }

  // The support glove comes up underneath the vented front guard.
  plate("M-103 25L-34 -48L1 -58L25 -94L68 -71L32 -12L24 25Z", blue, 7)
  plate("M-87 17L-30 -44L-4 -51L-28 -28Z M-50 21L9 -32L-6 2Z", metal)
  plate("M-34 -38L-21 -58L19 -46L38 -17L21 -2L0 -30Z", dark, 4)
  plate("M-30 -44L-23 -55L12 -43L31 -19L17 -15L3 -33Z", orange)
  plate("M79 24L99 -50L156 -64L182 27Z", blue, 6)
  plate("M115 -48L146 -43L157 23L98 23Z", dark)
  plate("M154 -46L202 -30L256 26L161 26L143 -12Z", blue, 6)
  plate("M161 -29L192 -19L223 20L179 0Z", metal)

  // Steel muzzle collar, front post, barrel and the three exposed coil rings.
  plate("M3 -157L11 -169L34 -169L90 -141L93 -106L58 -93L2 -140Z", dark, 5)
  plate("M4 -155L12 -168L34 -168L82 -141L52 -134Z", metal)
  plate("M10 -163L14 -168L34 -168L70 -149L33 -160Z", glint)
  plate("M4 -149L68 -119L62 -106L4 -140Z", blue)
  plate("M15 -159L15 -181L22 -183L25 -167L36 -167L37 -180L43 -175L45 -154L35 -150Z", dark, 3)
  plate("M18 -179L21 -180L22 -169L19 -170Z M38 -177L41 -175L42 -169L38 -171Z", glow)
  for (let i = 0; i < 3; i++) {
    c.save()
    c.translate(i * 12, i * 6)
    plate("M21 -126L20 -145L28 -157L50 -158L56 -153L32 -152L26 -142L28 -120Z", glow, 5)
    c.restore()
  }
  plate("M25 -111L42 -135L101 -113L133 -87L104 -50L57 -62Z", blue, 5)
  plate("M32 -111L42 -127L109 -89L100 -74Z", metal)
  for (let i = 0; i < 5; i++) {
    c.save()
    c.translate(49 + i*10, -112 + i*5.5)
    plate("M0 0L-6 7L-2 10L5 2Z", dark)
    c.restore()
  }
  plate("M-20 -57L-8 -77L10 -87L21 -108L41 -101L57 -76L60 -55L34 -30L3 -52Z", blue, 5)
  plate("M2 -73L19 -96L39 -90L50 -75L41 -67L24 -82Z", metal)
  plate("M8 -71L28 -74L46 -56L27 -41L16 -56Z", dark)
  plate("M10 -87L17 -105Q29 -126 43 -112L53 -98L41 -88L31 -96L27 -78Z", "#af6740", 4)
  plate("M18 -105Q29 -123 42 -110L33 -108L24 -99Z", "#ffc082")
  plate("M-6 -67L-1 -74L24 -69L42 -55L34 -49L21 -62Z", "#4f6076")

  // Stamped receiver with a stepped rail and a U-shaped rear sight.
  plate("M57 -116L78 -141L112 -141L202 -96L217 -75L215 -25L185 -10L78 -60Z", blue, 6)
  plate("M59 -115L79 -140L112 -140L199 -96L147 -94L130 -80Z", metal)
  plate("M61 -117L78 -140L109 -140L92 -135L80 -135L72 -123L137 -91L131 -83Z", glint)
  plate("M62 -111L130 -77L129 -36L66 -67Z", "#495466")
  plate("M69 -100L122 -74L122 -49L69 -74Z", dark)
  plate("M76 -92L115 -73L115 -59L76 -77Z", glow)
  for (let i = 0; i < 4; i++) {
    c.save()
    c.translate(81 + i*9, -95 + i*4.3)
    plate("M0 0L4 2L1 21L-3 19Z", dark)
    plate("M0 -44L18 -45L25 -41L7 -40Z", blue, 2)
    c.restore()
  }
  plate("M130 -79L145 -96L196 -96L212 -78L209 -32L192 -19L147 -21L130 -36Z", dark, 4)
  plate("M140 -75L151 -86L193 -86L205 -76L201 -39L191 -30L149 -32L138 -43Z", metal)
  plate("M141 -68L202 -68L199 -39L189 -31L149 -33L139 -44Z", blue)
  plate("M151 -57L192 -57L188 -38L155 -38Z", dark)
  plate("M155 -53L187 -53L185 -48L157 -48Z", glow)
  plate("M158 -44H184L182 -41H160Z", glow)
  plate("M110 -102L110 -130L124 -134L134 -118L151 -118L151 -132L166 -129L174 -100L159 -90L134 -91Z", dark, 4)
  plate("M114 -130L123 -132L129 -121L122 -120Z M154 -129L164 -126L166 -119L154 -119Z", orange)
  plate("M113 -122L134 -106L164 -106L168 -102L135 -101L113 -115Z", metal)
  plate("M132 -97L164 -97L159 -93L137 -93Z", glint)
  return art
}

export function drawBlaster(c: CanvasRenderingContext2D, art: HTMLCanvasElement, shot: number, bob: number) {
  const {width, height} = c.canvas
  const scale = Math.min(width / 660, height / 500)
  const { kick, flash } = blasterPose(shot)
  c.save()
  c.translate(width / 2 + scale * (5 * kick - bob), height + scale * (bob - 5 * kick))
  c.scale(scale, scale)
  c.rotate(-.03 * kick)
  if (flash > 0) {
    c.save()
    c.translate(16, -165)
    c.scale(flash, flash)
    const light = c.createRadialGradient(0, 0, 0, 0, 0, 87)
    light.addColorStop(0, "#fbffff")
    light.addColorStop(.28, "#56ffeea8")
    light.addColorStop(1, "#28ceff00")
    c.fillStyle = light
    c.fillRect(-87, -87, 174, 174)
    c.fillStyle = "#efffff"
    c.fill(new Path2D("M-11 -11L-29 -62L-1 -22L11 -43L9 -11L54 -19L12 5L7 18L-10 7L-55 16L-19 -4L-61 -26Z"))
    c.restore()
  }
  c.drawImage(art, -110, -202)
  c.restore()
}
