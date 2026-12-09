-- =============================================================
-- 0003_free_credits.sql — 新用户赠 3 次免费面试
-- 只跑一次。重复跑会把已消耗的用户又补满。
-- =============================================================

-- 1. 新注册用户自动获得 3 次
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.entitlements (user_id, interview_credits)
  values (new.id, 3)
  on conflict (user_id) do nothing;
  return new;
end;
$$;

-- 2. 给已存在的用户补到 3 次（低于 3 的才补）
update public.entitlements
   set interview_credits = 3,
       updated_at = now()
 where interview_credits < 3;

-- 3. 自检
-- select count(*) filter (where interview_credits >= 3) as 有次数,
--        count(*) as 总数
--   from public.entitlements;
