<script setup lang="ts">
useHead({ title: '待看片單｜觀影紀錄' })
const { wish } = useSite()
const ready = wish.filter((w) => streams(w.offers).length)

// 牆上的主角：優先挑現在就看得到的
const picks = ready.length ? ready : wish
const at = ref(0)
const pick = computed(() => picks[at.value])
const move = (n: number) => { at.value = (at.value + n + picks.length) % picks.length }
const wall = computed(() => {
  const around = picks.length > 2 ? [-1, 0, 1] : picks.length > 1 ? [0, 1] : picks.length ? [0] : []
  return around.map((step) => ({ step, w: picks[(at.value + step + picks.length) % picks.length] }))
})

const PAID = '租借或購買'
const tab = ref('全部')
const tabs = ['全部', ...platformsIn(wish), ...(wish.some((w) => w.offers.rent.length || w.offers.buy.length) ? [PAID] : [])]
const list = computed(() => wish.filter((w) => tab.value === '全部' || (tab.value === PAID ? w.offers.rent.length || w.offers.buy.length : streams(w.offers).includes(tab.value))))
</script>

<template>
  <div>
    <section class="room">
      <div class="wrap">
        <SiteHeader />
        <div class="top">
          <div class="text">
            <h1>待看片單</h1>
            <p v-if="wish.length" class="lead">我想看的 {{ wish.length }} 部，<br>其中 {{ ready.length }} 部串流平台就看得到。</p>
            <p v-else class="lead">片單現在是空的，<br>加入想看的作品後會掛在這裡。</p>
            <div v-if="pick" class="pick-of">
              <p class="muted">不知道看什麼，就看這部</p>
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
        <button v-for="t in tabs" :key="t" class="tab" :aria-pressed="tab === t" @click="tab = t">{{ t }}</button>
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
