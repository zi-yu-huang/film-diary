<script setup lang="ts">
import type { Wish } from '~/composables/useSite'
import { drawWall } from '~/lib/draw.mjs'
import { SORTS, sortWish, findWish, genresIn, wishToQuery, wishFromQuery } from '~/lib/shelf.mjs'
import { leavingSoon, leavingDays, taiwanDate } from '~/lib/leaving.mjs'
import { newOn } from '~/lib/arrivals.mjs'
usePageMeta('待看片單', '我想看的電影與影集，和台灣哪個平台看得到。', '/wish')
const { wish, updatedAt } = useWish()
const idOf = (w: Wish) => `${w.type}:${w.id}`
const open = useOpenWork(wish, idOf)
const pinned = wish.filter((w) => w.pinned)
const ready = wish.filter((w) => streams(w.offers).length)

// 種類、類型、平台都可以複選：同一組裡符合任一個就列出來，不同組要同時符合。一組什麼都不選等於全部。
const PAID = '租借或購買'
const paid = (w: Wish) => !!(w.offers.rent.length || w.offers.buy.length)
const tabs = [...platformsIn(wish), ...(wish.some(paid) ? [PAID] : [])]
const kinds = ['電影', '影集'].filter((k) => wish.some((w) => kindOf(w) === k))
const genres = genresIn(wish).map(([g]) => g)
const f = reactive({ now: false, kinds: [] as string[], genres: [] as string[], chosen: [] as string[], sort: 'added', query: '' })
useFilterUrl(f, wishToQuery, (q) => wishFromQuery(q, { kinds, genres, tabs }))
const GROUPS = [
  { key: 'kinds', name: '種類', all: kinds, has: (w: Wish, t: string) => kindOf(w) === t },
  { key: 'genres', name: '類型', all: genres, has: (w: Wish, t: string) => !!w.genres?.includes(t) },
  { key: 'chosen', name: '平台', all: tabs, has: (w: Wish, t: string) => (t === PAID ? paid(w) : streams(w.offers).includes(t)) }
] as const
type Key = typeof GROUPS[number]['key']
const fits = (w: Wish, except?: Key) => (!f.now || !!streams(w.offers).length) && GROUPS.every((g) => g.key === except || !f[g.key].length || f[g.key].some((t) => g.has(w, t)))
// 每個選項後面的部數跟著其他組的篩選變，順序固定。選項多的先列前幾個，按「更多」才展開；正在選的一定看得到
const FEW = 8
const more = reactive({ kinds: false, genres: false, chosen: false })
const groups = computed(() => GROUPS.filter((g) => g.all.length > 1).map((g) => {
  const rest = wish.filter((w) => fits(w, g.key))
  const options = g.all.map((name) => ({ name, count: rest.filter((w) => g.has(w, name)).length }))
  return { ...g, shown: options.filter((o, i) => more[g.key] || i < FEW || o.name === PAID || f[g.key].includes(o.name)), total: options.length }
}))
const active = computed(() => +f.now + f.kinds.length + f.genres.length + f.chosen.length)
const panel = ref(false) // 手機上篩選預設收起來
// 最近想看什麼：片單本來就是最近加入的在前，看前 30 部最多的是哪幾種
const RECENT = 30
const recent = wish.length > RECENT ? genresIn(wish.slice(0, RECENT)).slice(0, 3) : []
// 搜尋和排序只影響下面的清單，牆上的主角不跟著換
const list = computed(() => sortWish(findWish(wish.filter((w) => fits(w)), f.query), f.sort))
const clear = () => { f.now = false; f.kinds = []; f.genres = []; f.chosen = [] }
const elsewhere = computed(() => (active.value && f.query.trim() && !list.value.length ? findWish(wish, f.query).length : 0))

// 即將下架：網頁是預先產生的，剩幾天要等進到瀏覽器再用當天日期算
const today = ref(taiwanDate(updatedAt))
onMounted(() => { today.value = taiwanDate(Date.now()) })
const monthDay = (date: string) => `${+date.slice(5, 7)}/${+date.slice(8)}`
const soon = computed(() => leavingSoon(wish, today.value))
const timeline = computed(() => leavingDays(soon.value))
const others = (w: Wish, name: string) => streams(w.offers).filter((p) => p !== name)

