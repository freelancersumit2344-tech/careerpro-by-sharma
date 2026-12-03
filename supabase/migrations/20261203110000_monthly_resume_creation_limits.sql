-- Track monthly resume creations separately from the saved-resume cap.
-- Existing resumes and historical usage are preserved.
update public.careerpro_plans
set feature_limits = jsonb_set(
  coalesce(feature_limits, '{}'::jsonb),
  '{resume_creations_per_month}',
  to_jsonb(coalesce((feature_limits->>'resume_creations_per_month')::integer,
                    (feature_limits->>'resume_limit')::integer)),
  true
),
updated_at = now()
where coalesce((feature_limits->>'resume_limit')::integer, 0) > 0;

create or replace function public.careerpro_enforce_resume_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_limit integer;
  v_count integer;
  v_plan text;
  v_month date := date_trunc('month', now())::date;
  v_creation_limit integer;
  v_used integer;
begin
  if auth.uid() is null or new.user_id <> auth.uid() then
    raise exception 'Please sign in to save resumes.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 0));

  select s.plan_code, (p.feature_limits->>'resume_limit')::integer,
         coalesce((p.feature_limits->>'resume_creations_per_month')::integer,
                  (p.feature_limits->>'resume_limit')::integer)
    into v_plan, v_limit, v_creation_limit
  from public.careerpro_subscriptions s
  join public.careerpro_plans p on p.plan_code = s.plan_code
  where s.user_id = new.user_id
    and s.status = 'active'
    and coalesce(s.access_starts_at, s.current_period_start, now()) <= now()
    and coalesce(s.access_ends_at, s.current_period_end, now() + interval '100 years') > now()
    and p.is_active = true
  order by s.created_at desc
  limit 1;

  v_limit := greatest(coalesce(v_limit, 1), 1);

  if tg_op = 'INSERT' then
    select count(*) into v_count from public.resumes r where r.user_id = new.user_id;
  else
    select count(*) into v_count from public.resumes r
    where r.user_id = new.user_id and r.id <> new.id;
  end if;

  if v_count >= v_limit then
    if v_limit = 1 then
      raise exception 'Free accounts can save one resume. Delete your existing resume or choose a paid plan to save more.';
    else
      raise exception 'Your plan allows up to % saved resumes. Upgrade your plan to save more.', v_limit;
    end if;
  end if;

  if tg_op = 'INSERT' and v_plan is not null then
    v_creation_limit := greatest(coalesce(v_creation_limit, v_limit), 1);

    insert into public.careerpro_subscription_usage
      (user_id, feature_code, usage_month, usage_count)
    values (new.user_id, 'resume_creation', v_month, 1)
    on conflict (user_id, feature_code, usage_month)
    do update
      set usage_count = public.careerpro_subscription_usage.usage_count + 1,
          updated_at = now()
      where public.careerpro_subscription_usage.usage_count < v_creation_limit
    returning usage_count into v_used;

    if v_used is null then
      select u.usage_count into v_used
      from public.careerpro_subscription_usage u
      where u.user_id = new.user_id
        and u.feature_code = 'resume_creation'
        and u.usage_month = v_month;
      raise exception 'You have used all % resume creations for this month (% of %). Your allowance resets next month.',
        v_creation_limit, coalesce(v_used, 0), v_creation_limit;
    end if;
  end if;

  return new;
end;
$function$;
