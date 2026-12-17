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

// 欄位名稱照你 Notion「觀影紀錄」資料表。改了欄位名稱，改這裡就好。
export function fromNotion(page) {
  const p = page.properties
  return {
    pageId: page.id,
    edited: page.last_edited_time,
    title: text(p['片名']),
    director: text(p['導演']),
    date: text(p['觀看時間']).slice(0, 10),
    year: text(p['年份']),
    rating: number(p['評分']),
    category: text(p['分類']),
    genres: text(p['類型']).split('、').filter(Boolean),
    imdb: number(p['IMDb']),
    cast: [text(p['男主角']), text(p['女主角'])].filter(Boolean).join('、'),
    music: text(p['配樂']),
    awards: text(p['獲獎 / 重要提名'] || p['獲獎/重要提名'])
  }
}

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
  const list = [title]
  const bare = title.replace(/[（(][^）)]*[）)]/g, '').trim()
  if (bare) list.push(bare)
  for (const t of [...list]) list.push(t.replace(/祕/g, '秘').replace(/臺/g, '台'))
  return [...new Set(list)]
}

// 看過的作品不再出現在待看片單。先比 TMDB 編號；
// 片名搜尋偶爾會比對到別的版本，所以片名相同、年份差一年以內也算同一部。
export function unwatched(wish, library) {
  const ids = new Set(library.filter((m) => m.tmdb).map((m) => `${m.tmdb.type}:${m.tmdb.id}`))
  const near = (a, b) => !a || !b || Math.abs(parseInt(a) - parseInt(b)) <= 1
  return wish.filter((w) => !ids.has(`${w.type}:${w.id}`)
    && !library.some((m) => m.title === w.title && isTv(m.category) === (w.type === 'tv') && near(m.year, w.year)))
}

// Notion 頁面內文 → 純文字心得
export function blocksToText(blocks) {
  return blocks.map((b) => (b[b.type]?.rich_text || []).map((t) => t.plain_text).join('')).join('\n').replace(/\n{3,}/g, '\n\n').trim()
}
