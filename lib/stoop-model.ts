import portraits from "./stoop-portraits.json"
import cats from "./stoop-cats.json"
import wild from "./stoop-wild.json"
import guests from "./stoop-guests.json"
import tailoring from "./stoop-tailoring.json"
import * as THREE from "three"

// Cut each rigid panel in mm. Limb lengths are normalized to 1000, so the
// pose can stretch along local Y without distorting the fighter's silhouette.
type P = [x: number, y: number, z: number]
type Ring = [y: number, depth: number, width: number, x?: number, colorAbove?: number]
const cream = 0xfff4d8, ink = 0x1a142a, gold = 0xffc14a

// Skin, shadow, hair, hair sheen, top, sleeve, trousers, piping, gloves.
const heads = [...cats, ...wild, ...guests]
const cast = [
  [0xffb184,0xb25a4d,0x302032,0x51303a,0xd43039,0xf8dbaa,0x303555,0xffbd34,0x3675be],
  [0xf0a17b,0xa55958,0x261930,0x463056,0x13bba9,0xf0a17b,0x174a67,0xffedab,0xe7fbf6],
  [0xc4744f,0x803f3d,0x261932,0x483452,0x343848,0x383952,0x383954,0xceeb50,0xced545],
  [0x9e5346,0x613040,0x271622,0x612c51,0x9253d3,0xb587f9,0x4e286e,0xff709b,0x42204b],
  [0x955143,0x5e2c32,0x241625,0x482435,0x164149,0x955143,0x0b5459,0xffbe34,0xef9c35],
  [0x955337,0x593140,0x18212f,0x313544,0x2372b7,0xff7318,0x273149,0x81fdd6,0xff752d],
  [0xc78139,0x683124,0x643023,0xa14727,0x482874,0xc78139,0x341655,0xffc43d,0x592054],
  [0xdc742e,0x843525,0x24192b,0xf5e9c1,0x074253,0xdc742e,0xffedc9,0xffbd47,0xcb1634],
  [0x425479,0x17223d,0x181d32,0x799ace,0x253d69,0x5182ae,0x182e52,0xffbc37,0xff9925],
  [0x89869b,0x564e67,0x26233a,0x9994a6,0x852c45,0x89869b,0x2b2b3c,0xffdf85,0x9d2238],
  [0xe08b64,0x9e4845,0xb1123c,0xff4149,0x381b34,0xb92b41,0x271832,0xffc651,0xd02b3e],
  [0x384566,0x182036,0x182036,0x36ffcf,0x182036,0x384566,0x242c48,0x36ffcf,0x414d72],
]

// Bake color into the triangles once. A jacket with trim and patches costs
// the same one draw as a plain sleeve. The faceted normals catch stage light.
class Panel {
  positions: number[] = []
  colors: number[] = []
  tint = new THREE.Color()

  tri(color: number, a: P, b: P, c: P) {
    const { r, g, b: blue } = this.tint.setHex(color)
    this.positions.push(...a,...b,...c)
    this.colors.push(r,g,blue,r,g,blue,r,g,blue)
  }

  stack(color: number, rows: Ring[], n = 12, z = 0) {
    const circles = rows.map(([y,d,w,x=0]) => Array.from({length:n}, (_,i): P => {
      const a = 2*Math.PI*i/n
      return [x+d*Math.cos(a),y,z+w*Math.sin(a)]
    }))
    for(let i=0;i<rows.length;i++) {
      const [y,,,x=0,band=color] = rows[i]
      const ring=circles[i], next=circles[i+1]
      for(let j=0;j<n;j++) {
        const k=(j+1)%n
        if(!i) this.tri(band,[x,y,z],ring[j],ring[k])
        if(!next) this.tri(rows[i-1][4] ?? color,[x,y,z],ring[k],ring[j])
        else {
          this.tri(band,ring[j],next[j],next[k])
          this.tri(band,ring[j],next[k],ring[k])
        }
      }
    }
  }

