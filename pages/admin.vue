<script setup lang="ts">
import type { Wish, WishItem } from '~/composables/useSite'

useHead({ title: '新增待看｜觀影紀錄', meta: [{ name: 'robots', content: 'noindex' }] })
const site = useSite()
const gh = useWatchlistRepo()
const { query, results, message, enabled } = useTitleSearch()

const starting = ref(true) // 還在確認這個瀏覽器有沒有登入過
const busy = ref(false)
const entered = ref('')
const problem = ref('')
const notice = ref('')
const working = ref<string[]>([])

const PLATFORMS = ['Netflix', 'Disney+', 'HBO Max', 'CATCHPLAY+', 'KKTV', 'Prime Video', 'Apple TV+', 'friDay影音', 'MyVideo', 'Hami Video', 'LINE TV']
const mine = ref<string[]>([])
watch(mine, (v) => { if (!starting.value) remember.set('movie-site:my-platforms', v) })
const canWatch = (w: Wish) => streams(w.offers).filter((p) => mine.value.includes(p)).join('、')

async function signIn(token: string) {
  if (!token.trim()) { problem.value = '先貼上 GitHub token。'; return }
  busy.value = true
  problem.value = ''
  try { await gh.connect(token); entered.value = '' } catch (err) { problem.value = (err as Error).message }
  busy.value = false
}
onMounted(async () => {
  mine.value = remember.get<string[]>('movie-site:my-platforms', [])
  await nextTick()
  const saved = gh.saved()
  if (saved && gh.repo) await signIn(saved)
  starting.value = false
})

