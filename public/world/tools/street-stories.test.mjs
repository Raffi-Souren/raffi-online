import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
const { createProgress, isNight, readProgress, storyStatus, talk, writeProgress } = await import('../game/street-stories-core.js')
const config = JSON.parse(fs.readFileSync(new URL('../data/street-stories.json', import.meta.url), 'utf8'))
const world = JSON.parse(fs.readFileSync(new URL('../data/world.json', import.meta.url), 'utf8'))

test('a cast across the city, each with a story of a few parts', () => {
  assert.ok(config.characters.length >= 6)
  const districts = new Set(config.characters.map((c) => c.district))
  for (const id of world.districts.map((d) => d.id)) assert.ok(districts.has(id), `someone in ${id}`)
  assert.equal(new Set(config.characters.map((c) => c.id)).size, config.characters.length)
  for (const c of config.characters) {
    assert.ok(c.beats.length >= 3, c.id)
    assert.ok(!c.beats[0].gate, `${c.id}: the first part plays on meeting them`)
    assert.ok(c.beats.slice(1).every((b) => b.gate && (b.gate.after > 0 || b.gate.night)), `${c.id}: later parts wait for something`)
    assert.ok(c.beats.every((b) => b.lines.length && b.lines.every((line) => line.length > 8 && line.length < 140)))
    assert.ok(Number.isFinite(c.at.x) && Number.isFinite(c.at.z) && c.done)
    const b = world.bounds
    if (b) assert.ok(c.at.x > b.minX && c.at.x < b.maxX && c.at.z > b.minZ && c.at.z < b.maxZ, `${c.id} inside the city`)
  }
})

test('a story moves on one part per visit, when its gate opens', () => {
  const del = config.characters.find((c) => c.id === 'del')
  let progress = createProgress()
  let said = talk(progress, del, config, { now: 10, hour: 12 })
  assert.equal(said.advanced, true); assert.deepEqual(said.lines, del.beats[0].lines)
  progress = said.progress
  said = talk(progress, del, config, { now: 30, hour: 12 })
  assert.equal(said.advanced, false); assert.equal(said.lines[0], config.waiting.after, 'too soon')
  said = talk(progress, del, config, { now: 10 + 121, hour: 12 })
  assert.equal(said.advanced, true); progress = said.progress
  said = talk(progress, del, config, { now: 400, hour: 14 })
  assert.equal(said.lines[0], config.waiting.night, 'the last part is after dark')
  said = talk(progress, del, config, { now: 400, hour: 23 })
  assert.equal(said.advanced, true); assert.equal(said.finished, true); assert.equal(said.reward, 15)
  progress = said.progress
  assert.equal(storyStatus(progress, del, { now: 500, hour: 23 }).state, 'done')
  assert.deepEqual(talk(progress, del, config, { now: 500 }).lines, [del.done])
})

test('a night part also opens by day after a while, so nobody waits for Brooklyn dark', () => {
  const luis = config.characters.find((c) => c.id === 'luis')
  let progress = talk(createProgress(), luis, config, { now: 0, hour: 11 }).progress
  assert.equal(storyStatus(progress, luis, { now: 60, hour: 11 }).gate, 'night')
  assert.equal(storyStatus(progress, luis, { now: 60, hour: 11, night: true }).state, 'ready', 'the city lit for night counts')
  assert.equal(storyStatus(progress, luis, { now: 301, hour: 11 }).state, 'ready')
})

test('night runs from 20:00 to 05:00', () => {
  assert.equal(isNight(20), true); assert.equal(isNight(2.5), true)
  assert.equal(isNight(5), false); assert.equal(isNight(19.9), false); assert.equal(isNight(NaN), false)
})

test('progress saves the part reached and survives bad data', () => {
  const del = config.characters.find((c) => c.id === 'del')
  const after = talk(createProgress(), del, config, { now: 5 }).progress
  const saved = writeProgress(after)
  const restored = readProgress(saved, config)
  assert.equal(restored.characters.del.beat, 1)
  // A new session: the "come back later" wait is over.
  assert.equal(storyStatus(restored, del, { now: 0, hour: 12 }).state, 'ready')
  for (const bad of [null, '', '{', '{"version":2}', JSON.stringify({ version: 1, characters: { del: { beat: 99 }, ghost: { beat: 1 } } })]) {
    const progress = readProgress(bad, config)
    assert.deepEqual(progress.characters.ghost, undefined)
    assert.ok(!(progress.characters.del?.beat > del.beats.length))
  }
})

test('relay friends leave no double, collider, TALK or dot and return at the same beat', async () => {
  globalThis.location = { search: '' }
  globalThis.matchMedia = () => ({ matches: false })
  globalThis.window = { devicePixelRatio: 1 }
  globalThis.screen = { width: 1280, height: 800 }
  const { Scene, MeshBasicMaterial } = await import('three')
  const { CollisionWorld } = await import('../engine/physics.js')
  const { actorCollisionBodies } = await import('../engine/actor-collisions.js')
  const { data, state } = await import('../engine/state.js')
  const { hideStories, initStreetStories, streetStoriesSnapshot, streetStoryContext, talkToStreetStory, updateStreetStories } = await import('../game/street-stories.js')
  data['street-stories'] = config
  for (const name of ['npcs', 'blocks', 'dialogue']) data[name] = JSON.parse(fs.readFileSync(new URL('../data/' + name + '.json', import.meta.url)))
  const scene = new Scene()
  const atlas = { uv: () => [0, 0, 1, 1], uvAt: (_rect, u, v) => [u, v] }
  initStreetStories({ scene, materials: { actor: new MeshBasicMaterial() }, atlas, collision: new CollisionWorld() })
  const maya = scene.children.find((ped) => ped.userData.storyCharacter === 'maya')
  const { x, z } = maya.position
  Object.assign(state.player, { x, z })
  const hasDot = () => state.storyMarkers.some((m) => m.x === x && m.z === z)
  const hasBody = () => actorCollisionBodies(scene.children, x, z).some((body) => body.source === maya)
  assert.equal(streetStoryContext().target, 'maya')
  assert.ok(talkToStreetStory('maya'))
  assert.ok(hasDot() && hasBody())
  const afterTalk = streetStoriesSnapshot()
  hideStories(['maya', 'tasha', 'engineer'])
  assert.equal(scene.children.length, config.characters.length - 2)
  assert.equal(hasDot(), false)
  assert.equal(hasBody(), false)
  assert.equal(streetStoryContext(), null)
  assert.equal(talkToStreetStory('maya'), false)
  updateStreetStories(1 / 60)
  assert.equal(hasDot(), false)
  state.interior = { id: 'club-floor' }
  hideStories([])
  assert.equal(hasBody(), false, 'nobody appears inside the club')
  state.interior = null
  updateStreetStories(1 / 60)
  assert.equal(streetStoryContext().target, 'maya')
  assert.ok(hasDot() && hasBody())
  assert.deepEqual(streetStoriesSnapshot(), afterTalk)
  hideStories(['maya'])
  hideStories([])
  assert.equal(scene.children.length, config.characters.length)
  assert.ok(hasBody())
})
