// 每一頁的標題、說明，和貼到 LINE、Facebook 時的預覽
export function usePageMeta(name: string, description: string, path: string) {
  const { siteUrl } = useRuntimeConfig().public
  const title = name ? `${name}｜觀影紀錄` : '觀影紀錄'
  useSeoMeta({
    title, description,
    ogTitle: title, ogDescription: description, ogType: 'website', ogSiteName: '觀影紀錄', ogLocale: 'zh_TW',
    twitterCard: 'summary_large_image',
    // 預覽圖一定要用完整網址
    ...(siteUrl && { ogUrl: siteUrl + path, ogImage: `${siteUrl}/og.png`, ogImageWidth: 1200, ogImageHeight: 630, ogImageAlt: '觀影紀錄' })
  })
}
