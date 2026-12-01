-- CareerPro plan enforcement and monthly usage limits
-- Run once in Supabase SQL Editor. Existing subscriptions and resumes are preserved.

create or replace function public.careerpro_consume_feature(p_feature_code text)
returns table(allowed boolean, plan_code text, feature_limit integer, used_count integer, remaining integer, reason text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_plan text;
  v_limit integer;
  v_used integer;
  v_month date := date_trunc('month', now())::date;
begin
  if v_user is null then
    return query select false, null::text, 0, 0, 0, 'Please sign in.';
    return;
  end if;

  select s.plan_code into v_plan
  from public.careerpro_subscriptions s
  where s.user_id = v_user and s.status = 'active'
  order by s.created_at desc limit 1;

  if v_plan is null then
    return query select false, null::text, 0, 0, 0, 'An active subscription is required.';
    return;
  end if;

  select case p_feature_code
    when 'ats_check' then (p.feature_limits->>'ats_checks_per_month')::integer
    when 'advanced_ai' then case when coalesce((p.feature_limits->>'advanced_ai')::boolean,false) then 999999 else 0 end
    else 0
  end into v_limit
  from public.careerpro_plans p where p.plan_code = v_plan and p.is_active = true;

  v_limit := coalesce(v_limit, 0);
  if v_limit <= 0 then
    return query select false, v_plan, v_limit, 0, 0, 'This feature is not included in your plan.';
    return;
  end if;

  insert into public.careerpro_subscription_usage(user_id, feature_code, usage_month, usage_count)
  values (v_user, p_feature_code, v_month, 1)
  on conflict (user_id, feature_code, usage_month)
  do update set usage_count = public.careerpro_subscription_usage.usage_count + 1,
                updated_at = now()
  where public.careerpro_subscription_usage.usage_count < v_limit
  returning usage_count into v_used;

  if v_used is null then
    select u.usage_count into v_used from public.careerpro_subscription_usage u
    where u.user_id = v_user and u.feature_code = p_feature_code and u.usage_month = v_month;
    return query select false, v_plan, v_limit, coalesce(v_used,0), greatest(v_limit-coalesce(v_used,0),0), 'You have reached your monthly limit.';
    return;
  end if;

  return query select true, v_plan, v_limit, v_used, greatest(v_limit-v_used,0), 'Access granted.';
end;
$$;

revoke all on function public.careerpro_consume_feature(text) from public, anon;
grant execute on function public.careerpro_consume_feature(text) to authenticated;

create or replace function public.careerpro_enforce_resume_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_limit integer;
  v_count integer;
begin
  if auth.uid() is null or new.user_id <> auth.uid() then
    raise exception 'Please sign in to save resumes.';
  end if;

  select (p.feature_limits->>'resume_limit')::integer into v_limit
  from public.careerpro_subscriptions s
  join public.careerpro_plans p on p.plan_code = s.plan_code
  where s.user_id = new.user_id and s.status = 'active' and p.is_active = true
  order by s.created_at desc limit 1;

  if v_limit is null then
    raise exception 'An active CareerPro subscription is required to save resumes.';
  end if;

  if tg_op = 'INSERT' then
    select count(*) into v_count from public.resumes r where r.user_id = new.user_id;
  else
    select count(*) into v_count from public.resumes r where r.user_id = new.user_id and r.id <> new.id;
  end if;

  if v_count >= v_limit then
    raise exception 'Your plan allows up to % saved resumes. Upgrade your plan to save more.', v_limit;
  end if;
  return new;
end;
$$;

drop trigger if exists careerpro_resume_limit on public.resumes;
create trigger careerpro_resume_limit
before insert or update of user_id on public.resumes
for each row execute function public.careerpro_enforce_resume_limit();
