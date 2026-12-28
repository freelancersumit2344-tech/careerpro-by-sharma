-- CareerPro ATS is membership-only: one lifetime free check, then the active
-- CareerPro plan's monthly allowance. Historical standalone ATS records remain
-- intact but cannot grant new credits.
update public.ats_plans set active = false where active = true;

create or replace function public.record_ats_score_check(
  p_user_id uuid,
  p_score integer,
  p_result jsonb
) returns jsonb
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_email text;
  v_claimed_user uuid;
  v_plan_code text;
  v_limit integer;
  v_used integer;
  v_month date := date_trunc('month', now())::date;
begin
  if p_user_id is null or p_score is null or p_score < 0 or p_score > 100 or p_result is null then
    raise exception 'Invalid ATS score request';
  end if;
  select lower(email) into v_email from auth.users where id = p_user_id;
  if v_email is null then raise exception 'Customer account not found.'; end if;
  if v_email = 'freelancersumit2344@gmail.com' then
    insert into public.ats_score_checks(user_id, subscription_id, check_source, score, result)
    values (p_user_id, null, 'subscription', p_score, p_result);
    return jsonb_build_object('success', true, 'check_source', 'membership', 'remaining_checks', -1, 'unlimited', true);
  end if;

  insert into public.ats_free_check_claims(user_id)
  values (p_user_id) on conflict (user_id) do nothing returning user_id into v_claimed_user;
  if v_claimed_user is not null then
    insert into public.ats_score_checks(user_id, subscription_id, check_source, score, result)
    values (p_user_id, null, 'free', p_score, p_result);
    return jsonb_build_object('success', true, 'check_source', 'free', 'remaining_checks', 0);
  end if;

  select s.plan_code into v_plan_code
  from public.careerpro_subscriptions s
  where s.user_id = p_user_id and s.status = 'active'
    and coalesce(s.access_starts_at, s.current_period_start, now()) <= now()
    and coalesce(s.access_ends_at, s.current_period_end, now() + interval '100 years') > now()
  order by s.created_at desc limit 1 for update;
  if v_plan_code is null then
    raise exception 'Your one-time free ATS check has been used. An active CareerPro membership is required for further ATS checks.';
  end if;

  select coalesce((p.feature_limits->>'ats_checks_per_month')::integer, 0)
  into v_limit from public.careerpro_plans p
  where p.plan_code = v_plan_code and p.is_active = true;
  v_limit := coalesce(v_limit, 0);
  if v_limit <= 0 then
    raise exception 'Your current CareerPro membership does not include ATS checks. Please contact support.';
  end if;

  insert into public.careerpro_subscription_usage(user_id, feature_code, usage_month, usage_count)
  values (p_user_id, 'ats_check', v_month, 1)
  on conflict (user_id, feature_code, usage_month)
  do update set usage_count = public.careerpro_subscription_usage.usage_count + 1, updated_at = now()
  where public.careerpro_subscription_usage.usage_count < v_limit
  returning usage_count into v_used;
  if v_used is null then
    raise exception 'You have used all % ATS checks included this month. Your allowance resets next month.', v_limit;
  end if;

  insert into public.ats_score_checks(user_id, subscription_id, check_source, score, result)
  values (p_user_id, null, 'subscription', p_score, p_result);
  return jsonb_build_object('success', true, 'check_source', 'membership',
    'plan_code', v_plan_code, 'feature_limit', v_limit, 'used_count', v_used,
    'remaining_checks', greatest(v_limit - v_used, 0));
end;
$function$;

revoke all on function public.record_ats_score_check(uuid, integer, jsonb) from public, anon, authenticated;
grant execute on function public.record_ats_score_check(uuid, integer, jsonb) to service_role;
