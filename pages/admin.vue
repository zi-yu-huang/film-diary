<script setup lang="ts">
import type { Wish, WishItem, Work } from '~/composables/useSite'
import { parseTitleList, findTitle } from '~/lib/tmdb.mjs'
import { watchedAs } from '~/lib/library.mjs'
import { findWish, MAX_PINS } from '~/lib/shelf.mjs'

useHead({ title: '新增待看｜觀影紀錄', meta: [{ name: 'robots', content: 'noindex' }] })
const site = useWish()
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

// 看過的加進來也不會出現在公開頁面，所以先提醒
const { library } = useLibrary()
const watched = (w: WishItem) => watchedAs(w, library) as Work | null
const verdict = (w: WishItem) => { const m = watched(w); return m ? (m.rating ? `看過，給 ${score(m.rating)}` : '看過') : '' }

// 右邊的片單：先列 10 部，其他的用找的
const SHORT = 10
const find = ref('')
const more = ref(false)
// 釘選的排最前面
const pins = computed(() => gh.list.value.filter((w) => w.pinned))
const found = computed(() => findWish([...pins.value, ...gh.list.value.filter((w) => !w.pinned)], find.value) as WishItem[])
const rowsShown = computed(() => (more.value ? found.value : found.value.slice(0, SHORT)))

// 移除之後可以復原，直到移除下一部或關掉
const removed = ref<{ item: WishItem; at: number } | null>(null)
const undoing = ref(false)
const undoNote = ref('')
async function undo() {
  if (!removed.value || undoing.value) return
  const { item, at } = removed.value
  undoing.value = true
  undoNote.value = ''
  try { await gh.restore(item, at); removed.value = null; notice.value = `「${item.title}」放回片單了。` } catch (err) { undoNote.value = (err as Error).message }
  undoing.value = false
}

const key = (w: WishItem) => `${w.type}:${w.id}`
async function change(w: WishItem) {
  if (working.value.includes(key(w))) return
  const had = gh.has(w)
  working.value.push(key(w))
  notice.value = ''
  const at = gh.list.value.findIndex((x) => key(x) === key(w))
  const item = gh.list.value[at]
  try {
    await (had ? gh.remove(w) : gh.add(w))
    if (had && item) { removed.value = { item, at }; undoNote.value = '' }
    else notice.value = `已加入「${w.title}」，公開頁面約一兩分鐘後更新。`
  } catch (err) { notice.value = (err as Error).message }
  working.value = working.value.filter((k) => k !== key(w))
}
const pinNote = ref('')
async function pin(w: WishItem) {
  if (working.value.includes(key(w))) return
  pinNote.value = ''
  if (!w.pinned && pins.value.length >= MAX_PINS) { pinNote.value = `最多釘選 ${MAX_PINS} 部，先取消一部再加。`; return }
  working.value.push(key(w))
  try { await gh.pin(w) } catch (err) { pinNote.value = (err as Error).message }
  working.value = working.value.filter((k) => k !== key(w))
}
// ---- 一次加入多部：貼一串片名，查好之後一次存 ----
const tmdbKey = useRuntimeConfig().public.tmdbKey as string
const MAX = 50
interface Row { query: string; year: string; hits: WishItem[]; pick: number; state: 'loading' | 'done' | 'error' }
const bulkText = ref('')
const rows = ref<Row[]>([])
const finding = ref(false)
const saving = ref(false)
const bulkNote = ref('')
const picked = (r: Row) => (r.pick >= 0 ? r.hits[r.pick] : undefined)
const chosen = computed(() => rows.value.map(picked).filter((w): w is WishItem => !!w && !gh.has(w) && !watched(w))
  .filter((w, i, all) => all.findIndex((x) => key(x) === key(w)) === i))

async function bulkFind() {
  const list = parseTitleList(bulkText.value)
  if (!list.length) { bulkNote.value = '先貼上片名，一行一部。'; return }
  bulkNote.value = list.length > MAX ? `一次最多查 ${MAX} 部，先查前 ${MAX} 部。` : ''
  rows.value = list.slice(0, MAX).map((t) => ({ ...t, hits: [], pick: -1, state: 'loading' as const }))
  finding.value = true
  let next = 0
  // 同時查 3 部，不會一下子把 TMDB 的額度用完
  const worker = async () => {
    while (next < rows.value.length) {
      const r = rows.value[next++]
      try { r.hits = await findTitle(r, tmdbKey); r.pick = r.hits.length ? 0 : -1; r.state = 'done' } catch { r.state = 'error' }
    }
  }
  await Promise.all([worker(), worker(), worker()])
  finding.value = false
}
async function bulkSave() {
  const items = chosen.value
  if (!items.length) return
  saving.value = true
  bulkNote.value = ''
  try {
    await gh.addMany(items)
    bulkNote.value = `已加入 ${items.length} 部，公開頁面約一兩分鐘後更新。`
    rows.value = []
    bulkText.value = ''
  } catch (err) { bulkNote.value = (err as Error).message }
  saving.value = false
}

