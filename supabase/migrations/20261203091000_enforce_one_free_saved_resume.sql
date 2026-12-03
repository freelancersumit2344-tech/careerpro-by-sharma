-- Enforce one saved resume for free accounts while preserving existing records.
-- Paid plan resume_limit remains the maximum saved-resume count.
create or replace function public.careerpro_enforce_resume_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_limit integer;
  v_count integer;
begin
  if auth.uid() is null or new.user_id <> auth.uid() then
    raise exception 'Please sign in to save resumes.';
  end if;

  -- Serialize simultaneous saves for the same account to prevent limit races.
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 0));

  select (p.feature_limits->>'resume_limit')::integer into v_limit
  from public.careerpro_subscriptions s
  join public.careerpro_plans p on p.plan_code = s.plan_code
  where s.user_id = new.user_id
    and s.status = 'active'
    and coalesce(s.access_starts_at, s.current_period_start, now()) <= now()
    and coalesce(s.access_ends_at, s.current_period_end, now() + interval '100 years') > now()
    and p.is_active = true
  order by s.created_at desc
  limit 1;

  -- A customer without an active paid plan may keep exactly one saved resume.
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

  return new;
end;
$function$;
