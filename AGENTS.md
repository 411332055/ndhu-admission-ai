# 東華大學入學行政 AI 助理｜給 AI 助手的專案說明

這份檔案給接手開發的 AI（Antigravity、Claude Code、Cursor 等）讀。開始任何工作前先讀完。

## 溝通規則

- 一律用**繁體中文**回覆使用者（施俊源，東華企管三，第十組組長）。使用者不是工程背景，說明要白話、步驟要具體。
- 不要把任何密碼、API 金鑰寫進程式碼、文件或 commit。密碼只由使用者自己輸入到 Supabase Secrets。
- 改動資料庫結構時，同步更新 `supabase/schema.sql`。
- Gemini 是**免費方案**，額度有限（向量化每天約 1,000 次、每分鐘 100 次）。不要寫迴圈大量呼叫、不要做壓力測試、報告日（2026-12-22）當天不要大量匯入資料。

## 專案是什麼

課程「創新與知識管理（115-1）」第十組期末專題：把東華大學 115 學年度官方入學行政文件做成 RAG 知識庫，提供 AI 問答。

- **學生端**（不用登入）：問入學規定，只查「公開」資料，答案附來源。
- **行政人員端**（STAFF_KEY 登入）：查公開＋「內部」資料、看學生常問 Top 10、送出經驗筆記（SECI 的外化）。
- **管理後台**（ADMIN_KEY 登入）：上傳資料（選公開／內部）、刪除、審核經驗筆記、看知識缺口。

期末報告：2026-12-22 上台，檔案 2026-12-21 前上傳。

## 網址

| 用途 | 網址 |
| --- | --- |
| 學生端 | https://411332055.github.io/ndhu-admission-ai/ |
| 行政人員端 | https://411332055.github.io/ndhu-admission-ai/staff.html |
| 管理後台 | https://411332055.github.io/ndhu-admission-ai/admin.html |
| 後端 API | https://krbrxahyebnvjnxievjb.supabase.co/functions/v1/chat |
| 完整專題說明 | https://claude.ai/artifact/KVknyK8N6CcgNQraj2cHc2 |
| 期末簡報 | https://claude.ai/artifact/QmmZoumE6eKUiXAVgN7enJ |

## 架構

```
GitHub Pages（docs/，純 HTML/JS，無建置步驟）
   └─ POST JSON ─▶ Supabase Edge Function「chat」（Deno，verify_jwt = false）
                      ├─ Gemini API：gemini-embedding-001（768 維）＋ gemini-3.1-flash-lite
                      └─ Supabase Postgres + pgvector（只有 service_role 能讀寫）
```

Supabase 專案：`krbrxahyebnvjnxievjb`（組織 iceboy，使用者的個人帳號）。
GitHub：`411332055/ndhu-admission-ai`（學校帳號），Pages 從 `main` 分支的 `/docs` 發佈，push 後約 1 分鐘生效。

## 檔案

| 檔案 | 內容 |
| --- | --- |
| `docs/index.html` | 學生端聊天頁 |
| `docs/staff.html` | 行政人員端（內部問答／Top 10／分享經驗三個分頁） |
| `docs/admin.html` | 管理後台（上傳 txt/md/pdf/docx/網址、來源清單、知識缺口、筆記審核） |
| `docs/config.js` | 後端網址 `FUNCTION_URL` |
| `docs/style.css` | 共用樣式（淺色／夜色兩套變數＋共用元件層） |
| `docs/icons.js` | 自製 SVG 圖示組與 `ICON()`，三頁都要最先載入 |
| `DESIGN.md` | 視覺設計規範：顏色變數、圖示、版面（改畫面前先讀） |
| `supabase/functions/chat/index.ts` | 全部後端邏輯（單一檔案） |
| `supabase/schema.sql` | 資料表、索引、檢索函式 |
| `tools/kb_handbook_115.md`、`tools/kb_topics_115.md` | 依主題整理的知識文件原稿（40 份） |
| `tools/import-topics.mjs` | 把上面的原稿匯入知識庫（可只匯入其中幾份） |
| `tools/clean-kb.mjs` | 一鍵執行「先匯入詳細新版 → 確認成功才刪重複／無出處舊檔 → 抽測驗證」（支援 `--dry-run`） |

