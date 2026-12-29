import type { WishItem } from './useSite'
import { togglePin } from '~/lib/shelf.mjs'

const FILE = 'data/watchlist.json'
const TOKEN = 'movie-site:github-token'

const same = (a: WishItem, b: WishItem) => a.type === b.type && a.id === b.id
// GitHub 用 base64 傳檔案內容，中文要先轉成 UTF-8
const encode = (s: string) => btoa(Array.from(new TextEncoder().encode(s), (c) => String.fromCharCode(c)).join(''))
const decode = (s: string) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), (c) => c.charCodeAt(0)))

const toItem = (w: WishItem): WishItem => ({ type: w.type, id: w.id, title: w.title, year: w.year, poster: w.poster, added: new Date().toISOString().slice(0, 10) })

class GitHubError extends Error { constructor(public status: number) { super(`GitHub ${status}`) } }

// 待看片單存在 GitHub 儲存庫裡。token 只留在這個瀏覽器，只會傳給 api.github.com。
export function useWatchlistRepo() {
  const { repo, branch } = useRuntimeConfig().public as { repo: string; branch: string }
  const token = ref('')
  const list = ref<WishItem[]>([])
  const connected = ref(false)
  let sha = ''
  let queue: Promise<unknown> = Promise.resolve()

  async function call(path: string, init: RequestInit = {}) {
    const res = await fetch(`https://api.github.com/repos/${repo}${path}`, {
      ...init,
      cache: 'no-store',
      headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token.value}`, 'X-GitHub-Api-Version': '2022-11-28' }
    })
    if (!res.ok) throw new GitHubError(res.status)
    return res.status === 204 ? null : res.json()
  }

  async function load() {
    try {
      const file = await call(`/contents/${FILE}?ref=${encodeURIComponent(branch)}`)
      sha = file.sha
      list.value = JSON.parse(decode(file.content) || '[]')
    } catch (err) {
      if (!(err instanceof GitHubError) || err.status !== 404) throw err
      // 檔案還沒建立也算正常；但如果連儲存庫都看不到，就是 token 不對
      await call('')
      sha = ''
      list.value = []
    }
  }

  const explain = (err: unknown) => {
    const status = err instanceof GitHubError ? err.status : 0
    if (status === 401) return 'token 無效或過期了，請重新產生一組。'
    if (status === 403 || status === 404) return 'token 沒有這個儲存庫的權限，請確認選對儲存庫，並開啟 Contents 和 Actions 的讀寫權限。'
    if (!status) return '連不上 GitHub，檢查一下網路再試。'
    return `GitHub 回應錯誤（${status}），等一下再試。`
  }

  async function connect(value: string) {
    token.value = value.trim()
    try {
      const info = await call('')
      if (!info.permissions?.push) throw new GitHubError(403)
      await load()
      remember.set(TOKEN, token.value)
      connected.value = true
    } catch (err) {
      token.value = ''
      throw new Error(explain(err))
    }
  }

  // 一次只送一個修改。如果別的裝置剛改過，就讀最新的片單再套用一次，不會互相蓋掉。
  function change(message: string, edit: (now: WishItem[]) => WishItem[]) {
    const job = queue.then(async () => {
      for (let tries = 0; ; tries++) {
        const next = edit(list.value)
        try {
          const res = await call(`/contents/${FILE}`, {
            method: 'PUT',
            body: JSON.stringify({ message, branch, content: encode(JSON.stringify(next, null, 2) + '\n'), ...(sha && { sha }) })
          })
          sha = res.content.sha
          list.value = next
          return
        } catch (err) {
          if (err instanceof GitHubError && (err.status === 409 || err.status === 422) && tries < 2) { await load(); continue }
          throw new Error(explain(err))
        }
      }
    })
    queue = job.catch(() => {})
    return job
  }

  return {
    repo, list, connected, connect,
    saved: () => remember.get(TOKEN, ''),
    disconnect() { remember.remove(TOKEN); token.value = ''; connected.value = false; list.value = [] },
    has: (w: WishItem) => list.value.some((x) => same(x, w)),
    add: (w: WishItem) => change(`待看片單：加入 ${w.title}`, (now) => now.some((x) => same(x, w)) ? now : [toItem(w), ...now]),
    // 一次加入多部只存一次，GitHub 上也只有一筆修改
    addMany: (ws: WishItem[]) => change(`待看片單：一次加入 ${ws.length} 部`, (now) => [
      ...ws.filter((w, i) => !now.some((x) => same(x, w)) && ws.findIndex((y) => same(y, w)) === i).map(toItem), ...now]),
    remove: (w: WishItem) => change(`待看片單：移除 ${w.title}`, (now) => now.filter((x) => !same(x, w))),
    pin: (w: WishItem) => change(`待看片單：${w.pinned ? '取消釘選' : '釘選'} ${w.title}`, (now) => togglePin(now, w) as WishItem[]),
    // 復原剛移除的：放回原本的位置，加入日期也不變
    restore: (item: WishItem, at: number) => change(`待看片單：復原 ${item.title}`, (now) => now.some((x) => same(x, item)) ? now : [...now.slice(0, at), item, ...now.slice(at)]),
    // 最近一次手動更新的狀態，用來在按鈕旁邊顯示進度
    async lastRebuild(): Promise<{ created: string; status: string; conclusion: string | null } | null> {
      try {
        const res = await call('/actions/workflows/deploy.yml/runs?event=workflow_dispatch&per_page=1')
        const run = res.workflow_runs?.[0]
        return run ? { created: run.created_at, status: run.status, conclusion: run.conclusion } : null
      } catch (err) { throw new Error(explain(err)) }
    },
    async rebuild() {
      try { await call('/actions/workflows/deploy.yml/dispatches', { method: 'POST', body: JSON.stringify({ ref: branch }) }) }
      catch (err) { throw new Error(explain(err)) }
    }
  }
}
