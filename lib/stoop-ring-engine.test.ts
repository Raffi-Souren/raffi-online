import assert from "node:assert/strict"
import { test } from "node:test"
import * as THREE from "three"
import { createRing } from "./stoop-ring"
import { createStoop, stepStoop, STOOP_CAST, STOOP_IDLE, STOOP_RIVALS } from "./stoop-fighter-engine"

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
    assert.ok(draws > 25 && draws < 250, `stage ${stage} costs ${draws} draws`)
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
  const point = new THREE.Vector3()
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
        const positions = o.geometry.attributes.position
        for (let i = 0; i < positions.count; i++) {
          point.fromBufferAttribute(positions, i).applyMatrix4(o.matrixWorld)
          floor = Math.min(floor, point.y)
        }
      })
      assert.ok(floor >= -.001 && floor < .01, name + " landed at " + floor)
    }
    ring.dispose()
  })
})
