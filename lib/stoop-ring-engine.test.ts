import { loadStoopPictures, stoopScore } from "./stoop-fighter-scene"
import assert from "node:assert/strict"
import { test } from "node:test"
import * as THREE from "three"
import { readFileSync } from "node:fs"
import { gunzipSync } from "node:zlib"
import { readStoopFile, STOOP_FILES, type StoopFile } from "./stoop-fighter-file"
import { keepStoopFile } from "./stoop-fighter-model"
import { createRing as buildRing } from "./stoop-ring"
import { STOOP_FINISH_FRAMES, advanceStoop, createStoop, stepStoop, stoopFinishFrame, STOOP_CAST, STOOP_IDLE, STOOP_RIVALS } from "./stoop-fighter-engine"

// The same files the browser downloads.
const files = new Map<number, StoopFile>()
function fighterFile(id: number) {
  let file = files.get(id)
  if (!file) {
    const raw = gunzipSync(readFileSync(`public/arcade/stoop/${STOOP_FILES[id]}.bin`))
    files.set(id, file = readStoopFile(raw.buffer.slice(raw.byteOffset, raw.byteOffset+raw.byteLength) as ArrayBuffer))
  }
  return file
}
function createRing(stage: number, pick = 0, rival = stage+1) {
  for (const id of [pick,rival]) keepStoopFile(id,fighterFile(id))
  return buildRing(stage,pick,rival)
}
/** Every drawn point, after the skeleton has moved it. */
function eachPoint(mesh: THREE.Mesh, visit: (p: THREE.Vector3) => void) {
  const point = new THREE.Vector3(), count = mesh.geometry.attributes.position.count
  for (let i=0;i<count;i++) visit(mesh.getVertexPosition(i,point).applyMatrix4(mesh.matrixWorld))
}

test("the arcade face-off brings both fighters close with space above their heads, then restores match positions", () => {
  // Check the still preview and the point where Pia's raised hand swings closest to her face.
  for (let pick=0; pick<STOOP_CAST.length; pick++) for (const frame of [0,36]) {
    const s = createStoop(pick)
    s.frame = frame
    const ring = createRing(0,pick,s.rival)
    ring.pose(s,true)
    const close = ring.camera.position.z
    for (const name of ["player","rival"]) {
      const fighter = ring.scene.getObjectByName(name)!
      // Everybody holds a pose of their own here, some with a hand up high,
      // so check what the player sees: no glove or sleeve across the face.
      const face = fighter.children[13].localToWorld(new THREE.Vector3(.08,.06,0)).project(ring.camera)
      const mesh = fighter.getObjectByProperty("type","SkinnedMesh") as THREE.SkinnedMesh
      const { skinIndex, skinWeight } = mesh.geometry.attributes
      let closest = Infinity, i = -1
      eachPoint(mesh,p => {
        i++
        const bone = mesh.skeleton.bones[skinIndex.getX(i)].name
        if (skinWeight.getX(i) < .5 || !/^(hand|fore|elbow)/.test(bone)) return
        p.project(ring.camera)
        closest = Math.min(closest,Math.hypot((p.x-face.x)*16/9,p.y-face.y))
      })
      assert.ok(Number.isFinite(closest) && closest > .09, `${name} ${pick} frame ${frame}: arm clearance ${closest}`)
      const bounds = new THREE.Box3().setFromObject(fighter,true)
      const top = new THREE.Vector3(fighter.position.x,bounds.max.y,0).project(ring.camera)
      const base = fighter.position.clone().project(ring.camera)
      assert.ok(top.y < .94 && top.y-base.y > 1.95, `${pick} ${name} height ${top.y-base.y} top ${top.y}`)
      assert.ok(Math.abs(top.x) > .32 && Math.abs(top.x) < .72)
    }
    ring.pose(s)
    assert.ok(ring.camera.position.z > close)
    assert.equal(ring.scene.getObjectByName("player")!.position.x,(s.player.x-320)/75)
    assert.equal(ring.scene.getObjectByName("rival")!.position.x,(s.cpu.x-320)/75)
    ring.dispose()
  }
})

