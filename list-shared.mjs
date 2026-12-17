// 列出這個 integration 目前「看得見」的所有頁面與資料表
// 授權後執行這支，就能直接拿到正確的 ID，不用自己從網址複製
import { Client } from '@notionhq/client'
import { readFileSync } from 'node:fs'

for (const line of readFileSync('.env', 'utf8').split('\n')) {
  const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/)
  if (m) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '')
}

const notion = new Client({ auth: process.env.NOTION_TOKEN })
const plain = (arr) => arr?.map((t) => t.plain_text).join('') || '(無標題)'

const res = await notion.search({ page_size: 100 })

if (res.results.length === 0) {
  console.log('目前 integration 看不到任何內容。')
  console.log('請到你的 Notion 頁面右上角 ⋯ → Connections → 加入 integration「u」。')
  process.exit(0)
}

console.log(`integration 目前看得到 ${res.results.length} 個項目：\n`)

for (const item of res.results) {
  if (item.object === 'database') {
    console.log(`📊 [資料表] ${plain(item.title)}`)
    console.log(`   ID: ${item.id.replace(/-/g, '')}`)
    console.log(`   欄位: ${Object.keys(item.properties).join('、')}`)
  } else {
    const tk = Object.keys(item.properties || {}).find((k) => item.properties[k].type === 'title')
    const inDb = item.parent?.type === 'database_id'
    console.log(`📄 [${inDb ? '資料表內的頁面' : '獨立文章'}] ${plain(item.properties?.[tk]?.title)}`)
    console.log(`   ID: ${item.id.replace(/-/g, '')}`)
    if (inDb) console.log(`   所屬資料表: ${item.parent.database_id.replace(/-/g, '')}`)
  }
  console.log()
}
