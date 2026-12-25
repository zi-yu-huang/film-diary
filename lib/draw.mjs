import { bare } from './shelf.mjs'

// 抽電影票的規則
export const TASTES = {
  mine: ['我最推薦', (m) => m.rating >= 4.5],
  imdb: ['IMDb 高分', (m) => m.imdb >= 8],
  both: ['兩邊都高分', (m) => m.rating >= 4.5 && m.imdb >= 8]
}
// 推薦給朋友時，重看過的只留最近一次，片名也不帶「(1)」。key 用來記在網址和「看過了」裡
export function forFriends(list) {
  const out = new Map()
  for (const m of [...list].sort((a, b) => (b.dates[0] || '').localeCompare(a.dates[0] || ''))) {
    const title = bare(m.title)
    const key = `${title}|${m.year}|${m.category}`
    if (!out.has(key)) out.set(key, { ...m, id: key, title })
  }
  return [...out.values()]
}

const platforms = (m) => [...(m.offers?.sub || []), ...(m.offers?.free || [])]

// c: { have: 平台[], taste, kind: ''|'電影'|'影集', genre, director }。空的條件等於不限。
// 沒有任何平台看得到的作品不會被抽到。
export function matching(list, c, kindOf) {
  const who = c.director.trim().toLowerCase()
  return list.filter((m) => {
    const on = platforms(m)
    return on.length && (!c.have.length || on.some((p) => c.have.includes(p)))
      && TASTES[c.taste][1](m)
      && (!c.kind || kindOf(m) === c.kind)
      && (!c.genre || m.genres.includes(c.genre))
      && (!who || m.director.toLowerCase().includes(who))
  })
}

// 抽一部；只要還有別的選擇，就不會連續抽到同一部
export function drawOne(pool, lastId, random = Math.random) {
  const fresh = pool.filter((m) => m.id !== lastId)
  const from = fresh.length ? fresh : pool
  return from[Math.floor(random() * from.length)] || null
}

// 洗牌（Fisher–Yates），不改動原本的陣列
export function shuffle(list, random = Math.random) {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

// 待看片單牆上的三張：中間是主角，兩旁是隨機的備選。
// 沒指定 next 就從還沒出現過的片裡隨機抽一部當主角，全部出現過一輪才重來；兩旁也優先放還沒出現過的。
export function drawWall(pool, { next, current, seen = [], key = (w) => w.id, random = Math.random } = {}) {
  if (!pool.length) return { main: null, sides: [], seen: [] }
  let was = new Set(seen)
  const cur = current && key(current)
  if (!next) {
    let fresh = pool.filter((w) => !was.has(key(w)) && key(w) !== cur)
    if (!fresh.length) { was = new Set(); fresh = pool.filter((w) => key(w) !== cur) }
    if (!fresh.length) fresh = pool
    next = fresh[Math.floor(random() * fresh.length)]
  }
  was.add(key(next))
  const rest = pool.filter((w) => key(w) !== key(next))
  const sides = [...shuffle(rest.filter((w) => !was.has(key(w))), random), ...shuffle(rest.filter((w) => was.has(key(w))), random)].slice(0, 2)
  return { main: next, sides, seen: [...was] }
}
