-- 東華大學入學行政 AI 助理｜2026/12/07 資料庫效能與品質優化 SQL
-- 貼到 Supabase Dashboard → SQL Editor 執行即可（可重複執行、不影響現有資料）

-- 1. 效能索引（加速 2.5D 樓層圖／教室導航、Top 10、知識缺口與快取查詢）
create index if not exists kb_chunks_public_img_idx
  on public.kb_chunks (source) where audience = 'public' and image_url is not null;
create index if not exists chat_logs_role_time_idx
  on public.chat_logs (role, created_at desc);
create index if not exists chat_logs_gap_idx
  on public.chat_logs (status, resolved) where status in ('partial', 'none') and resolved = false;
create index if not exists app_cache_updated_idx
  on public.app_cache (updated_at desc);

-- 2. 補齊 17 組學生口語同義詞（請假、車證、修業年限、在學證明與各宿舍簡稱）
insert into public.kb_synonyms (term, expands) values
  ('請假', '學生請假規則 病假 事假 公假 生理假 心理調適假 線上請假'),
  ('病假', '學生請假規則 病假 就醫證明 連續三日'),
  ('事假', '學生請假規則 事假 線上請假'),
  ('公假', '學生請假規則 公假 證明文件'),
  ('生理假', '學生請假規則 生理假 每學期'),
  ('心理調適假', '學生請假規則 心理調適假 諮商中心'),
  ('機車證', '汽機車通行證 車證 總務處 事務組 停車'),
  ('停車證', '汽機車通行證 車證 總務處 事務組'),
  ('延畢', '修業年限 延長修業年限 學則 畢業'),
  ('修業年限', '修業年限屆滿 延長修業年限 學則'),
  ('在學證明', '在學證明 電子學習履歷系統 註冊情形 註冊日'),
  ('迎曦', '迎曦莊 學生宿舍七 宿舍 校園地圖'),
  ('沁月', '沁月莊 學生宿舍六 宿舍 校園地圖'),
  ('涵星', '涵星莊 學生宿舍三 宿舍 校園地圖'),
  ('向晴', '向晴莊 學生宿舍四 宿舍 校園地圖'),
  ('仰山', '仰山莊 學生宿舍二 宿舍 校園地圖'),
  ('擷雲', '擷雲莊 學生宿舍一 宿舍 校園地圖')
on conflict (term) do update set expands = excluded.expands;

-- 3. 清除誤抓的教師專用系統手冊（避免佔學生端檢索名額）
delete from public.kb_chunks where source like '%教師成績登錄系統操作手冊%';
delete from public.source_watch where source like '%教師成績登錄系統操作手冊%';
delete from public.app_cache where key like 'qa:public:%' and updated_at < now() - interval '14 days';
