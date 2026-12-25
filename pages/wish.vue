<script setup lang="ts">
import type { Wish } from '~/composables/useSite'
import { drawWall } from '~/lib/draw.mjs'
import { SORTS, sortWish, findWish, genresIn, wishToQuery, wishFromQuery } from '~/lib/shelf.mjs'
usePageMeta('待看片單', '我想看的電影與影集，和台灣哪個平台看得到。', '/wish')
const { wish } = useWish()
const ready = wish.filter((w) => streams(w.offers).length)

// 平台篩選可以複選：選了幾個平台，就列出在其中任一個看得到的片。什麼都不選等於全部。
const PAID = '租借或購買'
const paid = (w: Wish) => !!(w.offers.rent.length || w.offers.buy.length)
const tabs = [...platformsIn(wish), ...(wish.some(paid) ? [PAID] : [])]
const f = reactive({ kind: '', genre: '', chosen: [] as string[], sort: 'added', query: '' })
const { kind, genre, chosen } = toRefs(f)
const toggle = (t: string) => { chosen.value = chosen.value.includes(t) ? chosen.value.filter((x) => x !== t) : [...chosen.value, t] }
// 電影或影集只能單選，和類型、平台篩選一起套用。
const KINDS = ['電影', '影集'] as const
const kinds = KINDS.filter((k) => wish.some((w) => kindOf(w) === k))
const genres = genresIn(wish).map(([g]) => g)
useFilterUrl(f, wishToQuery, (q) => wishFromQuery(q, { kinds, genres, tabs }))
const count = (k: string) => wish.filter((w) => kindOf(w) === k).length
const fitsRest = (w: Wish) => (!kind.value || kindOf(w) === kind.value)
  && (!chosen.value.length || chosen.value.some((t) => (t === PAID ? paid(w) : streams(w.offers).includes(t))))
const fits = (w: Wish) => fitsRest(w) && (!genre.value || !!w.genres?.includes(genre.value))
// 類型後面的部數跟著電影／影集和平台篩選變，順序固定。沒有片的類型不列，正在選的除外
const genreTabs = computed(() => {
  const n = new Map(genresIn(wish.filter(fitsRest)))
  return genres.filter((g) => n.has(g) || g === genre.value).map((g) => ({ name: g, count: n.get(g) || 0 }))
})
// 最近想看什麼：片單本來就是最近加入的在前，看前 30 部最多的是哪幾種
const RECENT = 30
const recent = wish.length > RECENT ? genresIn(wish.slice(0, RECENT)).slice(0, 3) : []
// 搜尋和排序只影響下面的清單，牆上的主角不跟著換
const list = computed(() => sortWish(findWish(wish.filter(fits), f.query), f.sort))
const filtered = computed(() => !!(f.kind || f.genre || f.chosen.length))
const clear = () => { f.kind = ''; f.genre = ''; f.chosen = [] }
const elsewhere = computed(() => (filtered.value && f.query.trim() && !list.value.length ? findWish(wish, f.query).length : 0))

// 牆上的主角：從篩選後的片裡挑，優先挑現在就看得到的。「換一部」每次都隨機抽，一輪內不重複；兩旁是另外抽的備選，點了就換成那部。
// 網頁是預先產生好的，所以要等進到瀏覽器才抽；抽好之前先不顯示，避免畫面閃一下換片。
const picks = computed(() => {
  const all = wish.filter(fits)
  const now = all.filter((w) => streams(w.offers).length)
  return now.length ? now : all
})
const idOf = (w: Wish) => `${w.type}:${w.id}`
const shuffled = ref(false)
const pick = ref<Wish | null>(picks.value[0] || null)
const sides = ref<Wish[]>(picks.value.slice(1, 3))
let seen: string[] = []
function draw(next?: Wish) {
  const r = drawWall(picks.value, { next, current: pick.value, seen, key: idOf })
  pick.value = r.main
  sides.value = r.sides
  seen = r.seen
}
onMounted(() => { draw(); shuffled.value = true })
watch([chosen, kind, genre], () => { seen = []; draw() })
const wall = computed(() => {
  if (!pick.value) return []
  const [a, b] = sides.value
  return b ? [{ step: -1, w: a }, { step: 0, w: pick.value }, { step: 1, w: b }]
    : a ? [{ step: 0, w: pick.value }, { step: 1, w: a }] : [{ step: 0, w: pick.value }]
})
</script>

