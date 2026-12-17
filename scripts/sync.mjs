// 讀 Notion、向 TMDB 查海報和台灣平台，整理成網站用的 JSON。
//   node scripts/sync.mjs               每次都重抓
//   node scripts/sync.mjs --if-missing  已經有資料就跳過（npm run dev 用）
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { Client } from '@notionhq/client'
import { tmdb, fetchOffers } from '../lib/tmdb.mjs'
import { fromNotion, mergeRewatches, candidates, isTv, unwatched, blocksToText } from '../lib/library.mjs'
import * as sample from './sample.mjs'

const OUT = 'data/generated/site.json'
const CACHE = '.cache/sync.json'
const DAY = 86400000
const NO_OFFERS = { sub: [], free: [], rent: [], buy: [], link: '' }

if (process.argv.includes('--if-missing') && existsSync(OUT)) process.exit(0)
if (existsSync('.env')) process.loadEnvFile('.env')

const { NOTION_TOKEN, NOTION_MOVIE_DB, TMDB_API_KEY, CI } = process.env
const json = (path, fallback) => (existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : fallback)
const save = (path, data) => {
  mkdirSync(path.slice(0, path.lastIndexOf('/')), { recursive: true })
  writeFileSync(path, JSON.stringify(data))
}

const wishFile = json('data/watchlist.json', [])

if (!NOTION_TOKEN || !NOTION_MOVIE_DB) {
  // 正式部署一定要有真資料，寧可失敗（舊網站會留著），也不要把示範資料放上線
  if (CI) { console.error('缺少 NOTION_TOKEN 或 NOTION_MOVIE_DB，停止部署。'); process.exit(1) }
  console.log('還沒設定 Notion，先用示範資料。')
  save(OUT, { updatedAt: new Date().toISOString(), sample: true, library: sample.library, wish: wishFile.map((w) => ({ ...w, offers: NO_OFFERS })) })
  process.exit(0)
}

const cache = { match: {}, offers: {}, notes: {}, ...json(CACHE, {}) }
let warnings = 0
const warn = (msg) => { if (warnings++ < 10) console.warn('注意：' + msg) }

// 同時最多跑 n 件
async function pool(items, n, fn) {
  const queue = [...items.entries()]
  await Promise.all(Array.from({ length: n }, async () => {
    for (let job; (job = queue.shift());) await fn(job[1], job[0])
  }))
}

// ---- Notion ----
const notion = new Client({ auth: NOTION_TOKEN, fetch: globalThis.fetch })
async function ask(fn) {
  for (let tries = 0; ; tries++) {
    try { return await fn() } catch (err) {
      if (tries >= 4 || !['rate_limited', 'internal_server_error', 'service_unavailable', 'notionhq_client_request_timeout'].includes(err.code)) throw err
      await new Promise((ok) => setTimeout(ok, 1500 * (tries + 1)))
    }
  }
}

const rows = []
let cursor
try {
  do {
    const res = await ask(() => notion.databases.query({ database_id: NOTION_MOVIE_DB, start_cursor: cursor, page_size: 100 }))
    rows.push(...res.results.map(fromNotion))
    cursor = res.has_more ? res.next_cursor : undefined
  } while (cursor)
} catch (err) {
  console.error(`讀取 Notion 失敗：${err.message}\n可以先執行 node check-notion.mjs 檢查連線。`)
  process.exit(1)
}
const library = mergeRewatches(rows)
if (!library.length) { console.error('Notion 沒有讀到任何作品，停止更新。'); process.exit(1) }
console.log(`Notion：${rows.length} 筆，合併重看後 ${library.length} 部`)

// ---- 心得：只重讀有改過的頁面（第一次會比較久）----
const allPages = library.flatMap((m) => m.pages)
const stale = allPages.filter((p) => cache.notes[p.id]?.edited !== p.edited)
if (stale.length > 50) console.log(`讀取 ${stale.length} 頁的心得，大約要 ${Math.ceil(stale.length / 150)} 分鐘…`)
await pool(stale, 2, async (p) => {
  try {
    const blocks = []
    let next
    do {
      const res = await ask(() => notion.blocks.children.list({ block_id: p.id, start_cursor: next, page_size: 100 }))
      blocks.push(...res.results)
      next = res.has_more ? res.next_cursor : undefined
    } while (next)
    cache.notes[p.id] = { edited: p.edited, text: blocksToText(blocks) }
  } catch (err) { warn(`有一頁心得讀不到（${err.message}）`) }
})

