-- =============================================================
-- 0001_init.sql — 国际活动聚合站建表 + RLS
-- 在 Supabase Dashboard → SQL Editor 整段执行（幂等，可重复跑）
-- =============================================================

-- ---------------------------------------------------------------
-- 1. activities：活动主表
--    字段与 data/events/*.yaml 一一对应，将来可无损迁移
-- ---------------------------------------------------------------
create table if not exists public.activities (
  id               text primary key,
  title            text not null,

  -- 分类：必须与 build.py 的 VALID_CATEGORIES 完全一致
  category         text not null check (category in (
                     '竞赛','峰会','会议','MUN','志愿者',
                     'UNV','UN','SWT','WHV','Camp')),

  official_url     text,
  sponsor          text,
  sponsor_support  text,
  deadline         date,
  description      text,

  location         text,
  region           text check (region in (
                     '亚洲','欧洲','北美','南美','大洋洲','非洲','线上')),

  visa_requirement text,
  visa_type        text check (visa_type in (
                     '免签','旅游签','J-1','学生签','工作签','申根签','其他')),

  cost_estimate    text,
  budget_level     text check (budget_level in (
                     '免费','1万以下','1-2万','2-3万','3万以上')),

  duration         text,
  has_certificate  boolean not null default false,
  is_online        boolean not null default false,

  -- 溯源字段：每条数据都要能追回原始来源
  source           text,
  source_url       text,
  retrieved_at     timestamptz,

  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create index if not exists activities_category_idx on public.activities (category);
create index if not exists activities_deadline_idx on public.activities (deadline);
create index if not exists activities_region_idx   on public.activities (region);

-- ---------------------------------------------------------------
-- 2. user_history：浏览历史
--    activity_id 刻意不加外键：活动可能来自静态 JSON 或采集器，
--    不一定存在于 activities 表。冗余存 title 保证活动下线后历史仍可读。
-- ---------------------------------------------------------------
create table if not exists public.user_history (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users (id) on delete cascade,
  activity_id    text not null,
  activity_title text,
  viewed_at      timestamptz not null default now()
);

create index if not exists user_history_user_time_idx
  on public.user_history (user_id, viewed_at desc);

-- ---------------------------------------------------------------
-- 3. interview_records：面试记录
-- ---------------------------------------------------------------
create table if not exists public.interview_records (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  language   text not null check (language in ('zh', 'en')),
  transcript jsonb not null default '[]'::jsonb,
  feedback   jsonb,
  created_at timestamptz not null default now()
);

create index if not exists interview_records_user_time_idx
  on public.interview_records (user_id, created_at desc);

-- ---------------------------------------------------------------
-- 4. 开启 RLS（三张表全部）
-- ---------------------------------------------------------------
alter table public.activities        enable row level security;
alter table public.user_history      enable row level security;
alter table public.interview_records enable row level security;

-- ---------------------------------------------------------------
-- 5. 授权：显式写清楚谁能对哪张表做什么
-- ---------------------------------------------------------------

-- activities：匿名只读，写权限收走
grant select on public.activities to anon, authenticated;
revoke insert, update, delete on public.activities from anon, authenticated;

-- user_history：仅登录用户，且只能操作自己的行（行级限制由 RLS 做）
grant select, insert, delete on public.user_history to authenticated;
revoke all on public.user_history from anon;

-- interview_records：同上
grant select, insert, delete on public.interview_records to authenticated;
revoke all on public.interview_records from anon;

-- ---------------------------------------------------------------
-- 6. RLS 策略
-- ---------------------------------------------------------------

-- activities：匿名与登录用户都可读
drop policy if exists "activities_public_read" on public.activities;
create policy "activities_public_read"
  on public.activities
  for select
  to anon, authenticated
  using (true);

-- user_history：只能看 / 加 / 删自己的行
-- 用 (select auth.uid()) 而非裸 auth.uid()：Supabase 推荐写法，
-- 避免每行重复求值，行数多时差异明显。
drop policy if exists "history_select_own" on public.user_history;
create policy "history_select_own"
  on public.user_history for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "history_insert_own" on public.user_history;
create policy "history_insert_own"
  on public.user_history for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "history_delete_own" on public.user_history;
create policy "history_delete_own"
  on public.user_history for delete to authenticated
  using ((select auth.uid()) = user_id);

-- interview_records：同上。刻意不给 update —— 面试记录不可篡改
drop policy if exists "interview_select_own" on public.interview_records;
create policy "interview_select_own"
  on public.interview_records for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "interview_insert_own" on public.interview_records;
create policy "interview_insert_own"
  on public.interview_records for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "interview_delete_own" on public.interview_records;
create policy "interview_delete_own"
  on public.interview_records for delete to authenticated
  using ((select auth.uid()) = user_id);

-- =============================================================
-- 执行完请跑下面这段自检，期望结果见注释
-- =============================================================
-- select tablename, policyname, cmd, roles
--   from pg_policies
--  where schemaname = 'public'
--    and tablename in ('activities','user_history','interview_records')
--  order by tablename, cmd;
-- 期望：8 条策略（activities 1 + user_history 3 + interview_records 3 = 7）
--
-- select tablename, rowsecurity from pg_tables
--  where schemaname = 'public'
--    and tablename in ('activities','user_history','interview_records');
-- 期望：三行 rowsecurity 全为 true
--
-- select tablename, policyname from pg_policies
--  where schemaname = 'public'
--    and tablename in ('user_history','interview_records')
--    and (qual = 'true' or with_check = 'true');
-- 期望：0 行。有输出说明私表策略写松了，必须修。
