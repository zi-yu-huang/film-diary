// 靜態網站：資料在產生網站之前就由 scripts/sync.mjs 抓好，這裡不會碰到 Notion。
export default defineNuxtConfig({
  compatibilityDate: '2025-01-01',
  css: ['~/assets/css/main.css'],
  app: {
    // GitHub Pages 的專案網址會多一層 /儲存庫名稱/，部署時由 workflow 填入
    baseURL: process.env.NUXT_APP_BASE_URL || '/',
    head: {
      htmlAttrs: { lang: 'zh-Hant-TW' },
      title: '觀影紀錄',
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { name: 'description', content: '我看過的電影與影集，還有待看片單。' }
      ],
      link: [
        { rel: 'icon', type: 'image/svg+xml', href: `${process.env.NUXT_APP_BASE_URL || '/'}favicon.svg` },
        { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
        { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' },
        { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@400;500;700&family=Noto+Serif+TC:wght@500;700;900&display=swap' }
      ]
    }
  },
  runtimeConfig: {
    // public 底下的值，任何人打開網站都看得到。NOTION_TOKEN 絕對不要放進來。
    public: {
      tmdbKey: process.env.NUXT_PUBLIC_TMDB_KEY || '',
      repo: process.env.NUXT_PUBLIC_REPO || '',
      branch: process.env.NUXT_PUBLIC_BRANCH || 'main'
    }
  },
  nitro: { prerender: { routes: ['/', '/wish', '/tonight', '/admin'] } }
})
