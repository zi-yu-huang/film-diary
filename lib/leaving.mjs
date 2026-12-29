// 串流平台的下架日，來自 JustWatch 網站自己用的查詢介面。
// 這不是正式公開的 API，隨時可能改掉或擋人，所以查不到時一律沿用舊資料或不顯示，不能讓整個網站更新失敗。
import { platformName } from './tmdb.mjs'

const API = 'https://apis.justwatch.com/graphql'
const DAY = 86400000
const BATCH = 40
const SEARCHES = 40 // 一次最多搜尋幾部新片，免得查太頻繁被擋；沒輪到的下次再查
export const SOON = 60 // 幾天內要下架才列出來

const SEARCH = `query($q: String!) {
  popularTitles(country: TW, first: 20, filter: { searchQuery: $q }) {
    edges { node { id objectType content(country: TW, language: "zh-TW") { externalIds { tmdbId } } } }
  }
}`
const OFFERS = 'id ... on MovieOrShow { offers(country: TW, platform: WEB) { monetizationType availableTo package { clearName } } }'

const wait = (ms) => new Promise((ok) => setTimeout(ok, ms))

async function ask(query, variables) {
  let res
  for (let tries = 0; ; tries++) {
    res = await fetch(API, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ query, variables }), signal: AbortSignal.timeout(15000)
    })
    if (res.status !== 429 || tries >= 2) break
    // 對方說太頻繁就照它說的時間等；要等太久就這次不查了
    const seconds = Number(res.headers.get('retry-after')) || 10 * (tries + 1)
    if (seconds > 60) break
    await wait(seconds * 1000)
  }
  if (!res.ok) throw new Error(`JustWatch ${res.status}`)
  const { data, errors } = await res.json()
  if (errors?.length || !data) throw new Error(`JustWatch：${errors?.[0]?.message || '沒有資料'}`)
  return data
}

const keyOf = (w) => `${w.type}:${w.id}`

// 用 TMDB 編號認片，片名像但編號不同的不算
export const pickNode = (data, w) => data.popularTitles.edges.map((e) => e.node).find((n) =>
  String(n.content?.externalIds?.tmdbId) === String(w.id) && (n.objectType === 'MOVIE') === (w.type === 'movie'))?.id || ''

// 訂閱或免費看得到、而且有下架日的平台。同一個平台有好幾筆（畫質不同）時看最晚的；只要有一筆沒寫日期，就不算要下架
export function leavingDates(offers) {
  const by = new Map()
  for (const o of offers || []) {
    if (!['FLATRATE', 'FREE', 'ADS'].includes(o.monetizationType)) continue
    const name = platformName(o.package.clearName)
    by.set(name, [...(by.get(name) || []), (o.availableTo || '').slice(0, 10)])
  }
  return [...by].filter(([, dates]) => dates.every(Boolean)).map(([name, dates]) => ({ name, date: dates.sort().at(-1) }))
}

// 一天查一次。old 是上次的結果 { at, ids, dates }；seed 是專案裡先查好的編號（data/justwatch-ids.json），省下大量搜尋。
// 失敗會丟出錯誤，由呼叫的人決定要不要沿用 old
export async function fetchLeaving(list, old, seed = {}, now = Date.now(), query = ask, pause = 500) {
  if (old?.at && now - old.at < 20 * 3600000) return old
  // JustWatch 的編號找到就一直沿用，找不到的每週再試一次
  const ids = {}
  const todo = []
  for (const w of list) {
    const key = keyOf(w)
    const known = old?.ids?.[key] || (seed[key] && { id: seed[key], at: now })
    if (known && (known.id || now - known.at < 7 * DAY)) ids[key] = known
    else todo.push(w)
  }
  const found = Object.entries(ids).filter(([, v]) => v.id)
  const dates = {}
  let answered = 0
  for (let i = 0; i < found.length; i += BATCH) {
    const part = found.slice(i, i + BATCH)
    const data = await query(`query {${part.map(([, v], n) => `n${n}: node(id: ${JSON.stringify(v.id)}) { ${OFFERS} }`).join(' ')}}`)
    part.forEach(([key], n) => {
      const node = data[`n${n}`]
      if (!node) { delete ids[key]; return } // 編號失效了，下次重新找
      answered++
      const gone = leavingDates(node.offers)
      if (gone.length) dates[key] = gone
    })
  }
  if (found.length && !answered) throw new Error('JustWatch 沒有回傳任何作品')

  // 新片的編號一部一部慢慢找，找到的下次更新就有日期。中途失敗就停，已經查到的照樣留著
  for (const w of todo.slice(0, SEARCHES)) {
    try { ids[keyOf(w)] = { id: pickNode(await query(SEARCH, { q: w.title }), w), at: now } } catch { break }
    await wait(pause)
  }
  return { at: now, ids, dates }
}

// 連續一週都更新失敗，日期就太舊了，不再顯示
export const stillFresh = (saved, now = Date.now()) => !!saved?.at && now - saved.at < 7 * DAY

export const taiwanDate = (time) => new Date(time).toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' })
const daysBetween = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / DAY)

// 頁面用：today 起 SOON 天內要下架的，最趕的在前
export function leavingSoon(wish, today) {
  return wish.flatMap((w) => (w.leaving || []).map((l) => ({ w, ...l, days: daysBetween(today, l.date) })))
    .filter((l) => l.days >= 0 && l.days <= SOON)
    .sort((a, b) => a.days - b.days)
}

// 時間軸用：同一天下架的放在一起。gap 是到下一個日期（最後一個是到 SOON）隔幾天，決定軸上的距離
export function leavingDays(list) {
  const days = []
  for (const l of list) {
    if (days.at(-1)?.date !== l.date) days.push({ date: l.date, days: l.days, films: [] })
    days.at(-1).films.push(l)
  }
  return days.map((d, i) => ({ ...d, gap: (days[i + 1]?.days ?? SOON) - d.days }))
}