<template>
  <div>
    <section class="room">
      <div class="wrap">
        <SiteHeader />
        <div class="top" :class="{ settling: !shuffled }">
          <div class="text">
            <h1>待看片單</h1>
            <p v-if="wish.length" class="lead">我想看的 {{ wish.length }} 部，<br>其中 {{ ready.length }} 部串流平台就看得到。</p>
            <p v-else class="lead">片單現在是空的，<br>加入想看的作品後會掛在這裡。</p>
            <div v-if="pick" class="pick-of">
              <p class="muted">{{ filtered ? `從${chosen.length ? ` ${chosen.join('、')} 的` : ''}${genre}${kind || '片單'}裡挑這部` : '不知道看什麼，就看這部' }}</p>
              <h2>{{ pick.title }}</h2>
              <p class="kind">{{ join(pick.year, kindOf(pick), pick.genres?.join('、')) }}</p>
              <OfferList :offers="pick.offers" />
              <div class="do">
                <button v-if="picks.length > 1" class="btn" @click="draw()">換一部</button>
                <a v-if="pick.offers.link" :href="pick.offers.link" target="_blank" rel="noopener">觀看連結</a>
              </div>
            </div>
          </div>
          <div v-if="wall.length" class="art">
            <button v-for="{ step, w } in wall" :key="step" :class="{ main: !step, before: step < 0 }" :aria-label="step ? `改看${w.title}` : w.title" @click="step && draw(w)">
              <PosterImg :path="w.poster" :title="w.title" :size="step ? 342 : 500" framed eager />
              <span v-if="step" class="side"><strong>{{ w.title }}</strong>{{ offerLine(w.offers) }}</span>
            </button>
          </div>
        </div>
      </div>
      <div class="skirting" aria-hidden="true" />
    </section>

    <main v-if="wish.length" class="wrap all">
      <p v-if="recent.length" class="recent">最近加入的 {{ RECENT }} 部裡，最多的是{{ recent.map(([g, n]) => `${g} ${n} 部`).join('、') }}。</p>
      <div v-if="kinds.length > 1" class="tabs" role="group" aria-label="電影或影集">
        <button class="tab" :aria-pressed="!kind" @click="kind = ''">全部 {{ wish.length }}</button>
        <button v-for="k in kinds" :key="k" class="tab" :aria-pressed="kind === k" @click="kind = k">{{ k }} {{ count(k) }}</button>
      </div>
      <div v-if="genres.length" class="tabs" role="group" aria-label="類型">
        <button class="tab" :aria-pressed="!genre" @click="genre = ''">全部類型</button>
        <button v-for="g in genreTabs" :key="g.name" class="tab" :aria-pressed="genre === g.name" @click="genre = genre === g.name ? '' : g.name">{{ g.name }} {{ g.count }}</button>
      </div>
      <div class="tabs" role="group" aria-label="平台">
        <button class="tab" :aria-pressed="!chosen.length" @click="chosen = []">全部平台</button>
        <button v-for="t in tabs" :key="t" class="tab" :aria-pressed="chosen.includes(t)" @click="toggle(t)">{{ t }}</button>
      </div>
      <div class="tools">
        <span class="muted" role="status">{{ list.length }} 部</span>
        <label>排列 <select v-model="f.sort" class="pick"><option v-for="(name, k) in SORTS" :key="k" :value="k">{{ name }}</option></select></label>
        <span class="find"><SearchIcon :size="18" /><input v-model="f.query" type="search" aria-label="在待看片單裡搜尋" placeholder="片名或導演"></span>
      </div>
      <p v-if="elsewhere" class="muted empty">目前的篩選裡沒有，整份片單有 {{ elsewhere }} 部符合。<button class="all-of" @click="clear">清除篩選</button></p>
      <p v-else-if="!list.length" class="muted empty">沒有符合條件的{{ genre }}{{ kind || '作品' }}，換個篩選試試。</p>
      <div class="grid">
        <article v-for="w in list" :key="`${w.type}:${w.id}`">
          <PosterImg :path="w.poster" :title="w.title" :size="500" sizes="(max-width: 480px) 44vw, 220px" decorative />
          <h3>{{ w.title }}</h3>
          <p class="muted meta">{{ join(w.year, kindOf(w), f.sort === 'score' && w.score ? `TMDB ${score(w.score)}` : '') }}<template v-if="w.genres?.length"><br>{{ w.genres.join('、') }}</template></p>
          <p :class="streams(w.offers).length ? 'yes' : 'muted'">{{ offerLine(w.offers) }}</p>
        </article>
      </div>
    </main>
    <div v-else style="height: 60px" />
    <SiteFooter platforms />
  </div>
