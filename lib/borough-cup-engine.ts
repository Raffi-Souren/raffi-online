/** The five rounds use the same nominal lap length as the solo time trial.
 * Only the cup awards points. An unfinished race never changes the table. */
export const BOROUGHS = [
  {
    name: "Brooklyn", course: "Fulton Flyers", tag: "BK", accent: "#bc4826",
    tip: "Cut under the El and save a drop for the climb.",
    sky: 0xffd7ad, water: 0x547f90, wall: 0xc07355, ink: 0x1b5451,
    signs: ["FULTON ST", "BEDFORD AV", "B-SIDE RECORDS"],
    path: [[0,3,175],[120,3,170],[183,4,100],[172,7,0],[194,12,-110],[100,14,-155],
      [0,7,-120],[-110,3,-194],[-183,3,-138],[-110,3,0],[-176,3,107],[-98,3,172]],
  },
  {
    name: "Queens", course: "World’s Fair", tag: "QN", accent: "#016b70",
    tip: "Late apex by the globe, then two long sweepers.",
    sky: 0xabe6ef, water: 0x599ebe, wall: 0xedd6a3, ink: 0x117d87,
    signs: ["FLUSHING MEADOWS", "111 ST", "CORONA PARK"],
    path: [[0,4,185],[102,4,143],[170,5,50],[140,4,-35],[67,3,-59],[74,6,-147],
      [-5,7,-187],[-115,7,-175],[-190,4,-90],[-181,3,36],[-120,3,85],[-85,4,158]],
  },
  {
    name: "The Bronx", course: "Grand Concourse", tag: "BX", accent: "#863553",
    tip: "Ride the hills. Start your slide before the stadium bend.",
    sky: 0xffb993, water: 0x704e77, wall: 0xbd5e44, ink: 0x2a3551,
    signs: ["161 ST", "THE BLEACHERS", "GRAND CONCOURSE"],
    path: [[0,3,152],[137,7,159],[188,9,72],[74,16,-12],[170,8,-116],[126,4,-196],
      [-70,3,-186],[-157,7,-123],[-186,18,-15],[-106,11,40],[-124,4,113],[-62,3,156]],
  },
  {
    name: "Manhattan", course: "Crosstown Cut", tag: "MN", accent: "#424589",
    tip: "Square turns. Countersteer before the next block.",
    sky: 0x958ebd, water: 0x384069, wall: 0x6887ac, ink: 0x412f62,
    signs: ["WEST SIDE", "CANAL ST", "LOWER EAST SIDE"],
    path: [[0,3,169],[145,3,169],[187,3,113],[187,3,-22],[131,3,-75],[56,4,-83],
      [34,6,-165],[-42,6,-194],[-145,3,-190],[-188,3,-125],[-187,3,0],[-116,3,43],[-101,3,139]],
  },
  {
    name: "Staten Island", course: "Ferry Finish", tag: "SI", accent: "#245788",
    tip: "Follow the wake up the bridge. Drop on the way down.",
    sky: 0x9cceef, water: 0x397eac, wall: 0xb3a084, ink: 0x224a76,
    signs: ["ST GEORGE", "NORTH SHORE", "LAST FERRY"],
    path: [[0,3,182],[100,3,166],[183,3,96],[160,5,-37],[129,17,-147],[38,21,-192],
      [-77,17,-174],[-156,5,-106],[-195,3,-26],[-142,3,47],[-69,4,56],[-58,4,133]],
  },
] as const

export interface CupDrive {
  round: number
  remainder: number
  gas: boolean
  launch: boolean
  hop: number
  direction: number
  cut: boolean
  held: boolean
  use: boolean
  pulse: number
  hits: number
}

export function cupDrive(round: number): CupDrive {
  return { round, remainder: 0, gas: false, launch: false, hop: 0, direction: 0, cut: false, held: false, use: false, pulse: 0, hits: 0 }
}

export const CUP_POINTS = [10, 7, 5, 3, 2, 1]

// Row zero is the player. Keep the same driver order across every grid.
// Finish history breaks ties by wins, then the most recent head-to-head.
export function cupStandings(history: number[][]) {
  return CUP_POINTS.map((_, index) => ({
    index,
    points: history.reduce((n, row) => n + CUP_POINTS[row.indexOf(index)], 0),
    wins: history.filter(row => row[0] === index).length,
  })).sort((a, b) => b.points - a.points || b.wins - a.wins ||
    (history.length ? history[history.length - 1].indexOf(a.index) - history[history.length - 1].indexOf(b.index) : 0))
}

export function finishOrder(distance: number, rivals: readonly { distance: number }[]) {
  return [distance, ...rivals.map(r => r.distance)].map((d, i) => ({ d, i }))
    .sort((a, b) => b.d - a.d).map(r => r.i)
}