// ---- TMDB：比對作品 ----
async function findOnTmdb(m) {
  const first = isTv(m.category) ? 'tv' : 'movie'
  const second = first === 'tv' ? 'movie' : 'tv'
  const year = m.year.slice(0, 4)
  const search = async (type, query, y) => {
    const res = await tmdb(`/search/${type}`, TMDB_API_KEY, {
      query, language: 'zh-TW', include_adult: 'false',
      ...(y && { [type === 'tv' ? 'first_air_date_year' : 'year']: y })
    })
    const hit = res?.results?.[0]
    return hit && { type, id: hit.id, poster: hit.poster_path || '' }
  }
  for (const q of candidates(m.title)) {
    const hit = await search(first, q, year) || await search(second, q, year) || (year && await search(first, q, ''))
    if (hit) return hit
  }
  return null
}

if (!TMDB_API_KEY) console.log('沒有 TMDB_API_KEY，這次不會有海報和平台資料。')
else {
  await pool(library, 8, async (m) => {
    const key = `${m.title}|${m.year}|${m.category}`
    const old = cache.match[key]
    // 找到的沿用一個月（海報偶爾會換），沒找到的每週再試一次
    if (old && Date.now() - old.at < (old.hit ? 30 : 7) * DAY) { m.hit = old.hit; return }
    try {
      m.hit = await findOnTmdb(m)
      cache.match[key] = { at: Date.now(), hit: m.hit }
    } catch (err) { m.hit = old?.hit || null; warn(`「${m.title}」海報查詢失敗（${err.message}）`) }
  })
}

// ---- TMDB：台灣平台。抽票只用得到高分的作品，其他的不查 ----
const high = (m) => m.rating >= 4.5 || m.imdb >= 8
const offersOf = async (type, id, label) => {
  const key = `${type}:${id}`
  if (TMDB_API_KEY) {
    try { cache.offers[key] = await fetchOffers(type, id, TMDB_API_KEY) }
    catch (err) { warn(`「${label}」平台查詢失敗，沿用上次的資料（${err.message}）`) }
  }
  return cache.offers[key] || NO_OFFERS
}
await pool(library.filter((m) => m.hit && high(m)), 8, async (m) => { m.offers = await offersOf(m.hit.type, m.hit.id, m.title) })

const libraryOut = library.map((m) => ({
  id: `${m.title}|${m.year}|${m.category}`,
  title: m.title, director: m.director, year: m.year, genres: m.genres, rating: m.rating, imdb: m.imdb,
  dates: m.dates, category: m.category || '電影', cast: m.cast, music: m.music, awards: m.awards,
  note: m.pages.map((p) => cache.notes[p.id]?.text).filter(Boolean).join('\n\n'),
  poster: m.hit?.poster || '', tmdb: m.hit ? { type: m.hit.type, id: m.hit.id } : null,
  ...(m.offers && { offers: m.offers })
}))

const wish = unwatched(wishFile, libraryOut)
await pool(wish, 8, async (w, i) => { wish[i] = { ...w, offers: await offersOf(w.type, w.id, w.title) } })

save(OUT, { updatedAt: new Date().toISOString(), sample: false, library: libraryOut, wish })
// 已經從 Notion 刪掉的頁面，心得也從快取清掉
const alive = new Set(allPages.map((p) => p.id))
cache.notes = Object.fromEntries(Object.entries(cache.notes).filter(([id]) => alive.has(id)))
save(CACHE, cache)
if (warnings > 10) console.warn(`另外還有 ${warnings - 10} 個類似的提醒。`)
console.log(`完成：看過 ${libraryOut.length} 部（${libraryOut.filter((m) => m.poster).length} 部有海報），待看 ${wish.length} 部`)
