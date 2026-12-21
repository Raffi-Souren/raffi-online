import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import * as THREE from 'three'
import { buildSensorCells } from '../game/mission-core.js'

globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1, addEventListener() {} }
globalThis.screen = { width: 390, height: 844 }
const { buildInterior } = await import('../gen/interiors.js')
const { resolveCircle } = await import('../engine/physics.js')
const read = (id) => JSON.parse(fs.readFileSync(new URL('../data/' + id + '.json', import.meta.url)))
const spec = read('world').interiors.find(s => s.id === 'mainframe')
const mission = read('missions').missions.find(m => m.id === 'cold-boot')
const avoid = mission.objectives.find(o => o.kind === 'avoid')
const pads = buildSensorCells(avoid, avoid.origin ?? { x: 0, z: 20 })
const atlas = { uv: () => [0, 0, 1, 1], uvAt: (_, u, v) => [u, v] }
const materials = { opaque: new THREE.MeshBasicMaterial(), emissive: new THREE.MeshBasicMaterial(), alpha: new THREE.MeshBasicMaterial() }
const room = buildInterior(spec, atlas, materials, null, read('blocks').vertexLighting)

test('Cold Boot has an open approach and relay with all 63 pads reachable and no route behind the racks', () => {
  const target = mission.objectives.find(o => o.kind === 'goto').points.at(-1)
  const blocks = (x, z) => resolveCircle(room.collision, x, z, .45).hit
  assert.equal(pads.length, 63)
  assert.ok(target.z < pads[0].z && spec.spawn.z > pads.at(-1).z)
  assert.equal(blocks(target.x, target.z), false)
  assert.equal(blocks(spec.spawn.x, spec.spawn.z), false)
  for (let z = target.z; z <= spec.bounds.maxZ - 4; z += .5) assert.equal(blocks(0, z), false)
  for (const pad of pads) assert.equal(blocks(pad.x, pad.z), false)
  const edge = pads.at(-1).x + pads.at(-1).size / 2
  for (const side of [-1, 1]) {
    for (let x = edge; x < spec.bounds.maxX; x += .25) assert.equal(blocks(x * side, pads[0].z), true)
  }
})

test('the relay screen and rack lights face the player, with an unobstructed overhead view of every pad', () => {
  assert.equal(room.group.visible, false)
  assert.ok(room.triangles < 8000, room.triangles + ' mainframe triangles')
  assert.ok(room.group.children.length <= 12, room.group.children.length + ' mainframe batches')
  const hit = (x, y, z, dx, dy, dz) => new THREE.Raycaster(
    new THREE.Vector3(x, y, z), new THREE.Vector3(dx, dy, dz)
  ).intersectObject(room.group)[0]
  const { x, z, yaw } = spec.spawn
  const screen = hit(x, 2.06, z, Math.sin(yaw), 0, Math.cos(yaw))
  assert.equal(screen.object.material, materials.emissive)
  const terminal = room.colliders.find(c => c.tag === 'terminal')
  assert.ok(Math.abs(screen.point.z - terminal.z) < terminal.hz)
  for (const dx of [-1, 1]) {
    const strip = hit(0, 4.74, 16, dx, 0, 0)
    assert.equal(strip.object.material, materials.emissive)
    const color = strip.object.geometry.attributes.color
    assert.ok(color.getX(strip.face.a) > .75, 'a casing hides its lamp')
  }
  for (const pad of pads) {
    const overhead = hit(pad.x, 50, pad.z, 0, -1, 0)
    assert.ok(overhead.point.y < .06, 'roof blocks pad ' + pad.id)
    assert.equal(overhead.object.material, materials.emissive)
  }
})
