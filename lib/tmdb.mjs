// TMDB 的共用邏輯：同步程式（Node）和網站前端（瀏覽器）都用這一份。
const API = 'https://api.themoviedb.org/3'

// 同一個平台在 TMDB 有好幾種寫法，統一成台灣常見的名稱。順序有意義：先比對到的先用。
const NAMES = [
  [/^netflix/i, 'Netflix'],
  [/^disney/i, 'Disney+'],
  [/^(hbo|max$)/i, 'HBO Max'],
  [/catchplay/i, 'CATCHPLAY+'],
  [/kktv/i, 'KKTV'],
  [/^apple tv(\+| ?plus)/i, 'Apple TV+'],
  [/^(apple tv|itunes)/i, 'Apple TV'],
  [/^amazon prime|^prime video/i, 'Prime Video'],
  [/friday/i, 'friDay影音'],
  [/my ?video/i, 'MyVideo'],
  [/hami/i, 'Hami Video'],
  [/^google play/i, 'Google Play'],
  [/iqiyi|愛奇藝/i, '愛奇藝'],
  [/line ?tv/i, 'LINE TV']
]

export const platformName = (raw) => NAMES.find(([re]) => re.test(raw))?.[1] || raw

const names = (list = []) => [...new Set(list.map((p) => platformName(p.provider_name)))]

// 把 TMDB 的平台資料整理成網站用的格式（只看台灣）
export function toOffers(res) {
  const tw = res?.results?.TW || {}
  const sub = names(tw.flatrate)
  return {
    sub,
    free: names([...(tw.free || []), ...(tw.ads || [])]).filter((n) => !sub.includes(n)),
    rent: names(tw.rent),
    buy: names(tw.buy),
    link: tw.link || ''
  }
}

// 查不到（404）回傳 null；連不上或額度用完會丟出錯誤，呼叫的人才分得出來
export async function tmdb(path, key, params = {}, options = {}) {
  const url = `${API}${path}?${new URLSearchParams({ api_key: key, ...params })}`
  for (let tries = 0; ; tries++) {
    const res = await fetch(url, options)
    if (res.ok) return res.json()
    if (res.status === 404) return null
    if (res.status === 429 && tries < 4) {
      await new Promise((ok) => setTimeout(ok, 1000 * (Number(res.headers.get('retry-after')) || tries + 1)))
      continue
    }
    throw new Error(`TMDB ${res.status}`)
  }
}

export async function fetchOffers(type, id, key, options) {
  return toOffers(await tmdb(`/${type}/${id}/watch/providers`, key, {}, options))
}

// 用片名搜尋電影和影集，附上台灣平台
export async function searchTitles(query, key, options) {
  const res = await tmdb('/search/multi', key, { query, language: 'zh-TW', include_adult: 'false' }, options)
  const hits = (res?.results || []).filter((r) => r.media_type === 'movie' || r.media_type === 'tv').slice(0, 8)
  return Promise.all(hits.map(async (r) => ({
    type: r.media_type,
    id: r.id,
    title: r.title || r.name,
    year: (r.release_date || r.first_air_date || '').slice(0, 4),
    poster: r.poster_path || '',
    offers: await fetchOffers(r.media_type, r.id, key, options)
  })))
}
