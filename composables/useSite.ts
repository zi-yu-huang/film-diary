export interface Offers { sub: string[]; free: string[]; rent: string[]; buy: string[]; link: string }
export interface Work {
  id: string; title: string; director: string; year: string; genres: string[]
  rating: number; imdb: number; dates: string[]; category: string
  cast: string; music: string; awards: string; note: string; pitch?: string; overview?: string
  poster: string; tmdb: { type: string; id: number } | null; offers?: Offers
}
export interface WishItem { type: string; id: number; title: string; year: string; poster: string; added?: string; pinned?: boolean }
// 類型、導演、TMDB 評分是同步時補的，現查的搜尋結果沒有
export interface Wish extends WishItem { offers: Offers; genres?: string[]; director?: string; score?: number; overview?: string; leaving?: { name: string; date: string }[]; arrived?: Record<string, string> }

// ---- 顯示用的小工具 ----
const TV = ['外文影集', '韓劇', '日劇', '台劇', '影集']
// 「動漫」有影集也有電影，看 TMDB 比對到哪一種
export const kindOf = (w: { category?: string; type?: string; tmdb?: Work['tmdb'] }) =>
  (w.category === '動漫' && w.tmdb ? w.tmdb.type === 'tv' : w.type ? w.type === 'tv' : TV.includes(w.category || '')) ? '影集' : '電影'
export const score = (n: number) => (n ? n.toFixed(1) : '未評')
export const dots = (d = '') => d.replace(/-/g, '.')
export const average = (list: Work[]) => {
  const rated = list.filter((m) => m.rating)
  return rated.length ? (rated.reduce((a, m) => a + m.rating, 0) / rated.length).toFixed(1) : '0.0'
}
export const join = (...parts: (string | undefined)[]) => parts.filter(Boolean).join('，')

// GitHub Pages 會在網址結尾加「/」，比對是不是同一頁之前先拿掉
export const pageOf = (path: string) => path.replace(/\/+$/, '') || '/'

// 免月租就看得到的，和訂閱看得到的，都算「看得到」
export const streams = (o?: Offers) => (o ? [...o.sub, ...o.free] : [])
export const offerLine = (o: Offers) =>
  streams(o).length ? streams(o).join('、')
    : o.rent.length ? `租借：${o.rent.join('、')}`
      : o.buy.length ? `購買：${o.buy.join('、')}` : '台灣查無上架'

// 依作品數量排出平台，常見的在前
export function platformsIn(list: { offers?: Offers }[]) {
  const n = new Map<string, number>()
  for (const w of list) for (const p of streams(w.offers)) n.set(p, (n.get(p) || 0) + 1)
  return [...n].sort((a, b) => b[1] - a[1]).map(([name]) => name)
}

// 只存在訪客自己瀏覽器裡的設定。有些瀏覽器會擋儲存空間，擋了就當作沒存。
export const remember = {
  get<T>(key: string, fallback: T): T {
    try { return JSON.parse(localStorage.getItem(key) || 'null') ?? fallback } catch { return fallback }
  },
  set(key: string, value: unknown) {
    try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* 存不了就算了 */ }
  },
  remove(key: string) {
    try { localStorage.removeItem(key) } catch { /* 同上 */ }
  }
}
