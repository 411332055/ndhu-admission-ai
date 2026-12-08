-- 東華大學入學行政 AI 助理：知識庫資料表
-- 在 Supabase SQL Editor 執行一次即可

create extension if not exists vector with schema extensions;

-- 知識庫：每一段入學資料 + 向量
create table if not exists public.kb_chunks (
  id          bigserial primary key,
  source      text not null,              -- 來源檔名 / 標題
  content     text not null,              -- 段落內容
  embedding   extensions.vector(768) not null,       -- Gemini embedding（768 維）
  created_at  timestamptz not null default now()
);
create index if not exists kb_chunks_embedding_idx
  on public.kb_chunks using hnsw (embedding extensions.vector_cosine_ops);
create index if not exists kb_chunks_source_idx on public.kb_chunks (source);

-- 問答紀錄：用來分析使用者常問什麼、哪些問題知識庫答不出來（知識缺口）
create table if not exists public.chat_logs (
  id          bigserial primary key,
  question    text not null,
  answer      text,
  sources     text[],
  top_score   real,
  answered    boolean,                    -- status = 'full'
  status      text not null default 'full', -- full 完整回答 / partial 部分回答 / none 無資料（由 AI 回報）
  resolved    boolean not null default false, -- 後台按「已補充」後不再列為缺口
  created_at  timestamptz not null default now()
);

-- 開啟 RLS 且不建任何 policy：前端無法直接讀寫，只有後端（service role）可以
alter table public.kb_chunks enable row level security;
alter table public.chat_logs enable row level security;

-- 資料分級：public 學生／家長可查；staff 只有行政人員登入後可查（過濾在資料庫函式裡做）
alter table public.kb_chunks add column if not exists audience text not null default 'public' check (audience in ('public','staff'));
alter table public.kb_chunks add column if not exists image_url text;                        -- 圖片類知識（如教學樓平面圖）的公開網址
create index if not exists kb_chunks_audience_idx on public.kb_chunks (audience);
alter table public.chat_logs add column if not exists role text not null default 'student';  -- student / staff
alter table public.chat_logs add column if not exists helpful boolean;                      -- 使用者回饋：true 有幫助 / false 沒幫到

-- 知識來源統計（資料庫端直接分組，避免超過 1,000 段時被查詢上限截斷）
create or replace function public.list_sources()
returns table (source text, audience text, chunks bigint, updated timestamptz)
language sql stable
set search_path = public
as $$
  select c.source, max(c.audience) as audience, count(*) as chunks, max(c.created_at) as updated
  from public.kb_chunks c
  group by c.source
  order by max(c.created_at) desc;
$$;
revoke execute on function public.list_sources() from public, anon, authenticated;
grant execute on function public.list_sources() to service_role;

-- 提問頻率限制（防洗版，保護免費額度）
create table if not exists public.rate_limits (
  key text primary key,
  count int not null default 1,
  window_start timestamptz not null default now()
);
alter table public.rate_limits enable row level security;

create or replace function public.check_rate_limit(p_key text, p_limit int default 8, p_window_sec int default 60)
returns boolean
language plpgsql
set search_path = public
as $$
declare
  v_count int;
begin
  delete from public.rate_limits where window_start < now() - make_interval(secs => p_window_sec * 5);
  insert into public.rate_limits (key, count, window_start)
  values (p_key, 1, now())
  on conflict (key) do update
  set count = case
        when rate_limits.window_start < now() - make_interval(secs => p_window_sec) then 1
        else rate_limits.count + 1
      end,
      window_start = case
        when rate_limits.window_start < now() - make_interval(secs => p_window_sec) then now()
        else rate_limits.window_start
      end
  returning count into v_count;
  return v_count <= p_limit;
end;
$$;
revoke execute on function public.check_rate_limit(text, int, int) from public, anon, authenticated;
grant execute on function public.check_rate_limit(text, int, int) to service_role;