// 「現在更新」：按下後鎖住按鈕，每 10 秒問一次 GitHub，進度直接顯示在按鈕旁邊
const rebuilding = ref(false)
const rebuildNote = ref('')
let polling: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => clearTimeout(polling))
async function rebuild() {
  if (rebuilding.value) return
  rebuilding.value = true
  rebuildNote.value = '送出中…'
  const since = Date.now() - 15000
  try { await gh.rebuild() } catch (err) { rebuildNote.value = (err as Error).message; rebuilding.value = false; return }
  rebuildNote.value = '已送出，等 GitHub 開始…'
  const started = Date.now()
  const check = async () => {
    try {
      const run = await gh.lastRebuild()
      const mine = run && Date.parse(run.created) >= since ? run : null
      if (mine?.status === 'completed') {
        rebuildNote.value = mine.conclusion === 'success' ? '更新完成，重新整理網站就看得到。' : mine.conclusion === 'cancelled' ? '這次更新被後來的更新取代了，不用再按。' : '更新失敗，網站維持上一次的樣子。可以等一下再試。'
        rebuilding.value = false
        return
      }
      if (mine) rebuildNote.value = mine.status === 'in_progress' ? '更新中，大約一兩分鐘…' : '排隊中，前面還有更新在跑…'
    } catch { /* 查進度失敗不影響更新本身，下次再問 */ }
    if (Date.now() - started > 10 * 60 * 1000) { rebuildNote.value = '還沒跑完，可以到 GitHub 的 Actions 分頁看進度。'; rebuilding.value = false; return }
    polling = setTimeout(check, 10000)
  }
  polling = setTimeout(check, 5000)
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
              <span v-if="watched(w) && !gh.has(w)" class="done seen">{{ verdict(w) }}</span>
              <button v-else :class="gh.has(w) ? 'done' : 'btn'" :aria-pressed="gh.has(w)" :disabled="working.includes(key(w))" @click="change(w)">{{ working.includes(key(w)) ? '儲存中…' : gh.has(w) ? '已加入' : '加入待看' }}</button>
            </div>
          </div>

          <section class="bulk">
            <h2>一次加入多部</h2>
            <label for="bulk" class="muted">一行一部片名。同名的片可以在後面加年份，例如「沙丘 (2021)」</label>
            <textarea id="bulk" v-model="bulkText" rows="6" spellcheck="false" :disabled="!enabled || finding" placeholder="讓子彈飛&#10;寄生上流&#10;沙丘 (2021)" />
            <button class="btn-line" :disabled="!enabled || finding || !bulkText.trim()" @click="bulkFind">{{ finding ? '查詢中…' : '查詢這些片' }}</button>
            <div v-if="rows.length" class="picks">
              <div v-for="(r, i) in rows" :key="i" class="match" :class="{ off: !picked(r) || gh.has(picked(r)!) || watched(picked(r)!) }">
                <span class="thumb"><PosterImg v-if="picked(r)" :path="picked(r)!.poster" :title="picked(r)!.title" :size="92" decorative /></span>
                <div class="what">
                  <span class="muted">{{ r.query }}{{ r.year ? `（${r.year}）` : '' }}</span>
                  <span v-if="r.state === 'loading'">查詢中…</span>
                  <span v-else-if="r.state === 'error'" class="bad">查不到資料，等一下再試試</span>
                  <span v-else-if="!r.hits.length" class="bad">找不到，試試原文片名</span>
                  <template v-else>
                    <select v-model="r.pick" :aria-label="`「${r.query}」要加入哪一部`">
                      <option v-for="(h, j) in r.hits" :key="key(h)" :value="j">{{ h.title }}（{{ join(h.year, kindOf(h)) }}）</option>
                      <option :value="-1">不加入</option>
                    </select>
                    <span v-if="picked(r) && gh.has(picked(r)!)" class="muted">已經在片單裡</span>
                    <span v-else-if="picked(r) && watched(picked(r)!)" class="muted">{{ verdict(picked(r)!) }}，不會加入</span>
                  </template>
                </div>
              </div>
            </div>
            <button v-if="rows.length && !finding" class="btn" :disabled="!chosen.length || saving" @click="bulkSave">{{ saving ? '儲存中…' : chosen.length ? `全部加入（${chosen.length} 部）` : '沒有要加入的片' }}</button>
            <p class="notice" role="status">{{ bulkNote }}</p>
          </section>
        </main>
        <aside>
          <section>
            <h2>網站更新</h2>
            <p class="muted">Notion 和平台資料每幾小時自動更新，上次是 {{ updated }}。</p>
            <button class="btn-line" :disabled="rebuilding" @click="rebuild">{{ rebuilding ? '更新中…' : '現在更新' }}</button>
            <button class="out" @click="gh.disconnect()">中斷連線</button>
            <p class="rebuild-note" role="status">{{ rebuildNote }}</p>
          </section>
          <section>
            <h2>待看片單，{{ gh.list.value.length }} 部</h2>
            <p class="muted">在 Notion 寫下評分後，會自動移到看過。釘選的會放在片單最上面的「最近最想看」，最多 {{ MAX_PINS }} 部。</p>
            <p v-if="pinNote" class="problem" role="alert">{{ pinNote }}</p>
            <input v-if="gh.list.value.length > SHORT" v-model="find" class="filter" type="search" aria-label="在待看片單裡找" placeholder="找片名">
            <p v-if="find && !found.length" class="muted">片單裡沒有這部。</p>
            <div v-for="w in rowsShown" :key="key(w)" class="row">
              <span class="thumb"><PosterImg :path="w.poster" :title="w.title" :size="92" decorative /></span><span class="t">{{ w.title }}</span>
              <button :class="{ pinned: w.pinned }" :aria-label="`釘選${w.title}`" :aria-pressed="!!w.pinned" :disabled="working.includes(key(w))" @click="pin(w)">{{ w.pinned ? '已釘選' : '釘選' }}</button>
              <button :aria-label="`移除${w.title}`" :disabled="working.includes(key(w))" @click="change(w)">{{ working.includes(key(w)) ? '儲存中…' : '移除' }}</button>
            </div>
            <button v-if="found.length > SHORT" class="toggle" @click="more = !more">{{ more ? `只列最近 ${SHORT} 部` : `列出全部 ${found.length} 部` }}</button>
          </section>
          <section>
            <h2>我訂閱的平台</h2>
            <p class="muted">只存在這個瀏覽器，訪客看不到。</p>
            <label v-for="p in PLATFORMS" :key="p" class="check"><input v-model="mine" type="checkbox" :value="p">{{ p }}</label>
          </section>
        </aside>
      </div>
      <div v-if="removed" class="undo" role="status">
        <span>{{ undoNote || `已移除「${removed.item.title}」` }}</span>
        <button :disabled="undoing" @click="undo">{{ undoing ? '復原中…' : '復原' }}</button>
        <button class="shut" aria-label="關閉提示" @click="removed = null">關閉</button>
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
.found { display: grid; grid-template-columns: minmax(0, 1fr); gap: 28px; }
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
.row .pinned { color: var(--red); font-weight: 700; }
.check { display: flex; align-items: center; gap: 12px; min-height: 40px; }
.check input { width: 19px; height: 19px; margin: 0; accent-color: var(--green); }
.bulk { margin-top: 64px; padding-top: 40px; border-top: 1px solid rgba(18, 32, 29, .14); }
.bulk > label { display: block; margin: 6px 0 10px; font-size: 14px; }
.bulk textarea { display: block; width: 100%; padding: 14px 18px; border: 0; background: #fff; font: 400 17px/1.6 var(--sans); resize: vertical; }
.bulk > button { margin-top: 16px; }
.picks { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; margin-top: 26px; }
.match { display: flex; align-items: center; gap: 14px; }
.match.off { opacity: .55; }
.match .thumb { width: 44px; min-height: 1px; }
.match select { max-width: 100%; min-height: 40px; margin-top: 2px; font: 700 16px var(--serif); }
.bad { color: var(--red); font-size: 14px; font-weight: 700; }
.rebuild-note { margin-top: 10px; min-height: 22px; font-size: 14px; font-weight: 700; color: var(--green); }
.seen { display: inline-flex; align-items: center; color: var(--red); }
.filter { width: 100%; min-height: 44px; margin-bottom: 8px; padding: 0 14px; border: 0; background: #fff; }
.toggle { min-height: 44px; margin-top: 6px; text-decoration: underline; text-underline-offset: 6px; }
.undo { position: fixed; z-index: 2; left: 50%; bottom: 20px; transform: translateX(-50%); display: flex; align-items: center; gap: 8px 20px; width: max-content; max-width: calc(100% - 32px); padding: 8px 20px; background: var(--green); color: #fff; }
.undo button { flex: none; min-height: 44px; font-weight: 700; text-decoration: underline; text-underline-offset: 5px; }
.undo .shut { font-weight: 400; text-decoration: none; color: var(--muted-on-green); }
.undo :focus-visible { outline-color: #fff; }
.out { min-height: 44px; margin-left: 18px; padding: 0 4px; color: var(--muted); }
</style>
