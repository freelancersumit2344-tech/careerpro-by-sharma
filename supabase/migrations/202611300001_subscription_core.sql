-- CareerPro by Sharma: subscription foundation
-- Apply in Supabase SQL Editor after reviewing. Do not run against production
-- until you have confirmed the project backup and existing schema.

create extension if not exists pgcrypto;

create table if not exists public.careerpro_plans (
  plan_code text primary key,
  plan_name text not null,
  amount_paise integer not null check (amount_paise >= 0),
  billing_interval text not null default 'month' check (billing_interval = 'month'),
  feature_limits jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into public.careerpro_plans
  (plan_code, plan_name, amount_paise, billing_interval, feature_limits)
values
  ('career_basic', 'Career Starter', 7900, 'month',
   '{"resume_limit":2,"ats_checks_per_month":2,"basic_templates":true,"premium_templates":false,"pdf_word_download":false,"advanced_ai":false,"job_description_matching":false,"linkedin_naukri_tools":false}'::jsonb),
  ('career_plus', 'Career Plus', 29900, 'month',
   '{"resume_limit":5,"ats_checks_per_month":10,"basic_templates":true,"premium_templates":true,"pdf_word_download":true,"advanced_ai":false,"job_description_matching":false,"linkedin_naukri_tools":false}'::jsonb),
  ('career_pro', 'Career Pro', 49900, 'month',
   '{"resume_limit":10,"ats_checks_per_month":50,"basic_templates":true,"premium_templates":true,"pdf_word_download":true,"advanced_ai":true,"job_description_matching":true,"linkedin_naukri_tools":true}'::jsonb)
on conflict (plan_code) do update set
  plan_name = excluded.plan_name,
  amount_paise = excluded.amount_paise,
  billing_interval = excluded.billing_interval,
  feature_limits = excluded.feature_limits,
  updated_at = now();

create table if not exists public.careerpro_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_code text not null references public.careerpro_plans(plan_code),
  razorpay_subscription_id text unique,
  razorpay_customer_id text,
  status text not null default 'created'
    check (status in ('created','authenticated','active','pending','halted','paused','cancelled','completed','expired')),
  current_period_start timestamptz,
  current_period_end timestamptz,
  next_charge_at timestamptz,
  cancel_at_cycle_end boolean not null default false,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists careerpro_subscriptions_user_status_idx
  on public.careerpro_subscriptions(user_id, status);

create table if not exists public.careerpro_subscription_usage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  feature_code text not null,
  usage_month date not null,
  usage_count integer not null default 0 check (usage_count >= 0),
  updated_at timestamptz not null default now(),
  unique (user_id, feature_code, usage_month)
);

create table if not exists public.careerpro_razorpay_webhook_events (
  id uuid primary key default gen_random_uuid(),
  razorpay_event_id text not null unique,
  event_type text not null,
  processed_at timestamptz,
  processing_error text,
  received_at timestamptz not null default now()
);

alter table public.careerpro_plans enable row level security;
alter table public.careerpro_subscriptions enable row level security;
alter table public.careerpro_subscription_usage enable row level security;
alter table public.careerpro_razorpay_webhook_events enable row level security;

drop policy if exists "CareerPro plans are readable" on public.careerpro_plans;
create policy "CareerPro plans are readable"
  on public.careerpro_plans for select to anon, authenticated
  using (is_active = true);

drop policy if exists "Users can read their own CareerPro subscriptions" on public.careerpro_subscriptions;
create policy "Users can read their own CareerPro subscriptions"
  on public.careerpro_subscriptions for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can read their own CareerPro usage" on public.careerpro_subscription_usage;
create policy "Users can read their own CareerPro usage"
  on public.careerpro_subscription_usage for select to authenticated
  using (auth.uid() = user_id);

-- No browser insert/update/delete policies are intentionally provided.
-- Subscription creation, entitlement changes, usage increments and webhook
-- processing must happen in trusted Edge Functions using server-side secrets.
