import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { signState, safeRedirectUrl } from '../_shared/oauthState.ts';
import { MANAGERS, requireRole, resolveWorkspace } from '../_shared/workspace.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: req.headers.get('Authorization')! } } }
    );

    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) throw new Error('Unauthorized');

    const body = await req.json().catch(() => ({}));
    const { redirect_path } = body;
    // Channels belong to a workspace: connect them for the workspace the caller is working in.
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const ownerId = await resolveWorkspace(admin, user.id, body.workspace_id);
    await requireRole(admin, user.id, ownerId, MANAGERS);
    const appId = Deno.env.get('META_APP_ID')!;
    const redirectUri = `${Deno.env.get('SUPABASE_URL')}/functions/v1/oauth-callback`;

    const state = await signState({
      user_id: ownerId,
      platform: 'facebook',
      redirect_url: safeRedirectUrl(redirect_path),
    });

    const params = new URLSearchParams({
      client_id: appId,
      redirect_uri: redirectUri,
      // Comments (read, reply) and insights (reach, views) need the last 5 permissions
      scope: 'pages_manage_posts,pages_read_engagement,pages_show_list,instagram_basic,instagram_content_publish,pages_read_user_content,pages_manage_engagement,instagram_manage_comments,read_insights,instagram_manage_insights',
      response_type: 'code',
      state,
    });

    const url = `https://www.facebook.com/v25.0/dialog/oauth?${params}`;

    return new Response(JSON.stringify({ url }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
