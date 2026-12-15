-- Content tools: hashtag groups, carousels (extra media), short links with click counts, link-in-bio pages.

-- Hashtag groups --------------------------------------------------------------
create table if not exists public.hashtag_groups (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  hashtags text[] not null default '{}',
  created_at timestamptz not null default now()
);
alter table public.hashtag_groups enable row level security;
create policy "Workspace access" on public.hashtag_groups
  for all using (public.can_access(user_id)) with check (public.can_access(user_id));

-- Carousels: media after the first one (posts.media_id stays the cover) -------
alter table public.posts add column if not exists extra_media_ids uuid[] not null default '{}';

-- Short links -------------------------------------------------------------------
create table if not exists public.short_links (
  code text primary key default substr(replace(gen_random_uuid()::text, '-', ''), 1, 7),
  user_id uuid not null references auth.users (id) on delete cascade,
  url text not null check (url ~* '^https?://' and length(url) <= 2048),
  clicks integer not null default 0,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists short_links_user_idx on public.short_links (user_id, created_at desc);
alter table public.short_links enable row level security;
create policy "Workspace read" on public.short_links for select using (public.can_access(user_id));
create policy "Workspace insert" on public.short_links for insert with check (public.can_access(user_id));
create policy "Workspace delete" on public.short_links for delete using (public.can_access(user_id));

-- Public redirect: anyone with the code gets the URL, and the click is counted.
create or replace function public.follow_short_link(p_code text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_url text;
begin
  update public.short_links set clicks = clicks + 1 where code = p_code returning url into v_url;
  return v_url;
end;
$$;
revoke all on function public.follow_short_link(text) from public;
grant execute on function public.follow_short_link(text) to anon, authenticated;

-- Link-in-bio pages (one per workspace) ----------------------------------------
create table if not exists public.bio_pages (
  user_id uuid primary key references auth.users (id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9_-]{2,29}$'),
  title text not null default '' check (length(title) <= 80),
  bio text not null default '' check (length(bio) <= 300),
  avatar_url text,
  theme text not null default 'light' check (theme in ('light', 'dark', 'peach', 'mint', 'lilac')),
  links jsonb not null default '[]'::jsonb,
  published boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.bio_pages enable row level security;
create policy "Workspace read" on public.bio_pages for select using (public.can_access(user_id));
create policy "Publishers write" on public.bio_pages for all
  using (public.workspace_role(user_id) in ('owner', 'admin', 'editor'))
  with check (public.workspace_role(user_id) in ('owner', 'admin', 'editor'));

-- Public read of a published page (only the fields shown on the page).
create or replace function public.get_bio_page(p_slug text)
returns json
language sql
stable
security definer
set search_path = public
as $$
  select json_build_object('title', title, 'bio', bio, 'avatar_url', avatar_url, 'theme', theme, 'links', links)
  from public.bio_pages
  where slug = lower(p_slug) and published;
$$;
revoke all on function public.get_bio_page(text) from public;
grant execute on function public.get_bio_page(text) to anon, authenticated;