-- 行政人員分享的經驗筆記（隱性知識外化），管理者審核通過後才寫入 staff 知識庫
create table if not exists public.staff_notes (
  id bigserial primary key,
  title text not null,
  content text not null,
  author text,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
alter table public.staff_notes enable row level security;

-- 快取（熱門問題統計，避免每次都呼叫 Gemini）
create table if not exists public.app_cache (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.app_cache enable row level security;

-- 向量相似度搜尋（include_staff=false 時只搜公開資料；調高 hnsw.ef_search=64 提升召回正確率）
drop function if exists public.match_chunks(extensions.vector, int, float, boolean);
create or replace function public.match_chunks(
  query_embedding extensions.vector(768),
  match_count int default 4,
  min_similarity float default 0.5,
  include_staff boolean default false
)
returns table (id bigint, source text, content text, similarity float, audience text, image_url text)
language plpgsql stable
set search_path = public, extensions
as $$
begin
  perform set_config('hnsw.ef_search', '64', true);
  return query
  select c.id, c.source, c.content, (1 - (c.embedding <=> query_embedding))::float as similarity, c.audience, c.image_url
  from public.kb_chunks c
  where (include_staff or c.audience = 'public')
    and 1 - (c.embedding <=> query_embedding) >= min_similarity
  order by c.embedding <=> query_embedding
  limit match_count;
end;
$$;
revoke execute on function public.match_chunks(extensions.vector, int, float, boolean) from public, anon, authenticated;
grant execute on function public.match_chunks(extensions.vector, int, float, boolean) to service_role;

-- 備援與混合檢索：同時比對「文件標題＋內文」的中文雙字詞與英數代碼（標題命中與代碼精準命中皆加權）
drop function if exists public.match_chunks_text(text, int, boolean);
create or replace function public.match_chunks_text(q text, match_count int default 4, include_staff boolean default false)
returns table (id bigint, source text, content text, similarity float, audience text, image_url text)
language sql stable
set search_path = public
as $$
  with grams as (
    select distinct substr(q, i, 2) as g
    from generate_series(1, greatest(char_length(q) - 1, 1)) as i
    where substr(q, i, 2) !~ '[[:space:][:punct:]？，。、！：；「」（）『』]'
      and substr(q, i, 2) !~ '^[A-Za-z0-9]+$'
      and substr(q, i, 2) not in (
        '什麼','怎麼','可以','要在','是否','請問','我要','如何','的時','時候',
        '哪些','哪裡','多少','還有','如果','需要','應該','一下','關於','知道','告訴','我們','你們','他們'
      )
  ),
  tokens as (
    select distinct lower(m[1]) as t
    from regexp_matches(q, '([A-Za-z0-9][A-Za-z0-9_+.-]{1,})', 'g') as m
  ),
  counts as (
    select (select count(*) from grams) as ng, (select count(*) from tokens) as nt
  ),
  scored as (
    select c.id, c.source, c.content, c.audience, c.image_url,
      least(1.0,
        case when (select ng from counts) > 0 then
          (
            (select count(*) from grams where strpos(c.content, grams.g) > 0)::float
            + 1.6 * (select count(*) from grams where strpos(c.source, grams.g) > 0)::float
          ) / ((select ng from counts)::float * 1.4)
        else 0.0 end
        + case when (select nt from counts) > 0 then
          (
            (select count(*) from tokens where strpos(lower(c.source || ' ' || c.content), tokens.t) > 0)::float
            / (select nt from counts)::float
          ) * 0.85
        else 0.0 end
      ) as s
    from public.kb_chunks c
    where include_staff or c.audience = 'public'
  )
  select id, source, content, s, audience, image_url from scored
  where s >= 0.32
  order by s desc, id
  limit match_count;
$$;
revoke execute on function public.match_chunks_text(text, int, boolean) from public, anon, authenticated;
grant execute on function public.match_chunks_text(text, int, boolean) to service_role;

-- 口語化關鍵字對照表：將學生／家長常用口語自動對應到官方正式用語，提升檢索精準度
create table if not exists public.kb_synonyms (
  term text primary key,
  expands text not null
);
alter table public.kb_synonyms enable row level security;

insert into public.kb_synonyms (term, expands) values
  -- 招生管道口語
  ('個申', '申請入學 個人申請'),
  ('個人申請', '申請入學'),
  ('繁星', '繁星推薦'),
  ('分科', '分發入學 分科測驗'),
  ('指考', '分發入學'),
  ('轉學考', '轉學生 轉學招生 暑轉'),
  ('暑轉', '暑假轉學生 轉學生'),
  ('寒轉', '寒假轉學生 轉學生'),
  ('推甄', '甄試入學 碩士班甄試'),
  ('獨招', '單獨招生'),
  ('特殊選才', '特殊選才 單獨招生'),
  ('原住民', '原住民學生 民族學院 減免'),
  ('僑生', '僑生 港澳生 國際事務處'),
  ('外籍生', '外國學生 國際事務處'),
  -- 註冊、報到與證件
  ('報到', '新生報到 網路報到 網路註冊'),
  ('線上註冊', '網路註冊 網路註冊系統'),
  ('畢業證書', '學歷證件 畢業證書 切結書 補繳'),
  ('沒交畢業證書', '學歷證件 切結書 補繳 延後繳交'),
  ('補交', '補繳 逾期 切結書'),
  ('忘記傳', '補繳 逾期 報到資料上傳'),
  ('學號', '學號查詢 網路註冊 單一簽入'),
  ('忘記密碼', '密碼重設 單一簽入 網路註冊系統'),
  -- 學費、貸款與補助
  ('學費', '學雜費 繳費 繳納'),
  ('繳錢', '學雜費 繳費 繳費單 台灣銀行'),
  ('刷卡', '信用卡 繳費 學雜費'),
  ('超商繳費', '便利商店 繳費 學雜費'),
  ('延後繳費', '延緩繳交 學雜費延緩繳交'),
  ('學貸', '就學貸款 台灣銀行 對保'),
  ('助學貸款', '就學貸款 台灣銀行'),
  ('減免', '學雜費減免 低收入戶 中低收入戶 身心障礙'),
  ('低收', '低收入戶 學雜費減免 弱勢助學'),
  ('中低收', '中低收入戶 學雜費減免 弱勢助學'),
  ('獎學金', '獎助學金 優秀新生入學獎勵'),
  ('補助', '弱勢助學 獎助學金 減免'),
  -- 體檢、兵役與新生生活
  ('體檢', '新生健康檢查 體檢表 衛保組'),
  ('健檢', '新生健康檢查 體檢'),
  ('當兵', '兵役 兵役調查 緩徵 儘後召集'),
  ('兵役', '兵役調查 緩徵 儘後召集'),
  ('宿舍', '學生宿舍 住宿申請 進住 床位'),
  ('住宿', '學生宿舍 住宿申請 宿舍費'),
  ('搬進去', '宿舍進住 學生宿舍 新生進住'),
  ('宿網', '宿舍網路 宿網申請 資訊處'),
  ('新生營', '新生入學指導 新生定向輔導'),
  ('新生訓練', '新生入學指導 新生定向輔導'),
  ('開學', '開學日 行事曆 註冊日'),
  -- 選課與學籍
  ('搶課', '選課 初選 加退選 選課系統'),
  ('加退選', '選課 加退選 課務組'),
  ('抵免', '學分抵免 科目學分抵免'),
  ('二一', '學業成績不及格 退學 學則 預警'),
  ('被當', '學業成績不及格 重修 學則'),
  ('休學', '休學申請 退費 學則'),
  ('退學', '退學 退費 學則'),
  ('轉系', '轉系 轉系辦法 教務處'),
  ('雙主修', '雙主修 申請 教務處'),
  ('輔系', '輔修 輔系 申請'),
  ('3+2', '五年一貫 學碩一貫 預備研究生 準研究生'),
  ('五年一貫', '3+2 學碩一貫 預備研究生 準研究生'),
  ('社團', '學生社團 課外活動組 社團博覽會'),
  ('超修', '學分上限 超修學分 選課須知'),
  ('企管', '企業管理學系 企管系 必修 輔修'),
  -- 校園交通與教學樓平面圖
  ('怎麼去', '交通資訊 接駁車 志學火車站 校園地圖 平面圖'),
  ('志學站', '志學火車站 交通資訊 接駁車'),
  ('腳踏車', '自行車 腳踏車 校園交通'),
  ('地圖', '平面圖 校園導覽 配置圖 教學樓'),
  ('教室在哪', '平面圖 教室配置 樓層 教學樓'),
  ('管院', '管理學院 平面圖 教學樓'),
  ('人社', '人文社會科學學院 人社一館 人社二館 人社三館 平面圖'),
  ('理工', '理工學院 理工一館 理工二館 理工三館 平面圖'),
  ('花師', '花師教育學院 教育學院 平面圖'),
  ('原民院', '原住民民族學院 平面圖'),
  ('環院', '環境暨海洋學院 環境學院 平面圖'),
  ('藝院', '藝術學院 平面圖'),
  ('圖書館', '圖書資訊處 圖資大樓 樓層平面圖'),
  -- 請假、車證、修業年限、在學證明與宿舍名稱（12/7 優化補充）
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
  ('擷雲', '擷雲莊 學生宿舍一 宿舍 校園地圖'),
  ('師範', '花師教育學院 教育學院 校園地圖 平面圖'),
  ('企管系辦', '管理學院 A205 企業管理學系 企管系辦公室 平面圖'),
  ('企管辦公室', '管理學院 A205 企業管理學系 企管系辦公室 平面圖'),
  ('學務處', '學生事務處 行政大樓 生活輔導組 課外活動組 衛生保健組'),
  ('交通工具', '自行車 腳踏車 接駁車 校園公車 志學火車站 交通資訊')
on conflict (term) do update set expands = excluded.expands;

create or replace function public.expand_query(q text)
returns text
language sql stable
set search_path = public
as $$
  select case
    when extra is null or extra = '' then q
    else q || ' ' || left(extra, 120)
  end
  from (
    select string_agg(expands, ' ') as extra
    from public.kb_synonyms
    where strpos(lower(q), lower(term)) > 0
  ) s;
$$;
revoke execute on function public.expand_query(text) from public, anon, authenticated;
grant execute on function public.expand_query(text) to service_role;

-- 排程匯入佇列：大型 PDF 由 pg_cron 定時呼叫 Edge Function 的 process_queue，一次處理一小步（上傳或 10 頁）
create table if not exists public.import_queue (
  id bigserial primary key,
  url text not null,
  source text not null,
  status text not null default 'pending',   -- pending / parts / done / error
  file_uri text,                            -- Gemini Files API 的檔案位址
  next_from integer not null default 1,     -- 下一次要轉錄的起始頁
  chunks integer not null default 0,
  error text,
  locked_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.import_queue enable row level security;
-- 需要時再建立排程（用完記得 cron.unschedule）：
-- select cron.schedule('process-import-queue', '*/2 * * * *', $$
--   select net.http_post(url := 'https://krbrxahyebnvjnxievjb.supabase.co/functions/v1/chat',
--     body := '{"action":"process_queue"}'::jsonb, headers := '{"content-type":"application/json"}'::jsonb,
--     timeout_milliseconds := 150000) $$);

-- ===== 11/25 維運與品質 =====
-- 每日 Gemini 用量（日期依美西時間，跟 Gemini 額度重置時間一致）
create table if not exists public.usage_daily (
  day date not null,
  kind text not null,                 -- embed / generate
  calls integer not null default 0,
  primary key (day, kind)
);
alter table public.usage_daily enable row level security;
create or replace function public.bump_usage(p_kind text, p_n integer default 1)
returns void language sql security definer set search_path = public as $$
  insert into public.usage_daily(day, kind, calls)
  values ((now() at time zone 'America/Los_Angeles')::date, p_kind, greatest(p_n, 1))
  on conflict (day, kind) do update set calls = usage_daily.calls + excluded.calls;
$$;
revoke execute on function public.bump_usage(text, integer) from public, anon, authenticated;
grant execute on function public.bump_usage(text, integer) to service_role;

-- 後端錯誤紀錄（後台「系統狀態」顯示最近 20 筆）
create table if not exists public.error_logs (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  action text,
  message text
);
alter table public.error_logs enable row level security;

-- 正確率測試紀錄（tools/eval.mjs 寫入）
create table if not exists public.eval_runs (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  total integer not null,
  passed integer not null,
  partial integer not null default 0,
  details jsonb not null default '[]'::jsonb
);
alter table public.eval_runs enable row level security;

-- 知識缺口補齊時間、經驗筆記版本紀錄
alter table public.chat_logs add column if not exists resolved_at timestamptz;
alter table public.staff_notes add column if not exists revisions jsonb not null default '[]'::jsonb;

-- 重新切段佇列（rechunk_step 每次處理一小批，由 pg_cron 定時呼叫；用完記得 cron.unschedule）
create table if not exists public.rechunk_queue (
  source text primary key,
  status text not null default 'pending',   -- pending / done / error
  old_chunks integer not null default 0,
  new_chunks integer,
  error text,
  updated_at timestamptz not null default now()
);
alter table public.rechunk_queue enable row level security;
-- 快取預熱佇列：報告前由 pg_cron 呼叫 warm_step，把這些問題先問一次存進快取
create table if not exists warm_queue (
  id bigserial primary key,
  question text not null unique,
  warmed_at timestamptz,
  ok boolean,
  cached boolean,
  error text,
  created_at timestamptz default now()
);
alter table warm_queue enable row level security;
insert into warm_queue (question) values
('新生報到要準備什麼？'),('忘記上傳畢業證書怎麼辦？'),('新生註冊須知有哪些重要事項？'),
('學雜費可以怎麼繳？'),('就學貸款怎麼申請？'),('學雜費減免與獎學金資格？'),
('東華校園導覽平面圖'),('管理學院平面圖'),('人社一館平面圖'),('理工二館三樓平面圖'),('圖書館三樓平面圖'),
('新生宿舍怎麼申請與進住？'),('新生體檢要注意什麼？'),('怎麼從志學火車站到東華？'),
('學雜費繳費單什麼時候可以下載？去哪裡下載？'),('學雜費繳費單的代收類別代碼是多少？'),('什麼時候可以查詢註冊情形、列印在學證明？'),
('研究所新生宿舍申請時間是什麼時候？'),('學雜費沒有按時繳會怎麼樣？'),('要申請延緩繳交學雜費，最晚什麼時候要提出？'),
('就學貸款要找哪個單位？電話多少？'),('學雜費減免審核通過之後要怎麼繳費？'),('新生報到資料最晚什麼時候要上傳？'),
('企管系經營管理組申請入學招生名額幾名？第一階段看哪些科目？'),('宿舍保證金什麼時候退？'),('新生入學活動要問哪個單位？'),
('就學優待減免的承辦電話是多少？'),('英語能力畢業標準的檢定考試有哪些可以用？'),
('畢業證書和身分證要什麼時候前上傳？'),('申請入學有幾個階段？'),('學雜費怎麼繳？'),('宿舍規定'),
('學雜費一學期多少錢？可以辦減免嗎？'),('如何申請停修'),('車證怎麼申請'),('企管系畢業要修哪些學分?')
on conflict (question) do nothing;

-- 關鍵字檢索：中文雙字詞重疊＋英數代碼。年份這類 2–3 位數字（115）幾乎每份文件都有，不計分；
-- 「學年」「年度」也幾乎每份都有，列為停用詞；依未截斷的分數排序，避免很多段落同分 1.0 時亂排。
create or replace function public.match_chunks_text(q text, match_count integer default 4, include_staff boolean default false)
returns table(id bigint, source text, content text, similarity double precision, audience text, image_url text)
language sql stable set search_path to 'public'
as $function$
  with grams as (
    select distinct substr(q, i, 2) as g
    from generate_series(1, greatest(char_length(q) - 1, 1)) as i
    where substr(q, i, 2) !~ '[[:space:][:punct:]？，。、！：；「」（）『』]'
      and substr(q, i, 2) !~ '^[A-Za-z0-9]+$'
      and substr(q, i, 2) not in (
        '什麼','怎麼','可以','要在','是否','請問','我要','如何','的時','時候',
        '哪些','哪裡','多少','還有','如果','需要','應該','一下','關於','知道','告訴','我們','你們','他們',
        '學年','年度'
      )
  ),
  tokens as (
    select distinct lower(m[1]) as t
    from regexp_matches(q, '([A-Za-z0-9][A-Za-z0-9_+.-]{1,})', 'g') as m
    where m[1] !~ '^[0-9]{1,3}$'
  ),
  counts as (
    select (select count(*) from grams) as ng, (select count(*) from tokens) as nt
  ),
  scored as (
    select c.id, c.source, c.content, c.audience, c.image_url,
      case when (select ng from counts) > 0 then
        (
          (select count(*) from grams where strpos(c.content, grams.g) > 0)::float
          + 1.6 * (select count(*) from grams where strpos(c.source, grams.g) > 0)::float
        ) / ((select ng from counts)::float * 1.4)
      else 0.0 end
      + case when (select nt from counts) > 0 then
        (
          (select count(*) from tokens where strpos(lower(c.source || ' ' || c.content), tokens.t) > 0)::float
          / (select nt from counts)::float
        ) * 0.85
      else 0.0 end as s
    from public.kb_chunks c
    where include_staff or c.audience = 'public'
  )
  select id, source, content, least(1.0, s), audience, image_url from scored
  where s >= 0.32
  order by s desc, id
  limit match_count;
$function$;

-- 待匯入文字：查證過的整理文字（附官方原始網址）由維護者以 service role 寫入，staged_step 每次匯入一份
create table if not exists staged_docs (
  id bigserial primary key,
  source text not null,
  text text not null,
  audience text not null default 'public',
  status text not null default 'pending',
  chunks int,
  error text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
alter table staged_docs enable row level security;

-- 每晚自動健康檢查結果（action nightly_check，由 pg_cron 每天台灣時間 03:00 呼叫）
create table if not exists nightly_checks (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  passed int not null,
  total int not null,
  details jsonb not null default '[]'
);
alter table nightly_checks enable row level security;

-- 官網更新偵測（action watch_step，pg_cron 每週日台灣凌晨 03:00–05:00 每 3 分鐘呼叫）
create table if not exists source_watch (
  source text primary key,
  url text not null,
  audience text not null default 'public',
  hash text,
  new_hash text,
  changed boolean not null default false,
  changed_at timestamptz,
  checked_at timestamptz,
  error text,
  fail_count int not null default 0  -- 連續連不上的次數，2 次以上才在後台列出
);
alter table source_watch enable row level security;
-- 從 kb_chunks 的「原始網址」行建立／更新監看清單（網址可以含逗號，例如 406-1004-255693,r1065.php；只去掉 PDF 分段的「,第」尾巴）
create or replace function watch_seed() returns int
language sql security definer set search_path = public as $$
  with s as (
    select distinct on (source) source, audience,
      regexp_replace(substring(content from '原始網址[:：]\s*(https?://[^\s;；，)）]+)'), ',第$', '') as url
    from kb_chunks
    where content ~ '原始網址[:：]\s*https?://'
    order by source, id
  ), ins as (
    insert into source_watch(source, url, audience)
    select source, url, audience from s where url is not null
    on conflict (source) do update set url = excluded.url, audience = excluded.audience,
      hash = case when source_watch.url is distinct from excluded.url then null else source_watch.hash end,
      new_hash = null, changed = false, changed_at = null,
      checked_at = case when source_watch.url is distinct from excluded.url then null else source_watch.checked_at end,
      error = case when source_watch.url is distinct from excluded.url then null else source_watch.error end,
      fail_count = case when source_watch.url is distinct from excluded.url then 0 else source_watch.fail_count end
      where source_watch.url is distinct from excluded.url or source_watch.audience is distinct from excluded.audience
    returning 1
  )
  select count(*)::int from ins;
$$;
revoke execute on function watch_seed() from public, anon, authenticated;

-- ===== 12/7 資料庫效能索引優化 =====
-- 1. 平面圖／2.5D 樓層圖／教室導航專用 Partial Index（只索引公開且含圖片的列，毫秒級命中）
create index if not exists kb_chunks_public_img_idx
  on public.kb_chunks (source) where audience = 'public' and image_url is not null;
-- 2. 問答紀錄依身分與時間排序（加速 Top 10 與管理後台統計）
create index if not exists chat_logs_role_time_idx
  on public.chat_logs (role, created_at desc);
-- 3. 知識缺口專用 Partial Index（只索引尚未解決的缺口）
create index if not exists chat_logs_gap_idx
  on public.chat_logs (status, resolved) where status in ('partial', 'none') and resolved = false;
-- 4. 快取更新時間索引（加速過期快取查詢與清理）
create index if not exists app_cache_updated_idx
  on public.app_cache (updated_at desc);

-- ===== 12/8 資料庫自動優化與維護函式（每日每晚排程自動呼叫，0 消耗 Gemini 額度） =====
create or replace function public.db_optimize()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cache int := 0;
  v_rl int := 0;
  v_err int := 0;
  v_empty int := 0;
  v_watch int := 0;
begin
  delete from public.app_cache where key like 'qa:public:%' and updated_at < now() - interval '14 days';
  get diagnostics v_cache = row_count;
  delete from public.rate_limits where window_start < now() - interval '1 day';
  get diagnostics v_rl = row_count;
  delete from public.error_logs where created_at < now() - interval '90 days';
  get diagnostics v_err = row_count;
  delete from public.kb_chunks where length(trim(content)) < 20;
  get diagnostics v_empty = row_count;
  select public.watch_seed() into v_watch;
  return jsonb_build_object(
    'expired_cache', v_cache,
    'old_rate_limits', v_rl,
    'old_errors', v_err,
    'empty_chunks', v_empty,
    'watch_seeded', v_watch,
    'optimized_at', now()
  );
end;
$$;
revoke execute on function public.db_optimize() from public, anon, authenticated;
grant execute on function public.db_optimize() to service_role;

-- ===== 12/8 最新校網公告 Gmail 訂閱推播 =====
create table if not exists public.bulletin_subscribers (
  id bigserial primary key,
  email text not null unique,
  token text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists bulletin_subscribers_active_idx
  on public.bulletin_subscribers (active) where active = true;
alter table public.bulletin_subscribers enable row level security;