  oval(color: number, [x,y,z]: P, d: number, h: number, w: number, n=8) {
    const rows: Ring[] = []
    for(let i=0;i<=6;i++) {
      const a=Math.PI*(i/6-.5)
      rows.push([y+h*Math.sin(a),d*Math.cos(a),w*Math.cos(a),x])
    }
    this.stack(color,rows,n,z)
  }

  cord(color: number, radius: number, ...points: P[]) {
    for(let i=1;i<points.length;i++) {
      const a=new THREE.Vector3(...points[i-1]), b=new THREE.Vector3(...points[i])
      const delta=b.clone().sub(a)
      const q=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize())
      const ring=(p: THREE.Vector3): P[] => Array.from({length:6},(_,j) => {
        const angle=j*Math.PI/3
        return new THREE.Vector3(Math.cos(angle)*radius,0,Math.sin(angle)*radius).applyQuaternion(q).add(p).toArray()
      })
      const low=ring(a), high=ring(b)
      for(let j=0;j<6;j++) {
        const k=(j+1)%6
        this.tri(color,low[j],high[j],high[k])
        this.tri(color,low[j],high[k],low[k])
        this.tri(color,points[i-1],low[j],low[k])
        this.tri(color,points[i],high[k],high[j])
      }
    }
  }

  finish(material: THREE.Material, parent: THREE.Group) {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(this.positions,3))
    geometry.scale(.001,.001,.001)
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(this.colors,3))
    geometry.computeVertexNormals()
    const group=new THREE.Group()
    group.add(new THREE.Mesh(geometry,material))
    parent.add(group)
    return group
  }
}

// Blender is an offline authoring tool. Keep the beveled locks, frames
// and feline heads in the same vertex buffer as the rest of the portrait.
function sculpt(p: Panel, parts: (number | number[])[][]) {
  for(const [color, xyz, indices] of parts) {
    if (typeof color !== "number" || !Array.isArray(xyz) || !Array.isArray(indices)) continue
    const points: P[] = []
    for(let i=0; i<xyz.length; i+=3) points.push([xyz[i], xyz[i+1], xyz[i+2]])
    for(let j=0; j<indices.length; j+=3) {
      p.tri(color, points[indices[j]], points[indices[j+1]], points[indices[j+2]])
    }
  }
}

