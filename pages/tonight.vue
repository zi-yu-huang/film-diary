<script setup lang="ts">
import { TASTES, matching, drawOne, forFriends } from '~/lib/draw.mjs'
import type { Work, Wish } from '~/composables/useSite'

// 這一頁是給朋友用的：從我看過、給高分的作品裡推薦一部
usePageMeta('今晚看什麼', '不知道看什麼？選好平台和類型，抽一部我推薦的電影或影集。', '/tonight')
const { library } = useLibrary()
const { wish } = useWish()
const mine: Work[] = forFriends(library)

const platforms = platformsIn(mine)
const c = reactive({ have: [] as string[], taste: 'mine' as keyof typeof TASTES, kind: '', genre: '', director: '' })

// 朋友按過「看過了」的，只記在對方自己的瀏覽器
const SEEN = 'movie-site:seen'
const seen = ref<string[]>([])
const markSeen = (ids: string[]) => { seen.value = ids; remember.set(SEEN, ids) }

const fits = (change: object = {}): Work[] => matching(mine, { ...c, ...change }, kindOf)
const all = computed(() => fits())
const pool = computed(() => all.value.filter((m) => !seen.value.includes(m.id)))
const skipped = computed(() => all.value.length - pool.value.length)
const status = computed(() => (pool.value.length ? `有 ${pool.value.length} 部可以抽`
  : skipped.value ? '符合的你都看過了，放寬一個條件試試' : '沒有符合的作品，放寬一個條件試試'))
const genres = computed(() => {
  const n = new Map<string, number>()
  for (const m of fits({ genre: '' })) for (const g of m.genres) n.set(g, (n.get(g) || 0) + 1)
  const found = [...n].sort((a, b) => b[1] - a[1]).map(([g]) => g)
  return c.genre && !found.includes(c.genre) ? [c.genre, ...found] : found
})
const directors = computed(() => [...new Set(fits({ director: '' }).map((m) => m.director).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'zh-TW')))

// 抽到的那部寫在網址的 ?ticket=，傳給別人打開就是同一張票
const route = useRoute()
const router = useRouter()
const ready = ref(false)
const ticket = computed<Work | null>(() => (ready.value && mine.find((m) => m.id === route.query.ticket)) || null)
let last = ''
const LONG = 90 // 大意超過這個長度就先收起來
const whole = ref(false)
watch(ticket, () => { whole.value = false })
function show(m: Work | null) {
  shared.value = ''
  last = m?.id || last
  return router.replace({ query: m ? { ticket: m.id } : {} })
}
const next = () => show(drawOne(pool.value, last))
const tear = () => (ticket.value ? show(null) : next())
function skip() {
  if (!ticket.value) return
  markSeen([...new Set([...seen.value, ticket.value.id])])
  next()
}

const shared = ref('')
async function share() {
  const m = ticket.value
  if (!m) return
  const url = `${location.origin}${location.pathname}?ticket=${encodeURIComponent(m.id)}`
  const text = `今晚看「${m.title}」`
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ title: text, text, url }); return } catch (err) { if ((err as Error).name === 'AbortError') return }
  }
  try { await navigator.clipboard.writeText(url); shared.value = '連結複製好了，貼給朋友吧。' } catch { shared.value = '複製不了，請直接複製網址列。' }
}

onMounted(async () => {
  seen.value = remember.get<string[]>(SEEN, [])
  const saved = remember.get<string[]>('movie-site:platforms', []).filter((p) => platforms.includes(p))
  if (saved.length) c.have = saved
  await nextTick()
  ready.value = true
})
// 條件一改，換一張還沒撕的票。剛打開時套用上次的平台不算，不然會蓋掉別人傳來的票
watch(c, () => {
  if (!ready.value) return
  remember.set('movie-site:platforms', c.have)
  if (ticket.value) show(null)
})
const toggle = (p: string) => { c.have = c.have.includes(p) ? c.have.filter((x) => x !== p) : [...c.have, p] }

