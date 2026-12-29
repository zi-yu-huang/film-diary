<script setup lang="ts">
import type { Wish } from '~/composables/useSite'
// 待看作品的介紹。和 WorkDialog 一樣用瀏覽器內建的 <dialog>
defineProps<{ tags?: string[] }>()
const work = defineModel<Wish | null>()
const box = ref<HTMLDialogElement>()
watch(work, async (w) => {
  if (!w) { if (box.value?.open) box.value.close(); return } // 按上一頁關掉的
  await nextTick()
  if (box.value && !box.value.open) box.value.showModal()
  box.value?.scrollTo(0, 0)
})
</script>

<template>
  <dialog ref="box" aria-labelledby="wish-title" @close="work = null" @click.self="box?.close()">
    <div v-if="work" class="sheet">
      <div class="art"><PosterImg :path="work.poster" :title="work.title" :size="500" framed eager /></div>
      <div class="info">
        <h2 id="wish-title">{{ work.title }}</h2>
        <p class="muted">{{ join(work.year, kindOf(work), work.genres?.join('、')) }}</p>
        <p v-if="tags?.length" class="tags"><strong v-for="t in tags" :key="t">{{ t }}</strong></p>
        <h3>劇情大意</h3>
        <p class="plot" :class="{ muted: !work.overview }">{{ work.overview || 'TMDB 上還沒有這部的介紹。' }}</p>
        <dl v-if="work.director || work.score" class="facts">
          <template v-if="work.director"><dt>{{ kindOf(work) === '影集' ? '創作' : '導演' }}</dt><dd>{{ work.director }}</dd></template>
          <template v-if="work.score"><dt>TMDB</dt><dd>{{ score(work.score) }}</dd></template>
        </dl>
        <h3>哪裡看得到</h3>
        <OfferList :offers="work.offers" />
        <div class="do">
          <a v-if="work.offers.link" :href="work.offers.link" target="_blank" rel="noopener">觀看連結</a>
          <button class="btn-line" @click="box?.close()">關閉</button>
        </div>
      </div>
    </div>
  </dialog>
</template>

<style scoped>
dialog { width: min(920px, calc(100% - 40px)); max-width: none; max-height: calc(100dvh - 40px); padding: 0; border: 0; overflow: auto; overscroll-behavior: contain; background: #f6f7f7; color: var(--ink); }
dialog::backdrop { background: rgba(18, 32, 29, .66); }
.sheet { display: flex; flex-wrap: wrap; gap: 32px 48px; align-items: flex-start; padding: clamp(22px, 4vw, 48px); }
.art { flex: 0 1 280px; min-width: 160px; }
.info { flex: 1 1 380px; min-width: 0; }
h2 { margin-bottom: 6px; font-size: clamp(32px, 5vw, 44px); line-height: 1.2; font-weight: 900; }
.tags { display: flex; flex-wrap: wrap; gap: 4px 18px; margin-top: 8px; color: var(--red); }
h3 { margin: 24px 0 8px; border-top: 1px solid var(--ink); padding-top: 16px; font-size: 20px; }
.plot { font: 400 17px/1.9 var(--serif); white-space: pre-line; overflow-wrap: anywhere; }
.facts { display: grid; grid-template-columns: 44px 1fr; gap: 6px 14px; margin-top: 16px; }
.facts dt { color: var(--muted); }
.do { display: flex; flex-wrap: wrap; gap: 12px 24px; align-items: center; margin-top: 26px; }
@media (max-width: 600px) { .art { flex-basis: 160px; } }
</style>
