// Publish reminders (channels without API access, e.g. Instagram personal accounts).
// Actions (user JWT):
// - vapid_key: the public key the browser needs to subscribe to web push
// - add_account { workspace_id, platform, username }: adds a reminder channel (owners and admins)
// - confirm { id }: marks a channel post 'awaiting_confirmation' as published by hand (publishers)
// - test_push: sends a test notification to the caller's devices
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { MANAGERS, PUBLISHERS, requireRole, resolveWorkspace } from '../_shared/workspace.ts';
import { sendPush, vapidPublicKey } from '../_shared/push.ts';
import { rollupPostStatus } from '../_shared/postStatus.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

const REMINDER_PLATFORMS = ['instagram', 'facebook', 'tiktok', 'twitter', 'youtube', 'linkedin'];

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: { user } } = await admin.auth.getUser(token);
  if (!user) return json({ error: 'Unauthorized' }, 401);

  try {
    const body = await req.json().catch(() => ({}));

    if (body.action === 'vapid_key') return json({ key: vapidPublicKey() });

    if (body.action === 'add_account') {
      const ownerId = await resolveWorkspace(admin, user.id, body.workspace_id);
      await requireRole(admin, user.id, ownerId, MANAGERS);
      const platform = String(body.platform ?? '');
      if (!REMINDER_PLATFORMS.includes(platform)) throw new Error('Unsupported network');
      const username = String(body.username ?? '').trim().replace(/^@+/, '').slice(0, 60);
      if (!username) throw new Error('Enter the account name');
      const now = new Date().toISOString();
      const { data, error } = await admin
        .from('social_accounts')
        .upsert(
          {
            user_id: ownerId,
            platform,
            username,
            platform_user_id: `reminder:${username.toLowerCase()}`,
            connected: true,
            connected_at: now,
            connection_mode: 'reminder',
            access_token: null,
            refresh_token: null,
            token_expires_at: null,
            updated_at: now,
          },
          { onConflict: 'user_id,platform,platform_user_id' }
        )
        .select('id')
        .single();
      if (error) {
        if (String(error.message).includes('ACCOUNT_LIMIT')) throw new Error('ACCOUNT_LIMIT');
        throw error;
      }
      return json({ id: data.id });
    }

    if (body.action === 'confirm') {
      const { data: pp } = await admin
        .from('platform_posts')
        .select('id, status, post_id, posts!inner(user_id)')
        .eq('id', body.id)
        .maybeSingle();
      if (!pp) throw new Error('Post not found');
      // deno-lint-ignore no-explicit-any
      await requireRole(admin, user.id, (pp as any).posts.user_id, PUBLISHERS);
      if (pp.status !== 'awaiting_confirmation') return json({ status: pp.status });
      await admin
        .from('platform_posts')
        .update({ status: 'published', published_at: new Date().toISOString(), error_message: null })
        .eq('id', pp.id);
      return json({ status: await rollupPostStatus(admin, pp.post_id) });
    }

    if (body.action === 'test_push') {
      const sent = await sendPush(admin, [user.id], (lang) => ({
        title: lang === 'fr' ? '🔔 Notifications activées' : '🔔 Notifications are on',
        body: lang === 'fr'
          ? 'PostFlow Pro te préviendra ici quand un post sera à publier.'
          : 'PostFlow Pro will remind you here when a post is ready to publish.',
        url: '/to-publish',
        tag: 'test',
      }));
      return json({ sent });
    }

    throw new Error('Unknown action');
  } catch (err) {
    return json({ error: (err as Error).message }, 400);
  }
});