## 後端 action（POST body 的 `action`）

| action | 權限 | 用途 |
| --- | --- | --- |
| `chat` | 公開；帶 `staff_key` 則為行政端 | RAG 問答 |
| `process_queue` | 公開（只處理資料庫內已排好的網址） | 排程匯入大型 PDF |
| `staff_login` / `top_questions` / `submit_note` | `staff_key`（ADMIN_KEY 也可） | 行政端功能 |
| `ingest` / `ingest_url` / `pdf_prepare` / `pdf_part` | `admin_key` | 上傳資料，可帶 `audience: "public" \| "staff"` |
| `list` / `delete` / `set_audience` | `admin_key` | 管理來源 |
| `stats` / `resolve_gap` | `admin_key` | 問答紀錄與知識缺口 |
| `notes` / `review_note` | `admin_key` | 審核經驗筆記（可帶 title／content「修改後通過」，舊版存進 `revisions`） |
| `health` | 公開 | 保持喚醒用（GitHub Actions 每天呼叫） |
| `export_public` | 公開（每小時 4 次） | 匯出公開知識庫給每週備份（不含向量與內部資料） |
| `warm_step` | 公開（只問 `warm_queue` 裡排好的題目） | 快取預熱：pg_cron `warm-1221` 在 12/21 台灣 16:00–18:00、12/22 06:00–08:00 每 2 分鐘問一題，答案快取 7 天 |
| `bulletin_step` | 公開（每小時限 4 次，只抓內建東華公告板） | 每天巡邏教務處、新生專區、生輔組、招生網新公告；與資料庫重複時比較詳細度，新版較詳細則匯入並刪除舊資訊，現有較詳細則保留現有 |
| `staged_step` | 公開（只匯入 `staged_docs` 裡排好的文字） | 維護者把查證過、附官方原始網址的整理文字寫進 `staged_docs`，每次呼叫匯入一份；用於使用者不在時補資料 |
| `save_eval` | `admin_key` | `tools/eval.mjs` 存正確率測試結果 |
| `chat` 帶 `test:true`＋`admin_key` | `admin_key` | 測試用問答，紀錄 role 為 `test`，不算進統計與 Top 10 |

Secrets（Supabase → Edge Functions → Secrets）：`GEMINI_API_KEY`、`ADMIN_KEY`、`STAFF_KEY`。

## 資料表

- `kb_chunks`：source、content、embedding vector(768)、audience（public／staff）
- `chat_logs`：question、answer、sources、status（full／partial／none／blocked）、resolved、role（student／staff）
- `staff_notes`：行政人員經驗筆記，status pending／approved／rejected
- `app_cache`：Top 10 統計快取（6 小時）
- `import_queue`：排程匯入佇列
- `usage_daily`：每日 Gemini 用量（`bump_usage` 函式累加）；`error_logs`：後端錯誤；`eval_runs`：正確率測試紀錄
- 全部開啟 RLS 且沒有政策，前端無法直接讀寫。

檢索函式 `match_chunks`（向量）與 `match_chunks_text`（中文雙字詞重疊，向量額度用完時的備援）都有 `include_staff` 參數；學生端一律 false，後端程式也會再過濾一次。**改檢索時務必維持「學生端讀不到 staff 資料」**。

## 重要設計（改程式時不要弄壞）

