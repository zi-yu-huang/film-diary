<script setup lang="ts">
import { TASTES, NEW_TASTES, matching, drawOne } from '~/lib/draw.mjs'
import type { Work, Wish } from '~/composables/useSite'

usePageMeta('今晚看什麼', '選好平台、類型和導演，撕開票根，從看過的高分作品或待看片單裡抽一部。', '/tonight')
const { library } = useLibrary()
const { wish } = useWish()

// 可以從看過的高分作品重溫，也可以從待看片單抽沒看過的
interface Draw { id: string; title: string; year: string; poster: string; director: string; genres: string[]; rating: number; imdb: number; offers?: Work['offers']; category?: string; type?: string; score?: number }
const fresh: Draw[] = wish.map((w) => ({ id: `${w.type}:${w.id}`, type: w.type, title: w.title, year: w.year, poster: w.poster, director: w.director || '', genres: w.genres || [], rating: 0, imdb: 0, score: w.score, offers: w.offers }))
const from = ref<'seen' | 'new'>('seen')
const source = computed<Draw[]>(() => (from.value === 'new' ? fresh : library))
const tastes = computed(() => (from.value === 'new' ? NEW_TASTES : TASTES))
const platforms = platformsIn([...library, ...wish])
const c = reactive({ have: [] as string[], taste: 'mine' as keyof typeof TASTES | keyof typeof NEW_TASTES, kind: '', genre: '', director: '' })
const ticket = ref<Draw | null>(null)
let last = ''

const pool = computed<Draw[]>(() => matching(source.value, c, kindOf))
const without = (change: object): Draw[] => matching(source.value, { ...c, ...change }, kindOf)
const genres = computed(() => {
  const n = new Map<string, number>()
  for (const m of without({ genre: '' })) for (const g of m.genres) n.set(g, (n.get(g) || 0) + 1)
  const found = [...n].sort((a, b) => b[1] - a[1]).map(([g]) => g)
  return c.genre && !found.includes(c.genre) ? [c.genre, ...found] : found
})
const directors = computed(() => [...new Set(without({ director: '' }).map((m) => m.director).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'zh-TW')))

// 條件一改，換一張還沒撕的票
watch(c, () => { ticket.value = null; remember.set('movie-site:platforms', c.have) })
onMounted(() => {
  const saved = remember.get<string[]>('movie-site:platforms', []).filter((p) => platforms.includes(p))
  if (saved.length) c.have = saved
  if (wish.length && remember.get('movie-site:from', 'seen') === 'new') switchTo('new')
})
// 兩邊的類型、導演和評分標準不同，換邊就重設；平台留著
function switchTo(to: 'seen' | 'new') {
  from.value = to
  Object.assign(c, { taste: to === 'new' ? 'any' : 'mine', genre: '', director: '' })
  ticket.value = null
  remember.set('movie-site:from', to)
}
const toggle = (p: string) => { c.have = c.have.includes(p) ? c.have.filter((x) => x !== p) : [...c.have, p] }
function tear() {
  if (ticket.value) { ticket.value = null; return }
  ticket.value = drawOne(pool.value, last)
  last = ticket.value?.id || last
}

const { query, results, message, enabled } = useTitleSearch()
const wished = new Set(wish.map((w) => `${w.type}:${w.id}`))
const onList = (w: Wish) => wished.has(`${w.type}:${w.id}`)
</script>

<template>
  <div class="page">
    <section class="room">
      <div class="wrap stage">
        <SiteHeader />
        <div class="top">
          <h1>抽一張電影票</h1>
          <span class="muted" role="status">{{ pool.length ? `有 ${pool.length} 部可以抽` : '沒有符合的作品，放寬一個條件試試' }}</span>
        </div>

        <div v-if="wish.length" class="tabs from" role="group" aria-label="從哪裡抽">
          <button class="tab" :aria-pressed="from === 'seen'" @click="switchTo('seen')">重溫看過的</button>
          <button class="tab" :aria-pressed="from === 'new'" @click="switchTo('new')">待看片單</button>
        </div>
        <div class="ticket">
          <div class="main" aria-live="polite">
            <div v-if="!ticket" class="closed">
              <p class="ask">今晚看什麼？</p>
              <p class="tip">{{ pool.length ? '選好條件，撕開票根，電影就印在票上。' : '沒有符合的作品，放寬一個條件試試。' }}</p>
            </div>
            <div v-else class="print">
              <div class="art"><PosterImg :path="ticket.poster" :title="ticket.title" :size="500" eager decorative /></div>
              <div class="info">
                <h2>{{ ticket.title }}</h2>
                <p class="meta">{{ join(ticket.year, kindOf(ticket), ticket.genres.join('、')) }}<template v-if="ticket.director"><br>{{ ticket.type === 'tv' ? '創作者' : '導演' }}　{{ ticket.director }}</template></p>
                <div v-if="from === 'new'" class="scores">
                  <div v-if="ticket.score"><div class="mine">{{ ticket.score.toFixed(1) }}</div><small>TMDB</small></div>
                </div>
                <div v-else class="scores">
                  <div><div class="mine" :class="{ none: !ticket.rating }">{{ score(ticket.rating) }}</div><small>我的評分</small></div>
                  <div v-if="ticket.imdb"><div class="imdb">{{ ticket.imdb.toFixed(1) }}</div><small>IMDb</small></div>
                </div>
                <p class="on">在 <strong>{{ streams(ticket.offers).join('、') }}</strong> 看得到</p>
                <a v-if="ticket.offers?.link" class="go" :href="ticket.offers.link" target="_blank" rel="noopener">觀看連結</a>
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
          <label>高分<select v-model="c.taste" class="pick"><option v-for="([name], k) in tastes" :key="k" :value="k">{{ name }}</option></select></label>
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
          <div class="who"><h3>{{ w.title }}</h3><p class="muted">{{ join(w.year, kindOf(w)) }}</p><p v-if="onList(w)" class="mark">也在我的待看片單</p></div>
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
h1 { font-weight: 900; font-size: clamp(52px, 6.2vw, 84px); line-height: 1.1; letter-spacing: -.02em; color: var(--green); }

/* 電影票：兩半各自用遮罩挖出半圓缺口，合起來就是打孔線 */
.from { margin-bottom: 18px; font-size: 17px; }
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
.scores { display: flex; gap: 40px; align-items: flex-end; font-family: var(--serif); }
.scores small { display: block; margin-top: 8px; font: 14px var(--sans); color: var(--muted-on-red); }
.mine { font-size: 78px; line-height: .95; }
.mine.none { font-size: 34px; }
.imdb { font-size: 40px; line-height: 1; }
.on { margin-top: 24px; font-size: 18px; }
.go { align-self: flex-start; display: inline-flex; align-items: center; min-height: 48px; margin-top: 18px; padding: 0 24px; background: #fff; color: var(--red); font-weight: 700; text-decoration: none; }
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
