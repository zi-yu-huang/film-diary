import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fromNotion, mergeRewatches, candidates, unwatched, blocksToText } from '../lib/library.mjs'
import { toOffers, platformName } from '../lib/tmdb.mjs'
import { matching, drawOne } from '../lib/draw.mjs'

const row = (o) => ({ pageId: o.title + o.date, edited: 'x', title: '', director: '', date: '', year: '', rating: 0, category: '電影', genres: [], imdb: 0, cast: '', music: '', awards: '', ...o })

test('讀懂 Notion 的欄位，數字和選單兩種評分都可以', () => {
  const t = (s) => [{ plain_text: s }]
  const page = (rating) => ({ id: '1', last_edited_time: 'e', properties: {
    片名: { type: 'title', title: t('讓子彈飛') }, 導演: { type: 'rich_text', rich_text: t('姜文') },
    觀看時間: { type: 'date', date: { start: '2026-10-30T20:00:00+08:00' } }, 年份: { type: 'number', number: 2010 },
    評分: rating, 類型: { type: 'multi_select', multi_select: [{ name: '喜劇' }, { name: '動作' }] }, 分類: { type: 'select', select: { name: '電影' } } } })
  const a = fromNotion(page({ type: 'select', select: { name: '4.5' } }))
  assert.deepEqual([a.title, a.date, a.year, a.rating, a.genres, a.imdb, a.cast], ['讓子彈飛', '2026-10-30', '2010', 4.5, ['喜劇', '動作'], 0, ''])
  assert.equal(fromNotion(page({ type: 'number', number: 5 })).rating, 5)
})

test('重看合併成一部，日期新的在前，空欄位用舊的補', () => {
  const [m, ...rest] = mergeRewatches([
    row({ title: 'A', year: '2010', date: '2019-02-23', rating: 4, director: '甲' }),
    row({ title: 'A', year: '2010', date: '2026-10-30', rating: 5 })])
  assert.equal(rest.length, 0)
  assert.deepEqual([m.dates, m.rating, m.director, m.pages.length], [['2026-10-30', '2019-02-23'], 5, '甲', 2])
})

test('同名但不同年份，或一部電影一部影集，不合併', () => {
  assert.equal(mergeRewatches([row({ title: 'A', year: '1990' }), row({ title: 'A', year: '2020' })]).length, 2)
  assert.equal(mergeRewatches([row({ title: 'A' }), row({ title: 'A', category: '韓劇' })]).length, 2)
})

test('片名候選、看過的離開待看片單、心得文字', () => {
  assert.deepEqual(candidates('祕密 (影集)'), ['祕密 (影集)', '祕密', '秘密 (影集)', '秘密'])
  assert.deepEqual(unwatched([{ type: 'movie', id: 1 }, { type: 'tv', id: 1 }], [{ title: 'X', category: '電影', year: '', tmdb: { type: 'movie', id: 1 } }]), [{ type: 'tv', id: 1 }])
  const w = [{ type: 'movie', id: 9, title: 'A', year: '2025' }]
  assert.equal(unwatched(w, [{ title: 'A', category: '電影', year: '2024', tmdb: null }]).length, 0)
  assert.equal(unwatched(w, [{ title: 'A', category: '電影', year: '1990', tmdb: null }]).length, 1)
  assert.equal(blocksToText([{ type: 'paragraph', paragraph: { rich_text: [{ plain_text: '好看' }] } }, { type: 'divider', divider: {} }]), '好看')
})

test('平台只看台灣，名稱統一、不重複', () => {
  const o = toOffers({ results: { US: { flatrate: [{ provider_name: 'Hulu' }] }, TW: { link: 'L', flatrate: [{ provider_name: 'Netflix' }, { provider_name: 'Netflix Standard with Ads' }, { provider_name: 'Disney Plus' }], rent: [{ provider_name: 'Apple TV' }] } } })
  assert.deepEqual(o, { sub: ['Netflix', 'Disney+'], free: [], rent: ['Apple TV'], buy: [], link: 'L' })
  assert.deepEqual(toOffers(null).sub, [])
  assert.equal(platformName('Apple TV Plus'), 'Apple TV+')
})