test("Stoop Ball previews the whole court and keeps both corners and the high return under the score", () => {
  const s = Object.assign(createStoop(), {
    stage: 1, ball: {x:320,height:125,vx:0,vy:0,gravity:.2,charge:0,rally:0,best:0,serve:30,landing:320},
  })
  const ring = createRing(s.stage,s.pick,s.rival)
  let cool = 0
  for (const [a,b,frame] of [[125,515,0],[40,600,270],[270,370,600]]) {
    s.player.x = a
    s.cpu.x = b
    s.frame = frame
    if (frame) Object.assign(s.ball,{serve:0, vx:-4, x:a, height:225, landing:120, charge:frame===270 ? 64 : 65})
    ring.pose(s,frame===0)
    assert.equal(ring.scene.getObjectByName("player")!.position.x,(a-320)/75)
    const mesh = ring.scene.getObjectByName("Stoop Ball") as THREE.Mesh
    assert.ok(mesh.visible, "the ball is drawn in the 3D scene even without an effects overlay")
    const g = mesh.geometry
    assert.equal(g.drawRange.count, frame ? 36 : 24, "trail and landing marker appear on serve")
    // The fourth stamp is the tail. Its colour changes at the guard threshold.
    if (frame===270) cool = g.attributes.uv.getY(12)
    if (frame===600) assert.notEqual(g.attributes.uv.getY(12),cool)
    const last = g.drawRange.count/6*4-1
    const center = mesh.getVertexPosition(last,new THREE.Vector3())
      .lerp(mesh.getVertexPosition(last-2,new THREE.Vector3()),.5).project(ring.camera)
    assert.ok(Math.abs(320*center.x-(s.ball.x-320)*.89)<.01)
    assert.ok(Math.abs(180*(1-center.y)-(300-s.ball.height*.89))<.01)
    for (const x of [-26,0,320,640,666]) for (const height of [0,125,251]) {
      const p = new THREE.Vector3((x-320)/75,height/75,0).project(ring.camera)
      const y = 180*(1-p.y)
      assert.ok(Math.abs(p.x)<1 && y>76 && y<=301, "the ball clears the HUD and side edges")
      assert.ok(Math.abs(320*p.x-(x-320)*.89)<.01 && Math.abs(y-(300-height*.89))<.01,
        "the 3D strike and illustrated ball use the same projection")
    }
  }
  ring.dispose()
})

test("the finish camera comes down to the mat while keeping the winner and the fall in frame", () => {
  const ring = createRing(0)
  for (const left of [true,false]) {
    const s = createStoop()
    s.phase = "fight"
    s.player.x = 280
    s.cpu.x = 360
    const target = left ? "cpu" : "player"
    s[target].hp = 1
    for (let i=0;i<7;i++) stepStoop(s,{...STOOP_IDLE,punch:left},{...STOOP_IDLE,punch:!left})
    ring.pose(s)
    const start = ring.camera.position.clone()
    for (let i=1;i<=60;i++) {
      const frame = stoopFinishFrame(s,i)
      ring.pose(frame)
      if (i===30) {
        assert.ok(ring.camera.position.y < start.y-.18)
        assert.ok(ring.camera.position.z < start.z)
      }
      const winner = left ? frame.player : frame.cpu, falling = frame[target]
      const head = new THREE.Vector3((winner.x-320)/75,1.79,0).project(ring.camera)
      const mat = new THREE.Vector3((falling.x-320)/75-falling.facing*1.1,0,0).project(ring.camera)
      assert.ok(head.y<.72 && Math.abs(head.x)<1 && mat.y>-.92 && Math.abs(mat.x)<1)
    }
  }
  ring.dispose()
})

