import test from 'node:test'
import assert from 'node:assert/strict'
import { drawBoardArt, paintNozzle, recordLine, PAPER } from '../game/last-record-art.js'
import { drawPrintArt } from '../game/print-art.js'
import { createVictoryJob } from '../game/print-core.js'
import { emptyLastRecord, applyRaceResult, hangFlyer, tagFlyer, TESS_CRATE } from '../game/last-record-core.js'

/** A 2D context that records every call, so the art can be checked without a browser. */
function recorder(width = 600, height = 720) {
  const calls = [], textStyles = []
  const state = { canvas: { width, height } }
  const ctx = new Proxy(state, {
    get(target, key) {
      if (key in target) return target[key]
      if (key === 'measureText') return text => ({ width: String(text).length * 9 })
      if (key === 'createRadialGradient' || key === 'createLinearGradient') return () => ({ addColorStop() {} })
      return (...args) => { calls.push([key, ...args]); if (key === 'fillText') textStyles.push(target.fillStyle) }
    },
    set(target, key, value) { target[key] = value; return true },
  })
  return { ctx, calls, textStyles, texts: () => calls.filter(([name]) => name === 'fillText').map(([, text]) => text) }
}

const finiteCalls = calls => calls.every(([, ...args]) => args.every(arg => typeof arg !== 'number' || Number.isFinite(arg)))
const splits = [9840, 13020, 4310, 4250], tess = [10120, 12960, 4480, 4380]
const sum = values => values.reduce((a, b) => a + b, 0)
const win = (overrides = {}) => ({ kind: 'borough-sprint', v: 1, challenge: 'c-0123456789ab', race: 'r-0123456789ab', stake: TESS_CRATE[0].id, won: true, time: sum(splits), rival: sum(tess), splits, rivalSplits: tess, verdict: 'Gained 0.3s on Tess at the pier.', sector: 0, best: true, ...overrides })
const layers = () => [0, 1].map(() => ({ offset: { x: 2, y: -1 }, coverage: Array(48).fill(.95) }))
const nozzle = () => ({ stamp: true })

test('Tess’s poster lists what she still has and marks what you took', () => {
  const { ctx, calls, texts } = recorder()
  const memory = applyRaceResult(emptyLastRecord(), win()).memory
  assert.equal(drawBoardArt(ctx, memory, nozzle), 'poster')
  assert.ok(finiteCalls(calls))
  for (const record of TESS_CRATE) assert.ok(texts().includes(record.title.toUpperCase()))
  assert.equal(texts().filter(text => text === 'YOURS').length, 1)
  assert.ok(texts().includes('STEP UP TO THE CABINET  →'))
})

test('a loss pins Tess’s card with the measured verdict and both times', () => {
  const { ctx, calls, texts } = recorder()
  const lost = [10520, 13020, 4310, 4250]
  const memory = applyRaceResult(emptyLastRecord(), win({ won: false, time: sum(lost), splits: lost, verdict: 'Lost 0.4s at the pier.', best: false })).memory
  assert.equal(drawBoardArt(ctx, memory, nozzle), 'rematch')
  assert.ok(finiteCalls(calls))
  assert.ok(texts().includes('Rematch?'))
  assert.ok(texts().join(' ').includes('Lost 0.4s at the pier.'))
  assert.ok(texts().some(text => text.startsWith('You 32.10 · me 31.94.')))
})

test('the hung flyer prints the real result in two inks and carries its paint', () => {
  let memory = applyRaceResult(emptyLastRecord(), win()).memory
  memory = hangFlyer(memory, layers()).memory
  memory = tagFlyer(memory, [{ c: 3, s: 2, p: [100, 100, 400, 300, 700, 650] }, { c: 0, s: 0, p: [500, 500] }]).memory
  const { ctx, calls, texts, textStyles } = recorder()
  assert.equal(drawBoardArt(ctx, memory, nozzle), 'flyer')
  assert.ok(finiteCalls(calls))
  const all = texts()
  for (const text of ['BEAT', 'TESS', '31.42', 'GAINED 0.28s AT THE PIER', recordLine(memory.hung), 'NEW BEST']) {
    assert.ok(all.includes(text) || all.some(line => line.includes(text)), text)
  }
  // Two-colour: every word on the flyer is in one of the two victory inks.
  assert.deepEqual([...new Set(textStyles)], ['#1b2027'])
  assert.ok(calls.some(([name]) => name === 'arc'))
  const sprays = calls.filter(([name, image]) => name === 'drawImage' && image?.stamp)
  assert.ok(sprays.length >= 3)
  assert.ok(sprays.every(([, , x, y, w, h]) => w > 0 && h > 0 && Number.isFinite(x) && Number.isFinite(y)))
  assert.deepEqual(PAPER, { x: 66, y: 52, w: 468, h: 610 })
})

test('a later loss pins the card over the tagged flyer until the next win', () => {
  const won = applyRaceResult(emptyLastRecord(), win()).memory
  const hung = hangFlyer(won, layers()).memory
  const tagged = tagFlyer(hung, [{ c: 3, s: 2, p: [100, 100, 400, 700] }]).memory
  const lost = [10520, 13020, 4310, 4250]
  const loss = win({ race: 'r-1123456789ab', stake: tagged.stake, won: false, time: sum(lost), splits: lost, verdict: 'Lost 0.4s at the pier.', best: false })
  const memory = applyRaceResult(tagged, loss).memory
  const { ctx, calls, texts } = recorder()
  assert.equal(drawBoardArt(ctx, memory, nozzle), 'rematch')
  assert.ok(texts().includes('BEAT'))
  assert.ok(texts().includes(loss.verdict))
  const lastSpray = calls.findLastIndex(([name, image]) => name === 'drawImage' && image?.stamp)
  assert.ok(lastSpray >= 0)
  assert.ok(calls.findIndex(([name, text]) => name === 'fillText' && text === 'Rematch?') > lastSpray)

  const again = applyRaceResult(memory, win({ race: 'r-2123456789ab', stake: memory.stake })).memory
  assert.deepEqual(again.hung, tagged.hung)
  const board = recorder()
  assert.equal(drawBoardArt(board.ctx, again, nozzle), 'flyer')
  assert.ok(!board.texts().includes('Rematch?'))
})

test('the victory job at Mae’s draws the same flyer while you pull it, and its PNG export too', () => {
  const memory = applyRaceResult(emptyLastRecord(), win({ stake: null })).memory
  const job = createVictoryJob(memory.flyer, recordLine(memory.flyer), 'v-1')
  assert.equal(job.design.victory.recordLine, 'RACED FOR THE TIME. TESS IS OUT OF RECORDS.')
  for (const [size, active] of [[[600, 720], { layer: 0, offset: { x: 9, y: -7 }, coverage: Array(48).fill(.6) }], [[1200, 1440], null]]) {
    const { ctx, calls } = recorder(...size)
    const paper = drawPrintArt(ctx, job.design, active ? null : layers(), active, !!active)
    assert.deepEqual(paper, PAPER)
    assert.ok(finiteCalls(calls))
  }
})

test('a spray stamp is a soft cloud with droplets, painted once per colour', () => {
  const { ctx, calls } = recorder(128, 128)
  const stamp = { width: 0, height: 0, getContext: () => ctx }
  let seed = 1
  assert.equal(paintNozzle(stamp, '#ff394b', () => (seed = (seed * 16807) % 2147483647) / 2147483647), stamp)
  assert.equal(stamp.width, 128)
  assert.equal(calls.filter(([name]) => name === 'fillRect').length, 521)
  assert.ok(finiteCalls(calls))
})
