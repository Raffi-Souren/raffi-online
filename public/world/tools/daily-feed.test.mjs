import assert from 'node:assert/strict'
import test from 'node:test'
import { readDaily } from '../game/daily-feed.js'

test('the kiosk and phone share reads, but each feed refreshes and retries on its own clock', async (t) => {
  let now = 1_000_000
  t.mock.method(Date, 'now', () => now)
  const requests = []
  const news = { stories: [{ title: 'Evening ferry added' }] }
  const final = { id: 'last-game' }
  const teams = [{ name: 'Harbor', live: { id: 'today' }, last: final }]
  const replies = { '/api/news': news, '/api/sports': { teams } }
  t.mock.method(globalThis, 'fetch', async (path) => {
    requests.push(path)
    return replies[path] ? Response.json(replies[path]) : new Response(null, { status: 503 })
  })

  const kiosk = readDaily()
  assert.equal(readDaily(), kiosk, 'opening the phone joins the in-flight edition')
  const daily = await kiosk
  assert.deepEqual(requests.splice(0), ['/api/news', '/api/sports'])
  assert.deepEqual(daily.sports.teams, teams)

  now += 60_000
  replies['/api/sports'] = null
  await readDaily()
  assert.deepEqual(requests.splice(0), ['/api/sports'])
  assert.deepEqual(daily.sports.teams, [{ name: 'Harbor', live: null, last: final }])
  assert.deepEqual(daily.news, news)

  now += 29_999
  await readDaily()
  assert.deepEqual(requests, [], 'opening the phone during the retry delay makes no requests')
  now++
  replies['/api/sports'] = { teams: [{ name: 'Harbor', last: { id: 'today' } }] }
  await readDaily()
  assert.deepEqual(requests.splice(0), ['/api/sports'])
  assert.deepEqual(daily.sports, replies['/api/sports'])

  now += 210_000
  replies['/api/news'] = null
  await readDaily()
  assert.deepEqual(requests.splice(0), ['/api/news'], 'a final score stays fresh for five minutes')
  assert.deepEqual(daily.news, news, 'keep the last paper through an outage')
  now += 30_000
  replies['/api/news'] = { stories: [{ title: 'Ferry sails' }] }
  await readDaily()
  assert.deepEqual(requests, ['/api/news'])
  assert.deepEqual(daily.news, replies['/api/news'])
})
