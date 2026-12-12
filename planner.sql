-- Gilman Land Report: Planner. One-time setup. Paste into Supabase > SQL Editor and press Run.
-- Safe to run more than once.
create table if not exists plans (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  kind text not null check (kind in ('note','task')),
  day date not null,
  title text not null,
  category text,
  place text,
  done boolean not null default false
);
alter table plans enable row level security;
drop policy if exists "signed in only" on plans;
create policy "signed in only" on plans for all to authenticated using (true) with check (true);
notify pgrst, 'reload schema';
