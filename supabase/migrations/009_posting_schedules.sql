-- Buffer-style posting slots: the times of day (local to the user's browser) the queue fills.
create table if not exists public.posting_schedules (
  user_id uuid primary key references auth.users (id) on delete cascade,
  times text[] not null default '{09:00,13:00,17:00}',
  days smallint[] not null default '{0,1,2,3,4,5,6}', -- 0 = Sunday
  updated_at timestamptz not null default now()
);

alter table public.posting_schedules enable row level security;

create policy "Users can view own posting schedule"
  on public.posting_schedules for select
  using (auth.uid() = user_id);

create policy "Users can insert own posting schedule"
  on public.posting_schedules for insert
  with check (auth.uid() = user_id);

create policy "Users can update own posting schedule"
  on public.posting_schedules for update
  using (auth.uid() = user_id);
