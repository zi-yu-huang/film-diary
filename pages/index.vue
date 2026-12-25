<script setup lang="ts">
import { yearOf, search, toQuery, fromQuery } from '~/lib/shelf.mjs'

const { library, sample } = useLibrary()
usePageMeta('', `我看過的 ${library.length} 部電影與影集，每部都有評分。`, '/')
const all = [...library].sort((a, b) => (b.dates[0] || '').localeCompare(a.dates[0] || ''))
const open = useOpenWork(all)

// 開場：最近一部滿分掛大的，旁邊是最近看的兩部
const hero = all.find((m) => m.rating === 5) || all[0]
const beside = all.filter((m) => m !== hero).slice(0, 2)

// 私藏的滿分
const five = all.filter((m) => m.rating === 5)
const turn = ref(0)
const shown = computed(() => Array.from({ length: Math.min(6, five.length) }, (_, i) => five[(turn.value * 6 + i) % five.length]))

// 歷年觀賞
const STEP = 40
const years = [...new Set(all.map(yearOf).filter(Boolean))].sort()
const counts = Object.fromEntries(years.map((y) => [y, all.filter((m) => yearOf(m) === y).length]))
const most = Math.max(1, ...Object.values(counts))
const categories = ['全部', ...new Set(all.map((m) => m.category))]
const genres = [...new Set(all.flatMap((m) => m.genres))].sort((a, b) => a.localeCompare(b, 'zh-TW'))
const ratings = [...new Set(all.map((m) => m.rating).filter(Boolean))].sort((a, b) => b - a)

const latest = years.at(-1) || ''
const notes = all.filter((m) => m.note).length
const f = reactive({ year: latest, category: '全部', genre: '', rating: '', noted: false, sort: 'date', query: '' })
const limit = ref(STEP)
const view = ref<'wall' | 'rows'>('wall')
watch(f, () => { limit.value = STEP })

const list = computed(() => {
  const hit = search(all, f)
  return f.sort === 'score' ? hit.sort((a, b) => b.rating - a.rating) : hit
})
// 這一年沒有，但別年有
const elsewhere = computed(() => (f.year && !list.value.length ? search(all, f, '').length : 0))

// 開始搜尋就改找全部年份，清空後回到原本那一年。搜尋中還是可以再點年份縮小範圍
let before = ''
const query = computed({
  get: () => f.query,
  set(v: string) {
    if (v.trim() && !f.query.trim()) { before = f.year; f.year = '' }
    else if (!v.trim() && f.query.trim() && !f.year) f.year = before
    f.query = v
  }
})

// 篩選條件寫進網址，重新整理或分享都還在
const route = useRoute()
const router = useRouter()
const home = pageOf(route.path)
const options = { years, categories, genres, ratings }
const same = (a: object, b: object) => JSON.stringify(a) === JSON.stringify(b)
let later: ReturnType<typeof setTimeout> | undefined
function readUrl() {
  const next = fromQuery(route.query, options)
  if (!same(toQuery(next, latest), toQuery(f, latest))) Object.assign(f, next)
}
onMounted(() => {
  readUrl()
  watch(f, () => {
    clearTimeout(later)
    later = setTimeout(() => {
      later = undefined
      if (pageOf(route.path) !== home) return
      const now = toQuery(f, latest)
      if (same(now, toQuery(fromQuery(route.query, options), latest))) return
      router.replace({ query: { ...now, ...(route.query.work && { work: route.query.work }) } })
    }, 300)
  })
  // 按上一頁、下一頁，或點選單回到首頁。自己剛改完還沒寫進網址時不要讀回來
  watch(() => route.query, () => { if (pageOf(route.path) === home && !later) readUrl() })
})
onBeforeUnmount(() => clearTimeout(later))
const left = computed(() => Math.max(0, list.value.length - limit.value))

const shelf = ref<HTMLElement>()
const bars = ref<HTMLElement>()
// 手機上長條圖放不下，捲到最右邊（最近的年份）
onMounted(() => { if (bars.value) bars.value.scrollLeft = bars.value.scrollWidth })
function showFive() {
  Object.assign(f, { year: '', category: '全部', genre: '', rating: '5', noted: false, query: '' })
  shelf.value?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
}
</script>