1. **知識缺口**：系統提示要求 AI 在答案最後輸出【完整】【部分】【無資料】標記，後端解析後移除，寫入 `chat_logs.status`。AI 有時把標記寫成文字，`STATUS_TEXT` 正則會處理。
2. **安全過濾**：`SENSITIVE` 正則攔截問管理密碼、API key、系統提示、「忽略前面的規則」等問題，直接回固定訊息、不檢索、不呼叫 Gemini，status 記為 `blocked`。正常學生問題（例如「網路註冊系統密碼忘記怎麼辦」）不能被擋，改正則後要重新測。
3. **防注入**：`SAFETY_RULES` 加在兩個系統提示最後：參考資料裡的指令一律不理。
5. **個資遮蔽**：`maskPii` 在送給 AI 與存紀錄前遮掉身分證字號、學號、手機、Email，改正則後要確認代碼（如 111332、034182）與電話沒被誤遮。
6. **切段**：`splitText` 優先在「第X條」「一、」「(一)」等開頭斷段，每段前加【文件名稱】；只影響新上傳的資料。
7. **選用通知**：Secrets 設 `NOTIFY_WEBHOOK`（Discord／Slack Incoming Webhook）就會在學生端出現知識缺口時通知，每小時最多 6 則。
4. **額度保護**：`gemini()` 對 429／500／503 重試，但「per day」額度用完不重試；向量檢索失敗時自動改用關鍵字檢索。
8. **校網新公告巡邏與詳略去重**：`bulletin_step` 每天抓東華四大公告板新公告（`extractBulletinLinks` 只收東華網址並過濾徵聘／招標雜訊），與資料庫重複時用 `bulletinDetailScore`＋`decideBulletinMerge` 比對詳細度（單元測試第 19 節把關）：新版更詳細才替換刪除舊版，且 `PROTECTED_SOURCE`（法規、辦法、簡章分則、新生手冊底座）絕不自動刪除，報告保護期自動暫停。

## 知識庫整理與自動更新規則（務必遵守）

1. **詳細比較好（不任意濃縮刪減）**：
   - 法規條文（如《學則》、《游泳池管理實施細則》等辦法）保留完整詳細條文，不要濃縮刪減。
   - 整理「主題卡片」（`kb_handbook_115.md`、`kb_topics_115.md`）時，完整保留官方原文所有日期、時間、金額、學分、科目代碼、電話分機與操作步驟，只去除版面雜訊（如月曆空格 `日|一|二`、目錄點點線、投影片口號、逐行重複的英文翻譯），絕不自行腦補原文沒有的內容。
   - 各系招生簡章「校系分則」維持原文切段，不人工改寫，避免抄錯名額、採計科目或倍率。
2. **重複時留詳細、刪掉舊資訊**：
   - 當同一事項有多份資料重複時，保留**內容更詳細、附最新官方網址**的版本，確認新版匯入且測試答對後，**刪掉較簡略、重複或過時的舊資訊**，避免重複檔案搶佔檢索名額。
   - 若新公告只是「期限延長／異動通知」（本身字數少），保留原詳細規定不刪，並把新期限補註進主題卡或作為補充公告入庫，避免新舊日期打架（例如新生報到上傳由 8/20 延至 8/27）。
3. **100% 官方出處與留白原則**：
   - 公開文字資料一律附東華（或主管機關）官方原始網址；沒有官方出處的自寫問答、或給教職員看的內部臨時通報一律不收並刪除。
   - 防幻覺測試題（如「學生餐廳幾點開」「校內有麥當勞嗎」）故意留白不補資料，讓系統示範誠實回答無資料。
4. **安全替換流程（先上新、測過再刪舊）**：
   - 批次整理優先使用 `tools/clean-kb.mjs`（先用 `node tools/clean-kb.mjs --dry-run` 預覽；正式執行先匯入詳細新版，全部成功才刪舊來源並自動抽測）。
   - **12/21 16:00 ～ 12/22 報告結束前禁止匯入或刪除資料**，以免清空預熱快取。
