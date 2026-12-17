-- Follower growth: one follower count per channel and per day, taken by the snapshot-followers
-- edge function (daily cron, and when Insights is opened without today's count).
create table public.follower_counts (
  account_id uuid not null references public.social_accounts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  followers integer not null,
  updated_at timestamptz not null default now(),
  primary key (account_id, day)
);
create index follower_counts_user_day on public.follower_counts (user_id, day);

alter table public.follower_counts enable row level security;
-- Written by the edge function only (service role)
create policy "Workspace read" on public.follower_counts for select using (public.can_access(user_id));

select cron.schedule('snapshot-followers', '30 5 * * *', $$ select public.invoke_edge_function('snapshot-followers') $$);
