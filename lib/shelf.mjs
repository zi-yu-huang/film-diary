// 首頁的篩選，和網址互相轉換
export const yearOf = (m) => (m.dates[0] || '').slice(0, 4)

// 同一部作品每一次看的紀錄，舊的在前。「星際效應」和「星際效應 (1)」是同一部的兩次
export const bare = (title) => title.replace(/\s*[（(]\d{1,2}[）)]$/, '')
export function viewings(list, work) {
  const tv = (m) => m.category !== '電影'
  return list
    .filter((m) => bare(m.title) === bare(work.title) && m.year === work.year && tv(m) === tv(work) && m.dates.length)
    .sort((a, b) => a.dates[0].localeCompare(b.dates[0]))
}

// 獲獎欄裡混了得獎、提名和其他說明，照開頭的寫法分開顯示
export function honors(awards) {
  return (awards || '').split('；').map((t) => t.trim()).filter(Boolean).map((t) => {
    const [, label, rest] = t.match(/^(獲獎|提名)[：:]\s*(.+)$/) || []
    if (label) return [label, rest]
    const [, inside] = t.match(/^[（(]([^（）()]+)[）)]$/) || []
    return inside ? ['備註', inside] : ['獎項', t]
  })
}

// 導演、演員、配樂欄拆成一個個人名，附上這個人在看過的作品裡有幾部。text 照原文，「(配音)」這類註記只在比對時拿掉
const split = (field) => (field || '').split('、').filter(Boolean).map((text) => ({ text, name: text.replace(/\s*[（(].*$/, '').trim() }))
export function people(list, field) {
  const count = (name) => list.filter((m) => [m.director, m.cast, m.music].some((f) => split(f).some((p) => p.name === name))).length
  return split(field).map((p) => ({ ...p, count: p.name ? count(p.name) : 0 }))
}

export function search(list, f, year = f.year) {
  const q = f.query.trim().toLowerCase()
  return list.filter((m) =>
    (!year || yearOf(m) === year)
    && (f.category === '全部' || m.category === f.category)
    && (!f.genre || m.genres.includes(f.genre))
    && (!f.rating || m.rating === Number(f.rating))
    && (!f.noted || !!m.note)
    && (!q || `${m.title}\n${m.director}\n${m.cast}\n${m.music}`.toLowerCase().includes(q)))
}

// 跟預設一樣的條件不寫進網址，網址才不會太長。全部年份寫成 year=all
export function toQuery(f, latest) {
  return {
    ...(f.year !== latest && { year: f.year || 'all' }),
    ...(f.category !== '全部' && { category: f.category }),
    ...(f.genre && { genre: f.genre }),
    ...(f.rating && { rating: f.rating }),
    ...(f.noted && { noted: '1' }),
    ...(f.sort !== 'date' && { sort: f.sort }),
    ...(f.query.trim() && { q: f.query.trim() })
  }
}

// 網址是別人也能改的，不認得的值就當作沒寫
export function fromQuery(q, { years, categories, genres, ratings }) {
  const one = (v) => String((Array.isArray(v) ? v[0] : v) ?? '')
  const known = (v, list, fallback) => (list.includes(one(v)) ? one(v) : fallback)
  return {
    year: one(q.year) === 'all' ? '' : known(q.year, years, years.at(-1) || ''),
    category: known(q.category, categories, '全部'),
    genre: known(q.genre, genres, ''),
    rating: known(q.rating, ratings.map(String), ''),
    noted: one(q.noted) === '1',
    sort: known(q.sort, ['score'], 'date'),
    query: one(q.q)
  }
}

// ---- 待看片單 ----
export const SORTS = { added: '最近加入', new: '年份新到舊', old: '年份舊到新', score: 'TMDB 評分高到低' }

// 片單本來就是最近加入的在前。沒有年份或評分的一律排最後
export function sortWish(list, sort) {
  const by = { new: (w) => -w.year, old: (w) => +w.year, score: (w) => -(w.score || 0) }[sort]
  if (!by) return list
  return [...list].sort((a, b) => (sort === 'score' ? 0 : !a.year - !b.year) || by(a) - by(b))
}

export const findWish = (list, query) => {
  const q = query.trim().toLowerCase()
  return q ? list.filter((w) => `${w.title}\n${w.director || ''}`.toLowerCase().includes(q)) : list
}

// 類型和部數，多的在前。一部片有好幾個類型時，每個都算
export function genresIn(list) {
  const n = new Map()
  for (const w of list) for (const g of w.genres || []) n.set(g, (n.get(g) || 0) + 1)
  return [...n].sort((a, b) => b[1] - a[1])
}

// 釘選「最近最想看」。滿了就不能再加，才逼得出真正想看的
export const MAX_PINS = 5
export function togglePin(list, item) {
  const me = (w) => w.type === item.type && w.id === item.id
  const on = list.some((w) => me(w) && w.pinned)
  if (!on && list.filter((w) => w.pinned).length >= MAX_PINS) throw new Error(`最多釘選 ${MAX_PINS} 部，先取消一部再加。`)
  return list.map((w) => {
    if (!me(w)) return w
    const { pinned, ...rest } = w
    return on ? rest : { ...rest, pinned: true }
  })
}

export const wishToQuery = (f) => ({
  ...(f.now && { now: '1' }),
  ...(f.kinds.length && { kind: f.kinds.join(',') }),
  ...(f.genres.length && { genre: f.genres.join(',') }),
  ...(f.chosen.length && { on: f.chosen.join(',') }),
  ...(f.sort !== 'added' && { sort: f.sort }),
  ...(f.query.trim() && { q: f.query.trim() })
})

export function wishFromQuery(q, { kinds, genres, tabs }) {
  const one = (v) => String((Array.isArray(v) ? v[0] : v) ?? '')
  const many = (v, all) => [...new Set(one(v).split(','))].filter((t) => all.includes(t))
  return {
    now: one(q.now) === '1',
    kinds: many(q.kind, kinds),
    genres: many(q.genre, genres),
    chosen: many(q.on, tabs),
    sort: Object.hasOwn(SORTS, one(q.sort)) ? one(q.sort) : 'added',
    query: one(q.q)
  }
}
