import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { LESSONS, MAX_POINTS, readEdition, wallDraft, wallSites, lessonHint, lessonProgress, muralContext, paintGuide, requestedWall } from '../game/school-core.js'
const world = JSON.parse(readFileSync(new URL('../data/world.json', import.meta.url)))
const walls = wallSites(world)
const stroke = (points, ink=0, cap=1) => ({ points, ink, cap })

test('each lecture has a physical wall, reachable from the front on foot only', () => {
  assert.equal(walls.length, LESSONS.length)
  assert.equal(new Set(walls.map(w => w.id)).size, LESSONS.length)
  for (const wall of walls) {
    const { x, z } = wall.at
    const state = { player: { x, z }, mode: 'foot', mission: {} }
    assert.equal(muralContext(state,walls).target.id, wall.id)
    assert.equal(muralContext({ ...state, mode:'vehicle' },walls), null)
    assert.equal(muralContext({ ...state, interior:'home' },walls), null)
    assert.equal(muralContext({ ...state, mission:{ active:'job' } },walls), null)
    state.player = { x:x - 2.65*Math.sin(wall.yaw), z:z - 2.65*Math.cos(wall.yaw) }
    assert.equal(muralContext(state,walls), null)
  }
})

test('paint survives JSON round trips, rejects corrupt data and keeps an upper bound on points', () => {
  const edition = { issue:1, name:0, strokes:[stroke([45,110,52,137])] }
  assert.deepEqual(readEdition(JSON.stringify(edition)),edition)
  for (const bad of [null, { ...edition, issue:-3 }, { ...edition, name:'oops' }, { ...edition, credit:true, strokes:[] }, ...[
    null, stroke([1]), stroke([2,3],7), stroke([1,2],1,-1), stroke([-1,2]),
    stroke([960,481]), stroke(Array(MAX_POINTS*2+2).fill(0)),
  ].map(broken => ({ ...edition, strokes:[broken] }))]) assert.equal(readEdition(JSON.stringify(bad)),null)
  assert.equal(readEdition('{broken'),null)
})

test('finishing a signed brief keeps the original intact and points to the missing technique', () => {
  assert.deepEqual(wallDraft(null), { issue: 1, name: 0, strokes: [] })
  assert.equal(wallDraft({ issue: 999999 }).issue, 999999)
  for (const [i, { path }] of LESSONS.entries()) {
    const signed = { issue: 4, name: 2, strokes: [stroke(path.slice(0, -1).flat())] }
    const serialized = JSON.stringify(signed)
    const draft = wallDraft(signed, { revise: true })
    assert.deepEqual(draft, { ...signed, issue: 5 })
    const hint = () => lessonHint(i, lessonProgress(i, draft.strokes))
    assert.match(hint(), /1 mark left/)
    draft.strokes[0].points.push(...path.at(-1))
    if (i > 0) {
      assert.match(hint(), i === 1 ? /ink/ : /cap/)
      draft.strokes.push(stroke(path.at(-1), 1, 2))
    }
    assert.equal(hint(), '')
    assert.equal(lessonProgress(i, readEdition(JSON.stringify(draft)).strokes).passed, true)
    assert.equal(JSON.stringify(signed), serialized)
    assert.deepEqual(wallDraft(signed), { issue: 5, name: 0, strokes: [] })
  }
})

test('a straight swipe cannot complete a class and each wall awards its specific technique', () => {
  const straight = Array.from({length:961},(_,x) => [x,Math.round(356 - x*.29)]).flat()
  for (const [i,lesson] of LESSONS.entries()) {
    assert.equal(lessonProgress(i,[stroke(straight, 1, 2)]).passed,false)
    const outline = [stroke(lesson.path.flat())]
    assert.equal(lessonProgress(i,outline).passed,i===0)
    const offset = stroke(lesson.path.slice(-1).flat(), 2, 1)
    assert.equal(lessonProgress(i,[...outline,offset]).passed,i!==2)
    const accent = stroke([5,15], 0, 0)
    assert.equal(lessonProgress(i,[...outline,accent]).passed,i!==1)
    assert.equal(lessonProgress(i,[...outline,offset,accent]).passed,true)
  }
})

test('Notes routes accept only an exact request for one of the authored walls', () => {
  const request = id => ({ type: 'raffi-world:route-wall', id })
  for (const wall of walls) assert.equal(requestedWall(request(wall.id), walls), wall)
  for (const bad of [null, [], request('missing'), request(1), { ...request(walls[0].id), credit: true },
    { type: 'raffi-world:lecture', id: walls[0].id }]) assert.equal(requestedWall(bad, walls), null)
})

test('the sign button and counter follow real technique, undo, exhausted paint and existing credit', () => {
  for (const [index, { path }] of LESSONS.entries()) {
    const strokes = [stroke(path.slice(0,-1).flat())]
    const guide = (credit = false, full = false) => paintGuide(index, lessonProgress(index, strokes), credit, full)
    assert.equal(guide().sign, 'Sign only')
    assert.ok(guide().status.startsWith((path.length - 1) + '/' + path.length))
    assert.match(guide(false, true).hint, /Undo/)
    strokes.push(stroke(path.at(-1)))
    if (index) {
      assert.equal(guide().sign, 'Sign only')
      assert.match(guide().hint, index === 1 ? /ink/ : /cap/)
      strokes.push(stroke(path.at(-1), index === 1 ? 1 : 0, index === 2 ? 0 : 1))
      assert.match(guide().status, /✓/)
    }
    assert.equal(guide().sign, 'Sign for card')
    assert.equal(guide(false, true).sign, 'Sign for card')
    strokes.pop()
    assert.equal(guide().sign, 'Sign only')
    assert.equal(guide(true).sign, 'Update wall')
  }
})
