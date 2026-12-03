// 一鍵執行知識庫「上詳細新版 → 刪重複／無出處舊版 → 抽測驗證」
// 用法（PowerShell）：
//   node tools/clean-kb.mjs --dry-run      只預覽會匯入與刪除哪些檔案（不用密碼、不花額度）
//   $env:ADMIN_KEY="密碼"
//   node tools/clean-kb.mjs                正式執行（先匯入 8 張詳細主題卡，全部成功才刪 15 份舊重複檔，最後抽測 4 題）

import { readFileSync } from "node:fs";
import { parseTopics } from "./import-topics.mjs";

const API = "https://krbrxahyebnvjnxievjb.supabase.co/functions/v1/chat";

// 1. 本次新增／更新的 8 張詳細版主題卡（游泳池管理實施細則 35 段依指示保留詳細原文不動）
const TARGET_NEW_SOURCES = [
  "115新生入學手冊｜新生必辦事項總表與期限（自我檢核表）",
  "115新生入學手冊｜入學網路報到：網路註冊系統、上傳畢業證書與學生證照片",
  "115學年度國立東華大學校務行事曆｜115-1 學期（第 1 學期）校務行事曆完整日程（2026年8月～2027年1月）",
  "115學年度國立東華大學校務行事曆｜115-2 學期（第 2 學期）校務行事曆完整日程（2027年2月～7月）",
  "初次選課就上手與選課系統操作說明｜選課規定、13 種限修篩選模式與校核心初選科目數上限",
  "初次選課就上手與選課系統操作說明｜網路選課系統操作、預排課表、順位查詢、加簽與停修步驟",
  "115學年度企業管理學系學士班課程規劃表｜115 學年度企業管理學系學士班畢業學分、課程架構與管理學院基礎學程／企管核心學程",
  "115學年度企業管理學系專業選修學程｜115 學年度企業管理學系專業選修學程：策略與行銷學程、供應鏈與流通學程科目明細",
];

// 2. 新版匯入成功後，要刪除的 15 份重複／無官方網址／破碎雜訊舊來源
const OLD_SOURCES_TO_DELETE = [
  "東華大學新生社團參與規定與常見問題",
  "提醒防颱準備",
  "國立東華大學游泳池暨附屬設施借用辦法",
  "115學年度校務行事曆",
  "115學年度國立東華大學校務行事曆",
  "115學年度國立東華大學校務行事曆(線上版)",
  "初次選課就上手(課務組)",
  "選課系統操作說明(課務組)",
  "115學年度 企業管理學系學士班 課程規劃表",
  "115 學年度管理學院基礎學程",
  "115 學年度企業管理學系核心學程",
  "115學年度策略與行銷學程",
  "115學年度供應鏈與流通學程",
  "115-1學期註冊相關事項說明(註冊組公告)",
  "網路註冊系統說明(115-1)",
];

const VERIFY_QUESTIONS = [
  { q: "新生報到資料（畢業證書和身分證）最晚什麼時候要上傳？", any: [["8月27", "8 月 27", "8/27"]] },
  { q: "115-2 下學期什麼時候開學？網路加退選是什麼時候？", any: [["2月22", "2 月 22", "2/22", "02/22"]] },
  { q: "選課系統個人預排完成後會自動選入嗎？初選限修模式有幾種？", any: [["不會", "非正式選課"], ["13"]] },
  { q: "企管系學士班畢業要修幾學分？專業選修學程是哪兩個二選一？", any: [["128"], ["策略與行銷"], ["供應鏈與流通"]] },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function callApi(body) {
  const r = await fetch(API, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: "https://411332055.github.io" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(90_000),
  });
  const data = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, data };
}

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const allTopics = [
    ...parseTopics(readFileSync("tools/kb_handbook_115.md", "utf8")),
    ...parseTopics(readFileSync("tools/kb_topics_115.md", "utf8")),
  ];
  const docsToIngest = TARGET_NEW_SOURCES.map((name) => {
    const found = allTopics.find((d) => d.source === name);
    if (!found) throw new Error(`在本機原稿找不到主題卡：${name}`);
    return found;
  });

  console.log("=== 第一階段：準備匯入／更新的詳細版主題卡（共 " + docsToIngest.length + " 份）===");
  docsToIngest.forEach((d, i) => console.log(`  ${i + 1}. ${d.source}（${d.text.length} 字）`));
  console.log("\n=== 第二階段：新版成功後將刪除的重複／雜訊舊來源（共 " + OLD_SOURCES_TO_DELETE.length + " 份）===");
  OLD_SOURCES_TO_DELETE.forEach((s, i) => console.log(`  ${i + 1}. ${s}`));

  if (dryRun) {
    console.log("\n（目前為 --dry-run 預覽模式，未連線修改任何線上資料。）");
    return;
  }

  const key = process.env.ADMIN_KEY;
  if (!key) {
    console.error('\n請先在 PowerShell 設定管理密碼再執行：\n  $env:ADMIN_KEY="密碼"\n  node tools/clean-kb.mjs');
    process.exit(1);
  }

  console.log("\n開始第一階段：匯入 8 張詳細版主題卡…");
  for (const d of docsToIngest) {
    const res = await callApi({ action: "ingest", admin_key: key, source: d.source, text: d.text, audience: "public" });
    if (!res.ok) {
      console.error(`❌ 匯入失敗「${d.source}」：${res.data.error || res.status}。已中止，未刪除任何舊資料！`);
      process.exit(1);
    }
    console.log(`  ✅ 已匯入：${d.source}（${res.data.chunks} 段）`);
    await sleep(3000);
  }

  console.log("\n開始第二階段：查詢線上清單並刪除已被取代的舊來源…");
  const listRes = await callApi({ action: "list", admin_key: key });
  if (!listRes.ok) {
    console.error("❌ 無法取得來源清單：" + (listRes.data.error || listRes.status));
    process.exit(1);
  }
  const onlineSet = new Set((listRes.data.sources || []).map((x) => x.source));
  let deleted = 0;
  for (const oldSrc of OLD_SOURCES_TO_DELETE) {
    if (!onlineSet.has(oldSrc)) {
      console.log(`  ⚪ 線上已無此來源（跳過）：${oldSrc}`);
      continue;
    }
    const delRes = await callApi({ action: "delete", admin_key: key, source: oldSrc });
    if (delRes.ok) {
      deleted++;
      console.log(`  🗑️ 已刪除舊資料：${oldSrc}`);
    } else {
      console.log(`  ⚠️ 刪除失敗「${oldSrc}」：${delRes.data.error || delRes.status}`);
    }
    await sleep(600);
  }

  console.log(`\n已清理 ${deleted} 份舊來源。開始第三階段：抽測 ${VERIFY_QUESTIONS.length} 題確認回答品質…`);
  let pass = 0;
  for (const v of VERIFY_QUESTIONS) {
    const r = await callApi({ action: "chat", question: v.q, test: true, admin_key: key });
    const ans = String(r.data.answer || "");
    const ok = r.ok && v.any.every((g) => g.some((w) => ans.includes(w)));
    if (ok) pass++;
    console.log(`  ${ok ? "✅" : "⚠️"} ${v.q}`);
    if (!ok) console.log(`     回答摘要：${ans.replace(/\s+/g, " ").slice(0, 140)}…`);
    await sleep(5000);
  }
  console.log(`\n🎉 知識庫整理完成！抽測 ${pass}/${VERIFY_QUESTIONS.length} 題通過。`);
}

main();
