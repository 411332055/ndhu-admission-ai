// 匯入「依主題整理」的知識文件（tools/kb_handbook_115.md、tools/kb_topics_115.md）。
// 每個「## 」是一份文件；改了某一份只要重新匯入那一份（同名來源會自動覆蓋）。
//
// 用法（PowerShell）：
//   $env:ADMIN_KEY="管理密碼"
//   node tools/import-topics.mjs --list                          只列出會產生的來源名稱，不匯入
//   node tools/import-topics.mjs tools/kb_topics_115.md "轉系"     只匯入標題含「轉系」的那幾份
//   node tools/import-topics.mjs tools/kb_handbook_115.md          整份檔案全部匯入（23 份，約 2 分鐘）
//
// 注意：每次匯入都會清空學生端答案快取。12/21 16:00 到 12/22 報告結束不要執行。
// 每份間隔 3 秒，免費額度安全。

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const API = "https://krbrxahyebnvjnxievjb.supabase.co/functions/v1/chat";
const HANDBOOK_URL = "https://aa.ndhu.edu.tw/var/file/4/1004/attach/65/pta_154606_6615138_14778.pdf";

// 把 md 檔拆成 [{ source, text }]，格式和資料庫裡現有的完全一樣
export function parseTopics(md) {
  md = md.replace(/\r\n/g, "\n");
  const out = [];
  for (const sec of md.split("\n## ").slice(1)) {
    const [titleLine, ...rest] = sec.split("\n");
    const title = titleLine.trim();
    const body = rest.join("\n");
    const doc = body.match(/^文件：(.+)$/m)?.[1]?.trim();
    const url = body.match(/^網址：(\S+)/m)?.[1];
    const page = body.match(/^頁碼：(.+)$/m)?.[1]?.trim();
    const tag = body.match(/^分類：(.+?)｜關鍵字：(.+)$/m);
    if (!tag) throw new Error(`「${title}」缺少「分類：…｜關鍵字：…」行`);
    const content = body.replace(/^(文件|網址|分類|頁碼)：.*\n/gm, "").trim();
    if (doc && url) {
      out.push({ source: `${doc}｜${title}`, text: `${doc}｜${title}\n（原始網址:${url}）\n分類：${tag[1]}\n關鍵字：${tag[2]}\n\n${content}\n` });
    } else if (page) {
      out.push({ source: `115新生入學手冊｜${title}`, text: `115學年度學士班新生(含轉學生)入學手冊｜${title}\n（原始網址:${HANDBOOK_URL},${page}）\n分類：${tag[1]}\n關鍵字：${tag[2]}\n\n${content}\n` });
    } else throw new Error(`「${title}」需要「文件：＋網址：」或「頁碼：」`);
  }
  return out;
}

async function main() {
  const args = process.argv.slice(2);
  const list = args.includes("--list");
  const files = args.filter((a) => a.endsWith(".md"));
  const filter = args.find((a) => !a.startsWith("--") && !a.endsWith(".md"));
  const docs = (files.length ? files : ["tools/kb_handbook_115.md", "tools/kb_topics_115.md"])
    .flatMap((f) => parseTopics(readFileSync(f, "utf8")))
    .filter((d) => !filter || d.source.includes(filter));
  if (list || !files.length) {
    docs.forEach((d) => console.log(d.source));
    console.log(`\n共 ${docs.length} 份。${files.length ? "" : "要匯入請指定 .md 檔。"}`);
    return;
  }
  const key = process.env.ADMIN_KEY;
  if (!key) { console.error('請先設定管理密碼：$env:ADMIN_KEY="管理密碼"'); process.exit(1); }
  let ok = 0;
  for (const d of docs) {
    const r = await fetch(API, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://411332055.github.io" },
      body: JSON.stringify({ action: "ingest", admin_key: key, source: d.source, text: d.text, audience: "public" }),
      signal: AbortSignal.timeout(90_000),
    });
    const j = await r.json().catch(() => ({}));
    if (r.ok) { ok++; console.log(`✅ ${d.source}（${j.chunks ?? "?"} 段）`); }
    else console.log(`❌ ${d.source}：${j.error || r.status}`);
    await new Promise((res) => setTimeout(res, 3000));
  }
  console.log(`\n完成 ${ok}/${docs.length} 份`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
