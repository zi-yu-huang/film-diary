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

test('TMDB 比對：年份對不上就不採用，影集可以比首播晚', async () => {
  const { pickHit } = await import('../lib/library.mjs')
  const old = { id: 1, release_date: '1994-06-15' }
  const now = { id: 2, release_date: '2019-07-12' }
  assert.equal(pickHit([old, now], '2019', 'movie').id, 2)
  assert.equal(pickHit([old], '2019', 'movie'), null)
  assert.equal(pickHit([now], '2018', 'movie').id, 2)
  assert.equal(pickHit([old], '', 'movie').id, 1)
  assert.equal(pickHit([{ id: 3, first_air_date: '2016-07-15' }], '2022', 'tv').id, 3)
  assert.equal(pickHit([{ id: 3, first_air_date: '2016-07-15' }], '2010', 'tv'), null)
  assert.equal(pickHit(undefined, '2010', 'tv'), null)
})

test('重看的「(1)」各自算一部，但用原片名查海報', () => {
  assert.equal(mergeRewatches([row({ title: '跟蹤', year: '1998', rating: 5 }), row({ title: '跟蹤 (1)', year: '1998', rating: 4 })]).length, 2)
  assert.deepEqual(candidates('跟蹤 (1)'), ['跟蹤'])
})

test('Notion 的文字照原文，不在程式裡改字', () => {
  const raw = '奧利弗·里德主演、• 菲比·布里傑斯、 保羅·萊瑟等'
  const t = (s) => ({ type: 'rich_text', rich_text: [{ plain_text: s }] })
  const m = fromNotion({ id: '1', last_edited_time: 'e', properties: { 導演: t(raw), 男主角: t(raw), 配樂: t(raw) } })
  assert.deepEqual([m.director, m.cast, m.music], [raw, raw, raw])
})

test('首頁篩選：搜尋包含演員，網址來回轉換不變，亂寫的值不理會', async () => {
  const { search, toQuery, fromQuery } = await import('../lib/shelf.mjs')
  const base = { year: '2026', category: '全部', genre: '', rating: '', noted: false, sort: 'date', query: '' }
  const m = { title: '星際效應', director: '諾蘭', cast: '安·海瑟薇', dates: ['2020-06-12'], category: '電影', genres: ['科幻'], rating: 5, note: '' }
  assert.equal(search([m], { ...base, query: '海瑟薇' }).length, 0)
  assert.equal(search([m], { ...base, query: '海瑟薇' }, '').length, 1)
  assert.equal(search([m], { ...base, year: '', noted: true }).length, 0)
  const options = { years: ['2020', '2026'], categories: ['全部', '電影'], genres: ['科幻'], ratings: [5, 4.5] }
  assert.deepEqual(toQuery(base, '2026'), {})
  const f = { year: '', category: '電影', genre: '科幻', rating: '4.5', noted: true, sort: 'score', query: 'a' }
  assert.deepEqual(fromQuery(toQuery(f, '2026'), options), f)
  assert.deepEqual(fromQuery({ year: '1800', rating: 'x', sort: 'y', genre: ['?'] }, options), base)
})

test('年度回顧的統計', async () => {
  const { review } = await import('../lib/stats.mjs')
  const m = (title, o) => ({ title, director: '甲', genres: ['劇情'], rating: 4, imdb: 8, dates: ['2026-03-01'], ...o })
  const r = review([m('A', { rating: 5, imdb: 7 }), m('A (1)', { director: '甲、乙', dates: ['2026-12-01'] }), m('B', { rating: 2, imdb: 8, director: '丙', genres: [] }), m('C', { rating: 0 })])
  assert.deepEqual([r.months[2], r.months[11], r.full, r.again], [3, 1, 1, 1])
  assert.deepEqual(r.directors, [['甲', 3]])
  assert.deepEqual(r.genres, [['劇情', 3]])
  assert.deepEqual([r.above.map((x) => x.title), r.below.map((x) => x.title)], [['A'], ['B']])
})