// 片單上的標籤。還有別的平台看得到的，就不急著標「下架」
const tagsOf = (w: Wish) => {
  const fresh = newOn(w, today.value)
  const gone = soon.value.filter((l) => l.w === w)
  return {
    fresh: fresh.length ? '新上架' : '',
    gone: gone.length && gone.length === streams(w.offers).length ? `${monthDay(gone.at(-1)!.date)} 下架` : ''
  }
}
const openTags = computed(() => (open.value ? Object.values(tagsOf(open.value)).filter(Boolean) : []))
const shown = computed(() => list.value.map((w) => ({ w, ...tagsOf(w) })))

// 牆上的主角：從篩選後的片裡挑，優先挑現在就看得到的。「換一部」每次都隨機抽，一輪內不重複；兩旁是另外抽的備選，點了就換成那部。
// 網頁是預先產生好的，所以要等進到瀏覽器才抽；抽好之前先不顯示，避免畫面閃一下換片。
const picks = computed(() => {
  const all = wish.filter((w) => fits(w))
  const now = all.filter((w) => streams(w.offers).length)
  return now.length ? now : all
})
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
watch(() => [f.now, f.kinds, f.genres, f.chosen], () => { seen = []; draw() })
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
              <p class="muted">{{ active ? '從篩選後的片單裡挑這部' : '不知道看什麼，就看這部' }}</p>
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
            <button v-for="{ step, w } in wall" :key="step" :class="{ main: !step, before: step < 0 }" :aria-label="step ? `改看${w.title}` : `${w.title}的介紹`" @click="step ? draw(w) : (open = w)">
              <PosterImg :path="w.poster" :title="w.title" :size="step ? 342 : 500" framed eager />
              <span v-if="step" class="side"><strong>{{ w.title }}</strong>{{ offerLine(w.offers) }}</span>
            </button>
          </div>
        </div>
      </div>
      <div class="skirting" aria-hidden="true" />
    </section>

    <main v-if="wish.length" class="wrap all">
      <section v-if="pinned.length" class="pins" aria-labelledby="pins">
        <div class="head"><h2 id="pins">最近最想看</h2></div>
        <ul>
          <li v-for="w in pinned" :key="idOf(w)">
            <PosterImg :path="w.poster" :title="w.title" :size="500" sizes="(max-width: 480px) 44vw, 220px" decorative />
            <h3><button class="open" @click="open = w">{{ w.title }}</button></h3>
            <p :class="streams(w.offers).length ? 'yes' : 'muted'">{{ offerLine(w.offers) }}</p>
          </li>
        </ul>
      </section>
      <section v-if="timeline.length" class="leaving" aria-labelledby="leaving">
        <div class="head">
          <h2 id="leaving">即將下架</h2>
          <p class="muted">只查得到 HBO Max 和 Prime Video，日期可能變動。</p>
        </div>
        <div class="scroll" tabindex="0" role="group" aria-labelledby="leaving">
          <ol>
            <li v-if="timeline[0].days" class="now" :style="{ flexGrow: timeline[0].days }"><p class="when"><b>今天</b></p></li>
            <li v-for="d in timeline" :key="d.date" :class="{ hurry: d.days <= 7 }" :style="{ flexGrow: d.gap }">
              <p class="when"><b>{{ d.days ? monthDay(d.date) : '今天' }}</b> {{ d.days ? `剩 ${d.days} 天` : '最後一天' }}</p>
              <ul>
                <li v-for="l in d.films" :key="`${idOf(l.w)}:${l.name}`">
                  <PosterImg :path="l.w.poster" :title="l.w.title" :size="342" sizes="112px" decorative />
                  <h3><button class="open" @click="open = l.w">{{ l.w.title }}</button></h3>
                  <p>{{ l.name }}</p>
                  <p v-if="others(l.w, l.name).length" class="muted">{{ others(l.w, l.name).join('、') }} 還看得到</p>
                </li>
              </ul>
            </li>
          </ol>
        </div>
      </section>
      <p v-if="recent.length" class="recent">最近加入的 {{ RECENT }} 部裡，最多的是{{ recent.map(([g, n]) => `${g} ${n} 部`).join('、') }}。</p>
      <div class="shelf">
      <aside class="facets" aria-label="篩選">
        <div class="side-head">
          <button class="toggle" :aria-expanded="panel" aria-controls="filters" @click="panel = !panel">篩選{{ active ? `（${active}）` : '' }}</button>
          <strong class="label">篩選</strong>
          <button v-if="active" class="link" @click="clear">全部清除</button>
        </div>
        <div id="filters" class="panel" :class="{ open: panel }">
          <div class="options only"><label><input v-model="f.now" type="checkbox"><span>現在就能看</span><small>{{ ready.length }}</small></label></div>
          <fieldset v-for="g in groups" :key="g.key">
            <legend>{{ g.name }}</legend>
            <div class="options">
              <label v-for="o in g.shown" :key="o.name" :class="{ none: !o.count }">
                <input v-model="f[g.key]" type="checkbox" :value="o.name"><span>{{ o.name }}</span><small>{{ o.count }}</small>
              </label>
            </div>
            <button v-if="g.total > FEW" class="link" :aria-expanded="more[g.key]" :aria-label="`${more[g.key] ? '收起' : '更多'}${g.name}`" @click="more[g.key] = !more[g.key]">{{ more[g.key] ? '收起' : '更多' }}</button>
          </fieldset>
        </div>
      </aside>
      <div class="results">
      <div class="tools">
        <span class="muted" role="status">{{ list.length }} 部</span>
        <label>排列 <select v-model="f.sort" class="pick"><option v-for="(name, k) in SORTS" :key="k" :value="k">{{ name }}</option></select></label>
        <span class="find"><SearchIcon :size="18" /><input v-model="f.query" type="search" aria-label="在待看片單裡搜尋" placeholder="片名或導演"></span>
      </div>
      <p v-if="elsewhere" class="muted empty">目前的篩選裡沒有，整份片單有 {{ elsewhere }} 部符合。<button class="all-of" @click="clear">清除篩選</button></p>
      <p v-else-if="!list.length" class="muted empty">沒有符合條件的作品，換個篩選試試。</p>
      <div class="grid">
        <article v-for="{ w, fresh, gone } in shown" :key="idOf(w)">
          <div class="pic">
            <PosterImg :path="w.poster" :title="w.title" :size="500" sizes="(max-width: 480px) 44vw, 220px" decorative />
            <p v-if="fresh || gone" class="tags"><span v-if="fresh" class="fresh">{{ fresh }}</span><span v-if="gone">{{ gone }}</span></p>
          </div>
          <h3><button class="open" @click="open = w">{{ w.title }}</button></h3>
          <p class="muted meta">{{ join(w.year, kindOf(w), f.sort === 'score' && w.score ? `TMDB ${score(w.score)}` : '') }}<template v-if="w.genres?.length"><br>{{ w.genres.join('、') }}</template></p>
          <p :class="streams(w.offers).length ? 'yes' : 'muted'">{{ offerLine(w.offers) }}</p>
        </article>
      </div>
      </div>
      </div>
    </main>
    <div v-else style="height: 60px" />
    <WishDialog v-model="open" :tags="openTags" />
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
.leaving, .pins { margin-bottom: 56px; }
.pins ul { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 32px; margin: 24px 0 0; padding: 0; list-style: none; }
.pins li { position: relative; min-width: 0; }
.only { margin-bottom: 14px; }
.head { display: flex; flex-wrap: wrap; gap: 2px 20px; align-items: baseline; border-bottom: 1px solid var(--ink); padding-bottom: 12px; }
.head h2 { margin: 0; font-size: 28px; }
.head p { font-size: 13px; }
/* 時間軸：橫線從今天往右，日期之間的距離照天數拉開；放不下就左右捲動 */
.scroll { overflow-x: auto; padding: 24px 0 8px; }
.leaving ol, .leaving ul { display: flex; margin: 0; padding: 0; list-style: none; }
.leaving ol > li { position: relative; flex: 1 0 auto; padding-right: 32px; }
.leaving ol > li::before { content: ''; position: absolute; left: 0; right: 0; top: 47px; border-top: 2px solid var(--green); }
.leaving ol > li::after { content: ''; position: absolute; left: 0; top: 41px; width: 14px; height: 14px; border: 2px solid var(--green); border-radius: 50%; background: var(--paper); }
.leaving ol > .now::after { background: var(--green); }
.leaving ol > .hurry::after { border-color: var(--red); background: var(--red); }
.when { height: 72px; font-size: 13px; line-height: 32px; white-space: nowrap; }
.when b { margin-right: 6px; font: 900 24px/32px var(--serif); color: var(--green); }
.hurry .when, .hurry .when b { color: var(--red); }
.leaving ul { gap: 20px; }
.leaving ul li { position: relative; width: 112px; font-size: 13px; line-height: 1.5; }
.leaving h3 { margin: 10px 0 2px; font-size: 16px; }
.shelf { display: grid; grid-template-columns: 184px minmax(0, 1fr); gap: 48px; align-items: start; border-top: 1px solid var(--ink); padding-top: 14px; }
.side-head { display: flex; justify-content: space-between; align-items: center; min-height: 44px; }
.label, .toggle { font: 700 20px/1.4 var(--serif); }
.toggle { display: none; }
.link { min-height: 40px; font-size: 13px; color: var(--muted); text-decoration: underline; text-underline-offset: 5px; }
fieldset { min-width: 0; margin: 0 0 16px; padding: 0; border: 0; }
legend { padding: 0; margin-bottom: 4px; font-size: 13px; color: var(--muted); }
.options label { display: flex; align-items: center; gap: 10px; min-height: 34px; cursor: pointer; }
.options label:hover span { color: var(--red); }
.options input { flex: none; width: 16px; height: 16px; margin: 0; accent-color: var(--red); cursor: pointer; }
.options input:checked + span { font-weight: 700; color: var(--red); }
.options small { margin-left: auto; font-size: 12px; color: var(--muted); }
.options .none { opacity: .55; }
.recent { margin-bottom: 16px; }
.empty { margin-top: 36px; }
.all-of { min-height: 44px; margin-left: 8px; color: var(--ink); text-decoration: underline; text-underline-offset: 6px; }
.tools { display: flex; flex-wrap: wrap; gap: 10px 24px; align-items: center; }
.tools [role='status'] { margin-right: auto; }
.find { position: relative; display: inline-flex; align-items: center; flex: 0 1 240px; min-width: 180px; }
.find svg { position: absolute; left: 14px; pointer-events: none; color: var(--muted); }
.find input { width: 100%; min-height: 44px; padding: 0 14px 0 42px; border: 0; background: #fff; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(44%, 200px), 1fr)); gap: 44px 32px; margin-top: 24px; }
article { position: relative; min-width: 0; }
/* 按鈕是片名，點的範圍撐滿整張卡片 */
.open { font: inherit; text-align: left; }
.open::after { content: ''; position: absolute; inset: 0; z-index: 1; }
.open:hover { color: var(--red); }
.open:focus-visible { outline: 0; }
.open:focus-visible::after { outline: 2px solid var(--red); outline-offset: 4px; }
.pic { position: relative; }
.tags { position: absolute; left: 0; bottom: 12px; display: flex; flex-direction: column; align-items: flex-start; gap: 4px; }
.tags span { padding: 2px 10px; background: var(--green); color: #fff; font-size: 13px; font-weight: 700; }
.tags .fresh { background: var(--red); }
.grid .poster { box-shadow: 0 18px 26px -12px rgba(18, 32, 29, .5), 0 0 0 1px rgba(18, 32, 29, .12); }
h3 { margin-top: 16px; font-size: 20px; line-height: 1.35; font-weight: 700; }
.meta { margin: 2px 0 8px; font-size: 13px; }
.yes { font-weight: 700; }
@media (max-width: 480px) { .grid { gap: 36px 20px; } }
@media (max-width: 800px) {
  .pins ul { grid-template-columns: repeat(auto-fill, minmax(min(44%, 160px), 1fr)); gap: 28px 20px; }
  .shelf { display: block; padding-top: 6px; }
  .label { display: none; }
  .toggle { display: block; min-height: 48px; }
  .toggle::after { content: ' ＋'; }
  .toggle[aria-expanded='true']::after { content: ' －'; }
  .panel { display: none; padding-top: 8px; }
  .panel.open { display: block; }
  .options { display: grid; grid-template-columns: 1fr 1fr; gap: 0 28px; }
  .options label { min-height: 44px; }
  .link { min-height: 44px; }
  .results { border-top: 1px solid var(--ink); padding-top: 10px; }
  /* 手機改成直的時間軸，不用左右捲 */
  .scroll { overflow: visible; padding-left: 4px; }
  .leaving ol { flex-direction: column; }
  .leaving ol > li { padding: 0 0 28px 30px; }
  .leaving ol > li::before { top: 16px; bottom: -16px; left: 6px; right: auto; border-top: 0; border-left: 2px solid var(--green); }
  .leaving ol > li:last-child::before { bottom: 0; }
  .leaving ol > li::after { top: 9px; }
  .when { height: auto; margin-bottom: 10px; }
  .now .when { margin-bottom: 0; }
  .leaving ul { flex-wrap: wrap; gap: 20px 16px; }
  .leaving ul li { width: calc(50% - 8px); max-width: 140px; }
}
</style>