</template>

<style scoped>
.room > .wrap { padding-bottom: 64px; }
.top { transition: opacity .3s; }
.top.settling { opacity: 0; }
.top { display: flex; flex-wrap: wrap; gap: 48px 64px; align-items: flex-end; padding-top: 36px; }
.text { flex: 1 1 360px; min-width: 0; }
h1 { font-weight: 900; font-size: clamp(72px, 9.7vw, 132px); line-height: 1.05; letter-spacing: -.02em; white-space: nowrap; color: var(--green); }
.pick-of { margin-top: 40px; border-top: 1px solid var(--ink); padding-top: 18px; }
h2 { margin-top: 4px; font-size: 40px; line-height: 1.25; font-weight: 900; }
.kind { margin: 6px 0 20px; }
.do { display: flex; flex-wrap: wrap; gap: 12px 24px; align-items: center; margin-top: 26px; }
.art { flex: 1 1 460px; min-width: 0; display: flex; gap: 6%; align-items: flex-end; justify-content: center; }
.art button { flex: none; width: 24%; margin-bottom: 28px; text-align: left; }
.art .before { margin-bottom: 72px; }
.art .main { width: 42%; margin-bottom: 0; }
.side { display: block; margin-top: 16px; font-size: 13px; line-height: 1.5; color: var(--muted); }
.side strong { display: block; font: 700 15px/1.5 var(--serif); color: var(--ink); }
.all { padding-top: 52px; padding-bottom: 72px; }
.tabs + .tabs { margin-top: 8px; }
.recent { margin-bottom: 16px; }
.empty { margin-top: 36px; }
.all-of { min-height: 44px; margin-left: 8px; color: var(--ink); text-decoration: underline; text-underline-offset: 6px; }
.tools { display: flex; flex-wrap: wrap; gap: 10px 24px; align-items: center; margin-top: 20px; border-top: 1px solid var(--ink); padding-top: 14px; }
.tools [role='status'] { margin-right: auto; }
.find { position: relative; display: inline-flex; align-items: center; flex: 0 1 240px; min-width: 180px; }
.find svg { position: absolute; left: 14px; pointer-events: none; color: var(--muted); }
.find input { width: 100%; min-height: 44px; padding: 0 14px 0 42px; border: 0; background: #fff; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(44%, 200px), 1fr)); gap: 44px 36px; margin-top: 36px; }
article { min-width: 0; }
.grid .poster { box-shadow: 0 18px 26px -12px rgba(18, 32, 29, .5), 0 0 0 1px rgba(18, 32, 29, .12); }
h3 { margin-top: 16px; font-size: 20px; line-height: 1.35; font-weight: 700; }
.meta { margin: 2px 0 8px; font-size: 13px; }
.yes { font-weight: 700; }
@media (max-width: 480px) { .grid { gap: 36px 20px; } }
</style>