test("a long kick leaves room for Knox's horn and a finishing sweep rises off the floor", () => {
  for (const sweep of [true, false]) {
    const s = createStoop(6)
    s.phase = "fight"
    s.stage = sweep ? 3 : 1
    s.rival = sweep ? 11 : 9
    s.player.x = sweep ? 508 : 468
    s.cpu.x = sweep ? 575 : 559
    s.cpu.hp = 1
    s.frame = sweep ? 630 : 342
    for (let i=0;i<14;i++) stepStoop(s,{...STOOP_IDLE,kick:true,down:sweep},STOOP_IDLE)
    assert.equal(s.winner,"player")
    const ring = createRing(s.stage,s.pick,s.rival)
    const fighter = ring.scene.getObjectByName(sweep ? "player" : "rival")!
    let floor = Infinity, edge = 0
    for (const tick of [24,28,30,32,36,44]) {
      ring.pose(stoopFinishFrame(s,tick))
      fighter.traverse(mesh => {
        if (!(mesh instanceof THREE.Mesh)) return
        eachPoint(mesh,p => {
          floor = Math.min(floor,p.y)
          edge = Math.max(edge,Math.abs(p.project(ring.camera).x))
        })
      })
    }
    ring.dispose()
    assert.ok(floor>=-.001,`mesh below the mat at ${floor}`)
    assert.ok(edge<1,`mesh outside the frame at ${edge}`)
  }
})

test("the 3D ladder stays within budget and changing a pose cannot alter a hit", () => {
  STOOP_RIVALS.forEach((_, stage) => {
    const ring = createRing(stage)
    const s = createStoop()
    s.stage = stage
    ring.pose(s)
    let draws = 0, triangles = 0
    ring.scene.traverse(mesh => {
      if (!(mesh instanceof THREE.Mesh)) return
      const g = mesh.geometry
      draws += Array.isArray(mesh.material) ? g.groups.length : 1
      triangles += (g.index?.count ?? g.attributes.position.count) / 3 *
        (mesh instanceof THREE.InstancedMesh ? mesh.count : 1)
    })
    // Each fighter is a single skinned model in up to three layers.
    for (const name of ["player","rival"]) {
      const mesh = ring.scene.getObjectByName(name)!.getObjectByProperty("type","SkinnedMesh") as THREE.SkinnedMesh
      assert.ok(mesh.geometry.index!.count/3 > 20000 && mesh.geometry.groups.length >= 2, name)
    }
    assert.ok(draws > 10 && draws < 40, `stage ${stage} costs ${draws} draws`)
    assert.ok(triangles > 10000 && triangles < 150000, `stage ${stage} costs ${triangles} triangles`)
    for (let i=0; i<250; i++) {
      stepStoop(s, { ...STOOP_IDLE, right:i<125, up:i===150, kick:i%41===0, punch:i%24===0, down:i>205 })
      const snapshot = JSON.stringify(s)
      ring.pose(s)
      assert.equal(JSON.stringify(s),snapshot)
      ring.scene.traverse(obj => assert.ok(obj.matrixWorld.elements.every(Number.isFinite)))
    }
    ring.dispose()
  })
})

test("ringside framing keeps both fighters in shot from opposite corners to an airborne crossover", () => {
  const ring = createRing(0)
  const s = createStoop()
  for (const [x, z, h] of [[40,600,0],[600,40,0],[190,450,0],[120,176,0],[550,500,72],[280,280,122]]) {
    s.player.x = x
    s.cpu.x = z
    s.player.height = h
    for (s.frame=0;s.frame<1800;s.frame+=150) {
      ring.pose(s)
      for(const f of [s.player,s.cpu]) {
        const screen = (dx:number,y:number) => new THREE.Vector3((f.x-320)/75+dx,f.height/75+y,0).project(ring.camera)
        assert.ok(screen(0,1.78).y < .72, "clear the health bars")
        assert.ok(screen(0,0).y > -.92, "soles stay above the lower border")
        assert.ok(Math.abs(screen(-.42,.45).x)<1 && Math.abs(screen(.42,.45).x)<1)
      }
    }
  }
  ring.dispose()
})


