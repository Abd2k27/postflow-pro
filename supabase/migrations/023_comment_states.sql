-- Community team tools: what the team did with each comment. Only the network's comment id is kept
-- here, never the comment itself (it stays on Facebook / Instagram / YouTube and is read live).
-- "Replied" is not stored: it comes from the conversation (a reply written by the channel).
create table public.comment_states (
  user_id uuid not null references auth.users(id) on delete cascade,
  platform text not null,
  comment_id text not null,
  platform_post_id uuid references public.platform_posts(id) on delete cascade,
  -- 'done': handled without a reply (an emoji, a thank-you…)
  status text check (status in ('done')),
  assigned_to uuid references auth.users(id) on delete set null,
  note text check (char_length(note) <= 1000),
  note_by uuid references auth.users(id) on delete set null,
  note_at timestamptz,
  updated_by uuid references auth.users(id) on delete set null default auth.uid(),
  updated_at timestamptz not null default now(),
  primary key (user_id, platform, comment_id)
);
create index comment_states_assigned on public.comment_states (user_id, assigned_to);

alter table public.comment_states enable row level security;
-- Every member of the workspace (contributors included) can sort comments and leave notes
create policy "Workspace read" on public.comment_states for select using (public.can_access(user_id));
create policy "Workspace write" on public.comment_states for all
  using (public.can_access(user_id)) with check (public.can_access(user_id));
