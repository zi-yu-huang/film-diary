<script setup lang="ts">
import type { Work } from '~/composables/useSite'
import { viewings, honors, people } from '~/lib/shelf.mjs'
// 用瀏覽器內建的 <dialog>：Esc 關閉、焦點鎖定、關閉後回到原本的位置都不用自己寫
const props = defineProps<{ library: Work[] }>()
const work = defineModel<Work | null>()
const emit = defineEmits<{ person: [name: string] }>()
const box = ref<HTMLDialogElement>()
const revealed = ref(false)

watch(work, async (w) => {
  if (!w) { if (box.value?.open) box.value.close(); return } // 按上一頁關掉的
  revealed.value = false
  await nextTick()
  if (box.value && !box.value.open) box.value.showModal()
  box.value?.scrollTo(0, 0)
})
// 看過不只一次，就列出每次的日期和評分
const times = computed<Work[]>(() => (work.value ? viewings(props.library, work.value) : []))
const crew = computed(() => {
  const w = work.value
  return w ? ([['導演', w.director], ['演員', w.cast], ['配樂', w.music]] as const).filter(([, v]) => v).map(([k, v]) => ({ k, list: people(props.library, v) })) : []
})
const facts = computed(() => {
  const w = work.value
  return w ? [...honors(w.awards), ['觀看日期', times.value.length > 1 ? '' : w.dates.map(dots).join('、')]].filter(([, v]) => v) : []
})
</script>

<template>
  <dialog ref="box" aria-labelledby="work-title" @close="work = null" @click.self="box?.close()">
    <div v-if="work" class="sheet">
      <div class="art"><PosterImg :path="work.poster" :title="work.title" :size="500" framed eager /></div>
      <div class="info">
        <h2 id="work-title">{{ work.title }}</h2>
        <p class="muted meta">{{ join(work.year, work.category, work.genres.join('、')) }}</p>
        <p v-if="work.pitch" class="pitch">「{{ work.pitch }}」</p>
        <div class="scores">
          <div><div class="score mine" :class="{ none: !work.rating }">{{ score(work.rating) }}</div><small>我的評分</small></div>
          <div v-if="work.imdb"><div class="serif imdb">{{ work.imdb.toFixed(1) }}</div><small>IMDb</small></div>
        </div>
        <dl><template v-for="{ k, list } in crew" :key="k"><dt>{{ k }}</dt><dd><template v-for="(p, i) in list" :key="i">{{ i ? '、' : '' }}<button v-if="p.count > 1" class="who" :title="`看過 ${p.count} 部，點一下全部列出來`" @click="emit('person', p.name)">{{ p.text }}</button><template v-else>{{ p.text }}</template></template></dd></template><template v-for="[k, v] in facts" :key="k + v"><dt>{{ k }}</dt><dd>{{ v }}</dd></template></dl>
        <div v-if="times.length > 1" class="again">
          <h3>看了 {{ times.length }} 次</h3>
          <ol>
            <li v-for="(m, i) in times" :key="m.id" :aria-current="m.id === work.id || undefined">
              <span>第 {{ i + 1 }} 次</span><span>{{ dots(m.dates[0]) }}</span><span class="score">{{ score(m.rating) }}</span>
            </li>
          </ol>
        </div>
        <div v-if="work.note" class="note">
          <h3>心得</h3>
          <p class="warn">可能有劇透，還沒看過的話，看完再回來讀。</p>
          <div class="veil">
            <p :class="{ hidden: !revealed }" :aria-hidden="!revealed">{{ work.note }}</p>
            <button v-if="!revealed" @click="revealed = true"><span class="btn">點一下顯示心得</span></button>
          </div>
        </div>
        <button class="btn-line" style="margin-top: 26px" @click="box?.close()">關閉</button>
      </div>
    </div>
  </dialog>
</template>

<style scoped>
dialog { width: min(1000px, calc(100% - 40px)); max-width: none; max-height: calc(100dvh - 40px); padding: 0; border: 0; overflow: auto; overscroll-behavior: contain; background: #f6f7f7; color: var(--ink); }
dialog::backdrop { background: rgba(18, 32, 29, .66); }
.sheet { display: flex; flex-wrap: wrap; gap: 36px 52px; align-items: flex-start; padding: clamp(22px, 4vw, 48px); }
.art { flex: 0 1 300px; min-width: 180px; }
.info { flex: 1 1 380px; min-width: 0; }
h2 { font-size: clamp(34px, 5vw, 46px); line-height: 1.2; font-weight: 900; }
.meta { margin: 6px 0 22px; }
.pitch { margin-bottom: 20px; font: 700 20px/1.6 var(--serif); }
.scores { display: flex; gap: 36px; align-items: flex-end; margin-bottom: 22px; }
.scores small { display: block; margin-top: 8px; font-size: 14px; }
.mine { font-size: 78px; line-height: .95; }
.mine.none { font-size: 34px; }
.imdb { font-size: 32px; line-height: 1; }
dl { display: grid; grid-template-columns: 72px 1fr; gap: 9px 16px; border-top: 1px solid var(--ink); padding-top: 16px; }
dt { color: var(--muted); }
.who { text-align: left; text-decoration: underline; text-decoration-color: #9aa5a1; text-underline-offset: 4px; }
.who:hover { color: var(--red); }
.again { margin-top: 24px; border-top: 1px solid var(--ink); padding-top: 16px; }
ol { margin: 0; padding: 0; list-style: none; }
li { display: grid; grid-template-columns: 72px 1fr auto; gap: 16px; align-items: baseline; padding: 4px 0; color: var(--muted); }
li[aria-current] { color: var(--ink); font-weight: 700; }
li .score { font-size: 22px; }
.note { margin-top: 24px; border-top: 1px solid var(--ink); padding-top: 16px; }
h3 { font-size: 22px; margin-bottom: 8px; }
.warn { margin-bottom: 12px; font-size: 14px; font-weight: 700; color: var(--red); }
.veil { position: relative; min-height: 60px; }
.veil p { font: 400 18px/1.9 var(--serif); white-space: pre-line; overflow-wrap: anywhere; }
.veil p.hidden { filter: blur(7px); user-select: none; max-height: 240px; overflow: hidden; }
.veil button { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; width: 100%; background: rgba(246, 247, 247, .3); }
.veil .btn { display: inline-flex; align-items: center; }
</style>
