// 東華大學入學行政 AI 助理｜免費 Gmail 公告推播橋接腳本（Google Apps Script）
//
// 【3 分鐘啟用步驟】
// 1. 打開 https://script.google.com/ → 按「新專案」
// 2. 把下面全部程式碼貼進去，把 MY_SECRET 改成你自己設的一串英文數字（例如 ndhu2026mail）
// 3. 右上角按「部署」→「新增部署作業」→ 類型選「網頁應用程式」
//    - 執行身分：我（你的 Google 帳號）
//    - 誰可以存取：所有人
//    → 按「部署」→ 同意 Gmail 寄信授權 → 複製產生的「網頁應用程式網址」（https://script.google.com/macros/s/.../exec）
// 4. 到 Supabase Secrets（https://supabase.com/dashboard/project/krbrxahyebnvjnxievjb/functions/secrets）新增兩筆：
//    - MAIL_WEBHOOK        = 剛才複製的網頁應用程式網址
//    - MAIL_WEBHOOK_SECRET = 跟下面 MY_SECRET 一樣的字串
// 5. 回到管理後台按「立即推播最新公告給所有訂閱者」即可現場測試寄信！

const MY_SECRET = "請改成自訂密鑰"; // 請與 Supabase Secrets 的 MAIL_WEBHOOK_SECRET 設成相同

function doPost(e) {
  try {
    const data = JSON.parse(e.postData.contents || "{}");
    if (MY_SECRET && data.secret !== MY_SECRET) {
      return ContentService.createTextOutput(JSON.stringify({ ok: false, error: "unauthorized" }))
        .setMimeType(ContentService.MimeType.JSON);
    }
    const to = String(data.to || "").trim();
    const subject = String(data.subject || "東華最新校網公告").trim();
    const htmlBody = String(data.html || "").trim();
    if (!to || !htmlBody) {
      return ContentService.createTextOutput(JSON.stringify({ ok: false, error: "missing fields" }))
        .setMimeType(ContentService.MimeType.JSON);
    }
    GmailApp.sendEmail(to, subject, "請使用支援 HTML 的信箱檢視東華最新校網公告。", {
      htmlBody: htmlBody,
      name: "東華大學入學行政 AI 助理",
    });
    return ContentService.createTextOutput(JSON.stringify({ ok: true }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}
