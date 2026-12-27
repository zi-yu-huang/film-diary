// 串流平台的下架日，來自 JustWatch 網站自己用的查詢介面。
// 這不是正式公開的 API，隨時可能改掉或擋人，所以查不到時一律沿用舊資料或不顯示，不能讓整個網站更新失敗。
import { platformName } from './tmdb.mjs'

const API = 'https://apis.justwatch.com/graphql'
const DAY = 86400000
const BATCH = 40
export const SOON = 60 // 幾天內要下架才列出來

const SEARCH = `query($q: String!) {
  popularTitles(country: TW, first: 20, filter: { searchQuery: $q }) {
    edges { node { id objectType content(country: TW, language: "zh-TW") { externalIds { tmdbId } } } }
  }
}`
const OFFERS = 'id ... on MovieOrShow { offers(country: TW, platform: WEB) { monetizationType availableTo package { clearName } } }'

async function ask(query, variables) {
  const res = await fetch(API, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ query, variables }), signal: AbortSignal.timeout(15000)
  })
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

// 一天查一次。old 是上次的結果 { at, ids, dates }；失敗會丟出錯誤，由呼叫的人決定要不要沿用 old
export async function fetchLeaving(list, old, now = Date.now(), query = ask) {
  if (old?.at && now - old.at < 20 * 3600000) return old
  // JustWatch 的編號找到就一直沿用，找不到的每週再試一次
  const ids = {}
  const todo = []
  for (const w of list) {
    const known = old?.ids?.[keyOf(w)]
    if (known && (known.id || now - known.at < 7 * DAY)) ids[keyOf(w)] = known
    else todo.push(w)
  }
  await Promise.all([1, 2, 3].map(async () => {
    for (let w; (w = todo.shift());) {
      try { ids[keyOf(w)] = { id: pickNode(await query(SEARCH, { q: w.title }), w), at: now } }
      catch (err) { todo.length = 0; throw err }
    }
  }))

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
  if (list.length && !answered) throw new Error('JustWatch 沒有回傳任何作品')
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
