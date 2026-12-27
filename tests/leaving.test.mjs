import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fetchLeaving, leavingDates, leavingSoon, pickNode, stillFresh, taiwanDate } from '../lib/leaving.mjs'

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

test('一天只查一次，找過的編號沿用，編號失效會丟掉', async () => {
  let searches = 0
  const query = async (q, v) => (v ? (searches++, found(node('m', '1'))) : { n0: { offers: [offer('HBO Max', '2027-01-15')] } })
  const first = await fetchLeaving([film], undefined, 100 * HOUR, query)
  assert.deepEqual(first.dates, { 'movie:1': [{ name: 'HBO Max', date: '2027-01-15' }] })
  assert.equal(await fetchLeaving([film], first, 104 * HOUR, query), first)
  await fetchLeaving([film], first, 124 * HOUR, query)
  assert.equal(searches, 1)
  await assert.rejects(fetchLeaving([film], first, 124 * HOUR, async () => ({ n0: null })), /沒有回傳/)
})

test('查詢失敗會丟出錯誤，舊資料一週內還能用', async () => {
  await assert.rejects(fetchLeaving([film], undefined, 0, async () => { throw new Error('JustWatch 403') }), /403/)
  assert.equal(stillFresh({ at: HOUR }, 6 * 24 * HOUR), true)
  assert.equal(stillFresh({ at: HOUR }, 8 * 24 * HOUR), false)
  assert.equal(stillFresh(undefined), false)
})