test('重看紀錄：帶「(1)」和不帶的算同一部的兩次，舊的在前', async () => {
  const { viewings } = await import('../lib/shelf.mjs')
  const m = (title, d, o) => ({ title, year: '2014', category: '電影', dates: [d], ...o })
  const all = [m('星際效應 (1)', '2025-12-19'), m('星際效應', '2020-06-12'), m('星際效應', '2021-01-01', { year: '1990' }), m('星際效應', '2021-01-01', { category: '韓劇' }), m('別的', '2020-01-01')]
  assert.deepEqual(viewings(all, all[0]).map((x) => x.dates[0]), ['2020-06-12', '2025-12-19'])
  assert.equal(viewings(all, all[4]).length, 1)
})

test('待看片單：從 TMDB 補類型、導演、評分', async () => {
  const { toInfo } = await import('../lib/tmdb.mjs')
  const r = toInfo({ genres: [{ id: 10765 }, { id: 18 }, { id: 1 }], vote_average: 7.321, vote_count: 294, credits: { crew: [{ job: 'Director', name: '甲' }, { job: 'Writer', name: '乙' }] } })
  assert.deepEqual([r.genres, r.director, r.score, r.offers.sub], [['科幻', '奇幻', '劇情'], '甲', 7.3, []])
  assert.equal(toInfo({ vote_average: 9, vote_count: 3, created_by: [{ name: '丙' }] }).score, 0)
  assert.equal(toInfo({ created_by: [{ name: '丙' }] }).director, '丙')
  assert.deepEqual(toInfo(null).genres, [])
  const t = (iso_639_1, iso_3166_1, overview) => ({ iso_639_1, iso_3166_1, data: { overview } })
  const translations = { translations: [t('en', 'US', '英'), t('zh', 'CN', '简'), t('zh', 'HK', '港')] }
  assert.equal(toInfo({ overview: '台', translations }).overview, '台')
  assert.equal(toInfo({ overview: '', translations }).overview, '港')
  assert.equal(toInfo({ translations: { translations: [t('zh', 'HK', ''), t('en', 'US', '英')] } }).overview, '英')
  assert.equal(toInfo(null).overview, '')
})

test('待看片單：排序、搜尋、網址來回轉換', async () => {
  const { sortWish, findWish, genresIn, wishToQuery, wishFromQuery } = await import('../lib/shelf.mjs')
  const list = [{ title: 'A', year: '2000', score: 7 }, { title: 'B', year: '', score: 9 }, { title: 'C', year: '2020', director: '甲' }]
  const order = (s) => sortWish(list, s).map((w) => w.title).join('')
  assert.deepEqual([order('added'), order('new'), order('old'), order('score')], ['ABC', 'CAB', 'ACB', 'BAC'])
  assert.deepEqual(findWish(list, ' 甲 ').map((w) => w.title), ['C'])
  assert.deepEqual(genresIn([{ genres: ['喜劇'] }, { genres: ['劇情', '喜劇'] }, {}]), [['喜劇', 2], ['劇情', 1]])
  const options = { kinds: ['電影', '影集'], genres: ['喜劇'], tabs: ['Netflix', 'Disney+'] }
  const f = { now: true, kinds: ['影集'], genres: ['喜劇'], chosen: ['Netflix', 'Disney+'], sort: 'score', query: 'a' }
  assert.deepEqual(wishFromQuery(wishToQuery(f), options), f)
  assert.deepEqual(wishFromQuery({ kind: 'x', genre: 'x', on: 'y,Netflix', sort: 'toString' }, options), { now: false, kinds: [], genres: [], chosen: ['Netflix'], sort: 'added', query: '' })
})

test('推薦給朋友：重看過的只留最近一次，片名不帶編號，原資料不變', async () => {
  const { forFriends } = await import('../lib/draw.mjs')
  const m = (title, d, rating) => ({ id: title, title, year: '2018', category: '電影', dates: [d], rating })
  const all = [m('人肉搜索', '2019-01-18', 3), m('人肉搜索 (1)', '2025-12-12', 4), m('別的', '2020-01-01', 5)]
  assert.deepEqual(forFriends(all).map((x) => [x.id, x.title, x.rating]), [['人肉搜索|2018|電影', '人肉搜索', 4], ['別的|2018|電影', '別的', 5]])
  assert.equal(all[1].title, '人肉搜索 (1)')
})

