-- Apply ONLY after the new frontend (useAccounts without select('*')) and the updated edge
-- functions are live: then move this file to supabase/migrations/ and run `supabase db push`.
--
-- Workspace members can read the owner's social_accounts rows. Tokens must stay server-side:
-- the browser may only read the non-secret columns, and only edge functions (service role) write.

revoke select, insert, update on public.social_accounts from anon, authenticated;

grant select (
  id, user_id, platform, username, avatar_url, connected, connected_at, token_expires_at,
  platform_user_id, connection_mode, platform_settings, created_at, updated_at
) on public.social_accounts to authenticated;
