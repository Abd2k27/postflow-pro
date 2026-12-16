import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { signState, safeRedirectUrl } from '../_shared/oauthState.ts';
import { MANAGERS, requireRole, resolveWorkspace } from '../_shared/workspace.ts';
import { googleRedirectUri } from '../_shared/google.ts';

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
    // { info: true }: is YouTube configured on the server?
    if (body.info) {
      return new Response(JSON.stringify({ enabled: Boolean(Deno.env.get('GOOGLE_CLIENT_ID') && Deno.env.get('GOOGLE_CLIENT_SECRET')) }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    const { redirect_path } = body;
    // Channels belong to a workspace: connect them for the workspace the caller is working in.
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const ownerId = await resolveWorkspace(admin, user.id, body.workspace_id);
    await requireRole(admin, user.id, ownerId, MANAGERS);
    const clientId = Deno.env.get('GOOGLE_CLIENT_ID')!;
    const redirectUri = googleRedirectUri();

    const state = await signState({
      user_id: ownerId,
      platform: 'youtube',
      redirect_url: safeRedirectUrl(redirect_path),
    });

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly',
      access_type: 'offline',
      prompt: 'consent',
      state,
    });

    const url = `https://accounts.google.com/o/oauth2/v2/auth?${params}`;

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