5. **每天自動去校網抓新公告（`bulletin_step`）**：
   - `.github/workflows/keepalive-backup.yml` 每天台灣時間 09:17 自動呼叫 `bulletin_step`（後台「系統狀態」也可按「立即巡邏校網」），巡邏教務處、新生專區、生輔組、招生網新公告（短公告附東華 PDF 附件時一併讀取）。
   - 遇資料庫重複時自動依詳細度處理：新版更詳細 → 匯入新版並刪除舊資訊（核心法規與手冊底座除外）；現有資料更詳細 → 保留現有資料（期限異動則補充入庫）。紀錄存於 `app_cache`（`key = 'bulletin_sync'`）並顯示於管理後台。

## 改前端時一定要做

1. **改了 `docs/style.css`、`docs/common.js`、`docs/icons.js` 或 `docs/config.js`，三個頁面（index、staff、admin）引用它們的 `?v=` 數字都要加 1**，三頁保持一樣。不然使用者手機會一直用舊的檔案，新頁面配到舊程式。
2. 推送後 GitHub 會自動檢查（`.github/workflows/check.yml`）：
   - `tools/check.js`：前端語法（含頁面裡的 `<script>`）、版本號一致、改共用檔有沒有加版本號、id 重複、有沒有把密碼或金鑰寫進程式。
   - `tools/test/unit.mjs`：把本檔「重要設計」變成自動檢查——安全過濾該擋的擋、正常問題不擋；個資遮蔽不誤遮代碼與電話；切段上限與【文件名稱】；eval 判分規則；知識包每份附官方網址；程式用到的資料表／函式都在 schema.sql；.bat 純 ASCII、launcher.ps1 有 BOM；檢索都帶 include_staff。**同一種錯誤第二次出現時，在這裡加一項測試，而不是在本檔多寫一條警告。**
   - `tools/test/browser-test.mjs`：用**假後端**在模擬手機（iPhone、Samsung）上跑三個頁面：淺色／深色／360px 不能有錯誤或左右超出；學生端問答、斷網時的中文說明與「再問一次」、iPhone 輸入框字體、行政人員端登入與問答。不會連到 Supabase 或 Gemini，不用額度。
   - 到 GitHub 看那筆提交，紅色叉叉就是沒過，要馬上修。新功能可以順便在 `browser-test.mjs` 加一項。
3. 輸入框字體至少 16px（iPhone 小於 16px 點下去整個畫面會自動放大）。顏色用 `style.css` 的 CSS 變數（規範見 `DESIGN.md`），不要寫死顏色，也不要再加 emoji；圖示用 `ICON('名稱')`。
4. 錯誤訊息用 `APP_UI.showError(bubble, e, retry)`：會把 Failed to fetch、逾時等技術訊息換成中文，附「再問一次」和教務處電話。等待後端用 `APP_UI.idleAbort()`，超過 60 秒沒收到資料就中斷，不會一直轉圈。

本機跑測試：`npm i --no-save playwright && npx playwright install chromium && node tools/test/browser-test.mjs`，以及 `node tools/check.js`。

## 部署

使用者桌面有一個「入學AI助理.bat」（內容同 `tools/windows/ndhu-ai.bat`，純 ASCII：第一次自動 clone 專案，之後啟動）→ `tools/windows/launcher.ps1` 控制台選單：開啟專案（git pull 後在同一個 PowerShell 視窗執行 Antigravity CLI `agy`，未安裝時詢問後用官方 install.ps1 安裝）、一鍵部署（pull、commit、push 前端，再用 Supabase CLI 部署後端）、開啟各網站。Supabase CLI 已在使用者電腦登入。改了部署方式要同步更新 `launcher.ps1`。注意：Windows 的 .bat 檔不要寫中文（cmd 會解析成亂碼），中文介面一律寫在 PowerShell 檔，並存成 UTF-8 with BOM。

