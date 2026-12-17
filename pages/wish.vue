<script setup lang="ts">
import type { Wish } from '~/composables/useSite'
import { shuffle } from '~/lib/draw.mjs'
useHead({ title: '待看片單｜觀影紀錄' })
const { wish } = useSite()
const ready = wish.filter((w) => streams(w.offers).length)

// 平台篩選可以複選：選了幾個平台，就列出在其中任一個看得到的片。什麼都不選等於全部。
const PAID = '租借或購買'
const paid = (w: Wish) => !!(w.offers.rent.length || w.offers.buy.length)
const tabs = [...platformsIn(wish), ...(wish.some(paid) ? [PAID] : [])]
const chosen = ref<string[]>([])
const toggle = (t: string) => { chosen.value = chosen.value.includes(t) ? chosen.value.filter((x) => x !== t) : [...chosen.value, t] }
const fits = (w: Wish) => !chosen.value.length || chosen.value.some((t) => (t === PAID ? paid(w) : streams(w.offers).includes(t)))
const list = computed(() => wish.filter(fits))

// 牆上的主角：從篩選後的片裡挑，優先挑現在就看得到的。每次打開都洗牌，「換一部」照洗好的順序走，全部看過一輪才會重複。
// 網頁是預先產生好的，所以洗牌要等進到瀏覽器才做；洗好之前先不顯示，避免畫面閃一下換片。
const order = ref(wish)
const shuffled = ref(false)
onMounted(() => { order.value = shuffle(wish); shuffled.value = true })
const picks = computed(() => {
  const all = order.value.filter(fits)
  const now = all.filter((w) => streams(w.offers).length)
  return now.length ? now : all
})
const at = ref(0)
watch(chosen, () => { at.value = 0 })
const pick = computed(() => picks.value[at.value])
const move = (n: number) => { const len = picks.value.length; at.value = (at.value + n + len) % len }
const wall = computed(() => {
  const p = picks.value
  const around = p.length > 2 ? [-1, 0, 1] : p.length > 1 ? [0, 1] : p.length ? [0] : []
  return around.map((step) => ({ step, w: p[(at.value + step + p.length) % p.length] }))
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
              <p class="muted">{{ chosen.length ? `從 ${chosen.join('、')} 裡挑這部` : '不知道看什麼，就看這部' }}</p>
              <h2>{{ pick.title }}</h2>
              <p class="kind">{{ join(pick.year, kindOf(pick)) }}</p>
              <OfferList :offers="pick.offers" />
              <div class="do">
                <button v-if="picks.length > 1" class="btn" @click="move(1)">換一部</button>
                <a v-if="pick.offers.link" :href="pick.offers.link" target="_blank" rel="noopener">觀看連結</a>
              </div>
            </div>
          </div>
          <div v-if="wall.length" class="art">
            <button v-for="{ step, w } in wall" :key="step" :class="{ main: !step, before: step < 0 }" :aria-label="step ? `改看${w.title}` : w.title" @click="move(step)">
              <PosterImg :path="w.poster" :title="w.title" :size="step ? 342 : 500" framed eager />
              <span v-if="step" class="side"><strong>{{ w.title }}</strong>{{ offerLine(w.offers) }}</span>
            </button>
          </div>
        </div>
      </div>
      <div class="skirting" aria-hidden="true" />
    </section>

    <main v-if="wish.length" class="wrap all">
      <div class="tabs" role="group" aria-label="平台">
        <button class="tab" :aria-pressed="!chosen.length" @click="chosen = []">全部</button>
        <button v-for="t in tabs" :key="t" class="tab" :aria-pressed="chosen.includes(t)" @click="toggle(t)">{{ t }}</button>
      </div>
      <div class="grid">
        <article v-for="w in list" :key="`${w.type}:${w.id}`">
          <PosterImg :path="w.poster" :title="w.title" decorative />
          <h3>{{ w.title }}</h3>
          <p class="muted meta">{{ join(w.year, kindOf(w)) }}</p>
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
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(44%, 200px), 1fr)); gap: 44px 36px; margin-top: 36px; }
article { min-width: 0; }
.grid .poster { box-shadow: 0 18px 26px -12px rgba(18, 32, 29, .5), 0 0 0 1px rgba(18, 32, 29, .12); }
h3 { margin-top: 16px; font-size: 20px; line-height: 1.35; font-weight: 700; }
.meta { margin: 2px 0 8px; font-size: 13px; }
.yes { font-weight: 700; }
@media (max-width: 480px) { .grid { gap: 36px 20px; } }
</style>
