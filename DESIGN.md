# 視覺設計說明（DESIGN）

東華大學入學行政 AI 助理的畫面規範：顏色、圖示、版面與元件。改前端畫面前先讀這份。

![手機版：淺色與夜色](design/mobile-themes.png)

## 1. 設計方向

- **兩套主題，一套元件**：淺色「晨光」與深色「夜色」用同一份元件樣式，差別只在 CSS 變數。改元件時不要再寫 `html[data-theme="dark"] …` 的專屬樣式，改變數就好。
- **預設夜色**：第一次打開是夜色；按右上角「淺色／夜色」切換後會記住（`localStorage` 的 `ndhu_theme`）。
- **風格關鍵字**：玫瑰粉＋暖橘漸層、玻璃卡片、膠囊按鈕、大圓角、線條圖示。
- **不用 emoji**：所有圖示都是本組自己畫的 SVG（見第 3 節），手機、電腦、各品牌瀏覽器看起來都一樣。

## 2. 顏色（CSS 變數，定義在 `docs/style.css`）

| 變數 | 用途 | 晨光（淺色） | 夜色（深色） |
| --- | --- | --- | --- |
| `--bg` | 頁面底色 | `#fbf5f7` 奶霜粉 | `#150b14` 深紫夜空 |
| `--card` | 卡片、對話泡泡 | `#ffffff` | `rgba(58,28,52,.72)` 玻璃 |
| `--surface` | 輸入框 | `#ffffff` | `#1f0f1c` |
| `--surface-2` | 次要底色 | `#fdf7f9` | `rgba(40,18,36,.6)` |
| `--glass` | 頂部導覽列 | 82% 白 | 78% 深紫 |
| `--text` | 內文 | `#2a1824` | `#fbeef4` |
| `--muted` | 次要文字 | `#7a6170` | `#d4b6c6` |
| `--green` | **主色**（變數名沿用舊版，實際是粉色） | `#d6336c` 玫瑰粉 | `#ff5d9e` 霓虹粉 |
| `--green-dark` | 強調文字、按鈕字 | `#8a1d4a` | `#ffd0e2` |
| `--green-soft` / `--green-tint` | 淡底色 | `#fde4ee` / `#fff2f7` | `#3b1d35` / `#2a1527` |
| `--gold` | 輔色（倒數、提醒） | `#e8792b` 暖橘 | `#ffad5c` |
| `--neon` | 品牌漸層：Logo、送出鍵、使用者泡泡、數字 | `#d6336c → #e2513f → #e07a1f` | `#ff5d9e → #ff8a6b → #ffb35c` |
| `--accent-rgb` | 主色的 RGB，寫透明度用：`rgba(var(--accent-rgb), .12)` | `214,51,108` | `255,93,158` |
| `--ink-rgb` | 陰影顏色 | `70,20,50` | `0,0,0` |
| `--warm-rgb` | 輔色 RGB | `232,121,43` | `255,173,92` |
| `--pill-bg` / `--pill-line` | 膠囊按鈕底色／邊框 | 淡粉／粉 16% | 深紫／粉 20% |
| `--glow` | 漸層元件的發光陰影 | 粉 22% | 粉 32% |
| `--link` | 連結與電話（高對比不換行） | `#9e1f50` | `#ff9cc4` |
| `--ios-rim` | 液態玻璃上緣內高光 | `rgba(255,255,255,.72)` | `rgba(255,255,255,.14)` |
| `--focus` | 鍵盤焦點外框 | 粉 28% 光圈 | 粉 35% 光圈 |

規則：

1. **不要寫死顏色**。需要透明度時用 `rgba(var(--accent-rgb), 透明度)`。只有漸層上的白字可以直接寫 `#fff`。
2. 新增變數時**淺色與夜色都要定義**（單元測試第 17 節會檢查主要變數）。
3. 文字對比：內文與底色至少 4.5:1；漸層按鈕上的白字一律用粗體。
4. 分類標籤（地圖藍、學費黃、生活紫、內部藍）是功能色，兩套主題各有一組，不要改成主色。

## 3. 自製圖示

![圖示組](design/icons.png)

- 檔案：`docs/icons.js`。載入後會在 `<body>` 開頭放一份隱藏的 SVG sprite。
- 規格：24×24 畫布、線寬 1.8、圓頭圓角、不填色，顏色跟著文字（`currentColor`）。
- 用法：
  - HTML：`<svg class="ic" aria-hidden="true"><use href="#i-calendar"/></svg>`
  - JavaScript：`ICON('calendar')`；放在文字後面的小箭頭用 `ICON('external', 'trail')`。
  - CSS 背景（對話頭像）：用 data URI 寫同一組路徑，例如 `.msg.bot::before`。