function portrait(id: number) {
  const p=new Panel()
  const [skin,shade,hair,sheen,,,,trim]=cast[id]
  if (id >= 6) {
    sculpt(p,heads[id-6])
    return p
  }
  if (id < 5) sculpt(p,portraits[id])
  const jaw = [78,63,76,65,92,69][id]
  const stubble = id===0 ? 0x804941 : id===4 ? hair : skin
  p.stack(skin,[
    [10,27,jaw*.42,66,stubble],[20,49,jaw*.68,50,stubble],
    [34,70,jaw*.86,31,stubble],
    [55,85,jaw,19],[96,106,97,3],[131,110,100,0],[163,108,100,-1],
    [189,112,101,-2],[233,105,94,-6],[268,88,79,-12],[288,45,48,-14],
  ],16)
  p.stack(skin,[[95,9,14,108,shade],[104,21,19,113],[117,18,14,114],[173,8,8,106]],8)
  p.cord(id===1 || id===3 ? 0xd84b66 : shade,5,[101,68,-26],[108,69,0],[101,68,26])
  p.cord(ink,3,[103,72,-26],[109,74,0],[103,72,26])
  if (!id || id===4) {
    p.cord(stubble,6,[100,77,-33],[108,85,-12],[110,83,0],[108,85,12],[100,77,33])
    p.oval(stubble,[104,54,0],5,11,13)
  }
  for(const s of [-1,1]) {
    p.oval(skin,[-7,126,99*s],25,35,15)
    p.oval(shade,[-9,126,112*s],14,22,5)
    if(id===1 || id===3) p.oval(gold,[-6,96,114*s],8,14,8)
    if(!id || id===4) p.cord(stubble,12,[3,129,92*s],[19,72,(jaw+2)*s],[57,44,jaw*.85*s])
    // Sloping brow, narrowed eyelid, iris and a catchlight.
    p.cord(cream,9,[104,143,19*s],[99,145,41*s],[87,149,59*s])
    p.oval(ink,[106,145,36*s],7,11,9)
    p.oval(cream,[113,148,34*s],2,3,3)
    p.cord(hair,4,[105,149,16*s],[97,154,47*s],[83,154,66*s])
    p.cord(hair,id===1 || id===3 ? 6 : 8,[109,165,14*s],[101,175,47*s],[84,172,68*s])
  }
  // Hairline, temples and back of the skull.
  p.oval(hair,[-53,188,0],81,101,104,12)
  p.oval(hair,[-9,231,0],125,79,111,12)
  for(const s of [-1,1]) p.oval(hair,[7,id===2?163:191,s*92],id===2?35:46,id===2?23:48,14)
  if(!id) {
    p.oval(hair,[-26,253,0],112,56,105,12)
  } else if(id===5) {
    // Kit’s reflective road helmet with vents and a short peak.
    p.stack(cast[id][4],[[185,130,117,-16],[221,139,123,-18],[275,125,106,-24],
      [318,95,84,-24],[338,33,53,-18]],16)
    p.oval(trim,[120,194,0],56,8,99,12)
    for(const side of [-1,1]) {
      p.cord(ink,8,[42,272,side*92],[-17,276,side*108],[-99,254,side*95])
      p.cord(ink,6,[36,189,side*111],[18,84,side*97],[51,18,side*60],[79,16,0])
      p.oval(trim,[14,136,side*115],24,27,10)
    }
  } else if(id===1) {
    // High ponytail with a gold clasp and swept bangs.
    p.cord(hair,39,[-92,258,0],[-166,290,0],[-238,258,0],[-283,183,0],[-295,71,0])
    p.oval(hair,[-166,285,0],57,46,41)
    p.oval(hair,[-228,254,0],57,50,41)
    p.oval(hair,[-277,186,0],48,58,40)
    p.cord(sheen,10,[-131,291,31],[-222,275,31],[-265,207,32],[-295,94,25])
    p.oval(trim,[-120,268,0],21,48,47)
    for(const s of [-1,1]) p.cord(hair,16,[78,243,58*s],[70,177,80*s],[27,108,99*s])
  } else if(id===2) {
    p.stack(trim,[[184,120,106,-4],[214,121,111,-4]],16)
    p.cord(trim,16,[-120,198,0],[-218,222,10],[-266,206,9])
    p.cord(trim,12,[-117,198,0],[-184,179,-9],[-240,180,-13])
    for(let i=-2;i<=2;i++) p.oval(i%2?hair:sheen,[54,268,i*35],53,51-Math.abs(i)*9,29)
  } else if(id===3) {
    for (const s of [-1,1]) {
      p.oval(trim,[-40,254,95*s],50,41,31)
      p.oval(hair,[-46,273,128*s],64,62,59,10)
      for(let j=0;j<3;j++) {
        const x=-91+j*30, z=(73+j*14)*s
        p.cord(j===1?trim:sheen,15,[x,236,z],[x-14,141,z],[x-36,55-j*16,z])
        p.oval(gold,[x-32,71-j*16,z],16,10,16)
      }
    }
  } else {
    p.stack(hair,[[217,119,106,-8],[287,113,112,-11],[302,91,97,-11]],12)
    for(const s of [-1,1]) p.cord(gold,5,[-54,201,96*s],[22,215,108*s])
  }
  return p
}

// The Blender panels use one indexed pattern per garment. Resolve material
// slots here so the same shapes can pick up each fighter's team colors.
function stitch(panel: Panel, piece: keyof typeof tailoring, id: number, width=1) {
  const [points, faces] = tailoring[piece]
  const [,,,,shirt,sleeve,pants,trim,glove] = cast[id]
  const shade = new THREE.Color(shirt).multiplyScalar(.54).getHex()
  const palette = [shirt,sleeve,trim,ink,cream,glove,shade,pants]
  // The same sole under canvas high-tops, boxing boots and armored greaves.
  if(piece==="runner") palette[4]=[cream,cream,ink,cream,shirt,cream,ink,shirt,cream,ink,ink,pants][id]
  const vertices: P[] = []
  for(let i=0;i<points.length;i+=3) {
    vertices.push([points[i],points[i+1],points[i+2]*width])
  }
  for(let i=0;i<faces.length;i+=4) {
    panel.tri(palette[faces[i]],vertices[faces[i+1]],vertices[faces[i+2]],vertices[faces[i+3]])
  }
}

