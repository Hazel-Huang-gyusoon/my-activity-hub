-- =============================================================
-- 0002_payments.sql — 商品 / 订单 / 权益 + 面试次数扣减
-- 在 Supabase SQL Editor 整段执行（幂等）
--
-- 核心原则：
--   1. 订单与权益只能由服务端（service_role）写，前端永久只读
--   2. 面试次数必须在服务端原子扣减，前端无法刷次数
-- =============================================================

-- ---------------------------------------------------------------
-- 1. 商品表：可售卖的东西
-- ---------------------------------------------------------------
create table if not exists public.products (
  id           text primary key,
  name         text not null,
  price_cents  integer not null check (price_cents >= 0),
  currency     text not null default 'CNY',
  grant_type   text not null check (grant_type in ('interview_credits', 'pro_days')),
  grant_amount integer not null check (grant_amount > 0),
  active       boolean not null default true,
  created_at   timestamptz not null default now()
);

-- 种子数据：只上两个，先验证需求
insert into public.products (id, name, price_cents, currency, grant_type, grant_amount)
values
  ('interview-10', '面试模拟 10 次', 990,  'CNY', 'interview_credits', 10),
  ('interview-30', '面试模拟 30 次', 2490, 'CNY', 'interview_credits', 30)
on conflict (id) do nothing;

-- ---------------------------------------------------------------
-- 2. 订单表：渠道无关
-- ---------------------------------------------------------------
create table if not exists public.orders (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users (id) on delete cascade,
  product_id   text not null references public.products (id),
  channel      text not null check (channel in ('afdian', 'lemonsqueezy', 'manual')),
  external_id  text unique,                                  -- 渠道订单号
  amount_cents integer not null check (amount_cents >= 0),
  status       text not null default 'pending'
               check (status in ('pending', 'paid', 'refunded')),
  created_at   timestamptz not null default now(),
  paid_at      timestamptz
);

create index if not exists orders_user_idx on public.orders (user_id, created_at desc);
create index if not exists orders_status_idx on public.orders (status);

-- ---------------------------------------------------------------
-- 3. 权益表：用户当前拥有什么（一人一行）
-- ---------------------------------------------------------------
create table if not exists public.entitlements (
  user_id           uuid primary key references auth.users (id) on delete cascade,
  interview_credits integer not null default 0 check (interview_credits >= 0),
  pro_until         timestamptz,
  updated_at        timestamptz not null default now()
);

-- 新用户注册时自动建一条权益记录
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.entitlements (user_id) values (new.id)
  on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------
-- 4. 面试次数扣减：必须是服务端原子操作
--    前端如果自己 update entitlements 就能刷次数，所以只开放这个函数
-- ---------------------------------------------------------------
create or replace function public.consume_interview_credit()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  remaining integer;
begin
  if auth.uid() is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  update public.entitlements
     set interview_credits = interview_credits - 1,
         updated_at = now()
   where user_id = auth.uid()
     and interview_credits > 0
  returning interview_credits into remaining;

  if remaining is null then
    raise exception 'NO_CREDITS';
  end if;

  return remaining;
end;
$$;

-- ---------------------------------------------------------------
-- 5. RLS
-- ---------------------------------------------------------------
alter table public.products     enable row level security;
alter table public.orders       enable row level security;
alter table public.entitlements enable row level security;

-- 商品：所有人可读上架中的
drop policy if exists "products_public_read" on public.products;
create policy "products_public_read"
  on public.products for select to anon, authenticated
  using (active = true);

-- 订单：只能读自己的。没有 insert/update 策略 = 前端写不进去
drop policy if exists "orders_select_own" on public.orders;
create policy "orders_select_own"
  on public.orders for select to authenticated
  using ((select auth.uid()) = user_id);

-- 权益：只能读自己的。写一律由 service_role / RPC 完成
drop policy if exists "entitlements_select_own" on public.entitlements;
create policy "entitlements_select_own"
  on public.entitlements for select to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------
-- 6. 授权
-- ---------------------------------------------------------------
grant select on public.products to anon, authenticated;
revoke insert, update, delete on public.products from anon, authenticated;

grant select on public.orders to authenticated;
revoke all on public.orders from anon;
revoke insert, update, delete on public.orders from authenticated;

grant select on public.entitlements to authenticated;
revoke all on public.entitlements from anon;
revoke insert, update, delete on public.entitlements from authenticated;

-- 只允许登录用户调用扣减函数
revoke execute on function public.consume_interview_credit() from anon, public;
grant execute on function public.consume_interview_credit() to authenticated;

-- =============================================================
-- 自检
-- =============================================================
-- select * from public.products;          -- 期望 2 行
-- select tablename, rowsecurity from pg_tables
--  where schemaname='public'
--    and tablename in ('products','orders','entitlements');   -- 期望全 true
-- select tablename, cmd, policyname from pg_policies
--  where schemaname='public'
--    and tablename in ('products','orders','entitlements')
--  order by tablename, cmd;                                   -- 期望 4 条
