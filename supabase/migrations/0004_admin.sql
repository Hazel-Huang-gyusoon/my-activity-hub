-- =============================================================
-- 0004_admin.sql — 管理员权限
--
-- 设计：
--   · 管理员白名单放独立表 admins，不混在 entitlements 里
--   · consume_interview_credit() 对管理员返回 -1（表示"不限次数"）
--   · 管理员可给任意用户加减次数、可查看所有订单
-- =============================================================

-- ---------------------------------------------------------------
-- 1. 管理员白名单
-- ---------------------------------------------------------------
create table if not exists public.admins (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  note       text,
  created_at timestamptz not null default now()
);

alter table public.admins enable row level security;

-- 只有管理员自己能读这份名单；没有任何写策略 = 只能从 SQL Editor 改
drop policy if exists "admins_read_self" on public.admins;
create policy "admins_read_self"
  on public.admins for select to authenticated
  using ((select auth.uid()) = user_id);

grant select on public.admins to authenticated;
revoke insert, update, delete on public.admins from anon, authenticated;

-- ---------------------------------------------------------------
-- 2. 判断当前用户是否管理员
--    security definer：避免在 RLS 策略里递归查询 admins 自身
-- ---------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admins where user_id = auth.uid()
  );
$$;

grant execute on function public.is_admin() to authenticated;

-- ---------------------------------------------------------------
-- 3. 重写扣减函数：管理员直接返回 -1，不扣次数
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

  -- 管理员不扣次数，-1 表示不限
  if public.is_admin() then
    return -1;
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

revoke execute on function public.consume_interview_credit() from anon, public;
grant execute on function public.consume_interview_credit() to authenticated;

-- ---------------------------------------------------------------
-- 4. 管理员给用户加减次数
--    传负数可以扣减（用于退款/纠错）
-- ---------------------------------------------------------------
create or replace function public.admin_grant_credits(p_user_id uuid, p_amount integer)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  remaining integer;
begin
  if not public.is_admin() then
    raise exception 'NOT_ADMIN';
  end if;
  if p_amount = 0 then
    raise exception 'ZERO_AMOUNT';
  end if;

  insert into public.entitlements (user_id, interview_credits)
  values (p_user_id, greatest(p_amount, 0))
  on conflict (user_id) do update
    set interview_credits = public.entitlements.interview_credits + p_amount,
        updated_at = now()
  returning interview_credits into remaining;

  if remaining < 0 then
    raise exception 'CREDITS_WOULD_BE_NEGATIVE';
  end if;

  return remaining;
end;
$$;

revoke execute on function public.admin_grant_credits(uuid, integer) from anon, public;
grant execute on function public.admin_grant_credits(uuid, integer) to authenticated;

-- ---------------------------------------------------------------
-- 5. 管理员可读全部订单与权益
-- ---------------------------------------------------------------
drop policy if exists "orders_admin_read" on public.orders;
create policy "orders_admin_read"
  on public.orders for select to authenticated
  using (public.is_admin());

drop policy if exists "entitlements_admin_read" on public.entitlements;
create policy "entitlements_admin_read"
  on public.entitlements for select to authenticated
  using (public.is_admin());

-- =============================================================
-- 6. 把自己设为管理员（只跑一次，替换成你的 uuid）
--    先查自己的 id：
--      select id, email, created_at from auth.users order by created_at;
--    再执行：
--      insert into public.admins (user_id, note)
--      values ('在这里粘贴你的-uuid', '站長')
--      on conflict (user_id) do nothing;
-- =============================================================

-- 自检
-- select public.is_admin();          -- 把自己加进去后应为 true
-- select * from public.admins;