// A folded belt with short, splayed ends. The knot sits forward of the hips
// so the fabric travels with the torso through a turn.
function sash(p: Panel, cloth: number, edge: number) {
  p.stack(cloth,[[49,154,193,-4,ink],[62,159,198,-4],[93,156,191,-4],
    [104,154,189,-4,edge],[112,152,186,-4],[130,147,182,-4]])
  for (const s of [-1,1]) {
    const hem=s===1?-67:-25
    p.stack(cloth,[[hem,24,29,154,edge],[hem+12,27,29,156],
      [hem+32,28,27,160],[25,26,23,168],[89,22,22,156]],6,s*34)
  }
  p.oval(cloth,[161,96,0],37,44,51)
}

function jacket(id: number) {
  const p=new Panel()
  const [skin,shade,,,shirt,,pants,trim]=cast[id]
  const bulk=[1,.86,.96,.91,1.11,.93,1.19,1.02,.91,1.23,.89,1.04][id]
  p.stack(pants,[[-84,113,154],[-36,142,187,-11],[66,128,177],[102,116,153]])
  p.stack(skin,[[474,95,104,-4,shade],[566,75,77,0,shade],[641,72,70,12]])
  const waist: Ring[]=id===1?[
    [4,143,186,-5,pants],[71,148,185,-5,pants],[117,141,177,-4,cream],
    [142,136,157,-3,ink],[166,135,145,0,skin],[213,132,136,1,ink],
    [229,133,141,1,cream],[246,137,145,2],
  ]:[
    [4,143,186,-5,ink],[16,146,190,-5,trim],[33,145,188,-5],
    [51,153,192,-5],[71,155,188,-5],[113,136,174,-4],
    [166,131,162*bulk,0],[218,127,151*bulk,1],
  ]
  p.stack(shirt,[
    ...waist,[273,133,169*bulk,4],
    [347,149,196*bulk,8],[426,157,218*bulk,5],[470,148,219*bulk,0],
    [506,125,210*bulk,-5],[531,109,172*bulk,-4],[562,80,92,0],
  ],16)
  if(id!==6 && id!==7) stitch(p,"collar",id)
  if(id===2) stitch(p,"hood",id)
  if(id===5) {
    p.cord(ink,22,[-17,527,-155],[144,450,-98],[164,390,-45],[146,255,75],[76,110,153])
    p.cord(trim,7,[149,451,-102],[170,390,-43],[151,257,72])
    p.stack(ink,[[105,147,177],[138,146,177]])
    // Messenger pouch under the cross-body strap.
    p.stack(ink,[[54,64,33,43],[71,98,51,43],[151,94,49,43,trim],
      [167,94,48,43,shirt],[199,78,39,43]],8,160)
    p.oval(ink,[47,151,207],18,25,8)
  }
  if(id===0 || id===3 || id===10 || id===11) stitch(p,"yoke",id,bulk)
  if (id===7 || id===6) {
    // Heavy lapels over a contrasting chest inset, with a high gold edge.
    p.stack(skin,[[304,15,17,139],[372,28,57,141],[425,28,90,145],
      [482,32,98,130],[510,30,94,108],[562,27,70,63]])
    for(const s of [-1,1]) {
      const lapel: P[]=[[143,298,0],[165,421,86*s],[122,500,117*s],[64,538,121*s],[0,546,110*s]]
      p.cord(id===7?cream:ink,31,...lapel)
      p.cord(trim,10,[151,291,23*s],[166,413,113*s],[121,498,144*s],[59,536,149*s],[0,542,138*s])
    }
    p.cord(trim,9,[140,126,-82],[146,215,-47],[153,287,0])
    sash(p,id===7?cast[id][8]:shirt,trim)
  } else if(!id || id===2 || id===8) {
    p.cord(cream,6,[145,17,0],[154,68,0],[134,163,0],[133,230,0],[161,358,0],[166,429,0],[152,474,0],[100,553,0])
    p.oval(trim,[156,476,0],8,18,7)
    for(const s of [-1,1]) {
      p.cord(ink,10,[72,123,151*s],[103,201,93*bulk*s])
      p.cord(cream,5,[78,122,150*s],[108,201,92*bulk*s])
    }
    if(!id) {
      // Chenille varsity R.
      p.cord(trim,9,[136,361,106],[143,439,104],[157,439,61],[158,410,60],[145,401,97],[152,362,59])
      for(let y=90;y<398;y+=59) p.oval(gold,[y>310?163:y>270?145:133,y,-17],7,7,7)
    } else {
      for(const s of [-1,1]) p.cord(trim,17,[152,401,36*s],[118,467,146*s],[5,492,208*s])
      if(id===2) {
        p.stack(ink,[[44,157,201,-4,trim],[58,161,204,-4],[126,149,184,-4]])
        p.oval(trim,[154,84,0],14,29,42)
      }
    }
  } else if (id===3 || id===10) {
    for(const s of [-1,1]) p.cord(trim,19,[158,354,0],[155,401,80*s],[110,462,143*s],[0,489,190*s])
    if (id===10) sash(p,cast[id][8],trim)
    else {
      p.stack(ink,[[81,162,200,-4],[113,153,188,-4],[147,143,173,-3]])
      p.oval(trim,[150,113,0],16,29,36)
    }
  } else {
    // Split warm-up vest over a contrast singlet.
    for(const s of [-1,1]) p.cord(trim,10,[158,352,0],[156,423,69*s],[117,505,94*s],[83,525,132*s],[31,545,127*s])
    if(id===4 || id===9) {
      p.stack(ink,[[65,163,204,-4],[87,161,201,-4],[116,153,190,-4]])
      p.oval(trim,[156,82,0],18,42,56)
      p.oval(ink,[174,82,0],7,30,35)
    } else if(id===11) {
      p.stack(ink,[[62,157,196,-4,trim],[74,156,194,-4],[147,144,182,-4]])
      p.oval(trim,[146,111,0],12,23,44)
    } else if(id===5) {
      for(const y of [130,166]) p.cord(cream,8,[134,y,0],[121,y+18,72],[76,y+39,122],[0,y+65,135])
    }
  }
  return p
}

