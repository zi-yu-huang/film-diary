// 待看片單的上架通知：和之前看過的平台比對，找出新上架的。
const DAY = 86400000
// 平台資料偶爾會消失幾天又回來，隔這麼久才算重新上架
const GONE = 30 * DAY
export const NEW_DAYS = 14 // 上架幾天內掛「新上架」標籤

// seen：{ "movie:1": { "Netflix": 最後一次看到的時間 } }
// 第一次看到的作品（剛加進片單，或還沒有紀錄）只記下來，不通知。
// 只看訂閱和免費的平台，租借和購買不算。
export function findArrivals(wish, seen = {}, now = Date.now()) {
  const next = {}
  const arrivals = []
  for (const w of wish) {
    const key = `${w.type}:${w.id}`
    const old = seen[key]
    // 從來沒查成功過，不能當成「沒有平台」，等下次再說
    if (!w.offers) { if (old) next[key] = old; continue }
    const platforms = [...w.offers.sub, ...w.offers.free]
    const added = old ? platforms.filter((p) => !old[p] || now - old[p] > GONE) : []
    next[key] = { ...old, ...Object.fromEntries(platforms.map((p) => [p, now])) }
    if (added.length) arrivals.push({ key, title: w.title, year: w.year, platforms: added, free: w.offers.free, link: w.offers.link })
  }
  return { arrivals, seen: next }
}

// 網頁標籤用：記下哪天上架的。dates 是 { "movie:1": { "Netflix": "2026-12-29" } }，過期的順便清掉
export function arrivalDates(arrivals, old = {}, today) {
  const dates = {}
  const put = (key, name, date) => { if (daysSince(date, today) < NEW_DAYS) (dates[key] ||= {})[name] = date }
  for (const [key, by] of Object.entries(old)) for (const [name, date] of Object.entries(by)) put(key, name, date)
  for (const a of arrivals) for (const name of a.platforms) put(a.key, name, today)
  return dates
}
const daysSince = (date, today) => Math.round((Date.parse(today) - Date.parse(date)) / DAY)

// 頁面用：這部片最近新上了哪些平台。已經又看不到的不算
export const newOn = (w, today) => Object.entries(w.arrived || {})
  .filter(([name, date]) => daysSince(date, today) < NEW_DAYS && [...w.offers.sub, ...w.offers.free].includes(name))
  .map(([name]) => name)

// 第一行是標題，其餘是內文（Markdown），GitHub 會寄成 email
export function arrivalsMessage(arrivals) {
  const [first] = arrivals
  const title = arrivals.length === 1
    ? `上架了：${first.title}（${first.platforms.join('、')}）`
    : `待看片單有 ${arrivals.length} 部上架了：${arrivals.slice(0, 3).map((a) => a.title).join('、')}${arrivals.length > 3 ? '…' : ''}`
  const lines = arrivals.map((a) => {
    const name = `**${a.title}**${a.year ? `（${a.year}）` : ''}`
    const where = a.platforms.map((p) => (a.free.includes(p) ? `${p}（免費）` : p)).join('、')
    return `- ${name}：${where}${a.link ? ` · [查看](${a.link})` : ''}`
  })
  return `${title}\n${lines.join('\n')}\n\n平台資料來自 JustWatch（透過 TMDB），可能和實際上架時間有落差。\n`
}
