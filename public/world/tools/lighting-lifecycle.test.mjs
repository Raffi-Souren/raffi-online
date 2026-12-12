import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
globalThis.location = { search: '' }
globalThis.matchMedia = () => ({ matches: false })
globalThis.window = { devicePixelRatio: 1 }
globalThis.screen = { width: 1440, height: 900 }
const { createLightSelector } = await import('../engine/render.js')
const { createPostPass } = await import('../engine/post.js')
const THREE = await import('three')
const { makeBuilderSet, meshesFrom } = await import('../gen/builder.js')
const { buildBuilding } = await import('../gen/buildings.js')
const load = name => JSON.parse(readFileSync(new URL('../data/' + name + '.json', import.meta.url)))
const atlas = () => ({ uv: name => ({ name, u0: 0, u1: 1, v0: 0, v1: 1 }), uvAt: (_, u, v) => [u, v], lightSources: [] })

test('every boot hour picks the same windows, roof props and collision', () => {
  const blocks = load('blocks')
  const lot = { id: 'lights', seed: 3, archetype: Object.keys(blocks.archetypes)[0], district: 'heights', x: 0, z: 0, w: 20, d: 15, ry: 0 }
  function generate(grade) {
    const tiles = atlas(), set = makeBuilderSet(blocks.vertexLighting, tiles)
    const result = buildBuilding(set, tiles, lot, blocks, { grade })
    const { pos, col, lightAt } = set.emissive
    assert.ok(lightAt?.length)
    return { result, pos, col, lightAt }
  }
  const night = generate('night')
  assert.deepEqual(generate('haze'), night)
  assert.deepEqual(generate('dusk'), night)
})

test('pane fades survive spatial splitting and repeated nights without dimming lamps', () => {
  const tiles = atlas(), set = makeBuilderSet({}, tiles)
  for (const [x, lightAt] of [[0, .6], [-100, .2], [-100, 0]]) {
    set.emissive.billboard({ x, y: 2, z: 1, lightAt, emissive: true })
  }
  const emissive = new THREE.MeshBasicMaterial()
  const group = meshesFrom(set, { emissive })
  const children = group.children
  const at = amount => {
    for (const update of tiles.windowLights) update(amount)
    return children.reduce((count, mesh) => count + mesh.geometry.drawRange.count / 6, 0)
  }
  try {
    assert.equal(at(0), 1)
    assert.equal(at(.27), 2)
    const { geometry } = children.find(m => m.geometry.drawRange.count === 12)
    assert.equal(geometry.attributes.color.getX(geometry.index.getX(0)), 1)
    const halfway = geometry.attributes.color.getX(geometry.index.getX(6))
    assert.ok(halfway > 0 && halfway < 1)
    assert.equal(at(.5), 2)
    assert.equal(at(1), 3)
    assert.equal(at(0), 1)
    assert.equal(at(1), 3)
    for (const mesh of children) assert.ok(mesh.geometry.attributes.color.array.every(c => c === 1))
  } finally { for (const mesh of children) mesh.geometry.dispose(); emissive.dispose() }
})

test('High and Ultra resize the AO pass immediately even at identical scene sizes', () => {
  const post = createPostPass({ bloom: false })
  const camera = new THREE.PerspectiveCamera()
  const scene = new THREE.WebGLRenderTarget(1280, 720, { depthTexture: new THREE.DepthTexture(1280, 720) })
  const sizes = []
  const renderer = {
    getRenderTarget: () => null,
    setRenderTarget: target => { if (target) sizes.push([target.width, target.height]) },
    render() {},
  }
  try {
    post.setAOEnabled(true)
    post.setPresent({ antialias: false, sharpen: 0 })
    post.setInternalSize(scene.width, scene.height)
    for (const scale of [0.5, 1, 0.5]) {
      post.setAOScale(scale)
      post.render(renderer, scene, camera)
    }
    assert.deepEqual(sizes, [[640, 360], [1280, 720], [640, 360]])
  } finally { post.dispose(); scene.dispose() }
})

test('loading an earlier saved clock immediately refreshes nearby lights', () => {
  const select = createLightSelector(), first = { x: 0, z: 0 }, replacement = { x: 1, z: 0 }
  assert.deepEqual(select(100, first, [first]), [first])
  assert.deepEqual(select(5, first, [replacement]), [replacement])
})
test('teleports refresh before the selection timer expires and remote fixtures cost no pool entries', () => {
  const select = createLightSelector(), sources = Array.from({ length: 12 }, (_, i) => ({ x: i * 10, z: 0 }))
  assert.deepEqual(select(1, { x: 0, z: 0 }, sources), sources.slice(0, 6))
  const after = select(1.01, { x: 100, z: 0 }, sources)
  assert.equal(after.length, 6); assert.equal(after[0], sources[10]); assert.ok(after.every(s => Math.abs(s.x - 100) < 65))
  assert.deepEqual(select(1.02, { x: 1000, z: 0 }, sources), [])
})