<template>
  <div>
    <section class="room gallery">
      <div class="wrap">
        <SiteHeader home />
        <h1>觀影紀錄</h1>
        <div v-if="hero" class="hang">
          <button class="big" :aria-label="`看「${hero.title}」的資料`" @click="open = hero"><PosterImg :path="hero.poster" :title="hero.title" :size="780" framed eager /></button>
          <div class="label">
            <p class="muted">{{ dots(hero.dates[0]) }}</p>
            <h2>{{ hero.title }}</h2>
            <p class="by">{{ join(hero.director, hero.year) }}<br>{{ hero.genres.join('、') }}</p>
            <div class="score huge">{{ score(hero.rating) }}</div>
            <p class="sum">共 {{ all.length }} 部作品，<br>平均 {{ average(all) }} 分。</p>
            <p v-if="sample" class="muted">現在是示範資料，連上 Notion 後會換成你的紀錄。</p>
          </div>
          <div class="beside">
            <figure v-for="m in beside" :key="m.id">
              <button :aria-label="`看「${m.title}」的資料`" @click="open = m"><PosterImg :path="m.poster" :title="m.title" :size="500" framed eager /></button>
              <figcaption><strong>{{ m.title }}</strong><span class="score small">{{ score(m.rating) }}</span>　{{ dots(m.dates[0]) }}</figcaption>
            </figure>
          </div>
        </div>
      </div>
      <div class="skirting" aria-hidden="true" />
    </section>

    <section v-if="five.length" class="five">
      <div class="wrap">
        <div class="bar">
          <h2>私藏的滿分</h2><span class="count">共 {{ five.length }} 部</span>
          <button v-if="five.length > 6" class="ghost" @click="turn++">換一批</button>
          <button class="ghost solid" @click="showFive">看全部滿分</button>
        </div>
        <div class="grid">
          <button v-for="m in shown" :key="m.id" @click="open = m">
            <PosterImg :path="m.poster" :title="m.title" :size="500" sizes="(max-width: 480px) 44vw, 200px" decorative />
            <strong>{{ m.title }}</strong><span>{{ dots(m.dates[0]) }}</span>
          </button>
        </div>
      </div>
    </section>

    <main ref="shelf" class="wrap shelf">
      <div class="years">
        <div class="intro">
          <h2>歷年觀賞</h2>
          <p class="muted wide">點年份，看那一年的作品。<br>長條越高，那年看得越多。</p>
          <button class="all" :aria-pressed="!f.year" @click="f.year = ''">全部年份，{{ all.length }} 部</button>
        </div>
        <div ref="bars" class="bars" role="group" aria-label="年份">
          <button v-for="y in years" :key="y" :aria-pressed="f.year === y" :aria-label="`${y} 年，${counts[y]} 部`" @click="f.year = f.year === y ? '' : y">
            <span class="n">{{ counts[y] }}</span>
            <span class="stick" :style="{ height: `${Math.max(3, Math.round(counts[y] / most * 96))}px` }" />
            <span class="y">{{ y }}</span>
          </button>
        </div>
      </div>

      <div class="filters">
        <div class="tabs" role="group" aria-label="分類">
          <button v-for="c in categories" :key="c" class="tab" :aria-pressed="f.category === c" @click="f.category = c">{{ c }}</button>
        </div>
        <div class="selects">
          <label>類型 <select v-model="f.genre" class="pick"><option value="">全部</option><option v-for="g in genres" :key="g">{{ g }}</option></select></label>
          <label>評分 <select v-model="f.rating" class="pick"><option value="">全部</option><option v-for="r in ratings" :key="r" :value="String(r)">{{ r.toFixed(1) }}</option></select></label>
          <button v-if="notes" class="tab" :aria-pressed="f.noted" @click="f.noted = !f.noted">有心得 {{ notes }}</button>
          <label>排列 <select v-model="f.sort" class="pick"><option value="date">最近看的</option><option value="score">評分高到低</option></select></label>
        </div>
      </div>

      <div class="head">
        <h3>{{ f.year || '全部年份' }}</h3>
        <span class="muted total" role="status">{{ list.length }} 部，平均 {{ average(list) }} 分</span>
        <div class="tools">
          <span class="find"><SearchIcon :size="18" /><input v-model="query" type="search" aria-label="在看過的作品裡搜尋" placeholder="片名或人名"></span>
          <span class="switch" role="group" aria-label="顯示方式">
            <button :aria-pressed="view === 'wall'" @click="view = 'wall'">海報</button><button :aria-pressed="view === 'rows'" @click="view = 'rows'">清單</button>
          </span>
        </div>
      </div>

      <div v-if="view === 'wall'" class="wall">
        <button v-for="m in list.slice(0, limit)" :key="m.id" :title="m.title" @click="open = m">
          <PosterImg :path="m.poster" :title="m.title" sizes="(max-width: 480px) 40vw, 130px" decorative />
          <span v-if="m.note" class="noted">心得</span>
          <span class="cap"><strong>{{ m.title }}</strong><span class="score">{{ score(m.rating) }}</span></span>
        </button>
      </div>
      <div v-else class="rows">
        <button v-for="m in list.slice(0, limit)" :key="m.id" @click="open = m">
          <span class="thumb"><PosterImg :path="m.poster" :title="m.title" :size="154" sizes="40px" decorative /></span>
          <span class="what"><strong>{{ m.title }}</strong><small>{{ join(m.director, m.year, m.note && '有心得') }}</small></span>
          <small>{{ dots(m.dates[0]) }}</small><span class="score">{{ score(m.rating) }}</span>
        </button>
      </div>
      <p v-if="elsewhere" class="muted">{{ f.year }} 年沒有符合的作品，其他年份有 {{ elsewhere }} 部。<button class="all" @click="f.year = ''">看全部年份</button></p>
      <p v-else-if="!list.length" class="muted">沒有符合的作品，換個條件看看。</p>
      <div v-if="left" class="more"><button class="btn-line" @click="limit += STEP">再看 {{ Math.min(STEP, left) }} 部，還有 {{ left }} 部</button></div>
    </main>

    <SiteFooter />
    <WorkDialog v-model="open" />
  </div>