const key = (w: WishItem) => `${w.type}:${w.id}`
async function change(w: WishItem) {
  if (working.value.includes(key(w))) return
  const had = gh.has(w)
  working.value.push(key(w))
  notice.value = ''
  try {
    await (had ? gh.remove(w) : gh.add(w))
    notice.value = `${had ? '已移除' : '已加入'}「${w.title}」，公開頁面約一兩分鐘後更新。`
  } catch (err) { notice.value = (err as Error).message }
  working.value = working.value.filter((k) => k !== key(w))
}
async function rebuild() {
  try { await gh.rebuild(); notice.value = '已開始更新，約一兩分鐘後完成。' } catch (err) { notice.value = (err as Error).message }
}
const updated = computed(() => new Intl.DateTimeFormat('zh-TW', { timeZone: 'Asia/Taipei', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(site.updatedAt)))
</script>

<template>
  <div>
    <section v-if="!gh.connected.value" class="room">
      <div class="wrap">
        <SiteHeader />
        <div class="login">
          <h1>登入</h1>
          <p v-if="starting" class="lead" role="status">確認登入中…</p>
          <p v-else-if="!gh.repo" class="lead">這裡還沒設定 GitHub 儲存庫。<br>部署到 GitHub Pages 後，這一頁就能登入。</p>
          <form v-else @submit.prevent="signIn(entered)">
            <p class="lead">這一頁只有我能修改。<br>第一次使用，要先連線。</p>
            <label for="token">GitHub token</label>
            <input id="token" v-model="entered" type="password" autocomplete="off" spellcheck="false" aria-describedby="token-hint">
            <p id="token-hint" class="muted">只會存在這個瀏覽器，不要在公用電腦上輸入。</p>
            <button class="btn" :disabled="busy">{{ busy ? '連線中…' : '連線' }}</button>
            <p v-if="problem" class="problem" role="alert">{{ problem }}</p>
          </form>
        </div>
      </div>
      <div class="skirting" aria-hidden="true" />
    </section>

    <div v-else class="wrap desk">
      <SiteHeader />
      <div class="cols">
        <main>
          <h1 class="title">新增待看</h1>
          <label for="q" class="muted">搜尋電影或影集</label>
          <div class="search"><SearchIcon /><input id="q" v-model="query" type="search" autocomplete="off" placeholder="中文或原文片名" :disabled="!enabled"></div>
          <p class="notice" role="status">{{ notice || (query || !enabled ? message : '') }}</p>
          <div class="found">
            <div v-for="w in results" :key="key(w)" class="item">
              <span class="cover"><PosterImg :path="w.poster" :title="w.title" :size="185" decorative /></span>
              <div class="what">
                <strong>{{ w.title }}</strong><span class="muted">{{ join(w.year, kindOf(w)) }}</span>
                <span>{{ offerLine(w.offers) }}</span>
                <span v-if="canWatch(w)" class="can">我的 {{ canWatch(w) }} 可以直接看</span>
              </div>
              <button :class="gh.has(w) ? 'done' : 'btn'" :aria-pressed="gh.has(w)" :disabled="working.includes(key(w))" @click="change(w)">{{ working.includes(key(w)) ? '儲存中…' : gh.has(w) ? '已加入' : '加入待看' }}</button>
            </div>
          </div>
        </main>
        <aside>
          <section>
            <h2>待看片單，{{ gh.list.value.length }} 部</h2>
            <p class="muted">在 Notion 寫下評分後，會自動移到看過。</p>
            <div v-for="w in gh.list.value" :key="key(w)" class="row">
              <span class="thumb"><PosterImg :path="w.poster" :title="w.title" :size="92" decorative /></span><span class="t">{{ w.title }}</span>
              <button :aria-label="`移除${w.title}`" :disabled="working.includes(key(w))" @click="change(w)">移除</button>
            </div>
          </section>
          <section>
            <h2>我訂閱的平台</h2>
            <p class="muted">只存在這個瀏覽器，訪客看不到。</p>
            <label v-for="p in PLATFORMS" :key="p" class="check"><input v-model="mine" type="checkbox" :value="p">{{ p }}</label>
          </section>
          <section>
            <h2>網站更新</h2>
            <p class="muted">Notion 和平台資料每幾小時自動更新，上次是 {{ updated }}。</p>
            <button class="btn-line" @click="rebuild">現在更新</button>
            <button class="out" @click="gh.disconnect()">中斷連線</button>
          </section>
        </aside>
      </div>
      <SiteFooter platforms style="padding: 60px 0 0" />
    </div>
  </div>
</template>

<style scoped>
.login { display: flex; flex-wrap: wrap; gap: 40px 90px; align-items: center; padding: 60px 0 84px; }
.login h1 { flex: 1 1 340px; font-weight: 900; font-size: clamp(84px, 14vw, 184px); line-height: 1.1; white-space: nowrap; color: var(--green); }
.login form, .login > p { flex: 1 1 340px; max-width: 520px; margin: 0; }
.login .lead { margin: 0 0 28px; }
.login label { font-weight: 700; }
.login input { width: 100%; min-height: 56px; margin-top: 8px; padding: 0 18px; border: 0; background: #fff; font-size: 18px; }
#token-hint { margin: 10px 0 26px; font-size: 14px; }
.problem { margin-top: 16px; color: var(--red); font-weight: 700; }

.desk { padding-top: 18px; padding-bottom: 60px; }
.cols { display: flex; flex-wrap: wrap; gap: 56px 88px; padding-top: 40px; }
main { flex: 999 1 560px; min-width: 0; }
main > label { display: block; margin: 28px 0 8px; }
.notice { margin: 14px 0 18px; min-height: 25px; color: var(--red); font-weight: 700; }
.found { display: grid; gap: 28px; }
.item { display: flex; flex-wrap: wrap; gap: 14px 16px; align-items: center; }
.cover { flex: none; width: 76px; box-shadow: 0 12px 18px -9px rgba(18, 32, 29, .55); }
.what { flex: 1 1 120px; min-width: 0; }
.what > * { display: block; }
.what strong { font: 700 21px/1.4 var(--serif); }
.what .muted, .can { font-size: 14px; }
.can { font-weight: 700; color: var(--green); }
.done { min-height: 46px; padding: 0 16px; color: var(--muted); font-weight: 700; }
aside { flex: 1 1 300px; min-width: 0; display: grid; gap: 46px; align-content: start; padding-top: 18px; }
h2 { font-size: 26px; line-height: 1.35; font-weight: 700; }
aside .muted { margin: 4px 0 12px; font-size: 14px; }
.row { display: flex; align-items: center; gap: 14px; padding: 5px 0; }
.thumb { flex: none; width: 32px; }
.t { flex: 1; min-width: 0; }
.row button { min-height: 44px; padding: 0 4px; color: var(--muted); font-size: 14px; }
.check { display: flex; align-items: center; gap: 12px; min-height: 40px; }
.check input { width: 19px; height: 19px; margin: 0; accent-color: var(--green); }
.out { min-height: 44px; margin-left: 18px; padding: 0 4px; color: var(--muted); }
</style>