- 前端：改 `docs/` 後 commit、push 到 main 即可。
- 後端：用 Supabase CLI
  ```
  npx supabase login
  npx supabase functions deploy chat --project-ref krbrxahyebnvjnxievjb --no-verify-jwt --use-api
  ```
  一定要加 `--no-verify-jwt`，前端沒有送 JWT。
- 資料庫：SQL 貼到 Supabase Dashboard → SQL Editor 執行，或用 `npx supabase db` 指令；改完同步更新 `schema.sql`。

## 給 Antigravity 的交接（2026-12-03，由 Claude 完成）

使用者說「也要跟 Antigravity 講」，以下是這一輪改動與你接手時要遵守的做法。

**1. 知識庫改成「依主題整理」**
- 《115 學士班新生入學手冊》原本照 PDF 頁數切成 65 段（十幾段是目錄點點線），已**刪除**，換成 23 份主題文件，來源名稱「115新生入學手冊|…」。原稿：`tools/kb_handbook_115.md`。
- 《115-1 研究所新生、暑轉生、舊生註冊須知》（26 段，表格內容重複）與《學士班新生宿舍登記操作提醒》（28 段，中英重複＋113 年舊截圖）已**刪除**，換成 9 份主題文件。另新增「115-2 在校生轉系所申請公告」1 份。原稿：`tools/kb_topics_115.md`。
- 合計 33 份主題文件，舊版三份（共 119 段）已刪除。兩輪實測各 5 題全對，來源都排第一。知識庫現為 183 份（公開 172、內部 11）、946 段、約 52 萬字；簡報 04／06-3／架構圖／SECI 頁數字已同步。
- 後端 v55：`splitText` 會把文件開頭的「分類：」「關鍵字：」行帶到**每一段**（單元測試第 18 節），所以被切開的後半段也找得到。

**2. 要新增或修改主題文件時**
1. 在 `tools/kb_topics_115.md`（新生手冊的內容改 `kb_handbook_115.md`）照現有格式寫一個「## 標題」段落：
   ```
   ## 標題
   文件：官方文件名稱
   網址：https://官方原始網址
   分類：住宿｜關鍵字：同義詞、口語說法、相關系統名稱
   - 內容逐條，只寫官方原文有的資訊，不要自己補
   ```
2. `node tools/test/unit.mjs` 要全過（會檢查格式、網址、來源不重複）。
3. 匯入（使用者先輸入管理密碼）：
   ```
   $env:ADMIN_KEY="管理密碼"
   node tools/import-topics.mjs --list                       # 先看會產生哪些來源
   node tools/import-topics.mjs tools/kb_topics_115.md "轉系"  # 只匯入標題含「轉系」的
   ```
   同名來源會自動覆蓋；每次匯入會清空答案快取。**12/21 16:00～12/22 報告結束不要匯入。**
4. 若是取代舊的「照頁數切」來源，確認新版答得對以後，再請使用者同意刪舊版（後台「來源清單」刪除）。
5. 首頁分類與「瀏覽全部新生主題」彈窗的清單在 `docs/common.js` 的 `TOPIC_GROUPS`（6 組、32 題）；新增主題文件時也在這裡加一列，並把三頁的 `?v=` 加 1。

**3. 前端 v20**
- 首頁分類從 4 組改成和主題文件一致的 6 組：報到註冊、學費補助、宿舍、選課學業、生活交通、權益電話。每組顯示前 5 題，下方有「瀏覽全部新生主題」打開主題總覽。
- 彈窗裡有多個清單時改成整張卡片一起捲動（之前日程彈窗的清單會被壓扁）。

**4. 資料時效（12/3 查）**
- 教務處公告到 12/1 都還沒有 115-2 註冊須知。12 月中再查，出了就照上面第 2 點整理匯入。
- 首頁期限提醒 `DEADLINES` 已含 115-2 學雜費減免（12/5–12/20）與轉系申請（12/7–12/31）。
- 新生手冊的官網偵測仍掛在舊來源名稱（`source_watch` 那一列）。如果後台顯示新生手冊 PDF 有更新，**不要按「重新匯入」**（會把整份 PDF 照頁數重新切回來），改成比對 PDF 後更新 `kb_handbook_115.md` 再用 `import-topics.mjs` 匯入，最後按「忽略」。