// 朋友自己查片時，順便告訴他我看過沒有
const rated = new Map(mine.filter((m) => m.tmdb).map((m) => [`${m.tmdb!.type}:${m.tmdb!.id}`, m.rating]))
const said = (w: Wish) => {
  const key = `${w.type}:${w.id}`
  if (rated.has(key)) return rated.get(key) ? `我看過，給 ${score(rated.get(key)!)}` : '我看過'
  return wished.has(key) ? '我也想看，還沒看' : ''
}
const { query, results, message, enabled } = useTitleSearch()
const wished = new Set(wish.map((w) => `${w.type}:${w.id}`))
</script>

<template>
  <div class="page">
    <section class="room">
      <div class="wrap stage">
        <SiteHeader />
        <div class="top">
          <h1>送你一張電影票</h1>
          <div class="muted count">
            <span role="status">{{ status }}</span>
            <button v-if="seen.length" @click="markSeen([])">找回看過的 {{ seen.length }} 部</button>
          </div>
        </div>

        <div class="ticket">
          <div class="main" aria-live="polite">
            <div v-if="!ticket" class="closed">
              <p class="ask">今晚看什麼？</p>
              <p class="tip">{{ pool.length ? '選好條件，撕開票根，我推薦的片就印在票上。' : `${status}。` }}</p>
            </div>
            <div v-else class="print">
              <div class="art"><PosterImg :path="ticket.poster" :title="ticket.title" :size="500" eager decorative /></div>
              <div class="info">
                <h2>{{ ticket.title }}</h2>
                <p class="meta">{{ join(ticket.year, kindOf(ticket), ticket.genres.join('、')) }}<template v-if="ticket.director"><br>導演　{{ ticket.director }}</template></p>
                <p v-if="ticket.pitch" class="pitch">「{{ ticket.pitch }}」</p>
                <div v-if="ticket.overview" class="plot">
                  <p :class="{ cut: !whole && ticket.overview.length > LONG }">{{ ticket.overview }}</p>
                  <button v-if="ticket.overview.length > LONG" :aria-expanded="whole" @click="whole = !whole">{{ whole ? '收起' : '看完整大意，可能有劇透' }}</button>
                </div>
                <div class="scores">
                  <div><div class="mine" :class="{ none: !ticket.rating }">{{ score(ticket.rating) }}</div><small>我的評分</small></div>
                  <div v-if="ticket.imdb"><div class="imdb">{{ ticket.imdb.toFixed(1) }}</div><small>IMDb</small></div>
                </div>
                <p v-if="streams(ticket.offers).length" class="on">在 <strong>{{ streams(ticket.offers).join('、') }}</strong> 看得到</p>
                <div class="acts">
                  <a v-if="ticket.offers?.link" class="go" :href="ticket.offers.link" target="_blank" rel="noopener">觀看連結</a>
                  <button class="line" @click="share">傳給朋友</button>
                  <button class="line" @click="skip">這部看過了</button>
                </div>
                <p v-if="shared" class="said" role="status">{{ shared }}</p>
              </div>
            </div>
          </div>
          <div class="stub" :class="{ torn: ticket }">
            <span class="name" aria-hidden="true">觀影紀錄</span>
            <span class="state">{{ ticket ? '已入場' : '入場券' }}</span>
            <button :disabled="!ticket && !pool.length" @click="tear">{{ ticket ? '換一張票' : '撕開票根' }}</button>
          </div>
        </div>

        <div class="filters">
          <div class="have" role="group" aria-labelledby="have">
            <div id="have">你有哪些平台</div>
            <div class="tabs"><button v-for="p in platforms" :key="p" class="tab" :aria-pressed="c.have.includes(p)" @click="toggle(p)">{{ p }}</button></div>
          </div>
          <label>評分<select v-model="c.taste" class="pick"><option v-for="([name], k) in TASTES" :key="k" :value="k">{{ name }}</option></select></label>
          <label>電影還是影集<select v-model="c.kind" class="pick"><option value="">都可以</option><option>電影</option><option>影集</option></select></label>
          <label>類型<select v-model="c.genre" class="pick"><option value="">都可以</option><option v-for="g in genres" :key="g">{{ g }}</option></select></label>
          <label>導演<input v-model="c.director" class="pick" type="search" list="directors" placeholder="不限"><datalist id="directors"><option v-for="d in directors" :key="d" :value="d" /></datalist></label>
        </div>
      </div>
      <div class="skirting" aria-hidden="true" />
    </section>

    <main class="wrap find">
      <h2>已經有想看的片？</h2>
      <label for="q" class="muted">電影或影集的片名，中文或原文都可以</label>
      <div class="search"><SearchIcon /><input id="q" v-model="query" type="search" autocomplete="off" :disabled="!enabled"></div>
      <p class="muted msg" role="status">{{ message }}</p>
      <div v-if="results.length" class="found">
        <article v-for="w in results" :key="`${w.type}:${w.id}`">
          <div class="frame"><PosterImg :path="w.poster" :title="w.title" framed decorative /></div>
          <div class="who"><h3>{{ w.title }}</h3><p class="muted">{{ join(w.year, kindOf(w)) }}</p><p v-if="said(w)" class="mark">{{ said(w) }}</p></div>
          <div class="where"><OfferList :offers="w.offers" /><p v-if="w.offers.link" style="margin-top: 14px"><a :href="w.offers.link" target="_blank" rel="noopener">觀看連結</a></p></div>
        </article>
      </div>
    </main>
    <SiteFooter platforms />
  </div>