test("every fighter can step into depth with a complete model and shadow inside the arcade budget", () => {
  STOOP_CAST.forEach(({ name }, pick) => {
    const s = createStoop(pick)
    const ring = createRing(s.stage, pick, s.rival)
    s.phase = "fight"
    stepStoop(s, { ...STOOP_IDLE, guard: true, up: true })
    for (let i = 0; i < 7; i++) stepStoop(s, STOOP_IDLE)
    assert.ok(s.player.depth > 32, name)
    ring.pose(s)
    const forward = ring.scene.children.filter(o => Math.abs(o.position.z - s.player.depth / 75) < .001)
    assert.ok(forward.length >= 2, name + " and contact shadow should move together")
    let draws = 0, triangles = 0
    ring.scene.traverse(obj => {
      assert.ok(obj.matrixWorld.elements.every(Number.isFinite), name)
      if (!(obj instanceof THREE.Mesh)) return
      const g = obj.geometry
      draws += Array.isArray(obj.material) ? g.groups.length : 1
      triangles += (g.index?.count ?? g.attributes.position.count) / 3 *
        (obj instanceof THREE.InstancedMesh ? obj.count : 1)
      assert.ok(g.attributes.position.count > 0, name)
      g.computeBoundingSphere()
      assert.ok(Number.isFinite(g.boundingSphere.radius), name)
    })
    assert.ok(draws < 250 && triangles < 150000, name + " costs " + draws + " draws and " + triangles + " triangles")
    ring.dispose()
  })
})

test("fallen shoulders, gloves and hair settle on the mat for all twelve fighters", () => {
  STOOP_CAST.forEach(({name}, pick) => {
    const s = createStoop(pick)
    const ring = createRing(s.stage, pick, s.rival)
    s.player.action = "down"
    s.player.hp = 0
    for (const frame of [0, 8, 11, 22, 34, 48, 57]) {
      s.frame = frame
      s.player.actionFrame = frame
      ring.pose(s)
      const player = ring.scene.getObjectByName("player")
      assert.ok(player)
      let floor = Infinity
      player.traverse(o => {
        if (!(o instanceof THREE.Mesh)) return
        eachPoint(o,p => { floor = Math.min(floor,p.y) })
      })
      assert.ok(floor >= -.001 && floor < .01, name + " landed at " + floor)
    }
    ring.dispose()
  })
})

test("a shuffle leads with the travelling foot and plants the other shoe in the yard", () => {
  for (let pick=0;pick<STOOP_CAST.length;pick++) {
    const ring = createRing(0,pick)
    const player = ring.scene.getObjectByName("player")!
    for (const facing of [1,-1] as const) for (const travel of [1,-1]) {
      const s = createStoop(pick)
      s.phase = "fight"
      s.player.x = 320
      s.player.facing = facing
      s.cpu.x = 320 + facing*270
      const right = facing*travel > 0
      let previous: THREE.Vector3[] = []
      const plants = [0,0]
      for (let t=0;t<40;t++) {
        stepStoop(s,{ ...STOOP_IDLE,right,left:!right },STOOP_IDLE)
        ring.pose(s)
        const feet = player.children.filter(bone => bone.position.y < .24)
          .map(shoe => shoe.getWorldPosition(new THREE.Vector3()))
          .sort((a,b) => (b.x-a.x)*facing)
        assert.equal(feet.length,2)
        assert.ok((feet[0].x-feet[1].x)*facing > .35, "keep a fighting stance")
        assert.ok(Math.min(...feet.map(p=>p.y)) <= .086, "one sole stays grounded")
        if (!t) assert.ok(feet[travel === 1 ? 0 : 1].y > .11, "probe in the direction of travel")
        feet.forEach((p,i) => {
          if (p.y > .086 || !previous[i] || previous[i].y > .086) return
          assert.ok(Math.abs(p.x-previous[i].x) < .001, "planted shoe slid on the mat")
          plants[i]++
        })
        previous = feet
      }
      assert.ok(plants.every(count=>count>10), "each foot bears weight during the shuffle")
    }
    ring.dispose()
  }
})

