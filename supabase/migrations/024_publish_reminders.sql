-- Publish reminders: channels PostFlow Pro cannot publish to through an API (Instagram personal accounts,
-- Facebook profiles, ...). At the scheduled time the channel post becomes 'awaiting_confirmation' and the
-- team gets a web push notification; a member publishes it from their phone, then confirms it.

-- 1. A channel is either connected with OAuth ('auto') or added by name for reminders ('reminder').
alter table public.social_accounts drop constraint if exists social_accounts_connection_mode_check;
alter table public.social_accounts add constraint social_accounts_connection_mode_check
  check (connection_mode in ('assisted', 'auto', 'reminder'));

-- 2. Web push subscriptions: one row per browser / phone that turned notifications on.
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  -- App language of that device ('en' or 'fr'): notifications are written in it
  lang text not null default 'en',
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

drop policy if exists "Users manage own push subscriptions" on public.push_subscriptions;
create policy "Users manage own push subscriptions" on public.push_subscriptions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
