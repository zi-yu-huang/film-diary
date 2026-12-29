import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fetchLeaving, leavingDates, leavingDays, leavingSoon, pickNode, stillFresh, taiwanDate } from '../lib/leaving.mjs'

const offer = (clearName, availableTo, monetizationType = 'FLATRATE') => ({ monetizationType, availableTo, package: { clearName } })
const node = (id, tmdbId, objectType = 'MOVIE') => ({ node: { id, objectType, content: { externalIds: { tmdbId } } } })
const found = (...edges) => ({ popularTitles: { edges } })
const film = { type: 'movie', id: 1, title: 'A' }
const HOUR = 3600000

test('下架日：租借不算，同平台看最晚的，有一筆沒日期就不算', () => {
  assert.deepEqual(leavingDates([
    offer('Amazon Prime Video', '2027-01-30'), offer('Amazon Prime Video', '2027-01-31'),
    offer('HBO Max', '2027-01-15'), offer('HBO Max', null),
    offer('Apple TV', '2027-01-01', 'RENT')]), [{ name: 'Prime Video', date: '2027-01-31' }])
  assert.deepEqual(leavingDates(undefined), [])
})

test('用 TMDB 編號認片，電影和影集編號相同也不會搞混', () => {
  assert.equal(pickNode(found(node('x', '2'), node('s', '1', 'SHOW'), node('m', '1')), film), 'm')
  assert.equal(pickNode(found(node('x', '2')), film), '')
})

test('只列 60 天內的，最趕的在前，過期的不列', () => {
  const w = (title, date) => ({ title, leaving: [{ name: 'HBO Max', date }] })
  const out = leavingSoon([w('遠', '2027-03-01'), w('後', '2027-01-31'), w('今天', '2026-12-27'), w('過期', '2026-12-26'), { title: '沒有' }], '2026-12-27')
  assert.deepEqual(out.map((l) => [l.w.title, l.days]), [['今天', 0], ['後', 35]])
  assert.equal(taiwanDate('2026-12-26T16:30:00Z'), '2026-12-27')
})

test('一天只查一次；先查好的編號直接用，新片找到後下次才有日期', async () => {
  let searches = 0
  const query = async (q, v) => (v ? (searches++, found(node('m', '1'))) : { n0: { offers: [offer('HBO Max', '2027-01-15')] } })
  const gone = { 'movie:1': [{ name: 'HBO Max', date: '2027-01-15' }] }
  const run = (old, seed, hour) => fetchLeaving([film], old, seed, hour * HOUR, query, 0)
  assert.deepEqual((await run(undefined, { 'movie:1': 'm' }, 100)).dates, gone)
  assert.equal(searches, 0)
  const first = await run(undefined, {}, 100)
  assert.deepEqual([first.dates, first.ids['movie:1'].id, searches], [{}, 'm', 1])
  assert.equal(await run(first, {}, 104), first)
  assert.deepEqual((await run(first, {}, 124)).dates, gone)
  assert.equal(searches, 1)
})

test('查日期失敗會丟出錯誤，搜尋新片失敗不影響日期，舊資料一週內還能用', async () => {
  const seed = { 'movie:1': 'm' }
  const fail = async () => { throw new Error('JustWatch 429') }
  await assert.rejects(fetchLeaving([film], undefined, seed, 0, fail, 0), /429/)
  await assert.rejects(fetchLeaving([film], undefined, seed, 0, async () => ({ n0: null }), 0), /沒有回傳/)
  const half = async (q, v) => (v ? fail() : { n0: { offers: [offer('HBO Max', '2027-01-15')] } })
  assert.equal((await fetchLeaving([film, { ...film, id: 2 }], undefined, seed, 0, half, 0)).dates['movie:1'].length, 1)
  assert.equal(stillFresh({ at: HOUR }, 6 * 24 * HOUR), true)
  assert.equal(stillFresh({ at: HOUR }, 8 * 24 * HOUR), false)
  assert.equal(stillFresh(undefined), false)
})

test('時間軸：同一天的放一起，gap 是到下一個日期的天數', () => {
  const l = (date, days) => ({ date, days })
  assert.deepEqual(leavingDays([l('a', 3), l('b', 10), l('b', 10)]).map((d) => [d.date, d.films.length, d.gap]), [['a', 1, 7], ['b', 2, 50]])
  assert.deepEqual(leavingDays([]), [])
})
