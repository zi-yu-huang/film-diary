import { searchTitles } from '~/lib/tmdb.mjs'
import type { Wish } from './useSite'

// 邊打字邊查 TMDB，附台灣平台。舊的查詢會被取消，不會蓋掉新的結果。
export function useTitleSearch() {
  const key = useRuntimeConfig().public.tmdbKey as string
  const query = ref('')
  const results = ref<Wish[]>([])
  const state = ref<'idle' | 'loading' | 'done' | 'error'>('idle')
  let timer: ReturnType<typeof setTimeout> | undefined
  let running: AbortController | undefined

  watch(query, (value) => {
    clearTimeout(timer)
    running?.abort()
    const q = value.trim()
    if (!q || !key) { results.value = []; state.value = 'idle'; return }
    state.value = 'loading'
    timer = setTimeout(async () => {
      const mine = (running = new AbortController())
      try {
        const found = await searchTitles(q, key, { signal: mine.signal })
        if (mine.signal.aborted) return
        results.value = found as Wish[]
        state.value = 'done'
      } catch {
        if (mine.signal.aborted) return
        results.value = []
        state.value = 'error'
      }
    }, 350)
  })
  onBeforeUnmount(() => { clearTimeout(timer); running?.abort() })

  const message = computed(() => {
    if (!key) return '搜尋還沒開啟：網站少了 TMDB 的公開金鑰。'
    if (state.value === 'loading') return '查詢中…'
    if (state.value === 'error') return '現在查不到資料，等一下再試試。'
    if (state.value === 'done') return results.value.length ? `找到 ${results.value.length} 部` : '找不到，試試原文片名'
    return '輸入片名就會開始查'
  })
  return { query, results, message, enabled: !!key }
}
