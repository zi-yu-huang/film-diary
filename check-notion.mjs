// 檢查 Notion 連線與欄位設定是否正確
// 用法：node check-notion.mjs
import { Client } from '@notionhq/client'
import { readFileSync } from 'node:fs'

// 簡單讀取 .env
try {
  for (const line of readFileSync('.env', 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/)
    if (m) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '')
  }
} catch {
  console.error('❌ 找不到 .env 檔案。先執行：cp .env.example .env')
  process.exit(1)
}

const token = process.env.NOTION_TOKEN
if (!token || token.startsWith('secret_xxx')) {
  console.error('❌ NOTION_TOKEN 還沒填。到 https://www.notion.so/my-integrations 取得。')
  process.exit(1)
}
console.log(`✅ Token 已讀取（${token.slice(0, 7)}…）`)

const notion = new Client({ auth: token })

// 先確認 token 本身有效，才不會把「token 壞掉」誤判成「database 沒授權」
try {
  const me = await notion.users.me()
  console.log(`✅ Token 有效，integration 名稱：${me.name || '(未命名)'}\n`)
} catch (err) {
  console.error(`❌ Token 無效：${err.code || ''} ${err.message}`)
  console.error('   請回 https://www.notion.so/my-integrations 重新複製一次。')
  process.exit(1)
}

const databases = [
  ['電影', process.env.NOTION_MOVIE_DB]
]

let allOk = true
let connected = 0
let missing = 0

for (const [label, id] of databases) {
  if (!id) {
    missing++
    console.log(`⚠️  ${label}：database ID 沒填，會顯示範例資料\n`)
    continue
  }

  try {
    const db = await notion.databases.retrieve({ database_id: id })
    const title = db.title?.map((t) => t.plain_text).join('') || '(無標題)'
    const res = await notion.databases.query({ database_id: id, page_size: 3 })
    connected++

    console.log(`✅ ${label}：「${title}」 共讀到 ${res.results.length > 0 ? '' : '0 筆，'}資料`)
    console.log(`   欄位：${Object.keys(db.properties).join('、')}`)

    if (res.results[0]) {
      const p = res.results[0].properties
      const titleKey = Object.keys(p).find((k) => p[k].type === 'title')
      const sample = p[titleKey]?.title?.map((t) => t.plain_text).join('') || '(空白)'
      console.log(`   第一筆：${sample}`)
      console.log(`   封面圖：${res.results[0].cover ? '有' : '無（卡片會顯示灰底）'}`)
    }
    console.log()
  } catch (err) {
    allOk = false
    if (err.code === 'object_not_found') {
      console.log(`❌ ${label}：找不到這個 database`)
      console.log(`   八成是還沒授權 —— 到該 database 右上角 ⋯ → Connections → 加入你的 integration`)
    } else if (err.code === 'validation_error') {
      console.log(`❌ ${label}：database ID 格式不對（應該是 32 個字元）`)
      console.log(`   目前填的是：${id}`)
    } else {
      console.log(`❌ ${label}：${err.code || ''} ${err.message}`)
    }
    console.log()
  }
}

if (!allOk) {
  console.log('❌ 有連線失敗的項目，請見上方訊息。')
} else if (connected === 0) {
  console.log('⚠️  Token 沒問題，但 NOTION_MOVIE_DB 還沒填 —— 網站目前仍會顯示範例資料。')
  console.log('   請把 database 網址裡那 32 字元填進 .env。')
} else if (missing > 0) {
  console.log(`✅ ${connected} 個 database 連上了，另外 ${missing} 個還沒填，那幾頁會顯示範例資料。`)
} else {
  console.log('✅ 全部通過，可以執行 npm run dev 了。')
}
