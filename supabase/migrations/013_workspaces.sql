-- Team workspaces (step 1).
-- A workspace is identified by its owner's user id: existing rows keep their user_id and become
-- the owner's workspace data. Members invited by link get the same access to that data.

create table if not exists public.workspace_members (
  owner_id uuid not null references auth.users (id) on delete cascade,
  member_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'member' check (role in ('admin', 'member')),
  created_at timestamptz not null default now(),
  primary key (owner_id, member_id),
  check (owner_id <> member_id)
);
create index if not exists workspace_members_member_idx on public.workspace_members (member_id);

create table if not exists public.workspace_invites (
  token uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  role text not null default 'member' check (role in ('admin', 'member')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_by uuid references auth.users (id) on delete set null,
  accepted_at timestamptz
);
create index if not exists workspace_invites_owner_idx on public.workspace_invites (owner_id);

alter table public.workspace_members enable row level security;
alter table public.workspace_invites enable row level security;

-- Who wrote a post / idea (the row's user_id is the workspace).
alter table public.posts add column if not exists created_by uuid default auth.uid() references auth.users (id) on delete set null;
alter table public.ideas add column if not exists created_by uuid default auth.uid() references auth.users (id) on delete set null;

-- ---------- Access helpers ----------

create or replace function public.my_workspace_ids()
returns setof uuid
language sql stable security definer set search_path = public
as $$
  select auth.uid() where auth.uid() is not null
  union
  select owner_id from public.workspace_members where member_id = auth.uid();
$$;

create or replace function public.can_access(p_owner uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select p_owner is not null and (
    p_owner = auth.uid()
    or exists (select 1 from public.workspace_members where owner_id = p_owner and member_id = auth.uid())
  );
$$;

-- ---------- Workspace tables policies ----------

create policy "Members see their workspace memberships" on public.workspace_members
  for select using (owner_id = auth.uid() or member_id = auth.uid());
-- The owner removes a member; a member can leave. Memberships are only created by accept_workspace_invite.
create policy "Owner removes members, members leave" on public.workspace_members
  for delete using (owner_id = auth.uid() or member_id = auth.uid());

create policy "Owner manages invites" on public.workspace_invites
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- ---------- Replace owner-only policies with workspace access ----------

do $$
declare r record;
begin
  for r in
    select policyname, tablename from pg_policies
    where schemaname = 'public'
      and tablename in ('social_accounts', 'posts', 'platform_posts', 'media_assets', 'ideas', 'post_templates',
                        'content_feeds', 'tags', 'snippets', 'posting_schedules')
  loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

create policy "Workspace access" on public.social_accounts
  for all using (public.can_access(user_id)) with check (public.can_access(user_id));
create policy "Workspace access" on public.posts
  for all using (public.can_access(user_id)) with check (public.can_access(user_id));
create policy "Workspace access" on public.media_assets
  for all using (public.can_access(user_id)) with check (public.can_access(user_id));
create policy "Workspace access" on public.ideas
  for all using (public.can_access(user_id)) with check (public.can_access(user_id));
create policy "Workspace access" on public.post_templates
  for all using (public.can_access(user_id)) with check (public.can_access(user_id));
create policy "Workspace access" on public.content_feeds
  for all using (public.can_access(user_id)) with check (public.can_access(user_id));
create policy "Workspace access" on public.tags
  for all using (public.can_access(user_id)) with check (public.can_access(user_id));
create policy "Workspace access" on public.snippets
  for all using (public.can_access(user_id)) with check (public.can_access(user_id));
create policy "Workspace access" on public.posting_schedules
  for all using (public.can_access(user_id)) with check (public.can_access(user_id));

create policy "Workspace access" on public.platform_posts
  for select using (exists (select 1 from public.posts p where p.id = platform_posts.post_id and public.can_access(p.user_id)));
create policy "Workspace insert" on public.platform_posts
  for insert with check (exists (select 1 from public.posts p where p.id = platform_posts.post_id and public.can_access(p.user_id)));
create policy "Workspace update" on public.platform_posts
  for update using (exists (select 1 from public.posts p where p.id = platform_posts.post_id and public.can_access(p.user_id)));
-- Channels of a post can only be removed while it has not gone out yet (composer edits).
create policy "Workspace delete unsent" on public.platform_posts
  for delete using (
    exists (
      select 1 from public.posts p
      where p.id = platform_posts.post_id and public.can_access(p.user_id) and p.status in ('draft', 'scheduled')
    )
  );

-- Media files live under "<owner id>/...".
drop policy if exists "Users can upload to own folder" on storage.objects;
drop policy if exists "Users can view own media" on storage.objects;
drop policy if exists "Users can delete own media" on storage.objects;
create policy "Workspace media upload" on storage.objects
  for insert with check (
    bucket_id = 'media' and (storage.foldername(name))[1] in (select id::text from public.my_workspace_ids() as id)
  );
create policy "Workspace media read" on storage.objects
  for select using (
    bucket_id = 'media' and (storage.foldername(name))[1] in (select id::text from public.my_workspace_ids() as id)
  );
create policy "Workspace media delete" on storage.objects
  for delete using (
    bucket_id = 'media' and (storage.foldername(name))[1] in (select id::text from public.my_workspace_ids() as id)
  );

-- Stats were readable for any user id: restrict to workspaces the caller belongs to.
create or replace function public.get_dashboard_stats(p_user_id uuid)
returns json
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.can_access(p_user_id) then
    raise exception 'Forbidden';
  end if;
  return json_build_object(
    'total_posts', (select count(*) from public.posts where user_id = p_user_id),
    'successful_posts', (select count(*) from public.posts where user_id = p_user_id and status = 'published'),
    'failed_posts', (select count(*) from public.posts where user_id = p_user_id and status = 'failed'),
    'scheduled_posts', (select count(*) from public.posts where user_id = p_user_id and status = 'scheduled')
  );
end;
$$;

-- ---------- RPCs ----------

create or replace function public.list_my_workspaces()
returns table (owner_id uuid, name text, role text, is_owner boolean)
language sql stable security definer set search_path = public
as $$
  select p.id, coalesce(nullif(p.display_name, ''), p.email), 'owner', true
  from public.profiles p where p.id = auth.uid()
  union all
  select m.owner_id, coalesce(nullif(p.display_name, ''), p.email), m.role, false
  from public.workspace_members m join public.profiles p on p.id = m.owner_id
  where m.member_id = auth.uid();
$$;

create or replace function public.list_workspace_members(p_owner uuid)
returns table (user_id uuid, name text, email text, role text, joined_at timestamptz)
language sql stable security definer set search_path = public
as $$
  select p.id, p.display_name, p.email, 'owner', p.created_at
  from public.profiles p where p.id = p_owner and public.can_access(p_owner)
  union all
  select m.member_id, p.display_name, p.email, m.role, m.created_at
  from public.workspace_members m join public.profiles p on p.id = m.member_id
  where m.owner_id = p_owner and public.can_access(p_owner);
$$;

-- Preview shown on the join page before accepting.
create or replace function public.get_workspace_invite(p_token uuid)
returns json
language sql stable security definer set search_path = public
as $$
  select json_build_object(
    'owner_name', coalesce(nullif(p.display_name, ''), split_part(p.email, '@', 1)),
    'status', case
      when i.accepted_at is not null then 'used'
      when i.expires_at < now() then 'expired'
      when i.owner_id = auth.uid() then 'own'
      when exists (select 1 from public.workspace_members m where m.owner_id = i.owner_id and m.member_id = auth.uid()) then 'member'
      else 'valid' end
  )
  from public.workspace_invites i join public.profiles p on p.id = i.owner_id
  where i.token = p_token;
$$;

-- Single-use invite link: joins the caller to the owner's workspace.
create or replace function public.accept_workspace_invite(p_token uuid)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare inv public.workspace_invites;
begin
  if auth.uid() is null then raise exception 'Unauthorized'; end if;
  select * into inv from public.workspace_invites where token = p_token for update;
  if not found then raise exception 'Invite not found'; end if;
  if inv.owner_id = auth.uid() then raise exception 'This is your own workspace'; end if;
  if exists (select 1 from public.workspace_members where owner_id = inv.owner_id and member_id = auth.uid()) then
    return inv.owner_id;
  end if;
  if inv.accepted_at is not null then raise exception 'This invite link has already been used'; end if;
  if inv.expires_at < now() then raise exception 'This invite link has expired'; end if;
  insert into public.workspace_members (owner_id, member_id, role) values (inv.owner_id, auth.uid(), inv.role);
  update public.workspace_invites set accepted_by = auth.uid(), accepted_at = now() where token = p_token;
  return inv.owner_id;
end;
$$;

revoke all on function public.my_workspace_ids() from public, anon;
revoke all on function public.can_access(uuid) from public, anon;
revoke all on function public.get_dashboard_stats(uuid) from public, anon;
revoke all on function public.list_my_workspaces() from public, anon;
revoke all on function public.list_workspace_members(uuid) from public, anon;
revoke all on function public.get_workspace_invite(uuid) from public, anon;
revoke all on function public.accept_workspace_invite(uuid) from public, anon;
grant execute on function public.my_workspace_ids() to authenticated;
grant execute on function public.can_access(uuid) to authenticated;
grant execute on function public.get_dashboard_stats(uuid) to authenticated;
grant execute on function public.list_my_workspaces() to authenticated;
grant execute on function public.list_workspace_members(uuid) to authenticated;
grant execute on function public.get_workspace_invite(uuid) to authenticated;
grant execute on function public.accept_workspace_invite(uuid) to authenticated;
