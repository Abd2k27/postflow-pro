-- Team roles (step 2): admin, editor, contributor + approval of contributors' posts.
--   owner / admin : everything, including channels and team management
--   editor        : write, schedule, publish and approve posts
--   contributor   : drafts and ideas; posts go to "pending_approval" and need an approver

-- ---------- Roles ----------
alter table public.workspace_members drop constraint if exists workspace_members_role_check;
alter table public.workspace_invites drop constraint if exists workspace_invites_role_check;
update public.workspace_members set role = 'editor' where role = 'member';
update public.workspace_invites set role = 'editor' where role = 'member';
alter table public.workspace_members alter column role set default 'editor';
alter table public.workspace_invites alter column role set default 'editor';
alter table public.workspace_members add constraint workspace_members_role_check check (role in ('admin', 'editor', 'contributor'));
alter table public.workspace_invites add constraint workspace_invites_role_check check (role in ('admin', 'editor', 'contributor'));

-- Role of the caller in a workspace: 'owner', 'admin', 'editor', 'contributor' or null.
create or replace function public.workspace_role(p_owner uuid)
returns text
language sql stable security definer set search_path = public
as $$
  select case
    when p_owner is null or auth.uid() is null then null
    when p_owner = auth.uid() then 'owner'
    else (select role from public.workspace_members where owner_id = p_owner and member_id = auth.uid())
  end;
$$;
revoke all on function public.workspace_role(uuid) from public, anon;
grant execute on function public.workspace_role(uuid) to authenticated;

-- ---------- Approval status ----------
alter table public.posts drop constraint if exists posts_status_check;
alter table public.posts add constraint posts_status_check
  check (status in ('draft', 'pending_approval', 'scheduled', 'publishing', 'published', 'partial', 'failed'));

-- ---------- Posts: contributors only handle their own drafts / submissions ----------
drop policy if exists "Workspace access" on public.posts;
create policy "Workspace read" on public.posts
  for select using (public.can_access(user_id));
create policy "Workspace insert" on public.posts
  for insert with check (
    public.can_access(user_id)
    and (public.workspace_role(user_id) <> 'contributor' or status in ('draft', 'pending_approval'))
  );
create policy "Workspace update" on public.posts
  for update
  using (
    public.can_access(user_id)
    and (public.workspace_role(user_id) <> 'contributor'
         or (created_by = auth.uid() and status in ('draft', 'pending_approval')))
  )
  with check (
    public.can_access(user_id)
    and (public.workspace_role(user_id) <> 'contributor' or status in ('draft', 'pending_approval'))
  );
create policy "Workspace delete" on public.posts
  for delete using (
    public.can_access(user_id)
    and (public.workspace_role(user_id) <> 'contributor'
         or (created_by = auth.uid() and status in ('draft', 'pending_approval')))
  );

-- ---------- Channels of a post ----------
drop policy if exists "Workspace insert" on public.platform_posts;
drop policy if exists "Workspace update" on public.platform_posts;
drop policy if exists "Workspace delete unsent" on public.platform_posts;
create policy "Workspace insert" on public.platform_posts
  for insert with check (
    exists (
      select 1 from public.posts p
      where p.id = platform_posts.post_id and public.can_access(p.user_id)
        and (public.workspace_role(p.user_id) <> 'contributor'
             or (p.created_by = auth.uid() and p.status in ('draft', 'pending_approval')))
    )
  );
create policy "Workspace update" on public.platform_posts
  for update using (
    exists (
      select 1 from public.posts p
      where p.id = platform_posts.post_id and public.can_access(p.user_id)
        and public.workspace_role(p.user_id) <> 'contributor'
    )
  );
-- Channels can only be removed while the post has not gone out yet (composer edits).
create policy "Workspace delete unsent" on public.platform_posts
  for delete using (
    exists (
      select 1 from public.posts p
      where p.id = platform_posts.post_id and public.can_access(p.user_id)
        and p.status in ('draft', 'pending_approval', 'scheduled')
        and (public.workspace_role(p.user_id) <> 'contributor' or p.created_by = auth.uid())
    )
  );

-- ---------- Posting schedule: not for contributors ----------
drop policy if exists "Workspace access" on public.posting_schedules;
create policy "Workspace read" on public.posting_schedules
  for select using (public.can_access(user_id));
create policy "Workspace write" on public.posting_schedules
  for all using (public.workspace_role(user_id) in ('owner', 'admin', 'editor'))
  with check (public.workspace_role(user_id) in ('owner', 'admin', 'editor'));

-- ---------- Team management: owner and admins ----------
drop policy if exists "Owner manages invites" on public.workspace_invites;
create policy "Owner and admins manage invites" on public.workspace_invites
  for all using (public.workspace_role(owner_id) in ('owner', 'admin'))
  with check (public.workspace_role(owner_id) in ('owner', 'admin'));

drop policy if exists "Owner removes members, members leave" on public.workspace_members;
create policy "Admins remove members, members leave" on public.workspace_members
  for delete using (public.workspace_role(owner_id) in ('owner', 'admin') or member_id = auth.uid());
create policy "Admins change roles" on public.workspace_members
  for update using (public.workspace_role(owner_id) in ('owner', 'admin') and member_id <> auth.uid())
  with check (public.workspace_role(owner_id) in ('owner', 'admin') and member_id <> auth.uid());

-- Updates and deletes only reach rows the caller can read: let every member see the team.
drop policy if exists "Members see their workspace memberships" on public.workspace_members;
create policy "Members see their team" on public.workspace_members
  for select using (public.can_access(owner_id));
