// 年度回顧的統計。都是純函式，方便測試。重看的「(1)」照樣各算一次。
const names = (s) => (s || '').split('、').map((n) => n.trim()).filter(Boolean)

// 出現最多的前幾名：[名稱, 次數][]，同次數的照先後順序
export function top(list, pick, n = 5, least = 1) {
  const count = new Map()
  for (const m of list) for (const k of new Set(pick(m))) count.set(k, (count.get(k) || 0) + 1)
  return [...count].filter(([, c]) => c >= least).sort((a, b) => b[1] - a[1]).slice(0, n)
}

// 每個月看了幾部，固定 12 格
export function byMonth(list) {
  const out = Array(12).fill(0)
  for (const m of list) {
    const i = Number((m.dates[0] || '').slice(5, 7)) - 1
    if (i >= 0 && i < 12) out[i]++
  }
  return out
}

// 我的滿分是 5，IMDb 是 10，乘 2 之後才能比。正數是我比較喜歡
export const gap = (m) => m.rating * 2 - m.imdb

export function review(list) {
  const both = list.filter((m) => m.rating && m.imdb)
  const far = (sign) => both.filter((m) => gap(m) * sign >= 1).sort((a, b) => (gap(b) - gap(a)) * sign).slice(0, 4)
  return {
    months: byMonth(list),
    genres: top(list, (m) => m.genres, 6),
    directors: top(list, (m) => names(m.director), 6, 2),
    above: far(1),
    below: far(-1),
    full: list.filter((m) => m.rating === 5).length,
    again: list.filter((m) => /[（(]\d{1,2}[）)]$/.test(m.title)).length
  }
}
