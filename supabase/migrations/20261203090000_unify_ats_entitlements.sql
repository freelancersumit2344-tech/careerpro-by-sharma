-- CareerPro ATS entitlement unification.
-- The Edge Function uses the service role only after authenticating the caller
-- and verifying ownership of the selected resume.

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
  v_claimed_user uuid;
  v_ats_subscription_id uuid;
  v_period_id uuid;
  v_remaining integer;
  v_plan_code text;
  v_limit integer;
  v_used integer;
  v_month date := date_trunc('month', now())::date;
begin
  if p_user_id is null or p_score is null or p_score < 0 or p_score > 100 or p_result is null then
    raise exception 'Invalid ATS score request';
  end if;

  -- Lifetime free check: unique user_id claim makes concurrent requests safe.
  insert into public.ats_free_check_claims(user_id)
  values (p_user_id)
  on conflict (user_id) do nothing
  returning user_id into v_claimed_user;

  if v_claimed_user is not null then
    insert into public.ats_score_checks(user_id, subscription_id, check_source, score, result)
    values (p_user_id, null, 'free', p_score, p_result);
    return jsonb_build_object('success', true, 'check_source', 'free', 'remaining_checks', 0);
  end if;

  -- Standalone ATS package credits are consumed first, oldest eligible period first.
  select s.id into v_ats_subscription_id
  from public.ats_subscriptions s
  where s.user_id = p_user_id
    and s.status = 'active'
    and s.payment_status = 'paid'
    and s.starts_at <= now()
    and s.ends_at > now()
  order by s.ends_at desc, s.created_at desc
  limit 1
  for update;

  if v_ats_subscription_id is not null then
    select p.id into v_period_id
    from public.ats_subscription_periods p
    where p.subscription_id = v_ats_subscription_id
      and p.user_id = p_user_id
      and p.starts_at <= now()
      and p.ends_at > now()
      and p.checks_used < p.checks_allocated
    order by p.period_number, p.starts_at
    limit 1
    for update;

    if v_period_id is not null then
      update public.ats_subscription_periods
      set checks_used = checks_used + 1
      where id = v_period_id;

      insert into public.ats_score_checks(user_id, subscription_id, check_source, score, result)
      values (p_user_id, v_ats_subscription_id, 'subscription', p_score, p_result);

      select coalesce(sum(checks_allocated - checks_used), 0)::integer
      into v_remaining
      from public.ats_subscription_periods
      where subscription_id = v_ats_subscription_id
        and user_id = p_user_id
        and starts_at <= now()
        and ends_at > now();

      return jsonb_build_object('success', true, 'check_source', 'standalone_subscription',
        'remaining_checks', v_remaining, 'subscription_id', v_ats_subscription_id);
    end if;
  end if;

  -- Fall back to an active all-in-one CareerPro membership.
  select s.plan_code into v_plan_code
  from public.careerpro_subscriptions s
  where s.user_id = p_user_id
    and s.status = 'active'
    and coalesce(s.access_starts_at, s.current_period_start, now()) <= now()
    and coalesce(s.access_ends_at, s.current_period_end, now() + interval '100 years') > now()
  order by s.created_at desc
  limit 1
  for update;

  if v_plan_code is null then
    raise exception 'Your one-time free ATS check has been used. Purchase an ATS package or an active CareerPro membership.';
  end if;

  select coalesce((p.feature_limits->>'ats_checks_per_month')::integer, 0)
  into v_limit
  from public.careerpro_plans p
  where p.plan_code = v_plan_code and p.is_active = true;

  v_limit := coalesce(v_limit, 0);
  if v_limit <= 0 then
    raise exception 'Your current CareerPro plan does not include ATS checks. Purchase a standalone ATS package.';
  end if;

  insert into public.careerpro_subscription_usage(user_id, feature_code, usage_month, usage_count)
  values (p_user_id, 'ats_check', v_month, 1)
  on conflict (user_id, feature_code, usage_month)
  do update set usage_count = public.careerpro_subscription_usage.usage_count + 1,
                updated_at = now()
  where public.careerpro_subscription_usage.usage_count < v_limit
  returning usage_count into v_used;

  if v_used is null then
    select usage_count into v_used
    from public.careerpro_subscription_usage
    where user_id = p_user_id and feature_code = 'ats_check' and usage_month = v_month;
    raise exception 'You have used all % ATS checks included this month. Purchase a standalone ATS package or wait for next month.', v_limit;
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