function arm(id: number, side: number) {
  const [,,,,shirt,sleeve,,trim,glove]=cast[id]
  const upper=new Panel(), lower=new Panel(), fist=new Panel()
  const bare=id===1 || id===4 || id===6 || id===7 || id===9
  const size=[86,67,79,85,96,77,115,92,73,120,78,87][id]
  upper.stack(sleeve,[
    [-1150,33,33],[-1050,60,61],[-846,65,64],[-619,size*.97,size*.93,5],
    [-440,size,size*.96,7],[-224,size*.94,size],[-77,size*1.1,size*1.05],
    [84,size*1.05,size],[190,size*.77,size*.77],[264,32,30],
  ])
  if(!bare) {
    stitch(upper,"sleeve",id,size/86)
    upper.stack(shirt,[[-348,size+4,size+4,3,trim],[-311,size+3,size+3,3],[-216,size+4,size+3]])
    if(!id) {
      upper.oval(shirt,[0,-52,side*88],65,181,16)
      upper.cord(trim,10,[19,50,side*100],[-18,-54,side*104],[17,-54,side*104],[-19,-158,side*100])
    }
    if(id===2 || id===8 || id===11) upper.cord(trim,11,[0,50,side*83],[0,-408,side*81],[0,-690,side*76],[0,-870,side*64])
  } else if(id===4) {
    upper.stack(ink,[[-536,103,101,6,trim],[-501,104,102,6],[-388,104,103,7]])
  } else if(id===1) {
    upper.stack(shirt,[[-557,73,72,6,cream],[-512,73,72,6],[-400,74,72,6]])
  }
  if(id===3 || id===9 || id===11) {
    // Puffed jacket caps, and overlapping plates on the two armored fighters.
    const cap=size+(id===9?13:22)
    upper.stack(shirt,[[-380,cap-17,cap-17,5,trim],[-309,cap-10,cap-8,3],
      [-153,cap,cap],[72,cap,cap],[202,size,size],[283,48,48]])
    if(id!==3) upper.stack(ink,[[-574,size+13,size+9,7,trim],[-526,size+19,size+13,6],[-381,size+21,size+13,5]])
  } else if (id===2 || id===8) {
    // A cropped track jacket for Nico, contrast flight epaulettes for Jet.
    const panel=id===2?cream:shirt
    upper.stack(panel,[[-575,93,92,5,trim],[-518,95,94,5],[-233,101,99,3],
      [-175,104,101,3,shirt],[54,100,95],[172,80,78],[206,66,64]])
    upper.cord(trim,12,[0,-105,side*101],[0,54,side*94],[0,157,side*78])
  } else if (id===6) {
    upper.stack(shirt,[[-277,121,120,0,gold],[-192,133,128],[-60,134,129],
      [94,128,122,0,gold],[166,103,99]])
  }
  lower.stack(sleeve,[
    [-1025,44,44],[-780,53,51],[-506,64,60],[-380,size*.87,size*.87],
    [-222,size*.9,size*.9],[-66,65,63],[81,58,57],[146,33,33],
  ])
  if(id===7 || id===10 || id===11) {
    lower.stack(ink,[[-1040,60,57,0,glove],[-904,68,67,0,trim],[-845,70,69],
      [-460,88,85,0,glove],[-361,91,88,0,trim],[-302,92,89],[-276,85,84]])
    lower.cord(trim,10,[0,-819,side*70],[24,-540,side*78],[0,-452,side*85])
  } else {
    lower.stack(glove,[[-1040,60,57,0,ink],[-963,63,60],[-774,71,68,0,cream],
      [-706,71,68],[-648,68,67,0,trim],[-605,66,65]])
  }
  if(id===0 || id===1 || id===5) {
    const band=id===0?shirt:id===1?glove:trim
    lower.stack(band,[[-610,73,71],[-558,74,72,0,ink],[-477,78,76],[-423,79,77]])
  }
  if(id===7) {
    for(let k=0;k<3;k++) {
      const y=-200-k*207
      upper.cord(ink,14,[-65,y-58,side*63],[8,y,side*size],[66,y+85,side*54])
    }
  }
  if(id===6 || id===9) {
    if(id===6) upper.stack(trim,[[-616,120,116,6],[-468,122,120,6,ink],[-419,124,120,6]])
    lower.stack(ink,[[-710,81,77,0,trim],[-610,86,85],[-452,103,101,0,trim],[-367,112,110]])
  }
  // Padded cuff, knuckles, thumb and stitched contrast stripe.
  stitch(fist,"glove",id)
  fist.oval(glove,[60,-32,-46*side],53,41,42)
  fist.cord(cream,5,[35,86,-28],[57,94,0],[35,86,28])
  fist.oval(trim,[28,24,side*78],23,25,9)
  return {upper,lower,fist}
}

