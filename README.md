# 觀影紀錄

我看過的電影與影集、待看片單，還有「今晚看什麼」抽電影票。用 Nuxt 3 產生靜態網站，放在 GitHub Pages，沒有後端也沒有資料庫。

| 頁面 | 網址 | 內容 |
|---|---|---|
| 看過 | `/` | 最近的滿分、私藏的滿分、歷年觀賞 |
| 待看片單 | `/wish` | 想看的作品，和台灣哪個平台看得到 |
| 今晚看什麼 | `/tonight` | 給朋友用的：從我看過的高分作品，依平台、評分、類型、導演推薦一部，可以把票傳給別人；也能用片名查平台 |
| 年度回顧 | `/review` | 每月觀影量、最常看的類型和導演、和 IMDb 差最多的片 |
| 管理 | `/admin` | 新增、移除待看。不在選單上，要直接輸入網址 |

## 資料怎麼來

```
Notion（評分、心得）─┐
data/watchlist.json ─┼─ scripts/sync.mjs ─ data/generated/*.json ─ 靜態網站
TMDB（海報、平台）───┘
```

GitHub 每 4 小時自動跑一次；在 `/admin` 修改片單，或把程式推上 `main`，也會馬上重跑。

- **評分和心得**：照舊寫在 Notion。頁面裡的文字會**公開**顯示成心得（先模糊，點了才看得到）。
- **推薦的一句話**：在 Notion 頁面裡寫一行「推薦：……」，會直接印在電影票和作品介紹上，不會模糊。別寫到劇透。
- **最近最想看**：在 `/admin` 的片單按「釘選」，最多 5 部，會放在待看片單最上面。
- **文字都照 Notion**：片名、人名、獎項不會在程式裡改字，有錯字就到 Notion 改。同一個人的譯名要寫一樣，點人名才會全部列出來。
- **重看**：同片名、同年份的紀錄會合併成一部，日期都留著。片名加上「(1)」的會各自算一部，分數分開記。
- **海報配錯或沒有海報**：年份差超過一年的不會採用。同步時會列出找不到的作品，把 TMDB 編號加到 `data/tmdb-fixes.json` 就能指定。
- **待看 → 看過**：作品出現在 Notion 後，就會自動離開待看片單。
- **新上架標籤**：新上了訂閱或免費平台的，在待看片單掛 14 天「新上架」；要改天數在 `lib/arrivals.mjs`。
- **上架通知**：待看的作品新上了訂閱或免費平台，會自動開一則 issue 標記你，GitHub 就會寄 email（只能租借、購買的不算；剛加進片單的先記錄，不通知）。要測試的話，到 Actions 手動執行，勾選「寄一封測試的上架通知」。
- **待看片單的類型、導演、評分和劇情大意**：同步時從 TMDB 補，不用自己填。
- **抽票**：「我最推薦」和高分是指我給 4.5 以上，或 IMDb 8 以上。要改在 `lib/draw.mjs`；門檻調低的話，`scripts/sync.mjs` 的 `high` 也要一起改。
- **Notion 欄位名稱**：有改的話，改 `lib/library.mjs` 的 `fromNotion`。

## 在自己的電腦上看

```bash
npm install
npm run sync    # 讀 Notion 和 TMDB。第一次要讀每一頁的心得，大約 3 分鐘
npm run dev     # http://localhost:3000
```

`.env` 的欄位見 `.env.example`。Notion 連不上時，執行 `node check-notion.mjs` 檢查。

## 第一次部署

1. 在 GitHub 建一個**公開**的空儲存庫（免費方案的 Pages 需要公開）。
2. 儲存庫 Settings → Pages → Source 選 **GitHub Actions**。
3. Settings → Secrets and variables → Actions：
   - **Secrets** 分頁加三個：`NOTION_TOKEN`、`NOTION_MOVIE_DB`、`TMDB_API_KEY`
   - **Variables** 分頁加一個：`TMDB_PUBLIC_KEY`
4. 只推 `main`：

   ```bash
   git remote add origin https://github.com/你的帳號/儲存庫名稱.git
   git push -u origin main
   ```

   不要用 `git push --all`：`travel-backup` 分支是舊的旅遊版，裡面有帳目和照片，只留在自己電腦上。

5. 到 Actions 分頁看它跑完，網址會顯示在那裡。

`TMDB_PUBLIC_KEY` 會放進網頁，任何人都看得到，給訪客搜尋用。請另外申請一組，不要跟 `TMDB_API_KEY` 共用，被濫用時才能單獨換掉。

## 登入 /admin

到 GitHub → Settings → Developer settings → Fine-grained tokens 建一組：

- Repository access：只選這個儲存庫
- Permissions：**Contents** 和 **Actions** 都選 Read and write

把它貼進 `/admin`。它只存在那個瀏覽器，只會傳給 GitHub。換裝置要再貼一次；不用時按「中斷連線」。

## 小提醒

- 公開儲存庫如果 60 天沒有任何更新，GitHub 會暫停定時執行，到 Actions 分頁按一下就會恢復。
- 更新失敗時，網站會維持上一次成功的樣子。
- 平台資料來自 JustWatch（透過 TMDB），friDay影音、MyVideo、Hami Video 可能不完整。頁尾的來源標示是使用條款要求，不要拿掉。
- 「即將下架」的日期來自 JustWatch 網站自用的查詢介面（`lib/leaving.mjs`），一天查一次，片子的對照編號先存在 `data/justwatch-ids.json`，新加的片會自動補查，隔天才有日期。不是正式公開的 API，可能失效，自動查詢也可能不符合他們的使用條款。目前只有 HBO Max 和 Prime Video 有日期。查詢失敗會沿用上次的，連續 7 天失敗就不顯示，不影響網站其他部分。

## 測試

```bash
npm test
```
