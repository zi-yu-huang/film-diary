import { test } from 'node:test'
import assert from 'node:assert/strict'
import { findArrivals, arrivalDates, arrivalsMessage, newOn } from '../lib/arrivals.mjs'

const DAY = 86400000
const film = (sub, free = [], o) => ({ type: 'movie', id: 1, title: 'A', year: '2020', offers: { sub, free, rent: ['Apple TV'], buy: [], link: 'L' }, ...o })
const names = (r) => r.arrivals.map((a) => a.platforms)

test('第一次看到只記錄；之後多出平台才通知，而且只通知一次', () => {
  const a = findArrivals([film(['Netflix'])], undefined, DAY)
  assert.deepEqual(names(a), [])
  const b = findArrivals([film(['Netflix', 'Disney+'], ['LINE TV'])], a.seen, 2 * DAY)
  assert.deepEqual(names(b), [['Disney+', 'LINE TV']])
  assert.deepEqual(names(findArrivals([film(['Netflix', 'Disney+'], ['LINE TV'])], b.seen, 3 * DAY)), [])
})

test('原本沒有平台的作品上架會通知，只能租借的不會', () => {
  const a = findArrivals([film([])], {}, DAY)
  assert.deepEqual(names(findArrivals([film([])], a.seen, DAY)), [])
  assert.deepEqual(names(findArrivals([film(['Netflix'])], a.seen, DAY)), [['Netflix']])
})

test('資料消失幾天又回來不重複通知，隔很久才算重新上架', () => {
  const a = findArrivals([film(['Netflix'])], {}, DAY)
  const b = findArrivals([film([])], a.seen, 2 * DAY)
  assert.deepEqual(names(findArrivals([film(['Netflix'])], b.seen, 5 * DAY)), [])
  assert.deepEqual(names(findArrivals([film(['Netflix'])], b.seen, 40 * DAY)), [['Netflix']])
})

test('沒查成功的不列入比對，離開片單的紀錄會清掉', () => {
  assert.deepEqual(findArrivals([film([], [], { offers: undefined })], {}).seen, {})
  assert.deepEqual(findArrivals([film([], [], { offers: undefined })], { 'movie:1': { Netflix: 1 } }).seen, { 'movie:1': { Netflix: 1 } })
  assert.deepEqual(findArrivals([], { 'movie:1': { Netflix: 1 } }).seen, {})
})

test('通知的第一行是標題', () => {
  const [title, line] = arrivalsMessage([{ title: 'A', year: '2020', platforms: ['Netflix', 'LINE TV'], free: ['LINE TV'], link: 'L' }]).split('\n')
  assert.equal(title, '上架了：A（Netflix、LINE TV）')
  assert.equal(line, '- **A**（2020）：Netflix、LINE TV（免費） · [查看](L)')
})

test('新上架標籤掛 14 天，平台又消失就不掛', () => {
  const day1 = arrivalDates([{ key: 'movie:1', platforms: ['Netflix'] }], undefined, '2026-12-29')
  assert.deepEqual(day1, { 'movie:1': { Netflix: '2026-12-29' } })
  assert.deepEqual(arrivalDates([], day1, '2027-01-11'), day1)
  assert.deepEqual(arrivalDates([], day1, '2027-01-12'), {})
  const w = film(['Netflix'], [], { arrived: day1['movie:1'] })
  assert.deepEqual(newOn(w, '2027-01-11'), ['Netflix'])
  assert.deepEqual(newOn(w, '2027-01-12'), [])
  assert.deepEqual(newOn({ ...w, offers: film([]).offers }, '2026-12-29'), [])
})