test("holding a direction against a corner or another advancing fighter never marches in place", () => {
  const ring = createRing(0)
  const player = ring.scene.getObjectByName("player")!
  for (const [x,opponent] of [[40,310],[292,348],[544,600]]) {
    const s = createStoop()
    s.phase = "fight"
    s.player.x = x
    s.cpu.x = opponent
    for (let t=0;t<16;t++) {
      stepStoop(s,{ ...STOOP_IDLE,left:x===40,right:x!==40 },{ ...STOOP_IDLE,left:opponent===348 })
      assert.equal(s.player.x,x)
      ring.pose(s)
      assert.equal(player.children.filter(bone => bone.position.y < .086).length,2, "plant both shoes")
    }
  }
  ring.dispose()
})

test("the illustrated bell waits for both pictures and ignores abandoned selections", () => {
  const images: Picture[] = []
  class Picture {
    src = ""
    onload: (() => void) | null = null
    onerror: (() => void) | null = null
    constructor() { images.push(this) }
  }
  const previous = globalThis.Image
  const events: string[] = []
  try {
    globalThis.Image = Picture as unknown as typeof Image
    const start = (id: number) => loadStoopPictures(id, 10,
      pair => events.push(pair.player.src, pair.cpu.src), () => events.push("failed"))
    const cancel = start(7)
    images[1].onload?.()
    assert.deepEqual(events, [])
    cancel()
    start(6)
    images[2].onload?.()
    assert.deepEqual(events, [])
    images[3].onload?.()
    images[0].onload?.()
    assert.deepEqual(events, ["/arcade/stoop/roar.webp", "/arcade/stoop/vega.webp"])
    start(0)
    images[4].onerror?.()
    images[5].onload?.()
    assert.equal(events.at(-1), "failed")
  } finally {
    globalThis.Image = previous
  }
})

test("the HTML score stays current without a canvas and doesn't follow later mutations", () => {
  const s = createStoop()
  const opening = stoopScore(s)
  assert.deepEqual(opening, {
    player: { hp: 100, worn: 100, wins: 0 }, cpu: { hp: 100, worn: 100, wins: 0 },
    seconds: 60, round: 1,
  })
  for (let i=0; i<150; i++) stepStoop(s,STOOP_IDLE,STOOP_IDLE)
  assert.equal(stoopScore(s).seconds,59)
  s.player.x = 280
  s.cpu.x = 360
  s.cpu.hp = s.cpu.worn = 14
  for (let i=0; i<7; i++) stepStoop(s,{ ...STOOP_IDLE, punch:true },STOOP_IDLE)
  const hit = stoopScore(s)
  assert.equal(hit.player.hp,100)
  assert.equal(hit.cpu.hp,s.cpu.hp)
  assert.ok(hit.cpu.hp < hit.cpu.worn)
  assert.equal(opening.cpu.hp,100)
  assert.equal(opening.seconds,60)
  assert.equal(stoopScore(s,hit),hit)
  // The jab leaves the opponent within kick range.
  for (let i=0; !s.winner && i<90; i++) stepStoop(s,{ ...STOOP_IDLE, kick:true },STOOP_IDLE)
  const end = stoopScore(stoopFinishFrame(s,STOOP_FINISH_FRAMES))
  assert.equal(end.player.wins,1)
  assert.equal(end.cpu.hp,0)
  assert.equal(end.cpu.worn,0)
  advanceStoop(s)
  const again = stoopScore(s)
  assert.equal(again.round,2)
  assert.equal(again.seconds,60)
  assert.equal(again.cpu.hp,100)
  assert.equal(again.player.wins,1)
})