</template>

<style scoped>
.page { background: #fff; }
.room { background: radial-gradient(ellipse 34% 56% at 50% 60%, rgba(255, 255, 255, .95), transparent), linear-gradient(#d6dadb, #e2e5e6 60%, #d3d7d8); }
.stage { padding-bottom: 64px; container-type: inline-size; }
.top { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 10px 40px; padding: 26px 0 30px; }
.count { display: flex; flex-wrap: wrap; gap: 0 16px; align-items: center; }
.count button { min-height: 44px; text-decoration: underline; text-underline-offset: 6px; }
h1 { font-weight: 900; font-size: clamp(44px, 6.2vw, 84px); line-height: 1.1; letter-spacing: -.02em; color: var(--green); }

/* 電影票：兩半各自用遮罩挖出半圓缺口，合起來就是打孔線 */
.ticket { display: flex; color: #fff; filter: drop-shadow(0 22px 24px rgba(30, 32, 36, .36)); }
.main { --hole: radial-gradient(circle 15px at 100% 0, transparent 98%, #000) top / 100% 51% no-repeat, radial-gradient(circle 15px at 100% 100%, transparent 98%, #000) bottom / 100% 51% no-repeat; flex: 1 1 0; min-width: 0; background: repeating-radial-gradient(circle at 78% 50%, rgba(232, 201, 184, .16) 0 1px, transparent 1px 20px) var(--red); -webkit-mask: var(--hole); mask: var(--hole); }
.stub { --hole: radial-gradient(circle 15px at 0 0, transparent 98%, #000) top / 100% 51% no-repeat, radial-gradient(circle 15px at 0 100%, transparent 98%, #000) bottom / 100% 51% no-repeat; flex: 0 0 260px; display: flex; flex-direction: column; align-items: center; justify-content: space-between; gap: 20px; padding: 40px 18px; text-align: center; background: var(--red); border-left: 3px dashed rgba(247, 233, 221, .65); transform-origin: 0 100%; transition: transform .55s cubic-bezier(.3, .7, .3, 1); -webkit-mask: var(--hole); mask: var(--hole); }
.stub.torn { transform: translateX(10px) rotate(2.6deg); }
.closed { min-height: 430px; display: flex; flex-direction: column; justify-content: center; padding: 40px clamp(26px, 5vw, 72px); }
.ask { font: 900 clamp(46px, 7.4vw, 104px)/1.2 var(--serif); }
.tip { margin-top: 14px; font-size: 17px; color: var(--muted-on-red); }
.print { display: flex; align-items: stretch; min-height: 450px; }
.art { flex: 0 1 300px; min-width: 200px; overflow: hidden; background: #6f1623; }
.art :deep(.poster) { height: 100%; }
.art :deep(img), .art :deep(.blank) { height: 100%; }
.info { flex: 1 1 300px; min-width: 0; padding: 34px clamp(24px, 4vw, 52px); display: flex; flex-direction: column; justify-content: center; }
.info h2 { font-size: clamp(34px, 4.2vw, 58px); line-height: 1.2; font-weight: 900; }
.meta { margin: 8px 0 22px; color: var(--muted-on-red); }
.pitch { margin-bottom: 14px; font: 700 21px/1.6 var(--serif); }
.plot { margin-bottom: 22px; }
.plot .cut { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; overflow: hidden; }
.plot button { min-height: 40px; font-size: 14px; color: var(--muted-on-red); text-decoration: underline; text-underline-offset: 5px; }
.scores { display: flex; gap: 40px; align-items: flex-end; font-family: var(--serif); }
.scores small { display: block; margin-top: 8px; font: 14px var(--sans); color: var(--muted-on-red); }
.mine { font-size: 78px; line-height: .95; }
.mine.none { font-size: 34px; }
.imdb { font-size: 40px; line-height: 1; }
.on { margin-top: 24px; font-size: 18px; }
.acts { display: flex; flex-wrap: wrap; gap: 10px 12px; margin-top: 18px; }
.line { min-height: 48px; padding: 0 20px; border: 1px solid rgba(247, 233, 221, .65); }
.said { margin-top: 12px; color: var(--muted-on-red); }
.go { display: inline-flex; align-items: center; min-height: 48px; padding: 0 24px; background: #fff; color: var(--red); font-weight: 700; text-decoration: none; }
.name { font: 400 20px/1.5 var(--serif); color: var(--muted-on-red); }
.state { font: 900 40px/1.25 var(--serif); }
.stub button { min-height: 54px; padding: 0 30px; background: #fff; color: var(--red); font-weight: 700; font-size: 17px; }
.ticket :focus-visible { outline-color: #fff; }

.filters { display: flex; flex-wrap: wrap; gap: 22px 40px; align-items: flex-end; margin-top: 44px; color: var(--muted); font-size: 14px; }
.have { flex: 1 1 440px; min-width: 0; }
.have .tabs { gap: 0 24px; font-size: 15px; }
.have [aria-pressed='true'] { color: var(--ink); }
.filters label { flex: 1 1 120px; min-width: 0; }
.filters .pick { display: block; width: 100%; padding: 0 2px; font-size: 15px; color: var(--ink); }
.filters .pick::placeholder { color: #56635f; }

.find { padding-top: 72px; padding-bottom: 80px; }
.find > h2 { font-size: 38px; line-height: 1.3; font-weight: 700; }
.find > label { display: block; margin: 8px 0 14px; }
.find .search input { min-height: 66px; background: var(--paper); font-size: 22px; }
.msg { margin-top: 14px; }
.found { display: grid; gap: 60px; margin-top: 44px; }
article { display: flex; flex-wrap: wrap; gap: 24px 56px; align-items: flex-start; }
.frame { flex: 0 1 190px; min-width: 130px; }
.who { flex: 1 1 240px; padding-top: 6px; }
h3 { font-size: 34px; line-height: 1.3; font-weight: 900; }
.who p { margin-top: 4px; }
.who .mark { margin-top: 14px; color: var(--red); font-weight: 700; font-size: 14px; }
.where { flex: 2 1 400px; padding-top: 14px; }
.where :deep(.offers) { font-size: 20px; grid-template-columns: 56px 1fr; }

@container (max-width: 712px) {
  .ticket { flex-direction: column; }
  .main { --hole: radial-gradient(circle 15px at 0 100%, transparent 98%, #000) left / 51% 100% no-repeat, radial-gradient(circle 15px at 100% 100%, transparent 98%, #000) right / 51% 100% no-repeat; flex: none; }
  .stub { --hole: radial-gradient(circle 15px at 0 0, transparent 98%, #000) left / 51% 100% no-repeat, radial-gradient(circle 15px at 100% 0, transparent 98%, #000) right / 51% 100% no-repeat; flex: none; padding: 26px 18px; border-left: 0; border-top: 3px dashed rgba(247, 233, 221, .65); }
  .stub.torn { transform: translateY(10px) rotate(-2deg); }
  .print { flex-direction: column; }
  .art { flex: none; aspect-ratio: 1; }
  .info { flex: none; }
}
@media (prefers-reduced-motion: reduce) { .stub { transition: none; } }
</style>
