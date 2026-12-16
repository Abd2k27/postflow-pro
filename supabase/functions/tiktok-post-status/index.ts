import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { fetchTikTokPublishStatus } from '../_shared/tiktok.ts';
import { canAccessWorkspace } from '../_shared/workspace.ts';
import { findAccount } from '../_shared/accounts.ts';

// Refreshes the status of a TikTok post that is still processing (called by the post page).
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } }
    );
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return json({ error: 'Unauthorized' }, 401);

    const { post_id } = await req.json();
    if (!post_id) return json({ error: 'Missing post_id' }, 400);

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

    const { data: post } = await admin
      .from('posts')
      .select('id, user_id, platform_posts(*)')
      .eq('id', post_id)
      .maybeSingle();
    if (!post || !(await canAccessWorkspace(admin, user.id, post.user_id))) return json({ error: 'Post not found' }, 404);

    // Every TikTok channel of the post (one per TikTok account)
    const tiktok = (post.platform_posts ?? []).filter((p: any) => p.platform === 'tiktok');
    const processing = tiktok.filter((p: any) => p.status === 'publishing' && p.platform_post_id);
    if (!processing.length) {
      const st = tiktok.map((p: any) => p.status);
      return json({ status: st.includes('failed') ? 'failed' : st[0] ?? null });
    }

    const results: string[] = [];
    for (const pp of processing) {
      const account = await findAccount(admin, post.user_id, 'tiktok', pp.account_id);
      if (!account?.access_token) {
        results.push('publishing');
        continue;
      }
      const st = await fetchTikTokPublishStatus(account.access_token, pp.platform_post_id);
      if (st.state === 'processing') {
        results.push('publishing');
        continue;
      }
      const update = st.state === 'complete'
        ? { status: 'published', published_at: new Date().toISOString(), error_message: null,
            platform_post_id: st.postId ?? pp.platform_post_id }
        : { status: 'failed', error_message: `TikTok: ${st.reason}` };
      await admin.from('platform_posts').update(update).eq('id', pp.id);
      results.push(update.status);
    }

    // Recompute the overall post status
    const { data: all } = await admin.from('platform_posts').select('status').eq('post_id', post_id);
    const statuses = (all ?? []).map((r: any) => r.status);
    let postStatus = 'publishing';
    if (!statuses.some((s: string) => s === 'publishing' || s === 'pending' || s === 'awaiting_confirmation')) {
      const ok = statuses.filter((s: string) => s === 'published').length;
      postStatus = ok === statuses.length ? 'published' : ok === 0 ? 'failed' : 'partial';
    }
    await admin.from('posts').update({ status: postStatus }).eq('id', post_id);

    return json({ status: results.includes('publishing') ? 'publishing' : results.includes('failed') ? 'failed' : 'published' });
  } catch (err) {
    return json({ error: err.message }, 400);
  }
});