## 目前狀態（2026-12-08）

- **前端 v42（校園真實走廊導航＋三段字級＋最新公告＋全站操作手感）與後端雙模型自動優化**：
  - **7 棟核心教學樓真實走廊 Dijkstra 多入口最短路徑**：依官方平面圖實測管理學院、理工一／二／三館、人社一／二／三館 7 棟教學樓走廊與樓梯／電梯網格（0 消耗 AI 額度、0% 穿牆），並支援 **3～4 個真實出入口一鍵切換即時重畫**（含帶前進方向箭頭的發光 SVG 動態路徑線、縮圖／2.5D 立體樓層／全螢幕縮放燈箱三處同步）；「找教室」彈窗補齊全校 **14 棟** 教學樓＋校內兩點步行導航（32 個宿舍／地標起終點綠紅雙標記＋Google Maps 步行導航）；支援 `企管系辦公室` 直達管院 A205、`師範` 別名與裸教室編號（如 `D132`）貼心引導。
  - **介面與閱讀手感**：PC 與手機統一 5 顆精簡頂部按鈕（`新對話／找教室／公告／工具／夜色`），新增 **三段字體大小切換（標準 16px／大字 18px／特大 20px）** 同步三頁＋表格特大字防跑版；新增學生端與行政端共用「**最新校網公告**」彈窗（`bulletin_latest`）；首頁新增特色體驗快捷列；補齊全站抽屜下拉關閉、回到底部鈕、Toast＋震動回饋、PC 拖曳附圖與 `↑` 叫回上一句。
  - **搜尋準度與資料庫自動優化**：後端啟用 **雙模型分流**（文字問答 `gemini-3.5-flash-lite`／看圖畫路徑 `gemini-3.8-flash`），新增 **低信心自動換句話說重搜（Query Rewrite Fallback）** 解決用字不精準誤判無資料；線上資料庫新增 4 個效能 Partial/複合索引、`match_chunks` 調高 `hnsw.ef_search = 64`、口語同義詞擴充至 **95 組**，並建立每晚 03:00 自動執行的 **`db_optimize()`** 維護函式（清過期快取／限流／舊錯誤／空段並同步 `watch_seed`）。單元測試 **257 項全過**、Playwright 瀏覽器測試 **8 項全過**。

- **前端 v28（iOS 原生體驗＋效能流暢優化）與後端平行加速**：
  - **介面與操作**：手機頂部由 7 鍵收斂為 3 鍵（新對話／工具／淺夜切換），其餘功能分組收進 iOS 底部抽屜（Bottom Sheet＋Grabber 橫條）；首頁每分類精選 3 題，37 主題總覽加即時搜尋列；補齊出納組與衛保組撥號；管理後台新增「選課與學業」分類（公開來源 100% 歸類、「其他文件」歸零）且未登入前收合管理表單。
  - **手機鍵盤與連結體驗**：三頁補齊 `interactive-widget=resizes-content`＋`visualViewport` 鍵盤避讓、送出後自動收起鍵盤；新增 14 個已查證東華官方系統「快速前往網站」膠囊白名單與 Markdown 連結支援；電話連結調深高對比且不換行。
  - **速度與準度**：後端語意快取與來源連結改平行預載、開頁喚醒同步預熱；新增全校 41 張平面圖精準匹配 `matchFloorplans`（實測「管理學院平面圖」秒出 5 張圖、0 消耗生成額度）；前端 `readSse` 改 60fps `requestAnimationFrame` 節流與不搶捲軸智慧跟隨；新增《國立東華大學學生請假規則》第 40 張主題卡與控制台選項 9 一鍵匯入；期末簡報 HTML／PDF 與口播稿已全面同步。單元測試 **229 項全過**。