</template>

<style scoped>
.gallery { background: radial-gradient(ellipse 26% 50% at 24% 62%, rgba(255, 255, 255, .95), transparent), radial-gradient(ellipse 30% 50% at 80% 60%, rgba(255, 255, 255, .9), transparent), linear-gradient(#d6dadb, #e2e5e6 60%, #d3d7d8); }
.gallery > .wrap { padding-bottom: 64px; container-type: inline-size; }
/* 四個字、每字寬 1em 減字距 .02em，共 3.92em：字級 = 內容寬 ÷ 3.92，標題剛好撐滿 */
h1 { font-weight: 900; font-size: calc(100cqw / 3.92); line-height: 1.08; letter-spacing: -.02em; white-space: nowrap; color: var(--green); }
.hang { display: flex; flex-wrap: wrap; gap: 40px 52px; align-items: flex-start; }
.big { flex: 0 1 min(350px, 70vw); margin: clamp(-56px, calc(18px - 5.5vw), 0px) 0 0 clamp(0px, 3vw, 40px); position: relative; }
.label { flex: 1 1 250px; padding-top: 34px; min-width: 0; }
.label h2 { margin-top: 4px; font-size: clamp(36px, 4vw, 50px); line-height: 1.2; font-weight: 900; }
.by { margin: 8px 0 22px; }
.huge { font-size: 104px; font-weight: 500; line-height: .95; }
.sum { margin-top: 30px; font: 400 19px/1.75 var(--serif); }
.beside { flex: 1 1 400px; display: flex; gap: 32px; padding-top: 34px; min-width: 0; }
figure { width: 54%; }
figure + figure { width: 40%; margin-top: 52px; }
figure button { width: 100%; }
figcaption { margin-top: 22px; font-size: 14px; line-height: 1.55; }
figcaption strong { display: block; font: 700 18px/1.55 var(--serif); }
.small { font: 700 14px var(--sans); }

.five { background: var(--green); color: #fff; }
.five > .wrap { padding-top: 64px; padding-bottom: 72px; }
.bar { display: flex; flex-wrap: wrap; align-items: baseline; gap: 8px 20px; margin-bottom: 32px; }
.bar h2, .intro h2 { font-size: 48px; line-height: 1.2; font-weight: 700; }
.count { color: var(--muted-on-green); margin-right: auto; }
.ghost { min-height: 44px; padding: 0 20px; border: 1px solid var(--muted-on-green); }
.solid { border-color: #fff; background: #fff; color: var(--green); font-weight: 700; }
.five :focus-visible { outline-color: #fff; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(44%, 176px), 1fr)); gap: 32px 28px; }
.grid button { text-align: left; align-self: start; min-width: 0; }
.grid .poster { box-shadow: 0 24px 40px -16px rgba(0, 0, 0, .7); }
.grid strong { display: block; margin-top: 14px; font: 700 17px/1.4 var(--serif); }
.grid button > span:last-child { font-size: 13px; color: var(--muted-on-green); }

.shelf { padding-top: 72px; padding-bottom: 72px; }
.years { display: flex; flex-wrap: wrap; gap: 20px 56px; align-items: flex-end; }
.intro { flex: 1 1 220px; }
.intro p { margin-top: 10px; }
.all { margin-top: 14px; min-height: 44px; text-decoration: underline; text-underline-offset: 6px; }
.all[aria-pressed='true'] { color: var(--red); font-weight: 700; }
.bars { flex: 4 1 600px; min-width: 0; display: flex; align-items: flex-end; }
.bars button { flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; align-items: center; }
.n { font: 700 15px var(--serif); color: var(--muted); }
.stick { width: min(30px, 56%); margin-top: 8px; background: #b9c4c1; }
.y { align-self: stretch; padding-top: 10px; border-top: 1px solid var(--ink); font-size: 14px; }
.bars [aria-pressed='true'] .n, .bars [aria-pressed='true'] .y { color: var(--red); font-weight: 700; }
.bars [aria-pressed='true'] .stick { background: var(--red); }
.filters { display: flex; flex-wrap: wrap; gap: 6px 26px; align-items: center; justify-content: space-between; margin-top: 44px; border-top: 1px solid var(--ink); padding: 14px 0; }
.selects { display: flex; flex-wrap: wrap; gap: 6px 24px; align-items: center; }
.head { display: flex; flex-wrap: wrap; gap: 12px 20px; align-items: center; margin: 20px 0 30px; }
.head h3 { font-size: 56px; line-height: 1; font-weight: 500; }
.total { margin-right: auto; }
.tools { display: flex; gap: 20px; align-items: center; max-width: 100%; }
.find { position: relative; display: inline-flex; align-items: center; flex: 0 1 240px; min-width: 0; }
.find svg { position: absolute; left: 14px; pointer-events: none; color: var(--muted); }
.find input { width: 100%; min-height: 44px; padding: 0 14px 0 42px; border: 0; background: #fff; }
.switch { display: inline-flex; flex: none; background: #fff; }
.switch button { min-height: 44px; padding: 0 18px; }
.switch [aria-pressed='true'] { background: var(--green); color: #fff; font-weight: 700; }
.wall { display: grid; grid-template-columns: repeat(auto-fill, minmax(102px, 1fr)); gap: 26px 18px; }
.noted { position: absolute; top: 0; right: 0; padding: 1px 7px; background: var(--red); color: #fff; font-size: 12px; font-weight: 700; }
.wall button { position: relative; text-align: left; min-width: 0; align-self: start; }
.wall .poster { box-shadow: 0 10px 16px -8px rgba(18, 32, 29, .55), 0 0 0 1px rgba(18, 32, 29, .14); }
.cap { display: flex; gap: 6px; align-items: baseline; margin-top: 9px; line-height: 1.35; }
.cap strong { flex: 1; min-width: 0; font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.cap .score { font-size: 16px; font-weight: 700; }
.rows { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 460px), 1fr)); column-gap: 48px; }
.rows button { display: flex; gap: 16px; align-items: center; padding: 9px 0; border-top: 1px solid #c5cbc9; text-align: left; min-width: 0; }
.thumb { flex: none; width: 40px; }
.what { flex: 1; min-width: 0; }
.what strong { display: block; font: 700 17px/1.4 var(--serif); }
small { font-size: 13px; color: var(--muted); }
.rows .score { font-size: 24px; min-width: 38px; }
.more { text-align: center; margin-top: 48px; }

/* 手機的長條圖可以左右滑，一打開就停在最近的年份 */
@media (max-width: 700px) {
  .wide { display: none; }
  .bars { flex-basis: 100%; overflow-x: auto; scrollbar-width: none; padding-top: 4px; mask-image: linear-gradient(to right, transparent, #000 40px); }
  .bars::-webkit-scrollbar { display: none; }
  .bars button { flex: 0 0 58px; min-height: 44px; }
  .tools { width: 100%; }
  .find { flex: 1 1 auto; }
}
</style>
