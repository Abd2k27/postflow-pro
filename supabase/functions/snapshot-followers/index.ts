// Follower growth: saves today's follower count of each connected channel (one row per channel and day).
// - Cron (header x-cron-secret, daily): every workspace.
// - App (user JWT + workspace_id): the caller's workspace, channels without today's count only.
// Facebook Pages (followers_count) and Instagram professional accounts (followers_count) with the Page
// token; YouTube (subscriberCount, youtube.readonly). TikTok needs user.info.stats and LinkedIn
// profiles have no follower API: they are left out.
// YouTube API policies forbid keeping its statistics more than 30 days: older YouTube counts are deleted.
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { freshGoogleToken } from '../_shared/google.ts';
import { GRAPH } from '../_shared/meta.ts';
import { resolveWorkspace } from '../_shared/workspace.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

export const FOLLOWER_PLATFORMS = ['facebook', 'instagram', 'youtube'];
const YOUTUBE_KEEP_DAYS = 30;

// deno-lint-ignore no-explicit-any
type Row = any;

async function metaFollowers(account: Row): Promise<number | null> {
  const kind = account.platform_settings?.kind;
  // Older Facebook connections are a profile, not a Page
  if (account.platform === 'facebook' && kind !== 'page') return null;
  const res = await fetch(
    `${GRAPH}/${account.platform_user_id}?fields=followers_count&access_token=${encodeURIComponent(account.access_token)}`
  );
  const body = await res.json();
  if (body.error) throw new Error(body.error.message);
  return typeof body.followers_count === 'number' ? body.followers_count : null;
}

async function youtubeSubscribers(admin: Row, account: Row): Promise<number | null> {
  const token = await freshGoogleToken(admin, account);
  const res = await fetch('https://www.googleapis.com/youtube/v3/channels?part=statistics&mine=true', {
    headers: { Authorization: `Bearer ${token}` },
  });
  const body = await res.json();
  if (body.error) throw new Error(body.error.message);
  const stats = body.items?.[0]?.statistics;
  if (!stats || stats.hiddenSubscriberCount) return null;
  return Number(stats.subscriberCount);
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const cronSecret = Deno.env.get('CRON_SECRET');
    const fromCron = !!cronSecret && req.headers.get('x-cron-secret') === cronSecret;
    const today = new Date().toISOString().slice(0, 10);

    let query = admin
      .from('social_accounts')
      .select('id, user_id, platform, access_token, refresh_token, token_expires_at, platform_user_id, platform_settings')
      .eq('connected', true)
      // Reminder channels have no API access
      .neq('connection_mode', 'reminder')
      .in('platform', FOLLOWER_PLATFORMS);
    let ownerId: string | null = null;
    if (!fromCron) {
      const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
        global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
      });
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return json({ error: 'Unauthorized' }, 401);
      const body = await req.json().catch(() => ({}));
      ownerId = await resolveWorkspace(admin, user.id, body.workspace_id);
      query = query.eq('user_id', ownerId);
    }
    const { data: accounts, error } = await query;
    if (error) throw error;

    let todo = accounts ?? [];
    if (ownerId) {
      const { data: done } = await admin.from('follower_counts').select('account_id').eq('user_id', ownerId).eq('day', today);
      const doneIds = new Set((done ?? []).map((r: Row) => r.account_id));
      todo = todo.filter((a: Row) => !doneIds.has(a.id));
    }

    let saved = 0;
    let skipped = 0;
    for (const account of todo) {
      let followers: number | null = null;
      try {
        followers = account.platform === 'youtube' ? await youtubeSubscribers(admin, account) : await metaFollowers(account);
      } catch (e) {
        console.error('followers', account.platform, account.id, (e as Error).message);
      }
      if (followers === null || !Number.isFinite(followers)) {
        skipped++;
        continue;
      }
      const { error: upsertError } = await admin.from('follower_counts').upsert(
        { account_id: account.id, user_id: account.user_id, day: today, followers, updated_at: new Date().toISOString() },
        { onConflict: 'account_id,day' }
      );
      if (upsertError) throw upsertError;
      saved++;
    }

    if (fromCron) {
      const cutoff = new Date(Date.now() - YOUTUBE_KEEP_DAYS * 86400_000).toISOString().slice(0, 10);
      const { data: yt } = await admin.from('social_accounts').select('id').eq('platform', 'youtube');
      const ids = (yt ?? []).map((a: Row) => a.id);
      if (ids.length) await admin.from('follower_counts').delete().in('account_id', ids).lt('day', cutoff);
    }

    return json({ saved, skipped });
  } catch (err) {
    return json({ error: (err as Error).message }, 400);
  }
});
