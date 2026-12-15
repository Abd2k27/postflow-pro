-- Create section (Buffer-style): idea board, saved templates and RSS feeds.

create table if not exists public.ideas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null default '',
  body text not null default '',
  status text not null default 'unassigned' check (status in ('unassigned', 'todo', 'in_progress', 'done')),
  position double precision not null default 0,
  media_id uuid references public.media_assets (id) on delete set null,
  source_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ideas_user_idx on public.ideas (user_id, status, position);

create table if not exists public.post_templates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  body text not null,
  category text not null default 'My templates',
  created_at timestamptz not null default now()
);
create index if not exists post_templates_user_idx on public.post_templates (user_id);

create table if not exists public.content_feeds (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  url text not null,
  title text not null default '',
  site_url text,
  created_at timestamptz not null default now(),
  unique (user_id, url)
);

alter table public.ideas enable row level security;
alter table public.post_templates enable row level security;
alter table public.content_feeds enable row level security;

create policy "Users manage own ideas" on public.ideas
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users manage own templates" on public.post_templates
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users manage own feeds" on public.content_feeds
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
