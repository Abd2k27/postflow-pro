-- Allow editing drafts / scheduled posts from the composer: channels are replaced by delete + insert.
-- Only rows of posts that have not gone out yet can be removed.
create policy "Users can delete platform posts of unsent posts"
  on public.platform_posts for delete
  using (
    exists (
      select 1 from public.posts p
      where p.id = platform_posts.post_id
        and p.user_id = auth.uid()
        and p.status in ('draft', 'scheduled')
    )
  );
