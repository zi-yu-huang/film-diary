// 把 Notion 的原始資料整理成網站要的樣子。這裡都是純函式，方便測試。
const TV_KINDS = ['外文影集', '日劇', '台劇', '韓劇', '影集']
export const isTv = (category) => TV_KINDS.includes(category)

export function text(prop) {
  if (!prop) return ''
  const join = (a) => (a || []).map((t) => t.plain_text).join('').trim()
  switch (prop.type) {
    case 'title': return join(prop.title)
    case 'rich_text': return join(prop.rich_text)
    case 'select': return prop.select?.name || ''
    case 'status': return prop.status?.name || ''
    case 'multi_select': return (prop.multi_select || []).map((s) => s.name).join('、')
    case 'date': return prop.date?.start || ''
    case 'number': return prop.number != null ? String(prop.number) : ''
    case 'url': return prop.url || ''
    default: return ''
  }
}

export const number = (prop) => Number(text(prop)) || 0

// 人名欄位裡混進來的清單符號、多餘空白，和結尾的「主演」「等」。Notion 裡的原文不會動
export const tidyNames = (s) => s.split('、')
  .map((n) => n.trim().replace(/^[•‧·*-]\s*/, '').replace(/(主演|等)$/, '').trim())
  .filter(Boolean).join('、')

// 欄位名稱照你 Notion「觀影紀錄」資料表。改了欄位名稱，改這裡就好。
export function fromNotion(page) {
  const p = page.properties
  return {
    pageId: page.id,
    edited: page.last_edited_time,
    title: text(p['片名']),
    director: tidyNames(text(p['導演'])),
    date: text(p['觀看時間']).slice(0, 10),
    year: text(p['年份']),
    rating: number(p['評分']),
    category: text(p['分類']),
    genres: text(p['類型']).split('、').filter(Boolean),
    imdb: number(p['IMDb']),
    cast: tidyNames([text(p['男主角']), text(p['女主角'])].filter(Boolean).join('、')),
    music: tidyNames(text(p['配樂'])),
    awards: text(p['獲獎 / 重要提名'] || p['獲獎/重要提名'])
  }
}

// 片名結尾的「(1)」是刻意記的重看次數，每次評分可能不同，所以各自算一部，不合併。
// 重看的作品合併成一部：片名、電影或影集相同，而且年份相同（或其中一筆沒填年份）。
// 內容以最近看的那次為準，空的欄位用舊的補。
export function mergeRewatches(rows) {
  const sorted = [...rows].filter((r) => r.title).sort((a, b) => b.date.localeCompare(a.date))
  const out = []
  for (const row of sorted) {
    const same = out.find((m) => m.title === row.title && isTv(m.category) === isTv(row.category)
      && (!m.year || !row.year || m.year === row.year))
    if (!same) {
      out.push({ ...row, dates: row.date ? [row.date] : [], pages: [{ id: row.pageId, edited: row.edited }] })
      continue
    }
    if (row.date && !same.dates.includes(row.date)) same.dates.push(row.date)
    same.pages.push({ id: row.pageId, edited: row.edited })
    for (const k of Object.keys(row)) {
      const empty = Array.isArray(same[k]) ? !same[k].length : !same[k]
      if (empty) same[k] = row[k]
    }
  }
  return out
}

// 中文片名在 TMDB 的寫法常有出入，由精確到寬鬆列出候選
export function candidates(title) {
  // 結尾的「(1)」是重看次數，不是片名的一部分，查 TMDB 前先拿掉
  const list = [title.replace(/\s*[（(]\d{1,2}[）)]$/, '') || title]
  const bare = title.replace(/[（(][^）)]*[）)]/g, '').trim()
  if (bare) list.push(bare)
  for (const t of [...list]) list.push(t.replace(/祕/g, '秘').replace(/臺/g, '台'))
  return [...new Set(list)]
}

// 從 TMDB 搜尋結果挑年份對得上的第一筆；都對不上就不採用，寧可沒海報也不要配錯。
// 電影前後差一年以內都算（各地上映時間不同）。影集記的可能是後面某一季的年份，所以首播比較早也可以。
// 動畫只跟動畫比，才不會配到同名的真人版（TMDB 的動畫類型編號是 16）。
export const isAnime = (m) => m.category === '動漫' || m.genres.includes('動畫')
export function pickHit(results, year, type, anime = false) {
  const want = parseInt(year)
  return (results || []).find((r) => {
    if (anime && !r.genre_ids?.includes(16)) return false
    if (!want) return true
    const got = parseInt(r.release_date || r.first_air_date)
    if (!got) return false
    return type === 'tv' ? got <= want + 1 : Math.abs(got - want) <= 1
  }) || null
}

// 看過的作品裡找同一部。先比 TMDB 編號；
// 片名搜尋偶爾會比對到別的版本，所以片名相同、年份差一年以內也算同一部。
const near = (a, b) => !a || !b || Math.abs(parseInt(a) - parseInt(b)) <= 1
// 「動漫」有影集也有電影：比對到 TMDB 的照它的種類，沒比對到的兩種都算
const sameKind = (m, w) => (m.category === '動漫' ? !m.tmdb || m.tmdb.type === w.type : isTv(m.category) === (w.type === 'tv'))
export function watchedAs(w, library) {
  return library.find((m) => m.tmdb && m.tmdb.type === w.type && m.tmdb.id === w.id)
    || library.find((m) => m.title === w.title && sameKind(m, w) && near(m.year, w.year)) || null
}

// 看過的作品不再出現在待看片單
export const unwatched = (wish, library) => wish.filter((w) => !watchedAs(w, library))

// Notion 頁面內文 → 純文字心得
// 心得裡「推薦：」開頭的那一行是給朋友看的一句話，直接顯示；其他的照樣先模糊
export function splitPitch(text) {
  const line = /^推薦[：:][ \t　]*(\S.*)$/m
  const pitch = text.match(line)?.[1].trim() || ''
  return { pitch, note: pitch ? text.replace(line, '').replace(/\n{3,}/g, '\n\n').trim() : text }
}

export function blocksToText(blocks) {
  return blocks.map((b) => (b[b.type]?.rich_text || []).map((t) => t.plain_text).join('')).join('\n').replace(/\n{3,}/g, '\n\n').trim()
}
