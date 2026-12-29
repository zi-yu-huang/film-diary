import { pageOf, type Work } from './useSite'

// 打開的作品寫在網址的 ?work=，所以可以分享，上一頁也能關掉。
// 網頁是預先產生的，產生時不知道網址帶了什麼，要等進到瀏覽器才打開
export function useOpenWork<T = Work>(library: T[], idOf = (m: T) => (m as Work).id) {
  const route = useRoute()
  const router = useRouter()
  const path = pageOf(route.path)
  const ready = ref(false)
  let pushed = false
  onMounted(() => { ready.value = true })

  return computed<T | null>({
    get: () => (ready.value && pageOf(route.path) === path && library.find((m) => idOf(m) === route.query.work)) || null,
    set(w) {
      if (w) { pushed = true; router.push({ query: { ...route.query, work: idOf(w) } }); return }
      if (!route.query.work) { pushed = false; return } // 已經是按上一頁關掉的
      // 從這一頁點開的就退回去，不然上一頁會又打開一次；從分享連結進來的只拿掉 work
      if (pushed) { pushed = false; router.back(); return }
      const { work, ...rest } = route.query
      router.replace({ query: rest })
    }
  })
}