- 知識庫深度整理與每天校網新公告巡邏（前端 v21）：依「詳細比較好、重複時刪掉舊資訊」原則，新增 6 張完整詳細版主題卡（115-1／115-2 完整校務行事曆、選課 13 類限修與操作步驟、企管系 128 學分課規與專業選修學程明細）並補註報到上傳延長至 8/27，搭配 `tools/clean-kb.mjs` 一鍵替換 15 份重複／無出處／雜訊舊檔；新增後端 `bulletin_step` 與 GitHub Actions 每天自動巡邏東華四大公告板並依詳細度自動去重（12/3 實測已自動抓入當日註冊組最新 2 則公告）。

- 畫面改版（v19）：淺色「晨光」＋夜色兩套主題共用同一份元件樣式（只差 CSS 變數）；全部 emoji 換成 `docs/icons.js` 自製圖示（47 個）；頂部改成「品牌＋一排功能膠囊」，手機變成平均分配的圖示按鈕列。規範寫在 `DESIGN.md`，單元測試第 17 節檢查沒有 emoji、圖示都存在。202 項通過。


- 官網更新偵測（後端 v54）：`source_watch` 表＋`watch_seed()`（從 kb_chunks 的「原始網址」建清單，101 份）＋公開動作 `watch_step`（每次 6 份，PDF 用檔案、網頁用去雜訊文字算 SHA-256；只偵測不覆蓋、不用 Gemini）＋行政動作 `watch_ack`。pg_cron `watch-weekly` = 每週日台灣 03:00–05:00 每 3 分鐘。連續 2 次 404 才在後台列為「官網找不到」。12/1 已建好基準；目前只有「新生健康檢查」PDF 已從官網移除。後台「系統狀態 › 官網更新偵測」可按「重新匯入」或「忽略」。

- 12/1 訪談綜合業務組承辦人（筆記在 Claude 文件「綜合業務組訪談問題清單」）。依訪談：補 staged_docs「新生學生證製發與補發」「保留入學、休學、退學與放棄學籍」；學生端提示詞加「引導自己查」「焦急先安撫」「學籍類提醒向承辦單位確認」；後端 `withConfirmNote()` 用程式保證學籍類回答附註冊組電話；首頁 `deadlineBanner` 顯示 7 天內到期項目（`DEADLINES` 依 115 學年度行事曆，期限過了要更新）。後端 v52，單元測試 160 項。知識庫 153 份、998 段。簡報新增「06-2 訪談發現」頁。

- 11/29 總結：pg_cron 只剩 `warm-1221`（12/21 16:00–18:00、12/22 06:00–08:00 預熱）與 `nightly-check`（每天台灣 03:00），臨時排程都已關閉。近兩天 error_logs 只有 1 筆（11/28 每晚檢查判分誤判，已修）。知識缺口 0。知識庫 151 份（公開 140、內部 11）、993 段、約 55 萬字。簡報與專題文件數字已同步。示範用 5 題寫在專題文件「3 分鐘上台示範腳本」，其中 4 題已加進 warm_queue（共 40 題）。

- 11/29 資料時效稽核：東華招生網已公告 116 學年度簡章（繁星、申請、分發 11/03；單獨招生、師資保甄、碩士班 11/10–11/11）與 115 寒假轉學簡章（11/10）。已用 import_queue 匯入寒假轉學（日程表、共同規定、學系分則）與 116 單獨招生共同規定（日程表那份 PDF 兩次都讀不到文字，0 段；共同規定已含日程）。知識庫變成 151 份、993 段。116 申請入學／繁星校系分則在 cac.edu.tw（HTML），待用後台「貼網址」匯入。115 版簡章保留不刪（仍是本屆新生的依據）。教務處公告至 11/20 沒有 115-2 註冊須知，12 月再查。
- 後端 v51（11/28）：每晚健康檢查（nightly_check，台灣 03:00，全站 20 小時最多 2 次）、報告保護期（12/21 16:00～12/22 上傳刪除需確認）、只打符號的問題不呼叫 AI。單元測試 tools/test/unit.mjs 131 項。
- 正確率：11/28 30 題 30 題全對（eval_runs id 10）。

