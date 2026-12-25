import type { LocationQuery } from 'vue-router'
import { pageOf } from './useSite'

// 篩選條件和網址互相同步，重新整理或分享都還在。
// 網頁是預先產生的，產生時不知道網址帶了什麼，要等進到瀏覽器才讀
export function useFilterUrl<T extends object>(f: T, write: (f: T) => Record<string, string>, read: (q: LocationQuery) => T) {
  const route = useRoute()
  const router = useRouter()
  const page = pageOf(route.path)
  const same = (a: object, b: object) => JSON.stringify(a) === JSON.stringify(b)
  let later: ReturnType<typeof setTimeout> | undefined

  function pull() {
    const next = read(route.query)
    if (!same(write(next), write(f))) Object.assign(f, next)
  }
  onMounted(() => {
    pull()
    watch(f, () => {
      clearTimeout(later)
      later = setTimeout(() => {
        later = undefined
        if (pageOf(route.path) !== page) return
        const now = write(f)
        if (same(now, write(read(route.query)))) return
        router.replace({ query: { ...now, ...(route.query.work && { work: route.query.work }) } })
      }, 300)
    })
    // 按上一頁、下一頁，或點選單回到這頁。自己剛改完還沒寫進網址時不要讀回來
    watch(() => route.query, () => { if (pageOf(route.path) === page && !later) pull() })
  })
  onBeforeUnmount(() => clearTimeout(later))
}
