-- Tags (on posts and ideas), reusable text snippets, and per-user preferences.

create table if not exists public.tags (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  color text not null default 'sky',
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

alter table public.posts add column if not exists tag_ids uuid[] not null default '{}';
alter table public.ideas add column if not exists tag_ids uuid[] not null default '{}';

create table if not exists public.snippets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  body text not null,
  created_at timestamptz not null default now()
);

alter table public.profiles add column if not exists preferences jsonb not null default '{}'::jsonb;

alter table public.tags enable row level security;
alter table public.snippets enable row level security;

create policy "Users manage own tags" on public.tags
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users manage own snippets" on public.snippets
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
