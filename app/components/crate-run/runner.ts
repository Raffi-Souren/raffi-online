import { PLAYER_W, type CrateRunState } from "@/lib/crate-run-engine"
import { DIG_COLORS as C } from "@/lib/crate-run-palette"

// One dot per backing pixel at the game's 2× scale. The glass catches the
// cool light from the train, leaving the hot shell and pink fleece distinct.
const ink: Record<string, string> = {
  "#": C.outline, W: "#fff4ed", L: "#ffb78b", O: C.helmet, R: "#ef352c", D: "#9f2637",
  V: "#594188", I: "#292047", B: "#37668d", T: C.visorGlint, A: "#a18ee1",
  P: C.player, H: "#ffe0e9", F: "#ef5185", S: "#a62c5b", J: "#343453",
}

// Group the pixels once by ink. Build paths lazily so importing the
// component on the server doesn't need a browser canvas.
function sprite(...rows: string[]) {
  let paths: Map<string, Path2D> | undefined
  return (ctx: CanvasRenderingContext2D, x: number, y: number) => {
    if (!paths) {
      const layers = new Map<string, Path2D>()
      rows.forEach((row, dy) => {
        for (let dx = 0; dx < row.length; dx++) {
          const key = row[dx]
          if (key === ".") continue
          const path = layers.get(key) ?? new Path2D()
          const start = dx
          while (row[dx + 1] === key) dx++
          path.rect(start, dy, dx - start + 1, 1)
          layers.set(key, path)
        }
      })
      paths = layers
    }
    ctx.save()
    ctx.translate(x, y)
    paths.forEach((path, key) => {
      ctx.fillStyle = ink[key]
      ctx.fill(path)
    })
    ctx.restore()
  }
}

const helmet = sprite(
  ".......########......",
  ".....##LWW####I##....",
  "...##LOOOO####IRO#...",
  "..#LOOOORRRRRROOOL#..",
  ".#LOOIRRRROOOOOOOOL#.",
  ".#OOIVIRROOOOOORRRR#.",
  "#OOIVAIRR############",
  "#RIVVIIR##BBTTWBI###.",
  "#IAVIRR#V#IBTTBI####.",
  "#VVIROO#A#IBTBI#####.",
  "#IIROOIV##IBBI######.",
  ".#ROOIVIIR########RR#",
  ".#OOIVIIRRROOOOOOOOO#",
  "..#IVIIDRROOOIIIRROO#",
  "...#IIDDRRROORRRRRO#.",
  "....####DDRRRRRRRD#..",
  "........##########...",
)

const hoodie = sprite(
  "..#######..............",
  ".#HPPPPPF###...........",
  "#HPFFFFFSSSS########...",
  "#PFFSSSSSFFFSSSSSSFP#..",
  ".#FFSFFPPPPPHHSPWH.P#..",
  "..#SSFPHHPP..W..H..F#..",
  "...#SFPPPP...W..H..F#..",
  "...#SFPPFF...H.....F#..",
  "...#SFFFSS.........F#..",
  "...#SSSF..FF...FFFFS#..",
  "...#SFF..F..FFFF..FS#..",
  "....#SSFFFFFFFFFFSS#...",
  ".....##############....",
)

const pocket = sprite(
  "...###....",
  "..#HPPF...",
  ".#HPPPPF..",
  ".#PPFPPF..",
  "#PPFFSFF..",
  "#PFFPPPPF.",
  ".#FFPPFFS#",
  "..#SSFFSI#",
  "...######.",
)
const visorTap = sprite(
  ".......###.",
  "......#JJJ#",
  "......#J#I#",
  ".....#HPS##",
  "....#HPPF#.",
  ".###HPPF#..",
  "#HPPPPFF#..",
  "#PPPFFF#...",
  "#PFFSS#....",
  ".#####.....",
)
const drive = sprite(
  ".........###.",
  "..###...#IIJ#",
  ".#HPPF.#HPII#",
  "#HPPPPFHPFF#.",
  "#PPFPPPPFF#..",
  ".#FFFFFSS#...",
  "..#######....",
)
const swing = sprite(
  "....####.",
  "...#HPPF#",
  "..#HPPPF#",
  ".#HPPFFS#",
  "#HPFFFS#.",
  "#FFSS##..",
  "#JJ##....",
  ".##......",
)
const stance = sprite(
  "..##############...",
  ".#IJJJJJ#IIIIII#...",
  ".#IIJJJI##IIJI##...",
  ".#IIIII#..#IIII##..",
  ".#PP###...#PP###...",
  ".#WWWWW#..#WWWWW#..",
  ".#######..#######..",
)
const stride = sprite(
  ".......#########.....",
  ".##..##IIIIIIJJI#....",
  "#WW##IIIII##JJJJJ#...",
  "#WPIIIII##..##IJJI###",
  ".#WII###......#IPPWW#",
  "..###.........#WWWW#.",
  "...............####..",
)
const passing = sprite(
  "...###########....",
  "..#IIIIIJJJJJ#....",
  ".#PPII#IJJJJ#.....",
  ".#WW##.IIIII#.....",
  "..##..#IIIIPP#....",
  "......#WWWWWWW#...",
  "......#########...",
)
const tuck = sprite(
  "...........########..",
  ".##..#######JJJJJJ#..",
  "#WW##IIIIIJJJJ##II##.",
  "#WPIIIII##JJJI##PPW#.",
  ".#WIII##..####.##WW#.",
  "..####...........##..",
)

export function drawRunner(ctx: CanvasRenderingContext2D, player: CrateRunState["player"], camera: number, idleTime: number, throwing = false) {
  if (player.grace > 0 && Math.floor(player.grace * 12) % 2 === 0) return
  const x = Math.round(player.x - camera)
  const y = Math.round(player.y)
  const step = Math.floor(player.walk / 7) % 4
  const running = player.onGround && player.walk > 0
  const passingFoot = running && step % 2 === 1
  const beat = idleTime % 6

  // The hoodie fills the same 8×4 panel in both directions.
  ctx.fillStyle = C.player
  ctx.fillRect(x + 1, y + 7, 8, 4)
  ctx.save()
  ctx.translate(x + (player.facing < 0 ? PLAYER_W + 1 : -1), y - 1)
  ctx.scale(player.facing / 2, 0.5)
  if (!player.onGround) {
    const feet = player.vy < 0 ? tuck : stride
    feet(ctx, 2, 23)
  } else if (running) {
    const feet = passingFoot ? passing : stride
    feet(ctx, 2, 23)
  } else {
    stance(ctx, 2, 23)
  }
  hoodie(ctx, 0, 12)
  helmet(ctx, running ? 2 : 1, passingFoot ? 1 : 0)
  if (throwing) {
    drive(ctx, 11, 15)
  } else if (!player.onGround) {
    drive(ctx, 11, player.vy < 0 ? 13 : 16)
    swing(ctx, 0, 15)
  } else if (running) {
    if (step < 2) drive(ctx, 8, 16)
    else swing(ctx, 0, 16)
  } else if (beat > 1.7 && beat < 2.35) {
    // Lift a glove to the hinge. The reflection travels across the visor.
    visorTap(ctx, 4, beat < 1.84 || beat > 2.21 ? 13 : 9)
    const shine = Math.floor((beat - 1.84) * 24)
    if (shine >= 0 && shine < 8) {
      ctx.fillStyle = ink.W
      ctx.fillRect(13 + shine, 7, 1, 2)
      ctx.fillRect(12 + shine, 9, 1, 1)
    }
  } else {
    pocket(ctx, 4, 16)
  }
  ctx.restore()
}
