<script setup lang="ts">
import type { Work } from '~/composables/useSite'
import { yearOf } from '~/lib/shelf.mjs'
import { review } from '~/lib/stats.mjs'

usePageMeta('年度回顧', '每一年看了多少、最常看誰的作品，還有我和 IMDb 差最多的片。', '/review')
const { library } = useLibrary()
const all = [...library].sort((a, b) => (b.dates[0] || '').localeCompare(a.dates[0] || ''))
const years = [...new Set(all.map(yearOf).filter(Boolean))].sort().reverse()
const open = useOpenWork(all)

// 年份寫在網址的 ?year=，預設最近一年
const route = useRoute()
const router = useRouter()
const year = ref(years[0] || '')
function readUrl() {
  const y = String(route.query.year || '')
  year.value = y === 'all' ? '' : years.includes(y) ? y : years[0] || ''
}
const here = pageOf(route.path)
onMounted(() => { readUrl(); watch(() => route.query.year, () => { if (pageOf(route.path) === here) readUrl() }) })
const go = (y: string) => router.replace({ query: y === years[0] ? {} : { year: y || 'all' } })

const list = computed(() => (year.value ? all.filter((m) => yearOf(m) === year.value) : all))
const r = computed(() => review(list.value))
const most = computed(() => Math.max(1, ...r.value.months))
const tables = computed(() => [
  { name: '最常看的類型', rows: r.value.genres, none: '還沒有資料。' },
  { name: '最常看的導演', rows: r.value.directors, none: '沒有看超過一部的導演。' }
])
const gaps = computed(() => [
  { name: '我比 IMDb 更喜歡', works: r.value.above as Work[] },
  { name: 'IMDb 比我更喜歡', works: r.value.below as Work[] }
].filter((g) => g.works.length))
</script>

<template>
  <div>
    <section class="room">
      <div class="wrap">
        <SiteHeader />
        <h1 class="title">年度回顧</h1>
        <div class="tabs" role="group" aria-label="年份">
          <button v-for="y in years" :key="y" class="tab" :aria-pressed="year === y" @click="go(y)">{{ y }}</button>
          <button class="tab" :aria-pressed="!year" @click="go('')">全部年份</button>
        </div>
        <dl class="sums">
          <div><dt>看了</dt><dd>{{ list.length }}<small>部</small></dd></div>
          <div><dt>平均</dt><dd>{{ average(list) }}<small>分</small></dd></div>
          <div><dt>滿分</dt><dd>{{ r.full }}<small>部</small></dd></div>
          <div v-if="r.again"><dt>重看</dt><dd>{{ r.again }}<small>部</small></dd></div>
        </dl>
      </div>
      <div class="skirting" aria-hidden="true" />
    </section>

    <main class="wrap body">
      <section>
        <h2>每個月看了幾部</h2>
        <ol class="months">
          <li v-for="(n, i) in r.months" :key="i" :aria-label="`${i + 1} 月，${n} 部`">
            <span class="n" aria-hidden="true">{{ n || '' }}</span>
            <span class="stick" :style="{ height: `${n ? Math.max(3, Math.round(n / most * 150)) : 0}px` }" />
            <span class="m" aria-hidden="true">{{ i + 1 }}<span class="unit"> 月</span></span>
          </li>
        </ol>
      </section>

      <div class="pair">
        <section v-for="t in tables" :key="t.name">
          <h2>{{ t.name }}</h2>
          <ol v-if="t.rows.length" class="ranks">
            <li v-for="[name, n] in t.rows" :key="name">
              <span>{{ name }}</span><span class="muted">{{ n }} 部</span>
              <span class="line" :style="{ width: `${n / t.rows[0][1] * 100}%` }" aria-hidden="true" />
            </li>
          </ol>
          <p v-else class="muted">{{ t.none }}</p>
        </section>
      </div>

      <div class="pair">
        <section v-for="g in gaps" :key="g.name">
          <h2>{{ g.name }}</h2>
          <div class="works">
            <button v-for="m in g.works" :key="m.id" @click="open = m">
              <PosterImg :path="m.poster" :title="m.title" sizes="(max-width: 480px) 40vw, 140px" decorative />
              <strong>{{ m.title }}</strong>
              <span class="muted">我 {{ score(m.rating * 2) }}，IMDb {{ score(m.imdb) }}</span>
            </button>
          </div>
        </section>
      </div>
      <p v-if="gaps.length" class="muted">我的評分滿分是 5，乘以 2 再和 IMDb 比，差 1 分以上才列出來。</p>
    </main>

    <SiteFooter />
    <WorkDialog v-model="open" :library="all" @person="(name) => navigateTo({ path: '/', query: { year: 'all', q: name } })" />
  </div>
</template>

<style scoped>
.room > .wrap { padding-bottom: 48px; }
.title { margin: 28px 0 18px; }
.sums { display: flex; flex-wrap: wrap; gap: 24px 64px; margin-top: 36px; }
.sums dd { font: 500 76px/1 var(--serif); color: var(--red); }
.sums small { margin-left: 6px; font: 400 15px var(--sans); color: var(--ink); }
.body { display: grid; gap: 64px; padding-top: 60px; padding-bottom: 72px; }
h2 { margin-bottom: 22px; font-size: 28px; line-height: 1.3; font-weight: 700; }
ol { margin: 0; padding: 0; list-style: none; }
.months { display: flex; align-items: flex-end; }
.months li { flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; align-items: center; }
.n { font: 700 15px var(--serif); }
.stick { width: min(24px, 60%); margin-top: 8px; background: var(--green); }
.m { align-self: stretch; padding-top: 10px; border-top: 1px solid var(--ink); font-size: 14px; text-align: center; }
.pair { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 420px), 1fr)); gap: 56px 64px; }
.pair section { min-width: 0; }
.ranks li { display: grid; grid-template-columns: 1fr auto; gap: 4px 16px; margin-bottom: 16px; }
.line { grid-column: 1 / -1; height: 6px; background: var(--green); }
.works { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 24px 18px; }
.works button { min-width: 0; text-align: left; align-self: start; }
.works .poster { box-shadow: 0 10px 16px -8px rgba(18, 32, 29, .55), 0 0 0 1px rgba(18, 32, 29, .14); }
.works strong { display: block; margin-top: 10px; font: 700 15px/1.4 var(--serif); }
.works span.muted { font-size: 13px; }
@media (max-width: 560px) {
  .works { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .unit { display: none; }
  .sums { gap: 20px 40px; }
  .sums dd { font-size: 56px; }
}
</style>
