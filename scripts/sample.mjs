// 還沒連上 Notion 時的示範資料，讓本機先看得到畫面。平台和評分都是隨意填的。
const row = (title, director, year, genres, rating, imdb, dates, category, sub = [], extra = {}) => ({
  id: `${title}|${year}`, title, director, year, genres, rating, imdb, dates, category,
  cast: '', music: '', awards: '', note: '', poster: '', tmdb: null,
  offers: { sub, free: [], rent: [], buy: [], link: '' }, ...extra
})
export const library = [
  row('示範電影一', '導演甲', '2025', ['劇情', '愛情'], 5, 8.4, ['2026-10-30', '2024-02-23'], '電影', ['Netflix', 'CATCHPLAY+'], { note: '這是示範心得。連上 Notion 後，會換成你在頁面裡寫的內容。' }),
  row('示範電影二', '導演乙', '2014', ['驚悚'], 5, 8.1, ['2026-10-18'], '電影', ['Disney+']),
  row('示範電影三', '導演甲', '2026', ['科幻', '恐怖'], 4, 7.5, ['2026-11-06'], '電影', ['HBO Max']),
  row('示範影集四', '導演丙', '2022', ['犯罪'], 4.5, 8.6, ['2025-04-27'], '外文影集', ['Netflix']),
  row('示範韓劇五', '導演丁', '2022', ['劇情'], 4.5, 8.2, ['2023-03-22'], '韓劇', ['KKTV', 'Netflix'])
]
