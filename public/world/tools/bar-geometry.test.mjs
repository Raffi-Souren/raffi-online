import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { cinematicQuality, TIERS } from '../engine/quality-core.js'
import { catalog } from '../../arcade/catalog.js'
import { RoundedBoxGeometry } from '../../arcade/kit/RoundedBoxGeometry.js'
import '../../arcade/kit/geometry.js'
import '../../arcade/kit/plan.js'
import '../../arcade/kit/shop.js'
import '../../arcade/kit/design.js'
import '../../arcade/kit/keepsakes.js'
import '../../arcade/kit/taps.js'
import { DRINKS } from '../../arcade/drinks.js'

const T = { ...THREE, RoundedBoxGeometry }
const kitFor = tier => globalThis.arcadeGeometry(T, cinematicQuality(tier))
const triangles = geometry => (geometry.index || geometry.attributes.position).count / 3

test('arcade detail changes curved parts without subdividing flat labels or small screws', () => {
  const path = new THREE.LineCurve3(new T.Vector3(), new T.Vector3(1, 0, 0))
  let prior = 0
  for (const tier of TIERS) {
    const kit = kitFor(tier)
    assert.equal(triangles(new kit.PlaneGeometry(1, 1)), 2)
    assert.equal(triangles(new kit.CylinderGeometry(.5, .5, 1, 5)), 20)
    const glass = new kit.PlaneGeometry(.777, .561, 38, 28)
    const parts = [
      glass,
      new kit.CylinderGeometry(.5, .4, 1, 32),
      new kit.TorusGeometry(1, .05, 8, 44),
      new kit.SphereGeometry(.5, 22, 14),
      new kit.TubeGeometry(path, 24, .009, 8, false),
    ]
    const count = parts.reduce((sum, g) => sum + triangles(g), 0)
    assert.ok(count > prior)
    prior = count
    for (const g of parts) {
      for (const attr of ['position', 'normal', 'uv']) assert.ok(g.attributes[attr].array.every(Number.isFinite))
    }
  }
})

test('the six arcade machines and bar fit before culling and keep the light atlas across tiers', () => {
  let firstAtlas
  for (const tier of ['performance', 'balanced']) {
    const kit = kitFor(tier)
    const plan = globalThis.nightPlan(kit)
    const atlas = plan.parts.map(p => p.patches)
    if (firstAtlas) assert.deepEqual(atlas, firstAtlas)
    firstAtlas = atlas

    // Two bays, including a vending machine and prizes in the two spare slots.
    const s = plan.spaces
    const groups = [s.front, s.shirt, s.back, s.bay, s.bay, s.soda, s.sparePrizes, s.coffee,
      plan.assemble(tools => globalThis.collectibles(tools, catalog.decor.memorabilia, 2.68))]
    for (const [index, project] of catalog.projects.entries()) {
      const design = globalThis.cabinetStudio.design(project)
      const hardware = ['wheel', 'keys', 'sticks'].includes(design.controls)
      const shell = s['slot' + design.model].filter(p => p.section !== 'pattern' && (hardware || p.section !== 'gear'))
      groups.push(s['seat' + index % 4], shell, globalThis.machineShop(kit, plan, design))
    }
    let total = groups.flat().reduce((sum, part) => sum + triangles(part.geo), 0)
    // The tap handles, house bottles and coaster, with a drink on it.
    const counter = new THREE.Scene()
    const build = (name, draw) => new THREE.Group().add(...plan.assemble(draw).map(part => new THREE.Mesh(part.geo)))
    globalThis.willowBar.make(T, { scene: counter, quality: cinematicQuality(tier), drinks: DRINKS, build, z: 0 }).pour(DRINKS[0])
    counter.traverse(mesh => { if (mesh.isMesh) total += triangles(mesh.geometry) })
    assert.ok(total <= 150000, tier + ' drew ' + total + ' triangles')

    // Every box, rounded or square, allocates the same number of vertices
    // per face. The chart lookup in expand() depends on this ordering.
    for (const part of plan.parts.filter(p => p.kind === 'b')) {
      assert.equal(part.geo.attributes.position.count % 6, 0)
    }
    assert.equal(triangles(new kit.RoundedBoxGeometry(.3, .2, .1, 1, .004)), 12)
    assert.ok(triangles(new kit.RoundedBoxGeometry(.3, .2, .1, 1, .04)) > 12)
  }
})