test('動畫只配動畫，不會配到同名真人版', async () => {
  const { pickHit, isAnime } = await import('../lib/library.mjs')
  const live = { id: 1, release_date: '2016-03-19', genre_ids: [53] }
  const anime = { id: 2, first_air_date: '2016-01-08', genre_ids: [16, 18] }
  assert.equal(pickHit([live, anime], '2016', 'tv', true).id, 2)
  assert.equal(pickHit([live], '2016', 'tv', true), null)
  assert.deepEqual([{ category: '動漫', genres: [] }, { category: '電影', genres: ['動畫'] }, { category: '電影', genres: [] }].map(isAnime), [true, true, false])
})

test('待看的片是不是看過：編號優先，再比片名年份；動漫不分電影影集', async () => {
  const { watchedAs } = await import('../lib/library.mjs')
  const lib = [{ title: 'A', category: '電影', year: '2020', tmdb: { type: 'movie', id: 1 } }, { title: 'B', category: '動漫', year: '2016', tmdb: null }]
  assert.equal(watchedAs({ type: 'movie', id: 1, title: 'x', year: '' }, lib).title, 'A')
  assert.equal(watchedAs({ type: 'tv', id: 1, title: 'A', year: '2020' }, lib), null)
  assert.equal(watchedAs({ type: 'tv', id: 5, title: 'B', year: '2016' }, lib).title, 'B')
  // 看過動畫影集版，同名的真人電影不算看過
  assert.equal(watchedAs({ type: 'movie', id: 7, title: 'C', year: '2006' }, [{ title: 'C', category: '動漫', year: '2006', tmdb: { type: 'tv', id: 6 } }]), null)
})

test('獲獎欄和人名拆開顯示', async () => {
  const { honors, people } = await import('../lib/shelf.mjs')
  assert.deepEqual(honors('獲獎：柏林影展最佳導演；提名：奧斯卡最佳動畫'), [['獲獎', '柏林影展最佳導演'], ['提名', '奧斯卡最佳動畫']])
  assert.deepEqual(honors('(經典喜劇)'), [['備註', '經典喜劇']])
  assert.deepEqual(honors('獲獎：英國影藝學院獎 (BAFTA)'), [['獲獎', '英國影藝學院獎 (BAFTA)']])
  assert.deepEqual([honors('金獅獎'), honors('')], [[['獎項', '金獅獎']], []])
  const lib = [{ director: '甲', cast: '花江夏樹 (配音)' }, { director: '乙', cast: '花江夏樹' }]
  assert.deepEqual(people(lib, '花江夏樹 (配音)、丙'), [{ text: '花江夏樹 (配音)', name: '花江夏樹', count: 2 }, { text: '丙', name: '丙', count: 0 }])
  // 配樂也算；「貝爾」不會算到名字裡剛好有這兩個字的人
  const scored = [{ director: '甲', cast: '', music: '貝爾 (V)' }, { director: '乙', cast: '克里斯汀·貝爾', music: '甲' }]
  assert.deepEqual(people(scored, '貝爾 (V)、甲').map((p) => p.count), [1, 2])
})

test('「推薦：」那一行分出來直接顯示，其他心得留著', async () => {
  const { splitPitch } = await import('../lib/library.mjs')
  assert.deepEqual(splitPitch('很好哭\n推薦：帶衛生紙\n結局'), { pitch: '帶衛生紙', note: '很好哭\n\n結局' })
  assert.deepEqual(splitPitch('我很推薦：這部'), { pitch: '', note: '我很推薦：這部' })
  assert.deepEqual(splitPitch('推薦：\n有劇透'), { pitch: '', note: '推薦：\n有劇透' })
})

test('釘選：可以取消，最多 5 部', async () => {
  const { togglePin, MAX_PINS } = await import('../lib/shelf.mjs')
  const list = Array.from({ length: MAX_PINS + 1 }, (_, id) => ({ type: 'movie', id }))
  const full = list.slice(0, MAX_PINS).reduce((l, w) => togglePin(l, w), list)
  assert.equal(full.filter((w) => w.pinned).length, MAX_PINS)
  assert.throws(() => togglePin(full, list[MAX_PINS]), /最多/)
  assert.deepEqual(togglePin(full, list[0])[0], list[0])
})