function leg(id: number, side: number) {
  const [skin,,,,shirt,,pants,trim,glove]=cast[id]
  const upper=new Panel(), lower=new Panel(), shoe=new Panel()
  const shorts=id===4 || id===6 || id===9
  const w=[96,81,104,105,97,86,110,125,86,117,86,97][id]
  // Cut the trunks and thigh together. Layering the same size of shorts
  // over each fighter's leg let the bigger quads poke through the fabric.
  if (shorts) {
    const hem=id===4?-662:id===6?-460:-535
    upper.stack(skin,[
      [-1130,31,33],[-1087,72,65],[-999,78,74],[-903,83,74],
      [hem-30,w,w*.87,4],[hem,w+20,w+6,4,trim],[hem+53,w+21,w+7,4,pants],
      [-181,w+27,w+11,0,pants],[-57,w+25,w+9,-5,pants],[48,w+6,w*.84,-8,pants],[102,84,75,-8],
    ])
    upper.cord(trim,10,[4,hem+39,(w+7)*side],[0,-181,(w+11)*side],[-5,-57,(w+9)*side])
  } else upper.stack(pants,[
    [-1130,31,33],[-1087,72,65],[-999,78,74],[-903,83,74],
    [-689,w,w*.87,4],[-378,w+15,w,5],[-183,w+22,w+4],[-63,w+22,w+7,-6],[38,w+3,w*.79,-8],[98,w*.86,w*.65,-8],
  ])
  if (id===7) {
    // Three raking claw marks follow the taper of the outside thigh.
    for(let i=0;i<3;i++) {
      const y=-181-i*163, width=w+6-i*6
      upper.cord(shirt,17,[-85,y-191,side*(width-43)],[-40,y-78,side*(width-9)],
        [16,y,side*width],[91,y+32,side*(width-29)])
    }
  }
  if (id===0 || id===2 || id===1 || id===8 || id===11) upper.cord(trim,10,[0,0,side*(w+10)],[5,-335,side*w],[0,-908,side*75])
  if (id===3) {
    upper.stack(ink,[[-1074,81,76,0,trim],[-1034,85,78],[-890,90,82,0,trim],[-854,90,84]])
    upper.oval(shirt,[77,-955,0],26,130,52)
  }
  lower.stack(shorts?skin:pants,[
    [-1017,54,51],[-899,64,60],[-786,shorts?50:68,shorts?49:66],[-543,w*.79,w*.75,-11],
    [-310,w*.91,w*.84,-13],[-166,w*.88,w*.82,-7],[-53,74,71],[44,67,68],[107,53,53],
  ])
  if (id===0 || id===2 || id===1 || id===8 || id===11) lower.cord(trim,10,[0,0,side*71],[-13,-330,side*w*.84],[0,-805,side*66])
  lower.stack(shorts?cream:ink,[[-980,65,64],[-845,70,68,0,trim],[-809,71,69],[-760,72,69]])
  // Sneaker with a tapered toe, rubber outsole, padded tongue and eyelets.
  if(id===7 || id===9 || id===10 || id===11 || id===4 || id===6) {
    // Tall shin guards, a folded cuff, and a reinforced instep.
    const calf=w*.91
    lower.stack(id===4?shirt:ink,[[-1000,74,72],[-878,80,76,0,glove],
      [-791,81,75],[-552,calf+3,calf,-10],[-317,calf+10,calf,-12,trim],
      [-267,calf+8,calf,-11],[-193,calf+6,calf,-7,glove],[-165,calf+4,calf,-6]])
  } else if(!shorts) stitch(lower,"ankle",id,w/91)
  stitch(shoe,"runner",id)
  shoe.oval(shirt,[-28,16,0],48,53,67)
  for (let i=0;i<3;i++) shoe.cord(ink,5,[89+i*27,39-i*14,-26],[89+i*27,39-i*14,26])
  for(const s of [-1,1]) shoe.cord(trim,9,[1,-12,68*s],[47,8,69*s],[92,-24,72*s])
  return {upper,lower,shoe}
}

export function createStoopModel(id: number) {
  const root=new THREE.Group()
  const material=new THREE.MeshPhongMaterial({ vertexColors:true, shininess:14, specular:0x151021 })
  const mount=(p: Panel) => p.finish(material,root)
  const limbs = (side: number) => {
    const a=arm(id,side), l=leg(id,side)
    return {
      arm: {upper:mount(a.upper),lower:mount(a.lower),fist:mount(a.fist)},
      leg: {upper:mount(l.upper),lower:mount(l.lower),shoe:mount(l.shoe)},
    }
  }
  const near=limbs(1), far=limbs(-1)
  return {root, body:mount(jacket(id)), head:mount(portrait(id)),
    arms:[near.arm,far.arm] as const, legs:[near.leg,far.leg] as const }
}