- `.ic` 預設 1.15em 大、右邊留 0.32em 跟文字隔開；只有圖示的按鈕（相機、麥克風、關閉）會自動拿掉間距。
- **新增圖示**：在 `icons.js` 的 `PATHS` 加一筆，名稱用英文小寫加連字號。用到不存在的名稱，單元測試會失敗。
- 每頁都要在其他程式之前載入 `icons.js`（測試會檢查）。

| 名稱 | 用在哪裡 |
| --- | --- |
| `cap` | 品牌 Logo、學生端、AI 頭像 |
| `chat-plus` `checklist` `calendar` `phone` `qr` `person` `moon` `sun` `logout` | 頂部功能列 |
| `pen` `coin` `map` `home` | 首頁四個主題分類 |
| `camera` `mic` `stop` `send` `x` | 輸入列、預覽、關閉 |
| `thumb-up` `thumb-down` `speaker` `copy` `share` `mail` | 回答下方的按鈕 |
| `doc` `bulb` `external` `link` | 資料來源、延伸問題、外部連結 |
| `folder` `lock` | 行政人員端、內部資料 |
| `book` `chart` `sliders` `target` `puzzle` `clock` `bolt` `shield` `alert` `refresh` `search` `image` `flame` `sparkle` `check` | 管理後台、狀態訊息、搜尋動畫 |

## 4. 版面

![電腦版](design/desktop-light.png)

### 頂部導覽列

```
[Logo] 標題                               [功能][功能][功能]…[淺色/夜色]
       副標
```

- 左邊「品牌」：40px 漸層圓角方塊 Logo＋標題（粗體）＋副標（小字）。太長會以「…」截斷，不會換行把版面撐亂。
- 右邊「功能列」：每個按鈕是「圖示＋文字」的膠囊（高 34px）。
- 內容最寬 1040px 置中，左右留白一致。最上方 3px 品牌漸層線。
- **手機（≤ 640px）**：品牌一行；學生端頂部收斂為 3 顆清爽膠囊（新對話／工具／淺夜切換），其餘功能分組收進 **iOS 底部抽屜（Bottom Sheet＋頂部 Grabber 橫條）**；彈窗統一從底部滑出；AI 回覆隱藏左側頭像以釋放閱讀寬度，並支援鍵盤彈出自動避讓與送出自動收起鍵盤。
- 導覽列高度會寫進 `--header-h`（`common.js` 的 `trackHeaderHeight`），行政端分頁列用它決定黏在哪裡。

![手機版：行政人員端與管理後台](design/mobile-staff-admin.png)

### 間距與圓角

| 項目 | 數值 |
| --- | --- |
| 卡片圓角 | 20px（淺色）／24px（夜色），泡泡 22px |
| 膠囊按鈕 | 999px 全圓 |
| 內容左右留白 | 電腦 20px、手機 12–14px |
| 按鈕最小可點範圍 | 34px（電腦）／手機 38px 以上 |
| 輸入框字體 | 至少 16px（iPhone 小於 16px 會自動放大畫面） |

## 5. 元件

| 元件 | 樣式重點 |
| --- | --- |
| AI 回答泡泡 | `--card` 底、細邊框、玻璃模糊；左邊漸層頭像（學生端畢業帽、行政端資料夾） |
| 使用者泡泡 | `--neon` 漸層、白字、發光陰影 |
| 主要按鈕 `button.primary` | `--neon` 漸層膠囊、白色粗體字 |
| 次要按鈕 `button.ghost` | `--pill-bg` 底、`--pill-line` 邊 |
| 資料來源 `.src-pill` | 膠囊，可點的後面有外部連結小圖示 |
| 主題分類 `.cat-tabs` | 膠囊群組；手機改成 2×2 |
| 期限提醒 `.deadline-banner` | 卡片；「今天截止」用漸層、其他用暖橘淡底 |
| 後台數字卡 `.kpi-card` | 上緣漸層線、大數字用漸層字 |
| 鍵盤焦點 | `--focus` 光圈，不用預設外框 |

## 6. 檢查方式

1. `node tools/check.js`：語法、版本號（改 `style.css`、`common.js`、`icons.js` 後三頁的 `?v=` 都要加 1）。
2. `node tools/test/unit.mjs`：第 17 節檢查「畫面上沒有 emoji」「用到的圖示都有畫」「icons.js 先載入」「兩套主題變數都有定義」。
3. `node tools/test/browser-test.mjs`：淺色／夜色 390px、淺色 360px 三頁不能有錯誤或左右超出。
4. 改完版面截圖手機（390px）與電腦（1280px）各一張，淺色夜色都要看。