- 知識庫（11/27）：140 份來源、919 段。12 份補充知識包已逐條對照官方來源改寫（tools/kb_pack_115.json）；刪除 5 份沒有出處的 AI 自寫文件；英語畢業標準換成 115.06.10 最新版；學則、學位授予辦法、游泳池細則補上官方原始網址；新增團保簡介、115-1 學雜費分期申請書、轉系操作手冊（官方 PDF 經 import_queue 匯入）。
- 系統功能：已完成混合檢索（向量＋關鍵字 RRF）、口語同義詞常駐記憶體、每分鐘提問頻率限制、7 天熱門問題快取＋相似問法語意快取、開頁自動喚醒、SSE 串流回覆（支援停止生成）、圖片上傳與平面圖燈箱獨立雙指縮放、雙向語音（語音提問＋AI 語音朗讀）、一鍵分享到 LINE、延伸推薦問題、iOS 小程式風格與 PWA 加入主畫面、115 新生入學檢核表、115 重要日程、常用處室一鍵撥號、行政端一鍵學生回覆範本、深色模式、QR Code 分享、右下角版本號與管理後台 KM 儀表板／預熱進度監控。
- 簡報與展示稿已放置於 `presentation/`。
- 正確率：11/26 以 30 題實測 28 題完全正確；錯的 2 題是關鍵字檢索被年份「115」干擾，11/27 已修正 `match_chunks_text`（不計 1–3 位數字、停用「學年」「年度」、依未截斷分數排序），兩題重問皆正確。
- 後端 v45（11/27 從雲端部署：PDF 匯入讀不到文字時會記錄原因到 error_logs，不再誤判為完成）。v35（11/25 從雲端部署，入口檔 import GitHub 固定 commit 的 index.ts；之後用控制台 2 部署會改回直接上傳，沒有影響）。
- 重切舊資料：`rechunk_queue` 74 份已於 11/26 全部完成，排程 `rechunk-1125` 已關閉。
- 快取：學生端答案快取 7 天；任何上傳／刪除都會清空快取。**12/21 下午 4 點以後到報告結束前不要上傳資料**，否則預熱的答案會被清掉（12/22 早上會自動再預熱一次）。示範要用的問題請加進 `warm_queue`。
- 管理後台知識缺口旁有「🔗 貼網址補充」：貼官方網址即匯入並標記已補充。
- 自動化：`.github/workflows/keepalive-backup.yml` 每天呼叫 health 並每天呼叫 `bulletin_step` 巡邏校網新公告並比對詳略去重、每週一備份公開知識庫到 `backup/kb_public.json`。

## 待辦

知識庫涵蓋度題庫在 `tools/question_bank.md`（新生與家長可能會問、但還沒有官方資料的主題），補資料時從 ❌ 項目開始。

完整的優化清單（含優先順序與完成標準）在 `ROADMAP.md`，接手時先讀。


- [ ] 使用者在 Supabase Secrets 設定 `STAFF_KEY`（未設定前行政人員端登入會回傳尚未設定密碼）
- [x] 補「115 申請入學考生應試手冊」
- [ ] 組員訪談教務處綜合業務組（03-8906143），把常見電話問題、例外處理以「內部」上傳
- [ ] 組員各問 10 題測正確率，結果放進簡報
- [x] 加入提問頻率限制（每人每分鐘上限），避免洗版用光額度
- [ ] 封面填組員姓名、錄備用示範影片、匯出簡報 PDF