test('抽票：條件都要符合，沒有平台的抽不到，不連續抽到同一部', () => {
  const m = (id, o) => ({ id, rating: 5, imdb: 7, genres: ['劇情'], director: '甲', kind: '電影', offers: { sub: ['Netflix'], free: [] }, ...o })
  const all = [m('a'), m('b', { offers: undefined }), m('c', { rating: 3, imdb: 9 }), m('d', { genres: ['喜劇'], director: 'Bong', offers: { sub: ['KKTV'], free: [] } })]
  const pick = (c) => matching(all, { have: [], taste: 'mine', kind: '', genre: '', director: '', ...c }, (x) => x.kind).map((x) => x.id)
  assert.deepEqual(pick({}), ['a', 'd'])
  assert.deepEqual(pick({ taste: 'imdb' }), ['c'])
  assert.deepEqual(pick({ have: ['KKTV'] }), ['d'])
  assert.deepEqual(pick({ director: 'bong', genre: '喜劇' }), ['d'])
  assert.deepEqual(pick({ kind: '影集' }), [])
  for (let i = 0; i < 50; i++) assert.equal(drawOne([all[0], all[3]], 'a').id, 'd')
  assert.equal(drawOne([all[0]], 'a').id, 'a')
  assert.equal(drawOne([], ''), null)
})

test('一次加入多部：拆行、去清單符號、抓年份、去重複', async () => {
  const { parseTitleList } = await import('../lib/tmdb.mjs')
  assert.deepEqual(parseTitleList('1. 讓子彈飛 (2010)\nBlade Runner 2049\n- 寄生上流（2019）\n\n  • 沙丘\n沙丘\n2046\nDune (2021)'), [
    { query: '讓子彈飛', year: '2010' }, { query: 'Blade Runner 2049', year: '' }, { query: '寄生上流', year: '2019' }, { query: '沙丘', year: '' },
    { query: '2046', year: '' }, { query: 'Dune', year: '2021' }
  ])
})

test('一次加入多部：只留電影影集，年份相符的排前面', async () => {
  const { rankHits } = await import('../lib/tmdb.mjs')
  const res = { results: [
    { media_type: 'movie', id: 1, title: '沙丘', release_date: '1984-12-14' },
    { media_type: 'person', id: 9, name: '某人' },
    { media_type: 'movie', id: 2, title: '沙丘', release_date: '2021-09-15', poster_path: '/p.jpg' }
  ] }
  assert.deepEqual(rankHits(res, '2021').map((h) => h.id), [2, 1])
  assert.deepEqual(rankHits(res).map((h) => h.id), [1, 2])
  assert.equal(rankHits(res)[1].poster, '/p.jpg')
})

test('待看片單洗牌：每部都在、不重複，原陣列不變', async () => {
  const { shuffle } = await import('../lib/draw.mjs')
  const list = [1, 2, 3, 4, 5]
  const out = shuffle(list, () => 0)
  assert.deepEqual(list, [1, 2, 3, 4, 5])
  assert.deepEqual([...out].sort(), [1, 2, 3, 4, 5])
  assert.notDeepEqual(out, list)
})

test('待看片單牆：換一部是隨機的，一輪內不重複，兩旁不會跟主角重複', async () => {
  const { drawWall } = await import('../lib/draw.mjs')
  const pool = [1, 2, 3, 4, 5].map((id) => ({ id }))
  let state = drawWall(pool)
  const mains = [state.main.id]
  for (let i = 0; i < 4; i++) {
    assert.equal(state.sides.length, 2)
    assert.ok(!state.sides.some((s) => s.id === state.main.id))
    assert.notEqual(state.sides[0].id, state.sides[1].id)
    state = drawWall(pool, { current: state.main, seen: state.seen })
    mains.push(state.main.id)
  }
  assert.deepEqual([...mains].sort(), [1, 2, 3, 4, 5])
  // 一輪結束後重來，但不會馬上抽到剛剛那部
  const again = drawWall(pool, { current: state.main, seen: state.seen })
  assert.notEqual(again.main.id, state.main.id)
  // 點兩旁的海報：直接換成那部
  assert.equal(drawWall(pool, { next: pool[2] }).main.id, 3)
  // 只有一部
  assert.deepEqual(drawWall([{ id: 9 }]).sides, [])
})
