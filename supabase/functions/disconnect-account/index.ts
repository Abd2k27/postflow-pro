import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { canAccessWorkspace, MANAGERS, requireRole } from '../_shared/workspace.ts';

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

    const { account_id } = await req.json();
    if (!account_id) throw new Error('Missing account_id');

    // Get the account, then check the caller belongs to its workspace (tokens are read server-side only)
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: account, error: fetchError } = await admin
      .from('social_accounts')
      .select('*')
      .eq('id', account_id)
      .maybeSingle();

    if (fetchError || !account || !(await canAccessWorkspace(admin, user.id, account.user_id))) {
      throw new Error('Account not found');
    }
    await requireRole(admin, user.id, account.user_id, MANAGERS);

    // Attempt to revoke token (best effort)
    if (account.access_token) {
      try {
        if (account.platform === 'twitter') {
          await fetch('https://api.twitter.com/2/oauth2/revoke', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/x-www-form-urlencoded',
              Authorization: `Basic ${btoa(`${Deno.env.get('TWITTER_CLIENT_ID')}:${Deno.env.get('TWITTER_CLIENT_SECRET')}`)}`,
            },
            body: new URLSearchParams({ token: account.access_token }),
          });
        }
        if (account.platform === 'tiktok') {
          // Removes PostFlow Pro from the user's TikTok authorized apps
          await fetch('https://open.tiktokapis.com/v2/oauth/revoke/', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
              client_key: Deno.env.get('TIKTOK_CLIENT_KEY')!,
              client_secret: Deno.env.get('TIKTOK_CLIENT_SECRET')!,
              token: account.access_token,
            }),
          });
        }
        if (account.platform === 'youtube') {
          // Revoking the refresh token removes PostFlow Pro from the user's Google account
          await fetch('https://oauth2.googleapis.com/revoke', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({ token: account.refresh_token || account.access_token }),
          });
        }
        // Other platforms (Meta, LinkedIn): tokens are cleared below
      } catch {
        // Token revocation is best-effort
      }
    }

    // Mark as disconnected and clear tokens
    const { error: updateError } = await admin
      .from('social_accounts')
      .update({
        connected: false,
        access_token: null,
        refresh_token: null,
        token_expires_at: null,
      })
      .eq('id', account_id);

    if (updateError) throw updateError;

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
