-- Autolists: lists of posts that publish themselves on their own schedule, optionally filled from an
-- RSS feed, and that can start over once every post has gone out (evergreen content).
-- The run-autolists edge function (cron, every 15 minutes) turns the next items into ordinary
-- scheduled posts for the coming 24 hours, so they show in the queue and go out with process-scheduled.

create table if not exists public.autolists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade, -- workspace owner
  name text not null,
  account_ids uuid[] not null default '{}',
  times text[] not null default '{09:00}', -- "HH:mm" in time_zone
  days smallint[] not null default '{1,2,3,4,5}', -- 0 = Sunday
  time_zone text not null default 'UTC',
  repeat boolean not null default true, -- start over once every item went out
  active boolean not null default false,
  feed_url text,
  feed_checked_at timestamptz,
  planned_until timestamptz, -- latest slot already turned into a post
  last_error text,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.autolist_items (
  id uuid primary key default gen_random_uuid(),
  autolist_id uuid not null references public.autolists (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade, -- workspace owner (for policies)
  caption text not null default '',
  media_id uuid references public.media_assets (id) on delete set null,
  source text not null default 'manual' check (source in ('manual', 'rss')),
  source_guid text, -- RSS: the item's link, so it is imported once
  position double precision not null default extract(epoch from now()),
  times_scheduled int not null default 0,
  last_scheduled_at timestamptz,
  created_at timestamptz not null default now(),
  unique (autolist_id, source_guid)
);
create index if not exists autolist_items_list_idx on public.autolist_items (autolist_id, position);

-- Posts made from an autolist (to find and remove the planned ones when the list is paused)
alter table public.posts add column if not exists autolist_id uuid references public.autolists (id) on delete set null;
alter table public.posts add column if not exists autolist_item_id uuid references public.autolist_items (id) on delete set null;
create index if not exists posts_autolist_idx on public.posts (autolist_id) where autolist_id is not null;

alter table public.autolists enable row level security;
alter table public.autolist_items enable row level security;

-- Whole workspace can see them; contributors (who only submit posts for approval) cannot change them.
create policy "Workspace read" on public.autolists for select using (public.can_access(user_id));
create policy "Workspace write" on public.autolists for all
  using (public.can_access(user_id) and public.workspace_role(user_id) <> 'contributor')
  with check (public.can_access(user_id) and public.workspace_role(user_id) <> 'contributor');
create policy "Workspace read" on public.autolist_items for select using (public.can_access(user_id));
create policy "Workspace write" on public.autolist_items for all
  using (public.can_access(user_id) and public.workspace_role(user_id) <> 'contributor')
  with check (
    public.can_access(user_id) and public.workspace_role(user_id) <> 'contributor'
    and exists (select 1 from public.autolists l where l.id = autolist_id and l.user_id = autolist_items.user_id)
  );

select cron.schedule('run-autolists', '*/15 * * * *', $$ select public.invoke_edge_function('run-autolists') $$);
