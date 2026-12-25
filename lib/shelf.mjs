// 首頁的篩選，和網址互相轉換
export const yearOf = (m) => (m.dates[0] || '').slice(0, 4)

export function search(list, f, year = f.year) {
  const q = f.query.trim().toLowerCase()
  return list.filter((m) =>
    (!year || yearOf(m) === year)
    && (f.category === '全部' || m.category === f.category)
    && (!f.genre || m.genres.includes(f.genre))
    && (!f.rating || m.rating === Number(f.rating))
    && (!f.noted || !!m.note)
    && (!q || `${m.title}\n${m.director}\n${m.cast}`.toLowerCase().includes(q)))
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
