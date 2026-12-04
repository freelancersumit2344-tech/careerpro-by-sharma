create table if not exists public.job_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  company text not null check (char_length(trim(company)) between 1 and 120),
  job_title text not null check (char_length(trim(job_title)) between 1 and 160),
  location text,
  job_url text,
  salary_range text,
  status text not null default 'saved' check (status in ('saved','applied','assessment','interview','offer','rejected','withdrawn')),
  applied_date date,
  follow_up_date date,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.job_applications enable row level security;
drop policy if exists "Users manage their own job applications" on public.job_applications;
create policy "Users manage their own job applications"
  on public.job_applications for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create index if not exists job_applications_user_updated_idx
  on public.job_applications(user_id, updated_at desc);
grant select, insert, update, delete on public.job_applications to authenticated;
