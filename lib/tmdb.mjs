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

// TMDB 的類型編號，換成網站用的名稱（影集有些是合在一起的）
const GENRES = {
  28: ['動作'], 12: ['冒險'], 16: ['動畫'], 35: ['喜劇'], 80: ['犯罪'], 99: ['紀錄片'], 18: ['劇情'], 10751: ['家庭'],
  14: ['奇幻'], 36: ['歷史'], 27: ['恐怖'], 10402: ['歌舞'], 9648: ['懸疑'], 10749: ['愛情'], 878: ['科幻'], 53: ['驚悚'],
  10752: ['戰爭'], 37: ['西部'], 10759: ['動作', '冒險'], 10765: ['科幻', '奇幻'], 10768: ['戰爭']
}

// 劇情大意：沒有台灣版就依序用香港、簡體中文、英文
function overviewOf(res) {
  const by = (lang, region) => (res?.translations?.translations || [])
    .find((t) => t.iso_639_1 === lang && (!region || t.iso_3166_1 === region))?.data?.overview
  return (res?.overview || by('zh', 'HK') || by('zh', 'CN') || by('en') || '').trim()
}

// 待看作品的類型、導演（影集是創作者）、TMDB 評分、劇情大意和平台。評分人數太少的不算
export function toInfo(res) {
  const people = [...(res?.credits?.crew || []).filter((p) => p.job === 'Director'), ...(res?.created_by || [])]
  return {
    genres: [...new Set((res?.genres || []).flatMap((g) => GENRES[g.id] || []))],
    director: [...new Set(people.map((p) => p.name))].slice(0, 3).join('、'),
    score: res?.vote_count >= 50 ? Math.round(res.vote_average * 10) / 10 : 0,
    overview: overviewOf(res),
    offers: toOffers(res?.['watch/providers'])
  }
}

export async function fetchInfo(type, id, key) {
  return toInfo(await tmdb(`/${type}/${id}`, key, { language: 'zh-TW', append_to_response: 'credits,translations,watch/providers' }))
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

// ---- 一次加入多部 ----

// 一行一部片。去掉清單符號（1.、-、•），結尾括號裡的年份拿來挑對版本；重複的只留一行。
// 年份一定要加括號：「銀翼殺手 2049」的 2049 是片名，不是年份
export function parseTitleList(text) {
  const seen = new Set()
  const out = []
  for (const raw of String(text).split(/\r?\n/)) {
    let line = raw.trim().replace(/^(\d+[.、)]|[-*•‧・])\s*/, '').trim()
    let year = ''
    const m = line.match(/^(.+?)\s*[（(]((?:19|20)\d{2})[）)]$/)
    if (m) { line = m[1].trim(); year = m[2] }
    if (!line) continue
    const id = `${line.toLowerCase()}|${year}`
    if (seen.has(id)) continue
    seen.add(id)
    out.push({ query: line, year })
  }
  return out
}

// 搜尋結果整理成候選：只要電影和影集，年份對的排前面，最多 5 個
export function rankHits(res, year = '') {
  const hits = (res?.results || [])
    .filter((r) => r.media_type === 'movie' || r.media_type === 'tv')
    .map((r) => ({
      type: r.media_type,
      id: r.id,
      title: r.title || r.name,
      year: (r.release_date || r.first_air_date || '').slice(0, 4),
      poster: r.poster_path || ''
    }))
  if (year) hits.sort((a, b) => (b.year === year) - (a.year === year))
  return hits.slice(0, 5)
}

export async function findTitle({ query, year }, key, options) {
  return rankHits(await tmdb('/search/multi', key, { query, language: 'zh-TW', include_adult: 'false' }, options), year)
}
